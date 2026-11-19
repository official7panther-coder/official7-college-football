const test = require("node:test");
const assert = require("node:assert/strict");
const {
  fetchEspnPlayerGameLog,
  parseEspnGameLog,
  resolveEspnAthleteId
} = require("../lib/espn");

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data
  };
}

function mockEspnFetch({ athlete = { id: "5079720", fullName: "Jordan Smith", position: { abbreviation: "WR" } }, gameLog } = {}) {
  const requests = [];
  const fetchImpl = async (input) => {
    const url = new URL(input);
    requests.push(url);
    if (url.pathname.endsWith("/teams")) {
      return response({ sports: [{ leagues: [{ teams: [{ team: { id: "194", location: "Ohio State" } }] }] }] });
    }
    if (url.pathname.endsWith("/teams/194/roster")) {
      return response({ athletes: [{ items: [athlete] }] });
    }
    if (url.pathname.endsWith("/athletes/5079720/gamelog")) {
      return response(gameLog);
    }
    throw new Error(`Unexpected ESPN request: ${url.pathname}`);
  };
  return { fetchImpl, requests };
}

const gameLogFixture = {
  names: ["passingYards", "passingTouchdowns"],
  labels: ["YDS", "TD"],
  displayNames: ["YDS", "TD"],
  categories: [{ name: "passing", displayName: "Passing", count: 2 }],
  events: {
    "401000001": {
      week: 1,
      gameDate: "2026-09-05T19:30:00Z",
      opponent: { displayName: "Texas" },
      score: "Ohio State 35, Texas 14",
      gameResult: "W",
      atVs: "vs."
    }
  },
  seasonTypes: [{
    displayName: "2026 Regular Season",
    categories: [{
      displayName: "Passing",
      events: [{ eventId: "401000001", stats: ["240", "3"] }]
    }]
  }]
};

test("resolves an ESPN athlete only from an exact name and school roster match", async () => {
  const { fetchImpl } = mockEspnFetch();
  const result = await resolveEspnAthleteId({
    playerName: "Jordan Smith",
    school: "Ohio State",
    position: "WR",
    year: 2026,
    fetchImpl
  });

  assert.deepEqual(result, {
    status: "matched",
    athleteId: "5079720",
    athleteName: "Jordan Smith"
  });
});

test("does not guess between duplicate roster matches or accept an invalid athlete ID", async () => {
  const duplicate = mockEspnFetch({
    athlete: { id: "5079720", fullName: "Jordan Smith", position: { abbreviation: "WR" } }
  });
  duplicate.fetchImpl = async (input, options) => {
    const url = new URL(input);
    duplicate.requests.push(url);
    if (url.pathname.endsWith("/teams")) {
      return response({ sports: [{ leagues: [{ teams: [{ team: { id: "194", location: "Ohio State" } }] }] }] });
    }
    if (url.pathname.endsWith("/teams/194/roster")) {
      return response({ athletes: [{ items: [
        { id: "5079720", fullName: "Jordan Smith", position: { abbreviation: "WR" } },
        { id: "5079721", fullName: "Jordan Smith", position: { abbreviation: "WR" } }
      ] }] });
    }
    throw new Error(`Unexpected ESPN request: ${url.pathname}`);
  };
  const ambiguous = await resolveEspnAthleteId({
    playerName: "Jordan Smith",
    school: "Ohio State",
    position: "WR",
    year: 2026,
    fetchImpl: duplicate.fetchImpl
  });
  assert.equal(ambiguous.status, "ambiguous");
  assert.equal(ambiguous.athleteId, undefined);

  const invalid = mockEspnFetch({ athlete: { id: "not-an-id", fullName: "Jordan Smith" } });
  const invalidResult = await resolveEspnAthleteId({
    playerName: "Jordan Smith",
    school: "Ohio State",
    year: 2026,
    fetchImpl: invalid.fetchImpl
  });
  assert.equal(invalidResult.status, "invalid-id");
});

test("normalizes game metadata and all ESPN game-log stat columns", () => {
  const games = parseEspnGameLog(gameLogFixture, "5079720", 2026);
  assert.equal(games.length, 1);
  assert.deepEqual(games[0], {
    id: "401000001",
    season: 2026,
    seasonType: "2026 Regular Season",
    week: 1,
    date: "2026-09-05T19:30:00Z",
    opponent: "Texas",
    score: "Ohio State 35, Texas 14",
    result: "W",
    atVs: "vs.",
    gameKey: "espn:2026:401000001",
    stats: [
      { category: "Passing", statType: "YDS", stat: "240" },
      { category: "Passing", statType: "TD", stat: "3" }
    ]
  });
});

test("loads 2026 ESPN game log and sends season and documented locale parameters", async () => {
  const { fetchImpl, requests } = mockEspnFetch({ gameLog: gameLogFixture });
  const result = await fetchEspnPlayerGameLog({
    playerName: "Jordan Smith",
    school: "Ohio State",
    position: "WR",
    year: 2026,
    fetchImpl
  });
  const logRequest = requests.find((url) => url.pathname.endsWith("/gamelog"));

  assert.equal(result.status, "matched");
  assert.equal(result.games[0].gameKey, "espn:2026:401000001");
  assert.equal(logRequest.searchParams.get("season"), "2026");
  assert.equal(logRequest.searchParams.get("region"), "us");
  assert.equal(logRequest.searchParams.get("lang"), "en");
});

test("rejects unsupported seasons and falls back without guessing when no roster match exists", async () => {
  await assert.rejects(
    fetchEspnPlayerGameLog({
      playerName: "Jordan Smith",
      school: "Ohio State",
      year: 2025,
      fetchImpl: async () => { throw new Error("Must not fetch for an unsupported season."); }
    }),
    /limited to the 2026 season/
  );

  const { fetchImpl } = mockEspnFetch({ athlete: { id: "5079720", fullName: "Different Player" } });
  const missing = await fetchEspnPlayerGameLog({
    playerName: "Jordan Smith",
    school: "Ohio State",
    year: 2026,
    fetchImpl
  });
  assert.equal(missing.status, "not-found");
  assert.equal(missing.athleteId, null);
  assert.deepEqual(missing.games, []);
});
