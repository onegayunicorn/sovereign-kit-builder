export const PARTICLE_STRIDE_BYTES = 32;
export const MAX_PARTICLES = 10000;
class WasmPhysicsBridge {
  constructor(particleCount = 1000) {
    this.count = Math.max(0, Math.min(MAX_PARTICLES, Math.floor(particleCount)));
    this.instance = null;
    this.floatView = null;
    this.mode = 'uninitialized';
  }
  async initialize(wasmUrl) {
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error(`WebAssembly request failed: ${response.status}`);
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
    this.instance = instance;
    this.floatView = new Float32Array(instance.exports.memory.buffer);
    this.populate();
    this.mode = 'wasm';
  }
  populate() {
    for (let index = 0; index < this.count; index += 1) {
      const offset = index * 8;
      this.floatView[offset] = (Math.random() - .5) * 10;
      this.floatView[offset + 1] = 2 + Math.random() * 8;
      this.floatView[offset + 2] = (Math.random() - .5) * 10;
      this.floatView[offset + 3] = (Math.random() - .5) * .5;
      this.floatView[offset + 4] = 0;
      this.floatView[offset + 5] = (Math.random() - .5) * .5;
      this.floatView[offset + 6] = 1;
    }
  }
  step(delta) {
    if (!this.instance || !this.floatView) return false;
    this.instance.exports.integrate_particles(this.count, Math.max(0, Math.min(.05, delta)));
    return true;
  }
  positionsView() { return this.floatView; }
}
