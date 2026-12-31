const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs");
const Database = require("better-sqlite3");
const WebSocket = require("ws");

test("Krikbuzz Live API, authentication, predictions, innings and WebSocket", { timeout: 25000 }, async () => {
  const probe = net.createServer();
  await new Promise((resolve, reject) => probe.listen(0, "127.0.0.1", resolve).once("error", reject));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));

  const dbPath = path.join(os.tmpdir(), `krikbuzz-test-${process.pid}.db`);
  const secret = "test-only-secret-with-at-least-32-characters";
  const child = spawn(process.execPath, ["server/index.js"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT: String(port), JWT_SECRET: secret, DB_PATH: dbPath, ADMIN_EMAIL: "admin@test.local" },
    stdio: ["ignore", "ignore", "pipe"]
  });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr += chunk.toString(); });
  const base = `http://127.0.0.1:${port}`;

  try {
    let ready = false;
    for (let i=0;i<80;i++) {
      if (child.exitCode !== null) break;
      try { if ((await fetch(`${base}/api/health`)).ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    assert.equal(ready, true, `Server failed to start: ${stderr}`);
    const page = await fetch(base);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Krikbuzz Live/);

    const invalidSignup = await fetch(`${base}/api/auth/signup`, {
      method:"POST", headers:{"content-type":"application/json"},
      body:JSON.stringify({name:"A",email:"bad",password:"short"})
    });
    assert.equal(invalidSignup.status, 400);

    const signup = await fetch(`${base}/api/auth/signup`, {
      method:"POST", headers:{"content-type":"application/json"},
      body:JSON.stringify({name:"Admin User",email:"admin@test.local",password:"adminpass123"})
    });
    assert.equal(signup.status, 201);
    assert.equal((await signup.json()).user.role, "admin");

    const duplicate = await fetch(`${base}/api/auth/signup`, {
      method:"POST", headers:{"content-type":"application/json"},
      body:JSON.stringify({name:"Admin User",email:"admin@test.local",password:"adminpass123"})
    });
    assert.equal(duplicate.status, 409);

    const login = await fetch(`${base}/api/auth/login`, {
      method:"POST", headers:{"content-type":"application/json"},
      body:JSON.stringify({email:"admin@test.local",password:"adminpass123"})
    });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const auth = { authorization:`Bearer ${token}`, "content-type":"application/json" };

    assert.equal((await fetch(`${base}/api/matches`)).status, 200);
    assert.equal((await fetch(`${base}/api/matches/demo/balls?since=-1`)).status, 400);
    assert.equal((await fetch(`${base}/api/matches/demo/balls?since=0`)).status, 200);
    assert.equal((await fetch(`${base}/api/chat`, {method:"POST",headers:auth,body:JSON.stringify({text:"Good match!"})})).status, 201);
    assert.equal((await fetch(`${base}/api/chat`, {method:"POST",headers:auth,body:JSON.stringify({text:"I will hurt you"})})).status, 422);
    assert.equal((await fetch(`${base}/api/ask`, {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({question:"current score"})})).status, 200);
    assert.equal((await fetch(`${base}/api/admin/simulate`, {method:"POST",headers:auth})).status, 201);

    // Force the first innings to its legal end without relying on random outcomes.
    const db = new Database(dbPath);
    const last = db.prepare("SELECT COALESCE(MAX(seq),0) AS seq FROM balls WHERE match_id='demo'").get();
    const state = db.prepare("SELECT COALESCE(SUM(wickets),0) AS wickets FROM balls WHERE match_id='demo' AND innings=1").get();
    const remainingWickets = Math.max(1, 10 - state.wickets);
    db.prepare(`INSERT INTO balls (match_id,seq,innings,over_number,ball_number,runs,wickets,is_legal,commentary) VALUES ('demo',?,1,0,1,0,?,0,'Test innings boundary')`).run(last.seq + 100, remainingWickets);
    db.close();

    const prediction = await fetch(`${base}/api/predictions`, {
      method:"POST",headers:auth,body:JSON.stringify({innings:2,over:0,bucket:"6-10"})
    });
    assert.equal(prediction.status, 201, await prediction.text());

    const simulated = await fetch(`${base}/api/admin/simulate`, {method:"POST",headers:auth});
    assert.equal(simulated.status, 201);
    const matches = await (await fetch(`${base}/api/matches`)).json();
    const demo = matches.matches.find(match => match.id === "demo");
    assert.equal(demo.currentInnings, 2);
    assert.ok(demo.wickets <= 10);
    assert.ok(demo.legal_balls <= 120);

    const wsType = await new Promise((resolve,reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
      const timer = setTimeout(() => { ws.close(); reject(new Error("WebSocket timed out")); }, 3000);
      ws.once("message", data => {
        clearTimeout(timer);
        const message = JSON.parse(data.toString());
        ws.close();
        resolve(message.type);
      });
      ws.once("error", error => { clearTimeout(timer); reject(error); });
    });
    assert.equal(wsType, "ball");
  } finally {
    child.kill("SIGTERM");
    await Promise.race([new Promise(resolve => child.once("exit", resolve)), new Promise(resolve => setTimeout(resolve, 1500))]);
    for (const suffix of ["","-shm","-wal"]) { try { fs.unlinkSync(dbPath + suffix); } catch {} }
  }
});