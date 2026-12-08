const test = require("node:test");
const assert = require("node:assert/strict");
const { parseEspnGameId, normalizeSummary, getGamePlays } = require("../lib/espn-pbp");

const summary = {
  header: { competitions: [{ date: "2026-11-08T20:00Z", competitors: [
    { homeAway: "home", score: "24", team: { displayName: "Miami Hurricanes" } },
    { homeAway: "away", score: "31", team: { displayName: "Notre Dame Fighting Irish" } }
  ] }] },
  drives: { previous: [
    { team: { displayName: "Notre Dame" }, description: "5 plays, 30 yards", plays: [
      { id: "1", sequenceNumber: "10", period: { number: 1 }, clock: { displayValue: "14:52" }, type: { text: "Pass Incompletion" }, text: "C.Carr pass incomplete to J.Smith.", start: { shortDownDistanceText: "1st & 10" } },
      { id: "2", sequenceNumber: "20", period: { number: 3 }, clock: { displayValue: "9:10" }, type: { text: "Pass Interception Return" }, text: "C.Carr pass intercepted by K.Jones.", scoringPlay: false }
    ] }
  ] }
};

test("finds the ESPN game id in common link shapes", () => {
  assert.equal(parseEspnGameId("401752889"), "401752889");
  assert.equal(parseEspnGameId("https://www.espn.com/college-football/playbyplay/_/gameId/401752889"), "401752889");
  assert.equal(parseEspnGameId("https://www.espn.com/college-football/game/_/gameId/401752889/notre-dame-miami"), "401752889");
  assert.equal(parseEspnGameId("https://x.com/a?event=401752889"), "401752889");
  assert.throws(() => parseEspnGameId("https://example.com/nothing"), /No ESPN game ID/);
  assert.throws(() => parseEspnGameId(""), /Paste an ESPN/);
});

test("normalizes ESPN summary drives into plays with period and half", () => {
  const game = normalizeSummary(summary, "401752889");
  assert.equal(game.title, "Notre Dame Fighting Irish at Miami Hurricanes");
  assert.equal(game.plays.length, 2);
  assert.deepEqual([game.plays[0].period, game.plays[0].half, game.plays[0].clock], [1, 1, "14:52"]);
  assert.deepEqual([game.plays[1].period, game.plays[1].half], [3, 2]);
  assert.match(game.plays[1].text, /intercepted/);
});

test("loads plays through a fetch implementation and reports empty games", async () => {
  const ok = await getGamePlays("401752889", async () => Response.json(summary));
  assert.equal(ok.plays.length, 2);
  await assert.rejects(getGamePlays("401752889", async () => Response.json({ drives: {} })), /no play-by-play/);
  await assert.rejects(getGamePlays("401752889", async () => new Response("", { status: 404 })), /did not find/);
});
