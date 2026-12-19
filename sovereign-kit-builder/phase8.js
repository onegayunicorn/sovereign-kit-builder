import {
  GBUFFER_VERTEX_SHADER,
  GBUFFER_FRAGMENT_SHADER,
  PBR_FORWARD_FRAGMENT_SHADER,
  FXAA_FRAGMENT_SHADER,
  SSAO_FRAGMENT_SHADER,
  POST_ACES_BLOOM_FRAGMENT_SHADER,
} from './phase8_shaders.js';
import { buildStandaloneRuntime } from './web_runtime_exporter.js';

export function createPhase8({ t, getSimulator }) {
  const byId = (id) => document.getElementById(id);
  const text = (id, value) => { const node = byId(id); if (node) node.textContent = value; };

  function refresh() {
    const engine = getSimulator();
    if (!engine) {
      text('graphicsRenderer', t('phase8.rendererUnavailable'));
      text('graphicsAaState', t('phase8.statusWaiting'));
      text('graphicsResolution', '—');
      text('graphicsFrameTime', '—');
      text('graphicsStatus', t('phase8.statusWaiting'));
      return;
    }
    const info = engine.getGraphicsInfo();
    const modeKey = `phase8.mode.${info.antialiasing}`;
    text('graphicsRenderer', info.renderer || t('phase8.rendererUnavailable'));
    text('graphicsAaState', t(modeKey));
    text('graphicsResolution', `${info.width} × ${info.height}`);
    text('graphicsFrameTime', `${engine.getLastFrameTime().toFixed(1)} ms`);
    text('graphicsStatus', t(info.hdr ? 'phase8.statusHdr' : 'phase8.statusFallback'));
    text('graphicsSsaoState', t(info.ssao ? 'phase8.enabled' : 'phase8.disabled'));
    text('graphicsBloomState', t(info.bloom ? 'phase8.enabled' : 'phase8.disabled'));
    const badge = byId('graphicsPipelineBadge');
    if (badge) {
      if (info.antialiasing === 'msaa' && info.msaaSamples > 1) badge.textContent = t('phase8.msaaBadge', { samples: info.msaaSamples });
      else if (info.antialiasing === 'msaa') badge.textContent = t('phase8.msaaUnavailable');
      else badge.textContent = t('phase8.pbrBadge');
    }
  }

  function applySettings() {
    const engine = getSimulator();
    if (!engine) return;
    engine.setAAMode(byId('graphicsAAMode')?.value || 'fxaa');
    engine.setGraphicsFeature('ssao', Boolean(byId('graphicsSsaoToggle')?.checked));
    engine.setGraphicsFeature('bloom', Boolean(byId('graphicsBloomToggle')?.checked));
    refresh();
  }

  function resetHistory() {
    const engine = getSimulator();
    engine?.resetTemporalHistory();
    refresh();
    text('graphicsStatus', t('phase8.historyReset'));
  }

  function bind() {
    byId('graphicsAAMode')?.addEventListener('change', applySettings);
    byId('graphicsSsaoToggle')?.addEventListener('change', applySettings);
    byId('graphicsBloomToggle')?.addEventListener('change', applySettings);
    byId('graphicsResetHistoryButton')?.addEventListener('click', resetHistory);
    if (getSimulator()) applySettings();
    else refresh();
  }

  return { bind, refresh, applySettings };
}

export function getPhase8Files() {
  const pipelineSource = `export const PHASE_8_PASSES = Object.freeze(['gbuffer', 'ssao', 'deferred-pbr', 'bloom', 'aces-tone-map', 'anti-aliasing']);
export function createMrtTarget(gl, width, height) {
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  const textures = [];
  for (let index = 0; index < 4; index += 1) {
    const texture = gl.createTexture(); textures.push(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0);
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
  const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('MRT target unavailable');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { framebuffer, textures, depth, width, height };
}
export const pbrConventions = Object.freeze({ orm: { r: 'ambient occlusion', g: 'roughness', b: 'metallic' }, colorSpace: 'linear-light', toneMap: 'ACES' });`;
  const aaSource = `export const AA_MODES = Object.freeze(['off', 'msaa', 'fxaa', 'taa']);
export function halton(index, base) { let result = 0, fraction = 1 / base; while (index > 0) { result += fraction * (index % base); index = Math.floor(index / base); fraction /= base; } return result; }
export function temporalJitter(frame, width, height) { const sample = frame % 8 + 1; return [2 * (halton(sample, 2) - 0.5) / width, 2 * (halton(sample, 3) - 0.5) / height]; }
export function setAntiAliasingMode(renderer, mode) { if (!AA_MODES.includes(mode)) throw new Error('Unsupported AA mode'); renderer.setMode(mode); }`;
  const ssaoSource = `export function generateHemisphereKernel(size = 16, seed = 481516) {
  let state = seed >>> 0; const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const result = [];
  for (let i = 0; i < size; i += 1) { let x = random() * 2 - 1, y = random() * 2 - 1, z = random(); const length = Math.hypot(x, y, z) || 1; const scale = 0.1 + (i / size) ** 2 * 0.9; result.push([x / length * scale, y / length * scale, z / length * scale]); }
  return result;
}
export const ssaoDefaults = Object.freeze({ samples: 16, radiusPixels: 12, worldRadius: 2.2, bilateralBlur: true });`;
  const runtimeHtml = buildStandaloneRuntime({
    scene_name: 'Sector_04_Graphics_Starter',
    grid_size_meters: 2,
    layout: [
      { asset_id: 'floor_grate_2x2m', grid_pos: [0, 0, 0], rotation_y: 0 },
      { asset_id: 'floor_grate_2x2m', grid_pos: [1, 0, 0], rotation_y: 0 },
      { asset_id: 'wall_panel_solid_4m', grid_pos: [-1, 0, 2], rotation_y: 0 },
      { asset_id: 'airlock_bulkhead_door', grid_pos: [1, 0, 2], rotation_y: 90 },
      { asset_id: 'crate_cargo_heavy', grid_pos: [0, 0, 1], rotation_y: 0 },
    ],
  }, 'Sovereign Graphics Runtime', { antialiasing: 'fxaa', ssao: true, bloom: true });
  return [
    { path: 'Engine/Shaders/pbr_vertex.glsl', group: 'Phase 8 graphics', type: 'GLSL', content: GBUFFER_VERTEX_SHADER },
    { path: 'Engine/Shaders/pbr_fragment.glsl', group: 'Phase 8 graphics', type: 'GLSL', content: PBR_FORWARD_FRAGMENT_SHADER },
    { path: 'Engine/Shaders/gbuffer_fragment.glsl', group: 'Phase 8 graphics', type: 'GLSL', content: GBUFFER_FRAGMENT_SHADER },
    { path: 'Engine/Shaders/fxaa_filter.glsl', group: 'Phase 8 graphics', type: 'GLSL', content: FXAA_FRAGMENT_SHADER },
    { path: 'Engine/Shaders/ssao_core.glsl', group: 'Phase 8 graphics', type: 'GLSL', content: SSAO_FRAGMENT_SHADER },
    { path: 'Engine/Shaders/post_aces_bloom.glsl', group: 'Phase 8 graphics', type: 'GLSL', content: POST_ACES_BLOOM_FRAGMENT_SHADER },
    { path: 'Engine/Pipeline/graphics_pipeline.js', group: 'Phase 8 graphics', type: 'JS', content: pipelineSource },
    { path: 'Engine/Pipeline/anti_aliasing.js', group: 'Phase 8 graphics', type: 'JS', content: aaSource },
    { path: 'Engine/Pipeline/ssao_pass.js', group: 'Phase 8 graphics', type: 'JS', content: ssaoSource },
    { path: 'Engine/Export/StandaloneRuntime.html', group: 'Phase 8 graphics', type: 'HTML', content: runtimeHtml },
    { path: 'Engine/graphics_manifest.json', group: 'Phase 8 graphics', type: 'JSON', content: JSON.stringify({ phase: 8, renderer: 'WebGL 2 deferred PBR', gbuffer: ['albedo-roughness', 'normal-metallic', 'world-position-depth', 'motion-vectors'], passes: ['SSAO', 'bilateral blur', 'Cook-Torrance GGX', 'bloom', 'ACES', 'FXAA/TAA/MSAA'], orm: { r: 'ambient occlusion', g: 'roughness', b: 'metallic' }, taa: { jitter: 'Halton(2,3)', samples: 8, historyClamp: '3x3 neighborhood' } }, null, 2) },
  ];
}
