import './service-worker.js';
import { createWorkspaceAudit } from './workspace_audit.js';
import { fileBytes } from './project_files.js';
import { APP_SOURCE_PATHS, fetchAppSources, sourceFilesForZip } from './app_source.js';

const SETTINGS_KEY = 'sovereign-workspace-settings';
const PAGE_KEYS = new Set(['overview', 'project', 'create', 'character', 'realCharacter', 'lifeBuilder', 'meshy', 'studio', 'lab', 'portal', 'tripo', 'world', 'runtime', 'developer', 'settings']);
const DEFAULT_SETTINGS = Object.freeze({ startPage: 'overview', engine: 'unity', reduceMotion: false, githubUrl: '', githubBranch: '' });
const MAX_TERMINAL_LINES = 80;
const APP_SOURCE_FILES = APP_SOURCE_PATHS;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = Math.max(1, date.getDate());
  const packedDate = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | day;
  return { time, date: packedDate };
}

function zipEntryHeader(entry, central, offset = 0) {
  const name = new TextEncoder().encode(entry.path);
  const headerSize = central ? 46 : 30;
  const header = new Uint8Array(headerSize + name.length);
  const view = new DataView(header.buffer);
  const stamp = dosDateTime();
  if (central) {
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, 0x0800, true);
    view.setUint16(10, 0, true);
    view.setUint16(12, stamp.time, true);
    view.setUint16(14, stamp.date, true);
    view.setUint32(16, entry.crc, true);
    view.setUint32(20, entry.bytes.length, true);
    view.setUint32(24, entry.bytes.length, true);
    view.setUint16(28, name.length, true);
    view.setUint16(30, 0, true);
    view.setUint16(32, 0, true);
    view.setUint16(34, 0, true);
    view.setUint16(36, 0, true);
    view.setUint32(38, 0, true);
    view.setUint32(42, offset, true);
    header.set(name, 46);
  } else {
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0x0800, true);
    view.setUint16(8, 0, true);
    view.setUint16(10, stamp.time, true);
    view.setUint16(12, stamp.date, true);
    view.setUint32(14, entry.crc, true);
    view.setUint32(18, entry.bytes.length, true);
    view.setUint32(22, entry.bytes.length, true);
    view.setUint16(26, name.length, true);
    view.setUint16(28, 0, true);
    header.set(name, 30);
  }
  return header;
}

function createZipBlob(files, folderName) {
  const encoder = new TextEncoder();
  const safeRoot = String(folderName || 'Sovereign_Kit').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^\.+/, '') || 'Sovereign_Kit';
  const normalizedFiles = [];
  const directories = new Set();
  const seen = new Set();
  for (const file of files) {
    const relative = String(file?.path || '').replaceAll('\\', '/').replace(/^\/+/, '');
    const parts = relative.split('/');
    if (!relative || parts.some((part) => part === '..' || part === '.' || !part)) continue;
    const archivePath = `${safeRoot}/${relative}`;
    if (seen.has(archivePath)) continue;
    seen.add(archivePath);
    for (let index = 1; index < parts.length; index += 1) directories.add(`${safeRoot}/${parts.slice(0, index).join('/')}/`);
    const bytes = file.binary ? fileBytes(file) : encoder.encode(String(file.content ?? ''));
    normalizedFiles.push({ path: archivePath, bytes, crc: crc32(bytes) });
  }
  if (!normalizedFiles.length) throw new Error('No project files are available.');

  const entries = [
    ...[`${safeRoot}/`, ...[...directories].sort()].map((path) => ({ path, bytes: new Uint8Array(), crc: 0 })),
    ...normalizedFiles,
  ];
  const localChunks = [];
  const centralChunks = [];
  let localOffset = 0;
  for (const entry of entries) {
    const localHeader = zipEntryHeader(entry, false);
    localChunks.push(localHeader, entry.bytes);
    centralChunks.push(zipEntryHeader(entry, true, localOffset));
    localOffset += localHeader.length + entry.bytes.length;
  }
  const centralSize = centralChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(4, 0, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, entries.length, true);
  view.setUint16(10, entries.length, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, localOffset, true);
  view.setUint16(20, 0, true);
  return new Blob([...localChunks, ...centralChunks, end], { type: 'application/zip' });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function parseRepositoryUrl(value) {
  let url;
  try { url = new URL(value.trim()); } catch (error) { throw new Error('invalidUrl'); }
  if (url.protocol !== 'https:' || !['github.com', 'www.github.com'].includes(url.hostname.toLowerCase())) throw new Error('invalidUrl');
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2 || !/^[a-zA-Z0-9-]+$/.test(parts[0])) throw new Error('invalidUrl');
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[a-zA-Z0-9_.-]+$/.test(repo)) throw new Error('invalidUrl');
  const pathBranch = parts[2] === 'tree' ? parts.slice(3).join('/') : '';
  return { owner: parts[0], repo, pathBranch, url: `https://github.com/${parts[0]}/${repo}` };
}

export function createWorkspaceTools({ t, getFiles, getDraft, notify }) {
  const byId = (id) => document.getElementById(id);
  let settings = { ...DEFAULT_SETTINGS };
  let activePage = 'overview';
  let installPrompt = null;
  let repository = null;

  function setPage(page) {
    if (!PAGE_KEYS.has(page)) return false;
    activePage = page;
    document.querySelectorAll('[data-app-page]').forEach((section) => { section.hidden = section.dataset.appPage !== page; });
    document.querySelectorAll('[data-page-target]').forEach((button) => {
      if (button.dataset.pageTarget === page) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    window.dispatchEvent(new CustomEvent('sovereign:page-changed', { detail: { page } }));
    if (['runtime', 'create', 'character', 'realCharacter', 'lifeBuilder', 'project', 'lab'].includes(page)) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    return true;
  }

  function applySettingsToUi() {
    const start = byId('startupPage');
    const engine = byId('defaultEngineSelect');
    const reduceMotion = byId('reduceMotionToggle');
    if (start) start.value = PAGE_KEYS.has(settings.startPage) ? settings.startPage : 'overview';
    if (engine) engine.value = settings.engine === 'godot' ? 'godot' : 'unity';
    if (reduceMotion) reduceMotion.checked = Boolean(settings.reduceMotion);
    document.documentElement.classList.toggle('reduce-motion', Boolean(settings.reduceMotion));
    const target = byId('targetEngineSelect');
    if (target && target.value !== settings.engine) {
      target.value = settings.engine;
      target.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const repoUrl = byId('githubRepoUrl');
    const branch = byId('githubBranch');
    if (repoUrl && !repoUrl.value) repoUrl.value = settings.githubUrl || '';
    if (branch && !branch.value) branch.value = settings.githubBranch || '';
  }

  async function loadSettings() {
    try {
      const raw = window.miniappsAI?.storage ? await window.miniappsAI.storage.getItem(SETTINGS_KEY) : null;
      const saved = raw ? JSON.parse(raw) : {};
      settings = { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
      if (!PAGE_KEYS.has(settings.startPage)) settings.startPage = 'overview';
      settings.engine = settings.engine === 'godot' ? 'godot' : 'unity';
      applySettingsToUi();
      setPage(settings.startPage);
      const status = byId('settingsStatus');
      if (status) status.textContent = window.miniappsAI?.storage ? t('shell.storageReady') : t('shell.storageUnavailable');
    } catch (error) {
      settings = { ...DEFAULT_SETTINGS };
      applySettingsToUi();
      setPage('overview');
      const status = byId('settingsStatus');
      if (status) status.textContent = t('shell.storageUnavailable');
    }
  }

  async function persistSettings() {
    try {
      if (!window.miniappsAI?.storage) throw new Error('Storage is unavailable.');
      await window.miniappsAI.storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      const status = byId('settingsStatus');
      if (status) status.textContent = t('shell.settingsSaved');
      return true;
    } catch (error) {
      const status = byId('settingsStatus');
      if (status) status.textContent = t('shell.settingsSaveError');
      return false;
    }
  }

  function readSettingsForm() {
    const page = byId('startupPage')?.value || 'overview';
    settings = {
      ...settings,
      startPage: PAGE_KEYS.has(page) ? page : 'overview',
      engine: byId('defaultEngineSelect')?.value === 'godot' ? 'godot' : 'unity',
      reduceMotion: Boolean(byId('reduceMotionToggle')?.checked),
      githubUrl: byId('githubRepoUrl')?.value.trim() || '',
      githubBranch: byId('githubBranch')?.value.trim() || '',
    };
    applySettingsToUi();
  }

  async function saveSettings() {
    readSettingsForm();
    const saved = await persistSettings();
    notify(t(saved ? 'shell.settingsSaved' : 'shell.settingsSaveError'));
  }

  async function resetSettings() {
    settings = { ...DEFAULT_SETTINGS };
    applySettingsToUi();
    setPage('overview');
    try {
      if (window.miniappsAI?.storage) await window.miniappsAI.storage.removeItem(SETTINGS_KEY);
      const status = byId('settingsStatus');
      if (status) status.textContent = t('shell.defaultsRestored');
    } catch (error) {
      const status = byId('settingsStatus');
      if (status) status.textContent = t('shell.settingsSaveError');
    }
  }

  function downloadBundle() {
    try {
      const files = getFiles();
      const draft = getDraft();
      const rootName = `GameAssets_${draft.theme || 'Sovereign'}`;
      const blob = createZipBlob(files, rootName);
      const slug = String(draft.projectName || rootName).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sovereign-kit';
      triggerDownload(blob, `${slug}-sovereign-kit.zip`);
      notify(t('tools.zipReady', { count: files.length }));
      return true;
    } catch (error) {
      notify(t('tools.zipError'));
      return false;
    }
  }

  async function downloadAppSourceBundle() {
    const sources = await fetchAppSources(APP_SOURCE_FILES);
    const blob = createZipBlob(sourceFilesForZip(sources), 'Sovereign_Kit_Builder_Source');
    triggerDownload(blob, 'sovereign-kit-builder-source.zip');
    return sources.length;
  }

  function bindSourceBundle() {
    const button = byId('sourceBundleButton');
    if (!button) return;
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      try {
        const count = await downloadAppSourceBundle();
        notify(t('sourceBundle.ready', { count }));
      } catch (error) {
        notify(t('sourceBundle.error'));
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  }

  function terminalAppend(command, output, state = 'normal') {
    const list = byId('terminalOutput');
    if (!list) return;
    const welcome = byId('terminalWelcome');
    if (welcome) welcome.hidden = true;
    const row = document.createElement('li');
    row.className = `terminal-line ${state}`;
    const prompt = document.createElement('code');
    prompt.textContent = `› ${command}`;
    const result = document.createElement('pre');
    result.textContent = output;
    row.append(prompt, result);
    list.append(row);
    while (list.children.length > MAX_TERMINAL_LINES) list.firstElementChild?.remove();
    list.scrollTop = list.scrollHeight;
  }

  function projectTree() {
    const files = getFiles();
    if (!files.length) return t('tools.terminalNoFiles');
    const root = `GameAssets_${getDraft().theme || 'Sovereign'}`;
    const paths = files.map((file) => `├── ${file.path}`);
    return `${root}/\n${paths.join('\n')}`;
  }

  function validateProject() {
    const files = getFiles();
    const issues = [];
    const seen = new Set();
    let jsonCount = 0;
    files.forEach((file) => {
      const path = String(file.path || '').replaceAll('\\', '/');
      if (!path || path.startsWith('/') || path.split('/').includes('..')) issues.push(`Unsafe project path: ${path || '(empty)'}`);
      if (seen.has(path)) issues.push(`Duplicate path: ${path}`);
      seen.add(path);
      if (!file.binary && typeof file.content !== 'string') issues.push(`Missing text content: ${path}`);
      if (path.toLowerCase().endsWith('.json')) {
        jsonCount += 1;
        try { JSON.parse(file.content); } catch (error) { issues.push(`Invalid JSON: ${path}`); }
      }
    });
    if (!files.length) issues.push(t('tools.terminalNoFiles'));
    return issues.length
      ? `${t('tools.terminalValidateFail', { count: issues.length })}\n${issues.slice(0, 12).join('\n')}`
      : t('tools.terminalValidatePass', { files: files.length, json: jsonCount });
  }

  async function fetchGithubJson(url, signal) {
    const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, signal });
    if (!response.ok) {
      if (response.status === 404) throw new Error('private');
      if (response.status === 403 || response.status === 429) throw new Error('rateLimit');
      throw new Error('request');
    }
    return response.json();
  }

  function setGithubStatus(message, state = '') {
    const node = byId('githubStatus');
    if (node) {
      node.textContent = message;
      node.dataset.state = state;
    }
  }

  function renderGithubRepository(repo, branch, tree) {
    const results = byId('githubResults');
    const files = tree.filter((entry) => entry.type === 'blob').map((entry) => entry.path);
    const workflows = files.filter((path) => /^\.github\/workflows\/[^/]+\.(yml|yaml)$/i.test(path));
    const values = {
      githubRepoName: repo.full_name || `${repo.owner?.login || ''}/${repo.name || ''}`,
      githubRepoBranch: branch,
      githubFileCount: t('tools.githubFileCount', { count: files.length }),
      githubWorkflowCount: t('tools.githubWorkflowCount', { count: workflows.length }),
      githubDescription: repo.description || t('tools.githubNoDescription'),
    };
    Object.entries(values).forEach(([id, value]) => { const node = byId(id); if (node) node.textContent = value; });
    const fileList = byId('githubFileList');
    if (fileList) {
      fileList.replaceChildren();
      const shown = files.slice(0, 18);
      shown.forEach((path) => { const item = document.createElement('li'); item.textContent = path; fileList.append(item); });
      if (files.length > shown.length) {
        const more = document.createElement('li');
        more.textContent = t('tools.githubMoreFiles', { count: files.length - shown.length });
        fileList.append(more);
      }
      if (!files.length) { const empty = document.createElement('li'); empty.textContent = t('tools.githubNoFiles'); fileList.append(empty); }
    }
    const workflowList = byId('githubWorkflowList');
    if (workflowList) {
      workflowList.replaceChildren();
      workflows.slice(0, 8).forEach((path) => { const item = document.createElement('li'); item.textContent = path; workflowList.append(item); });
      if (!workflows.length) { const empty = document.createElement('li'); empty.textContent = t('tools.githubNoWorkflows'); workflowList.append(empty); }
    }
    const link = byId('githubOpenActions');
    if (link) { link.href = `https://github.com/${repo.owner.login}/${repo.name}/actions`; link.hidden = false; }
    const useButton = byId('githubUseButton');
    if (useButton) useButton.disabled = false;
    if (results) results.hidden = false;
    repository = { url: repo.html_url, branch, fullName: repo.full_name, fileCount: files.length };
    return { files, workflows };
  }

  async function inspectGithub(urlValue = '') {
    const urlField = byId('githubRepoUrl');
    const branchField = byId('githubBranch');
    const value = urlValue || urlField?.value || '';
    if (urlField && urlValue) urlField.value = urlValue;
    repository = null;
    const results = byId('githubResults');
    if (results) results.hidden = true;
    const useButton = byId('githubUseButton');
    if (useButton) useButton.disabled = true;
    const button = byId('githubInspectButton');
    if (button) button.disabled = true;
    const statusLabel = t('tools.githubInspecting');
    setGithubStatus(statusLabel, 'busy');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const parsed = parseRepositoryUrl(value);
      const repo = await fetchGithubJson(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`, controller.signal);
      const requestedBranch = (branchField?.value || parsed.pathBranch || repo.default_branch || 'main').trim();
      if (!requestedBranch || requestedBranch.length > 120 || !/^[a-zA-Z0-9._/-]+$/.test(requestedBranch)) throw new Error('invalidBranch');
      const branchData = await fetchGithubJson(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/branches/${encodeURIComponent(requestedBranch)}`, controller.signal);
      const treeData = await fetchGithubJson(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(branchData.commit.sha)}?recursive=1`, controller.signal);
      const tree = Array.isArray(treeData.tree) ? treeData.tree : [];
      const summary = renderGithubRepository(repo, requestedBranch, tree);
      const truncationNote = treeData.truncated ? ` ${t('tools.githubTreeTruncated')}` : '';
      setGithubStatus(`${t('tools.githubConnected', { branch: requestedBranch, count: summary.files.length })}${truncationNote}`, 'success');
      return repository;
    } catch (error) {
      const keys = { invalidUrl: 'tools.githubInvalidUrl', invalidBranch: 'tools.githubInvalidBranch', private: 'tools.githubPrivate', rateLimit: 'tools.githubRateLimit', request: 'tools.githubError' };
      const key = keys[error.message] || 'tools.githubError';
      setGithubStatus(t(key), 'error');
      return null;
    } finally {
      clearTimeout(timeoutId);
      if (button) button.disabled = false;
    }
  }

  async function saveGithubIntegration() {
    const urlValue = byId('githubRepoUrl')?.value.trim() || '';
    const branchValue = byId('githubBranch')?.value.trim() || '';
    if (!repository) {
      setGithubStatus(t('tools.githubInspectFirst'), 'error');
      return;
    }
    try {
      const parsed = parseRepositoryUrl(urlValue);
      if (parsed.url !== repository.url || (branchValue && branchValue !== repository.branch)) {
        setGithubStatus(t('tools.githubInspectFirst'), 'error');
        return;
      }
      settings = { ...settings, githubUrl: repository.url, githubBranch: repository.branch };
      const saved = await persistSettings();
      setGithubStatus(t(saved ? 'tools.githubSaved' : 'tools.githubSaveError'), saved ? 'success' : 'error');
      if (saved) notify(t('tools.githubSaved'));
    } catch (error) {
      setGithubStatus(t('tools.githubInvalidUrl'), 'error');
    }
  }

  async function runTerminalCommand(rawCommand) {
    const input = rawCommand.trim();
    if (!input) return '';
    const match = input.match(/^(\S+)(?:\s+([\s\S]*))?$/);
    const command = match?.[1]?.toLowerCase() || '';
    const argument = match?.[2]?.trim() || '';
    switch (command) {
      case 'help': return t('tools.terminalHelp');
      case 'status': {
        const draft = getDraft();
        const bridge = byId('bridgeStatus')?.classList.contains('online') ? t('shell.online') : t('shell.offline');
        return t('tools.terminalStatus', { project: draft.projectName, files: getFiles().length, theme: draft.theme, engine: byId('targetEngineSelect')?.value || settings.engine, bridge });
      }
      case 'tree': return projectTree();
      case 'cat': {
        if (!argument) return t('tools.terminalCatUsage');
        const rootPrefix = `GameAssets_${getDraft().theme || 'Sovereign'}/`;
        const path = argument.replaceAll('\\', '/').replace(/^\.\//, '').replace(/^\/+/, '').replace(rootPrefix, '');
        if (path.split('/').includes('..')) return t('tools.terminalCatMissing', { path: argument });
        const file = getFiles().find((item) => item.path === path);
        if (!file) return t('tools.terminalCatMissing', { path: argument });
        const content = String(file.content ?? '');
        return content.length > 12000 ? `${content.slice(0, 12000)}\n\n${t('tools.terminalCatTooLong')}` : content;
      }
      case 'validate': return validateProject();
      case 'build': {
        byId('buildButton')?.click();
        return t('tools.terminalBuildRequested');
      }
      case 'zip': {
        const done = downloadBundle();
        return done ? t('tools.terminalZipReady', { count: getFiles().length }) : t('tools.terminalZipError');
      }
      case 'open': {
        const pageName = argument.toLowerCase();
        if (!pageName) return t('tools.terminalOpenUsage');
        const page = ({ dashboard: 'overview', home: 'overview', 'world-builder': 'world', tools: 'developer' })[pageName] || pageName;
        if (!setPage(page)) return t('tools.terminalUnknownPage');
        return t('tools.terminalOpen', { page: t(`navigation.${page}`) });
      }
      case 'github': {
        if (argument) { const field = byId('githubRepoUrl'); if (field) field.value = argument; }
        setPage('developer');
        const result = await inspectGithub(argument);
        return result ? t('tools.terminalGithubDone', { repo: result.fullName, branch: result.branch }) : t('tools.terminalGithubFailed');
      }
      case 'clear': {
        byId('terminalOutput')?.replaceChildren();
        const welcome = byId('terminalWelcome');
        if (welcome) welcome.hidden = false;
        return t('tools.terminalCleared');
      }
      default: return t('tools.terminalUnknown');
    }
  }

  function bindTerminal() {
    const form = byId('terminalForm');
    const input = byId('terminalInput');
    if (!form || !input) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const command = input.value.trim();
      if (!command) return;
      input.value = '';
      const runButton = byId('terminalRunButton');
      if (runButton) runButton.disabled = true;
      terminalAppend(command, t('tools.terminalRunning'), 'busy');
      try {
        const result = await runTerminalCommand(command);
        const row = byId('terminalOutput')?.lastElementChild;
        if (row?.querySelector('pre')) row.querySelector('pre').textContent = result;
      } catch (error) {
        const row = byId('terminalOutput')?.lastElementChild;
        if (row?.querySelector('pre')) row.querySelector('pre').textContent = t('tools.terminalCommandError');
      } finally {
        if (runButton) runButton.disabled = false;
        input.focus();
      }
    });
    document.querySelectorAll('[data-terminal-command]').forEach((button) => {
      button.addEventListener('click', () => {
        input.value = button.dataset.terminalCommand || '';
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
    });
  }

  function bindNavigation() {
    document.querySelector('.brand')?.addEventListener('click', (event) => {
      event.preventDefault();
      setPage('overview');
      window.scrollTo({ top: 0, behavior: settings.reduceMotion ? 'auto' : 'smooth' });
    });
    document.querySelectorAll('[data-page-target]').forEach((button) => {
      button.addEventListener('click', () => setPage(button.dataset.pageTarget));
    });
    const jumps = {
      catalogDashboardButton: 'world', physicsDashboardButton: 'world', lodDashboardButton: 'project', logsDashboardButton: 'project',
      briefModuleButton: 'project', gridModuleButton: 'world', inspectorModuleButton: 'world',
      lodModuleButton: 'project', bridgeModuleButton: 'project', builderModuleButton: 'project', creationModuleButton: 'create',
    };
    Object.entries(jumps).forEach(([id, page]) => byId(id)?.addEventListener('click', () => setPage(page), true));
    document.querySelectorAll('[data-page-target]').forEach((button) => {
      button.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const tabs = [...document.querySelectorAll('[data-page-target]')];
        const current = tabs.indexOf(button);
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        const next = tabs[(current + delta + tabs.length) % tabs.length];
        next?.focus();
        if (next) setPage(next.dataset.pageTarget);
      });
    });
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPage('developer');
        byId('terminalInput')?.focus();
      }
    });
  }

  function bindSettings() {
    byId('settingsForm')?.addEventListener('submit', (event) => { event.preventDefault(); void saveSettings(); });
    byId('settingsResetButton')?.addEventListener('click', () => { void resetSettings(); });
  }

  function bindGithub() {
    setGithubStatus(t('tools.githubIdle'));
    byId('githubForm')?.addEventListener('submit', (event) => { event.preventDefault(); void inspectGithub(); });
    byId('githubUseButton')?.addEventListener('click', () => { void saveGithubIntegration(); });
  }

  function bindInstallPrompt() {
    const button = byId('pwaInstallButton');
    const status = byId('pwaStatus');
    if (status) status.textContent = t('shell.pwaChecking');
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event;
      if (status) status.textContent = t('shell.pwaInstallAvailable');
      if (button) button.disabled = false;
    });
    window.addEventListener('appinstalled', () => {
      installPrompt = null;
      if (status) status.textContent = t('shell.pwaInstalled');
    });
    button?.addEventListener('click', async () => {
      if (!installPrompt) {
        if (status) status.textContent = t('shell.pwaManualInstall');
        return;
      }
      try {
        const prompt = installPrompt;
        installPrompt = null;
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (status) status.textContent = t(choice?.outcome === 'accepted' ? 'shell.pwaInstalled' : 'shell.pwaDismissed');
      } catch (error) {
        if (status) status.textContent = t('shell.pwaUnavailable');
      }
    });
  }

  async function registerOfflineShell() {
    const status = byId('pwaStatus');
    if (!('serviceWorker' in navigator)) {
      if (status) status.textContent = t('shell.pwaUnavailable');
      return;
    }
    try {
      await navigator.serviceWorker.register('./service-worker.js');
      await navigator.serviceWorker.ready;
      if (status && !installPrompt) status.textContent = t('shell.pwaOfflineReady');
    } catch (error) {
      if (status) status.textContent = t('shell.pwaUnavailable');
    }
  }

  function bind() {
    bindNavigation();
    bindSettings();
    bindGithub();
    bindTerminal();
    bindInstallPrompt();
    bindSourceBundle();
    createWorkspaceAudit({ t }).bind();
    const settingsStatus = byId('settingsStatus');
    if (settingsStatus) settingsStatus.textContent = t('shell.storageChecking');
    void loadSettings();
    void registerOfflineShell();
  }

  return { bind, setPage, downloadBundle, inspectGithub, getActivePage: () => activePage };
}
