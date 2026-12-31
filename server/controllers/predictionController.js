const db = require("../config/db");
const predictionModel = require("../models/predictionModel");
const buckets = ["0-5", "6-10", "11+"];

function getBucket(runs) {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

function getCurrentState() {
  const last = db.prepare("SELECT innings FROM balls WHERE match_id='demo' ORDER BY seq DESC LIMIT 1").get();
  if (!last) return { innings: 1, over: 0 };
  const state = db.prepare(`
    SELECT COALESCE(SUM(wickets),0) AS wickets, COALESCE(SUM(is_legal),0) AS legalBalls
    FROM balls WHERE match_id='demo' AND innings=?
  `).get(last.innings);
  if (state.wickets >= 10 || state.legalBalls >= 120) return { innings: last.innings + 1, over: 0 };
  return { innings: last.innings, over: Math.floor(state.legalBalls / 6) };
}

function createPrediction(req, res) {
  try {
    const { innings, over, bucket } = req.body || {};
    if (!Number.isInteger(innings) || innings < 1 || !Number.isInteger(over) || over < 0 || over >= 20 || !buckets.includes(bucket)) {
      return res.status(400).json({ message: "Invalid prediction data" });
    }
    if (!db.prepare("SELECT id FROM matches WHERE id='demo'").get()) return res.status(404).json({ message: "Match not found" });
    const current = getCurrentState();
    if (innings !== current.innings || over !== current.over) {
      return res.status(409).json({ message: "Predict only the next unstarted over", current });
    }
    const started = db.prepare("SELECT 1 FROM balls WHERE match_id='demo' AND innings=? AND over_number=? LIMIT 1").get(innings, over);
    if (started) return res.status(409).json({ message: "This over has already started" });
    predictionModel.createPrediction(req.user.id, "demo", innings, over, bucket);
    return res.status(201).json({ message: "Prediction submitted successfully" });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ message: "You already predicted this over" });
    console.error("Prediction error:", error);
    return res.status(500).json({ message: "Prediction failed" });
  }
}

function getLeaderboard(req, res) {
  try {
    const scores = new Map();
    for (const prediction of predictionModel.getPredictions()) {
      if (!scores.has(prediction.user_id)) scores.set(prediction.user_id, {
        userId: prediction.user_id, name: prediction.name, points: 0, correctPredictions: 0
      });
      const result = db.prepare(`
        SELECT COALESCE(SUM(runs),0) AS totalRuns, COALESCE(SUM(is_legal),0) AS legalBalls
        FROM balls WHERE match_id=? AND innings=? AND over_number=?
      `).get(prediction.match_id, prediction.innings, prediction.over_number);
      const laterInnings = db.prepare("SELECT 1 FROM balls WHERE match_id=? AND innings>? LIMIT 1").get(prediction.match_id, prediction.innings);
      const inningsEnded = db.prepare("SELECT 1 FROM balls WHERE match_id=? AND innings=? GROUP BY innings HAVING SUM(wickets)>=10 OR SUM(is_legal)>=120").get(prediction.match_id, prediction.innings);
      if (result.legalBalls < 6 && !laterInnings && !inningsEnded) continue;
      const actualIndex = buckets.indexOf(getBucket(result.totalRuns));
      const predictedIndex = buckets.indexOf(prediction.bucket);
      const score = predictedIndex === actualIndex ? 10 : Math.abs(predictedIndex-actualIndex) === 1 ? 3 : 0;
      const user = scores.get(prediction.user_id);
      user.points += score;
      if (score === 10) user.correctPredictions++;
    }
    return res.json({ leaderboard: [...scores.values()].sort((a,b) => b.points-a.points || a.name.localeCompare(b.name)) });
  } catch (error) {
    console.error("Leaderboard error:", error);
    return res.status(500).json({ message: "Leaderboard failed" });
  }
}
module.exports = { createPrediction, getLeaderboard };