import { FULLSCREEN_VERTEX_SHADER, SSAO_FRAGMENT_SHADER, SSAO_BLUR_FRAGMENT_SHADER } from './phase8_shaders.js';

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'SSAO shader compilation failed');
  return shader;
}

function createProgram(gl, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'SSAO program link failed');
  return program;
}

function createTarget(gl, width, height) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('SSAO framebuffer is incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { texture, framebuffer, width, height };
}

function resizeTarget(gl, target, width, height) {
  target.width = width;
  target.height = height;
  gl.bindTexture(gl.TEXTURE_2D, target.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
}

export class SSAOPass {
  constructor(gl, width = 1, height = 1) {
    this.gl = gl;
    this.kernel = this.generateHemisphereKernel(16);
    this.noiseTexture = this.generateNoiseTexture();
    this.aoProgram = createProgram(gl, SSAO_FRAGMENT_SHADER);
    this.blurProgram = createProgram(gl, SSAO_BLUR_FRAGMENT_SHADER);
    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.resize(width, height);
  }

  random() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  generateHemisphereKernel(size) {
    this.seed = 481516;
    const kernel = new Float32Array(size * 3);
    for (let index = 0; index < size; index += 1) {
      let x = this.random() * 2 - 1;
      let y = this.random() * 2 - 1;
      let z = this.random();
      const length = Math.hypot(x, y, z) || 1;
      const scale = 0.1 + Math.pow(index / size, 2) * 0.9;
      kernel[index * 3] = x / length * scale;
      kernel[index * 3 + 1] = y / length * scale;
      kernel[index * 3 + 2] = z / length * scale;
    }
    return kernel;
  }

  generateNoiseTexture() {
    const gl = this.gl;
    this.seed = 173205;
    const data = new Uint8Array(4 * 4 * 4);
    for (let index = 0; index < 16; index += 1) {
      const angle = this.random() * Math.PI * 2;
      data[index * 4] = Math.round((Math.cos(angle) * 0.5 + 0.5) * 255);
      data[index * 4 + 1] = Math.round((Math.sin(angle) * 0.5 + 0.5) * 255);
      data[index * 4 + 2] = 128;
      data[index * 4 + 3] = 255;
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 4, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return texture;
  }

  resize(width, height) {
    const gl = this.gl;
    this.width = Math.max(1, Math.ceil(width / 2));
    this.height = Math.max(1, Math.ceil(height / 2));
    if (!this.rawTarget) {
      this.rawTarget = createTarget(gl, this.width, this.height);
      this.blurTarget = createTarget(gl, this.width, this.height);
      this.finalTarget = createTarget(gl, this.width, this.height);
    } else {
      resizeTarget(gl, this.rawTarget, this.width, this.height);
      resizeTarget(gl, this.blurTarget, this.width, this.height);
      resizeTarget(gl, this.finalTarget, this.width, this.height);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  bindTexture(program, name, texture, unit) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }

  draw(program, framebuffer, width, height, setup) {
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

  render(positionTexture, normalTexture, fullWidth, fullHeight, strength = 1) {
    const gl = this.gl;
    this.draw(this.aoProgram, this.rawTarget.framebuffer, this.width, this.height, () => {
      this.bindTexture(this.aoProgram, 'u_positionTexture', positionTexture, 0);
      this.bindTexture(this.aoProgram, 'u_normalTexture', normalTexture, 1);
      this.bindTexture(this.aoProgram, 'u_noiseTexture', this.noiseTexture, 2);
      gl.uniform3fv(gl.getUniformLocation(this.aoProgram, 'u_kernel[0]'), this.kernel);
      gl.uniform2f(gl.getUniformLocation(this.aoProgram, 'u_texelSize'), 1 / fullWidth, 1 / fullHeight);
      gl.uniform2f(gl.getUniformLocation(this.aoProgram, 'u_noiseScale'), this.width / 4, this.height / 4);
      gl.uniform1f(gl.getUniformLocation(this.aoProgram, 'u_radius'), 12.0);
      gl.uniform1f(gl.getUniformLocation(this.aoProgram, 'u_worldRadius'), 2.2);
      gl.uniform1f(gl.getUniformLocation(this.aoProgram, 'u_bias'), 0.025);
      gl.uniform1f(gl.getUniformLocation(this.aoProgram, 'u_strength'), strength);
      gl.uniform1i(gl.getUniformLocation(this.aoProgram, 'u_floatPosition'), this.floatPosition ? 1 : 0);
    });
    const blur = (source, target, direction) => this.draw(this.blurProgram, target.framebuffer, this.width, this.height, () => {
      this.bindTexture(this.blurProgram, 'u_sourceTexture', source, 0);
      this.bindTexture(this.blurProgram, 'u_positionTexture', positionTexture, 1);
      this.bindTexture(this.blurProgram, 'u_normalTexture', normalTexture, 2);
      gl.uniform2f(gl.getUniformLocation(this.blurProgram, 'u_texelSize'), 1 / this.width, 1 / this.height);
      gl.uniform2f(gl.getUniformLocation(this.blurProgram, 'u_direction'), direction[0], direction[1]);
      gl.uniform1i(gl.getUniformLocation(this.blurProgram, 'u_floatPosition'), this.floatPosition ? 1 : 0);
    });
    blur(this.rawTarget.texture, this.blurTarget, [1, 0]);
    blur(this.blurTarget.texture, this.finalTarget, [0, 1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return this.finalTarget.texture;
  }

  dispose() {
    const gl = this.gl;
    [this.rawTarget, this.blurTarget, this.finalTarget].forEach((target) => {
      if (target) { gl.deleteFramebuffer(target.framebuffer); gl.deleteTexture(target.texture); }
    });
    gl.deleteTexture(this.noiseTexture);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteProgram(this.aoProgram);
    gl.deleteProgram(this.blurProgram);
  }
}
