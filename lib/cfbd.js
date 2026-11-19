const API_BASE = "https://api.collegefootballdata.com";

class CfbdRequestError extends Error {
  constructor(message) {
    super(message);
    this.name = "CfbdRequestError";
  }
}

function normalizeName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeTeam(value) {
  const normalized = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
  return normalized === "miamifl" || normalized === "miamiflorida" ? "miami" : normalized;
}

function playerNameTokens(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function samePlayerName(left, right) {
  if (normalizeName(left) === normalizeName(right)) return true;
  const leftTokens = playerNameTokens(left);
  const rightTokens = playerNameTokens(right);
  if (leftTokens.length < 2 || rightTokens.length < 2) return false;

  const sameEnds = (first, last) => {
    if (first[0] !== last[0] || first[first.length - 1] !== last[last.length - 1]) return false;
    const firstMiddle = first.slice(1, -1);
    const lastMiddle = last.slice(1, -1);
    return !firstMiddle.length || !lastMiddle.length ||
      firstMiddle[0][0] === lastMiddle[0][0];
  };

  return sameEnds(leftTokens, rightTokens) || sameEnds(leftTokens, rightTokens.slice().reverse());
}

async function requestJson(path, params, apiKey, fetchImpl) {
  const url = new URL(path, API_BASE);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw new CfbdRequestError("Could not connect to CollegeFootballData. Check your internet connection and try again.");
  }

  if (!response.ok) {
    if (response.status === 401) throw new CfbdRequestError("CFBD did not accept this API key. Check it in CFBD Settings.");
    if (response.status === 403) throw new CfbdRequestError("This CFBD API key does not have access to the requested data.");
    if (response.status === 429) throw new CfbdRequestError("CFBD rate limit reached. Wait a moment, then try again.");
    throw new CfbdRequestError(`CFBD request failed (${response.status}). Try again later.`);
  }

  try {
    return await response.json();
  } catch {
    throw new CfbdRequestError("CFBD returned data that could not be read.");
  }
}

async function fetchTeamStats({ year, school, apiKey, fetchImpl = fetch }) {
  const filters = { year, team: school, seasonType: "both" };
  const [season, playerGames, schedule] = await Promise.all([
    requestJson("/stats/player/season", filters, apiKey, fetchImpl),
    requestJson("/games/players", filters, apiKey, fetchImpl),
    requestJson("/games", filters, apiKey, fetchImpl)
  ]);
  if (!Array.isArray(season) || !Array.isArray(playerGames) || !Array.isArray(schedule)) {
    throw new CfbdRequestError("CFBD returned an unexpected player stats response.");
  }
  return { season, playerGames, schedule };
}

async function searchCfbdPlayers({ searchTerm, year, apiKey, fetchImpl = fetch }) {
  const term = typeof searchTerm === "string" ? searchTerm.trim() : "";
  if (term.length < 2 || term.length > 80) {
    throw new CfbdRequestError("Enter 2 to 80 characters to search the CFBD roster.");
  }
  if (!Number.isInteger(year) || year < 2001) {
    throw new CfbdRequestError("Choose a valid CFBD roster year.");
  }

  const results = await requestJson("/player/search", { searchTerm: term, year }, apiKey, fetchImpl);
  if (!Array.isArray(results)) throw new CfbdRequestError("CFBD returned an unexpected player search response.");

  const seen = new Set();
  return results.flatMap((row) => {
    const id = row.id ?? row.playerId ?? row.player_id;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    if (id == null || !name || seen.has(String(id))) return [];
    seen.add(String(id));
    return [{
      id: String(id),
      name,
      school: String(row.team || row.school || ""),
      position: String(row.position || ""),
      height: row.height ?? null,
      weight: row.weight ?? null
    }];
  });
}

function buildPlayerStats(data, playerName, school, requestedPlayerId) {
  const requestedId = requestedPlayerId == null ? null : String(requestedPlayerId);
  const schoolKey = normalizeTeam(school);
  const idMatchedRows = requestedId
    ? data.season.filter((row) => String(row.playerId ?? row.player_id ?? "") === requestedId)
    : [];
  const candidateRows = idMatchedRows.length
    ? idMatchedRows
    : data.season.filter((row) => samePlayerName(row.player, playerName));
  const playerRows = candidateRows.filter((row) => {
    const rowSchool = row.team ?? row.school;
    return !rowSchool || normalizeTeam(rowSchool) === schoolKey;
  });
  const playerIds = new Set(playerRows.map((row) => row.playerId ?? row.player_id).filter((id) => id != null).map(String));
  if (!playerIds.size && requestedId) playerIds.add(requestedId);
  const season = playerRows.map((row) => ({ category: row.category, statType: row.statType ?? row.stat_type, stat: row.stat }));
  const schedule = new Map(data.schedule.map((game) => [String(game.id), game]));
  const gameStats = new Map();

  for (const game of data.playerGames) {
    const teams = game.teams || [];
    const matchedTeams = teams.map((team) => ({
      team,
      athletes: (team.categories || []).flatMap((category) =>
        (category.types || []).flatMap((type) =>
          (type.athletes || [])
            .filter((athlete) => {
              const athleteId = athlete.id ?? athlete.playerId ?? athlete.player_id;
              if (playerIds.size && athleteId != null) return playerIds.has(String(athleteId));
              return samePlayerName(athlete.name, playerName);
            })
            .map((athlete) => ({ category, type, athlete }))
        )
      )
    })).filter((entry) => entry.athletes.length);

    let matchingTeams = matchedTeams.filter(({ team }) => {
      const teamSchool = team.school ?? team.team;
      return !teamSchool || normalizeTeam(teamSchool) === schoolKey;
    });
    if (!playerIds.size && !matchingTeams.length && matchedTeams.length === 1) {
      const { team } = matchedTeams[0];
      if (!team.school && !team.team) matchingTeams = matchedTeams;
    }

    const stats = [];
    for (const entry of matchingTeams) {
      for (const { category, type, athlete } of entry.athletes) {
        stats.push({ category: category.name, statType: type.name, stat: athlete.stat });
      }
    }
    if (!stats.length) continue;

    const key = String(game.id);
    const details = schedule.get(key) || {};
    const homeTeam = details.homeTeam || details.home_team;
    const awayTeam = details.awayTeam || details.away_team;
    const opponent = normalizeTeam(homeTeam) === schoolKey ? awayTeam : (normalizeTeam(awayTeam) === schoolKey ? homeTeam : null);
    const teamScore = normalizeTeam(homeTeam) === schoolKey
      ? (details.homePoints ?? details.home_points)
      : (details.awayPoints ?? details.away_points);
    const opponentScore = normalizeTeam(homeTeam) === schoolKey
      ? (details.awayPoints ?? details.away_points)
      : (details.homePoints ?? details.home_points);

    gameStats.set(key, {
      id: game.id,
      season: details.season || details.year,
      week: details.week,
      seasonType: details.seasonType || details.season_type,
      date: details.startDate || details.start_date,
      opponent: opponent || "Opponent unavailable",
      score: Number.isFinite(teamScore) && Number.isFinite(opponentScore) ? `${teamScore}-${opponentScore}` : null,
      stats
    });
  }

  const games = Array.from(gameStats.values()).sort((a, b) => {
    const weekDifference = (a.week || 0) - (b.week || 0);
    return weekDifference || String(a.date || "").localeCompare(String(b.date || ""));
  });
  return {
    season: season.sort((a, b) =>
      `${a.category || ""}:${a.statType || ""}`.localeCompare(`${b.category || ""}:${b.statType || ""}`)
    ),
    games
  };
}

module.exports = {
  CfbdRequestError,
  buildPlayerStats,
  fetchTeamStats,
  normalizeName,
  normalizeTeam,
  samePlayerName,
  searchCfbdPlayers
};
