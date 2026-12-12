/**
 * Projects page: grid of all published projects with filters by category
 * and software. Filter state is mirrored in the URL (?tegund=…&hugbunadur=…)
 * so a filtered view can be linked to.
 */
import { loadSite, loadProjectIndex, renderChrome, projectCard, fadeInImages, asList, esc, showError } from '../lib.js';

const FILTERS = [
  { key: 'category', param: 'tegund', label: 'Tegund', values: (p) => asList(p.category) },
  { key: 'software', param: 'hugbunadur', label: 'Hugbúnaður', values: (p) => asList(p.software) },
];

const uniqueSorted = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'is'));

function filterGroup(filter, options) {
  if (options.length < 2) return '';
  const chip = (value, text) =>
    `<button type="button" class="chip" data-key="${filter.key}" data-value="${esc(value)}">${esc(text)}</button>`;
  return `
    <div class="filter-group" role="group" aria-label="${esc(filter.label)}">
      <span class="label">${esc(filter.label)}</span>
      ${chip('', 'Allt')}${options.map((v) => chip(v, v)).join('')}
    </div>`;
}

async function main() {
  const [site, projects] = await Promise.all([loadSite(), loadProjectIndex()]);
  renderChrome(site, 'projects', 'Verkefni');

  const filtersEl = document.querySelector('[data-filters]');
  const gridEl = document.querySelector('[data-projects]');
  const countEl = document.querySelector('[data-count]');

  const params = new URLSearchParams(location.search);
  const state = Object.fromEntries(FILTERS.map((f) => [f.key, params.get(f.param) || '']));

  filtersEl.innerHTML = FILTERS
    .map((f) => filterGroup(f, uniqueSorted(projects.flatMap(f.values))))
    .join('')
    .trim();

  const update = () => {
    filtersEl.querySelectorAll('.chip').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.value === state[btn.dataset.key]));
    });

    const visible = projects.filter((p) =>
      FILTERS.every((f) => !state[f.key] || f.values(p).includes(state[f.key])));

    gridEl.innerHTML = visible.length
      ? visible.map(projectCard).join('')
      : '<p class="empty">Ekkert verkefni passar við valið.</p>';
    fadeInImages(gridEl);
    countEl.textContent = `${visible.length} verkefni`;

    const url = new URL(location.href);
    FILTERS.forEach((f) => (state[f.key] ? url.searchParams.set(f.param, state[f.key]) : url.searchParams.delete(f.param)));
    // Only touch history when the URL really changes: Safari aborts the
    // cross-page view transition if it is replaced while the page loads.
    if (url.href !== location.href) history.replaceState(null, '', url);
  };

  filtersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state[btn.dataset.key] = btn.dataset.value;
    update();
  });

  update();
}

main().catch((err) => showError(document.querySelector('main'), err));
