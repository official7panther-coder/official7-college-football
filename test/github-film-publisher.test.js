const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validateVideoUpload,
  MAX_VIDEO_BYTES,
  verifyRepositoryAdmin,
  publishVideo,
  updateClipMapping
} = require("../lib/github-film-publisher");

function createGithubMock() {
  let manifest = { schemaVersion: 1, clips: [] };
  let sha = "manifest-sha-1";
  const writes = [];
  const fetchImpl = async (url, options) => {
    if (options.method === "PUT") {
      const request = JSON.parse(options.body);
      writes.push({ url, request });
      if (url.endsWith("/data/shared-film-clips.json")) {
        manifest = JSON.parse(Buffer.from(request.content, "base64").toString("utf8"));
        sha = `manifest-sha-${writes.length + 1}`;
      }
      return Response.json({ content: { path: url.split("/contents/")[1] } });
    }
    return Response.json({
      sha,
      content: Buffer.from(JSON.stringify(manifest)).toString("base64")
    });
  };
  return { fetchImpl, writes, getManifest: () => manifest };
}

test("owner authorization requires repository admin access", async () => {
  const ownerFetch = async (url, options) => {
    assert.match(url, /\/repos\/official7panther-coder\/official7-college-football$/);
    assert.equal(options.headers.Authorization, "Bearer owner-token");
    return Response.json({
      owner: { login: "official7panther-coder" },
      permissions: { admin: true }
    });
  };
  assert.equal(await verifyRepositoryAdmin("owner-token", ownerFetch), true);

  const contributorFetch = async () => Response.json({
    owner: { login: "official7panther-coder" },
    permissions: { admin: false, push: true }
  });
  await assert.rejects(verifyRepositoryAdmin("contributor-token", contributorFetch), /must be an administrator/);
});

test("allows supported owner video types and rejects unsafe uploads", () => {
  assert.equal(validateVideoUpload("highlight.mp4", "video/mp4", 1024), true);
  assert.throws(() => validateVideoUpload("script.exe", "application/x-msdownload", 1024), /Only MP4/);
  assert.throws(() => validateVideoUpload("script.exe", "video/mp4", 1024), /extension does not match/);
  assert.throws(() => validateVideoUpload("empty.mp4", "video/mp4", 0), /empty/);
  assert.throws(() => validateVideoUpload("huge.mp4", "video/mp4", MAX_VIDEO_BYTES + 1), /50 MB/);
});

test("rejects invalid stat metadata before making GitHub writes", async () => {
  const github = createGithubMock();
  await assert.rejects(publishVideo({
    token: "owner-token",
    fileName: "highlight.mp4",
    mimeType: "video/mp4",
    bytes: Buffer.from("video"),
    playerId: "p1",
    statKey: "x".repeat(241),
    fetchImpl: github.fetchImpl
  }), /stat mapping is invalid/);
  assert.equal(github.writes.length, 0);
});

test("publishes the video and its shared player/game mapping to the repository", async () => {
  const github = createGithubMock();
  const clip = await publishVideo({
    token: "owner-token",
    fileName: "highlight.mp4",
    mimeType: "video/mp4",
    bytes: Buffer.from("video"),
    playerId: "player/1",
    playerName: "Prospect",
    label: "Week 1",
    gameKey: "espn:2026:401",
    gameLabel: "Week 1 vs Team",
    statKey: JSON.stringify(["Passing", "Attempts"]),
    fetchImpl: github.fetchImpl
  });

  assert.equal(github.writes.length, 2);
  assert.match(github.writes[0].url, /assets\/shared-film\/player-1\/.*\.mp4$/);
  assert.equal(github.getManifest().clips[0].id, clip.id);
  assert.equal(github.getManifest().clips[0].gameKey, "espn:2026:401");
  assert.equal(github.getManifest().clips[0].statKey, JSON.stringify(["Passing", "Attempts"]));
  assert.match(clip.url, /^https:\/\/raw\.githubusercontent\.com\/official7panther-coder\/official7-college-football\/main\/assets\/shared-film\//);

  await updateClipMapping({
    token: "owner-token",
    clipId: clip.id,
    gameKey: null,
    gameLabel: null,
    statKey: null,
    fetchImpl: github.fetchImpl
  });
  assert.equal(github.getManifest().clips[0].gameKey, null);
  assert.equal(github.getManifest().clips[0].statKey, null);
});
