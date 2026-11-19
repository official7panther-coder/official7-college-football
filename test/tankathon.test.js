const test = require("node:test");
const assert = require("node:assert/strict");
const { parseTankathonBoard, TankathonRequestError } = require("../lib/tankathon");
const { matchTankathonRanks } = require("../lib/rankings");

function boardHtml({ invalidRankAt = -1 } = {}) {
  const rows = Array.from({ length: 25 }, (_, index) => {
    const rank = index + 1;
    const displayedRank = rank === invalidRankAt ? "—" : rank;
    return `<div class="mock-row nfl" data-pos="WR">
      <div class="mock-row-pick-number">${displayedRank}</div>
      <div class="mock-row-player"><a href="/nfl/players/prospect-${rank}"><span class="mock-row-name">Prospect ${rank}</span></a></div>
      <div class="mock-row-school-position">WR | School ${rank}</div>
      <div class="mock-row-logo"><img alt="School ${rank}"></div>
      <div class="mock-row-measurements"><div class="height-weight"><div>6'2"</div><div>200 lbs</div></div></div>
    </div>`;
  }).join("");
  return `<div id="big-board"><div class="mock-rows">${rows}</div></div>`;
}

test("parses Tankathon rows into validated ordered rankings", () => {
  const rankings = parseTankathonBoard(boardHtml());
  assert.equal(rankings.length, 25);
  assert.deepEqual(rankings[0], {
    rank: 1,
    slug: "prospect-1",
    name: "Prospect 1",
    position: "WR",
    school: "School 1",
    height: "6'2\"",
    weight: 200
  });
  assert.equal(rankings[24].rank, 25);
});

test("rejects malformed or incomplete Tankathon markup without returning partial ranks", () => {
  assert.throws(() => parseTankathonBoard("<html></html>"), TankathonRequestError);
  assert.throws(() => parseTankathonBoard(boardHtml({ invalidRankAt: 12 })), /prospect row 12/);
});

test("matches Tankathon ranks to the corresponding local player and reports unmatched prospects", () => {
  const rankings = [
    { rank: 1, name: "Jordan Smith", school: "Miami FL", position: "WR" },
    { rank: 2, name: "Jordan Smith", school: "Texas", position: "WR" },
    { rank: 3, name: "Other Prospect", school: "Ohio State", position: "QB" }
  ];
  const players = [
    { id: "miami-player", name: "Jordan Smith", school: "Miami", pos: "WR" },
    { id: "texas-player", name: "Jordan Smith", school: "Texas", pos: "WR" }
  ];

  assert.deepEqual(matchTankathonRanks(rankings, players), {
    rankByPlayerId: { "miami-player": 1, "texas-player": 2 },
    matchedCount: 2,
    unmatchedCount: 1
  });
});
