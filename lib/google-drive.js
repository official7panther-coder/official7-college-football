const fs = require("node:fs");
const http = require("node:http");
const crypto = require("node:crypto");
const path = require("node:path");

const FOLDER = "Prospects";
const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TYPES = { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".m4v": "video/x-m4v", ".ogg": "video/ogg" };

function createDrive({ app, safeStorage, shell, dialog }) {
  const store = () => path.join(app.getPath("userData"), "google-drive.enc");
  let access = { token: "", expires: 0 };

  const load = () => {
    try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(store()))); } catch { return null; }
  };

  async function tokenRequest(params) {
    const res = await fetch(TOKEN_URL, { method: "POST", body: new URLSearchParams(params) });
    const data = await res.json();
    if (data.error === "invalid_grant" && params.grant_type === "refresh_token") fs.rmSync(store(), { force: true });
    if (!res.ok) throw new Error(`Google sign-in failed (${data.error}). Click Connect Google Drive again.`);
    access = { token: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
    return data;
  }

  async function token() {
    if (access.token && Date.now() < access.expires) return access.token;
    const saved = load();
    if (!saved) throw new Error("Connect Google Drive first.");
    await tokenRequest({ client_id: saved.id, client_secret: saved.secret, refresh_token: saved.refresh, grant_type: "refresh_token" });
    return access.token;
  }

  async function connect() {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows secure storage is not available.");
    const picked = await dialog.showOpenDialog({ title: "Choose your Google OAuth JSON", filters: [{ name: "JSON", extensions: ["json"] }], properties: ["openFile"] });
    if (picked.canceled) return false;
    const client = JSON.parse(fs.readFileSync(picked.filePaths[0], "utf8")).installed;
    if (!client) throw new Error("That JSON is not a Desktop app client. Create an OAuth client of type Desktop app.");
    const verifier = crypto.randomBytes(48).toString("base64url");
    const state = crypto.randomBytes(16).toString("hex");
    const server = http.createServer();
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const redirect = `http://127.0.0.1:${server.address().port}`;
    let timer;
    const code = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Google sign-in timed out.")), 180000);
      server.on("request", (req, res) => {
        const query = new URL(req.url, redirect).searchParams;
        if (query.get("state") !== state) { res.end(); return; }
        res.end("Done. You can close this tab and return to Official 7.");
        if (query.get("code")) resolve(query.get("code"));
        else reject(new Error("Google sign-in was cancelled."));
      });
    });
    try {
      await shell.openExternal("https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: client.client_id, redirect_uri: redirect, response_type: "code", state,
        scope: "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly", access_type: "offline", prompt: "consent",
        code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256"
      }));
      const data = await tokenRequest({ client_id: client.client_id, client_secret: client.client_secret, code: await code, code_verifier: verifier, redirect_uri: redirect, grant_type: "authorization_code" });
      fs.writeFileSync(store(), safeStorage.encryptString(JSON.stringify({ id: client.client_id, secret: client.client_secret, refresh: data.refresh_token, read: String(data.scope).includes("drive.readonly") })));
      await folderId();
      return true;
    } finally {
      clearTimeout(timer);
      server.close();
    }
  }

  async function call(url, options = {}) {
    const res = await fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${await token()}` } });
    if (!res.ok) throw new Error(`Google Drive request failed (${res.status}). Check the Drive API is enabled and you have space.`);
    return res;
  }

  async function folderId() {
    const q = `name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const found = await (await call(`${API}?q=${encodeURIComponent(q)}&fields=files(id)`)).json();
    if (found.files.length) return found.files[0].id;
    const made = await call(`${API}?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: FOLDER, mimeType: "application/vnd.google-apps.folder" }) });
    return (await made.json()).id;
  }

  async function upload(filePath, name) {
    const type = TYPES[path.extname(String(filePath)).toLowerCase()];
    if (!type) throw new Error("Only MP4, WebM, MOV, M4V, and OGG videos are supported.");
    const size = fs.statSync(filePath).size;
    const start = await call(UPLOAD, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Upload-Content-Type": type, "X-Upload-Content-Length": String(size) },
      body: JSON.stringify({ name: String(name).slice(0, 240), parents: [await folderId()] })
    });
    const done = await call(start.headers.get("location"), { method: "PUT", headers: { "Content-Type": type, "Content-Length": String(size) }, body: fs.createReadStream(filePath), duplex: "half" });
    return (await done.json()).id;
  }

  // Streams a Drive video to the player without saving a copy. Range keeps seeking working.
  async function stream(request) {
    const id = new URL(request.url).pathname.slice(1);
    if (!/^[\w-]{10,200}$/.test(id)) return new Response("Bad video id", { status: 400 });
    const range = request.headers.get("range");
    try {
      const res = await call(`${API}/${id}?alt=media`, { headers: range ? { Range: range } : {} });
      const headers = new Headers({ "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" });
      for (const key of ["content-type", "content-length", "content-range"]) if (res.headers.get(key)) headers.set(key, res.headers.get(key));
      return new Response(res.body, { status: res.status, headers });
    } catch (error) {
      return new Response(error.message, { status: 502 });
    }
  }

  async function list(search) {
    const term = String(search || "").slice(0, 100).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const q = `mimeType contains 'video/' and trashed=false` + (term ? ` and name contains '${term}'` : "");
    const res = await call(`${API}?q=${encodeURIComponent(q)}&pageSize=50&orderBy=modifiedTime desc&fields=files(id,name)`);
    return (await res.json()).files;
  }

  async function backup(json) {
    const name = "official7-backup.json";
    const found = await (await call(`${API}?q=${encodeURIComponent(`name='${name}' and trashed=false`)}&fields=files(id)`)).json();
    let id = found.files[0]?.id;
    if (!id) id = (await (await call(`${API}?fields=id`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, parents: [await folderId()] }) })).json()).id;
    await call(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: String(json) });
    return true;
  }

  return { connect, upload, stream, list, backup, connected: () => Boolean(load()?.read) };
}

module.exports = { createDrive };
