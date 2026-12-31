
const db = require("../config/db");

function ensureDemoMatch() {
  db.prepare(`
    INSERT OR IGNORE INTO matches (id, name, status)
    VALUES (?, ?, ?)
  `).run("demo", "Krikbuzz Live Demo", "live");
}

module.exports = ensureDemoMatch;
