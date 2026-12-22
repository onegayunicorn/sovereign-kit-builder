import { contractToRegistryAsset } from './asset_contract.js';
import { SovereignGraphicsPipeline } from './graphics_pipeline.js';

export function createContractPreview(t) {
  let mode = 'material';
  let zoom = 1;
  let yaw = 0;
  let pitch = 0.28;
  let panX = 0;
  let panZ = 0;
  let showGrid = true;
  let showCollider = false;
  let pointer = null;
  let pipeline = null;
  let rendererUnavailable = false;
  let fallbackCanvas = null;
  let lastContract = null;
  let lastTask = null;
  let resizeObserver = null;
  const boundCanvases = new WeakSet();

  let refreshPending = false;
  function refresh() {
    if (refreshPending) return;
    refreshPending = true;
    requestAnimationFrame(() => {
      refreshPending = false;
      document.dispatchEvent(new CustomEvent('creation:preview-refresh'));
    });
  }

  function attachOrbit(canvas) {
    if (!canvas || boundCanvases.has(canvas)) return;
    boundCanvases.add(canvas);
    canvas.tabIndex = 0;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.button !== 2) return;
      pointer = { x: event.clientX, y: event.clientY, pan: event.shiftKey || event.button === 2 };
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!pointer) return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      if (pointer.pan) {
        panX -= dx * 0.009 * zoom;
        panZ += dy * 0.009 * zoom;
      } else {
        yaw += dx * 0.008;
        pitch = Math.max(-0.2, Math.min(0.82, pitch - dy * 0.006));
      }
      pointer = { ...pointer, x: event.clientX, y: event.clientY };
      refresh();
    });
    const stopOrbit = () => { pointer = null; };
    canvas.addEventListener('pointerup', stopOrbit);
    canvas.addEventListener('pointercancel', stopOrbit);
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 0.2 : 0.08;
      if (event.key === 'ArrowLeft') yaw -= step;
      else if (event.key === 'ArrowRight') yaw += step;
      else if (event.key === 'ArrowUp') pitch = Math.max(-0.2, pitch - step);
      else if (event.key === 'ArrowDown') pitch = Math.min(0.82, pitch + step);
      else return;
      event.preventDefault();
      refresh();
    });
  }

  function ensurePipeline(canvas) {
    if (pipeline) return true;
    if (rendererUnavailable) return false;
    try {
      pipeline = new SovereignGraphicsPipeline(canvas);
      pipeline.setAAMode('fxaa');
      pipeline.setFeature('ssao', true);
      pipeline.setFeature('bloom', true);
      return true;
    } catch (error) {
      rendererUnavailable = true;
      return false;
    }
  }

  function updatePreviewHud(contract, task, canvas) {
    const parent = canvas.parentElement;
    if (!parent) return;
    let hud = document.getElementById('creationPreviewHud');
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'creationPreviewHud';
      hud.className = 'creation-preview-hud';
      hud.setAttribute('aria-live', 'polite');
      const title = document.createElement('strong');
      title.id = 'creationPreviewHudTitle';
      const dimensions = document.createElement('span');
      dimensions.id = 'creationPreviewHudDimensions';
      const state = document.createElement('span');
      state.id = 'creationPreviewHudState';
      hud.append(title, dimensions, state);
    }
    if (hud.parentElement !== parent) parent.append(hud);
    const title = hud.querySelector('#creationPreviewHudTitle');
    const dimensions = hud.querySelector('#creationPreviewHudDimensions');
    const state = hud.querySelector('#creationPreviewHudState');
    title.textContent = contract?.name || t('creation.preview.empty');
    dimensions.textContent = contract
      ? `${contract.dimensions.x.toFixed(2)} × ${contract.dimensions.y.toFixed(2)} × ${contract.dimensions.z.toFixed(2)} m`
      : t('creation.preview.hint');
    const stateKeys = {
      draft: 'creation.status.draft', staged: 'creation.status.staged', queued: 'creation.status.queued', running: 'creation.status.running',
      processing: 'creation.status.processing', complete: 'creation.status.complete', needs_review: 'creation.status.review', failed: 'creation.status.failed',
      cancelled: 'creation.status.cancelled', offline_staged: 'creation.status.offline',
    };
    const statusText = task ? t(stateKeys[task.state] || 'creation.status.review') : '';
    state.textContent = task && Number.isFinite(task.progress)
      ? `${statusText} · ${t('creation.progressLabel', { value: Math.round(task.progress) })}`
      : statusText;
    state.hidden = !task;
  }

  function renderWebGL(contract, canvas) {
    const fallbackMessage = document.getElementById('creationCanvasFallback');
    if (!ensurePipeline(canvas)) return false;
    canvas.hidden = false;
    if (fallbackCanvas) fallbackCanvas.hidden = true;
    if (fallbackMessage) fallbackMessage.hidden = true;
    const existingHud = document.getElementById('creationPreviewHud');
    if (existingHud) existingHud.hidden = false;
    updatePreviewHud(contract, lastTask, canvas);
    const asset = contract ? contractToRegistryAsset(contract) : null;
    if (asset) asset.dimensions = { x: contract.dimensions.x, y: contract.dimensions.y, z: contract.dimensions.z };
    const gridSize = Math.max(0.25, Number(contract?.placementRules?.snapMeters) || Number(contract?.dimensions?.x) || 2);
    const scene = asset ? [{ assetId: asset.id, x: 0, y: 0, z: 0, rotationY: 0 }] : [];
    const player = { x: panX, z: panZ - Math.max(1.4, gridSize * 0.65), yaw };
    try {
      pipeline.render({
        scene,
        assets: asset ? [asset] : [],
        gridSize,
        player,
        pitch,
        showColliders: showCollider || mode === 'collider',
        wireframeOnly: mode === 'wireframe',
        showPlayer: false,
        showGround: showGrid,
        zoom,
        time: performance.now() / 1000,
      });
      return true;
    } catch (error) {
      try { pipeline.dispose(); } catch (disposeError) { /* A lost GPU context is already unavailable. */ }
      pipeline = null;
      rendererUnavailable = true;
      return false;
    }
  }

  function getFallbackCanvas(primary) {
    if (fallbackCanvas) return fallbackCanvas;
    fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.className = primary.className;
    fallbackCanvas.setAttribute('aria-label', primary.getAttribute('aria-label') || t('creation.preview.canvasLabel'));
    fallbackCanvas.hidden = true;
    primary.parentElement?.insertBefore(fallbackCanvas, primary.nextSibling);
    attachOrbit(fallbackCanvas);
    return fallbackCanvas;
  }

  function renderFallback2D(contract, task, primary) {
    const canvas = getFallbackCanvas(primary);
    const hud = document.getElementById('creationPreviewHud');
    if (hud) hud.hidden = true;
    primary.hidden = true;
    canvas.hidden = false;
    const message = document.getElementById('creationCanvasFallback');
    const context = canvas.getContext('2d');
    if (!context) {
      canvas.hidden = true;
      if (message) message.hidden = false;
      return;
    }
    if (message) message.hidden = true;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(280, canvas.clientWidth || 640);
    const height = Math.max(240, canvas.clientHeight || 420);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const style = getComputedStyle(document.documentElement);
    const color = (token) => style.getPropertyValue(token).trim();
    const bg = color('--surface-soft');
    const line = color('--line-soft');
    const text = color('--text');
    const muted = color('--muted');
    const primaryColor = color('--primary');
    const accent = color('--accent');
    const blue = color('--blue');
    context.clearRect(0, 0, width, height);
    context.fillStyle = bg;
    context.fillRect(0, 0, width, height);
    if (showGrid) {
      context.strokeStyle = line;
      context.lineWidth = 1;
      for (let x = -width; x < width * 2; x += 28) {
        context.beginPath(); context.moveTo(width / 2 + x, height * 0.72); context.lineTo(width / 2 + x * 0.55, height * 0.35); context.stroke();
      }
      for (let index = 0; index < 18; index += 1) {
        const y = height * 0.35 + index * index * 0.9;
        context.beginPath(); context.moveTo(width * 0.08, y); context.lineTo(width * 0.92, y); context.stroke();
      }
    }
    if (!contract) {
      context.fillStyle = muted;
      context.textAlign = 'center';
      context.font = '12px ui-monospace, monospace';
      context.fillText(t('creation.preview.empty'), width / 2, height / 2 - 8);
      context.font = '10px ui-monospace, monospace';
      context.fillText(t('creation.preview.hint'), width / 2, height / 2 + 16);
      return;
    }
    const dimensions = contract.dimensions;
    const maxDimension = Math.max(dimensions.x, dimensions.y, dimensions.z, 0.1);
    const boxWidth = Math.min(width * 0.32, Math.max(48, width * 0.23 * dimensions.x / maxDimension)) * zoom;
    const boxDepth = Math.max(20, boxWidth * 0.44 * dimensions.z / Math.max(0.2, dimensions.x));
    const boxHeight = Math.min(height * 0.4, Math.max(24, height * 0.32 * dimensions.y / maxDimension)) * zoom;
    const cx = width * 0.5;
    const cy = height * 0.66;
    const half = boxWidth / 2;
    const dx = boxDepth / 2;
    const top = [cx, cy - boxHeight];
    const topRight = [cx + half, cy - boxHeight + dx * 0.55];
    const topFront = [cx, cy - boxHeight + boxDepth];
    const topLeft = [cx - half, cy - boxHeight + dx * 0.55];
    const bottomRight = [cx + half, cy + dx * 0.55];
    const bottomFront = [cx, cy + boxDepth];
    const bottomLeft = [cx - half, cy + dx * 0.55];
    context.save();
    context.translate(cx, cy);
    context.rotate(yaw);
    context.translate(-cx, -cy);
    context.lineWidth = 2;
    context.strokeStyle = primaryColor;
    if (mode === 'wireframe') {
      [[top, topRight, topFront, topLeft, top], [topLeft, bottomLeft], [topFront, bottomFront], [topRight, bottomRight], [bottomLeft, bottomFront, bottomRight]].forEach((path) => {
        context.beginPath(); path.forEach((point, index) => index ? context.lineTo(...point) : context.moveTo(...point)); context.stroke();
      });
    } else {
      const face = (points, fill) => {
        context.beginPath(); points.forEach((point, index) => index ? context.lineTo(...point) : context.moveTo(...point));
        context.closePath(); context.fillStyle = fill; context.fill(); context.stroke();
      };
      face([top, topRight, topFront, topLeft], primaryColor);
      face([topLeft, topFront, bottomFront, bottomLeft], blue);
      face([topRight, topFront, bottomFront, bottomRight], accent);
    }
    if (showCollider || mode === 'collider') {
      context.setLineDash([6, 4]); context.strokeStyle = accent;
      context.strokeRect(cx - half - 12, cy - boxHeight - 12, boxWidth + 24, boxHeight + boxDepth + 24);
      context.setLineDash([]);
    }
    context.restore();
    context.fillStyle = text;
    context.textAlign = 'center';
    context.font = '600 12px system-ui, sans-serif';
    context.fillText(contract.name, width / 2, 28, width - 28);
    context.fillStyle = muted;
    context.font = '10px ui-monospace, monospace';
    context.fillText(`${dimensions.x.toFixed(1)} × ${dimensions.y.toFixed(1)} × ${dimensions.z.toFixed(1)} m`, width / 2, 47);
    const labelKey = task?.state === 'offline_staged' ? 'creation.preview.offline' : task?.state === 'draft' ? 'creation.preview.draft' : task?.state === 'failed' ? 'creation.preview.failed' : 'creation.preview.contract';
    context.fillStyle = task?.state === 'offline_staged' ? accent : primaryColor;
    context.fillText(t(labelKey), width / 2, height - 18);
  }

  function render(contract, task) {
    lastContract = contract || null;
    lastTask = task || null;
    const canvas = document.getElementById('creationCanvas');
    if (!canvas) return;
    attachOrbit(canvas);
    if (!renderWebGL(lastContract, canvas)) renderFallback2D(lastContract, lastTask, canvas);
  }

  function bind() {
    const canvas = document.getElementById('creationCanvas');
    attachOrbit(canvas);
    document.getElementById('creationMaterialMode')?.addEventListener('change', (event) => { mode = event.target.value; refresh(); });
    document.getElementById('creationGridToggle')?.addEventListener('change', (event) => { showGrid = event.target.checked; refresh(); });
    document.getElementById('creationColliderToggle')?.addEventListener('change', (event) => { showCollider = event.target.checked; refresh(); });
    document.getElementById('creationPreviewZoom')?.addEventListener('input', (event) => { zoom = Number(event.target.value) / 100; refresh(); });
    document.getElementById('creationResetPreview')?.addEventListener('click', () => {
      zoom = 1; yaw = 0; pitch = 0.28; panX = 0; panZ = 0;
      const slider = document.getElementById('creationPreviewZoom');
      if (slider) slider.value = '100';
      refresh();
    });
    const parent = canvas?.parentElement;
    if (parent && typeof ResizeObserver === 'function') {
      let resizeFrame = 0;
      resizeObserver = new ResizeObserver(() => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => render(lastContract, lastTask));
      });
      resizeObserver.observe(parent);
    }
    window.addEventListener('resize', () => render(lastContract, lastTask));
  }

  return { render, bind };
}
