const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

// Database
const db = require("./config/db");

// Routes
const healthRoutes = require("./routes/health");
const authRoutes = require("./routes/auth");
const matchesRoutes = require("./routes/matches");
const predictionRoutes = require("./routes/predictions");
const chatRoutes = require("./routes/chat");
const askRoutes = require("./routes/ask");
const createAdminRoutes = require("./routes/admin");

// Services
const ensureDemoMatch = require("./services/seedDemo");
const createWebSocketHub = require("./websocket/hub");
const createSimulator = require("./services/simulator");

// Express application
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

// API routes
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchesRoutes);
app.use("/api/predictions", predictionRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/ask", askRoutes);

// Initialize demo match
ensureDemoMatch();

// HTTP server
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Krikbuzz Live server running on port ${PORT}`);
});

// WebSocket integration
const liveHub = createWebSocketHub(server, db);

// Cricket simulator
const simulator = createSimulator(liveHub.broadcastBall);

app.use("/api/admin", createAdminRoutes(simulator));

simulator.start();
// Export application
module.exports = app;
