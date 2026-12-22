export class SpatialAudioEngine {
  constructor() { this.ctx = null; this.ambient = null; this.lastStep = 0; }
  ensureContext() {
    if (!this.ctx) { const AudioContext = window.AudioContext || window.webkitAudioContext; if (!AudioContext) return null; this.ctx = new AudioContext(); }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  playFootstep(surface = 'metal') {
    const ctx = this.ensureContext(); if (!ctx || ctx.currentTime - this.lastStep < 0.16) return;
    this.lastStep = ctx.currentTime;
    const osc = ctx.createOscillator(); const gain = ctx.createGain(); const filter = ctx.createBiquadFilter();
    osc.type = surface === 'metal' ? 'triangle' : 'sine'; osc.frequency.setValueAtTime(surface === 'metal' ? 280 : 120, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.09);
    filter.type = 'lowpass'; filter.frequency.value = 900; gain.gain.setValueAtTime(0.16, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.09);
    osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.1);
  }
  toggleAmbient(enabled) {
    const ctx = this.ensureContext(); if (!ctx) return false;
    if (!enabled) { this.stopAmbient(); return false; }
    if (this.ambient) return true;
    const osc = ctx.createOscillator(); const gain = ctx.createGain(); const filter = ctx.createBiquadFilter();
    osc.type = 'sawtooth'; osc.frequency.value = 58; filter.type = 'lowpass'; filter.frequency.value = 170; gain.gain.value = 0.025;
    osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination); osc.start(); this.ambient = { osc, gain }; return true;
  }
  stopAmbient() { if (!this.ambient) return; try { this.ambient.osc.stop(); } catch (error) {} this.ambient = null; }
}
