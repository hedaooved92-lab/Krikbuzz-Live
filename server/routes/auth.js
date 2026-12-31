const express = require("express");
const router = express.Router();
const { signup, login } = require("../controllers/authController");
const createRateLimiter = require("../middleware/rateLimit");

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many authentication attempts. Try again in 15 minutes."
});

router.post("/signup", authLimiter, signup);
router.post("/login", authLimiter, login);
module.exports = router;