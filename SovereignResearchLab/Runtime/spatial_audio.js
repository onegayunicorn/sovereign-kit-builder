export class SpatialAudioEngine {
  constructor() { this.context = new (window.AudioContext || window.webkitAudioContext)(); }
  playFootstep() { const oscillator = this.context.createOscillator(); oscillator.frequency.value = 180; oscillator.connect(this.context.destination); oscillator.start(); oscillator.stop(this.context.currentTime + 0.05); }
}