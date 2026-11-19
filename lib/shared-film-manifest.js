function validateSharedFilmManifest(manifest) {
  if (!manifest || typeof manifest !== "object" || manifest.schemaVersion !== 1 || !Array.isArray(manifest.clips)) {
    throw new Error("The shared-film manifest must use schemaVersion 1 and contain a clips array.");
  }

  const seen = new Set();
  const clips = manifest.clips.map((clip) => {
    if (
      !clip ||
      typeof clip !== "object" ||
      typeof clip.id !== "string" ||
      !clip.id.trim() ||
      clip.id.length > 240 ||
      typeof clip.playerId !== "string" ||
      !clip.playerId.trim() ||
      clip.playerId.length > 120 ||
      typeof clip.url !== "string" ||
      typeof clip.label !== "string" ||
      !clip.label.trim() ||
      clip.label.length > 200
    ) {
      throw new Error("The shared-film manifest contains an invalid clip record.");
    }

    let url;
    try {
      url = new URL(clip.url);
    } catch {
      throw new Error(`Shared film clip ${clip.id} has an invalid URL.`);
    }
    if (url.protocol !== "https:" ||
        url.hostname !== "raw.githubusercontent.com" ||
        !/^\/official7panther-coder\/official7-college-football\/main\/assets\/shared-film\//.test(url.pathname)) {
      throw new Error(`Shared film clip ${clip.id} must use a public GitHub repository video URL.`);
    }
    if (seen.has(clip.id)) throw new Error(`The shared-film manifest contains a duplicate clip ID: ${clip.id}.`);
    seen.add(clip.id);

    const gameKey = clip.gameKey == null ? null : clip.gameKey;
    const gameLabel = clip.gameLabel == null ? null : clip.gameLabel;
    const statKey = clip.statKey == null ? null : clip.statKey;
    if ((gameKey !== null && (typeof gameKey !== "string" || gameKey.length > 200)) ||
        (gameLabel !== null && (typeof gameLabel !== "string" || gameLabel.length > 200)) ||
        (statKey !== null && (typeof statKey !== "string" || statKey.length > 240))) {
      throw new Error(`Shared film clip ${clip.id} has invalid game information.`);
    }

    return {
      id: clip.id,
      playerId: clip.playerId,
      kind: "github",
      url: url.href,
      label: clip.label.trim(),
      filename: typeof clip.filename === "string" ? clip.filename.slice(0, 240) : "",
      gameKey,
      gameLabel,
      statKey,
      shared: true
    };
  });

  return { schemaVersion: 1, clips };
}

module.exports = { validateSharedFilmManifest };
