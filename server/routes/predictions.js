
const express = require("express");
const router = express.Router();

const {
  createPrediction,
  getLeaderboard
} = require("../controllers/predictionController");

const {
  authenticateToken
} = require("../middleware/authMiddleware");

router.post("/", authenticateToken, createPrediction);
router.get("/leaderboard", getLeaderboard);

module.exports = router;
