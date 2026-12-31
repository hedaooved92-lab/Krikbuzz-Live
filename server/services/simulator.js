const db = require("../config/db");

const OVERS_PER_INNINGS = 20;
const WICKETS_PER_INNINGS = 10;
const LEGAL_BALLS_PER_INNINGS = OVERS_PER_INNINGS * 6;

function createSimulator(broadcastBall) {
  let timer = null;
  const outcomes = [
    { runs: 0, wickets: 0, isLegal: 1, commentary: "Defended safely. No run." },
    { runs: 1, wickets: 0, isLegal: 1, commentary: "Quick single taken." },
    { runs: 2, wickets: 0, isLegal: 1, commentary: "Good running between the wickets. Two runs." },
    { runs: 3, wickets: 0, isLegal: 1, commentary: "Excellent running. Three runs." },
    { runs: 4, wickets: 0, isLegal: 1, commentary: "FOUR! Beautiful boundary." },
    { runs: 6, wickets: 0, isLegal: 1, commentary: "SIX! Massive hit over the boundary." },
    { runs: 0, wickets: 1, isLegal: 1, commentary: "OUT! Wicket falls." },
    { runs: 1, wickets: 0, isLegal: 0, commentary: "Wide ball. One extra run." }
  ];

  function generateBall() {
    if (!db.prepare("SELECT id FROM matches WHERE id='demo'").get()) return null;
    const last = db.prepare("SELECT seq, innings FROM balls WHERE match_id='demo' ORDER BY seq DESC LIMIT 1").get();
    let innings = last ? last.innings : 1;
    let state = db.prepare(`
      SELECT COALESCE(SUM(wickets),0) AS wickets, COALESCE(SUM(is_legal),0) AS legalBalls
      FROM balls WHERE match_id='demo' AND innings=?
    `).get(innings);

    if (state.wickets >= WICKETS_PER_INNINGS || state.legalBalls >= LEGAL_BALLS_PER_INNINGS) {
      innings += 1;
      state = { wickets: 0, legalBalls: 0 };
    }

    const outcome = outcomes[Math.floor(Math.random() * outcomes.length)];
    const safeOutcome = outcome.wickets && state.wickets >= WICKETS_PER_INNINGS ? outcomes[0] : outcome;
    const seq = (last ? last.seq : 0) + 1;
    const overNumber = Math.floor(state.legalBalls / 6);
    const ballNumber = (state.legalBalls % 6) + 1;

    db.prepare(`
      INSERT INTO balls (match_id,seq,innings,over_number,ball_number,runs,wickets,is_legal,commentary)
      VALUES (?,?,?,?,?,?,?,?,?)
    `).run("demo", seq, innings, overNumber, ballNumber, safeOutcome.runs,
      safeOutcome.wickets, safeOutcome.isLegal, safeOutcome.commentary);

    const ball = { seq, innings, over: overNumber, ball: ballNumber,
      runs: safeOutcome.runs, wickets: safeOutcome.wickets,
      isLegal: Boolean(safeOutcome.isLegal), commentary: safeOutcome.commentary };
    broadcastBall("demo", ball);
    console.log(`Demo ball #${seq}: innings ${innings}, ${safeOutcome.commentary}`);
    return ball;
  }

  function start() {
    if (timer) return;
    console.log("Live cricket simulator started.");
    generateBall();
    timer = setInterval(generateBall, 3000);
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; console.log("Live cricket simulator stopped."); }
  }
  return { start, stop, generateBall };
}
module.exports = createSimulator;