const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "official7-college-football.html"), "utf8");

function appHelpers() {
  const start = html.indexOf("function gameStatKey(stat){");
  const end = html.indexOf("\nfunction importedSeasonRows", start);
  const migrateStart = end + 1;
  const migrateEnd = html.indexOf("\nfunction renderCfbdStats", migrateStart);
  const source = `${html.slice(start, end)}\n${html.slice(migrateStart, migrateEnd)}
globalThis.testHelpers = {filterGameStats, migrateBoardOrder, updateWatchFilmStatOptions};`;
  const context = {
    watchFilmStatFilter: "all",
    document: {
      getElementById() {
        return context.select;
      },
      createElement() {
        return { value: "", textContent: "" };
      }
    },
    select: {
      value: "all",
      options: [],
      replaceChildren() {
        this.options = [];
      },
      appendChild(option) {
        this.options.push(option);
      }
    }
  };
  vm.runInNewContext(source, context);
  return { ...context.testHelpers, context };
}

test("workbook data contains exactly 168 ranked players and preserves source stat values", () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, "data", "official7-board-2027.js"), "utf8"), context);
  const { players, legacyPlayers } = context.window.OFFICIAL7_BOARD_DATA;
  assert.equal(players.length, 168);
  assert.deepEqual(Array.from(players, (player) => player.consensusRank), Array.from({ length: 168 }, (_, index) => index + 1));
  assert.equal(new Set(players.map((player) => player.id)).size, 168);
  assert.ok(players.every((player) => player.name && player.school && player.pos && Number.isSafeInteger(player.positionRank)));
  assert.deepEqual(JSON.parse(JSON.stringify(players[0].stats)), {
    Games: 10,
    Rec: 80,
    "Rec Yds": 1317,
    "Rec TD": 15,
    Avg: 16.5,
    "Rush Yds": 7
  });
  assert.equal(players.find((player) => player.name === "Jordan Seaton").importedStatsNote, "No stats listed (offensive line)");
  assert.ok(legacyPlayers.length > 0);
  assert.equal(new Set([...players, ...legacyPlayers].map((player) => player.id)).size, players.length + legacyPlayers.length);
});

test("board migration keeps a saved personal order and appends new imported prospects by source rank", () => {
  const { migrateBoardOrder } = appHelpers();
  const existing = [
    { type: "player", id: "p2" },
    { type: "divider", id: "tier", label: "My tier" },
    { type: "player", id: "custom" },
    { type: "player", id: "removed" }
  ];
  const players = [
    { id: "p1", consensusRank: 1 },
    { id: "p2", consensusRank: 2 },
    { id: "p3", consensusRank: 3 }
  ];
  assert.equal(JSON.stringify(migrateBoardOrder(existing, players, [{ id: "custom" }])), JSON.stringify([
    existing[0],
    existing[1],
    existing[2],
    { type: "player", id: "p1" },
    { type: "player", id: "p3" }
  ]));
});

test("Watch Film stat options use returned categories and selected filters remain per-game aggregates", () => {
  const { filterGameStats, updateWatchFilmStatOptions, context } = appHelpers();
  const games = [
    { stats: [
      { category: "Passing", statType: "Attempts", stat: 20 },
      { category: "Passing", statType: "Yards", stat: 230 },
      { category: "Rushing", statType: "Attempts", stat: 4 }
    ] }
  ];
  updateWatchFilmStatOptions(games);
  assert.deepEqual(context.select.options.map((option) => option.textContent), [
    "All available stats",
    "Passing · Attempts",
    "Passing · Yards",
    "Rushing · Attempts"
  ]);
  const yards = filterGameStats(games[0].stats, JSON.stringify(["Passing", "Yards"]));
  assert.equal(JSON.stringify(yards), JSON.stringify([{ category: "Passing", statType: "Yards", stat: 230 }]));
  assert.match(html, /<details id="watch-film-game-log-details" open>/);
  assert.match(html, /<select id="watch-film-stat-filter"/);
});

test("Tankathon refresh UI and request bridge are removed", () => {
  const main = fs.readFileSync(path.join(root, "main.js"), "utf8");
  const preload = fs.readFileSync(path.join(root, "preload.js"), "utf8");
  assert.doesNotMatch(html, /tankathon-refresh-btn|refreshTankathonRankings|Refresh Tankathon ranks/);
  assert.doesNotMatch(main, /fetchTankathonBoard|refresh-tankathon-rankings/);
  assert.doesNotMatch(preload, /refreshTankathonRankings|refresh-tankathon-rankings/);
});
