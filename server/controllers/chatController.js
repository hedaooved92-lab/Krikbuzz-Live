const db = require("../config/db");

db.exec(`
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

const rateLimits = new Map();
const blockedPatterns = [
  /\bkill\s+(you|u|yourself)\b/i,
  /\bi('ll| will)\s+(hurt|attack|beat)\s+(you|u)\b/i,
  /\bgo\s+die\b/i,
  /\b(n[i1]gg[ae]r|f[a@]gg[o0]t)\b/i
];

function sendMessage(req, res) {
  try {
    const userId = req.user.id;
    const text = req.body && req.body.text;
    if (typeof text !== "string" || !text.trim() || text.trim().length > 500) {
      return res.status(400).json({ message: "Message must contain 1-500 characters" });
    }
    const now = Date.now();
    const recent = (rateLimits.get(userId) || []).filter(time => now - time < 10000);
    if (recent.length >= 5) return res.status(429).json({ message: "Too many messages. Try again later." });
    const cleanText = text.trim();
    if (blockedPatterns.some(pattern => pattern.test(cleanText))) return res.status(422).json({ message: "Message blocked by moderation" });
    recent.push(now);
    rateLimits.set(userId, recent);
    const result = db.prepare("INSERT INTO chat_messages (user_id,text) VALUES (?,?)").run(userId, cleanText);
    return res.status(201).json({ message: "Message sent", id: result.lastInsertRowid });
  } catch (error) {
    console.error("Chat error:", error);
    return res.status(500).json({ message: "Could not send message" });
  }
}

function getMessages(req, res) {
  try {
    const messages = db.prepare(`
      SELECT c.id,c.text,u.name,c.created_at FROM chat_messages c
      JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 50
    `).all();
    return res.json({ messages: messages.reverse() });
  } catch (error) {
    console.error("Chat read error:", error);
    return res.status(500).json({ message: "Could not load messages" });
  }
}
module.exports = { sendMessage, getMessages };