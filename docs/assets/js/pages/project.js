/**
 * Single project page (verkefni-sida.html?v=<slug>).
 * Every section is optional: it is only rendered when the project has data for it.
 */
import {
  loadSite, loadProjectIndex, loadProject, renderChrome, initLightbox, showError,
  esc, asList, paragraphs, bulletList, metaLine, formatNumber, projectAsset, projectUrl, SLUG_PATTERN,
} from '../lib.js';

/** Image entries may be a plain file path or an object with { file, caption, ... }. */
const mediaList = (value) =>
  asList(value).map((item) => (typeof item === 'string' ? { file: item } : item)).filter((item) => item?.file);

function section(title, content, count, extra = '') {
  if (!content) return '';
  return `
    <section class="p-section wrap">
      <div class="section-head">
        <h2 class="label">${esc(title)}</h2>
        ${extra || (count > 1 ? `<span class="label">${count}</span>` : '')}
      </div>
      ${content}
    </section>`;
}

function hero(slug, p) {
  if (!p.cover) return '';
  const caption = p.cover_caption ?? p.title;
  return `
    <figure class="project-hero wrap">
      <img src="${esc(projectAsset(slug, p.cover))}" alt="${esc(caption)}" fetchpriority="high">
    </figure>`;
}

function intro(p) {
  return `
    <header class="project-intro wrap">
      <p class="label">${metaLine([p.category, p.location, p.year])}</p>
      <h1>${esc(p.title)}</h1>
      ${p.summary ? `<p class="lede">${esc(p.summary)}</p>` : ''}
    </header>`;
}

function facts(p) {
  const rows = [
    ['Ár', p.year],
    ['Staðsetning', p.location],
    ['Tegund', p.category],
    ['Staða', p.status],
    ['Verkkaupi', p.client],
    ['Stærð', p.area_m2 ? `${formatNumber(p.area_m2)} m²` : ''],
    ['Samhengi', p.context],
    ['Hlutverk', p.role],
    ['Hugbúnaður', asList(p.software).join(', ')],
  ].filter(([, value]) => value != null && value !== '');

  return `
    <aside class="facts">
      <h2 class="sr-only">Upplýsingar um verkefnið</h2>
      <dl>${rows.map(([k, v]) => `<div class="fact-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </aside>`;
}

function body(p) {
  const description = paragraphs(p.description);
  const responsibilities = bulletList(p.responsibilities);
  return `
    <section class="project-body wrap">
      ${facts(p)}
      <div class="prose">
        <h2 class="label">Um verkefnið</h2>
        ${description}
        ${responsibilities ? `<h3>Mitt framlag</h3>${responsibilities}` : ''}
      </div>
    </section>`;
}

function technical(p) {
  const items = asList(p.technical).map((t) => (typeof t === 'string' ? { title: t } : t));
  if (!items.length) return '';
  const html = `<div class="tech-list">${items.map((t) => `
    <article class="tech-item">
      <h3>${esc(t.title)}</h3>
      ${t.text ? `<p>${esc(t.text)}</p>` : ''}
    </article>`).join('')}</div>`;
  return section('Tæknilegar lausnir', html, items.length);
}

/**
 * kind: 'drawings' (shown whole on a sheet-shaped tile, with type and scale, in a grid)
 *       or 'renders' / 'photos' (cropped to fill, in a sideways-scrolling slider).
 */
function gallery(slug, kind, title, value) {
  const items = mediaList(value);
  if (!items.length) return '';
  const isDrawing = kind === 'drawings';

  const figures = items.map((item) => {
    const src = esc(projectAsset(slug, item.file));
    const tag = isDrawing ? [item.type, item.scale].filter(Boolean).join(' · ') : '';
    const fullCaption = [tag, item.caption].filter(Boolean).join(' — ');
    const figcaption = tag || item.caption
      ? `<figcaption>${tag ? `<strong>${esc(tag)}</strong>` : ''}${esc(item.caption ?? '')}</figcaption>`
      : '';
    return `
      <figure>
        <a class="gallery-media" href="${src}" data-lightbox="${kind}" data-caption="${esc(fullCaption)}">
          <img src="${src}" alt="${esc(item.caption || tag || title)}" loading="lazy">
        </a>
        ${figcaption}
      </figure>`;
  }).join('');

  if (isDrawing) return section(title, `<div class="gallery gallery--drawings">${figures}</div>`, items.length);

  const nav = items.length > 1 ? `
    <div class="slider-nav">
      <span class="label slider-count" aria-hidden="true">1 / ${items.length}</span>
      <button class="slider-btn" type="button" data-slide="-1" aria-label="Fyrri mynd">←</button>
      <button class="slider-btn" type="button" data-slide="1" aria-label="Næsta mynd">→</button>
    </div>` : '';
  return section(title, `<div class="gallery gallery--images slider" tabindex="0" aria-label="${esc(title)}">${figures}</div>`, items.length, nav);
}

/**
 * Sideways image sliders: native horizontal scrolling with snap points (swipe,
 * trackpad, shift+wheel, arrow keys) plus ← → buttons and a "n / total" counter.
 */
function initSliders(root) {
  root.querySelectorAll('.p-section').forEach((sectionEl) => {
    const track = sectionEl.querySelector('.slider');
    const nav = sectionEl.querySelector('.slider-nav');
    if (!track || !nav) return;
    const slides = [...track.children];
    const [prev, next] = nav.querySelectorAll('.slider-btn');
    const count = nav.querySelector('.slider-count');

    // The track is position:relative, so offsetLeft is measured inside it.
    const startOf = (i) => slides[i].offsetLeft - slides[0].offsetLeft;
    const current = () => {
      let best = 0;
      slides.forEach((_, i) => {
        if (Math.abs(startOf(i) - track.scrollLeft) < Math.abs(startOf(best) - track.scrollLeft)) best = i;
      });
      return best;
    };
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const atEnd = track.scrollLeft >= max - 2;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = atEnd;
      count.textContent = `${atEnd ? slides.length : current() + 1} / ${slides.length}`;
      nav.hidden = max <= 2;
    };
    const go = (step) => {
      const i = Math.min(Math.max(current() + step, 0), slides.length - 1);
      track.scrollTo({ left: startOf(i), behavior: 'smooth' });
    };

    nav.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-slide]');
      if (btn) go(Number(btn.dataset.slide));
    });
    track.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      go(e.key === 'ArrowRight' ? 1 : -1);
    });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  });
}

function documents(slug, p) {
  const docs = mediaList(p.documents);
  if (!docs.length) return '';
  const extension = (file) => (String(file).split('.').pop() || '').slice(0, 4).toUpperCase();
  const html = `<ul class="doc-list">${docs.map((d) => `
    <li>
      <a href="${esc(projectAsset(slug, d.file))}" target="_blank" rel="noopener">
        <span class="doc-type">${esc(extension(d.file))}</span>
        <span>
          <span class="doc-title">${esc(d.title || d.file)}</span>
          ${d.description ? `<span class="doc-desc">${esc(d.description)}</span>` : ''}
        </span>
        <span class="doc-action">Opna ↗</span>
      </a>
    </li>`).join('')}</ul>`;
  return section('Skjöl', html, docs.length);
}

function collaborators(p) {
  const people = asList(p.collaborators).map((c) => (typeof c === 'string' ? { name: c } : c));
  if (!people.length) return '';
  const html = `<dl class="credits">${people.map((c) => `
    <div><dt>${esc(c.name)}</dt>${c.role ? `<dd>${esc(c.role)}</dd>` : ''}</div>`).join('')}</dl>`;
  return section('Samstarfsaðilar', html);
}

function projectNav(projects, position) {
  if (projects.length < 2) return '';
  const prev = projects[(position - 1 + projects.length) % projects.length];
  const next = projects[(position + 1) % projects.length];
  const link = (p, cls, label) =>
    `<a class="${cls}" href="${projectUrl(p.slug)}"><span class="label">${label}</span><span class="pn-title">${esc(p.title)}</span></a>`;
  return `
    <nav class="project-nav wrap" aria-label="Önnur verkefni">
      ${link(prev, 'pn-prev', '← Fyrra verkefni')}
      ${link(next, 'pn-next', 'Næsta verkefni →')}
    </nav>`;
}

function notFound() {
  return `
    <header class="page-head wrap">
      <p class="label">Villa</p>
      <h1>Verkefnið fannst ekki</h1>
      <p class="lede"><a class="text-link" href="verkefni.html">Til baka í öll verkefni →</a></p>
    </header>`;
}

async function main() {
  const mainEl = document.querySelector('[data-project]');
  const slug = new URLSearchParams(location.search).get('v') ?? '';
  const [site, projects] = await Promise.all([loadSite(), loadProjectIndex()]);
  const position = projects.findIndex((p) => p.slug === slug);

  // Only load projects listed in index.json (also guards against odd paths in ?v=).
  if (!SLUG_PATTERN.test(slug) || position === -1) {
    renderChrome(site, 'projects', 'Verkefni fannst ekki');
    mainEl.innerHTML = notFound();
    return;
  }

  const p = await loadProject(slug);
  renderChrome(site, 'projects', p.title);
  if (p.summary) document.querySelector('meta[name="description"]')?.setAttribute('content', p.summary);

  mainEl.innerHTML = [
    hero(slug, p),
    intro(p),
    body(p),
    technical(p),
    gallery(slug, 'drawings', 'Teikningar', p.drawings),
    gallery(slug, 'renders', 'Þrívíddarmyndir', p.renders),
    gallery(slug, 'photos', 'Ljósmyndir', p.photos),
    documents(slug, p),
    collaborators(p),
    projectNav(projects, position),
  ].join('');

  initLightbox();
  initSliders(mainEl);
}

main().catch((err) => showError(document.querySelector('main'), err));
