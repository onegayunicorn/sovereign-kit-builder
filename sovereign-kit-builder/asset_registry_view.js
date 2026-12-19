export function createAssetRegistryView({ assets, getAsset, getSelected, setSelected, t }) {
  const byId = (id) => document.getElementById(id);

  function updateLodMetrics() {
    const asset = getAsset(getSelected());
    const ratios = [1, 0.4, asset.lod || 0.15];
    ['lod0Count', 'lod1Count', 'lod2Count'].forEach((id, index) => {
      const element = byId(id);
      if (element) element.textContent = `${Math.max(1, Math.round(asset.tris * ratios[index])).toLocaleString()} tris`;
    });
  }

  function selectAsset(id) {
    const asset = getAsset(id);
    setSelected(asset.id);
    const inspector = byId('inspectorSelect');
    if (inspector) inspector.value = asset.id;
    byId('inspectorTris').textContent = asset.tris.toLocaleString();
    byId('inspectorVerts').textContent = asset.verts.toLocaleString();
    byId('inspectorCollider').textContent = asset.collider;
    byId('inspectorMass').textContent = `${asset.mass} kg`;
    byId('canvasEmpty').hidden = true;
    const sceneSelect = byId('sceneAssetSelect');
    if (sceneSelect) sceneSelect.value = asset.id;
    updateLodMetrics();
    document.querySelectorAll('.asset-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.asset === asset.id);
    });
  }

  function renderCatalog() {
    const catalog = byId('assetCatalog');
    if (!catalog) return;
    catalog.replaceChildren();
    assets.forEach((asset, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `asset-card${asset.id === getSelected() ? ' selected' : ''}`;
      card.dataset.asset = asset.id;
      const symbol = document.createElement('span');
      symbol.className = 'asset-symbol';
      symbol.textContent = ['▦', '⌂', '◇', '◈'][index % 4];
      const copy = document.createElement('span');
      const title = document.createElement('strong');
      title.textContent = asset.id.replaceAll('_', ' ');
      const meta = document.createElement('small');
      meta.textContent = t(asset.labelKey);
      copy.append(title, meta);
      card.append(symbol, copy);
      card.addEventListener('click', () => selectAsset(asset.id));
      catalog.append(card);
    });
  }

  function populateInspector() {
    const select = byId('inspectorSelect');
    if (!select) return;
    select.replaceChildren();
    assets.forEach((asset) => {
      const option = document.createElement('option');
      option.value = asset.id;
      option.textContent = asset.id.replaceAll('_', ' ');
      select.append(option);
    });
    select.value = getSelected();
    select.onchange = () => selectAsset(select.value);
    selectAsset(getSelected());
  }

  return { renderCatalog, populateInspector, selectAsset };
}
