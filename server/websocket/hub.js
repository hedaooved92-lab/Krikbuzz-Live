const WebSocket = require("ws");

function createWebSocketHub(server, db) {
  const wss = new WebSocket.Server({
    server,
    path: "/ws"
  });

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url, "http://localhost");

    const matchId = url.searchParams.get("matchId") || "demo";
    const sinceValue = Number(url.searchParams.get("since") || 0);

    if (!Number.isSafeInteger(sinceValue) || sinceValue < 0) {
      ws.close(1008, "Invalid sequence number");
      return;
    }

    const match = db.prepare(
      "SELECT id FROM matches WHERE id = ?"
    ).get(matchId);

    if (!match) {
      ws.close(1008, "Match not found");
      return;
    }

    ws.matchId = matchId;

    // Replay missed balls before sending live updates.
    const missedBalls = db.prepare(`
      SELECT
        seq,
        innings,
        over_number AS over,
        ball_number AS ball,
        runs,
        wickets,
        is_legal AS isLegal,
        commentary
      FROM balls
      WHERE match_id = ? AND seq > ?
      ORDER BY seq ASC
    `).all(matchId, sinceValue);

    for (const ball of missedBalls) {
      if (ws.readyState !== WebSocket.OPEN) break;

      ws.send(JSON.stringify({
        type: "ball",
        matchId,
        data: ball
      }));
    }

    ws.on("error", (error) => {
      console.error("WebSocket client error:", error.message);
    });

    ws.on("close", () => {
      console.log(`WebSocket disconnected: ${matchId}`);
    });
  });

  function broadcastBall(matchId, ball) {
    const message = JSON.stringify({
      type: "ball",
      matchId,
      data: ball
    });

    wss.clients.forEach((client) => {
      if (
        client.readyState === WebSocket.OPEN &&
        client.matchId === matchId
      ) {
        client.send(message);
      }
    });
  }

  console.log("WebSocket hub initialized at /ws");

  return {
    wss,
    broadcastBall
  };
}

module.exports = createWebSocketHub;