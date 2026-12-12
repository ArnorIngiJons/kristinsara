/** Home page: intro, featured projects and a short "about" block. */
import {
  loadSite, loadProjectIndex, renderChrome, paragraphs, esc, metaLine, projectAsset, projectUrl, showError,
} from '../lib.js';

const FEATURED_FALLBACK_COUNT = 4;

const PIN_ICON = '<svg class="pin" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="none" stroke="currentColor"/><circle cx="6" cy="6" r="1.6" fill="currentColor"/></svg>';

/**
 * One featured project per row.
 * Desktop: image 4/6 of the screen width, alternating left/right, text beside it.
 * Mobile: image bleeding off the right edge with a small place label and title
 * below (CSS decides which text parts show at each size).
 */
function featureRow(p, index) {
  const url = projectUrl(p.slug);
  const number = String(index + 1).padStart(2, '0');
  const media = p.cover
    ? `<img src="${esc(projectAsset(p.slug, p.cover))}" alt="${esc(p.title)}" loading="${index === 0 ? 'eager' : 'lazy'}">`
    : '';
  return `
    <article class="feature reveal">
      <a class="feature-media" href="${url}" tabindex="-1" aria-hidden="true">${media}</a>
      <div class="feature-text">
        ${p.location ? `<p class="feature-place">${PIN_ICON}${esc(p.location)}</p>` : ''}
        <p class="label feature-meta"><span class="feature-number">${number}</span>${metaLine([p.category, p.year])}</p>
        <h3 class="feature-title"><a href="${url}">${esc(p.title)}</a></h3>
        ${p.location ? `<p class="feature-location">${esc(p.location)}</p>` : ''}
        ${p.summary ? `<p class="feature-summary">${esc(p.summary)}</p>` : ''}
        <a class="text-link feature-link" href="${url}">Skoða verkefni →</a>
      </div>
    </article>`;
}

const HERO_MAX_SLIDES = 8;

/** Slides for the home slideshow; entries naming an unknown project are skipped. */
function heroSlides(site, projects, featured) {
  const bySlug = new Map(projects.map((p) => [p.slug, p]));
  const listed = (Array.isArray(site.hero) ? site.hero : [])
    .map((h) => ({ project: bySlug.get(h?.project), image: h?.image }))
    .filter((h) => h.project && h.image)
    .map((h) => ({ ...h.project, image: h.image }));
  if (listed.length) return listed;
  return featured.filter((p) => p.cover).map((p) => ({ ...p, image: p.cover }));
}

/**
 * Full-screen opening slideshow of the featured projects.
 * Each slide shows the project's place and title; the line tabs at the bottom
 * switch slides and fill up while a slide is showing. The fill animation's end
 * advances to the next slide, so hovering/focusing (which pauses the
 * animation) also pauses the slideshow. No autoplay with reduced motion.
 */
function renderHomeHero(el, slides) {
  slides = slides.slice(0, HERO_MAX_SLIDES);
  if (!el || !slides.length) return false;

  const autoplay = slides.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  el.innerHTML = `
    <div class="hero-slides">
      ${slides.map((p, i) => `
        <a class="hero-slide" href="${projectUrl(p.slug)}" id="hero-slide-${i}" role="tabpanel" aria-label="${esc(p.title)}">
          <img src="${esc(projectAsset(p.slug, p.image))}" alt="${esc(p.title)}" ${i === 0 ? 'fetchpriority="high"' : 'decoding="async"'}>
          <span class="home-hero-caption wrap">
            ${p.location ? `<span class="home-hero-place">${PIN_ICON}${esc(p.location)}</span>` : ''}
            <span class="home-hero-title">${esc(p.title)}</span>
          </span>
        </a>`).join('')}
    </div>
    ${slides.length > 1 ? `
      <div class="hero-tabs wrap" role="tablist" aria-label="Velja mynd">
        ${slides.map((p, i) => `
          <button class="hero-tab" type="button" role="tab" aria-controls="hero-slide-${i}" aria-label="${esc(p.title)}">
            <span class="hero-tab-fill"></span>
          </button>`).join('')}
      </div>` : ''}`;
  el.classList.toggle('is-autoplay', autoplay);
  el.hidden = false;

  const slideEls = [...el.querySelectorAll('.hero-slide')];
  const tabEls = [...el.querySelectorAll('.hero-tab')];
  let index = 0;

  const go = (i) => {
    index = (i + slideEls.length) % slideEls.length;
    slideEls.forEach((s, n) => {
      const active = n === index;
      s.classList.toggle('is-active', active);
      s.setAttribute('aria-hidden', String(!active));
      s.tabIndex = active ? 0 : -1;
    });
    tabEls.forEach((t, n) => {
      const active = n === index;
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      t.classList.remove('is-active');
      if (active) {
        void t.offsetWidth; // restart the fill animation
        t.classList.add('is-active');
      }
    });
  };

  tabEls.forEach((t, n) => {
    t.addEventListener('click', () => go(n));
    t.querySelector('.hero-tab-fill').addEventListener('animationend', () => go(index + 1));
  });
  el.querySelector('.hero-tabs')?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    go(index + (e.key === 'ArrowRight' ? 1 : -1));
    tabEls[index].focus();
  });

  // Pause while the pointer is on the tabs or keyboard focus is in the slideshow
  // (not on hover over the whole image, which fills the screen).
  const pause = (on) => el.classList.toggle('is-paused', on);
  const tabsEl = el.querySelector('.hero-tabs');
  tabsEl?.addEventListener('mouseenter', () => pause(true));
  tabsEl?.addEventListener('mouseleave', () => pause(false));
  el.addEventListener('focusin', (e) => pause(e.target.matches(':focus-visible')));
  el.addEventListener('focusout', () => pause(false));

  // Swipe on touch screens; a swipe must not also follow the slide's link.
  let startX = null;
  let swiped = false;
  el.addEventListener('pointerdown', (e) => { startX = e.clientX; swiped = false; });
  el.addEventListener('pointerup', (e) => {
    if (startX == null || slideEls.length < 2) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) { swiped = true; go(index + (dx < 0 ? 1 : -1)); }
  });
  el.addEventListener('click', (e) => { if (swiped) { e.preventDefault(); swiped = false; } }, true);

  go(0);
  return true;
}

/** Expose the viewport width without the scrollbar to CSS (used by full-bleed rows). */
function trackPageWidth() {
  const update = () => document.documentElement.style.setProperty('--page-w', `${document.documentElement.clientWidth}px`);
  update();
  window.addEventListener('resize', update, { passive: true });
}

/** Fade rows in as they scroll into view (skipped when reduced motion is preferred). */
function revealOnScroll(root) {
  const items = root.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -10% 0px' });
  items.forEach((el) => observer.observe(el));
}

async function main() {
  const [site, projects] = await Promise.all([loadSite(), loadProjectIndex()]);
  renderChrome(site, 'home');

  document.querySelector('[data-hero]').innerHTML = `
    <p class="label">${esc(site.role)}${site.location ? ` · ${esc(site.location)}` : ''}</p>
    <h1>${esc(site.tagline)}</h1>
    ${site.intro ? `<p class="lede">${esc(site.intro)}</p>` : ''}`;

  let featured = projects.filter((p) => p.featured);
  if (!featured.length) featured = projects.slice(0, FEATURED_FALLBACK_COUNT);

  // Full-screen slideshow: the slides listed under "hero" in site.json
  // ({ project, image }), or else the covers of the featured projects.
  if (renderHomeHero(document.querySelector('[data-home-hero]'), heroSlides(site, projects, featured))) {
    window.dispatchEvent(new Event('scroll')); // let the header switch to its overlay look
  }

  const featuredEl = document.querySelector('[data-featured]');
  featuredEl.innerHTML = featured.length
    ? featured.map(featureRow).join('')
    : '<p class="empty">Engin verkefni hafa verið skráð enn.</p>';
  trackPageWidth();
  revealOnScroll(featuredEl);

  const about = document.querySelector('[data-about]');
  if (site.about) {
    about.innerHTML = `
      <h2 class="label">Um mig</h2>
      <div class="prose">
        ${paragraphs(site.about)}
        <p><a class="text-link" href="ferilskra.html">Skoða ferilskrá →</a></p>
      </div>`;
  } else {
    about.remove();
  }
}

main().catch((err) => showError(document.querySelector('main'), err));
