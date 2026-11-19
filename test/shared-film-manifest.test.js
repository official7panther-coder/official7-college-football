const test = require("node:test");
const assert = require("node:assert/strict");
const { validateSharedFilmManifest } = require("../lib/shared-film-manifest");

const validClip = {
  id: "clip-1",
  playerId: "p1",
  url: "https://raw.githubusercontent.com/official7panther-coder/official7-college-football/main/assets/shared-film/p1/github-123.mp4",
  label: "Week 1",
  filename: "film.mp4",
  gameKey: "espn:2026:401000001",
  gameLabel: "Week 1 vs Texas",
  statKey: JSON.stringify(["Passing", "Attempts"])
};

test("validates and normalizes release-distributed GitHub clip mappings", () => {
  assert.deepEqual(validateSharedFilmManifest({ schemaVersion: 1, clips: [validClip] }), {
    schemaVersion: 1,
    clips: [{ ...validClip, kind: "github", shared: true }]
  });
});

test("rejects malformed manifests, non-GitHub URLs, and duplicate clip IDs", () => {
  assert.throws(() => validateSharedFilmManifest({ schemaVersion: 2, clips: [] }), /schemaVersion 1/);
  assert.throws(() => validateSharedFilmManifest({ schemaVersion: 1, clips: [{ ...validClip, url: "http://raw.githubusercontent.com/official7panther-coder/official7-college-football/main/assets/shared-film/p1/a.mp4" }] }), /public GitHub repository video URL/);
  assert.throws(() => validateSharedFilmManifest({ schemaVersion: 1, clips: [validClip, validClip] }), /duplicate clip ID/);
  assert.throws(() => validateSharedFilmManifest({ schemaVersion: 1, clips: [{ ...validClip, statKey: "x".repeat(241) }] }), /invalid game information/);
});
