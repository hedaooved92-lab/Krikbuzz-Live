const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET is required and must contain at least 32 characters.");
}

const db = require("./config/db");
const healthRoutes = require("./routes/health");
const authRoutes = require("./routes/auth");
const matchesRoutes = require("./routes/matches");
const predictionRoutes = require("./routes/predictions");
const chatRoutes = require("./routes/chat");
const askRoutes = require("./routes/ask");
const createAdminRoutes = require("./routes/admin");
const ensureDemoMatch = require("./services/seedDemo");
const createWebSocketHub = require("./websocket/hub");
const createSimulator = require("./services/simulator");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
const allowedOrigins = (process.env.CORS_ORIGIN || "").split(",").map(x => x.trim()).filter(Boolean);
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "../public")));

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchesRoutes);
app.use("/api/predictions", predictionRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/ask", askRoutes);

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && "body" in err) return res.status(400).json({ message: "Invalid JSON body" });
  if (err.type === "entity.too.large") return res.status(413).json({ message: "Request body too large" });
  console.error("Request error:", err);
  return res.status(500).json({ message: "Internal server error" });
});

ensureDemoMatch();
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => console.log(`Krikbuzz Live server running on port ${PORT}`));
const liveHub = createWebSocketHub(server, db);
const simulator = createSimulator(liveHub.broadcastBall);
app.use("/api/admin", createAdminRoutes(simulator));
simulator.start();

function shutdown() {
  simulator.stop();
  liveHub.wss.close();
  server.close(() => { db.close(); process.exit(0); });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
module.exports = app;