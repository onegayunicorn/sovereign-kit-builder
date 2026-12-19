export function createInspectorAnimator({ getAsset, getSelectedAsset }) {
  let angle = 0;
  function drawShape(ctx, asset, width, height) {
    const centerX = width / 2;
    const centerY = height / 2 + 8;
    const scale = Math.min(width, height) * 0.26;
    const depth = Math.cos(angle) * scale * 0.28;
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(213,242,124,.75)';
    ctx.fillStyle = 'rgba(213,242,124,.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, height - 28); ctx.lineTo(width, height - 28); ctx.stroke();
    ctx.strokeStyle = 'rgba(142,185,232,.18)';
    for (let x = 0; x <= width; x += 32) { ctx.beginPath(); ctx.moveTo(x, height - 28); ctx.lineTo(centerX + (x - centerX) * .5, centerY + scale * .8); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(213,242,124,.72)';
    const box = (w, h) => { const x = centerX - w / 2 + depth; const y = centerY - h / 2; ctx.strokeRect(x, y, w, h); ctx.strokeRect(x - depth, y - depth * .35, w, h); ctx.beginPath(); [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].forEach(([px,py]) => { ctx.moveTo(px,py); ctx.lineTo(px-depth,py-depth*.35); }); ctx.stroke(); };
    if (asset.shape === 'character') { ctx.beginPath(); ctx.arc(centerX + depth, centerY - scale * .55, scale * .18, 0, Math.PI * 2); ctx.stroke(); ctx.strokeRect(centerX - scale * .2 + depth, centerY - scale * .35, scale * .4, scale * .62); ctx.moveTo(centerX - scale * .15 + depth, centerY + scale * .28); ctx.lineTo(centerX - scale * .3 + depth, centerY + scale * .75); ctx.moveTo(centerX + scale * .15 + depth, centerY + scale * .28); ctx.lineTo(centerX + scale * .3 + depth, centerY + scale * .75); ctx.stroke(); }
    else if (asset.shape === 'drone') { ctx.beginPath(); ctx.ellipse(centerX + depth, centerY, scale * .65, scale * .35, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(centerX + depth, centerY, scale * .14, 0, Math.PI * 2); ctx.stroke(); }
    else if (asset.shape === 'beacon' || asset.shape === 'coin') { ctx.beginPath(); ctx.ellipse(centerX + depth, centerY, scale * .35, scale * .55, 0, 0, Math.PI * 2); ctx.stroke(); }
    else if (asset.shape === 'pipes') { for (let i = -1; i <= 1; i += 1) { ctx.beginPath(); ctx.arc(centerX + i * scale * .22 + depth, centerY, scale * .18, 0, Math.PI * 2); ctx.stroke(); } }
    else if (asset.shape === 'wall' || asset.shape === 'door' || asset.shape === 'tile') box(scale * 1.3, scale * .9);
    else box(scale * .8, scale * .8);
    ctx.fillStyle = 'rgba(213,242,124,.68)'; ctx.font = '10px ui-monospace, monospace'; ctx.fillText(asset.id.toUpperCase(), 18, 24);
  }
  function frame() {
    const canvas = document.getElementById('assetCanvas');
    const ctx = canvas?.getContext('2d');
    if (ctx) { angle += 0.012; const asset = getAsset(getSelectedAsset()); drawShape(ctx, asset, canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height); }
    requestAnimationFrame(frame);
  }
  return { start: frame };
}
