const db = require("../config/db");

function askQuestion(req, res) {
  try {
    const { question } = req.body;

    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        message: "Question is required"
      });
    }

    const match = db.prepare(`
      SELECT
        COALESCE(SUM(runs), 0) AS runs,
        COALESCE(SUM(wickets), 0) AS wickets,
        COALESCE(SUM(is_legal), 0) AS legalBalls,
        COUNT(*) AS totalBalls
      FROM balls
      WHERE match_id = 'demo'
    `).get();

    const latest = db.prepare(`
      SELECT commentary
      FROM balls
      WHERE match_id = 'demo'
      ORDER BY seq DESC
      LIMIT 1
    `).get();

    const overs = Math.floor(match.legalBalls / 6);
    const balls = match.legalBalls % 6;
    const runRate = match.legalBalls
      ? (match.runs / (match.legalBalls / 6)).toFixed(2)
      : "0.00";

    const q = question.toLowerCase();
    let answer;

    if (q.includes("score") || q.includes("run")) {
      answer = `Demo match score: ${match.runs} runs, ${match.wickets} wickets.`;
    } else if (q.includes("wicket")) {
      answer = `Total wickets fallen: ${match.wickets}.`;
    } else if (q.includes("over")) {
      answer = `Overs completed: ${overs}.${balls}.`;
    } else if (q.includes("rate")) {
      answer = `Current run rate: ${runRate}.`;
    } else if (q.includes("latest") || q.includes("last ball")) {
      answer = latest
        ? `Latest commentary: ${latest.commentary}`
        : "No ball data available yet.";
    } else {
      answer = "I can answer questions about the current score, runs, wickets, overs, run rate and latest ball only.";
    }

    return res.json({ answer });

  } catch (error) {
    console.error("Ask API error:", error);
    return res.status(500).json({
      message: "Unable to answer question"
    });
  }
}

module.exports = { askQuestion };