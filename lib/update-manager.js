function createUpdateManager({ updater, currentVersion, isPackaged, onStatus = () => {} }) {
  let latestVersion = null;
  let downloadStarted = false;
  let downloaded = false;
  let state = {
    status: "idle",
    currentVersion,
    targetVersion: null,
    progress: null,
    message: "Ready to check for updates."
  };

  function publish(next) {
    state = { ...state, ...next, currentVersion };
    onStatus({ ...state });
    return { ...state };
  }

  function fail(error) {
    const message = error && typeof error.message === "string" && error.message.trim()
      ? error.message.trim().slice(0, 300)
      : "The update could not be completed. Try again later.";
    publish({ status: "error", message, progress: null });
  }

  async function beginDownload() {
    if (downloadStarted || downloaded) return { ...state };
    downloadStarted = true;
    publish({
      status: "downloading",
      targetVersion: latestVersion,
      progress: 0,
      message: `Downloading version ${latestVersion}...`
    });
    try {
      await updater.downloadUpdate();
    } catch (error) {
      fail(error);
    }
    return { ...state };
  }

  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = false;
  updater.on("checking-for-update", () => {
    publish({ status: "checking", targetVersion: null, progress: null, message: "Checking for updates..." });
  });
  updater.on("update-available", (info = {}) => {
    latestVersion = typeof info.version === "string" ? info.version : null;
    publish({
      status: "available",
      targetVersion: latestVersion,
      progress: null,
      message: latestVersion ? `Version ${latestVersion} is available; downloading...` : "An update is available; downloading..."
    });
    void beginDownload();
  });
  updater.on("update-not-available", () => {
    latestVersion = null;
    publish({ status: "current", targetVersion: null, progress: null, message: "You are using the latest version." });
  });
  updater.on("download-progress", (progress = {}) => {
    const percent = Number(progress.percent);
    publish({
      status: "downloading",
      targetVersion: latestVersion,
      progress: Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : null,
      message: `Downloading update${Number.isFinite(percent) ? `... ${Math.round(percent)}%` : "..."}`
    });
  });
  updater.on("update-downloaded", (info = {}) => {
    downloaded = true;
    latestVersion = typeof info.version === "string" ? info.version : latestVersion;
    publish({
      status: "downloaded",
      targetVersion: latestVersion,
      progress: 100,
      message: latestVersion ? `Version ${latestVersion} is ready to install.` : "The update is ready to install."
    });
  });
  updater.on("error", fail);

  return {
    getState: () => ({ ...state }),
    async check() {
      if (!isPackaged) {
        return publish({ status: "unavailable", message: "Updates are available from the installed Windows app." });
      }
      if (["checking", "downloading", "downloaded"].includes(state.status)) return { ...state };
      downloadStarted = false;
      downloaded = false;
      latestVersion = null;
      publish({ status: "checking", targetVersion: null, progress: null, message: "Checking for updates..." });
      try {
        await updater.checkForUpdates();
        if (state.status === "checking") {
          publish({ status: "current", message: "You are using the latest version." });
        }
      } catch (error) {
        fail(error);
      }
      return { ...state };
    },
    install() {
      if (!downloaded || state.status !== "downloaded") {
        throw new Error("The update is not ready to install.");
      }
      updater.quitAndInstall(false, true);
      return true;
    }
  };
}

module.exports = { createUpdateManager };
