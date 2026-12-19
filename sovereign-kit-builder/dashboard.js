export function createDashboard({ t, getAssets, getAsset, getScene, getDraft, actions }) {
  let targetEngine = 'unity';

  const byId = (id) => document.getElementById(id);
  const text = (id, value) => {
    const node = byId(id);
    if (node) node.textContent = value;
  };
  const scrollTo = (id) => {
    const node = byId(id);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const notify = (key) => actions.notify(t(key));

  function refresh(bridgeState = 'offline') {
    const assets = getAssets();
    const scene = getScene();
    const draft = getDraft();
    const totalTris = assets.reduce((sum, asset) => sum + asset.tris, 0);
    const staticNodes = scene.filter((node) => getAsset(node.assetId).mass === 0).length;
    const dynamicNodes = Math.max(0, scene.length - staticNodes);
    const staticPercent = scene.length ? Math.round((staticNodes / scene.length) * 100) : 0;
    const sceneName = (byId('sceneName')?.value.trim() || 'Sector_04_Maintenance_Bay').replace('Sector_04_Maintenance_Bay', 'Sector_04');
    const gridSize = Number(byId('gridSize')?.value) || 2;
    const path = byId('projectPath')?.value.trim() || `./GameAssets_${draft.theme}`;

    text('heroEngineTarget', t(targetEngine === 'godot' ? 'dashboard.engine.godotValue' : 'dashboard.engine.unityValue'));
    text('heroAssetCount', `${assets.length} ${t('dashboard.integrity.assetsWord')}`);
    text('heroTriangleCount', `${(totalTris / 1000).toFixed(1)}k ${t('dashboard.integrity.trisWord')}`);
    text('heroNodeCount', `${scene.length} ${t('dashboard.scene.nodesWord')}`);
    text('heroGridSize', `${gridSize.toFixed(1)}m ${t('dashboard.scene.snapWord')}`);
    text('heroSceneName', sceneName);
    text('heroSceneMix', `${staticPercent}% / ${100 - staticPercent}%`);
    text('heroBridgeDirectory', path.length > 21 ? `${path.slice(0, 21)}…` : path);
    text('heroPendingWrites', '0');

    const bridgeDot = byId('heroBridgeStatus');
    const bridgeLabel = byId('heroBridgeLabel');
    const bridgePing = byId('heroBridgePing');
    if (bridgeDot) bridgeDot.className = `status-dot ${bridgeState}`;
    if (bridgeLabel) bridgeLabel.textContent = t(bridgeState === 'online' ? 'dashboard.bridge.connected' : 'dashboard.bridge.offline');
    if (bridgePing) bridgePing.textContent = bridgeState === 'online' ? '2ms' : '—';

    const pulse = byId('dashboardPulse');
    if (pulse) pulse.classList.toggle('warning', bridgeState !== 'online');
  }

  function bind() {
    const engineSelect = byId('targetEngineSelect');
    engineSelect?.addEventListener('change', () => {
      targetEngine = engineSelect.value === 'godot' ? 'godot' : 'unity';
      refresh(actions.getBridgeState?.() || 'offline');
      notify('toast.targetChanged');
    });

    byId('syncTargetsButton')?.addEventListener('click', () => actions.syncTargets?.());
    byId('catalogDashboardButton')?.addEventListener('click', () => scrollTo('assetCatalog'));
    byId('physicsDashboardButton')?.addEventListener('click', () => scrollTo('inspectorTitle'));

    byId('clearDashboardButton')?.addEventListener('click', actions.clearScene);
    byId('rotateDashboardButton')?.addEventListener('click', actions.rotateScene);
    byId('autofillDashboardButton')?.addEventListener('click', actions.autoFillGround);
    byId('exportLayoutDashboardButton')?.addEventListener('click', actions.downloadSceneRecipe);

    byId('resyncDashboardButton')?.addEventListener('click', actions.syncProject);
    byId('diagnosticsDashboardButton')?.addEventListener('click', actions.testBridge);
    byId('logsDashboardButton')?.addEventListener('click', () => scrollTo('executionTitle'));

    byId('lodDashboardButton')?.addEventListener('click', actions.openLodFile);
    byId('buildDashboardButton')?.addEventListener('click', () => actions.executeBuild(targetEngine));

    byId('briefModuleButton')?.addEventListener('click', () => scrollTo('briefForm'));
    byId('gridModuleButton')?.addEventListener('click', () => scrollTo('phase5Title'));
    byId('inspectorModuleButton')?.addEventListener('click', () => scrollTo('inspectorTitle'));
    byId('lodModuleButton')?.addEventListener('click', actions.openLodFile);
    byId('bridgeModuleButton')?.addEventListener('click', () => scrollTo('executionTitle'));
    byId('builderModuleButton')?.addEventListener('click', () => actions.executeBuild(targetEngine));

    ['unityFormatToggle', 'godotFormatToggle'].forEach((id) => {
      byId(id)?.addEventListener('change', () => {
        actions.syncFormats?.();
        notify('toast.formatUpdated');
      });
    });

    document.addEventListener('keydown', (event) => {
      const tag = document.activeElement?.tagName;
      if (event.key.toLowerCase() === 'r' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
        event.preventDefault();
        actions.rotateScene();
      }
    });
  }

  return {
    bind,
    refresh,
    getTargetEngine: () => targetEngine,
  };
}
