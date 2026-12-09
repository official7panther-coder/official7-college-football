const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseCsv, buildStatKey, planRows, buildClip, batches, loadPlayers } = require("../tools/import-film");
const { validateSharedFilmManifest } = require("../lib/shared-film-manifest");

const players = [{ id: "p1", name: "Jeremiah Smith" }, { id: "p9", name: "Ellis Robinson IV" }];

test("parses quoted CSV cells and builds stat keys the app understands", () => {
  const rows = parseCsv('file,player,label,stat\r\n"a.mp4","Jeremiah Smith","INT 1, 1st half","Passing|Interceptions"\r\n');
  assert.equal(rows[0].label, "INT 1, 1st half");
  assert.equal(buildStatKey(rows[0].stat), '["Passing","Interceptions"]');
  assert.equal(buildStatKey("Incompletions"), "incompletions");
  assert.equal(buildStatKey(""), null);
  assert.throws(() => buildStatKey("Interceptions"), /Category\|Stat/);
});

test("checks every row and reports clear problems", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "o7film-"));
  fs.writeFileSync(path.join(dir, "good.mp4"), "video");
  fs.writeFileSync(path.join(dir, "bad.txt"), "x");
  const rows = [
    { file: "good.mp4", player: "ellis robinson", label: "Pick", stat: "Passing|Interceptions", gameid: "401752889", game: "Week 10 · vs Miami" },
    { file: "missing.mp4", player: "Jeremiah Smith" },
    { file: "bad.txt", player: "Jeremiah Smith" },
    { file: "good.mp4", player: "Nobody Here" },
    { file: "good.mp4", player: "Jeremiah Smith", gameid: "abc" }
  ];
  const { ok, problems } = planRows(rows, players, dir);
  assert.equal(ok.length, 1);
  assert.equal(ok[0].playerId, "p9");
  assert.equal(ok[0].gameKey, "espn:2026:401752889");
  assert.equal(problems.length, 4);
  assert.match(problems.join("\n"), /file not found/);
  assert.match(problems.join("\n"), /only \.mp4/);
  assert.match(problems.join("\n"), /no player named/);
  assert.match(problems.join("\n"), /gameId must be/);
});

test("rejects files over the GitHub 100 MB limit", () => {
  const fakeFs = { statSync: () => ({ size: 120 * 1024 * 1024 }) };
  const { problems } = planRows([{ file: "big.mp4", player: "Jeremiah Smith" }], players, "x", fakeFs);
  assert.match(problems[0], /over 100 MB/);
});

test("built clips pass the app's own manifest validator", () => {
  const item = { playerId: "p1", playerName: "Jeremiah Smith", extension: ".mp4", label: "Catch", filename: "a.mp4", statKey: '["Receiving","Receptions"]', gameKey: "espn:2026:401752889", gameLabel: "Week 10" };
  const manifest = { schemaVersion: 1, clips: [buildClip(item, 1), buildClip(item, 2)] };
  const result = validateSharedFilmManifest(manifest);
  assert.equal(result.clips.length, 2);
  assert.equal(result.clips[0].statKey, '["Receiving","Receptions"]');
});

test("splits big imports into smaller pushes and reads the real board data", () => {
  const mb = (n) => ({ size: n * 1024 * 1024 });
  assert.deepEqual(batches([mb(90), mb(90), mb(90), mb(90), mb(90)]).map((b) => b.length), [4, 1]);
  assert.ok(loadPlayers(path.join(__dirname, "..")).length >= 168);
});
