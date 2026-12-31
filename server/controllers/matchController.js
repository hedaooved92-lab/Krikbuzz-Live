
const db = require("../config/db");

const getMatches = (req, res) => {
  try {
    const matches = db.prepare(`
      SELECT
        m.id,
        m.name,
        m.status,
        COALESCE(SUM(b.runs), 0) AS runs,
        COALESCE(SUM(b.wickets), 0) AS wickets,
        COALESCE(SUM(b.is_legal), 0) AS legal_balls
      FROM matches m
      LEFT JOIN balls b ON b.match_id = m.id
      GROUP BY m.id
      ORDER BY m.created_at DESC
    `).all();

    const result = matches.map(match => {
      const overs = Math.floor(match.legal_balls / 6);
      const balls = match.legal_balls % 6;
      const runRate = match.legal_balls > 0
        ? Number((match.runs / (match.legal_balls / 6)).toFixed(2))
        : 0;

      return {
        ...match,
        overs: `${overs}.${balls}`,
        runRate
      };
    });

    res.json({ matches: result });
  } catch (error) {
    console.error("Get matches error:", error);
    res.status(500).json({ message: "Could not fetch matches" });
  }
};

const getMatchBalls = (req, res) => {
  try {
    const { id } = req.params;
    const since = req.query.since === undefined
      ? 0
      : Number(req.query.since);

    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({
        message: "since must be a non-negative integer"
      });
    }

    const match = db.prepare(
      "SELECT id FROM matches WHERE id = ?"
    ).get(id);

    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }

    const balls = db.prepare(`
      SELECT *
      FROM balls
      WHERE match_id = ? AND seq > ?
      ORDER BY seq ASC
    `).all(id, since);

    res.json({ matchId: id, balls });
  } catch (error) {
    console.error("Get match balls error:", error);
    res.status(500).json({ message: "Could not fetch match balls" });
  }
};

module.exports = { getMatches, getMatchBalls };
