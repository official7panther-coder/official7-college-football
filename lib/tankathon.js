const { load } = require("cheerio");

const TANKATHON_URL = "https://www.tankathon.com/nfl/big-board";
const MAX_HTML_BYTES = 5 * 1024 * 1024;
const MIN_BOARD_ROWS = 25;

class TankathonRequestError extends Error {
  constructor(message) {
    super(message);
    this.name = "TankathonRequestError";
  }
}

function parseTankathonBoard(html) {
  if (typeof html !== "string" || Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES) {
    throw new TankathonRequestError("Tankathon returned an invalid or oversized board.");
  }

  const $ = load(html);
  const rows = $("#big-board .mock-rows > .mock-row.nfl");
  if (rows.length < MIN_BOARD_ROWS) {
    throw new TankathonRequestError("Tankathon's board layout changed or did not contain enough prospect rows; no rankings were changed.");
  }

  const rankings = [];
  const seenRanks = new Set();
  const seenSlugs = new Set();

  rows.each((index, element) => {
    const row = $(element);
    const rank = Number(row.find(".mock-row-pick-number").first().text().trim());
    const playerLink = row.find('.mock-row-player a[href^="/nfl/players/"]').first();
    const playerName = row.find(".mock-row-name").first().text().trim();
    const position = String(row.attr("data-pos") || row.find(".mock-row-school-position").first().text().split("|")[0]).trim();
    const school = String(row.find(".mock-row-logo img[alt]").first().attr("alt") || row.find(".mock-row-school-position").first().text().split("|").slice(1).join("|")).trim();
    const slugMatch = String(playerLink.attr("href") || "").match(/^\/nfl\/players\/([a-z0-9-]+)$/i);
    const measurements = row.find(".mock-row-measurements .height-weight > div");
    const height = measurements.eq(0).text().trim();
    const weightText = measurements.eq(1).text().trim();
    const weight = Number.parseInt(weightText, 10);

    if (!Number.isSafeInteger(rank) || rank < 1 || !playerName || !position || !school || !slugMatch) {
      throw new TankathonRequestError(`Tankathon prospect row ${index + 1} could not be read; no rankings were changed.`);
    }
    const slug = slugMatch[1].toLowerCase();
    if (seenRanks.has(rank) || seenSlugs.has(slug)) {
      throw new TankathonRequestError("Tankathon returned duplicate ranks or player links; no rankings were changed.");
    }
    seenRanks.add(rank);
    seenSlugs.add(slug);
    rankings.push({
      rank,
      slug,
      name: playerName,
      position,
      school,
      height: height || null,
      weight: Number.isSafeInteger(weight) ? weight : null
    });
  });

  if (rankings.some((player, index) => index > 0 && player.rank <= rankings[index - 1].rank)) {
    throw new TankathonRequestError("Tankathon's prospect rows were not in ranking order; no rankings were changed.");
  }

  return rankings;
}

async function fetchTankathonBoard({ fetchImpl = fetch } = {}) {
  let response;
  try {
    response = await fetchImpl(TANKATHON_URL, {
      headers: { Accept: "text/html" },
      signal: AbortSignal.timeout(30000)
    });
  } catch (error) {
    const message = error && error.name === "TimeoutError"
      ? "Tankathon took too long to respond. Try again."
      : "Could not connect to Tankathon. Check your internet connection and try again.";
    throw new TankathonRequestError(message);
  }

  if (!response.ok) {
    throw new TankathonRequestError(`Tankathon request failed (${response.status}). Rankings were not changed.`);
  }
  const contentType = response.headers && response.headers.get("content-type");
  if (contentType && !contentType.toLowerCase().includes("text/html")) {
    throw new TankathonRequestError("Tankathon returned an unexpected response type; no rankings were changed.");
  }

  const html = await response.text();
  if (Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES) {
    throw new TankathonRequestError("Tankathon returned an oversized board; no rankings were changed.");
  }

  return {
    sourceUrl: TANKATHON_URL,
    fetchedAt: new Date().toISOString(),
    rankings: parseTankathonBoard(html)
  };
}

module.exports = {
  TankathonRequestError,
  TANKATHON_URL,
  fetchTankathonBoard,
  parseTankathonBoard
};
