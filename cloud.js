// Cloud studio: installs the SilencoreX renderer into your GitHub repo, sends a voice or reel request,
// waits for the Actions run to publish it, and downloads the result. The token never leaves this phone except to api.github.com.
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const cfg = () => ({ token: store.get("gh_t", "").trim(), repo: store.get("gh_r", "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "") });
export const ready = () => { const c = cfg(); return !!c.token && /^[\w.-]+\/[\w.-]+$/.test(c.repo); };
async function gh(path, { method = "GET", body, accept = "application/vnd.github+json" } = {}) {
  const c = cfg(); if (!ready()) throw new Error("Add your GitHub token and repo (owner/name) first.");
  try { return await fetch("https://api.github.com" + path.replace("{repo}", c.repo), { method, headers: { Authorization: "Bearer " + c.token, Accept: accept, "X-GitHub-Api-Version": "2022-11-28", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new Error("Could not reach GitHub. Check your connection."); }
}
const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
export async function check() {
  const r = await gh("/repos/{repo}"); if (r.status === 401) throw new Error("GitHub rejected the token. Create a new one and paste it again.");
  if (r.status === 404) throw new Error("Repo not found, or the token cannot see it. Check the name and the token's repository access.");
  if (!r.ok) throw new Error(`GitHub returned ${r.status}.`); const j = await r.json();
  return { name: j.full_name, isPrivate: j.private, push: j.permissions?.push !== false };
}
async function put(path, text, msg) {
  const g = await gh(`/repos/{repo}/contents/${path}`); let sha;
  if (g.ok) sha = (await g.json()).sha; else if (g.status !== 404) throw new Error(g.status === 401 ? "GitHub rejected the token." : `GitHub returned ${g.status}.`);
  const r = await gh(`/repos/{repo}/contents/${path}`, { method: "PUT", body: { message: msg, content: b64(text), ...(sha ? { sha } : {}) } });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    if (path.startsWith(".github/") && (r.status === 403 || r.status === 404 || r.status === 422)) throw new Error("The token cannot write workflow files. Add the Workflows (read and write) permission, or use a classic token with the workflow scope.");
    throw new Error(r.status === 403 || r.status === 404 ? "The token cannot write to this repo. It needs Contents: read and write." : j.message || `GitHub returned ${r.status}.`);
  }
}
export async function install(onStep) {
  const files = await (await fetch("cloud/manifest.json")).json(); let n = 0;
  for (const f of files) { onStep(++n, files.length, f.dst); const res = await fetch(f.src); if (!res.ok) throw new Error(`Missing app file ${f.src}.`); await put(f.dst, await res.text(), "SilencoreX cloud studio: " + f.dst); }
}
async function request(kind, file, payload, onStatus) {
  const rid = Math.random().toString(36).slice(2, 10), t0 = Date.now(); payload.rid = rid;
  onStatus("Sending to GitHub"); await put(file, JSON.stringify(payload, null, 2), `${kind} request ${rid}`);
  for (let k = 0; ; k++) {
    await sleep(k < 2 ? 4000 : 7000); if (Date.now() - t0 > 20 * 60e3) throw new Error("The render is taking too long. Open the Actions tab of your repo to check it.");
    const m = await gh(`/repos/{repo}/contents/meta.json?ref=renders-${kind}`);
    if (m.ok) { const meta = JSON.parse(atob((await m.json()).content.replace(/\n/g, ""))); if (meta.rid === rid) { if (meta.status !== "done") throw new Error("The render failed on GitHub. Open the Actions tab of your repo to see why."); return meta; } }
    const runs = await gh("/repos/{repo}/actions/runs?per_page=1").catch(() => null);
    if (runs?.ok) { const r0 = (await runs.json()).workflow_runs?.[0]; onStatus(r0 && Date.parse(r0.created_at) >= t0 - 120000 ? (r0.status === "queued" ? "Waiting for a GitHub runner" : r0.status === "in_progress" ? "Rendering on GitHub" : "Finishing up") : "Waiting for GitHub to start"); } else onStatus("Rendering on GitHub");
  }
}
async function fetchFile(kind, name) {
  const r = await gh(`/repos/{repo}/contents/${name}?ref=renders-${kind}`, { accept: "application/vnd.github.raw+json" });
  if (!r.ok) throw new Error(`Could not download ${name} (${r.status}).`); return r.blob();
}
export async function renderVoice({ text, voice, emotion = "normal", speed = 1 }, onStatus) {
  await request("voice", "ai/say.json", { text, voice, emotion, speed }, onStatus); onStatus("Downloading the voice");
  const [audio, js] = await Promise.all([fetchFile("voice", "voice.mp3"), fetchFile("voice", "voice.json")]); return { audio, marks: JSON.parse(await js.text()) };
}
export async function renderReel(spec, onStatus) { await request("reel", "ai/reel.json", spec, onStatus); onStatus("Downloading the reel"); return fetchFile("reel", "reel.mp4"); }
