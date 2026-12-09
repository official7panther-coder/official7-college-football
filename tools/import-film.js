#!/usr/bin/env node
/*
 * Bulk film import for Official 7.
 *   node tools\import-film.js "D:\Film" [--csv clips.csv] [--dry-run] [--no-git]
 *
 * 1. Run it once with just the folder: it writes clips.csv listing every video so you can fill in
 *    player / label / stat / game.
 * 2. Fill the CSV, run it again: it checks every row, copies the videos into assets/shared-film/,
 *    adds them to data/shared-film-clips.json, then commits and pushes (uses your own git login).
 * The installed app reads the manifest live from GitHub, so clips show up without a new app release.
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const OWNER = "official7panther-coder";
const REPO = "official7-college-football";
const RAW_ROOT = `https://raw.githubusercontent.com/${OWNER}/${REPO}/main`;
const MAX_FILE_BYTES = 95 * 1024 * 1024;   // git/GitHub reject single files over 100 MB
const BATCH_BYTES = 400 * 1024 * 1024;     // keep each push comfortably small
const TYPES = { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4v": "video/x-m4v", ".ogg": "video/ogg" };
const COLUMNS = ["file", "player", "label", "stat", "gameId", "game", "playerId"];

function parseCsv(text) {
  const rows = []; let row = []; let cell = ""; let quoted = false;
  const src = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  if (!rows.length) return [];
  const header = rows[0].map((name) => name.trim().toLowerCase());
  return rows.slice(1).map((values) => {
    const record = {};
    header.forEach((name, index) => { record[name] = (values[index] || "").trim(); });
    return record;
  });
}

function csvCell(value) {
  const text = String(value == null ? "" : value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function normalizeName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "").replace(/[^a-z0-9]/g, "");
}

function loadPlayers(repoPath) {
  const text = fs.readFileSync(path.join(repoPath, "data", "official7-board-2027.js"), "utf8");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  const data = JSON.parse(text.slice(start, end + 1));
  return data.players.map((player) => ({ id: player.id, name: player.name, school: player.school }));
}

// "incompletions" or "Category|Stat" (copy both from the Film Room clips panel, e.g. Passing|Interceptions)
function buildStatKey(value) {
  const text = String(value || "").trim();
  if (!text) return null;
  if (text.toLowerCase() === "incompletions") return "incompletions";
  const parts = text.split("|").map((part) => part.trim());
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(`stat "${text}" must be "incompletions" or "Category|Stat" such as Passing|Interceptions`);
  }
  return JSON.stringify([parts[0], parts[1]]);
}

function sanitizeSegment(value, fallback = "file") {
  const cleaned = String(value || "").normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
  return cleaned || fallback;
}

function planRows(rows, players, folder, fileSystem = fs) {
  const byName = new Map();
  const duplicates = new Set();
  players.forEach((player) => {
    const key = normalizeName(player.name);
    if (byName.has(key)) duplicates.add(key);
    byName.set(key, player);
  });
  const ok = []; const problems = [];
  rows.forEach((row, index) => {
    const line = index + 2;
    const fail = (message) => problems.push(`Row ${line} (${row.file || "no file"}): ${message}`);
    if (!row.file) return fail("no file name");
    const full = path.resolve(folder, row.file);
    let stat;
    try { stat = fileSystem.statSync(full); } catch { return fail("file not found in the folder"); }
    const extension = path.extname(row.file).toLowerCase();
    if (!TYPES[extension]) return fail("only .mp4 .webm .mov .m4v .ogg videos are supported");
    if (stat.size <= 0) return fail("file is empty");
    if (stat.size > MAX_FILE_BYTES) return fail(`file is ${(stat.size / 1048576).toFixed(0)} MB; GitHub rejects files over 100 MB. Compress it first (HandBrake works well)`);
    let playerId = row.playerid;
    let playerName = row.player;
    if (!playerId) {
      const key = normalizeName(row.player);
      if (!key) return fail("no player name");
      if (duplicates.has(key)) return fail(`more than one player is called "${row.player}"; add their playerId column`);
      const match = byName.get(key);
      if (!match) return fail(`no player named "${row.player}" on the board; check the spelling or add playerId`);
      playerId = match.id; playerName = match.name;
    }
    const label = (row.label || path.basename(row.file, extension)).trim().slice(0, 200);
    let statKey;
    try { statKey = buildStatKey(row.stat); } catch (error) { return fail(error.message); }
    let gameKey = null;
    if (row.gameid) {
      if (!/^\d{6,12}$/.test(row.gameid)) return fail("gameId must be the ESPN game number, e.g. 401752889");
      gameKey = `espn:2026:${row.gameid}`;
    }
    const gameLabel = row.game ? row.game.slice(0, 200) : null;
    ok.push({ full, size: stat.size, extension, playerId: String(playerId), playerName: String(playerName || "").slice(0, 160), label, statKey, gameKey, gameLabel, filename: path.basename(row.file).slice(0, 240) });
  });
  return { ok, problems };
}

function makeClipId(counter) {
  return `github-${Date.now()}-${counter}${Math.random().toString(36).slice(2, 7)}`;
}

function buildClip(item, counter) {
  const id = makeClipId(counter);
  const segment = sanitizeSegment(item.playerId, "player");
  const repoPath = `assets/shared-film/${segment}/${id}${item.extension}`;
  return {
    id, playerId: item.playerId, playerName: item.playerName, kind: "github",
    url: `${RAW_ROOT}/${repoPath}`, label: item.label, filename: item.filename, repoPath,
    gameKey: item.gameKey, gameLabel: item.gameLabel, statKey: item.statKey
  };
}

function writeManifest(repoPath, newClips) {
  const file = path.join(repoPath, "data", "shared-film-clips.json");
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.clips)) throw new Error("data/shared-film-clips.json is not a valid manifest.");
  manifest.clips.push(...newClips);
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n", "utf8"); // UTF-8, no BOM
}

function batches(items) {
  const out = []; let current = []; let size = 0;
  items.forEach((item) => {
    if (current.length && size + item.size > BATCH_BYTES) { out.push(current); current = []; size = 0; }
    current.push(item); size += item.size;
  });
  if (current.length) out.push(current);
  return out;
}

function git(repoPath, args) { return execFileSync("git", args, { cwd: repoPath, stdio: "inherit" }); }

function writeTemplate(folder, csvPath) {
  const files = fs.readdirSync(folder).filter((name) => TYPES[path.extname(name).toLowerCase()]).sort();
  if (!files.length) throw new Error(`No video files were found in ${folder}.`);
  const lines = [COLUMNS.join(",")].concat(files.map((name) => [name, "", "", "", "", "", ""].map(csvCell).join(",")));
  fs.writeFileSync(csvPath, lines.join("\r\n") + "\r\n", "utf8");
  return files.length;
}

function main(argv) {
  const args = argv.slice(2);
  const flag = (name) => args.includes(name);
  const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const folder = args.find((arg, i) => !arg.startsWith("--") && args[i - 1] !== "--csv" && args[i - 1] !== "--repo");
  if (!folder) { console.log('Usage: node tools\\import-film.js "D:\\Film" [--csv clips.csv] [--dry-run] [--no-git]'); return 1; }
  const repoPath = path.resolve(option("--repo") || process.cwd());
  const folderPath = path.resolve(folder);
  const csvPath = path.resolve(option("--csv") || path.join(folderPath, "clips.csv"));
  if (!fs.existsSync(path.join(repoPath, "data", "shared-film-clips.json"))) { console.log("Run this from the official7-college-football folder (or pass --repo)."); return 1; }
  if (!fs.existsSync(csvPath)) {
    const count = writeTemplate(folderPath, csvPath);
    console.log(`Wrote ${csvPath} with ${count} video(s).\nFill in player, label, stat and game for each row, then run this command again.\n` +
      "  player: name as on your board     label: what the clip shows     stat: incompletions or Category|Stat (Passing|Interceptions)\n" +
      "  gameId: ESPN game number          game: label shown in the app    playerId: only if two players share a name");
    return 0;
  }
  const { ok, problems } = planRows(parseCsv(fs.readFileSync(csvPath, "utf8")), loadPlayers(repoPath), folderPath);
  problems.forEach((message) => console.log("PROBLEM  " + message));
  console.log(`${ok.length} clip(s) ready, ${problems.length} problem(s).`);
  ok.forEach((item) => console.log(`  ${item.playerName}: ${item.label}${item.statKey ? "  [" + item.statKey + "]" : ""}  (${(item.size / 1048576).toFixed(1)} MB)`));
  if (problems.length) { console.log("Fix the problems above and run again. Nothing was uploaded."); return 1; }
  if (!ok.length) { console.log("Nothing to import."); return 0; }
  if (flag("--dry-run")) { console.log("Dry run only. Nothing was copied or uploaded."); return 0; }
  const useGit = !flag("--no-git");
  if (useGit) git(repoPath, ["pull", "--ff-only"]);
  let counter = 0; let total = 0;
  batches(ok).forEach((batch, batchIndex, all) => {
    const clips = batch.map((item) => {
      const clip = buildClip(item, counter += 1);
      const target = path.join(repoPath, ...clip.repoPath.split("/"));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(item.full, target);
      return clip;
    });
    writeManifest(repoPath, clips);
    total += clips.length;
    if (useGit) {
      git(repoPath, ["add", "assets/shared-film", "data/shared-film-clips.json"]);
      git(repoPath, ["commit", "-m", `Add ${clips.length} Official 7 shared film clip(s) (${batchIndex + 1}/${all.length})`]);
      git(repoPath, ["push"]);
    }
  });
  console.log(`Done: ${total} clip(s) ${useGit ? "pushed to GitHub" : "copied (not committed)"}. Open the app and reload Film Room to see them.`);
  return 0;
}

module.exports = { parseCsv, normalizeName, loadPlayers, buildStatKey, planRows, buildClip, batches, MAX_FILE_BYTES };
if (require.main === module) { try { process.exitCode = main(process.argv); } catch (error) { console.error("Error: " + error.message); process.exitCode = 1; } }
