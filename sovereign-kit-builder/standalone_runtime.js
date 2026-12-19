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

export async function prepareStandaloneRuntime() {
  await installLocalizationFallback();
}
