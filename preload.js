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
  getEspnPlayerGameLog: (query) => ipcRenderer.invoke("official7:get-espn-player-game-log", query),
  getSharedFilmManifest: () => ipcRenderer.invoke("official7:get-shared-film-manifest"),
  getGithubOwnerStatus: () => ipcRenderer.invoke("official7:get-github-owner-status"),
  saveGithubOwnerToken: (token) => ipcRenderer.invoke("official7:save-github-owner-token", token),
  removeGithubOwnerToken: () => ipcRenderer.invoke("official7:remove-github-owner-token"),
  publishSharedFilmVideo: (upload) => ipcRenderer.invoke("official7:publish-shared-film-video", upload),
  updateSharedFilmMapping: (mapping) => ipcRenderer.invoke("official7:update-shared-film-mapping", mapping)
});
