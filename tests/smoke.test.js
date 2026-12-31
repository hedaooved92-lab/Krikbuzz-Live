const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const WebSocket = require('ws');

test('Krikbuzz Live API, admin route and WebSocket smoke test', { timeout: 20000 }, async (t) => {
  const probe = net.createServer();
  await new Promise((resolve, reject) => probe.listen(0, '127.0.0.1', resolve).once('error', reject));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));

  const dbPath = path.join(os.tmpdir(), `krikbuzz-test-${process.pid}.db`);
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), JWT_SECRET: 'test-only-secret', DB_PATH: dbPath, ADMIN_EMAIL: 'admin@test.local' },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString(); });
  const base = `http://127.0.0.1:${port}`;

  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      if (child.exitCode !== null) break;
      try { if ((await fetch(`${base}/api/health`)).ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    assert.equal(ready, true, `Server failed to start: ${stderr}`);

    const page = await fetch(base);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Krikbuzz Live/);

    const signup = await fetch(`${base}/api/auth/signup`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Admin', email: 'admin@test.local', password: 'adminpass123' })
    });
    assert.equal(signup.status, 201);
    assert.equal((await signup.json()).user.role, 'admin');

    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@test.local', password: 'adminpass123' })
    });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const auth = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

    assert.equal((await fetch(`${base}/api/matches`)).status, 200);
    assert.equal((await fetch(`${base}/api/matches/demo/balls?since=0`)).status, 200);
    assert.equal((await fetch(`${base}/api/chat`, { method: 'POST', headers: auth, body: JSON.stringify({ text: 'Good match!' }) })).status, 201);
    assert.equal((await fetch(`${base}/api/chat`, { method: 'POST', headers: auth, body: JSON.stringify({ text: 'I will hurt you' }) })).status, 422);
    assert.equal((await fetch(`${base}/api/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: 'current score' }) })).status, 200);
    assert.equal((await fetch(`${base}/api/admin/simulate`, { method: 'POST', headers: auth })).status, 201);

    const wsType = await new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
      const timer = setTimeout(() => { ws.close(); reject(new Error('WebSocket timed out')); }, 3000);
      ws.once('message', data => { clearTimeout(timer); const message = JSON.parse(data.toString()); ws.close(); resolve(message.type); });
      ws.once('error', error => { clearTimeout(timer); reject(error); });
    });
    assert.equal(wsType, 'ball');
  } finally {
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 1500))]);
    for (const suffix of ['', '-shm', '-wal']) { try { fs.unlinkSync(dbPath + suffix); } catch {} }
  }
});
