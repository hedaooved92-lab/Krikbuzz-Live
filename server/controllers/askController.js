const db = require("../config/db");

function askQuestion(req, res) {
  try {
    const { question } = req.body || {};
    if (typeof question !== "string" || !question.trim() || question.length > 300) {
      return res.status(400).json({ message: "Question must contain 1-300 characters" });
    }

    const latestBall = db.prepare(`
      SELECT innings FROM balls WHERE match_id = 'demo' ORDER BY seq DESC LIMIT 1
    `).get();
    const innings = latestBall ? latestBall.innings : 1;
    const score = db.prepare(`
      SELECT COALESCE(SUM(runs), 0) AS runs,
        COALESCE(SUM(wickets), 0) AS wickets,
        COALESCE(SUM(is_legal), 0) AS legalBalls
      FROM balls WHERE match_id = 'demo' AND innings = ?
    `).get(innings);
    const latest = db.prepare(`
      SELECT commentary FROM balls WHERE match_id = 'demo' ORDER BY seq DESC LIMIT 1
    `).get();

    const overs = Math.floor(score.legalBalls / 6);
    const balls = score.legalBalls % 6;
    const runRate = score.legalBalls
      ? (score.runs / (score.legalBalls / 6)).toFixed(2) : "0.00";
    const q = question.trim().toLowerCase();
    let answer;

    if (q.includes("score") || q.includes("run")) {
      answer = `Innings ${innings}: ${score.runs}/${score.wickets} (${overs}.${balls} overs).`;
    } else if (q.includes("wicket")) {
      answer = `Innings ${innings}: ${score.wickets} wickets have fallen.`;
    } else if (q.includes("over")) {
      answer = `Innings ${innings}: ${overs}.${balls} overs completed.`;
    } else if (q.includes("rate")) {
      answer = `Current run rate: ${runRate}.`;
    } else if (q.includes("latest") || q.includes("last ball")) {
      answer = latest ? `Latest commentary: ${latest.commentary}` : "No ball data available yet.";
    } else {
      answer = "I can answer questions about the current score, runs, wickets, overs, run rate and latest ball only.";
    }
    res.json({ answer, innings });
  } catch (error) {
    console.error("Ask API error:", error);
    res.status(500).json({ message: "Unable to answer question" });
  }
}

module.exports = { askQuestion };