const WebSocket = require("ws");

function createWebSocketHub(server, db) {
  const wss = new WebSocket.Server({ server, path: "/ws", maxPayload: 1024 });
  wss.on("connection", (ws, req) => {
    const url = new URL(req.url, "http://localhost");
    const matchId = url.searchParams.get("matchId") || "demo";
    const rawSince = url.searchParams.get("since") || "0";
    const sinceValue = Number(rawSince);
    if (!Number.isSafeInteger(sinceValue) || sinceValue < 0) {
      ws.close(1008, "Invalid sequence number");
      return;
    }
    const match = db.prepare("SELECT id FROM matches WHERE id=?").get(matchId);
    if (!match) {
      ws.close(1008, "Match not found");
      return;
    }
    ws.matchId = matchId;
    ws.on("error", error => console.error("WebSocket client error:", error.message));
    ws.on("close", () => console.log(`WebSocket disconnected: ${matchId}`));

    const missedBalls = db.prepare(`
      SELECT seq, innings, over_number AS over, ball_number AS ball, runs,
        wickets, is_legal AS isLegal, commentary
      FROM balls WHERE match_id=? AND seq>? ORDER BY seq ASC
    `).all(matchId, sinceValue);
    for (const ball of missedBalls) {
      if (ws.readyState !== WebSocket.OPEN) break;
      ws.send(JSON.stringify({ type: "ball", matchId, data: ball }));
    }
  });

  function broadcastBall(matchId, ball) {
    const message = JSON.stringify({ type: "ball", matchId, data: ball });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN && client.matchId === matchId) {
        try { client.send(message); } catch (error) { console.error("WebSocket send failed:", error.message); }
      }
    }
  }
  return { wss, broadcastBall };
}
module.exports = createWebSocketHub;