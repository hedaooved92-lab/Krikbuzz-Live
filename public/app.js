const $ = id => document.getElementById(id);
let token = localStorage.getItem("krikbuzz_token") || "";
let currentUser = null;
try { currentUser = JSON.parse(localStorage.getItem("krikbuzz_user") || "null"); } catch { localStorage.removeItem("krikbuzz_user"); }
if (!currentUser || typeof currentUser !== "object") currentUser = null;
let authMode = "login";
let socket;
let reconnectTimer;
let lastSeq = 0;
let reconnectDelay = 1000;

const api = async (path, options = {}) => {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) clearSession();
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
};

function feedback(id, message, bad = false) {
  const node = $(id);
  if (!node) return;
  node.textContent = message;
  node.style.color = bad ? "#ff8997" : "";
}

function clearSession() {
  token = "";
  currentUser = null;
  localStorage.removeItem("krikbuzz_token");
  localStorage.removeItem("krikbuzz_user");
  updateSession();
}

function setMode(mode) {
  authMode = mode;
  document.querySelectorAll(".tab").forEach(button => button.classList.toggle("active", button.dataset.mode === mode));
  $("nameWrap").classList.toggle("hidden", mode !== "signup");
  $("name").required = mode === "signup";
  $("authSubmit").textContent = mode === "signup" ? "Create account" : "Login";
}

document.querySelectorAll(".tab").forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));

function updateSession() {
  const signedIn = Boolean(token && currentUser);
  $("authPanel").classList.toggle("hidden", signedIn);
  $("logoutBtn").classList.toggle("hidden", !signedIn);
  $("adminPanel").classList.toggle("hidden", !signedIn || currentUser.role !== "admin");
  if (signedIn) loadChat();
}

$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  feedback("authMessage", "");
  const body = { email: $("email").value.trim(), password: $("password").value };
  try {
    if (authMode === "signup") {
      body.name = $("name").value.trim();
      await api("/api/auth/signup", { method: "POST", body: JSON.stringify(body) });
    }
    const data = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email: body.email, password: body.password }) });
    token = data.token;
    currentUser = data.user;
    localStorage.setItem("krikbuzz_token", token);
    localStorage.setItem("krikbuzz_user", JSON.stringify(currentUser));
    updateSession();
    feedback("authMessage", `Welcome, ${currentUser.name}.`);
  } catch (error) { feedback("authMessage", error.message, true); }
});

$("logoutBtn").addEventListener("click", clearSession);

function connectSocket() {
  clearTimeout(reconnectTimer);
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(`${protocol}//${location.host}/ws?matchId=demo&since=${lastSeq}`);
  socket.addEventListener("open", () => {
    $("connection").classList.add("online");
    $("connection").textContent = "Live";
    reconnectDelay = 1000;
  });
  socket.addEventListener("close", () => {
    $("connection").classList.remove("online");
    $("connection").textContent = "Reconnecting…";
    reconnectTimer = setTimeout(connectSocket, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 2, 15000);
  });
  socket.addEventListener("error", () => socket.close());
  socket.addEventListener("message", event => {
    try {
      const message = JSON.parse(event.data);
      if (message.type !== "ball" || !message.data) return;
      const ball = message.data;
      lastSeq = Math.max(lastSeq, Number(ball.seq) || 0);
      $("commentary").textContent = ball.commentary || "Ball update received";
      $("lastBall").textContent = `${ball.over}.${ball.ball}`;
      refreshMatch();
      loadLeaderboard();
    } catch (error) { console.error("Invalid WebSocket message", error); }
  });
}

async function refreshMatch() {
  try {
    const data = await api("/api/matches");
    const match = (data.matches || []).find(item => item.id === "demo");
    if (!match) return;
    $("matchName").textContent = match.name;
    $("score").textContent = `${match.runs}/${match.wickets}`;
    $("overs").textContent = `${match.overs} overs`;
    $("runRate").textContent = Number(match.runRate).toFixed(2);
    $("legalBalls").textContent = match.legal_balls;
    $("inningsLabel").textContent = `Innings ${match.currentInnings || 1}`;
    const nextInnings = match.nextPredictionInnings || match.currentInnings || 1;
    const nextOver = match.nextPredictionOver ?? 0;
    $("innings").value = nextInnings;
    $("over").value = nextOver;
    $("predictionTarget").textContent = `Predict innings ${nextInnings}, over ${nextOver} (before it starts)`;
  } catch (error) {
    $("connection").textContent = "API unavailable";
    feedback("predictionMessage", error.message, true);
  }
}

$("predictionForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!token) return feedback("predictionMessage", "Login first to submit a prediction.", true);
  try {
    const result = await api("/api/predictions", {
      method: "POST",
      body: JSON.stringify({ innings: Number($("innings").value), over: Number($("over").value), bucket: $("bucket").value })
    });
    feedback("predictionMessage", result.message);
  } catch (error) { feedback("predictionMessage", error.message, true); }
});

async function loadChat() {
  if (!token) return;
  try {
    const data = await api("/api/chat");
    const box = $("chatMessages");
    box.replaceChildren();
    (data.messages || []).forEach(message => {
      const paragraph = document.createElement("p");
      paragraph.className = "chat-item";
      const name = document.createElement("strong");
      name.textContent = message.name;
      paragraph.append(name, document.createTextNode(message.text));
      box.append(paragraph);
    });
    box.scrollTop = box.scrollHeight;
  } catch (error) { feedback("chatMessage", error.message, true); }
}

$("chatForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!token) return feedback("chatMessage", "Login first to send a message.", true);
  const text = $("chatText").value.trim();
  if (!text) return;
  try {
    await api("/api/chat", { method: "POST", body: JSON.stringify({ text }) });
    $("chatText").value = "";
    feedback("chatMessage", "Message sent.");
    loadChat();
  } catch (error) { feedback("chatMessage", error.message, true); }
});

async function loadLeaderboard() {
  try {
    const data = await api("/api/predictions/leaderboard");
    const box = $("leaderboard");
    box.replaceChildren();
    if (!data.leaderboard?.length) { box.textContent = "No completed predictions yet."; return; }
    data.leaderboard.forEach((user, index) => {
      const row = document.createElement("div");
      row.className = "rank-row";
      const rank = document.createElement("span");
      rank.textContent = `#${index + 1}`;
      const name = document.createElement("span");
      name.textContent = user.name;
      const points = document.createElement("strong");
      points.textContent = `${user.points} pts`;
      row.append(rank, name, points);
      box.append(row);
    });
  } catch (error) { $("leaderboard").textContent = error.message; }
}

$("refreshLeaderboard").addEventListener("click", loadLeaderboard);
$("askForm").addEventListener("submit", async event => {
  event.preventDefault();
  const question = $("question").value.trim();
  if (!question) return;
  $("answer").textContent = "Checking match data…";
  try {
    const data = await api("/api/ask", { method: "POST", body: JSON.stringify({ question }) });
    $("answer").textContent = data.answer;
  } catch (error) { $("answer").textContent = error.message; }
});
$("simulateBtn").addEventListener("click", async () => {
  try {
    const data = await api("/api/admin/simulate", { method: "POST" });
    feedback("adminMessage", data.message);
    refreshMatch();
  } catch (error) { feedback("adminMessage", error.message, true); }
});

updateSession();
setMode("login");
refreshMatch();
loadLeaderboard();
connectSocket();
setInterval(refreshMatch, 10000);
setInterval(loadLeaderboard, 30000);