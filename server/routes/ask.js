const express = require("express");
const router = express.Router();
const { askQuestion } = require("../controllers/askController");
const createRateLimiter = require("../middleware/rateLimit");

router.post("/", createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: "Too many assistant requests. Try again shortly."
}), askQuestion);
module.exports = router;