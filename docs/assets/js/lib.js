/**
 * Shared helpers for every page: content loading, HTML escaping,
 * site header/footer, project cards and the image lightbox.
 *
 * All content lives in /content as JSON. Pages never hard-code project data,
 * so new projects are added by editing content only (see README.md).
 */

export const CONTENT_ROOT = 'content';
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/* ---------- Data loading ---------- */

export async function loadJSON(path) {
  // Default HTTP caching: repeat visits render from the browser cache at once
  // (GitHub Pages caches for 10 minutes, so content edits show up within that).
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Gat ekki sótt ${path} (${response.status})`);
  return response.json();
}

export const loadSite = () => loadJSON(`${CONTENT_ROOT}/site.json`);
export const loadCv = () => loadJSON(`${CONTENT_ROOT}/cv.json`);
export const loadProjectIndex = () =>
  loadJSON(`${CONTENT_ROOT}/projects/index.json`).then((data) => data.projects ?? []);
export const loadProject = (slug) => loadJSON(`${CONTENT_ROOT}/projects/${slug}/project.json`);

/* ---------- Formatting ---------- */

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape any value for safe insertion into HTML text or attributes. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

/** Normalise "missing / single value / array" into an array. */
export function asList(value) {
  if (value == null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

/** Only allow http(s) links from content files. */
export function safeUrl(url) {
  return /^https?:\/\//i.test(String(url ?? '')) ? url : null;
}

/** URL of a file inside a project folder (or an external http(s) URL as-is). */
export function projectAsset(slug, file) {
  if (safeUrl(file)) return file;
  const path = String(file).split('/').map(encodeURIComponent).join('/');
  return `${CONTENT_ROOT}/projects/${encodeURIComponent(slug)}/${path}`;
}

export const projectUrl = (slug) => `verkefni-sida.html?v=${encodeURIComponent(slug)}`;

export const formatNumber = (n) => Number(n).toLocaleString('is-IS');

/** Join short metadata values with a thin separator. */
export function metaLine(parts) {
  return parts.filter((p) => p != null && p !== '').map(esc).join('<span class="sep">/</span>');
}

/** Text (string or array of strings) to <p> elements; blank lines split paragraphs. */
export function paragraphs(text) {
  return asList(text)
    .flatMap((t) => String(t).split(/\n\s*\n/))
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => `<p>${esc(t)}</p>`)
    .join('');
}

export function bulletList(items) {
  const list = asList(items);
  return list.length ? `<ul class="bullet-list">${list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '';
}

/* ---------- Header & footer ---------- */

const NAV_ITEMS = [
  { key: 'projects', href: 'verkefni.html', label: 'Verkefni' },
  { key: 'cv', href: 'ferilskra.html', label: 'Ferilskrá' },
  { key: 'contact', href: '#samband', label: 'Hafa samband' },
];

export function contactItems(site) {
  const items = [];
  if (site.email) items.push(`<li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>`);
  if (site.phone) items.push(`<li><a href="tel:${esc(String(site.phone).replace(/\s+/g, ''))}">${esc(site.phone)}</a></li>`);
  if (site.location) items.push(`<li>${esc(site.location)}</li>`);
  return items.join('');
}

export function linkItems(site) {
  return asList(site.links)
    .filter((l) => safeUrl(l?.url))
    .map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a></li>`)
    .join('');
}

/** Initials used as the logo when site.json has no "logo", e.g. "Arnór Ingi Jónsson" → "AIJ". */
export function initials(name) {
  return String(name ?? '').split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('');
}

/** Render the shared header and footer and set the document title. */
export function renderChrome(site, activeKey, pageTitle) {
  document.title = pageTitle ? `${pageTitle} — ${site.name}` : `${site.name} — ${site.role}`;

  const header = document.querySelector('[data-site-header]');
  if (header) {
    // The pages ship this header as static HTML so it is painted at once and
    // stays put between pages; it is only built here if a page lacks it.
    // Keep the markup in the .html files in step with this template.
    if (!header.querySelector('.header-inner')) header.innerHTML = `
      <div class="header-inner wrap">
        <a class="brand" href="index.html" aria-label="${esc(site.name)}, forsíða">
          <span class="logo" aria-hidden="true">${[...(site.logo || initials(site.name))].map((c, i) => `<span style="--n:${i}">${esc(c)}</span>`).join('')}</span>
        </a>
        <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">
          <span class="sr-only">Valmynd</span>
          <span class="nav-toggle-bars" aria-hidden="true"><span></span><span></span><span></span></span>
        </button>
        <nav class="site-nav" id="site-nav" aria-label="Aðalvalmynd">
          ${NAV_ITEMS.map((n, i) => `<a href="${n.href}" style="--i:${i}"${n.key === activeKey ? ' aria-current="page"' : ''}>${n.label}</a>`).join('')}
        </nav>
      </div>`;

    const toggle = header.querySelector('.nav-toggle');
    const setOpen = (open) => {
      header.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('no-scroll', open);
      // Browser chrome colour (status-bar area on phones) follows the open menu.
      let meta = document.querySelector('meta[name="theme-color"]');
      if (open) {
        if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
        meta.content = '#ffffff';
      } else {
        meta?.remove();
      }
    };
    toggle.addEventListener('click', () => setOpen(!header.classList.contains('nav-open')));
    header.querySelectorAll('.site-nav a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

    // On pages with a full-screen hero the header sits transparent and white
    // over the image, and turns solid once the hero has scrolled away.
    const onScroll = () => {
      header.classList.toggle('scrolled', window.scrollY > 8);
      const hero = document.querySelector('[data-home-hero]:not([hidden])');
      const overHero = hero && window.scrollY < hero.offsetHeight - header.offsetHeight;
      header.classList.toggle('is-solid', !overHero);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  const footer = document.querySelector('[data-site-footer]');
  if (footer) {
    const links = linkItems(site);
    footer.innerHTML = `
      <div class="wrap">
        <div class="footer-grid">
          <h2 class="footer-title">Hafa samband</h2>
          <div class="footer-col">
            <p class="label">Samband</p>
            <ul>${contactItems(site)}</ul>
          </div>
          ${links ? `<div class="footer-col"><p class="label">Annað</p><ul>${links}</ul></div>` : ''}
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} ${esc(site.name)}</span>
          <span>${esc(site.role)}</span>
        </div>
      </div>`;
  }
}

/* ---------- Cards ---------- */

export function projectCard(p) {
  const media = p.cover
    ? `<img src="${esc(projectAsset(p.slug, p.cover))}" alt="${esc(p.title)}" loading="lazy">`
    : '';
  return `
    <article class="card">
      <a class="card-link" href="${projectUrl(p.slug)}">
        <div class="card-media">${media}</div>
        <h3 class="card-title">${esc(p.title)}</h3>
        <p class="card-meta">${metaLine([p.category, p.location, p.year])}</p>
      </a>
    </article>`;
}

/** Hide images inside `root` until they have loaded, so they fade in (see .is-loading in style.css). */
export function fadeInImages(root) {
  root.querySelectorAll('img').forEach((img) => {
    if (img.complete) return;
    img.classList.add('is-loading');
    const done = () => img.classList.remove('is-loading');
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  });
}

/* ---------- Errors ---------- */

export function showError(target, error) {
  console.error(error);
  const fromDisk = location.protocol === 'file:';
  const detail = fromDisk
    ? 'Síðan var opnuð beint úr skráarkerfinu. Keyrðu hana í gegnum vefþjón, t.d. <code>python -m http.server</code> í <code>docs</code>-möppunni (sjá README.md).'
    : esc(error?.message ?? error);
  (target ?? document.querySelector('main')).innerHTML =
    `<div class="wrap"><div class="notice"><p><strong>Ekki tókst að hlaða efni.</strong></p><p>${detail}</p></div></div>`;
}

/* ---------- Lightbox ---------- */

let lightboxReady = false;

/**
 * Click any <a data-lightbox="group" href="image" data-caption="..."> to open it
 * full screen; arrows, keyboard and swipe step through the same group.
 */
export function initLightbox() {
  if (lightboxReady) return;
  lightboxReady = true;

  const dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-label', 'Myndaskoðun');
  dialog.innerHTML = `
    <div class="lb-top">
      <span class="lb-counter"></span>
      <button class="lb-btn lb-close" type="button" aria-label="Loka">✕</button>
    </div>
    <button class="lb-btn lb-prev" type="button" aria-label="Fyrri mynd">←</button>
    <figure class="lb-figure"><img class="lb-img" alt=""><figcaption class="lb-caption"></figcaption></figure>
    <button class="lb-btn lb-next" type="button" aria-label="Næsta mynd">→</button>`;
  document.body.append(dialog);

  const img = dialog.querySelector('.lb-img');
  const caption = dialog.querySelector('.lb-caption');
  const counter = dialog.querySelector('.lb-counter');
  let items = [];
  let index = 0;

  const show = (i) => {
    index = (i + items.length) % items.length;
    const link = items[index];
    img.src = link.href;
    img.alt = link.querySelector('img')?.alt ?? '';
    caption.textContent = link.dataset.caption ?? '';
    counter.textContent = items.length > 1 ? `${index + 1} / ${items.length}` : '';
    dialog.classList.toggle('single', items.length < 2);
  };

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[data-lightbox]');
    if (!link) return;
    e.preventDefault();
    items = [...document.querySelectorAll(`a[data-lightbox="${CSS.escape(link.dataset.lightbox)}"]`)];
    show(items.indexOf(link));
    dialog.showModal();
    document.body.classList.add('no-scroll');
  });

  dialog.querySelector('.lb-prev').addEventListener('click', () => show(index - 1));
  dialog.querySelector('.lb-next').addEventListener('click', () => show(index + 1));
  dialog.querySelector('.lb-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    document.body.classList.remove('no-scroll');
    img.removeAttribute('src');
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });

  // Swipe on touch screens; a tap on the empty area closes.
  let startX = null;
  let swiped = false;
  dialog.addEventListener('pointerdown', (e) => { startX = e.clientX; swiped = false; });
  dialog.addEventListener('pointerup', (e) => {
    if (startX == null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50 && items.length > 1) {
      swiped = true;
      show(index + (dx < 0 ? 1 : -1));
    }
  });
  dialog.addEventListener('click', (e) => {
    if (swiped) { swiped = false; return; }
    if (e.target === dialog || e.target.classList.contains('lb-figure')) dialog.close();
  });
}
