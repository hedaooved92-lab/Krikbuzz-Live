
const express = require("express");
const router = express.Router();

const {
  getMatches,
  getMatchBalls
} = require("../controllers/matchController");

router.get("/", getMatches);
router.get("/:id/balls", getMatchBalls);

module.exports = router;
