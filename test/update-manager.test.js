const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createUpdateManager } = require("../lib/update-manager");

class MockUpdater extends EventEmitter {
  constructor(check, download) {
    super();
    this.check = check;
    this.download = download;
    this.installCalls = [];
  }

  async checkForUpdates() {
    this.emit("checking-for-update");
    return this.check(this);
  }

  async downloadUpdate() {
    return this.download(this);
  }

  quitAndInstall(...args) {
    this.installCalls.push(args);
  }
}

test("checks, downloads with progress, and installs only after explicit invocation", async () => {
  const updater = new MockUpdater(
    async (instance) => {
      instance.emit("update-available", { version: "1.0.3" });
      return { updateInfo: { version: "1.0.3" } };
    },
    async (instance) => {
      instance.emit("download-progress", { percent: 42 });
      instance.emit("update-downloaded", { version: "1.0.3" });
    }
  );
  const statuses = [];
  const manager = createUpdateManager({
    updater,
    currentVersion: "1.0.2",
    isPackaged: true,
    onStatus: (status) => statuses.push(status)
  });

  const result = await manager.check();
  assert.equal(updater.autoDownload, false);
  assert.equal(updater.autoInstallOnAppQuit, false);
  assert.equal(result.status, "downloaded");
  assert.equal(result.targetVersion, "1.0.3");
  assert.ok(statuses.some((status) => status.status === "downloading" && status.progress === 42));
  assert.deepEqual(updater.installCalls, []);
  assert.equal(manager.install(), true);
  assert.deepEqual(updater.installCalls, [[false, true]]);
});

test("reports no-update and unavailable states without starting a download", async () => {
  const updater = new MockUpdater(
    async (instance) => {
      instance.emit("update-not-available", { version: "1.0.2" });
      return { updateInfo: { version: "1.0.2" } };
    },
    async () => { throw new Error("A download should not start."); }
  );
  const manager = createUpdateManager({ updater, currentVersion: "1.0.2", isPackaged: true });

  assert.equal((await manager.check()).status, "current");
  assert.equal(updater.autoDownload, false);

  const devManager = createUpdateManager({ updater, currentVersion: "1.0.2", isPackaged: false });
  assert.equal((await devManager.check()).status, "unavailable");
});

test("surfaces updater errors and rejects installation before download completion", async () => {
  const updater = new MockUpdater(async () => { throw new Error("GitHub release unavailable."); }, async () => {});
  const manager = createUpdateManager({ updater, currentVersion: "1.0.2", isPackaged: true });

  assert.throws(() => manager.install(), /not ready to install/);
  assert.equal((await manager.check()).status, "error");
  assert.match(manager.getState().message, /GitHub release unavailable/);
});
