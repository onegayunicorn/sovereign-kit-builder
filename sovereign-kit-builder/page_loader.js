const PAGE_FRAGMENTS = [
  { path: './pages/overview.html', page: 'overview' },
  { path: './pages/create.html', page: 'create' },
  { path: './pages/lab.html', page: 'lab' },
  { path: './pages/runtime.html', page: 'runtime' },
  { path: './pages/phase6.html', page: 'world' },
  { path: './pages/project.html', page: 'project' },
  { path: './pages/world.html', page: 'world' },
  { path: './pages/developer.html', page: 'developer' },
  { path: './pages/settings.html', page: 'settings' },
];

function translatedValue(key) {
  try {
    const value = window.miniappI18n?.t(key);
    return typeof value === 'string' && value !== key ? value : null;
  } catch (error) {
    return null;
  }
}

function localizeFragment(root) {
  root.querySelectorAll('[data-i18n]').forEach((element) => {
    const value = translatedValue(element.dataset.i18n);
    if (value !== null) element.textContent = value;
  });
  const attributes = [
    ['data-i18n-placeholder', 'placeholder'],
    ['data-i18n-title', 'title'],
    ['data-i18n-alt', 'alt'],
    ['data-i18n-aria-label', 'aria-label'],
  ];
  attributes.forEach(([marker, attribute]) => {
    root.querySelectorAll(`[${marker}]`).forEach((element) => {
      const value = translatedValue(element.getAttribute(marker));
      if (value !== null) element.setAttribute(attribute, value);
    });
  });
}

function candidateUrls(path) {
  const urls = [];
  const add = (value) => {
    try {
      const url = new URL(value);
      if (!urls.includes(url.href)) urls.push(url.href);
    } catch (error) {
      return;
    }
  };
  const relativePath = path.replace(/^\.\//, '');
  try { add(new URL(path, import.meta.url)); } catch (error) { /* use document-relative candidates */ }
  try { add(new URL(path, document.baseURI)); } catch (error) { /* use remaining candidates */ }
  try { add(new URL(relativePath, new URL('.', document.baseURI))); } catch (error) { /* try the remaining bases */ }
  try { add(new URL(`/${relativePath}`, window.location.origin)); } catch (error) { /* no usable origin */ }
  return urls;
}

async function fetchFragment(fragment) {
  let lastError = new Error('No usable page URL was found.');
  const marker = `data-app-page="${fragment.page}"`;
  const singleQuoteMarker = `data-app-page='${fragment.page}'`;
  for (const url of candidateUrls(fragment.path)) {
    try {
      const response = await fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const markup = await response.text();
      if (!markup.includes(marker) && !markup.includes(singleQuoteMarker)) throw new Error('The response was not the expected page fragment.');
      return markup;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`${fragment.path}: ${lastError.message || 'Page unavailable.'}`);
}

function showLoadError(error) {
  const status = document.getElementById('pageLoadError');
  if (!status) return;
  const label = document.getElementById('pageLoadErrorText');
  const detail = document.getElementById('pageLoadErrorDetail');
  const retry = document.getElementById('retryPagesButton');
  if (label) label.textContent = translatedValue('sourceBundle.pageLoadError') || 'Workspace pages could not be loaded. Try again.';
  if (detail) {
    detail.textContent = error?.message || '';
    detail.hidden = !error;
  }
  if (retry) retry.hidden = false;
  status.hidden = false;
}

function bindRetry() {
  const retry = document.getElementById('retryPagesButton');
  if (!retry || retry.dataset.retryBound === 'true') return;
  retry.dataset.retryBound = 'true';
  retry.addEventListener('click', async () => {
    retry.disabled = true;
    const loaded = await mountWorkspacePages();
    if (loaded) {
      window.location.reload();
      return;
    }
    retry.disabled = false;
    retry.focus();
  });
}

export async function mountWorkspacePages() {
  const mount = document.getElementById('workspacePages');
  if (!mount) {
    showLoadError(new Error('Workspace page mount is missing.'));
    return false;
  }
  bindRetry();
  try {
    const markup = await Promise.all(PAGE_FRAGMENTS.map(fetchFragment));
    const template = document.createElement('template');
    template.innerHTML = markup.join('\n');
    mount.replaceChildren(template.content);
    localizeFragment(mount);
    window.dispatchEvent(new Event('sovereign:pages-mounted'));
    const status = document.getElementById('pageLoadError');
    if (status) status.hidden = true;
    return true;
  } catch (error) {
    showLoadError(error);
    console.error('Workspace pages failed to load.', error);
    return false;
  }
}
