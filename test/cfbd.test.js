const test = require("node:test");
const assert = require("node:assert/strict");
const { buildPlayerStats, fetchTeamStats, normalizeName, searchCfbdPlayers } = require("../lib/cfbd");

test("normalizes initials, accents, punctuation, and player suffixes", () => {
  assert.equal(normalizeName("C.J. Carr"), normalizeName("CJ Carr"));
  assert.equal(normalizeName("José Smith Jr."), normalizeName("Jose Smith"));
});

test("matches only the requested player and school, and groups that player's game stats", () => {
  const data = {
    season: [
      { player: "C.J. Carr", team: "Notre Dame", category: "passing", statType: "YDS", stat: 220 },
      { player: "CJ Carr", team: "Texas", category: "passing", statType: "YDS", stat: 999 },
      { player: "Other Player", team: "Notre Dame", category: "passing", statType: "YDS", stat: 300 }
    ],
    playerGames: [{
      id: 100,
      teams: [
        { school: "Notre Dame", categories: [{ name: "passing", types: [{ name: "YDS", athletes: [{ name: "C.J. Carr", stat: "220" }, { name: "Other Player", stat: "300" }] }] }] },
        { school: "Texas", categories: [{ name: "passing", types: [{ name: "YDS", athletes: [{ name: "C.J. Carr", stat: "999" }] }] }] }
      ]
    }],
    schedule: [{ id: 100, season: 2025, week: 3, seasonType: "regular", homeTeam: "Notre Dame", awayTeam: "Texas", homePoints: 28, awayPoints: 14, startDate: "2025-09-20" }]
  };

  assert.deepEqual(buildPlayerStats(data, "CJ Carr", "Notre Dame"), {
    season: [{ category: "passing", statType: "YDS", stat: 220 }],
    games: [{
      id: 100,
      season: 2025,
      week: 3,
      seasonType: "regular",
      date: "2025-09-20",
      opponent: "Texas",
      score: "28-14",
      stats: [{ category: "passing", statType: "YDS", stat: "220" }]
    }]
  });
});

test("keeps all returned season categories and matches game stats by CFBD player ID across school aliases", () => {
  const data = {
    season: [
      { player: "Malik Nabers Jr.", playerId: 42, team: "Miami FL", category: "receiving", statType: "YDS", stat: 120 },
      { player: "Malik Nabers Jr.", playerId: 42, team: "Miami FL", category: "receiving", statType: "REC", stat: 8 },
      { player: "Malik Nabers Jr.", playerId: 42, team: "Miami FL", category: "kickReturns", statType: "YDS", stat: 31 }
    ],
    playerGames: [{
      id: 2026,
      teams: [
        { school: "Miami FL", categories: [
          { name: "receiving", types: [{ name: "YDS", athletes: [{ id: 42, name: "M. Nabers", stat: "120" }] }] },
          { name: "kickReturns", types: [{ name: "YDS", athletes: [{ id: 42, name: "M. Nabers", stat: "31" }] }] }
        ] },
        { school: "Other School", categories: [
          { name: "receiving", types: [{ name: "YDS", athletes: [{ id: 99, name: "Malik Nabers Jr.", stat: "500" }] }] }
        ] }
      ]
    }],
    schedule: [{ id: 2026, season: 2026, week: 1, seasonType: "regular", home_team: "Miami FL", away_team: "Other School", home_points: 21, away_points: 7 }]
  };

  const result = buildPlayerStats(data, "Malik Nabers", "Miami");
  assert.equal(result.season.length, 3);
  assert.deepEqual(result.season.map(row=>row.category), ["kickReturns", "receiving", "receiving"]);
  assert.deepEqual(result.games[0].stats, [
    { category: "receiving", statType: "YDS", stat: "120" },
    { category: "kickReturns", statType: "YDS", stat: "31" }
  ]);
  assert.equal(result.games[0].opponent, "Other School");
});

test("uses a searched CFBD player ID when the season-stats endpoint has no player rows", () => {
  const data = {
    season: [],
    playerGames: [{
      id: 2026,
      teams: [
        { school: "Ohio State", categories: [{ name: "passing", types: [{ name: "YDS", athletes: [{ id: 77, name: "J. Smith", stat: "240" }] }] }] },
        { school: "Michigan", categories: [{ name: "passing", types: [{ name: "YDS", athletes: [{ id: 78, name: "Jordan Smith", stat: "400" }] }] }] }
      ]
    }],
    schedule: [{ id: 2026, season: 2026, week: 2, homeTeam: "Ohio State", awayTeam: "Michigan" }]
  };

  const result = buildPlayerStats(data, "Jordan Smith", "Ohio State", 77);
  assert.equal(result.season.length, 0);
  assert.deepEqual(result.games[0].stats, [{ category: "passing", statType: "YDS", stat: "240" }]);
  assert.equal(result.games[0].opponent, "Michigan");
});

test("keeps every available category while excluding same-name stats from another school", () => {
  const data = {
    season: [
      { player: "Jordan Smith", playerId: 77, team: "Ohio State", category: "passing", statType: "YDS", stat: 240 },
      { player: "Jordan Smith", playerId: 77, team: "Ohio State", category: "rushing", statType: "YDS", stat: 18 },
      { player: "Jordan Smith", playerId: 77, team: "Michigan", category: "receiving", statType: "YDS", stat: 500 }
    ],
    playerGames: [{
      id: 8,
      teams: [
        { school: "Ohio State", categories: [{ name: "passing", types: [{ name: "YDS", athletes: [{ id: 77, name: "Jordan Smith", stat: "240" }] }] }] },
        { school: "Michigan", categories: [{ name: "receiving", types: [{ name: "YDS", athletes: [{ id: 77, name: "Jordan Smith", stat: "500" }] }] }] }
      ]
    }],
    schedule: [{ id: 8, season: 2026, week: 1, homeTeam: "Ohio State", awayTeam: "Michigan" }]
  };

  const result = buildPlayerStats(data, "Jordan Smith", "Ohio State", 77);
  assert.deepEqual(result.season, [
    { category: "passing", statType: "YDS", stat: 240 },
    { category: "rushing", statType: "YDS", stat: 18 }
  ]);
  assert.deepEqual(result.games[0].stats, [
    { category: "passing", statType: "YDS", stat: "240" }
  ]);
});

test("fetches official CFBD season, per-game, and schedule endpoints with bearer auth", async () => {
  const requested = [];
  const fetchImpl = async (url, options) => {
    requested.push({ url: new URL(url), options });
    return { ok: true, json: async () => [] };
  };

  await fetchTeamStats({ year: 2025, school: "Ohio State", apiKey: "test-key", fetchImpl });
  assert.deepEqual(requested.map(({ url }) => url.pathname).sort(), [
    "/games",
    "/games/players",
    "/stats/player/season"
  ]);
  for (const request of requested) {
    assert.equal(request.url.searchParams.get("year"), "2025");
    assert.equal(request.url.searchParams.get("team"), "Ohio State");
    assert.equal(request.url.searchParams.get("seasonType"), "both");
    assert.equal(request.options.headers.Authorization, "Bearer test-key");
  }
});

test("searches the official CFBD 2026 player roster and normalizes results", async () => {
  let request;
  const players = await searchCfbdPlayers({
    searchTerm: "  Jordan Smith ",
    year: 2026,
    apiKey: "test-key",
    fetchImpl: async (url, options) => {
      request = { url: new URL(url), options };
      return {
        ok: true,
        json: async () => [
          { id: 12, name: "Jordan Smith", team: "Ohio State", position: "WR", height: 74, weight: 205 },
          { id: 12, name: "Jordan Smith", team: "Ohio State", position: "WR" },
          { id: 13, name: "", team: "Texas" }
        ]
      };
    }
  });

  assert.equal(request.url.pathname, "/player/search");
  assert.equal(request.url.searchParams.get("searchTerm"), "Jordan Smith");
  assert.equal(request.url.searchParams.get("year"), "2026");
  assert.equal(request.options.headers.Authorization, "Bearer test-key");
  assert.deepEqual(players, [{
    id: "12",
    name: "Jordan Smith",
    school: "Ohio State",
    position: "WR",
    height: 74,
    weight: 205
  }]);
});

test("surfaces CFBD authorization failures without returning response contents", async () => {
  await assert.rejects(
    fetchTeamStats({
      year: 2025,
      school: "Ohio State",
      apiKey: "test-key",
      fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ apiKey: "do not reveal" }) })
    }),
    (error) => error.message.includes("did not accept") && !error.message.includes("do not reveal")
  );
});
