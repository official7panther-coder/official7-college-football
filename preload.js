const { contextBridge, ipcRenderer, webUtils } = require("electron");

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
  isGoogleDriveConnected: () => ipcRenderer.invoke("official7:drive-connected"),
  listDriveVideos: (search) => ipcRenderer.invoke("official7:drive-list", search),
  backupToDrive: (json) => ipcRenderer.invoke("official7:drive-backup", json),
  cutout: (data) => ipcRenderer.invoke("official7:cutout", data),
  detectPlayers: (frame) => ipcRenderer.invoke("official7:detect-players", frame),
  connectGoogleDrive: () => ipcRenderer.invoke("official7:drive-connect"),
  uploadToGoogleDrive: (file) => ipcRenderer.invoke("official7:drive-upload", webUtils.getPathForFile(file), file.name),
  savePdfReport: (html, name) => ipcRenderer.invoke("official7:save-pdf-report", html, name),
  getEspnPlays: (gameId) => ipcRenderer.invoke("official7:get-espn-plays", gameId),
  getSharedFilmManifest: () => ipcRenderer.invoke("official7:get-shared-film-manifest"),
  getGithubOwnerStatus: () => ipcRenderer.invoke("official7:get-github-owner-status"),
  saveGithubOwnerToken: (token) => ipcRenderer.invoke("official7:save-github-owner-token", token),
  removeGithubOwnerToken: () => ipcRenderer.invoke("official7:remove-github-owner-token"),
  publishSharedFilmVideo: (upload) => ipcRenderer.invoke("official7:publish-shared-film-video", upload),
  updateSharedFilmMapping: (mapping) => ipcRenderer.invoke("official7:update-shared-film-mapping", mapping)
});
