
const db = require("../config/db");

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
    const match = db.prepare(
      "SELECT id FROM matches WHERE id = ?"
    ).get("demo");

    if (!match) return;

    const lastBall = db.prepare(`
      SELECT seq, innings, over_number, ball_number
      FROM balls
      WHERE match_id = ?
      ORDER BY seq DESC
      LIMIT 1
    `).get("demo");

    const seq = lastBall ? lastBall.seq + 1 : 1;
    const innings = lastBall ? lastBall.innings : 1;

    let overNumber = lastBall ? lastBall.over_number : 0;
    let ballNumber = lastBall ? lastBall.ball_number : 0;

    const outcome = outcomes[Math.floor(Math.random() * outcomes.length)];

    if (outcome.isLegal) {
      ballNumber += 1;

      if (ballNumber > 6) {
        overNumber += 1;
        ballNumber = 1;
      }
    }

    const insertBall = db.prepare(`
      INSERT INTO balls (
        match_id,
        seq,
        innings,
        over_number,
        ball_number,
        runs,
        wickets,
        is_legal,
        commentary
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertBall.run(
      "demo",
      seq,
      innings,
      overNumber,
      ballNumber,
      outcome.runs,
      outcome.wickets,
      outcome.isLegal,
      outcome.commentary
    );

    const ball = {
      seq,
      innings,
      over: overNumber,
      ball: ballNumber,
      runs: outcome.runs,
      wickets: outcome.wickets,
      isLegal: Boolean(outcome.isLegal),
      commentary: outcome.commentary
    };

    broadcastBall("demo", ball);

    console.log(
      `Demo ball #${seq}: ${outcome.commentary}`
    );
  }

  function start() {
    if (timer) {
      console.log("Simulator is already running.");
      return;
    }

    console.log("Live cricket simulator started.");

    generateBall();

    timer = setInterval(generateBall, 3000);
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
      console.log("Live cricket simulator stopped.");
    }
  }

  return {
    start,
    stop,
    generateBall
  };
}

module.exports = createSimulator;
