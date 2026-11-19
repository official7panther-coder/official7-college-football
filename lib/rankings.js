function normalizePlayerName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeSchool(value) {
  const normalized = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
  return normalized === "miamifl" || normalized === "miamiflorida" ? "miami" : normalized;
}

function matchTankathonRanks(rankings, players) {
  const rankByPlayerId = {};
  const usedPlayerIds = new Set();
  let matchedCount = 0;

  for (const ranking of rankings) {
    const nameKey = normalizePlayerName(ranking.name);
    const namedMatches = players.filter((player) =>
      !usedPlayerIds.has(player.id) && normalizePlayerName(player.name) === nameKey
    );
    if (!namedMatches.length) continue;

    const schoolKey = normalizeSchool(ranking.school);
    const schoolMatches = namedMatches.filter((player) => normalizeSchool(player.school) === schoolKey);
    let candidates = schoolMatches.length ? schoolMatches : namedMatches;
    if (candidates.length > 1) {
      const positionMatches = candidates.filter((player) =>
        String(player.pos || "").trim().toLowerCase() === String(ranking.position || "").trim().toLowerCase()
      );
      if (positionMatches.length === 1) candidates = positionMatches;
    }

    if (candidates.length !== 1) continue;
    const playerId = String(candidates[0].id);
    usedPlayerIds.add(playerId);
    rankByPlayerId[playerId] = ranking.rank;
    matchedCount += 1;
  }

  return {
    rankByPlayerId,
    matchedCount,
    unmatchedCount: rankings.length - matchedCount
  };
}

module.exports = { matchTankathonRanks, normalizePlayerName, normalizeSchool };
