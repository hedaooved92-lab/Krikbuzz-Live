const express = require("express");
const router = express.Router();

const {
  authenticateToken,
  requireAdmin
} = require("../middleware/authMiddleware");

module.exports = function createAdminRoutes(simulator) {
  router.post(
    "/simulate",
    authenticateToken,
    requireAdmin,
    (req, res) => {
      try {
        simulator.generateBall();

        res.status(201).json({
          message: "Ball simulated successfully"
        });
      } catch (error) {
        console.error("Simulation error:", error);
        res.status(500).json({
          message: "Simulation failed"
        });
      }
    }
  );

  return router;
};