import { AntiAliasingPass } from './anti_aliasing.js';
import { SSAOPass } from './ssao_pass.js';
import {
  FULLSCREEN_VERTEX_SHADER,
  GBUFFER_VERTEX_SHADER,
  GBUFFER_FRAGMENT_SHADER,
  DEFERRED_LIGHTING_FRAGMENT_SHADER,
  BLOOM_EXTRACT_FRAGMENT_SHADER,
  BLOOM_BLUR_FRAGMENT_SHADER,
  POST_ACES_BLOOM_FRAGMENT_SHADER,
  COPY_FRAGMENT_SHADER,
  COLLIDER_VERTEX_SHADER,
  COLLIDER_FRAGMENT_SHADER,
} from './phase8_shaders.js';

const FULLSCREEN_QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
const GBUFFER_ATTACHMENTS = [0, 1, 2, 3];

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Graphics shader compilation failed');
  return shader;
}

function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Graphics program link failed');
  return program;
}

function makeTexture(gl, width, height, internalFormat = gl.RGBA8, type = gl.UNSIGNED_BYTE, filter = gl.NEAREST) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, type, null);
  return texture;
}

function resizeTexture(gl, texture, width, height, internalFormat, type) {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, type, null);
}

function createColorTarget(gl, width, height, internalFormat, type, filter = gl.LINEAR) {
  const texture = makeTexture(gl, width, height, internalFormat, type, filter);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Graphics color target is incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { framebuffer, texture, width, height, internalFormat, type, filter };
}

function resizeColorTarget(gl, target, width, height) {
  target.width = width;
  target.height = height;
  resizeTexture(gl, target.texture, width, height, target.internalFormat, target.type);
}

function makeGBuffer(gl, width, height, floatPosition) {
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const formats = [gl.RGBA8, gl.RGBA8, floatPosition ? gl.RGBA16F : gl.RGBA8, floatPosition ? gl.RGBA16F : gl.RGBA8];
  const types = [gl.UNSIGNED_BYTE, gl.UNSIGNED_BYTE, floatPosition ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, floatPosition ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE];
  const textures = formats.map((format, index) => makeTexture(gl, width, height, format, types[index], gl.NEAREST));
  textures.forEach((texture, index) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0));
  gl.drawBuffers(GBUFFER_ATTACHMENTS.map((index) => gl.COLOR_ATTACHMENT0 + index));
  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('PBR G-buffer is incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { framebuffer, textures, depth, width, height, formats, types };
}

function resizeGBuffer(gl, target, width, height) {
  target.width = width;
  target.height = height;
  target.textures.forEach((texture, index) => resizeTexture(gl, texture, width, height, target.formats[index], target.types[index]));
  gl.bindRenderbuffer(gl.RENDERBUFFER, target.depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
}

function makeMultisampleGBuffer(gl, width, height, floatPosition) {
  const samples = Math.min(4, Number(gl.getParameter(gl.MAX_SAMPLES)) || 1);
  if (samples < 2 || typeof gl.renderbufferStorageMultisample !== 'function') return { framebuffer: null, renderbuffers: [], depth: null, samples: 1, width, height };
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const renderbuffers = GBUFFER_ATTACHMENTS.map((index) => {
    const buffer = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    const format = index >= 2 && floatPosition ? gl.RGBA16F : gl.RGBA8;
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
    return buffer;
  });
  renderbuffers.forEach((buffer, index) => gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.RENDERBUFFER, buffer));
  gl.drawBuffers(GBUFFER_ATTACHMENTS.map((index) => gl.COLOR_ATTACHMENT0 + index));
  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!complete) {
    renderbuffers.forEach((buffer) => gl.deleteRenderbuffer(buffer));
    gl.deleteRenderbuffer(depth);
    gl.deleteFramebuffer(framebuffer);
    return { framebuffer: null, renderbuffers: [], depth: null, samples: 1, width, height };
  }
  return { framebuffer, renderbuffers, depth, samples, width, height };
}

function multiply4(a, b) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[column * 4 + row] = a[row] * b[column * 4] + a[4 + row] * b[column * 4 + 1] + a[8 + row] * b[column * 4 + 2] + a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const range = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (near + far) * range, -1, 0, 0, near * far * 2 * range, 0]);
}

function lookAt(eye, target) {
  const normalize = (vector) => { const length = Math.hypot(...vector) || 1; return vector.map((value) => value / length); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = normalize([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const x = normalize(cross([0, 1, 0], z));
  const y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}

function cubeGeometry() {
  const faces = [
    { normal: [0, 0, 1], tangent: [1, 0, 0], corners: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
    { normal: [0, 0, -1], tangent: [-1, 0, 0], corners: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] },
    { normal: [1, 0, 0], tangent: [0, 0, -1], corners: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]] },
    { normal: [-1, 0, 0], tangent: [0, 0, 1], corners: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]] },
    { normal: [0, 1, 0], tangent: [1, 0, 0], corners: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]] },
    { normal: [0, -1, 0], tangent: [1, 0, 0], corners: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
  ];
  const vertices = [];
  const indices = [];
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
  faces.forEach((face, faceIndex) => {
    const base = faceIndex * 4;
    face.corners.forEach((corner, index) => vertices.push(...corner, ...face.normal, ...face.tangent, 1, ...uvs[index]));
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

function colorForAsset(asset) {
  if (!asset) return [0.78, 0.89, 0.42];
  if (asset.category === 'Environment') return [0.34, 0.55, 0.68];
  if (asset.category === 'Characters') return asset.shape === 'drone' ? [0.40, 0.77, 0.78] : [0.89, 0.46, 0.30];
  if (asset.category === 'Pickups/UI') return [0.69, 0.89, 0.38];
  if (asset.shape === 'drum') return [0.83, 0.37, 0.24];
  return [0.76, 0.55, 0.33];
}

function dimensionsForAsset(asset, gridSize) {
  const dimensions = asset?.dimensions;
  if (dimensions && typeof dimensions === 'object') {
    const values = [Number(dimensions.x), Number(dimensions.y), Number(dimensions.z)];
    if (values.every((value) => Number.isFinite(value) && value > 0)) return values.map((value) => Math.min(100, Math.max(0.01, value)));
  }
  if (asset?.shape === 'tile') return [gridSize * 0.94, 0.12, gridSize * 0.94];
  if (asset?.shape === 'wall' || asset?.shape === 'door') return [gridSize * 0.94, 2.3, 0.34];
  if (asset?.shape === 'character') return [0.62, 1.7, 0.62];
  if (asset?.shape === 'drone') return [0.92, 0.48, 0.82];
  if (asset?.shape === 'desk') return [1.35, 0.9, 0.82];
  if (asset?.shape === 'rack') return [0.9, 1.8, 0.76];
  if (asset?.shape === 'battery' || asset?.shape === 'card') return [0.42, 0.55, 0.26];
  if (asset?.shape === 'beacon') return [0.32, 1.35, 0.32];
  if (asset?.shape === 'drum') return [0.72, 1.05, 0.72];
  return [0.9, 0.9, 0.9];
}

export class SovereignGraphicsPipeline {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!this.gl) throw new Error('WebGL 2 is unavailable in this browser');
    const gl = this.gl;
    this.floatPosition = Boolean(gl.getExtension('EXT_color_buffer_float'));
    this.floatColor = this.floatPosition && Boolean(gl.getExtension('OES_texture_float_linear'));
    this.hdrInternalFormat = this.floatColor ? gl.RGBA16F : gl.RGBA8;
    this.hdrType = this.floatColor ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    this.gbufferProgram = createProgram(gl, GBUFFER_VERTEX_SHADER, GBUFFER_FRAGMENT_SHADER);
    this.lightingProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, DEFERRED_LIGHTING_FRAGMENT_SHADER);
    this.bloomExtractProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, BLOOM_EXTRACT_FRAGMENT_SHADER);
    this.bloomBlurProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, BLOOM_BLUR_FRAGMENT_SHADER);
    this.postProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, POST_ACES_BLOOM_FRAGMENT_SHADER);
    this.copyProgram = createProgram(gl, FULLSCREEN_VERTEX_SHADER, COPY_FRAGMENT_SHADER);
    this.colliderProgram = createProgram(gl, COLLIDER_VERTEX_SHADER, COLLIDER_FRAGMENT_SHADER);
    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_QUAD, gl.STATIC_DRAW);
    const cube = cubeGeometry();
    this.cubeVertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, cube.vertices, gl.STATIC_DRAW);
    this.cubeIndexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cubeIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cube.indices, gl.STATIC_DRAW);
    this.cubeIndexCount = cube.indices.length;
    this.instanceBuffer = gl.createBuffer();
    this.colliderBuffer = gl.createBuffer();
    this.ssao = new SSAOPass(gl, 1, 1);
    this.ssao.floatPosition = this.floatPosition;
    this.aa = new AntiAliasingPass(gl, 1, 1);
    this.aa.floatPosition = this.floatPosition;
    this.aa.setMode('fxaa');
    this.ssaoEnabled = true;
    this.bloomEnabled = true;
    this.previousViewProjection = null;
    this.previousPlayer = { x: 0, z: 0 };
    this.lastStats = { drawCalls: 0, triangles: 0, frameTime: 0 };
    this.createFallbackTextures();
    this.resize(true);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
  }

  createFallbackTextures() {
    const gl = this.gl;
    const make = (rgba) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return texture;
    };
    this.fallbackAlbedo = make([255, 255, 255, 255]);
    this.fallbackNormal = make([128, 128, 255, 255]);
    this.fallbackOrm = make([255, 128, 0, 255]);
    this.neutralAo = make([255, 255, 255, 255]);
    this.blackTexture = make([0, 0, 0, 255]);
  }

  createTargets() {
    const gl = this.gl;
    const width = this.width;
    const height = this.height;
    this.gbuffer = makeGBuffer(gl, width, height, this.floatPosition);
    this.lightingTarget = createColorTarget(gl, width, height, this.hdrInternalFormat, this.hdrType, gl.LINEAR);
    this.bloomA = createColorTarget(gl, Math.max(1, Math.ceil(width / 2)), Math.max(1, Math.ceil(height / 2)), this.hdrInternalFormat, this.hdrType, gl.LINEAR);
    this.bloomB = createColorTarget(gl, Math.max(1, Math.ceil(width / 2)), Math.max(1, Math.ceil(height / 2)), this.hdrInternalFormat, this.hdrType, gl.LINEAR);
    this.postTarget = createColorTarget(gl, width, height, gl.RGBA8, gl.UNSIGNED_BYTE, gl.LINEAR);
    this.msaaGbuffer = makeMultisampleGBuffer(gl, width, height, this.floatPosition);
    this.ssao.resize(width, height);
    this.aa.resize(width, height);
  }

  resize(force = false) {
    const ratio = Math.min(1.75, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.floor((this.canvas.clientWidth || 1) * ratio));
    const height = Math.max(1, Math.floor((this.canvas.clientHeight || 1) * ratio));
    if (!force && width === this.width && height === this.height) return;
    const gl = this.gl;
    this.width = width;
    this.height = height;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    if (!this.gbuffer) this.createTargets();
    else {
      resizeGBuffer(gl, this.gbuffer, width, height);
      resizeColorTarget(gl, this.lightingTarget, width, height);
      resizeColorTarget(gl, this.postTarget, width, height);
      const bloomWidth = Math.max(1, Math.ceil(width / 2));
      const bloomHeight = Math.max(1, Math.ceil(height / 2));
      resizeColorTarget(gl, this.bloomA, bloomWidth, bloomHeight);
      resizeColorTarget(gl, this.bloomB, bloomWidth, bloomHeight);
      this.deleteMsaaTarget(this.msaaGbuffer);
      this.msaaGbuffer = makeMultisampleGBuffer(gl, width, height, this.floatPosition);
      this.ssao.resize(width, height);
      this.aa.resize(width, height);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  deleteMsaaTarget(target) {
    if (!target?.framebuffer) return;
    const gl = this.gl;
    target.renderbuffers.forEach((buffer) => gl.deleteRenderbuffer(buffer));
    gl.deleteRenderbuffer(target.depth);
    gl.deleteFramebuffer(target.framebuffer);
  }

  setAAMode(mode) { this.aa.setMode(mode); }
  setFeature(name, enabled) {
    if (name === 'ssao') this.ssaoEnabled = Boolean(enabled);
    if (name === 'bloom') this.bloomEnabled = Boolean(enabled);
  }
  resetTemporalHistory() { this.aa.resetHistory(); this.previousViewProjection = null; }
  getGraphicsSettings() { return { antialiasing: this.aa.mode, ssao: this.ssaoEnabled, bloom: this.bloomEnabled, hdr: this.floatColor, renderer: 'WebGL 2 deferred PBR' }; }
  getInfo() { return { ...this.getGraphicsSettings(), msaaSamples: this.msaaGbuffer?.samples || 1, width: this.width, height: this.height }; }

  assetFor(node, assets) {
    const id = node.assetId || node.asset_id;
    return assets.find((asset) => asset.id === id) || null;
  }

  sceneCoordinates(node, scale) {
    const position = Array.isArray(node.grid_pos) ? node.grid_pos : null;
    const x = Number(node.x ?? position?.[0] ?? 0) * scale;
    const y = Number(node.y ?? position?.[1] ?? 0) * scale;
    const z = Number(node.z ?? position?.[2] ?? 0) * scale;
    return { x, y, z };
  }

  createInstances(scene, assets, gridSize, player, { showPlayer = true, showGround = true } = {}) {
    const entries = [];
    const add = (offset, size, color, roughness, metallic, rotation = 0, previousOffset = offset) => {
      entries.push([...offset, ...size, ...color, roughness, metallic, rotation, ...previousOffset]);
    };
    if (showGround) add([0, -0.16, 0], [48, 0.16, 48], [0.12, 0.19, 0.22], 0.86, 0.16);
    scene.forEach((node) => {
      const asset = this.assetFor(node, assets);
      if (!asset) return;
      const position = this.sceneCoordinates(node, gridSize);
      const size = dimensionsForAsset(asset, gridSize);
      const baseY = position.y;
      let centerY = baseY + size[1] / 2;
      if (asset.shape === 'drone') centerY += 0.55;
      const color = colorForAsset(asset);
      const roughness = asset.category === 'Pickups/UI' ? 0.32 : asset.category === 'Environment' ? 0.7 : 0.52;
      const metallic = asset.category === 'Environment' ? 0.38 : asset.category === 'Pickups/UI' ? 0.58 : 0.24;
      const angle = Number(node.rotationY ?? node.rotation_y ?? 0) * Math.PI / 180;
      const offset = [position.x, centerY, position.z];
      add(offset, size, color, roughness, metallic, angle, offset);
    });
    if (showPlayer) {
      const avatarOffset = [player.x, 0.86, player.z];
      const previousAvatarOffset = [this.previousPlayer.x, 0.86, this.previousPlayer.z];
      add(avatarOffset, [0.5, 1.55, 0.5], [0.82, 0.94, 0.46], 0.47, 0.12, player.yaw || 0, previousAvatarOffset);
    }
    return new Float32Array(entries.flat());
  }

  bindTexture(program, name, texture, unit) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }

  bindFullscreen(program, framebuffer, width, height, setup) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const position = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    setup?.();
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  bindGBufferGeometry(program, instanceData, count, view, viewProjection, previousViewProjection, jitter, previousJitter) {
    const gl = this.gl;
    gl.useProgram(program);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'u_view'), false, view);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'u_viewProjection'), false, viewProjection);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'u_previousViewProjection'), false, previousViewProjection);
    gl.uniform2f(gl.getUniformLocation(program, 'u_jitter'), jitter[0], jitter[1]);
    gl.uniform2f(gl.getUniformLocation(program, 'u_previousJitter'), previousJitter[0], previousJitter[1]);
    gl.uniform1i(gl.getUniformLocation(program, 'u_hasTextures'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'u_floatPosition'), this.floatPosition ? 1 : 0);
    this.bindTexture(program, 'u_albedoMap', this.fallbackAlbedo, 0);
    this.bindTexture(program, 'u_normalMap', this.fallbackNormal, 1);
    this.bindTexture(program, 'u_ormMap', this.fallbackOrm, 2);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVertexBuffer);
    const stride = 12 * Float32Array.BYTES_PER_ELEMENT;
    [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 2, 10]].forEach(([location, size, offset]) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset * Float32Array.BYTES_PER_ELEMENT);
      gl.vertexAttribDivisor(location, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cubeIndexBuffer);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, instanceData, gl.DYNAMIC_DRAW);
    const instanceStride = 15 * Float32Array.BYTES_PER_ELEMENT;
    [[4, 3, 0], [5, 3, 3], [6, 3, 6], [7, 2, 9], [8, 1, 11], [9, 3, 12]].forEach(([location, size, offset]) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, instanceStride, offset * Float32Array.BYTES_PER_ELEMENT);
      gl.vertexAttribDivisor(location, 1);
    });
    gl.drawElementsInstanced(gl.TRIANGLES, this.cubeIndexCount, gl.UNSIGNED_SHORT, 0, count);
  }

  beginGBuffer(framebuffer) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.drawBuffers(GBUFFER_ATTACHMENTS.map((index) => gl.COLOR_ATTACHMENT0 + index));
    gl.viewport(0, 0, this.width, this.height);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearDepth(1);
    gl.clearBufferfv(gl.COLOR, 0, new Float32Array([0, 0, 0, 0]));
    gl.clearBufferfv(gl.COLOR, 1, new Float32Array([0.5, 0.5, 1, 0]));
    gl.clearBufferfv(gl.COLOR, 2, new Float32Array([0, 0, 0, 0]));
    gl.clearBufferfv(gl.COLOR, 3, new Float32Array([0, 0, 0, 0]));
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }

  resolveMsaaGBuffer() {
    const gl = this.gl;
    const source = this.msaaGbuffer;
    if (!source?.framebuffer) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.gbuffer.framebuffer);
    for (let index = 0; index < 4; index += 1) {
      const attachment = gl.COLOR_ATTACHMENT0 + index;
      gl.readBuffer(attachment);
      gl.drawBuffers([attachment]);
      gl.blitFramebuffer(0, 0, this.width, this.height, 0, 0, this.width, this.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gbuffer.framebuffer);
    gl.drawBuffers(GBUFFER_ATTACHMENTS.map((index) => gl.COLOR_ATTACHMENT0 + index));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  renderLighting(aoTexture, cameraPosition, time) {
    const gl = this.gl;
    this.bindFullscreen(this.lightingProgram, this.lightingTarget.framebuffer, this.width, this.height, () => {
      this.bindTexture(this.lightingProgram, 'u_albedoTexture', this.gbuffer.textures[0], 0);
      this.bindTexture(this.lightingProgram, 'u_normalTexture', this.gbuffer.textures[1], 1);
      this.bindTexture(this.lightingProgram, 'u_positionTexture', this.gbuffer.textures[2], 2);
      this.bindTexture(this.lightingProgram, 'u_aoTexture', aoTexture, 3);
      gl.uniform3fv(gl.getUniformLocation(this.lightingProgram, 'u_cameraPosition'), cameraPosition);
      gl.uniform3f(gl.getUniformLocation(this.lightingProgram, 'u_lightDirection'), -0.35, -0.82, -0.44);
      gl.uniform3f(gl.getUniformLocation(this.lightingProgram, 'u_lightColor'), 0.73, 0.83, 1.0);
      gl.uniform1f(gl.getUniformLocation(this.lightingProgram, 'u_lightIntensity'), 2.35);
      gl.uniform3fv(gl.getUniformLocation(this.lightingProgram, 'u_pointPositions[0]'), new Float32Array([Math.sin(time * 0.45) * 5, 2.1, Math.cos(time * 0.45) * 5, -3.4, 1.6, 2.8]));
      gl.uniform3fv(gl.getUniformLocation(this.lightingProgram, 'u_pointColors[0]'), new Float32Array([0.68, 0.35, 0.14, 0.12, 0.55, 0.82]));
      gl.uniform1i(gl.getUniformLocation(this.lightingProgram, 'u_floatPosition'), this.floatPosition ? 1 : 0);
    });
  }

  renderBloom() {
    const gl = this.gl;
    const width = this.bloomA.width;
    const height = this.bloomA.height;
    this.bindFullscreen(this.bloomExtractProgram, this.bloomA.framebuffer, width, height, () => {
      this.bindTexture(this.bloomExtractProgram, 'u_sourceTexture', this.lightingTarget.texture, 0);
      gl.uniform1f(gl.getUniformLocation(this.bloomExtractProgram, 'u_threshold'), 0.75);
    });
    const blur = (source, target, direction) => this.bindFullscreen(this.bloomBlurProgram, target.framebuffer, width, height, () => {
      this.bindTexture(this.bloomBlurProgram, 'u_sourceTexture', source, 0);
      gl.uniform2f(gl.getUniformLocation(this.bloomBlurProgram, 'u_texelSize'), 1 / width, 1 / height);
      gl.uniform2f(gl.getUniformLocation(this.bloomBlurProgram, 'u_direction'), direction[0], direction[1]);
    });
    blur(this.bloomA.texture, this.bloomB, [1, 0]);
    blur(this.bloomB.texture, this.bloomA, [0, 1]);
    return this.bloomA.texture;
  }

  renderPost(bloomTexture) {
    const gl = this.gl;
    this.bindFullscreen(this.postProgram, this.postTarget.framebuffer, this.width, this.height, () => {
      this.bindTexture(this.postProgram, 'u_colorTexture', this.lightingTarget.texture, 0);
      this.bindTexture(this.postProgram, 'u_bloomTexture', bloomTexture, 1);
      gl.uniform1f(gl.getUniformLocation(this.postProgram, 'u_bloomStrength'), this.bloomEnabled ? 0.72 : 0.0);
      gl.uniform1f(gl.getUniformLocation(this.postProgram, 'u_vignetteStrength'), 0.18);
    });
  }

  cameraMatrices(player, yaw, pitch, zoom = 1) {
    const zoomFactor = Math.max(0.65, Math.min(1.5, Number(zoom) || 1));
    const forward = [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const target = [player.x + forward[0] * 3.3 / zoomFactor, 1.1 + forward[1] * 2.2 / zoomFactor, player.z + forward[2] * 3.3 / zoomFactor];
    const eye = [player.x - forward[0] * 4.2 / zoomFactor, 1.1 - forward[1] * 4.2 / zoomFactor, player.z - forward[2] * 4.2 / zoomFactor];
    const view = lookAt(eye, target);
    const projection = perspective(Math.PI / 3.1, this.width / this.height, 0.08, 140);
    return { view, viewProjection: multiply4(projection, view), eye };
  }

  colliderVertices(scene, assets, gridSize) {
    const result = [];
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    scene.forEach((node) => {
      const asset = this.assetFor(node, assets);
      if (!asset || asset.collider === 'Trigger' || asset.shape === 'tile') return;
      const position = this.sceneCoordinates(node, gridSize);
      const size = dimensionsForAsset(asset, gridSize);
      const halfX = asset.shape === 'wall' || asset.shape === 'door' ? size[0] * 0.5 : Math.max(0.3, size[0] * 0.52);
      const halfZ = asset.shape === 'wall' || asset.shape === 'door' ? Math.max(0.26, size[2] * 0.58) : Math.max(0.3, size[2] * 0.52);
      const bottom = position.y;
      const top = position.y + Math.max(size[1], 0.5);
      const angle = Number(node.rotationY ?? node.rotation_y ?? 0) * Math.PI / 180;
      const corners = [];
      for (const y of [bottom, top]) for (const [x, z] of [[-halfX, -halfZ], [halfX, -halfZ], [halfX, halfZ], [-halfX, halfZ]]) {
        const rx = x * Math.cos(angle) + z * Math.sin(angle);
        const rz = -x * Math.sin(angle) + z * Math.cos(angle);
        corners.push([position.x + rx, y, position.z + rz]);
      }
      edges.forEach(([a, b]) => result.push(...corners[a], ...corners[b]));
    });
    return new Float32Array(result);
  }

  drawColliderOverlay(scene, assets, gridSize, viewProjection, jitter) {
    const vertices = this.colliderVertices(scene, assets, gridSize);
    if (!vertices.length) return false;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.colliderProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colliderBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.colliderProgram, 'u_viewProjection'), false, viewProjection);
    gl.uniform2f(gl.getUniformLocation(this.colliderProgram, 'u_jitter'), jitter[0], jitter[1]);
    gl.uniform4f(gl.getUniformLocation(this.colliderProgram, 'u_color'), 1.0, 0.38, 0.15, 0.76);
    gl.lineWidth(1);
    gl.drawArrays(gl.LINES, 0, vertices.length / 3);
    gl.disable(gl.BLEND);
    return true;
  }

  render({ scene = [], assets = [], gridSize = 2, player = { x: 0, z: 0, yaw: 0 }, pitch = 0.28, showColliders = false, time = 0, wireframeOnly = false, showPlayer = true, showGround = true, zoom = 1 }) {
    const gl = this.gl;
    this.resize();
    const started = performance.now();
    const safeGridSize = Math.max(0.25, Number(gridSize) || 2);
    const jitter = this.aa.getJitter(this.width, this.height);
    const previousJitter = this.aa.previousJitter || [0, 0];
    const camera = this.cameraMatrices(player, player.yaw || 0, pitch, zoom);
    const previousViewProjection = this.previousViewProjection || camera.viewProjection;
    const instanceData = this.createInstances(wireframeOnly ? [] : scene, wireframeOnly ? [] : assets, safeGridSize, player, { showPlayer: showPlayer && !wireframeOnly, showGround });
    const instanceCount = instanceData.length / 15;
    const wantsMsaa = this.aa.mode === 'msaa' && this.msaaGbuffer?.framebuffer;
    const gbufferFramebuffer = wantsMsaa ? this.msaaGbuffer.framebuffer : this.gbuffer.framebuffer;
    this.beginGBuffer(gbufferFramebuffer);
    this.bindGBufferGeometry(this.gbufferProgram, instanceData, instanceCount, camera.view, camera.viewProjection, previousViewProjection, jitter, previousJitter);
    if (wantsMsaa) this.resolveMsaaGBuffer();
    const aoTexture = this.ssaoEnabled ? this.ssao.render(this.gbuffer.textures[2], this.gbuffer.textures[1], this.width, this.height, 1.0) : this.neutralAo;
    this.renderLighting(aoTexture, camera.eye, time);
    const bloomTexture = this.bloomEnabled ? this.renderBloom() : this.blackTexture;
    this.renderPost(bloomTexture);
    this.aa.render(this.postTarget.texture, this.gbuffer.textures[3], this.width, this.height);
    const overlayDraw = showColliders || wireframeOnly ? this.drawColliderOverlay(scene, assets, safeGridSize, camera.viewProjection, jitter) : false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    this.previousViewProjection = camera.viewProjection;
    this.previousPlayer = { x: player.x, z: player.z };
    const triangles = scene.reduce((sum, node) => sum + (this.assetFor(node, assets)?.tris || 12), 12);
    const passDraws = 1 + (this.ssaoEnabled ? 3 : 0) + 1 + (this.bloomEnabled ? 3 : 0) + 1 + 1 + (overlayDraw ? 1 : 0);
    this.lastStats = { drawCalls: passDraws, triangles, frameTime: performance.now() - started, msaaSamples: wantsMsaa ? this.msaaGbuffer.samples : 1 };
    return this.lastStats;
  }

  dispose() {
    const gl = this.gl;
    this.ssao.dispose();
    this.aa.dispose();
    this.deleteMsaaTarget(this.msaaGbuffer);
    if (this.gbuffer) {
      this.gbuffer.textures.forEach((texture) => gl.deleteTexture(texture));
      gl.deleteFramebuffer(this.gbuffer.framebuffer);
      gl.deleteRenderbuffer(this.gbuffer.depth);
    }
    [this.lightingTarget, this.bloomA, this.bloomB, this.postTarget].forEach((target) => {
      if (target) { gl.deleteTexture(target.texture); gl.deleteFramebuffer(target.framebuffer); }
    });
    [this.fallbackAlbedo, this.fallbackNormal, this.fallbackOrm, this.neutralAo, this.blackTexture].forEach((texture) => gl.deleteTexture(texture));
    [this.quadBuffer, this.cubeVertexBuffer, this.cubeIndexBuffer, this.instanceBuffer, this.colliderBuffer].forEach((buffer) => gl.deleteBuffer(buffer));
    [this.gbufferProgram, this.lightingProgram, this.bloomExtractProgram, this.bloomBlurProgram, this.postProgram, this.copyProgram, this.colliderProgram].forEach((program) => gl.deleteProgram(program));
  }
}
