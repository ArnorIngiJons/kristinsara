/** CV page: built from content/site.json (name, contact) and content/cv.json. */
import {
  loadSite, loadCv, renderChrome, showError, esc, asList, paragraphs, bulletList, contactItems, linkItems,
} from '../lib.js';

function timeline(title, entries) {
  const list = asList(entries);
  if (!list.length) return '';
  const rows = list.map((e) => {
    const org = [e.organization ?? e.institution ?? e.issuer, e.location].filter(Boolean).join(', ');
    return `
      <article class="cv-entry">
        <p class="cv-period">${esc(e.period ?? e.year ?? '')}</p>
        <div>
          <h3>${esc(e.title)}</h3>
          ${org ? `<p class="cv-org">${esc(org)}</p>` : ''}
          ${e.description ? `<p class="cv-desc">${esc(e.description)}</p>` : ''}
          ${bulletList(e.highlights)}
        </div>
      </article>`;
  }).join('');
  return `<section class="cv-section"><h2 class="label">${esc(title)}</h2>${rows}</section>`;
}

function skills(groups) {
  const list = asList(groups);
  if (!list.length) return '';
  return `
    <section>
      <h2 class="label">Færni og hugbúnaður</h2>
      ${list.map((g) => `
        <div class="skill-group">
          <h3>${esc(g.group)}</h3>
          <ul class="tags">${asList(g.items).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
        </div>`).join('')}
    </section>`;
}

function languages(list) {
  const items = asList(list);
  if (!items.length) return '';
  return `
    <section>
      <h2 class="label">Tungumál</h2>
      <dl class="lang-list">${items.map((l) => `
        <div class="fact-row"><dt>${esc(l.language)}</dt><dd>${esc(l.level ?? '')}</dd></div>`).join('')}
      </dl>
    </section>`;
}

async function main() {
  const [site, cv] = await Promise.all([loadSite(), loadCv()]);
  renderChrome(site, 'cv', 'Ferilskrá');

  const links = linkItems(site);
  document.querySelector('[data-cv]').innerHTML = `
    <header class="page-head wrap">
      <p class="label">Ferilskrá</p>
      <h1>${esc(site.name)}</h1>
      <p class="lede">${esc(site.role)}</p>
    </header>

    <div class="cv-layout wrap">
      <aside class="cv-aside">
        <section>
          <h2 class="label">Samband</h2>
          <ul class="cv-contact">${contactItems(site)}${links}</ul>
        </section>
        ${skills(cv.skills)}
        ${languages(cv.languages)}
      </aside>

      <div class="cv-main">
        ${cv.profile ? `<section class="cv-section"><h2 class="label">Um mig</h2><div class="prose">${paragraphs(cv.profile)}</div></section>` : ''}
        ${timeline('Starfsreynsla', cv.experience)}
        ${timeline('Menntun', cv.education)}
        ${timeline('Námskeið og réttindi', cv.certifications)}
        ${cv.references ? `<section class="cv-section"><h2 class="label">Meðmælendur</h2><p>${esc(cv.references)}</p></section>` : ''}
      </div>
    </div>`;
}

main().catch((err) => showError(document.querySelector('main'), err));
