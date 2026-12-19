import { FULLSCREEN_VERTEX_SHADER, COPY_FRAGMENT_SHADER, FXAA_FRAGMENT_SHADER, TAA_FRAGMENT_SHADER } from './phase8_shaders.js';

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Anti-aliasing shader compilation failed');
  return shader;
}

function createProgram(gl, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Anti-aliasing program link failed');
  return program;
}

function createHistoryTarget(gl, width, height) {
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
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Temporal history framebuffer is incomplete');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { texture, framebuffer, width, height };
}

function resizeHistoryTarget(gl, target, width, height) {
  target.width = width;
  target.height = height;
  gl.bindTexture(gl.TEXTURE_2D, target.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
}

function halton(index, base) {
  let result = 0;
  let fraction = 1 / base;
  let value = index;
  while (value > 0) {
    result += fraction * (value % base);
    value = Math.floor(value / base);
    fraction /= base;
  }
  return result;
}

export class AntiAliasingPass {
  constructor(gl, width = 1, height = 1) {
    this.gl = gl;
    this.mode = 'fxaa';
    this.frameIndex = 0;
    this.historyValid = false;
    this.writeIndex = 0;
    this.currentJitter = [0, 0];
    this.previousJitter = [0, 0];
    this.copyProgram = createProgram(gl, COPY_FRAGMENT_SHADER);
    this.fxaaProgram = createProgram(gl, FXAA_FRAGMENT_SHADER);
    this.taaProgram = createProgram(gl, TAA_FRAGMENT_SHADER);
    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.resize(width, height);
  }

  resize(width, height) {
    const gl = this.gl;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (!this.historyTargets) this.historyTargets = [createHistoryTarget(gl, this.width, this.height), createHistoryTarget(gl, this.width, this.height)];
    else this.historyTargets.forEach((target) => resizeHistoryTarget(gl, target, this.width, this.height));
    this.resetHistory();
  }

  setMode(mode) {
    const allowed = ['off', 'msaa', 'fxaa', 'taa'];
    const next = allowed.includes(mode) ? mode : 'fxaa';
    if (next !== this.mode) {
      this.mode = next;
      this.resetHistory();
    }
  }

  resetHistory() {
    this.historyValid = false;
    this.frameIndex = 0;
    this.writeIndex = 0;
    this.currentJitter = [0, 0];
    this.previousJitter = [0, 0];
  }

  getJitter(width = this.width, height = this.height) {
    if (this.mode !== 'taa') {
      this.currentJitter = [0, 0];
      return this.currentJitter;
    }
    const sample = this.frameIndex % 8 + 1;
    this.currentJitter = [2 * (halton(sample, 2) - 0.5) / width, 2 * (halton(sample, 3) - 0.5) / height];
    return this.currentJitter;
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

  render(sourceTexture, motionTexture, width = this.width, height = this.height) {
    const gl = this.gl;
    if (this.mode === 'taa') {
      const destination = this.historyTargets[this.writeIndex];
      const history = this.historyTargets[1 - this.writeIndex];
      this.draw(this.taaProgram, destination.framebuffer, width, height, () => {
        this.bindTexture(this.taaProgram, 'u_currentTexture', sourceTexture, 0);
        this.bindTexture(this.taaProgram, 'u_historyTexture', history.texture, 1);
        this.bindTexture(this.taaProgram, 'u_motionTexture', motionTexture, 2);
        gl.uniform2f(gl.getUniformLocation(this.taaProgram, 'u_texelSize'), 1 / width, 1 / height);
        gl.uniform1i(gl.getUniformLocation(this.taaProgram, 'u_historyValid'), this.historyValid ? 1 : 0);
        gl.uniform1i(gl.getUniformLocation(this.taaProgram, 'u_floatPosition'), this.floatPosition ? 1 : 0);
      });
      this.drawCopy(destination.texture, null, width, height);
      this.historyValid = true;
      this.writeIndex = 1 - this.writeIndex;
      this.previousJitter = [...this.currentJitter];
      this.frameIndex += 1;
      return;
    }
    if (this.mode === 'fxaa') {
      this.draw(this.fxaaProgram, null, width, height, () => {
        this.bindTexture(this.fxaaProgram, 'u_colorTexture', sourceTexture, 0);
        gl.uniform2f(gl.getUniformLocation(this.fxaaProgram, 'u_texelSize'), 1 / width, 1 / height);
      });
    } else {
      this.drawCopy(sourceTexture, null, width, height);
    }
    this.historyValid = false;
    this.previousJitter = [0, 0];
  }

  drawCopy(texture, framebuffer, width, height) {
    this.draw(this.copyProgram, framebuffer, width, height, () => this.bindTexture(this.copyProgram, 'u_sourceTexture', texture, 0));
  }

  dispose() {
    const gl = this.gl;
    this.historyTargets?.forEach((target) => { gl.deleteFramebuffer(target.framebuffer); gl.deleteTexture(target.texture); });
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteProgram(this.copyProgram);
    gl.deleteProgram(this.fxaaProgram);
    gl.deleteProgram(this.taaProgram);
  }
}
