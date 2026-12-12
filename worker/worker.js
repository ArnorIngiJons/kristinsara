/**
 * Admin API for kristinsara.com (Cloudflare Worker, single file, no dependencies).
 *
 * The site itself is static (GitHub Pages, served from docs/ on main). This
 * Worker lets the admin page at /admin/ change the content files under
 * docs/content/ by committing to the GitHub repository; GitHub Pages then
 * redeploys the site by itself.
 *
 * Endpoints (all JSON; everything except /login needs "Authorization: Bearer <token>"):
 *   POST /login   {email, password}               -> {token, expires}
 *   GET  /state                                   -> {head, site, cv, projects: [{slug, data, files}]}
 *   POST /blob    body: base64 text of one file   -> {sha}
 *   POST /commit  {base, message, put, remove, removeDirs}
 *                 put:    [{path, text} | {path, sha}]   (paths relative to docs/content/)
 *                 remove: [path], removeDirs: [path]     -> {commit}
 *     The Worker rebuilds projects/index.json itself (same rules as
 *     tools/portfolio.py build) and refuses the commit if a project is invalid.
 *
 * Configuration (Settings -> Variables and Secrets in the Cloudflare dashboard):
 *   GITHUB_REPO          variable, "owner/repo"
 *   GITHUB_BRANCH        variable, default "main"
 *   ALLOWED_ORIGIN       variable, e.g. "https://kristinsara.com"
 *   ADMIN_EMAIL          secret
 *   ADMIN_PASSWORD_HASH  secret, "pbkdf2$<iterations>$<salt b64>$<hash b64>" from tools/admin_secrets.py
 *   SESSION_SECRET       secret, random string from tools/admin_secrets.py
 *   GITHUB_TOKEN         secret, fine-grained token: this repository only, Contents read and write
 */

const CONTENT = 'docs/content/';
const PROJECTS = 'projects/';
const SESSION_SECONDS = 7 * 24 * 3600;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const URL_RE = /^https?:\/\//i;
// Kept in step with tools/portfolio.py
const REQUIRED_FIELDS = ['title', 'year', 'summary'];
const INDEX_FIELDS = ['title', 'year', 'location', 'category', 'status', 'summary', 'cover', 'featured', 'software'];
const MEDIA_FIELDS = ['drawings', 'renders', 'photos', 'documents'];
const DEFAULT_ORDER = 1000;
const UPLOAD_EXT = /\.(jpe?g|png|webp|gif|pdf|json)$/i;
const MAX_BLOB_BYTES = 40 * 1024 * 1024; // base64 text, ~30 MB file

/** Secrets pasted into the dashboard may pick up spaces or line breaks; none of ours contain any. */
const clean = (value) => String(value || '').replace(/\s+/g, '');
const sessionKey = (env) => clean(env.SESSION_SECRET) + clean(env.ADMIN_PASSWORD_HASH);

class HttpError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const { pathname } = new URL(request.url);
      let result;
      if (pathname === '/login' && request.method === 'POST') result = await login(request, env);
      else {
        await requireSession(request, env);
        if (pathname === '/state' && request.method === 'GET') result = await getState(env);
        else if (pathname === '/blob' && request.method === 'POST') result = await createBlob(request, env);
        else if (pathname === '/commit' && request.method === 'POST') result = await commit(request, env);
        else throw new HttpError(404, 'Not found');
      }
      return json(result, 200, cors);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(err);
      return json({ error: err.message || 'Server error', details: err.details }, status, cors);
    }
  },
};

/* ---------- HTTP helpers ---------- */

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowed.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function readJson(request) {
  try { return await request.json(); } catch { throw new HttpError(400, 'Invalid JSON body'); }
}

/* ---------- Auth ---------- */

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const b64url = (buf) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

async function login(request, env) {
  const { email, password } = await readJson(request);
  const [scheme, iterations, salt, hash] = clean(env.ADMIN_PASSWORD_HASH).split('$');
  if (scheme !== 'pbkdf2' || !clean(env.ADMIN_EMAIL) || !clean(env.SESSION_SECRET)) throw new HttpError(500, 'Admin login is not configured');

  const emailOk = safeEqual(String(email || '').trim().toLowerCase(), clean(env.ADMIN_EMAIL).toLowerCase());
  const passOk = safeEqual(await pbkdf2(String(password || ''), fromB64(salt), Number(iterations)), hash);
  if (!emailOk || !passOk) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    throw new HttpError(401, 'Rangt netfang eða lykilorð');
  }
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = `${expires}`;
  return { token: `${payload}.${await hmac(sessionKey(env), payload)}`, expires };
}

async function requireSession(request, env) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const [payload, sig] = token.split('.');
  // Signing with the password hash too means changing the password logs every session out.
  const ok = payload && sig && clean(env.SESSION_SECRET)
    && safeEqual(sig, await hmac(sessionKey(env), payload))
    && Number(payload) > Date.now() / 1000;
  if (!ok) throw new HttpError(401, 'Innskráning er útrunnin. Skráðu þig inn aftur.');
}

/* ---------- GitHub ---------- */

async function gh(env, path, options = {}) {
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${clean(env.GITHUB_TOKEN)}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'portfolio-admin-worker',
      ...(options.body && !(options.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    // Never pass GitHub's 401 through: the admin page treats 401 as "log in again".
    const authProblem = res.status === 401 || res.status === 403;
    const message = authProblem
      ? `GitHub hafnaði tókanum (GITHUB_TOKEN). Athugaðu að hann sé réttur, ekki útrunninn og hafi Contents: Read and write. (${res.status})`
      : `GitHub ${res.status}: ${text.slice(0, 300)}`;
    const err = new HttpError(authProblem || res.status === 404 ? 502 : res.status, message);
    err.githubStatus = res.status;
    throw err;
  }
  return res.json();
}

const branch = (env) => env.GITHUB_BRANCH || 'main';

async function headCommit(env) {
  const ref = await gh(env, `/git/ref/heads/${branch(env)}`);
  const commitObj = await gh(env, `/git/commits/${ref.object.sha}`);
  return { sha: ref.object.sha, tree: commitObj.tree.sha };
}

/** Map of every file path under docs/content/ (relative to it) -> blob sha. */
async function contentTree(env, treeSha) {
  const tree = await gh(env, `/git/trees/${treeSha}?recursive=1`);
  if (tree.truncated) throw new HttpError(500, 'Repository tree is too large to read');
  const files = new Map();
  for (const item of tree.tree) {
    if (item.type === 'blob' && item.path.startsWith(CONTENT)) files.set(item.path.slice(CONTENT.length), item.sha);
  }
  return files;
}

async function blobText(env, sha) {
  const blob = await gh(env, `/git/blobs/${sha}`);
  const bytes = fromB64(blob.content.replace(/\n/g, ''));
  return new TextDecoder().decode(bytes).replace(/^﻿/, '');
}

async function blobJson(env, sha, where) {
  try { return JSON.parse(await blobText(env, sha)); } catch { throw new HttpError(500, `${where} is not valid JSON`); }
}

/** Slugs of project folders (ignoring "_" and "." folders, like the Python tool). */
function projectSlugs(files) {
  const slugs = new Set();
  for (const path of files.keys()) {
    const m = path.match(/^projects\/([^/]+)\//);
    if (m && !/^[_.]/.test(m[1])) slugs.add(m[1]);
  }
  return [...slugs].sort();
}

/* ---------- Endpoints ---------- */

async function getState(env) {
  const head = await headCommit(env);
  const files = await contentTree(env, head.tree);
  const read = (path) => (files.has(path) ? blobJson(env, files.get(path), path) : null);
  const slugs = projectSlugs(files);
  const [site, cv, ...projects] = await Promise.all([
    read('site.json'),
    read('cv.json'),
    ...slugs.map(async (slug) => ({
      slug,
      data: await read(`${PROJECTS}${slug}/project.json`),
      files: [...files.keys()].filter((p) => p.startsWith(`${PROJECTS}${slug}/`)).map((p) => p.slice(PROJECTS.length + slug.length + 1)),
    })),
  ]);
  return { head: head.sha, repo: env.GITHUB_REPO, site, cv, projects };
}

async function createBlob(request, env) {
  const size = Number(request.headers.get('Content-Length') || 0);
  if (size > MAX_BLOB_BYTES) throw new HttpError(413, 'Skráin er of stór');
  // The body is the file as base64 text; it is wrapped without parsing to keep CPU time low.
  const body = new Blob(['{"encoding":"base64","content":"', await request.arrayBuffer(), '"}'], { type: 'application/json' });
  const blob = await gh(env, '/git/blobs', { method: 'POST', body, headers: { 'Content-Type': 'application/json' } });
  return { sha: blob.sha };
}

function checkPath(path) {
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.includes('\\')
      || path.split('/').some((part) => part === '' || part === '.' || part === '..')) {
    throw new HttpError(400, `Invalid path: ${path}`);
  }
  if (path === `${PROJECTS}index.json`) throw new HttpError(400, 'index.json is generated');
  return path;
}

async function commit(request, env) {
  const body = await readJson(request);
  const head = await headCommit(env);
  if (body.base && body.base !== head.sha) {
    throw new HttpError(409, 'Efnið hefur breyst síðan þú opnaðir það. Endurhlaðaðu síðuna og reyndu aftur.');
  }
  const before = await contentTree(env, head.tree); // path -> sha at head
  const files = new Map(before); // becomes the new state
  const texts = new Map(); // path -> text for files given as text in this commit

  for (const dir of body.removeDirs || []) {
    const prefix = `${checkPath(dir).replace(/\/$/, '')}/`;
    for (const path of [...files.keys()]) if (path.startsWith(prefix)) files.delete(path);
  }
  for (const path of body.remove || []) files.delete(checkPath(path));

  const newBlobs = [];
  for (const item of body.put || []) {
    const path = checkPath(item.path);
    if (!UPLOAD_EXT.test(path)) throw new HttpError(400, `File type not allowed: ${path}`);
    if (typeof item.text === 'string') {
      if (path.endsWith('.json')) {
        try { JSON.parse(item.text); } catch { throw new HttpError(400, `${path} is not valid JSON`); }
      }
      texts.set(path, item.text);
      files.set(path, null); // blob created below
    } else if (typeof item.sha === 'string' && /^[0-9a-f]{40}$/.test(item.sha)) {
      files.set(path, item.sha);
      newBlobs.push(path);
    } else {
      throw new HttpError(400, `put entry for ${path} needs text or sha`);
    }
  }

  // Rebuild projects/index.json from the resulting files, with the checks of tools/portfolio.py.
  const errors = [];
  const entries = [];
  for (const slug of projectSlugs(files)) {
    const where = `${slug}/project.json`;
    if (!SLUG_RE.test(slug)) { errors.push(`${slug}: invalid folder name`); continue; }
    const path = `${PROJECTS}${slug}/project.json`;
    if (!files.has(path)) { errors.push(`${slug}: project.json is missing`); continue; }
    let data;
    if (texts.has(path)) data = JSON.parse(texts.get(path));
    else {
      try { data = JSON.parse(await blobText(env, files.get(path))); } catch { errors.push(`${where}: invalid JSON`); continue; }
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) { errors.push(`${where}: top level must be an object`); continue; }
    if (data.published === false) continue;
    for (const field of REQUIRED_FIELDS) {
      const v = data[field];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) errors.push(`${where}: '${field}' vantar`);
    }
    const refs = [];
    if (data.cover) refs.push(['cover', data.cover]);
    for (const field of MEDIA_FIELDS) {
      const items = data[field] || [];
      if (!Array.isArray(items)) { errors.push(`${where}: '${field}' must be a list`); continue; }
      for (const item of items) {
        const file = typeof item === 'string' ? item : item && item.file;
        if (file) refs.push([field, file]); else errors.push(`${where}: an entry in '${field}' has no 'file'`);
      }
    }
    for (const [field, file] of refs) {
      if (URL_RE.test(String(file))) continue;
      const parts = String(file).split('/');
      if (parts.some((p) => p === '..' || p === '' || p === '.')) errors.push(`${where}: ${field} path must stay inside the project folder: ${file}`);
      else if (!files.has(`${PROJECTS}${slug}/${file}`)) errors.push(`${where}: ${field} file not found: ${file}`);
    }
    const order = typeof data.order === 'number' ? data.order : DEFAULT_ORDER;
    const entry = { slug };
    for (const key of INDEX_FIELDS) if (key in data) entry[key] = data[key];
    entries.push({ entry, sort: [order, -yearKey(data.year), String(data.title || '').toLowerCase()] });
  }
  if (errors.length) throw new HttpError(400, 'Verkefnið stenst ekki athugun', errors);

  entries.sort((a, b) => {
    for (let i = 0; i < 3; i++) if (a.sort[i] !== b.sort[i]) return a.sort[i] < b.sort[i] ? -1 : 1;
    return 0;
  });
  const index = { generated: new Date().toISOString().slice(0, 10), projects: entries.map((e) => e.entry) };
  texts.set(`${PROJECTS}index.json`, `${JSON.stringify(index, null, 2)}\n`);

  // Tree changes relative to the head tree.
  const treeItems = [];
  for (const [path, text] of texts) {
    treeItems.push({ path: CONTENT + path, mode: '100644', type: 'blob', content: text });
  }
  for (const path of newBlobs) treeItems.push({ path: CONTENT + path, mode: '100644', type: 'blob', sha: files.get(path) });
  for (const path of before.keys()) {
    if (!files.has(path)) treeItems.push({ path: CONTENT + path, mode: '100644', type: 'blob', sha: null });
  }

  const tree = await gh(env, '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: head.tree, tree: treeItems }) });
  const message = `${String(body.message || 'Update content').slice(0, 200)}\n\nMade with the admin page.`;
  const newCommit = await gh(env, '/git/commits', {
    method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [head.sha] }),
  });
  try {
    await gh(env, `/git/refs/heads/${branch(env)}`, { method: 'PATCH', body: JSON.stringify({ sha: newCommit.sha, force: false }) });
  } catch (err) {
    if (err.githubStatus === 422) throw new HttpError(409, 'Efnið breyttist á meðan. Endurhlaðaðu síðuna og reyndu aftur.');
    throw err;
  }
  return { commit: newCommit.sha };
}

function yearKey(value) {
  const years = String(value ?? '').match(/\d{4}/g);
  return years ? Math.max(...years.map(Number)) : 0;
}
