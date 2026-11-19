const { app, BrowserWindow, ipcMain, safeStorage } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs/promises");
const path = require("node:path");
const { buildPlayerStats, fetchTeamStats, normalizeTeam, searchCfbdPlayers } = require("./lib/cfbd");
const { fetchTankathonBoard } = require("./lib/tankathon");
const { matchTankathonRanks } = require("./lib/rankings");
const { fetchEspnPlayerGameLog } = require("./lib/espn");
const { createUpdateManager } = require("./lib/update-manager");

autoUpdater.allowPrerelease = false;

if (process.platform === "win32") {
  app.setAppUserModelId("com.official7.bigboard");
}

const credentialPath = () => path.join(app.getPath("userData"), "cfbd-credentials.enc");
const teamStatsCache = new Map();
const playerSearchCache = new Map();

function assertTrustedSender(event) {
  if (event.senderFrame !== event.sender.mainFrame || !event.senderFrame.url.startsWith("file://")) {
    throw new Error("This action is only available in the Official 7 desktop app.");
  }
}

const updateManager = createUpdateManager({
  updater: autoUpdater,
  currentVersion: app.getVersion(),
  isPackaged: app.isPackaged,
  onStatus(status) {
    BrowserWindow.getAllWindows().forEach((window) => {
      window.webContents.send("official7:app-update-status", status);
    });
  }
});

ipcMain.handle("official7:get-app-version", (event) => {
  assertTrustedSender(event);
  return app.getVersion();
});

ipcMain.handle("official7:get-app-update-state", (event) => {
  assertTrustedSender(event);
  return updateManager.getState();
});

ipcMain.handle("official7:check-for-app-updates", async (event) => {
  assertTrustedSender(event);
  return updateManager.check();
});

ipcMain.handle("official7:install-app-update", (event) => {
  assertTrustedSender(event);
  return updateManager.install();
});

async function readCfbdApiKey() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Windows secure storage is unavailable. The API key was not saved.");
  }

  let contents;
  try {
    contents = await fs.readFile(credentialPath(), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error("The saved CFBD key could not be read. Re-enter it in CFBD Settings.");
  }

  try {
    const saved = JSON.parse(contents);
    return safeStorage.decryptString(Buffer.from(saved.encryptedApiKey, "base64"));
  } catch {
    throw new Error("The saved CFBD key could not be decrypted. Re-enter it in CFBD Settings.");
  }
}

ipcMain.handle("official7:cfbd-key-status", (event) => {
  assertTrustedSender(event);
  return {
    available: safeStorage.isEncryptionAvailable(),
    configured: safeStorage.isEncryptionAvailable() && require("node:fs").existsSync(credentialPath())
  };
});

ipcMain.handle("official7:save-cfbd-key", async (event, value) => {
  assertTrustedSender(event);
  const apiKey = typeof value === "string" ? value.trim() : "";
  if (!apiKey || apiKey.length > 512) {
    throw new Error("Enter a valid CFBD API key.");
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Windows secure storage is unavailable. The API key was not saved.");
  }

  const encryptedApiKey = safeStorage.encryptString(apiKey).toString("base64");
  const target = credentialPath();
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, JSON.stringify({ encryptedApiKey }), { encoding: "utf8", mode: 0o600 });
  teamStatsCache.clear();
  playerSearchCache.clear();
  return true;
});

ipcMain.handle("official7:remove-cfbd-key", async (event) => {
  assertTrustedSender(event);
  try {
    await fs.unlink(credentialPath());
  } catch (error) {
    if (error.code !== "ENOENT") throw new Error("The saved CFBD key could not be removed.");
  }
  teamStatsCache.clear();
  playerSearchCache.clear();
  return true;
});

ipcMain.handle("official7:get-player-stats", async (event, query) => {
  assertTrustedSender(event);
  if (!query || !Number.isInteger(query.year) || query.year < 2001 || query.year > new Date().getFullYear()) {
    throw new Error("Choose a season between 2001 and the current year.");
  }
  if (typeof query.school !== "string" || !query.school.trim() || typeof query.playerName !== "string" || !query.playerName.trim()) {
    throw new Error("Player name and school are required to look up stats.");
  }
  const playerId = query.playerId == null ? undefined : Number(query.playerId);
  if (playerId !== undefined && !Number.isSafeInteger(playerId)) {
    throw new Error("The CFBD player ID is invalid.");
  }

  const apiKey = await readCfbdApiKey();
  if (!apiKey) throw new Error("Add your CFBD API key in CFBD Settings to load player stats.");

  const cacheKey = `${query.year}:${normalizeTeam(query.school)}`;
  if (query.forceRefresh === true) teamStatsCache.delete(cacheKey);
  let cached = teamStatsCache.get(cacheKey);
  if (!cached || cached.expiresAt < Date.now()) {
    const pending = fetchTeamStats({ year: query.year, school: query.school, apiKey });
    cached = { pending, expiresAt: Date.now() + 5 * 60 * 1000 };
    teamStatsCache.set(cacheKey, cached);
    pending.catch(() => {
      if (teamStatsCache.get(cacheKey) === cached) teamStatsCache.delete(cacheKey);
    });
  }

  const teamData = await cached.pending;
  return buildPlayerStats(teamData, query.playerName, query.school, playerId);
});

ipcMain.handle("official7:search-players", async (event, query) => {
  assertTrustedSender(event);
  const searchTerm = typeof query?.searchTerm === "string" ? query.searchTerm.trim() : "";
  if (searchTerm.length < 2 || searchTerm.length > 80) {
    throw new Error("Enter 2 to 80 characters to search the CFBD roster.");
  }
  if (!query || query.year !== 2026) throw new Error("CFBD film search is limited to the 2026 roster.");

  const apiKey = await readCfbdApiKey();
  if (!apiKey) throw new Error("Add your CFBD API key in CFBD Settings to search the CFBD roster.");

  const cacheKey = `${query.year}:${searchTerm.toLowerCase()}`;
  let cached = playerSearchCache.get(cacheKey);
  if (!cached || cached.expiresAt < Date.now()) {
    const pending = searchCfbdPlayers({ searchTerm, year: query.year, apiKey });
    cached = { pending, expiresAt: Date.now() + 5 * 60 * 1000 };
    playerSearchCache.set(cacheKey, cached);
    pending.catch(() => {
      if (playerSearchCache.get(cacheKey) === cached) playerSearchCache.delete(cacheKey);
    });
  }
  return cached.pending;
});

ipcMain.handle("official7:get-espn-player-game-log", async (event, query) => {
  assertTrustedSender(event);
  if (!query || query.year !== 2026) {
    throw new Error("ESPN Watch Film game logs are limited to the 2026 season.");
  }
  if (
    typeof query.playerName !== "string" ||
    !query.playerName.trim() ||
    query.playerName.length > 160 ||
    typeof query.school !== "string" ||
    !query.school.trim() ||
    query.school.length > 120 ||
    (query.position != null && (typeof query.position !== "string" || query.position.length > 32))
  ) {
    throw new Error("Player name and school are required to load the ESPN game log.");
  }
  return fetchEspnPlayerGameLog({
    playerName: query.playerName,
    school: query.school,
    position: query.position,
    year: query.year
  });
});

ipcMain.handle("official7:refresh-tankathon-rankings", async (event, players) => {
  assertTrustedSender(event);
  if (!Array.isArray(players) || players.length > 1000 || players.some((player) =>
    !player ||
    typeof player.id !== "string" ||
    player.id.length > 128 ||
    typeof player.name !== "string" ||
    player.name.length > 160 ||
    typeof player.school !== "string" ||
    player.school.length > 120
  )) {
    throw new Error("The current board could not be matched to Tankathon rankings.");
  }

  const board = await fetchTankathonBoard();
  const matches = matchTankathonRanks(board.rankings, players);
  return {
    sourceUrl: board.sourceUrl,
    fetchedAt: board.fetchedAt,
    totalRankings: board.rankings.length,
    matchedCount: matches.matchedCount,
    unmatchedCount: matches.unmatchedCount,
    rankByPlayerId: matches.rankByPlayerId
  };
});

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: "#04060a",
    icon: path.join(__dirname, "assets", "official7-icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.loadFile(path.join(__dirname, "official7-college-football.html"));
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
