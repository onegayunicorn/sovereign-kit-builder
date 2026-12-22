async function installLocalizationFallback() {
  if (window.miniappI18n?.t) return;
  let catalog = {};
  try {
    const response = await fetch(new URL('locales/en.json', import.meta.url));
    if (response.ok) catalog = await response.json();
  } catch (error) {
    catalog = {};
  }
  const lookup = (key) => key.split('.').reduce((value, part) => value?.[part], catalog);
  const translate = (key, values = {}) => {
    const template = lookup(key);
    if (typeof template !== 'string') return key;
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => Object.hasOwn(values, name) ? String(values[name]) : match);
  };
  window.miniappI18n = {
    t: translate,
    getContext: () => ({ resolvedLocale: 'en', dir: 'ltr', availableLocales: ['en'], canChangeLocale: false }),
    setLocale: async () => false,
  };
  const localize = (root = document) => {
    root.querySelectorAll('[data-i18n]').forEach((element) => { element.textContent = translate(element.dataset.i18n); });
    const attributes = [['placeholder', 'data-i18n-placeholder'], ['title', 'data-i18n-title'], ['alt', 'data-i18n-alt'], ['aria-label', 'data-i18n-aria-label']];
    attributes.forEach(([attribute, marker]) => root.querySelectorAll(`[${marker}]`).forEach((element) => element.setAttribute(attribute, translate(element.getAttribute(marker)))));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => localize(), { once: true });
  else localize();
  window.addEventListener('sovereign:pages-mounted', () => localize());
}

function installStorageFallback() {
  if (window.miniappsAI?.storage || !window.indexedDB) return;
  const database = new Promise((resolve, reject) => {
    const request = indexedDB.open('sovereign-kit-static', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('values');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Storage unavailable'));
  });
  const run = async (mode, key, value) => {
    const db = await database;
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('values', mode);
      const store = transaction.objectStore('values');
      const request = mode === 'readonly' ? store.get(key) : value === undefined ? store.delete(key) : store.put(value, key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Storage request failed'));
      transaction.onabort = () => reject(transaction.error || new Error('Storage request aborted'));
    });
  };
  window.miniappsAI = {
    ...(window.miniappsAI || {}),
    storage: {
      getItem: async (key) => (await run('readonly', key)) ?? null,
      setItem: async (key, value) => {
        if (String(key).length > 256 || String(value).length > 1000000) throw new Error('STORAGE_QUOTA_EXCEEDED');
        await run('readwrite', key, String(value));
      },
      removeItem: async (key) => { await run('readwrite', key); },
    },
  };
}

export async function prepareStandaloneRuntime() {
  installStorageFallback();
  await installLocalizationFallback();
}
