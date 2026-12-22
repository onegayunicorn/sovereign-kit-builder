# WebAssembly particle physics

The bridge addresses 32 bytes per particle: position XYZ at floats 0–2, velocity XYZ at floats 3–5, inverse mass at float 6, padding at float 7. WebAssembly is CPU execution with linear memory shared to a GPU vertex buffer; it is not a WebGL compute shader.

Compile with a WAT toolchain, for example:

    npx wabt wat2wasm gpu_physics_engine.wat -o gpu_physics_engine.wasm

Then call `await bridge.initialize('./gpu_physics_engine.wasm')` before `step(delta)`. Upload `positionsView()` to a WebGL buffer with the correct stride and offsets. The package does not include a precompiled binary or claim GPU execution.
