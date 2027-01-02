// Loads the list of apps and their installer files.
//
// Live mode reads the repository straight from GitHub, so a new installer or
// app entry shows up within a few minutes of being pushed. If GitHub's API is
// unavailable (for example its hourly limit for anonymous visitors), the site
// falls back to catalog.json, which the publish workflow builds on every push.

export const PLATFORMS = {
  windows: { id: 'windows', label: 'Windows', short: 'Win' },
  mac: { id: 'mac', label: 'macOS', short: 'Mac' },
  linux: { id: 'linux', label: 'Linux', short: 'Linux' },
  android: { id: 'android', label: 'Android', short: 'Android' },
  web: { id: 'web', label: 'Web app', short: 'Web' },
};
// Download platforms, in the order the pickers show them. Web apps are shown
// separately, because they run on every device.
export const PLATFORM_ORDER = ['windows', 'mac', 'linux', 'android'];
export const CHIP_ORDER = [...PLATFORM_ORDER, 'web'];

const IGNORED_FILES = /(^|\/)(readme(\.md)?|\.gitkeep|\.ds_store|thumbs\.db)$/i;

// Preferred installer type per platform, best first.
const PREFERRED_EXT = {
  windows: ['.msix', '.msi', '.exe', '.zip'],
  mac: ['.dmg', '.pkg', '.zip'],
  linux: ['.appimage', '.deb', '.rpm', '.flatpak', '.snap', '.tar.gz', '.tar.xz', '.zip'],
  android: ['.apk', '.aab', '.zip'],
};

const KINDS = {
  '.exe': 'Windows installer',
  '.msi': 'Windows installer',
  '.msix': 'Windows app package',
  '.dmg': 'macOS disk image',
  '.pkg': 'macOS installer',
  '.appimage': 'AppImage (any distro)',
  '.deb': 'Debian / Ubuntu package',
  '.rpm': 'Fedora / openSUSE package',
  '.flatpak': 'Flatpak bundle',
  '.snap': 'Snap package',
  '.apk': 'Android app (APK)',
  '.aab': 'Android App Bundle',
  '.tar.gz': 'Compressed archive',
  '.tar.xz': 'Compressed archive',
  '.zip': 'Zip archive',
};

export function extOf(name) {
  const lower = name.toLowerCase();
  for (const e of ['.tar.gz', '.tar.xz']) if (lower.endsWith(e)) return e;
  const i = lower.lastIndexOf('.');
  return i > 0 ? lower.slice(i) : '';
}

export function kindOf(name) {
  return KINDS[extOf(name)] || 'Download';
}

export function repoInfo() {
  const cfg = window.SOFTIES_CONFIG || {};
  let owner = cfg.owner;
  let repo = cfg.repo;
  const host = location.hostname;
  if (!owner && host.endsWith('.github.io')) owner = host.split('.')[0];
  if (!repo && host.endsWith('.github.io')) repo = location.pathname.split('/').filter(Boolean)[0];
  return { owner: owner || 'vipinkmz1997', repo: repo || 'softies', branch: cfg.branch || 'main' };
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

export function rawUrl(r, path) {
  return `https://raw.githubusercontent.com/${r.owner}/${r.repo}/${r.branch}/${encodePath(path)}`;
}

export function downloadUrl(r, path) {
  // github.com/<owner>/<repo>/raw/... also serves files stored with Git LFS.
  return `https://github.com/${r.owner}/${r.repo}/raw/${r.branch}/${encodePath(path)}`;
}

export function titleFromSlug(slug) {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\bapp\b/i, '')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function norm(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function versionOf(name) {
  const m = String(name).match(/(?:^|[^0-9])v?(\d+(?:[._]\d+)+)/i);
  return m ? m[1].split(/[._]/).map(Number) : null;
}

function compareVersions(a, b) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}

function isChecksum(name) {
  return /(sha256|sha512|checksum)|\.(sha256|sha512|asc|sig)$/i.test(name);
}

// Installers first, then plain builds, then portable builds.
function variantRank(name) {
  if (/setup|install/i.test(name)) return 0;
  if (/portable/i.test(name)) return 2;
  return 1;
}

// Newest version first; within a version, the usual installer type first.
function rankFiles(platform, files) {
  const pref = PREFERRED_EXT[platform] || [];
  const extRank = (f) => {
    const i = pref.indexOf(extOf(f.name));
    return i === -1 ? 99 : i;
  };
  for (const f of files) {
    if (isChecksum(f.name)) {
      f.checksum = true;
      f.kind = 'Checksums';
    }
  }
  const sorted = files.slice().sort(
    (a, b) =>
      Number(Boolean(a.checksum)) - Number(Boolean(b.checksum)) ||
      compareVersions(versionOf(b.name), versionOf(a.name)) ||
      variantRank(a.name) - variantRank(b.name) ||
      extRank(a) - extRank(b) ||
      b.name.localeCompare(a.name, undefined, { numeric: true }),
  );
  const latest = sorted.length ? versionOf(sorted[0].name) : null;
  for (const f of sorted) f.older = Boolean(latest && versionOf(f.name) && compareVersions(versionOf(f.name), latest) < 0);
  return sorted;
}

// A file straight inside a platform folder, like windows/Nearbox-Setup-0.5.4.exe,
// belongs to the app whose slug, name or "filePrefix" its name starts with.
// Otherwise the app is named after the first word of the file name.
function slugForFile(name, metas) {
  const n = norm(name);
  let best = null;
  let bestLen = 0;
  for (const [slug, meta] of metas) {
    const prefixes = [].concat(meta.filePrefix || [], meta.name || [], slug);
    for (const pre of prefixes) {
      const np = norm(pre);
      if (np && n.startsWith(np) && np.length > bestLen) {
        best = slug;
        bestLen = np.length;
      }
    }
  }
  if (best) return best;
  const word = String(name).match(/^[A-Za-z][A-Za-z0-9]*/);
  return word ? word[0].toLowerCase() : 'other';
}

// Turns app metadata plus a flat list of installer files into the catalog the
// pages render. scripts/build_catalog.py writes the same inputs to catalog.json.
export function assemble(r, metas, files) {
  const apps = new Map();
  const ensure = (slug, name) => {
    if (!apps.has(slug)) apps.set(slug, { slug, name: name || titleFromSlug(slug), status: 'available', files: {} });
    return apps.get(slug);
  };
  for (const [slug, meta] of metas) {
    Object.assign(ensure(slug), meta, { slug, files: {} });
  }
  for (const f of files) {
    const slug = f.slug || slugForFile(f.name, metas);
    const guessed = f.slug ? null : String(f.name).match(/^[A-Za-z][A-Za-z0-9]*/)?.[0];
    const app = ensure(slug, guessed);
    (app.files[f.platform] ||= []).push({
      name: f.name,
      path: f.path,
      size: f.size,
      kind: kindOf(f.name),
      url: downloadUrl(r, f.path),
    });
  }
  for (const app of apps.values()) {
    // External downloads, such as GitHub Release assets for files over 100 MB.
    for (const d of app.downloads || []) {
      if (!PLATFORMS[d.platform] || d.platform === 'web' || !/^https:\/\//.test(d.url || '')) continue;
      const name = d.name || decodeURIComponent(d.url.split('/').pop() || 'Download');
      (app.files[d.platform] ||= []).push({
        name,
        label: d.label || null,
        path: null,
        size: d.size || null,
        kind: d.kind || kindOf(name),
        url: d.url,
        external: true,
      });
    }
    for (const p of Object.keys(app.files)) app.files[p] = rankFiles(p, app.files[p]);
    app.platforms = PLATFORM_ORDER.filter((p) => app.files[p]?.some((f) => !f.checksum));
    if (!app.version) {
      const newest = app.platforms.map((p) => versionOf(app.files[p][0].name)).filter(Boolean).sort(compareVersions).pop();
      if (newest) app.version = newest.join('.');
    }
    const web = typeof app.web === 'string' ? app.web : app.web?.url;
    app.webUrl = /^https:\/\//.test(web || '') ? web : null;
    const ready = app.platforms.length > 0 || Boolean(app.webUrl);
    if (app.status !== 'coming-soon' && !ready) app.status = 'coming-soon';
    if (app.status === 'coming-soon' && ready) app.status = 'available';
  }
  const list = [...apps.values()].sort((a, b) => {
    const sa = a.status === 'coming-soon' ? 1 : 0;
    const sb = b.status === 'coming-soon' ? 1 : 0;
    return sa - sb || (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name);
  });
  return { repo: r, apps: list };
}

async function loadLive(r) {
  const res = await fetch(`https://api.github.com/repos/${r.owner}/${r.repo}/git/trees/${r.branch}?recursive=1`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub API answered ${res.status}`);
  const tree = await res.json();
  const metaPaths = [];
  const files = [];
  for (const item of tree.tree || []) {
    if (item.type !== 'blob') continue;
    const m = item.path.match(/^apps\/([a-z0-9][a-z0-9._-]*)\.json$/i);
    if (m) {
      metaPaths.push([m[1], item.path]);
      continue;
    }
    const f = item.path.match(/^(windows|mac|linux|android)\/(?:([^/]+)\/)?(.+)$/);
    if (f && !IGNORED_FILES.test(item.path)) {
      files.push({ platform: f[1], slug: f[2] || null, name: f[3].split('/').pop(), path: item.path, size: item.size });
    }
  }
  // Files kept in Git LFS show up as small pointer files; read the real size.
  await Promise.allSettled(
    files
      .filter((f) => f.size < 300)
      .map(async (f) => {
        const text = await (await fetch(rawUrl(r, f.path))).text();
        const m = text.startsWith('version https://git-lfs') && text.match(/^size (\d+)$/m);
        if (m) f.size = Number(m[1]);
      }),
  );
  const metas = [];
  const results = await Promise.allSettled(
    metaPaths.map(async ([slug, path]) => {
      const resp = await fetch(rawUrl(r, path), { cache: 'no-cache' });
      if (!resp.ok) throw new Error(path);
      return [slug, await resp.json()];
    }),
  );
  for (const res2 of results) if (res2.status === 'fulfilled') metas.push(res2.value);
  return assemble(r, metas, files);
}

// catalog.json holds the same raw inputs as live mode: { metas, files }.
async function loadBuilt(r) {
  const res = await fetch('catalog.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('catalog.json missing');
  const data = await res.json();
  return assemble(r, data.metas || [], data.files || []);
}

export async function loadCatalog() {
  const r = repoInfo();
  const key = `softies:${r.owner}/${r.repo}`;
  try {
    const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.at < 5 * 60 * 1000) return cached.data;
  } catch (_) {}
  let data;
  try {
    data = await loadLive(r);
  } catch (err) {
    console.warn('Live catalog unavailable, using catalog.json:', err.message);
    data = await loadBuilt(r);
  }
  try {
    sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
  } catch (_) {}
  return data;
}

// ---------- shared helpers for both pages ----------

export function detectPlatform() {
  const saved = localStorage.getItem('softies:platform');
  if (saved && PLATFORMS[saved]) return saved;
  const ua = navigator.userAgent || '';
  const plat = navigator.userAgentData?.platform || navigator.platform || '';
  if (/android/i.test(ua)) return 'android';
  if (/win/i.test(plat) || /windows/i.test(ua)) return 'windows';
  if (/mac/i.test(plat) || /mac os x/i.test(ua)) return 'mac';
  if (/linux|x11|cros/i.test(plat + ua)) return 'linux';
  return 'windows';
}

export function rememberPlatform(p) {
  try {
    localStorage.setItem('softies:platform', p);
  } catch (_) {}
}

export function formatSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

// Plain text with `code` spans; never renders HTML from the data files.
export function richText(text) {
  const frag = document.createDocumentFragment();
  String(text || '')
    .split(/(`[^`]+`)/)
    .forEach((part) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) frag.append(el('code', { text: part.slice(1, -1) }));
      else if (part) frag.append(document.createTextNode(part));
    });
  return frag;
}

export function safeColor(c) {
  return /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : null;
}

export function appIcon(app, repo, size = 'md') {
  const color = safeColor(app.color) || '#4B2BEA';
  const tile = el('span', { class: `icon icon-${size}`, style: { '--app': color }, 'aria-hidden': 'true' });
  if (app.icon && /^[\w./-]+\.(png|svg|webp|jpg|jpeg)$/i.test(app.icon) && !app.icon.includes('..')) {
    tile.append(el('img', { src: rawUrl(repo, app.icon), alt: '', loading: 'lazy' }));
  } else {
    tile.append(el('span', { class: 'icon-letter', text: (app.name || app.slug).trim().charAt(0).toUpperCase() }));
  }
  return tile;
}

export function platformPicker(current, onChange, label = 'Show downloads for') {
  const group = el('div', { class: 'picker', role: 'radiogroup', 'aria-label': label });
  const buttons = PLATFORM_ORDER.map((p) =>
    el('button', {
      type: 'button',
      role: 'radio',
      class: `picker-opt plat-${p}`,
      'aria-checked': String(p === current),
      'data-platform': p,
      tabindex: p === current ? '0' : '-1',
      text: PLATFORMS[p].label,
      onclick: () => select(p),
    }),
  );
  function select(p) {
    buttons.forEach((b) => {
      const on = b.dataset.platform === p;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    group.dataset.active = p;
    onChange(p);
  }
  group.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const i = PLATFORM_ORDER.indexOf(group.dataset.active);
    const next = PLATFORM_ORDER[(i + (e.key === 'ArrowRight' ? 1 : 3)) % 4];
    select(next);
    buttons[PLATFORM_ORDER.indexOf(next)].focus();
    e.preventDefault();
  });
  group.dataset.active = current;
  group.append(...buttons);
  return group;
}
