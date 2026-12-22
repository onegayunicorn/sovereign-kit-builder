const PAGE_FRAGMENTS = [
  { path: './page_overview.html', page: 'overview' },
  { path: './page_create.html', page: 'create' },
  { path: './page_character.html', page: 'character' },
  { path: './page_real_character.html', page: 'realCharacter' },
  { path: './page_life_builder.html', page: 'lifeBuilder' },
  { path: './page_meshy.html', page: 'meshy' },
  { path: './page_studio.html', page: 'studio' },
  { path: './page_lab.html', page: 'lab' },
  { path: './page_portal.html', page: 'portal' },
  { path: './page_tripo.html', page: 'tripo' },
  { path: './page_runtime.html', page: 'runtime' },
  { path: './page_phase6.html', page: 'world' },
  { path: './page_project.html', page: 'project' },
  { path: './page_world.html', page: 'world' },
  { path: './page_developer.html', page: 'developer' },
  { path: './page_settings.html', page: 'settings' },
];

// Automatic retries on load: one first attempt plus three retries with a pause before each.
const RETRY_DELAYS_MS = [700, 1600, 3200];
const FALLBACK_TEXT = {
  'sourceBundle.pageLoadError': 'Workspace pages could not be loaded. Try again.',
  'sourceBundle.pagesLoading': 'Loading workspace pages…',
  'sourceBundle.pagesRetrying': 'Retrying workspace pages ({attempt} of {total})…',
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function translatedValue(key, values) {
  try {
    const value = window.miniappI18n?.t(key, values);
    return typeof value === 'string' && value !== key ? value : null;
  } catch (error) {
    return null;
  }
}

function messageText(key, values) {
  const template = translatedValue(key, values) ?? FALLBACK_TEXT[key] ?? key;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => (values && Object.hasOwn(values, name) ? String(values[name]) : match));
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
  const addCandidate = (build) => {
    try {
      const href = build().href;
      if (!urls.includes(href)) urls.push(href);
    } catch (error) {
      // This base is unusable in the current runtime; the next candidate is tried instead.
    }
  };
  const relativePath = path.replace(/^\.\//, '');
  addCandidate(() => new URL(path, import.meta.url));
  addCandidate(() => new URL(path, document.baseURI));
  addCandidate(() => new URL(relativePath, new URL('.', document.baseURI)));
  return urls;
}

async function fetchFragment(fragment, cacheMode) {
  const marker = `data-app-page="${fragment.page}"`;
  const singleQuoteMarker = `data-app-page='${fragment.page}'`;
  const reasons = [];
  for (const url of candidateUrls(fragment.path)) {
    try {
      const response = await fetch(url, { cache: cacheMode, credentials: 'same-origin' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const markup = await response.text();
      if (!markup.includes(marker) && !markup.includes(singleQuoteMarker)) {
        throw new Error('not the expected page fragment');
      }
      return markup;
    } catch (error) {
      reasons.push(error?.message || 'unavailable');
    }
  }
  throw new Error(`${fragment.path}: ${[...new Set(reasons)].join(', ') || 'no usable URL'}`);
}

async function loadMarkup(cacheMode) {
  const results = await Promise.allSettled(PAGE_FRAGMENTS.map((fragment) => fetchFragment(fragment, cacheMode)));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
  return results.map((result) => result.value);
}

function setLoading(message) {
  const mount = document.getElementById('workspacePages');
  const status = document.getElementById('pageLoadStatus');
  if (mount) mount.setAttribute('aria-busy', message ? 'true' : 'false');
  if (status) {
    status.textContent = message || '';
    status.hidden = !message;
  }
}

function showLoadError(error) {
  const box = document.getElementById('pageLoadError');
  if (!box) return;
  const detail = document.getElementById('pageLoadErrorDetail');
  const retry = document.getElementById('retryPagesButton');
  if (detail) {
    detail.textContent = error?.message || '';
    detail.hidden = !error?.message;
  }
  if (retry) {
    retry.hidden = false;
    retry.disabled = false;
  }
  box.hidden = false;
}

function hideLoadError() {
  const box = document.getElementById('pageLoadError');
  if (box) box.hidden = true;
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
  hideLoadError();
  const attempts = RETRY_DELAYS_MS.length + 1;
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (attempt === 1) {
      setLoading(messageText('sourceBundle.pagesLoading'));
    } else {
      setLoading(messageText('sourceBundle.pagesRetrying', { attempt, total: attempts }));
      await delay(RETRY_DELAYS_MS[attempt - 2]);
    }
    try {
      const markup = await loadMarkup(attempt === 1 ? 'no-cache' : 'reload');
      const template = document.createElement('template');
      template.innerHTML = markup.join('\n');
      mount.replaceChildren(template.content);
      localizeFragment(mount);
      setLoading('');
      hideLoadError();
      window.dispatchEvent(new Event('sovereign:pages-mounted'));
      return true;
    } catch (error) {
      lastError = error;
      console.warn(`Workspace pages attempt ${attempt} of ${attempts} failed.`, error);
    }
  }
  setLoading('');
  showLoadError(lastError);
  console.error('Workspace pages failed to load.', lastError);
  return false;
}
