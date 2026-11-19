const { app, BrowserWindow, ipcMain, safeStorage } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs/promises");
const path = require("node:path");
const { fetchEspnPlayerGameLog } = require("./lib/espn");
const { validateSharedFilmManifest } = require("./lib/shared-film-manifest");
const { createUpdateManager } = require("./lib/update-manager");
const { publishVideo, updateClipMapping } = require("./lib/github-film-publisher");

autoUpdater.allowPrerelease = false;

if (process.platform === "win32") {
  app.setAppUserModelId("com.official7.bigboard");
}

function assertTrustedSender(event) {
  if (event.senderFrame !== event.sender.mainFrame || !event.senderFrame.url.startsWith("file://")) {
    throw new Error("This action is only available in the Official 7 desktop app.");
  }
}

const githubTokenPath = () => path.join(app.getPath("userData"), "official7-github-token.enc");

function readGithubOwnerToken() {
  const environmentToken = process.env.OFFICIAL7_GITHUB_TOKEN || process.env.GH_TOKEN;
  if (typeof environmentToken === "string" && environmentToken.trim()) return environmentToken.trim();
  return null;
}

async function readSavedGithubOwnerToken() {
  const environmentToken = readGithubOwnerToken();
  if (environmentToken) return environmentToken;
  if (!safeStorage.isEncryptionAvailable()) return null;
  let contents;
  try {
    contents = await fs.readFile(githubTokenPath(), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error("The saved GitHub owner authorization could not be read.");
  }
  try {
    const saved = JSON.parse(contents);
    return safeStorage.decryptString(Buffer.from(saved.encryptedToken, "base64"));
  } catch {
    throw new Error("The saved GitHub owner authorization could not be decrypted.");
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

ipcMain.handle("official7:get-shared-film-manifest", async (event) => {
  assertTrustedSender(event);
  let packagedManifest;
  const packagedContents = await fs.readFile(path.join(__dirname, "data", "shared-film-clips.json"), "utf8");
  try {
    packagedManifest = JSON.parse(packagedContents);
  } catch {
    throw new Error("The packaged shared-film manifest is not valid JSON.");
  }
  try {
    const response = await fetch(
      "https://raw.githubusercontent.com/official7panther-coder/official7-college-football/main/data/shared-film-clips.json",
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20000) }
    );
    if (response.ok) {
      const liveManifest = await response.json();
      return validateSharedFilmManifest(liveManifest);
    }
  } catch {
    // The packaged copy remains available offline or while GitHub is unreachable.
  }
  return validateSharedFilmManifest(packagedManifest);
});

ipcMain.handle("official7:get-github-owner-status", async (event) => {
  assertTrustedSender(event);
  const token = await readSavedGithubOwnerToken();
  return {
    configured: Boolean(token),
    secureStorageAvailable: safeStorage.isEncryptionAvailable()
  };
});

ipcMain.handle("official7:save-github-owner-token", async (event, value) => {
  assertTrustedSender(event);
  const token = typeof value === "string" ? value.trim() : "";
  if (token.length > 512 || (!/^gh[pousr]_[A-Za-z0-9_]+$/.test(token) && !/^github_pat_[A-Za-z0-9_]+$/.test(token))) {
    throw new Error("Enter a valid GitHub personal access token.");
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Windows secure storage is unavailable. The GitHub owner token was not saved.");
  }
  const encryptedToken = safeStorage.encryptString(token).toString("base64");
  await fs.mkdir(path.dirname(githubTokenPath()), { recursive: true });
  await fs.writeFile(
    githubTokenPath(),
    JSON.stringify({ encryptedToken }),
    { encoding: "utf8", mode: 0o600 }
  );
  return true;
});

ipcMain.handle("official7:remove-github-owner-token", async (event) => {
  assertTrustedSender(event);
  await fs.unlink(githubTokenPath()).catch((error) => {
    if (error.code !== "ENOENT") throw new Error("The saved GitHub owner token could not be removed.");
  });
  return true;
});

ipcMain.handle("official7:publish-shared-film-video", async (event, upload) => {
  assertTrustedSender(event);
  if (!upload || typeof upload.fileName !== "string" || !ArrayBuffer.isView(upload.bytes)) {
    throw new Error("A video file is required.");
  }
  if (upload.bytes.byteLength > 50 * 1024 * 1024) {
    throw new Error("The video file exceeds the 50 MB upload limit.");
  }
  const token = await readSavedGithubOwnerToken();
  if (!token) throw new Error("Configure the GitHub owner token locally before uploading.");
  return publishVideo({
    token,
    fileName: upload.fileName,
    mimeType: upload.mimeType,
    bytes: Buffer.from(upload.bytes.buffer, upload.bytes.byteOffset, upload.bytes.byteLength),
    playerId: upload.playerId,
    playerName: upload.playerName,
    label: upload.label,
    gameKey: upload.gameKey,
    gameLabel: upload.gameLabel,
    statKey: upload.statKey
  });
});

ipcMain.handle("official7:update-shared-film-mapping", async (event, mapping) => {
  assertTrustedSender(event);
  const token = await readSavedGithubOwnerToken();
  if (!token) throw new Error("Configure the GitHub owner token locally before changing shared film mappings.");
  return updateClipMapping({
    token,
    clipId: mapping?.clipId,
    gameKey: mapping?.gameKey || null,
    gameLabel: mapping?.gameLabel || null,
    statKey: mapping?.statKey || null
  });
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

app.whenReady().then(async () => {
  await fs.unlink(path.join(app.getPath("userData"), "cfbd-credentials.enc"))
    .catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  createWindow();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
