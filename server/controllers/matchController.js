const db = require("../config/db");

const getMatches = (req, res) => {
  try {
    const matches = db.prepare(`
      SELECT m.id,m.name,m.status,
        COALESCE(current.runs,0) AS runs,
        COALESCE(current.wickets,0) AS wickets,
        COALESCE(current.legal_balls,0) AS legal_balls,
        COALESCE(current.innings,1) AS currentInnings,
        COALESCE(current.last_over,-1) AS last_over
      FROM matches m
      LEFT JOIN (
        SELECT b.match_id,b.innings,SUM(b.runs) AS runs,
          SUM(b.wickets) AS wickets,SUM(b.is_legal) AS legal_balls,
          MAX(b.over_number) AS last_over
        FROM balls b
        JOIN (SELECT match_id,MAX(seq) AS max_seq FROM balls GROUP BY match_id) latest
          ON latest.match_id=b.match_id
        JOIN balls last_ball ON last_ball.match_id=latest.match_id
          AND last_ball.seq=latest.max_seq AND last_ball.innings=b.innings
        GROUP BY b.match_id,b.innings
      ) current ON current.match_id=m.id
      ORDER BY m.created_at DESC
    `).all();
    const result = matches.map(match => {
      const legalBalls = Number(match.legal_balls) || 0;
      const runs = Number(match.runs) || 0;
      const wickets = Number(match.wickets) || 0;
      const innings = Number(match.currentInnings);
      const ended = wickets >= 10 || legalBalls >= 120;
      const nextPredictionInnings = ended ? innings + 1 : innings;
      const nextPredictionOver = ended || legalBalls === 0 ? 0 : Number(match.last_over) + 1;
      const overs = Math.floor(legalBalls / 6);
      const balls = legalBalls % 6;
      const runRate = legalBalls ? Number((runs / (legalBalls / 6)).toFixed(2)) : 0;
      return { id:match.id,name:match.name,status:match.status,runs,wickets,legal_balls:legalBalls,
        currentInnings:innings,nextPredictionInnings,nextPredictionOver,
        overs:`${overs}.${balls}`,runRate };
    });
    return res.json({ matches: result });
  } catch (error) {
    console.error("Get matches error:", error);
    return res.status(500).json({ message: "Could not fetch matches" });
  }
};

const getMatchBalls = (req, res) => {
  try {
    const { id } = req.params;
    const since = req.query.since === undefined ? 0 : Number(req.query.since);
    if (!Number.isSafeInteger(since) || since < 0) return res.status(400).json({ message: "since must be a non-negative integer" });
    if (!db.prepare("SELECT id FROM matches WHERE id=?").get(id)) return res.status(404).json({ message: "Match not found" });
    const balls = db.prepare("SELECT seq,innings,over_number,ball_number,runs,wickets,is_legal,commentary,created_at FROM balls WHERE match_id=? AND seq>? ORDER BY seq ASC").all(id, since);
    return res.json({ matchId:id,balls });
  } catch (error) {
    console.error("Get match balls error:", error);
    return res.status(500).json({ message: "Could not fetch match balls" });
  }
};
module.exports = { getMatches, getMatchBalls };