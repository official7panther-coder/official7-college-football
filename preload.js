const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("official7", {
  getAppVersion: () => ipcRenderer.invoke("official7:get-app-version"),
  getAppUpdateState: () => ipcRenderer.invoke("official7:get-app-update-state"),
  checkForAppUpdates: () => ipcRenderer.invoke("official7:check-for-app-updates"),
  installAppUpdate: () => ipcRenderer.invoke("official7:install-app-update"),
  onAppUpdateStatus(callback) {
    if (typeof callback !== "function") throw new TypeError("An update status callback is required.");
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("official7:app-update-status", listener);
    return () => ipcRenderer.removeListener("official7:app-update-status", listener);
  },
  getCfbdKeyStatus: () => ipcRenderer.invoke("official7:cfbd-key-status"),
  saveCfbdKey: (key) => ipcRenderer.invoke("official7:save-cfbd-key", key),
  removeCfbdKey: () => ipcRenderer.invoke("official7:remove-cfbd-key"),
  getPlayerStats: (query) => ipcRenderer.invoke("official7:get-player-stats", query),
  getEspnPlayerGameLog: (query) => ipcRenderer.invoke("official7:get-espn-player-game-log", query),
  searchPlayers: (query) => ipcRenderer.invoke("official7:search-players", query),
  refreshTankathonRankings: (players) => ipcRenderer.invoke("official7:refresh-tankathon-rankings", players)
});
