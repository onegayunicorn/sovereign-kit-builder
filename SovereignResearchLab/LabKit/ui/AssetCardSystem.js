/**
 * AssetCardSystem — DOM cards for generated 3D assets with stats and
 * actions (download / slice / skeleton). Rendering is delegated to the
 * host app; this module owns card markup and events only, so it stays
 * framework-free and escapes all asset text before insertion.
 */
export class AssetCardSystem {
  constructor(container, handlers = {}) {
    this.container = container;
    this.handlers = handlers;
    this.cards = new Map();
  }

  createCard(asset) {
    const card = document.createElement('article');
    card.className = 'asset-card';
    card.dataset.assetId = asset.id;
    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = asset.name;
    const badge = document.createElement('span');
    badge.className = 'card-badge';
    badge.textContent = asset.type || '3D Asset';
    const stats = document.createElement('div');
    stats.className = 'card-stats';
    const rows = [
      ['Polys', Number(asset.polys || 0).toLocaleString()],
      ['Size', asset.sizeMB ? asset.sizeMB.toFixed(2) + ' MB' : '-'],
      ['Rig', asset.rigged ? 'BIPED READY' : 'STATIC'],
    ];
    rows.forEach(([label, value]) => {
      const item = document.createElement('div'); item.className = 'stat-item';
      const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label;
      const v = document.createElement('span'); v.className = 'val'; v.textContent = value;
      item.append(l, v); stats.append(item);
    });
    const actions = document.createElement('div'); actions.className = 'card-actions';
    [['download','Download'],['slice','Slice G-code'],['skeleton','Toggle skeleton']].forEach(([action, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn-action'; btn.textContent = label;
      btn.addEventListener('click', () => this.handlers[action]?.(asset));
      actions.append(btn);
    });
    card.append(badge, title, stats, actions);
    this.container.append(card);
    this.cards.set(asset.id, card);
    return card;
  }
}
