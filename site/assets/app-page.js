import {
  PLATFORMS,
  PLATFORM_ORDER,
  loadCatalog,
  detectPlatform,
  rememberPlatform,
  formatSize,
  el,
  richText,
  appIcon,
  platformPicker,
  safeColor,
  rawUrl,
} from './catalog.js';

const root = document.getElementById('app-root');
const slug = new URLSearchParams(location.search).get('id') || '';

function notFound(message) {
  document.title = 'App not found | Softies';
  root.replaceChildren(
    el('section', { class: 'wrap empty-page' }, el('h1', { text: 'That app is not on the shelf' }), el('p', { text: message }), el('a', { class: 'btn btn-quiet', href: './', text: 'See all apps' })),
  );
}

function steps(items) {
  return el('ol', { class: 'steps' }, (items || []).map((s) => el('li', {}, richText(typeof s === 'string' ? s : s.text))));
}

function section(id, title, ...body) {
  return el('section', { class: 'block', id, 'aria-labelledby': `${id}-h` }, el('h2', { id: `${id}-h`, text: title }), ...body);
}

function defaultInstall(platform, file) {
  const name = file ? file.name : 'the installer';
  switch (platform) {
    case 'windows':
      return [`Download \`${name}\`.`, 'Open the file. If Windows SmartScreen warns you, choose More info, then Run anyway.', 'Follow the installer, then open the app from the Start menu.'];
    case 'mac':
      return [`Download \`${name}\` and open it.`, 'Drag the app into your Applications folder.', 'The first time, right-click the app and choose Open, because it is not from the App Store.'];
    case 'linux':
      if (/\.appimage$/i.test(name)) return [`Download \`${name}\`.`, `Make it runnable: \`chmod +x ${name}\`.`, `Start it: \`./${name}\`.`];
      if (/\.deb$/i.test(name)) return [`Download \`${name}\`.`, `Install it: \`sudo apt install ./${name}\`.`, 'Open the app from your applications menu.'];
      if (/\.rpm$/i.test(name)) return [`Download \`${name}\`.`, `Install it: \`sudo dnf install ./${name}\`.`, 'Open the app from your applications menu.'];
      return [`Download \`${name}\` and unpack it.`, 'Run the app from the unpacked folder.'];
    case 'android':
      return [`Download \`${name}\` on your phone.`, 'Open it. If Android asks, allow installs from your browser or file manager.', 'Tap Install, then open the app.'];
    default:
      return [];
  }
}

function render(catalog) {
  const app = (catalog.apps || []).find((a) => a.slug === slug);
  if (!app) return notFound(slug ? 'It may have been renamed or removed.' : 'No app was chosen.');

  const repo = catalog.repo;
  const soon = app.status === 'coming-soon';
  let platform = detectPlatform();
  if (!app.platforms.includes(platform) && app.platforms.length) platform = app.platforms[0];

  document.title = `${app.name} | Softies`;
  const color = safeColor(app.color);
  if (color) document.documentElement.style.setProperty('--app', color);

  // ----- header -----
  const downloadSlot = el('div', { class: 'hero-download' });
  const otherSlot = el('p', { class: 'hero-other' });

  function drawDownload() {
    downloadSlot.replaceChildren();
    otherSlot.replaceChildren();
    if (soon) {
      downloadSlot.append(el('span', { class: 'badge badge-soon badge-lg', text: 'Coming soon' }));
      otherSlot.append('Installers will appear here as soon as they are uploaded.');
      return;
    }
    const best = app.files[platform]?.find((f) => !f.checksum);
    if (app.webUrl) {
      downloadSlot.append(
        el('a', { class: `btn ${best ? 'btn-quiet' : 'btn-primary'} btn-lg plat-web`, href: app.webUrl, rel: 'noopener' }, el('span', { text: 'Open app' }), el('span', { class: 'btn-meta', text: 'Runs in your browser' })),
      );
    }
    if (best) {
      downloadSlot.prepend(
        el(
          'a',
          { class: `btn btn-primary btn-lg plat-${platform}`, href: best.url, rel: 'noopener' },
          el('span', { text: `Download for ${PLATFORMS[platform].label}` }),
          el('span', { class: 'btn-meta', text: [best.kind, formatSize(best.size)].filter(Boolean).join(', ') }),
        ),
      );
    }
    const others = app.platforms.filter((p) => p !== platform);
    if (!best && !app.webUrl) otherSlot.append(`Not available for ${PLATFORMS[platform].label} yet. `);
    if (others.length) {
      otherSlot.append(best ? 'Also for ' : 'Available for ');
      others.forEach((p, i) => {
        otherSlot.append(el('a', { href: '#downloads', 'data-platform': p, text: PLATFORMS[p].label, onclick: () => setPlatform(p) }));
        otherSlot.append(i < others.length - 2 ? ', ' : i === others.length - 2 ? ' and ' : '.');
      });
    }
  }

  const hero = el(
    'header',
    { class: 'app-hero' },
    el(
      'div',
      { class: 'wrap hero-grid' },
      el('a', { class: 'back', href: './', text: 'All apps' }),
      appIcon(app, repo, 'lg'),
      el(
        'div',
        { class: 'hero-text' },
        el('h1', { class: 'app-title', text: app.name }),
        app.tagline ? el('p', { class: 'hero-tagline', text: app.tagline }) : null,
        downloadSlot,
        otherSlot,
      ),
    ),
  );

  // ----- main column -----
  const main = el('div', { class: 'main-col' });
  if (app.description) {
    main.append(section('about', 'About', ...String(app.description).split(/\n{2,}/).map((p) => el('p', {}, richText(p)))));
  }
  if (app.features?.length) {
    main.append(
      section(
        'features',
        'Features',
        el(
          'ul',
          { class: 'features' },
          app.features.map((f) =>
            typeof f === 'string'
              ? el('li', {}, el('p', {}, richText(f)))
              : el('li', {}, el('h3', { text: f.title || '' }), f.text ? el('p', {}, richText(f.text)) : null),
          ),
        ),
      ),
    );
  }

  const installBody = el('div', { class: 'install-body', id: 'install-panel', role: 'tabpanel' });
  function drawInstall() {
    installBody.replaceChildren();
    const custom = app.install?.[platform];
    const best = app.files[platform]?.find((f) => !f.checksum);
    if (!best && !custom) {
      installBody.append(el('p', { class: 'muted', text: `${app.name} is not available for ${PLATFORMS[platform].label} yet.` }));
      return;
    }
    installBody.append(steps(custom?.length ? custom : defaultInstall(platform, best)));
    const req = app.requirements?.[platform];
    if (req) installBody.append(el('p', { class: 'req' }, el('strong', { text: 'Needs: ' }), richText(req)));
  }
  const installPicker = platformPicker(platform, (p) => setPlatform(p, true), 'Install instructions for');
  const webSteps = app.webUrl
    ? steps(
        app.install?.web?.length
          ? app.install.web
          : ['Open the app in your browser.', 'On a phone, open the browser menu and tap Add to Home screen, so it opens like an installed app.'],
      )
    : null;
  if (!soon && app.platforms.length) main.append(section('install', 'Install', installPicker, installBody));
  if (!soon && webSteps) {
    main.append(
      section(
        'web',
        app.platforms.length ? 'Use it in your browser' : 'Install',
        webSteps,
        app.requirements?.web ? el('p', { class: 'req' }, el('strong', { text: 'Needs: ' }), richText(app.requirements.web)) : null,
        el('p', {}, el('a', { class: 'btn btn-quiet', href: app.webUrl, rel: 'noopener', text: 'Open app' })),
      ),
    );
  }

  if (app.usage?.length) main.append(section('usage', 'How to use it', steps(app.usage)));

  if (app.screenshots?.length) {
    main.append(
      section(
        'screens',
        'Screenshots',
        el(
          'div',
          { class: 'shots' },
          app.screenshots
            .filter((s) => /^[\w./-]+\.(png|jpe?g|webp|gif)$/i.test(typeof s === 'string' ? s : s.path) && !(typeof s === 'string' ? s : s.path).includes('..'))
            .map((s) => {
              const path = typeof s === 'string' ? s : s.path;
              const caption = typeof s === 'string' ? '' : s.caption || '';
              return el('figure', {}, el('img', { src: rawUrl(repo, path), alt: caption || `${app.name} screenshot`, loading: 'lazy' }), caption ? el('figcaption', { text: caption }) : null);
            }),
        ),
      ),
    );
  }

  if (soon && !main.children.length) {
    main.append(section('about', 'About', el('p', { class: 'muted', text: 'The description, features and how-to guide will be added together with the first installers.' })));
  }

  // ----- side column -----
  const side = el('aside', { class: 'side-col', 'aria-label': 'Details and downloads' });
  const facts = [
    ['Version', app.version],
    ['Updated', app.updated],
    ['License', app.license],
  ].filter(([, v]) => v);
  if (facts.length) side.append(el('dl', { class: 'facts' }, facts.map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])));

  const dl = el('section', { class: 'downloads', id: 'downloads', 'aria-labelledby': 'dl-h' }, el('h2', { id: 'dl-h', text: 'All downloads' }));
  if (!app.platforms.length && !app.webUrl) dl.append(el('p', { class: 'muted', text: 'No files yet.' }));
  if (app.webUrl) {
    dl.append(
      el('h3', { class: 'dl-plat plat-web', text: 'Web app' }),
      el('ul', { class: 'files' }, el('li', {}, el('a', { href: app.webUrl, rel: 'noopener' }, el('span', { class: 'file-name', text: 'Open in your browser' }), el('span', { class: 'file-meta', text: 'Nothing to download' })))),
    );
  }
  app.platforms.forEach((p) => {
    dl.append(
      el('h3', { class: `dl-plat plat-${p}`, text: PLATFORMS[p].label }),
      el(
        'ul',
        { class: 'files' },
        app.files[p].map((f) =>
          el(
            'li',
            {},
            el('a', { href: f.url, rel: 'noopener' }, el('span', { class: 'file-name', text: f.label || f.name }), el('span', { class: 'file-meta', text: [f.kind, formatSize(f.size), f.older ? 'older version' : null].filter(Boolean).join(', ') })),
          ),
        ),
      ),
    );
  });
  side.append(dl);

  const links = Object.entries(app.links || {}).filter(([, u]) => /^https:\/\//.test(u));
  if (links.length) {
    side.append(el('ul', { class: 'links' }, links.map(([k, u]) => el('li', {}, el('a', { href: u, rel: 'noopener', text: k.charAt(0).toUpperCase() + k.slice(1) })))));
  }

  function setPlatform(p, fromInstall = false) {
    platform = p;
    rememberPlatform(p);
    drawDownload();
    drawInstall();
    if (!fromInstall) installPicker.querySelector(`[data-platform="${p}"]`)?.click();
  }

  drawDownload();
  drawInstall();
  root.replaceChildren(hero, el('div', { class: 'wrap detail-grid' }, main, side));
}

loadCatalog()
  .then(render)
  .catch((err) => notFound(`The app list could not load. Refresh to try again. (${err.message})`));
