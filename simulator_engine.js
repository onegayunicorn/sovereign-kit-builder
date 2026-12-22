import { SovereignGraphicsPipeline } from './graphics_pipeline.js';

export class SovereignSimulator {
  constructor(canvas, { getAssets, getScene, getGridSize, onStep, onStats }) {
    this.canvas = canvas;
    this.getAssets = getAssets;
    this.getScene = getScene;
    this.getGridSize = getGridSize;
    this.onStep = onStep;
    this.onStats = onStats;
    this.running = false;
    this.noclip = false;
    this.showColliders = false;
    this.player = { x: 0, z: 0, yaw: 0 };
    this.pitch = 0.28;
    this.keys = new Set();
    this.lastFrame = 0;
    this.lastStats = { drawCalls: 0, triangles: 0, frameTime: 0, fps: 60 };
    this.stepDistance = 0;
    this.dragging = false;
    this.lastPointer = null;
    this.graphics = new SovereignGraphicsPipeline(canvas);
    this.bindInput();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  bindInput() {
    this.canvas.tabIndex = this.canvas.tabIndex < 0 ? 0 : this.canvas.tabIndex;
    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, button')) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(event.code)) {
        if (this.running) event.preventDefault();
        this.keys.add(event.code);
      }
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    this.canvas.addEventListener('pointerdown', (event) => {
      this.dragging = true;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.canvas.focus({ preventScroll: true });
      this.canvas.setPointerCapture?.(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging || !this.lastPointer) return;
      const dx = event.clientX - this.lastPointer.x;
      const dy = event.clientY - this.lastPointer.y;
      this.player.yaw += dx * 0.008;
      this.pitch = Math.max(0.04, Math.min(0.82, this.pitch + dy * 0.004));
      this.lastPointer = { x: event.clientX, y: event.clientY };
    });
    const endDrag = () => { this.dragging = false; this.lastPointer = null; };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
    if (typeof ResizeObserver === 'function') {
      let resizeFrame = 0;
      this.resizeObserver = new ResizeObserver(() => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => this.graphics.resize());
      });
      this.resizeObserver.observe(this.canvas.parentElement || this.canvas);
    } else {
      window.addEventListener('resize', () => this.graphics.resize());
    }
  }

  setRunning(value) { this.running = Boolean(value); }
  reset() {
    this.player = { x: 0, z: 0, yaw: 0 };
    this.pitch = 0.28;
    this.stepDistance = 0;
    this.keys.clear();
    this.graphics.resetTemporalHistory();
    this.render();
    this.setRunning(false);
  }
  setNoclip(value) { this.noclip = Boolean(value); }
  setShowColliders(value) { this.showColliders = Boolean(value); this.render(); }
  setAAMode(mode) { this.graphics.setAAMode(mode); }
  setGraphicsFeature(name, enabled) { this.graphics.setFeature(name, enabled); }
  resetTemporalHistory() { this.graphics.resetTemporalHistory(); }
  getGraphicsInfo() { return this.graphics.getInfo(); }
  getGraphicsSettings() { return this.graphics.getGraphicsSettings(); }
  getLastFrameTime() { return Number(this.lastStats.frameTime) || 0; }

  assetFor(node) {
    const id = node?.assetId || node?.asset_id;
    const assets = this.getAssets();
    return Array.isArray(assets) ? assets.find((asset) => asset.id === id) || null : null;
  }

  bounds(asset, rotation = 0) {
    const grid = Number(this.getGridSize()) || 2;
    let size;
    if (asset?.shape === 'wall' || asset?.shape === 'door') size = { x: grid * 0.47, z: 0.22 };
    else if (asset?.shape === 'character') size = { x: 0.34, z: 0.34 };
    else if (asset?.shape === 'drone') size = { x: 0.48, z: 0.44 };
    else if (asset?.shape === 'tile') size = { x: grid * 0.46, z: grid * 0.46 };
    else size = { x: 0.48, z: 0.48 };
    if (Math.abs(Math.round(rotation / 90)) % 2 === 1) return { x: size.z, z: size.x };
    return size;
  }

  nodePosition(node) {
    const gridPosition = Array.isArray(node?.grid_pos) ? node.grid_pos : null;
    const scale = Number(this.getGridSize()) || 2;
    return {
      x: Number(node?.x ?? gridPosition?.[0] ?? 0) * scale,
      z: Number(node?.z ?? gridPosition?.[2] ?? 0) * scale,
    };
  }

  obstacles() {
    const scene = Array.isArray(this.getScene()) ? this.getScene() : [];
    return scene.map((node) => {
      const asset = this.assetFor(node);
      const position = this.nodePosition(node);
      const rotation = Number(node.rotationY ?? node.rotation_y ?? 0);
      const size = this.bounds(asset, rotation);
      return { ...position, hx: size.x, hz: size.z, asset };
    }).filter((item) => item.asset && item.asset.shape !== 'tile' && item.asset.collider !== 'Trigger');
  }

  collides(x, z) {
    const radius = 0.34;
    return this.obstacles().some((item) => Math.abs(x - item.x) < item.hx + radius && Math.abs(z - item.z) < item.hz + radius);
  }

  update(delta) {
    if (!this.running) return;
    const speed = this.keys.has('Space') ? 7.5 : 4.8;
    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const length = Math.hypot(forward, strafe) || 1;
    const amount = speed * delta / length;
    const sin = Math.sin(this.player.yaw);
    const cos = Math.cos(this.player.yaw);
    const dx = (strafe * cos - forward * sin) * amount;
    const dz = (strafe * sin + forward * cos) * amount;
    const distance = Math.max(Math.abs(dx), Math.abs(dz));
    const substeps = Math.max(1, Math.ceil(distance / 0.18));
    for (let step = 0; step < substeps; step += 1) {
      const nextX = this.player.x + dx / substeps;
      const nextZ = this.player.z + dz / substeps;
      if (this.noclip || !this.collides(nextX, this.player.z)) this.player.x = nextX;
      if (this.noclip || !this.collides(this.player.x, nextZ)) this.player.z = nextZ;
    }
    this.stepDistance += Math.hypot(dx, dz);
    if (this.stepDistance >= 0.82) {
      this.stepDistance %= 0.82;
      this.onStep?.(this.player);
    }
  }

  render() {
    const scene = Array.isArray(this.getScene()) ? this.getScene() : [];
    const assets = Array.isArray(this.getAssets()) ? this.getAssets() : [];
    const stats = this.graphics.render({
      scene,
      assets,
      gridSize: this.getGridSize(),
      player: this.player,
      pitch: this.pitch,
      showColliders: this.showColliders,
      time: performance.now() / 1000,
    });
    this.lastStats = { ...stats, fps: this.lastStats.fps || 60 };
    return this.lastStats;
  }

  frame(timestamp) {
    const rawDelta = this.lastFrame ? (timestamp - this.lastFrame) / 1000 : 1 / 60;
    const delta = Math.min(0.05, Math.max(0.001, rawDelta));
    this.lastFrame = timestamp;
    this.update(delta);
    const stats = this.render();
    this.lastStats = { ...stats, fps: Math.min(240, Math.round(1 / delta)) };
    this.onStats?.(this.lastStats);
    requestAnimationFrame(this.frame);
  }

  snapshot() {
    return { ...this.player, pitch: this.pitch, running: this.running, noclip: this.noclip, graphics: this.getGraphicsSettings() };
  }

  dispose() {
    this.resizeObserver?.disconnect();
    this.graphics.dispose();
  }
}
