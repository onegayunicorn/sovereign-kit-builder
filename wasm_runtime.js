const text = (path, content, group = 'WebAssembly runtime') => ({ path, content, group, type: path.split('.').pop().toUpperCase(), binary: false });
export const PARTICLE_STRIDE_BYTES = 32;
export const MAX_PARTICLES = 10000;

export const PHYSICS_WAT = `(module
  (memory (export "memory") 3)
  (func (export "integrate_particles") (param $count i32) (param $dt f32)
    (local $i i32) (local $base i32) (local $vy f32) (local $py f32)
    (if (i32.gt_s (local.get $count) (i32.const 10000))
      (then (local.set $count (i32.const 10000))))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $count)))
        (local.set $base (i32.shl (local.get $i) (i32.const 5)))
        (local.set $vy (f32.sub
          (f32.load (i32.add (local.get $base) (i32.const 16)))
          (f32.mul (f32.const 9.81) (local.get $dt))))
        (local.set $py (f32.add (f32.load (i32.add (local.get $base) (i32.const 4)))
          (f32.mul (local.get $vy) (local.get $dt))))
        (if (f32.lt (local.get $py) (f32.const 0.0))
          (then
            (local.set $py (f32.const 0.0))
            (local.set $vy (f32.const 0.0))))
        (f32.store (i32.add (local.get $base) (i32.const 4)) (local.get $py))
        (f32.store (i32.add (local.get $base) (i32.const 16)) (local.get $vy))
        (f32.store (local.get $base)
          (f32.add (f32.load (local.get $base))
            (f32.mul (f32.load (i32.add (local.get $base) (i32.const 12))) (local.get $dt))))
        (f32.store (i32.add (local.get $base) (i32.const 8))
          (f32.add (f32.load (i32.add (local.get $base) (i32.const 8)))
            (f32.mul (f32.load (i32.add (local.get $base) (i32.const 20))) (local.get $dt))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next))))
)`;

export class WasmPhysicsBridge {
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

export function buildWasmFiles() {
  return [
    text('WebAssembly/gpu_physics_engine.wat', PHYSICS_WAT),
    text('WebAssembly/wasm_gpu_bridge.js', `export const PARTICLE_STRIDE_BYTES = 32;\nexport const MAX_PARTICLES = 10000;\n${WasmPhysicsBridge.toString()}\n`),
    text('WebAssembly/README.md', `# WebAssembly particle physics\n\nThe bridge addresses 32 bytes per particle: position XYZ at floats 0–2, velocity XYZ at floats 3–5, inverse mass at float 6, padding at float 7. WebAssembly is CPU execution with linear memory shared to a GPU vertex buffer; it is not a WebGL compute shader.\n\nCompile with a WAT toolchain, for example:\n\n    npx wabt wat2wasm gpu_physics_engine.wat -o gpu_physics_engine.wasm\n\nThen call \`await bridge.initialize('./gpu_physics_engine.wasm')\` before \`step(delta)\`. Upload \`positionsView()\` to a WebGL buffer with the correct stride and offsets. The package does not include a precompiled binary or claim GPU execution.\n`),
  ];
}
