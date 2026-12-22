const PAGE_KEYS = ['overview', 'project', 'create', 'character', 'realCharacter', 'lifeBuilder', 'meshy', 'studio', 'lab', 'portal', 'tripo', 'world', 'runtime', 'developer', 'settings'];

const WORKFLOW_CONTROLS = [
  { key: 'audit.check.project', ids: ['briefForm', 'fileList', 'previewContent', 'bundleButton', 'sourceBundleButton', 'studioImportFilesButton', 'studioImportFolderButton', 'studioBuilderForm', 'studioCanvas', 'studioGenerateButton', 'studioAddButton', 'connectButton', 'syncButton', 'unityButton', 'godotButton'] },
  { key: 'audit.check.creation', ids: ['creationPromptForm', 'creationPrompt', 'creationProvider', 'creationContext', 'creationCanvas', 'creationBriefForm', 'creationContractDetail'] },
  { key: 'audit.check.character', ids: ['characterCanvas', 'characterSkinColor', 'characterHead', 'characterChest', 'characterArms', 'characterLegs', 'characterHairStyle', 'characterTopStyle', 'characterSwayButton', 'characterRandomizeButton', 'characterSaveButton', 'characterLoadButton'] },
  { key: 'audit.check.realCharacter', ids: ['realCharacterCanvas', 'realCharacterImportForm', 'realCharacterModelFile', 'realCharacterDependencies', 'realCharacterImportButton', 'realCharacterFocus', 'realCharacterScreenshot', 'realCharacterExportSettings', 'realCharacterExposure', 'realCharacterClip', 'realCharacterPlay', 'realCharacterTurntable'] },
  { key: 'audit.check.lifeBuilder', ids: ['lifeBuilderCanvas', 'lifeBuilderForm', 'lifeBuilderFileInput', 'lifeBuilderImageList', 'lifeBuilderMode', 'lifeBuilderModel', 'lifeBuilderQuality', 'lifeBuilderTextureModel', 'lifeBuilderPrompt', 'lifeBuilderPbr', 'lifeBuilderEnhance', 'lifeBuilderGenerate', 'lifeBuilderStatus', 'lifeBuilderJobsList', 'lifeBuilderRefresh'] },
  { key: 'audit.check.meshyDashboard', ids: ['meshyDashboardForm', 'meshyDashboardWorkflow', 'meshyDashboardModel', 'meshyDashboardTextureModel', 'meshyDashboardPrompt', 'meshyDashboardImage', 'meshyDashboardGenerate', 'meshyDashboardStatus', 'meshyJobsList', 'meshyRefreshJobs'] },
  { key: 'audit.check.studioDashboard', ids: ['studioDiscoverGrid', 'studioCreateForm', 'studioCreatePrompt', 'studioAnimateForm', 'studioPrintForm', 'studioAssetsGrid', 'studioExportLibrary', 'studioImportLibrary', 'studioInstallButton'] },
  { key: 'audit.check.lab', ids: ['labSettingsForm', 'labCanvas', 'labView', 'labClip', 'labPlayButton', 'labSkeletonButton', 'labPrompt', 'labPrintButton', 'labDownloadKitButton', 'labFileList'] },
  { key: 'audit.check.portal', ids: ['hudContainer', 'vortexCanvas', 'portalForm', 'portalBrain', 'portalFireBtn', 'portalVideoInput', 'portalAnimCanvas', 'portalMotionSelect', 'portalGlbInput', 'portalTimelineNext', 'portalCharKitBtn', 'portalNpcCanvas', 'portalNpcForm', 'portalNpcGlbInput', 'portalConvertBtn', 'portalBlueprintBtn', 'portalMatrixTitle'] },
  { key: 'audit.check.tripo', ids: ['tripoConnectionForm', 'tripoEndpoint', 'tripoConnectButton', 'tripoDisconnectButton', 'tripoPingButton', 'tripoTransferForm', 'tripoModelFile', 'tripoSendButton', 'tripoEngineList', 'tripoDownloadEngineButton', 'tripoLog', 'tripoSourceSelect', 'tripoDownloadBundleButton', 'tripoContentTitle', 'tripoHistoryList'] },
  { key: 'audit.check.world', ids: ['sceneGrid', 'sceneAssetSelect', 'placementList', 'assetCatalog', 'inspectorSelect', 'wfcGenerateButton', 'regenerateSceneButton', 'downloadSceneButton'] },
  { key: 'audit.check.runtime', ids: ['runtimeCanvas', 'runtimeExportButton', 'graphicsAAMode', 'graphicsSsaoToggle', 'graphicsResetHistoryButton'] },
  { key: 'audit.check.developer', ids: ['githubForm', 'githubInspectButton', 'terminalForm', 'terminalRunButton'] },
  { key: 'audit.check.settings', ids: ['settingsForm', 'settingsSaveButton', 'settingsResetButton', 'pwaInstallButton', 'pwaStatus', 'publishTab', 'publishForm', 'publishUploadButton', 'publishAuditButton', 'publishIncludeProject', 'publishProjectFolder', 'publishToken', 'publishStatus', 'publishAuditReport'] },
];

export function createWorkspaceAudit({ t }) {
  const translate = (key, values) => {
    try { return t?.(key, values) ?? key; } catch (error) { return key; }
  };
  const byId = (id) => document.getElementById(id);

  function renderResult(result) {
    const item = document.createElement('li');
    item.className = 'workspace-audit-result';
    item.dataset.state = result.state;
    const state = document.createElement('span');
    state.className = 'workspace-audit-state';
    state.textContent = translate(`audit.state.${result.state}`);
    const copy = document.createElement('span');
    copy.className = 'workspace-audit-copy';
    const title = document.createElement('strong');
    title.textContent = translate(result.label);
    const detail = document.createElement('small');
    detail.textContent = translate(result.detail, result.values);
    copy.append(title, detail);
    item.append(state, copy);
    return item;
  }

  function run() {
    const button = byId('runWorkspaceAuditButton');
    const panel = byId('workspaceAuditPanel');
    const summary = byId('workspaceAuditSummary');
    const resultsList = byId('workspaceAuditResults');
    if (!button || !panel || !summary || !resultsList) return;

    button.disabled = true;
    panel.hidden = false;
    summary.textContent = translate('audit.summary.running');
    resultsList.replaceChildren();
    const results = [];
    const add = (label, state, detail, values = {}) => results.push({ label, state, detail, values });

    const tabs = [...document.querySelectorAll('[data-page-target]')];
    const targetNames = tabs.map((tab) => tab.dataset.pageTarget);
    const missingRoutes = PAGE_KEYS.filter((page) => !targetNames.includes(page) || !document.querySelector(`[data-app-page="${page}"]`));
    const duplicateRoutes = PAGE_KEYS.filter((page) => targetNames.filter((name) => name === page).length !== 1);
    const routeIssues = missingRoutes.length + duplicateRoutes.length;
    add('audit.check.navigation', routeIssues ? 'fail' : 'pass', routeIssues ? 'audit.detail.navigationFail' : 'audit.detail.navigationPass', { count: routeIssues, total: PAGE_KEYS.length });

    const heroCount = document.querySelectorAll('.hero-card').length;
    const moduleCount = document.querySelectorAll('.module-card').length;
    const dashboardOk = heroCount === 5 && moduleCount >= 7 && Boolean(byId('runWorkspaceAuditButton'));
    add('audit.check.dashboard', dashboardOk ? 'pass' : 'fail', dashboardOk ? 'audit.detail.dashboardPass' : 'audit.detail.dashboardFail', { heroes: heroCount, modules: moduleCount });

    WORKFLOW_CONTROLS.forEach(({ key, ids }) => {
      const missing = ids.filter((id) => !byId(id));
      add(key, missing.length ? 'fail' : 'pass', missing.length ? 'audit.detail.controlsMissing' : 'audit.detail.controlsPass', { count: ids.length, missing: missing.join(', ') });
    });

    const portalRoot = document.querySelector('[data-app-page="portal"]');
    const portalTabs = [...(portalRoot?.querySelectorAll('[data-portal-tab]') || [])];
    const portalViews = new Set(portalTabs.map((tab) => tab.dataset.portalTab));
    const portalViewsOk = ['live', 'character', 'tools'].every((view) => portalViews.has(view) && portalRoot.querySelectorAll(`[data-portal-view="${view}"]`).length > 0) && portalTabs.every((tab) => tab.hasAttribute('aria-pressed'));
    add('audit.check.portalViews', portalViewsOk ? 'pass' : 'fail', portalViewsOk ? 'audit.detail.portalViewsPass' : 'audit.detail.portalViewsFail', { count: portalTabs.length });

    const runtimeTabs = [...document.querySelectorAll('.runtime-tab')];
    const runtimeViews = new Set(runtimeTabs.map((tab) => tab.dataset.tab));
    const missingViews = ['asset', 'wfc', 'runtime'].filter((view) => !runtimeViews.has(view));
    const runtimeTabsOk = runtimeTabs.length === 3 && missingViews.length === 0 && runtimeTabs.every((tab) => tab.getAttribute('role') === 'tab');
    add('audit.check.runtimeTabs', runtimeTabsOk ? 'pass' : 'fail', runtimeTabsOk ? 'audit.detail.runtimeTabsPass' : 'audit.detail.runtimeTabsFail', { count: runtimeTabs.length });

    const fileCount = document.querySelectorAll('#fileList .file-item').length;
    add('audit.check.generated', fileCount ? 'pass' : 'warn', fileCount ? 'audit.detail.generatedPass' : 'audit.detail.generatedEmpty', { count: fileCount });

    const idCounts = new Map();
    document.querySelectorAll('[id]').forEach((element) => idCounts.set(element.id, (idCounts.get(element.id) || 0) + 1));
    const duplicateIds = [...idCounts.values()].filter((count) => count > 1).length;
    add('audit.check.uniqueIds', duplicateIds ? 'fail' : 'pass', duplicateIds ? 'audit.detail.idsFail' : 'audit.detail.idsPass', { count: duplicateIds, total: idCounts.size });

    const translationApi = window.miniappI18n?.t;
    if (typeof translationApi !== 'function') {
      add('audit.check.localization', 'warn', 'audit.detail.localizationUnavailable');
    } else {
      const markers = [...document.querySelectorAll('[data-i18n], [data-i18n-placeholder], [data-i18n-title], [data-i18n-alt], [data-i18n-aria-label]')];
      const keys = markers.flatMap((element) => ['data-i18n', 'data-i18n-placeholder', 'data-i18n-title', 'data-i18n-alt', 'data-i18n-aria-label'].map((name) => element.getAttribute(name)).filter(Boolean));
      const missingKeys = keys.filter((key) => {
        try { const value = translationApi.call(window.miniappI18n, key); return typeof value !== 'string' || value === key; } catch (error) { return true; }
      });
      add('audit.check.localization', missingKeys.length ? 'fail' : 'pass', missingKeys.length ? 'audit.detail.localizationFail' : 'audit.detail.localizationPass', { count: missingKeys.length, total: keys.length });
    }

    const ready = document.documentElement.dataset.sovereignReady === 'true';
    add('audit.check.boot', ready ? 'pass' : 'warn', ready ? 'audit.detail.bootPass' : 'audit.detail.bootPending');
    const bridgeOnline = byId('bridgeStatus')?.classList.contains('online') || false;
    add('audit.check.bridge', bridgeOnline ? 'pass' : 'warn', bridgeOnline ? 'audit.detail.bridgeOnline' : 'audit.detail.bridgeOffline');

    results.forEach((result) => resultsList.append(renderResult(result)));
    const passed = results.filter((result) => result.state === 'pass').length;
    const attention = results.length - passed;
    summary.textContent = translate(attention ? 'audit.summary.attention' : 'audit.summary.passed', { passed, attention, total: results.length });
    button.disabled = false;
  }

  function bind() {
    byId('runWorkspaceAuditButton')?.addEventListener('click', run);
  }

  return { bind, run };
}
