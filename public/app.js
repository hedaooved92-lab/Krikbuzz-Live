const $ = (id) => document.getElementById(id);
let token = localStorage.getItem('krikbuzz_token') || '';
let currentUser = JSON.parse(localStorage.getItem('krikbuzz_user') || 'null');
let authMode = 'login';
let socket;
let lastSeq = 0;
const api = async (path, options = {}) => {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || `Request failed (${response.status})`);
  return data;
};
function feedback(id, message, bad = false) { $(id).textContent = message; $(id).style.color = bad ? '#ff8997' : ''; }
function setMode(mode) {
  authMode = mode;
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  $('nameWrap').classList.toggle('hidden', mode !== 'signup');
  $('name').required = mode === 'signup';
  $('authSubmit').textContent = mode === 'signup' ? 'Create account' : 'Login';
}
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
function updateSession() {
  const signedIn = Boolean(token && currentUser);
  $('authPanel').classList.toggle('hidden', signedIn);
  $('logoutBtn').classList.toggle('hidden', !signedIn);
  $('adminPanel').classList.toggle('hidden', !signedIn || currentUser.role !== 'admin');
  if (signedIn) loadChat();
}
$('authForm').addEventListener('submit', async e => {
  e.preventDefault(); feedback('authMessage', '');
  try {
    const body = { email: $('email').value.trim(), password: $('password').value };
    if (authMode === 'signup') { body.name = $('name').value.trim(); await api('/api/auth/signup', { method: 'POST', body: JSON.stringify(body) }); }
    const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: body.email, password: body.password }) });
    token = data.token; currentUser = data.user;
    localStorage.setItem('krikbuzz_token', token); localStorage.setItem('krikbuzz_user', JSON.stringify(currentUser));
    updateSession(); feedback('authMessage', `Welcome, ${currentUser.name}.`); loadChat();
  } catch (err) { feedback('authMessage', err.message, true); }
});
$('logoutBtn').addEventListener('click', () => { token = ''; currentUser = null; localStorage.removeItem('krikbuzz_token'); localStorage.removeItem('krikbuzz_user'); updateSession(); });
function connectSocket() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(`${protocol}//${location.host}/ws?matchId=demo&since=${lastSeq}`);
  socket.addEventListener('open', () => $('connection').classList.add('online'));
  socket.addEventListener('close', () => { $('connection').classList.remove('online'); setTimeout(connectSocket, 2500); });
  socket.addEventListener('error', () => socket.close());
  socket.addEventListener('message', event => { try { const msg = JSON.parse(event.data); if (msg.type === 'ball') { lastSeq = Math.max(lastSeq, Number(msg.data.seq) || 0); $('commentary').textContent = msg.data.commentary || 'Ball update received'; $('lastBall').textContent = `${msg.data.over}.${msg.data.ball}`; refreshMatch(); } } catch {} });
}
async function refreshMatch() {
  try {
    const data = await api('/api/matches'); const m = (data.matches || []).find(x => x.id === 'demo'); if (!m) return;
    $('matchName').textContent = m.name; $('score').textContent = `${m.runs}/${m.wickets}`; $('overs').textContent = `${m.overs} overs`; $('runRate').textContent = Number(m.runRate).toFixed(2); $('legalBalls').textContent = m.legal_balls;
  } catch (err) { $('connection').textContent = 'API unavailable'; }
}
$('predictionForm').addEventListener('submit', async e => { e.preventDefault(); if (!token) return feedback('predictionMessage', 'Login first to submit a prediction.', true); try { const result = await api('/api/predictions', { method: 'POST', body: JSON.stringify({ innings: Number($('innings').value), over: Number($('over').value), bucket: $('bucket').value }) }); feedback('predictionMessage', result.message); } catch (err) { feedback('predictionMessage', err.message, true); } });
async function loadChat() { if (!token) return; try { const data = await api('/api/chat'); const box = $('chatMessages'); box.innerHTML = ''; (data.messages || []).forEach(m => { const p = document.createElement('p'); p.className = 'chat-item'; const name = document.createElement('strong'); name.textContent = m.name; p.append(name, document.createTextNode(m.text)); box.append(p); }); box.scrollTop = box.scrollHeight; } catch (err) { feedback('chatMessage', err.message, true); } }
$('chatForm').addEventListener('submit', async e => { e.preventDefault(); if (!token) return feedback('chatMessage', 'Login first to send a message.', true); const text = $('chatText').value.trim(); if (!text) return; try { await api('/api/chat', { method: 'POST', body: JSON.stringify({ text }) }); $('chatText').value = ''; feedback('chatMessage', 'Message sent.'); loadChat(); } catch (err) { feedback('chatMessage', err.message, true); } });
async function loadLeaderboard() { try { const data = await api('/api/predictions/leaderboard'); const box = $('leaderboard'); box.innerHTML = ''; if (!data.leaderboard?.length) { box.textContent = 'No completed predictions yet.'; return; } data.leaderboard.forEach((u, i) => { const row = document.createElement('div'); row.className = 'rank-row'; const rank = document.createElement('span'); rank.textContent = `#${i + 1}`; const name = document.createElement('span'); name.textContent = u.name; const pts = document.createElement('strong'); pts.textContent = `${u.points} pts`; row.append(rank, name, pts); box.append(row); }); } catch (err) { $('leaderboard').textContent = err.message; } }
$('refreshLeaderboard').addEventListener('click', loadLeaderboard);
$('askForm').addEventListener('submit', async e => { e.preventDefault(); const question = $('question').value.trim(); if (!question) return; $('answer').textContent = 'Thinking…'; try { const data = await api('/api/ask', { method: 'POST', body: JSON.stringify({ question }) }); $('answer').textContent = data.answer; } catch (err) { $('answer').textContent = err.message; } });
$('simulateBtn').addEventListener('click', async () => { try { const data = await api('/api/admin/simulate', { method: 'POST' }); feedback('adminMessage', data.message); } catch (err) { feedback('adminMessage', err.message, true); } });
updateSession(); setMode('login'); refreshMatch(); loadLeaderboard(); connectSocket(); setInterval(refreshMatch, 10000); setInterval(loadLeaderboard, 30000);
