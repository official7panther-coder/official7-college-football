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
  const migrateEnd = html.indexOf("\nfunction updateWatchFilmStatsStatus", migrateStart);
  const source = `${html.slice(start, end)}\n${html.slice(migrateStart, migrateEnd)}
globalThis.testHelpers = {
  filterGameStats,
  filterVideoClips,
  groupStatsByCategory,
  migrateBoardOrder,
  updateWatchFilmStatOptions,
  updateWatchFilmWeekOptions,
  visibleGameLogGames
};`;
  const context = {
    watchFilmStatFilter: "all",
  activeVideoGameFilter: "all",
    document: {
    getElementById(id) {
      return id === "watch-film-week-select" ? context.weekSelect : context.statSelect;
      },
      createElement() {
        return { value: "", textContent: "" };
      }
    },
  statSelect: {
      value: "all",
      options: [],
      replaceChildren() {
        this.options = [];
      },
      appendChild(option) {
        this.options.push(option);
      }
    },
    weekSelect: {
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

test("Watch Film has collapsible stats and a week picker linked to one game's result, totals, and film", () => {
  const { filterGameStats, updateWatchFilmStatOptions, updateWatchFilmWeekOptions, visibleGameLogGames, context } = appHelpers();
  const games = [
    { id: "401000001", gameKey: "espn:2026:401000001", week: 1, opponent: "Texas", score: "20-17", result: "W", stats: [
      { category: "Passing", statType: "Attempts", stat: 20 },
      { category: "Passing", statType: "Yards", stat: 230 },
      { category: "Rushing", statType: "Attempts", stat: 4 }
    ] },
    { id: "401000002", gameKey: "espn:2026:401000002", week: 2, opponent: "Oregon", score: "14-24", result: "L", stats: [
      { category: "Passing", statType: "Attempts", stat: 18 }
    ] }
  ];
  updateWatchFilmWeekOptions(games);
  updateWatchFilmStatOptions(games);
  assert.deepEqual(context.weekSelect.options.map((option) => option.textContent), [
    "All games",
    "Week 1 · Texas · 20-17 · W",
    "Week 2 · Oregon · 14-24 · L"
  ]);
  context.activeVideoGameFilter = "espn:2026:401000002";
  updateWatchFilmWeekOptions(games);
  assert.equal(context.weekSelect.value, "espn:2026:401000002");
  assert.equal(JSON.stringify(visibleGameLogGames(games, context.weekSelect.value)), JSON.stringify([games[1]]));
  assert.equal(visibleGameLogGames(games, "all").length, games.length);
  assert.deepEqual(context.statSelect.options.map((option) => option.textContent), [
    "All available stats",
    "Passing · Attempts",
    "Passing · Yards",
    "Rushing · Attempts",
    "Incompletions"
  ]);
  const yards = filterGameStats(games[0].stats, JSON.stringify(["Passing", "Yards"]));
  assert.equal(JSON.stringify(yards), JSON.stringify([{ category: "Passing", statType: "Yards", stat: 230 }]));
  assert.match(html, /<details id="watch-film-game-log-details" open>/);
  assert.match(html, /<details id="watch-film-season-details" open>/);
  assert.match(html, /<select id="watch-film-week-select"/);
  assert.match(html, /<select id="watch-film-stat-filter"/);
});

test("Watch Film filters clips by selected game and stat and groups stats into accordions", () => {
  const { filterVideoClips, groupStatsByCategory } = appHelpers();
  const clips = [
    { id: "pass", gameKey: "espn:2026:1", statKey: JSON.stringify(["Passing", "Attempts"]) },
    { id: "rush", gameKey: "espn:2026:1", statKey: JSON.stringify(["Rushing", "Attempts"]) },
    { id: "other-game", gameKey: "espn:2026:2", statKey: JSON.stringify(["Passing", "Attempts"]) }
  ];
  assert.deepEqual(
    JSON.parse(JSON.stringify(filterVideoClips(clips, "espn:2026:1", JSON.stringify(["Passing", "Attempts"])))),
    [clips[0]]
  );
  assert.deepEqual(filterVideoClips(clips, "espn:2026:1", "all").map((clip) => clip.id), ["pass", "rush"]);
  assert.deepEqual(filterVideoClips(clips, "espn:2026:1", JSON.stringify(["Receiving", "Yards"])), []);

  const groups = groupStatsByCategory([
    { category: "Rushing", statType: "Attempts" },
    { category: "Passing", statType: "Completions" },
    { category: "Passing", statType: "Attempts" }
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(groups)), [
    ["Passing", [
      { category: "Passing", statType: "Completions" },
      { category: "Passing", statType: "Attempts" }
    ]],
    ["Rushing", [{ category: "Rushing", statType: "Attempts" }]]
  ]);
  assert.match(html, /appendStatsAccordions\(entry, filteredStats\)/);
});

test("Tankathon refresh UI and request bridge are removed", () => {
  const main = fs.readFileSync(path.join(root, "main.js"), "utf8");
  const preload = fs.readFileSync(path.join(root, "preload.js"), "utf8");
  assert.doesNotMatch(html, /tankathon-refresh-btn|refreshTankathonRankings|Refresh Tankathon ranks/);
  assert.doesNotMatch(main, /fetchTankathonBoard|refresh-tankathon-rankings/);
  assert.doesNotMatch(preload, /refreshTankathonRankings|refresh-tankathon-rankings/);
});

test("CFBD integration is removed and ESPN remains the only live stats source", () => {
  const main = fs.readFileSync(path.join(root, "main.js"), "utf8");
  const preload = fs.readFileSync(path.join(root, "preload.js"), "utf8");
  assert.doesNotMatch(html, /cfbd-settings|official7:.*cfbd|api\.collegefootballdata\.com/i);
  assert.doesNotMatch(main, /api\.collegefootballdata\.com|official7:.*cfbd/i);
  assert.doesNotMatch(preload, /cfbd|collegefootballdata/i);
  assert.match(html, /getEspnPlayerGameLog/);
  assert.match(html, /Imported season totals/);
});

test("GitHub owner uploads use secure write auth and public repository manifests", () => {
  const main = fs.readFileSync(path.join(root, "main.js"), "utf8");
  assert.match(html, /publishSharedFilmVideo/);
  assert.match(html, /GITHUB_VIDEO_MAX_BYTES/);
  assert.match(html, /GITHUB_VIDEO_MIME_TYPES/);
  assert.match(html, /public GitHub repository/);
  assert.match(html, /getSharedFilmManifest/);
  assert.match(main, /safeStorage\.encryptString\(token\)/);
  assert.match(main, /verifyRepositoryAdmin\(token\)/);
  assert.doesNotMatch(main, /process\.env\.(?:GH_TOKEN|OFFICIAL7_GITHUB_TOKEN)/);
  assert.doesNotMatch(html, /api\.cloudinary\.com|upload_preset|Cloudinary setup/i);
});
