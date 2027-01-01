import {
  PLATFORMS,
  CHIP_ORDER,
  loadCatalog,
  detectPlatform,
  rememberPlatform,
  formatSize,
  el,
  appIcon,
  platformPicker,
} from './catalog.js';

const list = document.getElementById('app-list');
const pickerSlot = document.getElementById('picker-slot');
const summary = document.getElementById('summary');

let platform = detectPlatform();
let catalog = null;

pickerSlot.append(
  platformPicker(platform, (p) => {
    platform = p;
    rememberPlatform(p);
    render();
  }),
);

function appLink(app) {
  return `app.html?id=${encodeURIComponent(app.slug)}`;
}

function row(app) {
  const soon = app.status === 'coming-soon';
  const files = app.files?.[platform] || [];
  const best = files.find((f) => !f.checksum);
  const chips = el(
    'ul',
    { class: 'chips', 'aria-label': 'Available for' },
    CHIP_ORDER.map((p) => {
      const on = p === 'web' ? Boolean(app.webUrl) : app.platforms?.includes(p);
      const what = p === 'web' ? 'Runs in the browser' : `Available for ${PLATFORMS[p].label}`;
      return el('li', { class: `chip plat-${p}${on ? '' : ' chip-off'}`, title: on ? what : `Not available as ${PLATFORMS[p].label}` }, PLATFORMS[p].short);
    }),
  );

  let action;
  if (soon) {
    action = el('span', { class: 'badge badge-soon', text: 'Coming soon' });
  } else if (best) {
    action = el(
      'a',
      { class: `btn btn-primary plat-${platform}`, href: best.url, download: best.external ? null : '', rel: 'noopener' },
      el('span', { text: `Download for ${PLATFORMS[platform].label}` }),
      best.size ? el('span', { class: 'btn-meta', text: formatSize(best.size) }) : null,
    );
  } else if (app.webUrl) {
    action = el('a', { class: 'btn btn-primary plat-web', href: app.webUrl, rel: 'noopener' }, el('span', { text: 'Open web app' }));
  } else {
    action = el('span', { class: 'none-for', text: `Not on ${PLATFORMS[platform].label} yet` });
  }

  return el(
    'li',
    { class: `app-row${soon ? ' is-soon' : ''}` },
    appIcon(app, catalog.repo),
    el(
      'div',
      { class: 'app-main' },
      el('h3', { class: 'app-name' }, el('a', { href: appLink(app), class: 'stretch', text: app.name })),
      el('p', { class: 'app-tagline', text: app.tagline || (soon ? 'Details and downloads are on the way.' : '') }),
    ),
    chips,
    el('div', { class: 'app-action' }, action),
  );
}

function render() {
  if (!catalog) return;
  list.replaceChildren();
  const apps = catalog.apps || [];
  if (!apps.length) {
    list.append(
      el(
        'li',
        { class: 'empty' },
        el('h3', { text: 'No apps on the shelf yet' }),
        el('p', {}, 'Add an app by dropping its installer in a platform folder and describing it in ', el('code', { text: 'apps/' }), '. The README explains the steps.'),
      ),
    );
    summary.textContent = '';
    return;
  }
  const ready = apps.filter((a) => a.status !== 'coming-soon');
  const here = ready.filter((a) => a.platforms.includes(platform) || a.webUrl);
  summary.textContent =
    ready.length === 0
      ? `${apps.length} ${apps.length === 1 ? 'app is' : 'apps are'} on the way.`
      : `${here.length} of ${ready.length} ${ready.length === 1 ? 'app works' : 'apps work'} on ${PLATFORMS[platform].label}.`;
  apps.forEach((a) => list.append(row(a)));
}

loadCatalog()
  .then((data) => {
    catalog = data;
    list.removeAttribute('aria-busy');
    render();
  })
  .catch((err) => {
    list.removeAttribute('aria-busy');
    list.replaceChildren(
      el('li', { class: 'empty' }, el('h3', { text: 'The app list could not load' }), el('p', { text: `Refresh the page to try again. (${err.message})` })),
    );
  });
