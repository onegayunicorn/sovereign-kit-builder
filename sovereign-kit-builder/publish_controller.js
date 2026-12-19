import { DEFAULT_REPOSITORY, GithubPublisher, normalizeDestination, parsePublishRepository } from './github_publisher.js';

export function createPublishController({ t, notify }) {
  const byId = (id) => document.getElementById(id);
  let busy = false;
  let lastPublication = null;

  function status(message, state = '') {
    const node = byId('publishStatus');
    if (!node) return;
    node.textContent = message;
    node.dataset.state = state;
  }

  function setStep(name, state, message) {
    const item = document.querySelector(`[data-publish-step="${name}"]`);
    if (!item) return;
    item.dataset.state = state;
    const label = item.querySelector('[data-publish-step-status]');
    if (label) label.textContent = message;
  }

  function resetSteps() {
    ['access', 'files', 'commit', 'pages'].forEach((name) => setStep(name, 'idle', t('publish.stepIdle')));
  }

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
    ['publishRepoUrl', 'publishBranch', 'publishFolder', 'publishToken', 'publishConfirm'].forEach((id) => { const field = byId(id); if (field) field.disabled = value; });
    const refresh = byId('publishRefreshButton');
    if (refresh) refresh.disabled = value;
  }

  function showResult(repository, commit) {
    const result = byId('publishResult');
    if (result) result.hidden = false;
    const values = { publishResultRepo: `${repository.owner}/${repository.repo}`, publishResultFiles: String(commit.count), publishResultCommit: commit.sha.slice(0, 12) };
    Object.entries(values).forEach(([id, value]) => { const node = byId(id); if (node) node.textContent = value; });
    const links = {
      publishOpenCommit: commit.url,
      publishOpenActions: `${repository.url}/actions`,
    };
    Object.entries(links).forEach(([id, href]) => { const link = byId(id); if (link) { link.href = href; link.hidden = false; } });
  }

  function showSite(repository, site) {
    const link = byId('publishOpenSite');
    const note = byId('publishSiteNote');
    if (!site) {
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
    if (error.message === 'invalidRepository') return t('publish.invalidRepository');
    if (error.message === 'invalidBranch') return t('publish.invalidBranch');
    if (error.message === 'invalidPath') return t('publish.invalidPath');
    if (error.message === 'tokenRequired') return t('publish.tokenRequired');
    if (error.message === 'network') return t('publish.network');
    if (error.message.startsWith('source:')) return t('publish.sourceError', { path: error.message.slice(7) });
    if (error.status === 401) return t('publish.unauthorized');
    if (error.status === 403 || error.status === 404) return t('publish.permission');
    if (error.status === 409) return t('publish.conflict');
    if (error.status === 422) return t('publish.validation', { detail: error.githubMessage || t('publish.checkFields') });
    return t('publish.failed', { detail: error.githubMessage || error.message || t('publish.unknown') });
  }

  function renderDeployment(repository, commit, run, site, pagesStatus, warning = '') {
    showSite(repository, site);
    if (run?.html_url) { const link = byId('publishOpenActions'); if (link) link.href = run.html_url; }
    const deployed = (run?.head_sha === commit.sha && run?.conclusion === 'success') || pagesStatus === 'succeed';
    const deploymentFailed = (run?.head_sha === commit.sha && ['failure', 'cancelled', 'timed_out'].includes(run?.conclusion)) || ['failed', 'error'].includes(pagesStatus);
    const message = warning
      ? t('publish.uploadedPagesWarning', { count: commit.count, warning })
      : deploymentFailed ? t('publish.deploymentFailed', { count: commit.count, state: run?.conclusion || pagesStatus })
      : deployed ? t('publish.deployed', { count: commit.count }) : t('publish.uploadedPending', { count: commit.count });
    status(message, warning || deploymentFailed ? 'error' : deployed ? 'success' : 'busy');
    const refresh = byId('publishRefreshButton');
    if (refresh) refresh.hidden = false;
  }

  async function refreshDeployment() {
    if (busy || !lastPublication) return;
    const tokenField = byId('publishToken');
    if (!tokenField?.value.trim()) {
      status(t('publish.refreshTokenRequired'), 'error');
      tokenField?.focus();
      return;
    }
    setBusy(true);
    status(t('publish.refreshing'), 'busy');
    const publisher = new GithubPublisher(tokenField.value);
    try {
      const { repository, commit } = lastPublication;
      const [run, site, pagesStatus] = await Promise.all([
        publisher.findRun(repository, commit.sha),
        publisher.pagesSite(repository),
        publisher.deploymentStatus(repository, commit.sha),
      ]);
      renderDeployment(repository, commit, run, site, pagesStatus);
    } catch (error) {
      status(errorMessage(error), 'error');
    } finally {
      publisher.token = '';
      if (tokenField) tokenField.value = '';
      setBusy(false);
    }
  }

  async function publish(event) {
    event.preventDefault();
    if (busy) return;
    const tokenField = byId('publishToken');
    const token = tokenField?.value.trim() || '';
    let repository;
    let destination;
    try {
      repository = parsePublishRepository(byId('publishRepoUrl')?.value || DEFAULT_REPOSITORY);
      destination = normalizeDestination(byId('publishFolder')?.value);
      if (!byId('publishConfirm')?.checked) throw new Error('confirmationRequired');
    } catch (error) {
      status(error.message === 'confirmationRequired' ? t('publish.confirmRequired') : errorMessage(error), 'error');
      return;
    }
    setBusy(true);
    resetSteps();
    const result = byId('publishResult');
    if (result) result.hidden = true;
    ['publishOpenCommit', 'publishOpenActions', 'publishOpenSite'].forEach((id) => { const link = byId(id); if (link) link.hidden = true; });
    const note = byId('publishSiteNote'); if (note) note.hidden = true;
    let publisher;
    let commit;
    lastPublication = null;
    const refreshButton = byId('publishRefreshButton'); if (refreshButton) refreshButton.hidden = true;
    try {
      publisher = new GithubPublisher(token);
      setStep('access', 'busy', t('publish.stepBusy'));
      status(t('publish.checkingAccess'), 'busy');
      const context = await publisher.inspect(repository, byId('publishBranch')?.value || 'main');
      const branchField = byId('publishBranch'); if (branchField) branchField.value = context.branch;
      setStep('access', 'done', t('publish.accessDone', { branch: context.branch }));
      let site = null;
      let pagesWarning = '';
      try {
        site = await publisher.configurePages(repository);
      } catch (error) {
        pagesWarning = errorMessage(error);
      }
      setStep('files', 'busy', t('publish.stepBusy'));
      status(t('publish.readingFiles'), 'busy');
      const sources = await publisher.loadSources((count, total) => setStep('files', 'busy', t('publish.filesProgress', { count, total })));
      setStep('files', 'done', t('publish.filesDone', { count: sources.length }));
      setStep('commit', 'busy', t('publish.stepBusy'));
      status(t('publish.committing', { count: sources.length + 2 }), 'busy');
      commit = await publisher.commitSources(repository, context, sources, destination);
      setStep('commit', 'done', t('publish.commitDone', { sha: commit.sha.slice(0, 8) }));
      showResult(repository, commit);
      tokenField.value = '';
      setStep('pages', 'busy', t('publish.stepBusy'));
      status(t('publish.configuringPages'), 'busy');
      if (!pagesWarning) {
        setStep('pages', 'done', t('publish.pagesConfigured'));
      } else {
        setStep('pages', 'warning', t('publish.pagesNeedsSetup'));
      }
      let run = null;
      let pagesStatus = null;
      try {
        [run, pagesStatus] = await Promise.all([publisher.waitForRun(repository, commit.sha), publisher.deploymentStatus(repository, commit.sha)]);
      } catch (error) { pagesWarning = pagesWarning || errorMessage(error); }
      lastPublication = { repository, commit };
      renderDeployment(repository, commit, run, site, pagesStatus, pagesWarning);
      const failed = pagesStatus === 'failed' || pagesStatus === 'error' || (run?.head_sha === commit.sha && ['failure', 'cancelled', 'timed_out'].includes(run?.conclusion));
      notify(t(pagesWarning || failed ? 'publish.uploadedWarningToast' : 'publish.uploadedToast', { count: commit.count }));
    } catch (error) {
      const failedStep = ['access', 'files', 'commit', 'pages'].find((name) => document.querySelector(`[data-publish-step="${name}"]`)?.dataset.state === 'busy');
      if (failedStep) setStep(failedStep, 'error', t('publish.stepFailed'));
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
    byId('publishClearTokenButton')?.addEventListener('click', () => {
      const field = byId('publishToken');
      if (field) { field.value = ''; field.focus(); }
      status(t('publish.tokenCleared'));
    });
    byId('publishRepoUrl')?.addEventListener('change', () => { const field = byId('publishRepoUrl'); if (field && !field.value.trim()) field.value = DEFAULT_REPOSITORY; });
  }

  return { bind, selectTab };
}
