import { DEFAULT_REPOSITORY, GithubPublisher, normalizeDestination, parsePublishRepository } from './github_publisher.js';
import { fetchAppSources, sourceReport } from './app_source.js';

export function createPublishController({ t, notify, getFiles = () => [] }) {
  const byId = (id) => document.getElementById(id);
  let busy = false;
  let lastPublication = null;

  const status = (message, state = '') => {
    const node = byId('publishStatus');
    if (!node) return;
    node.textContent = message;
    node.dataset.state = state;
  };

  function report(value) {
    const node = byId('publishAuditReport');
    if (!node) return;
    node.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    node.hidden = false;
  }

  function setStep(name, state, message) {
    const item = document.querySelector(`[data-publish-step="${name}"]`);
    if (!item) return;
    item.dataset.state = state;
    const label = item.querySelector('[data-publish-step-status]');
    if (label) label.textContent = message;
  }

  const resetSteps = () => ['access', 'files', 'commit', 'pages'].forEach((name) => setStep(name, 'idle', t('publish.stepIdle')));

  function selectTab(name, focus = false) {
    document.querySelectorAll('[data-settings-tab]').forEach((button) => {
      const active = button.dataset.settingsTab === name;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      if (active && focus) button.focus();
    });
    document.querySelectorAll('[data-settings-panel]').forEach((panel) => { panel.hidden = panel.dataset.settingsPanel !== name; });
  }

  function bindTabs() {
    const tabs = [...document.querySelectorAll('[data-settings-tab]')];
    tabs.forEach((button, index) => {
      button.addEventListener('click', () => selectTab(button.dataset.settingsTab));
      button.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        let next = index;
        if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        selectTab(tabs[next].dataset.settingsTab, true);
      });
    });
  }

  function setBusy(value) {
    busy = value;
    const button = byId('publishUploadButton');
    if (button) {
      button.disabled = value;
      button.setAttribute('aria-busy', String(value));
      const label = button.querySelector('[data-publish-button-label]');
      const staticLabel = button.querySelector('[data-publish-static-label]');
      if (label) { label.textContent = t(value ? 'publish.uploading' : 'publish.upload'); label.hidden = !value; }
      if (staticLabel) staticLabel.hidden = value;
    }
    ['publishRepoUrl', 'publishBranch', 'publishFolder', 'publishProjectFolder', 'publishToken', 'publishConfirm', 'publishIncludeProject', 'publishAuditButton'].forEach((id) => { const field = byId(id); if (field) field.disabled = value; });
    const refresh = byId('publishRefreshButton');
    if (refresh) refresh.disabled = value;
  }

  function readDestination() {
    const repository = parsePublishRepository(byId('publishRepoUrl')?.value || DEFAULT_REPOSITORY);
    const destination = normalizeDestination(byId('publishFolder')?.value);
    const includeProject = Boolean(byId('publishIncludeProject')?.checked);
    const projectFolder = includeProject ? normalizeDestination(byId('publishProjectFolder')?.value || 'SovereignResearchLab') : '';
    if (includeProject && !projectFolder) throw new Error('invalidPath');
    return { repository, destination, includeProject, projectFolder, branch: byId('publishBranch')?.value || 'main' };
  }

  function showResult(repository, commit) {
    const result = byId('publishResult');
    if (result) result.hidden = false;
    const values = { publishResultRepo: `${repository.owner}/${repository.repo}`, publishResultFiles: String(commit.count), publishResultCommit: commit.sha.slice(0, 12) };
    Object.entries(values).forEach(([id, value]) => { const node = byId(id); if (node) node.textContent = value; });
    [['publishOpenCommit', commit.url], ['publishOpenActions', `${repository.url}/actions`]].forEach(([id, href]) => {
      const link = byId(id); if (link) { link.href = href; link.hidden = false; }
    });
  }

  function showSite(repository, site, enabled) {
    const link = byId('publishOpenSite');
    const note = byId('publishSiteNote');
    if (!site || !enabled) {
      if (link) link.hidden = true;
      if (note) note.hidden = true;
      return;
    }
    const isUserSite = repository.repo.toLowerCase() === `${repository.owner.toLowerCase()}.github.io`;
    const fallback = isUserSite ? `https://${repository.owner.toLowerCase()}.github.io/` : `https://${repository.owner.toLowerCase()}.github.io/${encodeURIComponent(repository.repo)}/`;
    const href = site.html_url || fallback;
    if (link) { link.href = href; link.hidden = false; }
    if (note) { note.textContent = t('publish.sitePendingNote', { url: href }); note.hidden = false; }
  }

  function errorMessage(error) {
    if (!error || typeof error.message !== 'string') return t('publish.failed', { detail: t('publish.unknown') });
    const keys = { invalidRepository: 'publish.invalidRepository', invalidBranch: 'publish.invalidBranch', invalidPath: 'publish.invalidPath', tokenRequired: 'publish.tokenRequired', network: 'publish.network', commitVerification: 'publish.commitVerification', projectTooLarge: 'publish.projectTooLarge' };
    if (keys[error.message]) return t(keys[error.message]);
    if (error.message.startsWith('source:')) {
      if (error.issue === 'previewShell' || error.issue === 'previewFragment' || error.issue === 'previewScript') return t('publish.previewSource');
      return t('publish.sourceError', { path: error.path || error.message.slice(7) });
    }
    if (error.status === 401) return t('publish.unauthorized');
    if (error.status === 403 || error.status === 404) return t('publish.permission');
    if (error.status === 409) return t('publish.conflict');
    if (error.status === 422) return t('publish.validation', { detail: error.githubMessage || t('publish.checkFields') });
    return t('publish.failed', { detail: error.githubMessage || error.message || t('publish.unknown') });
  }

  function deploymentState(commit, run, pagesStatus) {
    if ((run?.head_sha === commit.sha && ['failure', 'cancelled', 'timed_out'].includes(run?.conclusion)) || ['failed', 'error'].includes(pagesStatus)) return 'failed';
    if ((run?.head_sha === commit.sha && run?.conclusion === 'success') || pagesStatus === 'succeed') return 'deployed';
    return 'pending';
  }

  function renderDeployment(repository, commit, run, site, pagesStatus, warning = '') {
    const state = deploymentState(commit, run, pagesStatus);
    showSite(repository, site, !warning && state !== 'failed');
    if (run?.html_url) { const link = byId('publishOpenActions'); if (link) link.href = run.html_url; }
    const message = warning ? t('publish.uploadedPagesWarning', { count: commit.count, warning })
      : state === 'failed' ? t('publish.deploymentFailed', { count: commit.count, state: run?.conclusion || pagesStatus })
      : state === 'deployed' ? t('publish.deployed', { count: commit.count }) : t('publish.uploadedPending', { count: commit.count });
    status(message, warning || state === 'failed' ? 'error' : state === 'deployed' ? 'success' : 'busy');
    const refresh = byId('publishRefreshButton');
    if (refresh) refresh.hidden = false;
    report({ commit: { sha: commit.sha, files: commit.count, verified: commit.verified, missing: commit.missing || [] }, deployment: { state, run: run ? { status: run.status, conclusion: run.conclusion, url: run.html_url } : null, pagesStatus } });
  }

  async function refreshDeployment() {
    if (busy || !lastPublication) return;
    const tokenField = byId('publishToken');
    if (!tokenField?.value.trim()) { status(t('publish.refreshTokenRequired'), 'error'); tokenField?.focus(); return; }
    setBusy(true);
    status(t('publish.refreshing'), 'busy');
    const publisher = new GithubPublisher(tokenField.value);
    try {
      const { repository, commit } = lastPublication;
      const [run, site, pagesStatus] = await Promise.all([publisher.findRun(repository, commit.sha), publisher.pagesSite(repository), publisher.deploymentStatus(repository, commit.sha)]);
      renderDeployment(repository, commit, run, site, pagesStatus);
    } catch (error) { status(errorMessage(error), 'error'); }
    finally { publisher.token = ''; if (tokenField) tokenField.value = ''; setBusy(false); }
  }

  async function audit() {
    if (busy) return;
    let options;
    try { options = readDestination(); } catch (error) { status(errorMessage(error), 'error'); return; }
    const button = byId('publishAuditButton');
    if (button) button.disabled = true;
    status(t('publish.auditRunning'), 'busy');
    try {
      const sources = await fetchAppSources();
      const local = sourceReport(sources, options.destination);
      const token = byId('publishToken')?.value.trim() || '';
      const publisher = new GithubPublisher(token || 'public-audit');
      let remote = null;
      try { remote = await publisher.publicAudit(options.repository, options.branch); }
      catch (error) { remote = { unavailable: errorMessage(error) }; }
      finally { publisher.token = ''; if (token) byId('publishToken').value = ''; }
      const result = { package: local, repository: remote ? { branch: remote.branch, sha: remote.sha, rootIndex: remote.hasRootIndex, rootMain: remote.hasRootMain, workflow: remote.hasWorkflow, truncated: remote.truncated, pagesBuildType: remote.pages?.build_type || null, latestRun: remote.run ? { status: remote.run.status, conclusion: remote.run.conclusion, sha: remote.run.head_sha, url: remote.run.html_url } : null, unavailable: remote.unavailable } : null };
      report(result);
      const failed = remote && (remote.unavailable || (options.destination === '' && (!remote.hasRootIndex || !remote.hasRootMain || !remote.hasWorkflow)) || remote.run?.conclusion === 'failure');
      status(t(failed ? 'publish.auditAttention' : 'publish.auditComplete'), failed ? 'error' : 'success');
    } catch (error) { status(errorMessage(error), 'error'); }
    finally { if (button) button.disabled = false; }
  }

  async function publish(event) {
    event.preventDefault();
    if (busy) return;
    const tokenField = byId('publishToken');
    const token = tokenField?.value.trim() || '';
    let options;
    try {
      options = readDestination();
      if (!byId('publishConfirm')?.checked) throw new Error('confirmationRequired');
    } catch (error) { status(error.message === 'confirmationRequired' ? t('publish.confirmRequired') : errorMessage(error), 'error'); return; }
    setBusy(true);
    resetSteps();
    const result = byId('publishResult'); if (result) result.hidden = true;
    ['publishOpenCommit', 'publishOpenActions', 'publishOpenSite'].forEach((id) => { const link = byId(id); if (link) link.hidden = true; });
    const note = byId('publishSiteNote'); if (note) note.hidden = true;
    const auditReport = byId('publishAuditReport'); if (auditReport) auditReport.hidden = true;
    let publisher;
    let commit;
    let repository = options.repository;
    lastPublication = null;
    const refreshButton = byId('publishRefreshButton'); if (refreshButton) refreshButton.hidden = true;
    try {
      setStep('files', 'busy', t('publish.stepBusy'));
      status(t('publish.readingFiles'), 'busy');
      const sources = await fetchAppSources((count, total) => setStep('files', 'busy', t('publish.filesProgress', { count, total })));
      const projectFiles = options.includeProject ? getFiles().filter((file) => file && typeof file.path === 'string' && !file.path.startsWith('LabKit/')) : [];
      const labFiles = options.includeProject ? getFiles().filter((file) => file?.path?.startsWith('LabKit/')).map((file) => ({ ...file, path: `LabKit/${file.path.slice(7)}` })) : [];
      const generated = [...projectFiles, ...labFiles];
      const seen = new Set();
      const unique = generated.filter((file) => { if (seen.has(file.path)) return false; seen.add(file.path); return true; });
      if (unique.length > 250 || unique.some((file) => (file.size || file.bytes?.length || 0) > 25 * 1024 * 1024)) throw new Error('projectTooLarge');
      setStep('files', 'done', t('publish.filesDone', { count: sources.length + unique.length }));
      report({ package: sourceReport(sources, options.destination), generatedKit: { enabled: options.includeProject, folder: options.projectFolder, files: unique.length } });
      publisher = new GithubPublisher(token);
      setStep('access', 'busy', t('publish.stepBusy'));
      status(t('publish.checkingAccess'), 'busy');
      const context = await publisher.inspect(repository, options.branch);
      byId('publishBranch').value = context.branch;
      setStep('access', 'done', t('publish.accessDone', { branch: context.branch }));
      let site = null;
      let pagesWarning = '';
      try { site = await publisher.configurePages(repository); } catch (error) { pagesWarning = errorMessage(error); }
      setStep('commit', 'busy', t('publish.stepBusy'));
      status(t('publish.committing', { count: sources.length + unique.length + 3 }), 'busy');
      commit = await publisher.commitSources(repository, context, sources, options.destination, unique, options.projectFolder);
      setStep('commit', commit.verified ? 'done' : 'warning', t(commit.verified ? 'publish.commitDone' : 'publish.commitUnverified', { sha: commit.sha.slice(0, 8) }));
      showResult(repository, commit);
      lastPublication = { repository, commit };
      tokenField.value = '';
      setStep('pages', pagesWarning ? 'warning' : 'busy', pagesWarning ? t('publish.pagesNeedsSetup') : t('publish.stepBusy'));
      status(t('publish.configuringPages'), 'busy');
      let run = null;
      let pagesStatus = null;
      try { [run, pagesStatus] = await Promise.all([publisher.waitForRun(repository, commit.sha), publisher.deploymentStatus(repository, commit.sha)]); }
      catch (error) { pagesWarning = pagesWarning || errorMessage(error); }
      if (!pagesWarning && !run) setStep('pages', 'busy', t('publish.pagesConfigured'));
      renderDeployment(repository, commit, run, site, pagesStatus, pagesWarning);
      const state = deploymentState(commit, run, pagesStatus);
      notify(t(pagesWarning || state === 'failed' ? 'publish.uploadedWarningToast' : 'publish.uploadedToast', { count: commit.count }));
    } catch (error) {
      const failedStep = ['access', 'files', 'commit', 'pages'].find((name) => document.querySelector(`[data-publish-step="${name}"]`)?.dataset.state === 'busy');
      if (failedStep) setStep(failedStep, 'error', t('publish.stepFailed'));
      if (error.commitSha && repository) {
        commit = { sha: error.commitSha, count: 0, url: error.commitUrl, verified: false, missing: error.missing || [] };
        showResult(repository, commit);
        lastPublication = { repository, commit };
      }
      status(errorMessage(error), 'error');
      notify(t('publish.failedToast'));
    } finally {
      if (tokenField) tokenField.value = '';
      if (publisher) publisher.token = '';
      setBusy(false);
    }
  }

  function bind() {
    bindTabs();
    resetSteps();
    status(t('publish.idle'));
    byId('publishForm')?.addEventListener('submit', (event) => { void publish(event); });
    byId('publishRefreshButton')?.addEventListener('click', () => { void refreshDeployment(); });
    byId('publishAuditButton')?.addEventListener('click', () => { void audit(); });
    byId('publishClearTokenButton')?.addEventListener('click', () => { const field = byId('publishToken'); if (field) { field.value = ''; field.focus(); } status(t('publish.tokenCleared')); });
    byId('publishRepoUrl')?.addEventListener('change', () => { const field = byId('publishRepoUrl'); if (field && !field.value.trim()) field.value = DEFAULT_REPOSITORY; });
  }

  return { bind, selectTab, audit };
}
