
const db = require("../config/db");
const predictionModel = require("../models/predictionModel");

const buckets = ["0-5", "6-10", "11+"];

function getBucket(runs) {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

function createPrediction(req, res) {
  try {
    const { innings, over, bucket } = req.body;
    const matchId = "demo";

    if (
      !Number.isInteger(innings) || innings < 1 ||
      !Number.isInteger(over) || over < 0 ||
      !buckets.includes(bucket)
    ) {
      return res.status(400).json({ message: "Invalid prediction data" });
    }

    const match = db.prepare(
      "SELECT id FROM matches WHERE id = ?"
    ).get(matchId);

    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    const started = db.prepare(`
      SELECT 1 FROM balls
      WHERE match_id = ? AND innings = ? AND over_number = ?
      LIMIT 1
    `).get(matchId, innings, over);

    if (started) {
      return res.status(409).json({
        message: "This over has already started"
      });
    }

    predictionModel.createPrediction(
      req.user.id, matchId, innings, over, bucket
    );

    return res.status(201).json({
      message: "Prediction submitted successfully"
    });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({
        message: "You already predicted this over"
      });
    }

    console.error(error);
    return res.status(500).json({ message: "Prediction failed" });
  }
}

function getLeaderboard(req, res) {
  try {
    const predictions = predictionModel.getPredictions();
    const scores = new Map();

    for (const prediction of predictions) {
      if (!scores.has(prediction.user_id)) {
        scores.set(prediction.user_id, {
          userId: prediction.user_id,
          name: prediction.name,
          points: 0,
          correctPredictions: 0
        });
      }

      const result = db.prepare(`
        SELECT
          COALESCE(SUM(runs), 0) AS totalRuns,
          SUM(is_legal) AS legalBalls
        FROM balls
        WHERE match_id = ?
          AND innings = ?
          AND over_number = ?
      `).get(
        prediction.match_id,
        prediction.innings,
        prediction.over_number
      );

      // Score only completed overs.
      if ((result.legalBalls || 0) < 6) continue;

      const actual = getBucket(result.totalRuns);
      const predictedIndex = buckets.indexOf(prediction.bucket);
      const actualIndex = buckets.indexOf(actual);

      const score = predictedIndex === actualIndex
        ? 10
        : Math.abs(predictedIndex - actualIndex) === 1 ? 3 : 0;

      const userScore = scores.get(prediction.user_id);
      userScore.points += score;

      if (score === 10) userScore.correctPredictions++;
    }

    const leaderboard = [...scores.values()]
      .sort((a, b) => b.points - a.points);

    return res.json({ leaderboard });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Leaderboard failed" });
  }
}

module.exports = { createPrediction, getLeaderboard };
