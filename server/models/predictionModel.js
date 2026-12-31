
const db = require("../config/db");

db.exec(`
  CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    match_id TEXT NOT NULL,
    innings INTEGER NOT NULL,
    over_number INTEGER NOT NULL,
    bucket TEXT NOT NULL CHECK(bucket IN ('0-5', '6-10', '11+')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, match_id, innings, over_number),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(match_id) REFERENCES matches(id)
  );
`);

function createPrediction(userId, matchId, innings, over, bucket) {
  return db.prepare(`
    INSERT INTO predictions
    (user_id, match_id, innings, over_number, bucket)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, matchId, innings, over, bucket);
}

function getPredictions() {
  return db.prepare(`
    SELECT p.*, u.name
    FROM predictions p
    JOIN users u ON u.id = p.user_id
    ORDER BY p.created_at ASC
  `).all();
}

module.exports = { createPrediction, getPredictions };
