/**
 * Admin page for the portfolio: log in, then edit projects, the home page
 * texts/contact details and the CV. Changes are sent to the admin Worker
 * (worker/worker.js), which commits them to GitHub; GitHub Pages then
 * republishes the site, usually within a minute.
 */

/** Address of the admin Worker. */
const API = 'https://api.kristinsara.com';
const TOKEN_KEY = 'portfolio-admin-token';

const MAX_IMAGE_PX = 2400;            // long side of uploaded images
const KEEP_IMAGE_BYTES = 2.5e6;       // smaller images are uploaded untouched
const MAX_PDF_BYTES = 25e6;

/** Project media groups: field in project.json, folder, label and per-item fields. */
const MEDIA = [
  { key: 'renders', folder: 'renders', label: 'Þrívíddarmyndir', accept: 'image/*',
    fields: [{ key: 'caption', label: 'Myndatexti' }] },
  { key: 'photos', folder: 'myndir', label: 'Ljósmyndir', accept: 'image/*',
    fields: [{ key: 'caption', label: 'Myndatexti' }] },
  { key: 'drawings', folder: 'teikningar', label: 'Teikningar', accept: 'image/*',
    fields: [{ key: 'caption', label: 'Myndatexti' }, { key: 'type', label: 'Tegund', placeholder: 't.d. Afstöðumynd' }, { key: 'scale', label: 'Mælikvarði', placeholder: 't.d. 1:200' }] },
  { key: 'documents', folder: 'skjol', label: 'Skjöl (PDF)', accept: 'application/pdf,.pdf',
    fields: [{ key: 'title', label: 'Heiti' }, { key: 'description', label: 'Lýsing', placeholder: 't.d. Greinargerð, PDF' }] },
];

const PROJECT_FIELDS = [
  { key: 'title', label: 'Heiti verkefnis', required: true, wide: true },
  { key: 'summary', label: 'Stutt lýsing', type: 'textarea', required: true, wide: true, hint: 'Ein til tvær setningar. Birtist á forsíðu og í yfirliti.' },
  { key: 'year', label: 'Ár', required: true, hint: 't.d. 2025 eða 2023–2025' },
  { key: 'location', label: 'Staðsetning' },
  { key: 'category', label: 'Tegund', list: 'categories', hint: 't.d. Almenningsrými, Einkagarðar' },
  { key: 'status', label: 'Staða', list: 'statuses', hint: 't.d. Lokið, Í framkvæmd' },
  { key: 'client', label: 'Verkkaupi' },
  { key: 'area_m2', label: 'Stærð (m²)', type: 'number' },
  { key: 'context', label: 'Samhengi', hint: 't.d. Starf hjá stofu, Samkeppnistillaga' },
  { key: 'role', label: 'Hlutverk mitt' },
  { key: 'description', label: 'Lýsing', type: 'paragraphs', wide: true, hint: 'Auð lína á milli efnisgreina.' },
  { key: 'responsibilities', label: 'Verkþættir', type: 'lines', wide: true, hint: 'Einn verkþáttur í hverri línu.' },
  { key: 'software', label: 'Hugbúnaður', type: 'tags', wide: true, hint: 'Aðskilið með kommu, t.d. AutoCAD, Rhino, Lumion' },
  { key: 'technical', label: 'Áherslur og lausnir', type: 'list', wide: true, add: 'Bæta við áherslu',
    fields: [{ key: 'title', label: 'Heiti' }, { key: 'text', label: 'Texti', type: 'textarea' }] },
  { key: 'collaborators', label: 'Samstarfsaðilar', type: 'list', wide: true, add: 'Bæta við samstarfsaðila',
    fields: [{ key: 'name', label: 'Nafn' }, { key: 'role', label: 'Hlutverk' }] },
];

const SITE_FIELDS = [
  { key: 'role', label: 'Starfsheiti' },
  { key: 'location', label: 'Staðsetning' },
  { key: 'tagline', label: 'Fyrirsögn á forsíðu', wide: true },
  { key: 'intro', label: 'Kynning undir fyrirsögn', type: 'textarea', wide: true },
  { key: 'about', label: 'Um mig', type: 'paragraphs', wide: true, hint: 'Auð lína á milli efnisgreina.' },
  { key: 'email', label: 'Netfang', type: 'email' },
  { key: 'phone', label: 'Sími', hint: 'Skildu eftir autt til að fela' },
  { key: 'links', label: 'Tenglar', type: 'list', wide: true, add: 'Bæta við tengli',
    fields: [{ key: 'label', label: 'Heiti', placeholder: 't.d. LinkedIn' }, { key: 'url', label: 'Slóð', type: 'url', placeholder: 'https://' }] },
];

const CV_FIELDS = [
  { key: 'profile', label: 'Um mig', type: 'paragraphs', wide: true },
  { key: 'experience', label: 'Starfsreynsla', type: 'list', wide: true, add: 'Bæta við starfi', fields: [
    { key: 'period', label: 'Tímabil', placeholder: '2024 – nú' }, { key: 'title', label: 'Starfsheiti' },
    { key: 'organization', label: 'Vinnustaður' }, { key: 'location', label: 'Staður' },
    { key: 'description', label: 'Lýsing', type: 'textarea', wide: true },
    { key: 'highlights', label: 'Helstu verkefni', type: 'lines', wide: true, hint: 'Eitt í hverri línu.' }] },
  { key: 'education', label: 'Menntun', type: 'list', wide: true, add: 'Bæta við námi', fields: [
    { key: 'period', label: 'Tímabil' }, { key: 'title', label: 'Gráða / nám' },
    { key: 'institution', label: 'Skóli' }, { key: 'description', label: 'Lýsing', type: 'textarea', wide: true }] },
  { key: 'certifications', label: 'Námskeið og réttindi', type: 'list', wide: true, add: 'Bæta við', fields: [
    { key: 'year', label: 'Ár' }, { key: 'title', label: 'Heiti' }, { key: 'issuer', label: 'Útgefandi' }] },
  { key: 'skills', label: 'Hæfni', type: 'list', wide: true, add: 'Bæta við flokki', fields: [
    { key: 'group', label: 'Flokkur' }, { key: 'items', label: 'Atriði', type: 'tags', hint: 'Aðskilið með kommu' }] },
  { key: 'languages', label: 'Tungumál', type: 'list', wide: true, add: 'Bæta við tungumáli', fields: [
    { key: 'language', label: 'Tungumál' }, { key: 'level', label: 'Kunnátta' }] },
  { key: 'references', label: 'Meðmælendur', wide: true },
];

/* ---------- Small helpers ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);

function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** Folder/file-safe name: lowercase a-z, 0-9 and hyphens (Icelandic letters transliterated). */
function slugify(text) {
  return String(text || '').toLowerCase()
    .replace(/þ/g, 'th').replace(/ð/g, 'd').replace(/æ/g, 'ae').replace(/ö/g, 'o')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

let toastTimer;
function toast(message, bad = false) {
  const el = $('[data-toast]');
  el.textContent = message;
  el.classList.toggle('bad', bad);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, bad ? 9000 : 5000);
}

/* ---------- API ---------- */

class ApiError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY) || ''}` };
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Næ ekki sambandi við þjóninn. Athugaðu nettenginguna.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') { logout(data.error); throw new ApiError(401, data.error || 'Innskráning útrunnin'); }
  if (!res.ok) throw new ApiError(res.status, data.error || `Villa ${res.status}`, data.details);
  return data;
}

function showError(err) {
  const details = asList(err.details);
  toast(details.length ? `${err.message}: ${details.join(' · ')}` : err.message, true);
}

/* ---------- State ---------- */

let state = null;          // {head, repo, site, cv, projects:[{slug, data, files}]}
let dirty = false;         // unsaved changes in the open view
let currentTab = 'projects';

window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

function confirmLeave() {
  return !dirty || confirm('Þú átt óvistaðar breytingar. Viltu henda þeim?');
}

const fileUrl = (slug, file) => (/^https?:/i.test(file) ? file
  : `https://raw.githubusercontent.com/${state.repo}/${state.head}/docs/content/projects/${slug}/${file}`);

function sortedProjects() {
  const yearKey = (v) => Math.max(0, ...(String(v ?? '').match(/\d{4}/g) || []).map(Number));
  return [...state.projects].sort((a, b) => {
    const ka = [typeof a.data?.order === 'number' ? a.data.order : 1000, -yearKey(a.data?.year), String(a.data?.title || '').toLowerCase()];
    const kb = [typeof b.data?.order === 'number' ? b.data.order : 1000, -yearKey(b.data?.year), String(b.data?.title || '').toLowerCase()];
    for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
    return 0;
  });
}

async function loadState() {
  state = await api('/state');
  $('[data-site-name]').textContent = state.site?.name || 'kristinsara.com';
}

/** Send one commit; on success reload the state. */
async function save(message, { put = [], remove = [], removeDirs = [] }) {
  await api('/commit', { method: 'POST', body: { base: state.head, message, put, remove, removeDirs } });
  dirty = false;
  await loadState();
  toast('Vistað. Vefurinn uppfærist eftir u.þ.b. eina mínútu.');
}

/* ---------- Login ---------- */

function logout(message) {
  localStorage.removeItem(TOKEN_KEY);
  dirty = false;
  state = null;
  $('[data-view]').replaceChildren();
  $('[data-tabs]').hidden = true;
  $('[data-logout]').hidden = true;
  const form = $('[data-login]');
  form.hidden = false;
  const err = $('[data-login-error]');
  err.hidden = !message;
  err.textContent = message || '';
}

$('[data-login]').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const button = form.querySelector('button');
  button.disabled = true;
  $('[data-login-error]').hidden = true;
  try {
    const { token } = await api('/login', { method: 'POST', body: { email: form.email.value, password: form.password.value } });
    localStorage.setItem(TOKEN_KEY, token);
    form.reset();
    await start();
  } catch (err) {
    $('[data-login-error]').textContent = err.message;
    $('[data-login-error]').hidden = false;
  } finally {
    button.disabled = false;
  }
});

$('[data-logout]').addEventListener('click', () => { if (confirmLeave()) logout(); });

$('[data-tabs]').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]')?.dataset.tab;
  if (tab && confirmLeave()) { dirty = false; showTab(tab); }
});

async function start() {
  $('[data-login]').hidden = true;
  $('[data-view]').replaceChildren(h('<p class="loading">Sæki efni…</p>'));
  try {
    await loadState();
  } catch (err) {
    if (err.status !== 401) $('[data-view]').replaceChildren(h(`<p class="errors">${esc(err.message)}</p>`));
    return;
  }
  $('[data-tabs]').hidden = false;
  $('[data-logout]').hidden = false;
  showTab(currentTab);
}

function showTab(tab) {
  currentTab = tab;
  document.querySelectorAll('[data-tab]').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  if (tab === 'projects') renderProjectList();
  else if (tab === 'site') renderJsonForm('site');
  else renderJsonForm('cv');
}

/* ---------- Generic form fields ---------- */

/**
 * Render `fields` for `data` into `container`; returns a function that reads
 * the current values back as an object. Empty values are omitted.
 */
function renderFields(container, fields, data = {}) {
  const readers = [];
  const wrap = h('<div class="fields"></div>');
  container.append(wrap);

  for (const f of fields) {
    const value = data[f.key];
    const hint = f.hint ? `<span class="hint">${esc(f.hint)}</span>` : '';
    const label = `${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}`;
    const cls = f.wide || ['list'].includes(f.type) ? 'wide' : '';

    if (f.type === 'list') {
      const box = h(`<fieldset class="${cls}"><div class="section-head"><h3>${label}</h3></div><div class="rows"></div>
        <p><button type="button" class="btn small">+ ${esc(f.add || 'Bæta við')}</button></p></fieldset>`);
      const rows = box.querySelector('.rows');
      const rowReaders = [];
      const addRow = (item = {}) => {
        const row = h(`<div class="row"><div class="row-tools">
          <button type="button" class="icon-btn" data-up title="Færa upp" aria-label="Færa upp">↑</button>
          <button type="button" class="icon-btn" data-down title="Færa niður" aria-label="Færa niður">↓</button>
          <button type="button" class="icon-btn" data-del title="Eyða" aria-label="Eyða">✕</button></div></div>`);
        const entry = { row, read: renderFields(row, f.fields, typeof item === 'object' ? item : {}) };
        rowReaders.push(entry);
        row.querySelector('[data-del]').onclick = () => { rowReaders.splice(rowReaders.indexOf(entry), 1); row.remove(); dirty = true; };
        row.querySelector('[data-up]').onclick = () => move(entry, -1);
        row.querySelector('[data-down]').onclick = () => move(entry, 1);
        rows.append(row);
      };
      const move = (entry, delta) => {
        const i = rowReaders.indexOf(entry);
        const j = i + delta;
        if (j < 0 || j >= rowReaders.length) return;
        [rowReaders[i], rowReaders[j]] = [rowReaders[j], rowReaders[i]];
        rows.replaceChildren(...rowReaders.map((r) => r.row));
        dirty = true;
      };
      asList(value).forEach(addRow);
      box.querySelector('p .btn').onclick = () => { addRow(); dirty = true; rows.lastElementChild.querySelector('input,textarea')?.focus(); };
      wrap.append(box);
      readers.push((out) => {
        const items = rowReaders.map((r) => r.read()).filter((o) => Object.keys(o).length);
        if (items.length) out[f.key] = items;
      });
      continue;
    }

    if (f.type === 'check') {
      const el = h(`<label class="check ${cls}"><input type="checkbox"> <span>${label}</span></label>`);
      el.querySelector('input').checked = !!value;
      wrap.append(el);
      readers.push((out) => { out[f.key] = el.querySelector('input').checked; });
      continue;
    }

    const multi = ['textarea', 'paragraphs', 'lines'].includes(f.type);
    let text = value ?? '';
    if (f.type === 'paragraphs') text = asList(value).join('\n\n');
    else if (f.type === 'lines') text = asList(value).join('\n');
    else if (f.type === 'tags') text = asList(value).join(', ');

    const inputType = ['number', 'email', 'url'].includes(f.type) ? f.type : 'text';
    const control = multi
      ? `<textarea rows="${f.type === 'paragraphs' ? 6 : 3}"></textarea>`
      : `<input type="${inputType}"${f.type === 'number' ? ' step="any" min="0"' : ''}${f.list ? ` list="${f.list}"` : ''}>`;
    const el = h(`<label class="${cls}"><span>${label}</span>${control}${hint}</label>`);
    const input = el.querySelector('input,textarea');
    input.value = text;
    if (f.placeholder) input.placeholder = f.placeholder;
    if (f.required) input.required = true;
    wrap.append(el);

    readers.push((out) => {
      const v = input.value.trim();
      if (!v) return;
      if (f.type === 'number') { const n = Number(v.replace(',', '.')); if (!Number.isNaN(n)) out[f.key] = n; }
      else if (f.type === 'paragraphs') { const p = v.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean); out[f.key] = p.length > 1 ? p : p[0]; }
      else if (f.type === 'lines') out[f.key] = v.split('\n').map((s) => s.trim()).filter(Boolean);
      else if (f.type === 'tags') out[f.key] = v.split(',').map((s) => s.trim()).filter(Boolean);
      else if (f.key === 'year' && /^\d{4}$/.test(v)) out[f.key] = Number(v);
      else out[f.key] = v;
    });
  }

  wrap.addEventListener('input', () => { dirty = true; });
  return () => { const out = {}; readers.forEach((r) => r(out)); return out; };
}

/* ---------- Site and CV ---------- */

function renderJsonForm(kind) {
  const isSite = kind === 'site';
  const fields = isSite ? SITE_FIELDS : CV_FIELDS;
  const original = (isSite ? state.site : state.cv) || {};
  const view = h(`<form class="card" novalidate><h1>${isSite ? 'Forsíða og tengiliðir' : 'Ferilskrá'}</h1></form>`);
  if (isSite) view.append(h(`<p class="notice">Nafn (<strong>${esc(original.name)}</strong>) og merki (<strong>${esc(original.logo)}</strong>) eru líka í haus síðunnar og er því ekki breytt hér.</p>`));
  const read = renderFields(view, fields, original);
  const readHero = isSite ? renderHeroPicker(view, original.hero) : null;
  const bar = h('<div class="savebar"><span class="status"></span><button type="submit" class="btn primary">Vista</button></div>');
  view.append(bar);
  view.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = read();
    // Keep keys the form does not show (name, logo, hero, …).
    const next = { ...original };
    for (const f of fields) delete next[f.key];
    Object.assign(next, values);
    if (readHero) next.hero = readHero();
    const button = bar.querySelector('button');
    button.disabled = true;
    bar.querySelector('.status').textContent = 'Vista…';
    try {
      await save(isSite ? 'Update home page and contact details' : 'Update CV', { put: [{ path: `${kind}.json`, text: `${JSON.stringify(next, null, 2)}\n` }] });
      renderJsonForm(kind);
    } catch (err) {
      showError(err);
      button.disabled = false;
      bar.querySelector('.status').textContent = '';
    }
  });
  $('[data-view]').replaceChildren(view);
}

/* ---------- Home slideshow images ---------- */

const HERO_MAX = 8;   // same limit as HERO_MAX_SLIDES in assets/js/pages/home.js
const IMAGE_FILE = /\.(jpe?g|png|webp|gif|avif|svg)$/i;

/** Images of a project that can be shown on the home page: cover, renders, photos. */
function projectImages(p) {
  const d = p.data || {};
  const files = [d.cover, ...['renders', 'photos'].flatMap((k) => asList(d[k]).map((m) => (typeof m === 'string' ? m : m?.file)))];
  return [...new Set(files.filter((f) => f && IMAGE_FILE.test(f)))];
}

/**
 * Card for choosing the images of the full-screen slideshow at the top of the
 * home page (site.json "hero": [{ project, image }], in order). Returns a
 * reader for the chosen list.
 */
function renderHeroPicker(container, initial) {
  const projects = sortedProjects().filter((p) => p.data?.published !== false);
  const bySlug = new Map(state.projects.map((p) => [p.slug, p]));
  let chosen = asList(initial).filter((x) => x?.project && x?.image).map((x) => ({ project: x.project, image: x.image }));
  const key = (x) => `${x.project}/${x.image}`;

  const card = h(`<section class="card hero-picker">
    <div class="section-head"><h2>Myndir á forsíðu</h2><span class="hint" data-count></span></div>
    <p class="hint">Veldu myndirnar sem birtast í stóru myndasýningunni efst á forsíðunni (mest ${HERO_MAX}), í þeirri röð sem þær eru hér.
      Ef engin mynd er valin birtast forsíðumyndir verkefnanna sem eru merkt „Á forsíðu“.</p>
    <div class="media" data-chosen></div>
    <h3 class="pick-title">Smelltu á mynd til að bæta henni við eða taka hana út</h3>
    <div data-pool></div>
  </section>`);
  container.append(card);

  const changed = () => { dirty = true; draw(); };

  const draw = () => {
    card.querySelector('[data-count]').textContent = `${chosen.length} / ${HERO_MAX} valdar`;
    const chosenEl = card.querySelector('[data-chosen]');
    chosenEl.replaceChildren(...chosen.map((x, i) => {
      const p = bySlug.get(x.project);
      const ok = p && projectImages(p).includes(x.image);
      const el = h(`<div class="media-item hero-item">
        <div class="thumb">${ok ? `<img src="${esc(fileUrl(x.project, x.image))}" alt="" loading="lazy">` : ''}</div>
        <div class="media-fields">
          <div><strong>${i + 1}.</strong> ${esc(p?.data?.title || x.project)}</div>
          <div class="media-meta"><span class="${ok ? '' : 'error'}">${ok ? esc(x.image) : 'Myndin finnst ekki lengur – fjarlægðu hana.'}</span>
            <span><button type="button" class="icon-btn" data-up aria-label="Færa upp" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="icon-btn" data-down aria-label="Færa niður" ${i === chosen.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="icon-btn" data-del aria-label="Fjarlægja">✕</button></span></div>
        </div></div>`);
      el.querySelector('[data-up]').onclick = () => { [chosen[i - 1], chosen[i]] = [chosen[i], chosen[i - 1]]; changed(); };
      el.querySelector('[data-down]').onclick = () => { [chosen[i + 1], chosen[i]] = [chosen[i], chosen[i + 1]]; changed(); };
      el.querySelector('[data-del]').onclick = () => { chosen.splice(i, 1); changed(); };
      return el;
    }));
    if (!chosen.length) chosenEl.append(h('<p class="empty">Engin mynd valin – forsíðumyndir verkefna á forsíðu eru notaðar.</p>'));

    const picked = new Map(chosen.map((x, i) => [key(x), i + 1]));
    const pool = card.querySelector('[data-pool]');
    pool.replaceChildren(...projects.map((p) => {
      const images = projectImages(p);
      const group = h(`<div class="pick-group"><div class="pick-project">${esc(p.data?.title || p.slug)}</div><div class="pick-grid"></div></div>`);
      const grid = group.querySelector('.pick-grid');
      if (!images.length) grid.append(h('<p class="empty">Engar myndir.</p>'));
      for (const image of images) {
        const n = picked.get(`${p.slug}/${image}`);
        const btn = h(`<button type="button" class="pick ${n ? 'on' : ''}" aria-pressed="${n ? 'true' : 'false'}" title="${esc(image)}">
          <img src="${esc(fileUrl(p.slug, image))}" alt="${esc(image)}" loading="lazy">${n ? `<span class="pick-num">${n}</span>` : ''}</button>`);
        btn.onclick = () => {
          if (n) chosen = chosen.filter((x) => key(x) !== `${p.slug}/${image}`);
          else if (chosen.length >= HERO_MAX) { toast(`Mest ${HERO_MAX} myndir á forsíðu. Fjarlægðu mynd fyrst.`, true); return; }
          else chosen.push({ project: p.slug, image });
          changed();
        };
        grid.append(btn);
      }
      return group;
    }));
  };
  draw();

  return () => chosen.map((x) => ({ ...x }));
}

/* ---------- Project list ---------- */

function renderProjectList() {
  const projects = sortedProjects();
  const view = h(`<div>
    <div class="section-head"><h1>Verkefni</h1><button type="button" class="btn primary" data-new>+ Nýtt verkefni</button></div>
    <p class="hint">Raðaðu með örvunum. „Á forsíðu“ sýnir verkefnið á forsíðunni; „Birt“ felur það eða sýnir á vefnum. Mundu að vista röðina.</p>
    <div class="project-list"></div>
    <div class="savebar" data-orderbar hidden><span class="status">Röð eða stillingar hafa breyst.</span><button type="button" class="btn primary" data-save-order>Vista breytingar</button></div>
  </div>`);
  const list = view.querySelector('.project-list');
  const rows = projects.map((p) => ({ p, featured: !!p.data?.featured, published: p.data?.published !== false }));

  const draw = () => {
    list.replaceChildren(...rows.map((r, i) => {
      const d = r.p.data || {};
      const cover = d.cover ? `<div class="thumb"><img src="${esc(fileUrl(r.p.slug, d.cover))}" alt="" loading="lazy"></div>` : '<div class="thumb">Engin mynd</div>';
      const row = h(`<div class="project-row">
        <div class="order-btns">
          <button type="button" class="icon-btn" data-up aria-label="Færa upp" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="icon-btn" data-down aria-label="Færa niður" ${i === rows.length - 1 ? 'disabled' : ''}>↓</button>
        </div>
        ${cover}
        <div>
          <div class="title">${esc(d.title || r.p.slug)}</div>
          <div class="meta">${esc([d.category, d.location, d.year].filter(Boolean).join(' · '))}</div>
          <div class="flags">
            <label class="check"><input type="checkbox" data-featured ${r.featured ? 'checked' : ''}> Á forsíðu</label>
            <label class="check"><input type="checkbox" data-published ${r.published ? 'checked' : ''}> Birt</label>
          </div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn small" data-edit>Breyta</button>
          <a class="btn small" href="../verkefni-sida.html?v=${encodeURIComponent(r.p.slug)}" target="_blank" rel="noopener">Skoða</a>
          <button type="button" class="btn small danger" data-delete>Eyða</button>
        </div>
      </div>`);
      const changed = () => { dirty = true; view.querySelector('[data-orderbar]').hidden = false; };
      row.querySelector('[data-up]').onclick = () => { [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; changed(); draw(); };
      row.querySelector('[data-down]').onclick = () => { [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; changed(); draw(); };
      row.querySelector('[data-featured]').onchange = (e) => { r.featured = e.target.checked; changed(); };
      row.querySelector('[data-published]').onchange = (e) => { r.published = e.target.checked; changed(); };
      row.querySelector('[data-edit]').onclick = () => { if (confirmLeave()) { dirty = false; renderProjectEditor(r.p); } };
      row.querySelector('[data-delete]').onclick = () => deleteProject(r.p);
      return row;
    }));
    if (!rows.length) list.append(h('<p class="empty">Engin verkefni enn.</p>'));
  };
  draw();

  view.querySelector('[data-new]').onclick = () => { if (confirmLeave()) { dirty = false; renderProjectEditor(null); } };
  view.querySelector('[data-save-order]').onclick = async (e) => {
    const put = [];
    rows.forEach((r, i) => {
      const d = { ...r.p.data, order: i + 1, featured: r.featured, published: r.published };
      if (JSON.stringify(d) !== JSON.stringify(r.p.data)) {
        put.push({ path: `projects/${r.p.slug}/project.json`, text: `${JSON.stringify(d, null, 2)}\n` });
      }
    });
    e.target.disabled = true;
    try {
      if (put.length) await save('Reorder projects and update visibility', { put });
      dirty = false;
      renderProjectList();
    } catch (err) { showError(err); e.target.disabled = false; }
  };
  $('[data-view]').replaceChildren(view);
}

async function deleteProject(p) {
  const title = p.data?.title || p.slug;
  if (!confirm(`Eyða verkefninu „${title}“ og öllum myndum þess?\n\nEf þú vilt bara fela það, taktu hakið úr „Birt“ í staðinn.`)) return;
  try {
    await save(`Delete project ${p.slug}`, { removeDirs: [`projects/${p.slug}`] });
    renderProjectList();
  } catch (err) { showError(err); }
}

/* ---------- Project editor ---------- */

/** Read a picked file as base64, shrinking large images to MAX_IMAGE_PX. Returns {base64, ext}. */
async function prepareFile(file) {
  const isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name} er stærra en 25 MB`);
    return { blob: file, ext: 'pdf' };
  }
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} er hvorki mynd né PDF`);
  const origExt = (file.name.split('.').pop() || '').toLowerCase();
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error(`Get ekki lesið myndina ${file.name}`);
  const scale = Math.min(1, MAX_IMAGE_PX / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= KEEP_IMAGE_BYTES && ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(origExt)) {
    bitmap.close();
    return { blob: file, ext: origExt === 'jpeg' ? 'jpg' : origExt };
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  return { blob, ext: 'jpg' };
}

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.onerror = () => reject(new Error('Gat ekki lesið skrána'));
  reader.readAsDataURL(blob);
});

function renderProjectEditor(project) {
  const isNew = !project;
  const data = project ? structuredClone(project.data || {}) : { published: true, featured: false };
  const existingFiles = new Set(project?.files || []);
  const removed = new Set();           // existing files the user removed
  const media = {};                    // key -> [{file?, upload?, values, el}]
  let cover = data.cover || '';        // file path, or 'new:<id>' for a pending upload
  let uploadSeq = 0;

  const view = h(`<form class="project-editor" novalidate>
    <p><button type="button" class="link" data-back>← Öll verkefni</button></p>
    <div class="card"><h1>${isNew ? 'Nýtt verkefni' : esc(data.title || project.slug)}</h1>
      <div class="errors-slot"></div><div data-main></div></div>
    <div data-media></div>
    <div class="savebar"><span class="status"></span>
      <button type="button" class="btn" data-cancel>Hætta við</button>
      <button type="submit" class="btn primary">${isNew ? 'Búa til verkefni' : 'Vista verkefni'}</button></div>
    <datalist id="categories"></datalist><datalist id="statuses"></datalist>
  </form>`);

  const uniq = (key) => [...new Set(state.projects.map((p) => p.data?.[key]).filter(Boolean))];
  view.querySelector('#categories').append(...uniq('category').map((c) => h(`<option value="${esc(c)}"></option>`)));
  view.querySelector('#statuses').append(...uniq('status').map((c) => h(`<option value="${esc(c)}"></option>`)));

  const readMain = renderFields(view.querySelector('[data-main]'), PROJECT_FIELDS, data);

  const coverInputs = () => view.querySelectorAll('input[name="cover"]');
  const refreshCover = () => coverInputs().forEach((r) => { r.checked = r.value === cover; });

  for (const group of MEDIA) {
    const isDoc = group.key === 'documents';
    const card = h(`<section class="card"><div class="section-head"><h2>${esc(group.label)}</h2></div>
      <div class="media"></div>
      <label class="drop">Smelltu eða dragðu ${isDoc ? 'PDF-skjöl' : 'myndir'} hingað
        <input type="file" multiple accept="${group.accept}"></label></section>`);
    const listEl = card.querySelector('.media');
    media[group.key] = [];

    const redraw = () => {
      listEl.replaceChildren(...media[group.key].map((m) => m.el));
      if (!media[group.key].length) listEl.append(h(`<p class="empty">Ekkert enn.</p>`));
    };

    const addItem = ({ file, upload, values }) => {
      const id = file || `new:${++uploadSeq}`;
      const thumb = isDoc ? '<div class="thumb">PDF</div>'
        : `<div class="thumb">${file ? `<img src="${esc(fileUrl(project.slug, file))}" alt="" loading="lazy">` : upload?.preview ? `<img src="${upload.preview}" alt="">` : ''}</div>`;
      const el = h(`<div class="media-item">${thumb}<div class="media-fields">
          <div class="inline"></div>
          <div class="media-meta"><span data-status>${esc(file || upload?.name || '')}</span>
            <span>${isDoc ? '' : `<label class="check cover-pick"><input type="radio" name="cover" value="${esc(id)}"> Forsíðumynd</label>`}
            <button type="button" class="icon-btn" data-up aria-label="Færa upp">↑</button>
            <button type="button" class="icon-btn" data-down aria-label="Færa niður">↓</button>
            <button type="button" class="icon-btn" data-del aria-label="Fjarlægja">✕</button></span></div>
        </div></div>`);
      const inline = el.querySelector('.inline');
      const inputs = {};
      for (const f of group.fields) {
        const lab = h(`<label>${esc(f.label)}<input type="text"></label>`);
        const input = lab.querySelector('input');
        input.value = values?.[f.key] ?? '';
        if (f.placeholder) input.placeholder = f.placeholder;
        inputs[f.key] = input;
        inline.append(lab);
      }
      const item = { id, file, upload, inputs, el };
      el.querySelector('[data-del]').onclick = () => {
        media[group.key].splice(media[group.key].indexOf(item), 1);
        if (file) removed.add(file);
        if (cover === id) cover = '';
        dirty = true;
        redraw();
      };
      const move = (delta) => {
        const arr = media[group.key];
        const i = arr.indexOf(item);
        const j = i + delta;
        if (j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        dirty = true;
        redraw();
      };
      el.querySelector('[data-up]').onclick = () => move(-1);
      el.querySelector('[data-down]').onclick = () => move(1);
      el.querySelector('input[name="cover"]')?.addEventListener('change', () => { cover = id; dirty = true; });
      el.addEventListener('input', () => { dirty = true; });
      if (upload) {
        const status = el.querySelector('[data-status]');
        status.textContent = `${upload.name} · hleð upp…`;
        upload.promise.then(
          () => { status.textContent = `${upload.name} · tilbúið`; },
          (err) => { status.textContent = `${upload.name} · villa: ${err.message}`; status.style.color = 'var(--danger)'; },
        );
      }
      media[group.key].push(item);
      return item;
    };

    for (const entry of asList(data[group.key])) {
      const values = typeof entry === 'string' ? { file: entry } : entry;
      if (values?.file) addItem({ file: values.file, values });
    }
    redraw();

    const handleFiles = (files) => {
      for (const f of files) {
        const upload = { name: f.name, preview: isDoc ? '' : URL.createObjectURL(f) };
        upload.promise = (async () => {
          const { blob, ext } = await prepareFile(f);
          upload.ext = ext;
          const { sha } = await api('/blob', { method: 'POST', body: await toBase64(blob), raw: true });
          upload.sha = sha;
        })();
        upload.promise.catch(() => {});
        const caption = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        const item = addItem({ upload, values: isDoc ? { title: caption } : {} });
        if (!isDoc && !cover) cover = item.id;
      }
      dirty = true;
      redraw();
      refreshCover();
    };
    const input = card.querySelector('input[type=file]');
    input.onchange = () => { handleFiles([...input.files]); input.value = ''; };
    const drop = card.querySelector('.drop');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); handleFiles([...e.dataTransfer.files]); });

    view.querySelector('[data-media]').append(card);
  }
  refreshCover();

  const back = () => { if (confirmLeave()) { dirty = false; renderProjectList(); } };
  view.querySelector('[data-back]').onclick = back;
  view.querySelector('[data-cancel]').onclick = back;

  view.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorsSlot = view.querySelector('.errors-slot');
    errorsSlot.replaceChildren();
    const main = readMain();
    const problems = PROJECT_FIELDS.filter((f) => f.required && !main[f.key]).map((f) => `Fylltu út „${f.label}“`);
    const showProblems = (list) => {
      errorsSlot.replaceChildren(h(`<ul class="errors">${list.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    if (problems.length) return showProblems(problems);

    const button = view.querySelector('[type=submit]');
    const status = view.querySelector('.savebar .status');
    button.disabled = true;
    status.textContent = 'Klára að hlaða upp skrám…';
    try {
      const pending = Object.values(media).flat().filter((m) => m.upload);
      const results = await Promise.allSettled(pending.map((m) => m.upload.promise));
      const failed = pending.filter((m, i) => results[i].status === 'rejected');
      if (failed.length) throw new Error(`Ekki tókst að hlaða upp: ${failed.map((m) => m.upload.name).join(', ')}. Fjarlægðu þær og reyndu aftur.`);

      const slug = project?.slug || uniqueSlug(slugify(main.title) || 'verkefni');
      const taken = new Set([...existingFiles].filter((f) => !removed.has(f)));
      const put = [];
      const next = { ...data };
      for (const f of PROJECT_FIELDS) delete next[f.key];
      Object.assign(next, main);
      if (isNew) next.order = Math.max(0, ...state.projects.map((p) => (typeof p.data?.order === 'number' ? p.data.order : 0))) + 1;

      const idToFile = {};
      for (const group of MEDIA) {
        next[group.key] = media[group.key].map((m) => {
          let file = m.file;
          if (!file) {
            const base = slugify(m.upload.name.replace(/\.[^.]+$/, '')) || 'skra';
            let name = `${group.folder}/${base}.${m.upload.ext}`;
            for (let n = 2; taken.has(name); n++) name = `${group.folder}/${base}-${n}.${m.upload.ext}`;
            taken.add(name);
            file = name;
            put.push({ path: `projects/${slug}/${file}`, sha: m.upload.sha });
          }
          idToFile[m.id] = file;
          const entry = { file };
          for (const f of group.fields) { const v = m.inputs[f.key].value.trim(); if (v) entry[f.key] = v; }
          return entry;
        });
      }
      const images = MEDIA.filter((g) => g.key !== 'documents').flatMap((g) => next[g.key]);
      next.cover = idToFile[cover] || (images.find((i) => i.file.startsWith('renders/')) || images[0])?.file || '';
      if (!next.cover) delete next.cover;

      put.unshift({ path: `projects/${slug}/project.json`, text: `${JSON.stringify(next, null, 2)}\n` });
      const remove = [...removed].map((f) => `projects/${slug}/${f}`);
      status.textContent = 'Vista…';
      await save(`${isNew ? 'Add' : 'Update'} project ${slug}`, { put, remove });
      renderProjectList();
    } catch (err) {
      if (err.details) showProblems(asList(err.details)); else showError(err);
      button.disabled = false;
      status.textContent = '';
    }
  });

  $('[data-view]').replaceChildren(view);
  window.scrollTo(0, 0);
  if (isNew) view.querySelector('input')?.focus();
}

function uniqueSlug(base) {
  const slugs = new Set(state.projects.map((p) => p.slug));
  let slug = base;
  for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

/* ---------- Boot ---------- */

if (localStorage.getItem(TOKEN_KEY)) start(); else logout();
