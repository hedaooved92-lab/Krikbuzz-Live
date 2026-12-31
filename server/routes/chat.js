const express = require("express");
const router = express.Router();

const {
  sendMessage,
  getMessages
} = require("../controllers/chatController");

const {
  authenticateToken
} = require("../middleware/authMiddleware");

router.get("/", authenticateToken, getMessages);
router.post("/", authenticateToken, sendMessage);

module.exports = router;