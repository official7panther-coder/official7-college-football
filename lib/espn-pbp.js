const SITE_API = "https://site.api.espn.com/apis/site/v2/sports/football/college-football";
const CORE_API = "https://sports.core.api.espn.com/v2/sports/football/leagues/college-football";

class PlayByPlayError extends Error {
  constructor(message) {
    super(message);
    this.name = "PlayByPlayError";
  }
}

// Accepts a bare game id or any ESPN link that carries one
// (…/playbyplay/_/gameId/401…, …/game/_/gameId/401…, …?gameId=401…, …?event=401…).
function parseEspnGameId(input) {
  const text = String(input || "").trim();
  if (!text) throw new PlayByPlayError("Paste an ESPN game or play-by-play link.");
  if (/^\d{6,12}$/.test(text)) return text;
  const patterns = [/gameId[/=](\d{6,12})/i, /[?&](?:event|id)=(\d{6,12})/i, /\/game\/_\/(?:id\/)?(\d{6,12})/i, /\/(\d{9,12})(?:[/?#]|$)/];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }
  throw new PlayByPlayError("No ESPN game ID was found in that link.");
}

function halfForPeriod(period) {
  if (period === 1 || period === 2) return 1;
  if (period === 3 || period === 4) return 2;
  return "OT";
}

function periodNumber(play) {
  const raw = play && play.period;
  const value = raw && typeof raw === "object" ? raw.number : raw;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function cleanText(value, max = 600) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function normalizePlay(play, driveInfo, index) {
  const period = periodNumber(play);
  const text = cleanText(play.text) || cleanText(play.shortText) || cleanText(play.description);
  if (!text) return null;
  const start = play.start || {};
  const clock = play.clock && typeof play.clock === "object" ? play.clock.displayValue : play.clock;
  return {
    id: String(play.id != null ? play.id : `seq-${index}`),
    sequence: Number(play.sequenceNumber) || index,
    period,
    half: period ? halfForPeriod(period) : null,
    clock: cleanText(typeof clock === "string" ? clock : "", 12),
    downDistance: cleanText(start.shortDownDistanceText || start.downDistanceText || play.shortDownDistanceText || "", 60),
    possession: cleanText((start.possessionText || "") || "", 60),
    type: cleanText((play.type && (play.type.text || play.type.abbreviation)) || "", 60),
    scoring: Boolean(play.scoringPlay),
    team: cleanText((play.team && (play.team.displayName || play.team.abbreviation)) || driveInfo.team || "", 60),
    driveDescription: driveInfo.description,
    text
  };
}

function normalizeSummary(summary, gameId) {
  const plays = [];
  const drives = summary && summary.drives ? summary.drives : {};
  const driveList = [...(Array.isArray(drives.previous) ? drives.previous : []), ...(drives.current ? [drives.current] : [])];
  driveList.forEach((drive) => {
    const info = {
      team: drive && drive.team ? drive.team.displayName || drive.team.abbreviation || "" : "",
      description: cleanText(drive && drive.description, 200)
    };
    (Array.isArray(drive && drive.plays) ? drive.plays : []).forEach((play) => {
      const normalized = normalizePlay(play, info, plays.length);
      if (normalized) plays.push(normalized);
    });
  });
  const competition = summary && summary.header && Array.isArray(summary.header.competitions) ? summary.header.competitions[0] : null;
  const competitors = competition && Array.isArray(competition.competitors) ? competition.competitors : [];
  const teamName = (c) => cleanText(c && c.team && (c.team.displayName || c.team.location || c.team.abbreviation), 80);
  const away = competitors.find((c) => c.homeAway === "away");
  const home = competitors.find((c) => c.homeAway === "home");
  const title = away && home ? `${teamName(away)} at ${teamName(home)}` : `Game ${gameId}`;
  const score = away && home ? `${teamName(away)} ${away.score ?? ""} – ${teamName(home)} ${home.score ?? ""}`.replace(/\s+/g, " ") : "";
  return { gameId: String(gameId), title, score, date: cleanText(competition && competition.date, 40), plays };
}

function normalizeCorePlays(payload, gameId) {
  const items = Array.isArray(payload && payload.items) ? payload.items : [];
  const plays = items.map((play, index) => normalizePlay(play, { team: "", description: "" }, index)).filter(Boolean);
  return { gameId: String(gameId), title: `Game ${gameId}`, score: "", date: "", plays };
}

async function requestJson(url, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(25000) });
  } catch {
    throw new PlayByPlayError("Could not connect to ESPN. Check your internet connection and try again.");
  }
  if (!response.ok) {
    if (response.status === 404) throw new PlayByPlayError("ESPN did not find that game.");
    if (response.status === 429) throw new PlayByPlayError("ESPN rate limit reached. Wait a moment, then try again.");
    throw new PlayByPlayError(`ESPN request failed (${response.status}).`);
  }
  try {
    return await response.json();
  } catch {
    throw new PlayByPlayError("ESPN returned data that could not be read.");
  }
}

async function getGamePlays(input, fetchImpl = fetch) {
  const gameId = parseEspnGameId(input);
  const summary = await requestJson(`${SITE_API}/summary?event=${gameId}`, fetchImpl);
  let game = normalizeSummary(summary, gameId);
  if (!game.plays.length) {
    try {
      const core = await requestJson(`${CORE_API}/events/${gameId}/competitions/${gameId}/plays?limit=1000`, fetchImpl);
      const fallback = normalizeCorePlays(core, gameId);
      if (fallback.plays.length) game = { ...game, plays: fallback.plays };
    } catch {
      // keep the empty summary result and report it below
    }
  }
  if (!game.plays.length) throw new PlayByPlayError("ESPN has no play-by-play for that game yet.");
  return game;
}

module.exports = { parseEspnGameId, halfForPeriod, normalizeSummary, normalizeCorePlays, getGamePlays, PlayByPlayError };
