const OWNER = "official7panther-coder";
const REPO = "official7-college-football";
const BRANCH = "main";
const API_ROOT = "https://api.github.com";
const RAW_ROOT = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}`;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
  "video/ogg"
]);
const EXTENSIONS_BY_TYPE = {
  "video/mp4": new Set([".mp4"]),
  "video/webm": new Set([".webm"]),
  "video/quicktime": new Set([".mov"]),
  "video/x-m4v": new Set([".m4v"]),
  "video/ogg": new Set([".ogg"])
};

function validateVideoUpload(fileName, mimeType, byteLength) {
  if (typeof fileName !== "string" || !fileName.trim()) {
    throw new Error("A video filename is required.");
  }
  if (!ALLOWED_VIDEO_TYPES.has(mimeType)) {
    throw new Error("Only MP4, WebM, MOV, M4V, and OGG video files are allowed.");
  }
  const extension = pathExtension(fileName);
  if (extension && !EXTENSIONS_BY_TYPE[mimeType].has(extension)) {
    throw new Error("The video file extension does not match its media type.");
  }
  if (!Number.isSafeInteger(byteLength) || byteLength <= 0) {
    throw new Error("The video file is empty.");
  }
  if (byteLength > MAX_VIDEO_BYTES) {
    throw new Error("The video file exceeds the 50 MB upload limit.");
  }
  return true;
}

function validateGameMapping(gameKey, gameLabel) {
  if ((gameKey != null && (typeof gameKey !== "string" || gameKey.length > 200)) ||
      (gameLabel != null && (typeof gameLabel !== "string" || gameLabel.length > 200))) {
    throw new Error("The shared film game mapping is invalid.");
  }
}

function validateStatKey(statKey) {
  if (statKey != null && (typeof statKey !== "string" || statKey.length > 240)) {
    throw new Error("The shared film stat mapping is invalid.");
  }
}

function sanitizeSegment(value, fallback = "file") {
  const cleaned = String(value || "")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return cleaned || fallback;
}

function getExtension(fileName, mimeType) {
  const extension = pathExtension(fileName).toLowerCase();
  return extension || Array.from(EXTENSIONS_BY_TYPE[mimeType])[0];
}

function pathExtension(fileName) {
  const match = String(fileName).toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : "";
}

async function githubJson(fetchImpl, url, token, options = {}) {
  const response = await fetchImpl(url, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const detail = payload && payload.message ? payload.message : `GitHub request failed (${response.status}).`;
    const error = new Error(detail);
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function verifyRepositoryAdmin(token, fetchImpl = fetch) {
  if (typeof token !== "string" || !token.trim()) {
    throw new Error("A GitHub owner token is required.");
  }
  const repository = await githubJson(
    fetchImpl,
    `${API_ROOT}/repos/${OWNER}/${REPO}`,
    token
  );
  if (
    !repository ||
    !repository.owner ||
    typeof repository.owner.login !== "string" ||
    repository.owner.login.toLowerCase() !== OWNER.toLowerCase() ||
    !repository.permissions ||
    repository.permissions.admin !== true
  ) {
    throw new Error(`The authenticated GitHub account must be an administrator of ${OWNER}/${REPO}.`);
  }
  return true;
}

async function writeFile(fetchImpl, token, repoPath, base64Content, message, sha) {
  const body = {
    message,
    content: base64Content,
    branch: BRANCH
  };
  if (sha) body.sha = sha;
  return githubJson(
    fetchImpl,
    `${API_ROOT}/repos/${OWNER}/${REPO}/contents/${repoPath}`,
    token,
    { method: "PUT", body: JSON.stringify(body) }
  );
}

async function updateManifest(fetchImpl, token, update, message) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const payload = await githubJson(
      fetchImpl,
      `${API_ROOT}/repos/${OWNER}/${REPO}/contents/data/shared-film-clips.json?ref=${BRANCH}`,
      token
    );
    if (!payload || typeof payload.sha !== "string" || typeof payload.content !== "string") {
      throw new Error("The repository shared-film manifest could not be read.");
    }
    const manifest = JSON.parse(Buffer.from(payload.content, "base64").toString("utf8"));
    if (!manifest || manifest.schemaVersion !== 1 || !Array.isArray(manifest.clips)) {
      throw new Error("The repository shared-film manifest is invalid.");
    }
    update(manifest);
    try {
      await writeFile(
        fetchImpl,
        token,
        "data/shared-film-clips.json",
        Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8").toString("base64"),
        message,
        payload.sha
      );
      return manifest;
    } catch (error) {
      if (![409, 422].includes(error.status) || attempt === 2) throw error;
    }
  }
  throw new Error("The repository manifest changed repeatedly. Retry the upload.");
}

function makeClipId() {
  return `github-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function publishVideo({ token, fileName, mimeType, bytes, playerId, playerName, label, gameKey, gameLabel, statKey, fetchImpl = fetch }) {
  if (!token) throw new Error("GitHub owner write authorization is not configured.");
  validateVideoUpload(fileName, mimeType, bytes.byteLength);
  validateGameMapping(gameKey, gameLabel);
  validateStatKey(statKey);
  if (typeof playerId !== "string" || !playerId.trim() || playerId.length > 120) {
    throw new Error("A valid player ID is required for shared film.");
  }
  const playerSegment = sanitizeSegment(playerId, "player");
  const clipId = makeClipId();
  const extension = getExtension(fileName, mimeType);
  const repoPath = `assets/shared-film/${playerSegment}/${clipId}${extension}`;
  await writeFile(
    fetchImpl,
    token,
    repoPath,
    Buffer.from(bytes).toString("base64"),
    `Add Official 7 shared film ${sanitizeSegment(fileName, "video")}`
  );

  const clip = {
    id: clipId,
    playerId: String(playerId),
    playerName: String(playerName || "").slice(0, 160),
    kind: "github",
    url: `${RAW_ROOT}/${repoPath}`,
    label: String(label || fileName).trim().slice(0, 200),
    filename: String(fileName).slice(0, 240),
    repoPath,
    gameKey: gameKey || null,
    gameLabel: gameLabel || null,
    statKey: statKey || null
  };
  await updateManifest(
    fetchImpl,
    token,
    (manifest) => {
      if (manifest.clips.some((entry) => entry.id === clip.id)) {
        throw new Error("The repository already contains this shared-film clip ID.");
      }
      manifest.clips.push(clip);
    },
    `Update Official 7 shared film mapping for ${sanitizeSegment(playerName, "player")}`,
  );
  return clip;
}

async function updateClipMapping({ token, clipId, gameKey, gameLabel, statKey, fetchImpl = fetch }) {
  if (!token) throw new Error("GitHub owner write authorization is not configured.");
  if (typeof clipId !== "string" || !clipId.trim()) throw new Error("A shared clip ID is required.");
  validateGameMapping(gameKey, gameLabel);
  validateStatKey(statKey);
  let updatedClip;
  await updateManifest(
    fetchImpl,
    token,
    (manifest) => {
      const clip = manifest.clips.find((item) => item.id === clipId);
      if (!clip) throw new Error("The shared clip mapping was not found in the repository.");
      clip.gameKey = gameKey || null;
      clip.gameLabel = gameLabel || null;
      clip.statKey = statKey || null;
      updatedClip = clip;
    },
    `Update Official 7 game mapping for ${clipId}`,
  );
  return updatedClip;
}

module.exports = {
  OWNER,
  REPO,
  BRANCH,
  MAX_VIDEO_BYTES,
  ALLOWED_VIDEO_TYPES,
  validateVideoUpload,
  verifyRepositoryAdmin,
  publishVideo,
  updateClipMapping
};
