const ESPN_SITE_API = "https://site.api.espn.com/apis/site/v2/sports/football/college-football";
const ESPN_WEB_API = "https://site.web.api.espn.com/apis/common/v3/sports/football/college-football";
const CACHE_MS = 15 * 60 * 1000;

class EspnRequestError extends Error {
  constructor(message) {
    super(message);
    this.name = "EspnRequestError";
  }
}

const teamsCache = new Map();
const rostersCache = new Map();

function normalizeIdentity(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeSchool(value) {
  const normalized = normalizeIdentity(value);
  const aliases = {
    miamifl: "miami",
    miamiflorida: "miami",
    mississippi: "olemiss",
    southerncalifornia: "usc",
    centralflorida: "ucf",
    brighamyoung: "byu",
    texaschristian: "tcu",
    southernmethodist: "smu",
    pittsburgh: "pitt",
    connecticut: "uconn",
    louisianastate: "lsu"
  };
  return aliases[normalized] || normalized;
}

async function requestJson(url, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw new EspnRequestError("Could not connect to ESPN. Check your internet connection and try again.");
  }

  if (!response.ok) {
    if (response.status === 404) throw new EspnRequestError("ESPN did not find the requested athlete or game log.");
    if (response.status === 429) throw new EspnRequestError("ESPN rate limit reached. Wait a moment, then try again.");
    throw new EspnRequestError(`ESPN request failed (${response.status}). Try again later.`);
  }

  try {
    return await response.json();
  } catch {
    throw new EspnRequestError("ESPN returned data that could not be read.");
  }
}

function cachedRequest(cache, key, fetchImpl, loader) {
  if (fetchImpl !== globalThis.fetch) return loader();
  const existing = cache.get(key);
  if (existing && existing.expiresAt > Date.now()) return existing.promise;

  const entry = {
    expiresAt: Date.now() + CACHE_MS,
    promise: Promise.resolve().then(loader)
  };
  cache.set(key, entry);
  entry.promise.catch(() => {
    if (cache.get(key) === entry) cache.delete(key);
  });
  return entry.promise;
}

async function fetchTeams(year, fetchImpl) {
  return cachedRequest(teamsCache, String(year), fetchImpl, async () => {
    const url = new URL(`${ESPN_SITE_API}/teams`);
    url.searchParams.set("limit", "1000");
    const response = await requestJson(url, fetchImpl);
    const teams = (response.sports || [])
      .flatMap((sport) => sport.leagues || [])
      .flatMap((league) => league.teams || [])
      .map((entry) => entry.team || entry)
      .filter((team) => /^\d{1,8}$/.test(String(team.id || "")));
    if (!teams.length) throw new EspnRequestError("ESPN returned an unexpected college football team list.");
    return teams;
  });
}

function resolveTeam(teams, school) {
  const key = normalizeSchool(school);
  const locationMatches = teams.filter((team) => normalizeSchool(team.location) === key);
  if (locationMatches.length === 1) return { status: "matched", team: locationMatches[0] };
  if (locationMatches.length > 1) return { status: "ambiguous-team" };

  const exactMatches = teams.filter((team) =>
    [team.shortDisplayName, team.displayName, team.abbreviation]
      .some((value) => value && normalizeSchool(value) === key)
  );
  if (exactMatches.length === 1) return { status: "matched", team: exactMatches[0] };
  if (exactMatches.length > 1) return { status: "ambiguous-team" };

  const partialMatches = teams.filter((team) =>
    [team.location, team.shortDisplayName, team.displayName]
      .some((value) => value && normalizeIdentity(value).startsWith(normalizeIdentity(school)))
  );
  if (partialMatches.length === 1) return { status: "matched", team: partialMatches[0] };
  if (partialMatches.length > 1) return { status: "ambiguous-team" };
  return { status: "team-not-found" };
}

async function fetchRoster(teamId, year, fetchImpl) {
  const key = `${year}:${teamId}`;
  return cachedRequest(rostersCache, key, fetchImpl, async () => {
    const url = new URL(`${ESPN_SITE_API}/teams/${teamId}/roster`);
    url.searchParams.set("season", String(year));
    const response = await requestJson(url, fetchImpl);
    const players = (response.athletes || []).flatMap((group) => group.items || []);
    if (!Array.isArray(response.athletes)) {
      throw new EspnRequestError("ESPN returned an unexpected team roster.");
    }
    return players;
  });
}

async function resolveEspnAthleteId({ playerName, school, position, year, fetchImpl = fetch }) {
  const name = typeof playerName === "string" ? playerName.trim() : "";
  const teamName = typeof school === "string" ? school.trim() : "";
  if (!name || name.length > 160 || !teamName || teamName.length > 120) {
    return { status: "not-found", message: "A player name and school are required to match an ESPN roster entry." };
  }
  if (year !== 2026) throw new EspnRequestError("ESPN Watch Film game logs are limited to the 2026 season.");

  const teams = await fetchTeams(year, fetchImpl);
  const teamMatch = resolveTeam(teams, teamName);
  if (teamMatch.status === "ambiguous-team") {
    return { status: "ambiguous", message: `ESPN has more than one team match for ${teamName}; no athlete ID was guessed.` };
  }
  if (teamMatch.status !== "matched") {
    return { status: "not-found", message: `ESPN did not match the school ${teamName}; the CFBD game log will be used if available.` };
  }

  const roster = await fetchRoster(teamMatch.team.id, year, fetchImpl);
  const nameKey = normalizeIdentity(name);
  const matches = roster.filter((athlete) =>
    [athlete.fullName, athlete.displayName, athlete.firstName && athlete.lastName && `${athlete.firstName} ${athlete.lastName}`]
      .some((candidate) => candidate && normalizeIdentity(candidate) === nameKey)
  );
  let candidates = Array.from(new Map(matches.map((athlete) => [String(athlete.id || ""), athlete])).values());
  if (candidates.length > 1 && position) {
    const positionKey = normalizeIdentity(position);
    const positionMatches = candidates.filter((athlete) =>
      normalizeIdentity(athlete.position && (athlete.position.abbreviation || athlete.position.name)) === positionKey
    );
    if (positionMatches.length === 1) candidates = positionMatches;
  }
  if (!candidates.length) {
    return { status: "not-found", message: `No exact 2026 ESPN roster match for ${name} at ${teamName}; the CFBD game log will be used if available.` };
  }
  if (candidates.length > 1) {
    return { status: "ambiguous", message: `Multiple 2026 ESPN roster entries match ${name} at ${teamName}; no athlete ID was guessed.` };
  }

  const athleteId = String(candidates[0].id || "");
  if (!/^\d{1,12}$/.test(athleteId)) {
    return { status: "invalid-id", message: `ESPN returned an invalid athlete ID for ${name}; the CFBD game log will be used if available.` };
  }
  return { status: "matched", athleteId, athleteName: candidates[0].fullName || candidates[0].displayName || name };
}

function categoryForStatIndex(categories, index) {
  let offset = 0;
  for (const category of categories) {
    const count = Number(category.count);
    if (Number.isSafeInteger(count) && count > 0) {
      if (index >= offset && index < offset + count) return category.displayName || category.name || "Other";
      offset += count;
    }
  }
  return "Other";
}

function parseEspnGameLog(payload, athleteId, year) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.names) || !Array.isArray(payload.seasonTypes) || !payload.events || typeof payload.events !== "object") {
    if (payload && payload.filters && !payload.seasonTypes) return [];
    throw new EspnRequestError("ESPN returned an unexpected player game-log response.");
  }

  const labels = Array.isArray(payload.labels) ? payload.labels : [];
  const displayNames = Array.isArray(payload.displayNames) ? payload.displayNames : [];
  const games = new Map();

  payload.seasonTypes.forEach((seasonType) => {
    (seasonType.categories || []).forEach((category) => {
      (category.events || []).forEach((event) => {
        const eventId = String(event.eventId || event.id || "");
        if (!/^\d{1,16}$/.test(eventId)) return;
        const metadata = payload.events[eventId];
        if (!metadata || typeof metadata !== "object") return;

        let game = games.get(eventId);
        if (!game) {
          const opponent = metadata.opponent || {};
          game = {
            id: eventId,
            season: year,
            seasonType: seasonType.displayName || "2026",
            week: Number.isSafeInteger(Number(metadata.week)) ? Number(metadata.week) : null,
            date: metadata.gameDate || null,
            opponent: opponent.displayName || opponent.name || "Opponent unavailable",
            score: metadata.score || null,
            result: metadata.gameResult || null,
            atVs: metadata.atVs || null,
            gameKey: `espn:${year}:${eventId}`,
            stats: []
          };
          games.set(eventId, game);
        }

        (Array.isArray(event.stats) ? event.stats : []).forEach((value, index) => {
          const statType = displayNames[index] || labels[index] || payload.names[index] || `Stat ${index + 1}`;
          const stat = { category: categoryForStatIndex(payload.categories || [], index), statType, stat: value };
          if (!game.stats.some((existing) => existing.category === stat.category && existing.statType === stat.statType)) {
            game.stats.push(stat);
          }
        });
      });
    });
  });

  return Array.from(games.values()).sort((left, right) =>
    (left.week || Number.MAX_SAFE_INTEGER) - (right.week || Number.MAX_SAFE_INTEGER) ||
    String(left.date || "").localeCompare(String(right.date || ""))
  );
}

async function fetchEspnPlayerGameLog({ playerName, school, position, year, fetchImpl = fetch }) {
  const identity = await resolveEspnAthleteId({ playerName, school, position, year, fetchImpl });
  if (identity.status !== "matched") return { ...identity, athleteId: null, games: [] };

  const url = new URL(`${ESPN_WEB_API}/athletes/${identity.athleteId}/gamelog`);
  url.searchParams.set("region", "us");
  url.searchParams.set("lang", "en");
  url.searchParams.set("contentorigin", "espn");
  url.searchParams.set("season", String(year));

  let payload;
  try {
    payload = await requestJson(url, fetchImpl);
  } catch (error) {
    if (error instanceof EspnRequestError && error.message.startsWith("ESPN did not find")) {
      return {
        status: "no-games",
        athleteId: identity.athleteId,
        athleteName: identity.athleteName,
        message: `ESPN matched ${identity.athleteName}, but returned no game log; the CFBD game log will be used if available.`,
        games: []
      };
    }
    throw error;
  }

  const games = parseEspnGameLog(payload, identity.athleteId, year);
  return {
    status: games.length ? "matched" : "no-games",
    athleteId: identity.athleteId,
    athleteName: identity.athleteName,
    message: games.length
      ? `ESPN game log loaded for ${identity.athleteName}.`
      : `ESPN matched ${identity.athleteName}, but has no 2026 game log; the CFBD game log will be used if available.`,
    games
  };
}

module.exports = {
  EspnRequestError,
  fetchEspnPlayerGameLog,
  normalizeIdentity,
  normalizeSchool,
  parseEspnGameLog,
  resolveEspnAthleteId
};
