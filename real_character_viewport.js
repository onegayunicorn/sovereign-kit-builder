const MODEL_LIMITS = { glb: 50, gltf: 50, obj: 25 };

function extensionOf(name) {
  return String(name || '').split('.').pop().toLowerCase();
}

function disposeObject(object) {
  const materials = new Set();
  const textures = new Set();
  object?.traverse((child) => {
    child.geometry?.dispose();
    const list = Array.isArray(child.material) ? child.material : [child.material];
    list.filter(Boolean).forEach((material) => {
      materials.add(material);
      Object.values(material).forEach((value) => { if (value?.isTexture) textures.add(value); });
    });
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
}

export function createRealCharacterViewport(canvas, { t, onError, onModel, onProgress } = {}) {
  const byId = (id) => document.getElementById(id);
  const translate = (key, values) => t?.(key, values) ?? key;
  const THREE = window.THREE;
  let renderer;
  let controls;
  let scene;
  let camera;
  let modelRoot = null;
  let mixer = null;
  let currentAction = null;
  let currentModel = null;
  let pageActive = false;
  let frame = 0;
  let resizeFrame = 0;
  let loadToken = 0;
  let disposed = false;
  let previous = performance.now();
  let settings = { exposure: 1, lightIntensity: 2, roughness: 0.65, metalness: 0, wireframe: false, grid: true, background: 'studio', turntable: false, playbackSpeed: 1 };
  let keyLight;
  let grid;
  let materialRecords = [];
  const activeUrls = new Set();

  function fail(error) {
    console.warn('Real Character viewport:', error);
    onError?.(error);
  }

  if (!THREE || !THREE.OrbitControls) {
    fail(new Error('threeUnavailable'));
    return stub();
  }
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(36, 1, 0.01, 200);
    controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.05;
    controls.maxDistance = 100;
    scene.add(new THREE.HemisphereLight('#dcecff', '#283027', 1.15));
    keyLight = new THREE.DirectionalLight('#fff2df', settings.lightIntensity);
    keyLight.position.set(3, 5, 4);
    keyLight.castShadow = true;
    scene.add(keyLight);
    const rim = new THREE.DirectionalLight('#d5f27c', 0.8);
    rim.position.set(-3, 2, -4);
    scene.add(rim);
    grid = new THREE.GridHelper(10, 20, '#59664a', '#303741');
    grid.material.transparent = true;
    grid.material.opacity = 0.45;
    scene.add(grid);
  } catch (error) {
    fail(error);
    return stub();
  }

  function stub() {
    return { setActive() {}, setSettings() {}, focus() {}, resize() {}, async loadFiles() { throw new Error('viewerUnavailable'); }, playClip() {}, screenshot() { return null; }, getSettings() { return { ...settings }; }, destroy() {} };
  }

  function setBusy(message) {
    const loading = byId('realCharacterLoading');
    if (loading) loading.hidden = !message;
    const text = byId('realCharacterLoadingText');
    if (text) text.textContent = message || '';
  }

  function updateModelStats(root, animations = []) {
    let meshes = 0;
    let vertices = 0;
    let triangles = 0;
    const materials = new Set();
    root.updateMatrixWorld(true);
    root.traverse((child) => {
      if (!child.isMesh) return;
      meshes += 1;
      const geometry = child.geometry;
      const count = geometry?.attributes?.position?.count || 0;
      vertices += count;
      triangles += geometry?.index ? geometry.index.count / 3 : count / 3;
      const list = Array.isArray(child.material) ? child.material : [child.material];
      list.filter(Boolean).forEach((material) => materials.add(material));
    });
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const dimensions = [size.x, size.y, size.z].every(Number.isFinite) ? `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}` : '—';
    const stats = { meshes, vertices, triangles: Math.round(triangles), materials: materials.size, animations: animations.length, dimensions, size: size.toArray(), center: center.toArray() };
    const values = { realCharacterMeshCount: meshes, realCharacterVertexCount: vertices.toLocaleString(), realCharacterTriangleCount: Math.round(triangles).toLocaleString(), realCharacterMaterialCount: materials.size, realCharacterAnimationCount: animations.length, realCharacterDimensions: dimensions };
    Object.entries(values).forEach(([id, value]) => { const node = byId(id); if (node) node.textContent = String(value); });
    return stats;
  }

  function focus() {
    if (!modelRoot) return;
    const box = new THREE.Box3().setFromObject(modelRoot);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxSize = Math.max(size.x, size.y, size.z, 0.1);
    const distance = maxSize * 1.85;
    controls.target.copy(center);
    camera.near = Math.max(0.001, maxSize / 1000);
    camera.far = Math.max(100, maxSize * 100);
    camera.position.set(center.x + distance * 0.65, center.y + size.y * 0.12, center.z + distance);
    camera.updateProjectionMatrix();
    controls.minDistance = maxSize * 0.15;
    controls.maxDistance = maxSize * 12;
    controls.update();
    grid.position.y = box.min.y - Math.max(0.001, maxSize * 0.002);
  }

  function applyMaterials() {
    materialRecords.forEach(({ material, roughness, metalness, wireframe }) => {
      if ('roughness' in material) material.roughness = settings.roughness;
      else material.userData.rcOriginalRoughness = roughness;
      if ('metalness' in material) material.metalness = settings.metalness;
      material.wireframe = settings.wireframe;
      material.needsUpdate = true;
    });
  }

  function setSettings(next) {
    settings = { ...settings, ...next };
    renderer.toneMappingExposure = settings.exposure;
    keyLight.intensity = settings.lightIntensity;
    grid.visible = settings.grid;
    const colors = { studio: '#11161c', light: '#d9dee2', transparent: '#11161c' };
    scene.background = settings.background === 'transparent' ? null : new THREE.Color(colors[settings.background] || colors.studio);
    grid.material.color.set(settings.background === 'light' ? '#68717d' : '#59664a');
    applyMaterials();
    if (currentAction) currentAction.timeScale = settings.playbackSpeed;
    const pairs = [['Exposure', settings.exposure.toFixed(2)], ['LightIntensity', settings.lightIntensity.toFixed(2)], ['Roughness', settings.roughness.toFixed(2)], ['Metalness', settings.metalness.toFixed(2)], ['PlaybackSpeed', `${settings.playbackSpeed.toFixed(2)}×`]];
    pairs.forEach(([name, value]) => { const node = byId(`realCharacter${name}Value`); if (node) node.textContent = value; });
  }

  function collectMaterials(root) {
    const materials = new Set();
    root.traverse((child) => {
      if (!child.isMesh) return;
      const list = Array.isArray(child.material) ? child.material : [child.material];
      list.filter(Boolean).forEach((material) => materials.add(material));
    });
    materialRecords = [...materials].map((material) => ({ material, roughness: material.roughness, metalness: material.metalness, wireframe: material.wireframe }));
    applyMaterials();
  }

  function clearModel() {
    if (currentAction) currentAction.stop();
    currentAction = null;
    mixer = null;
    if (modelRoot) {
      scene.remove(modelRoot);
      disposeObject(modelRoot);
    }
    modelRoot = null;
    currentModel = null;
    materialRecords = [];
    activeUrls.forEach((url) => URL.revokeObjectURL(url));
    activeUrls.clear();
  }

  function prepareObject(root, animations, name) {
    clearModel();
    modelRoot = new THREE.Group();
    modelRoot.name = name;
    modelRoot.add(root);
    scene.add(modelRoot);
    currentModel = { name, root: modelRoot, animations };
    collectMaterials(modelRoot);
    const stats = updateModelStats(modelRoot, animations);
    if (animations.length) {
      mixer = new THREE.AnimationMixer(modelRoot);
      const select = byId('realCharacterClip');
      if (select) {
        select.replaceChildren();
        animations.forEach((clip, index) => {
          const option = document.createElement('option');
          option.value = String(index);
          option.textContent = clip.name || translate('realCharacter.unnamedClip', { number: index + 1 });
          select.append(option);
        });
      }
    }
    focus();
    setSettings(settings);
    onModel?.(currentModel, stats);
    return stats;
  }

  function fileUrl(file, urls) {
    const url = URL.createObjectURL(file);
    urls.push(url);
    return url;
  }

  function dependencyMap(files, urls) {
    const map = new Map();
    files.forEach((file) => {
      const normalized = String(file.webkitRelativePath || file.name).replaceAll('\\', '/').split('/').pop().toLowerCase();
      const url = fileUrl(file, urls);
      map.set(normalized, url);
      map.set(String(file.name).toLowerCase(), url);
    });
    return map;
  }

  async function loadGltf(file, dependencies, token, urls) {
    if (!THREE.GLTFLoader) throw new Error('loaderUnavailable');
    const manager = new THREE.LoadingManager();
    const dependencyUrls = dependencyMap(dependencies, urls);
    manager.setURLModifier((url) => {
      const clean = String(url).split(/[?#]/)[0].replaceAll('\\', '/').split('/').pop().toLowerCase();
      return dependencyUrls.get(clean) || url;
    });
    const buffer = await file.arrayBuffer();
    if (token !== loadToken) throw new Error('stale');
    const text = extensionOf(file.name) === 'gltf' ? new TextDecoder().decode(buffer) : '';
    const data = extensionOf(file.name) === 'gltf' ? JSON.parse(text) : buffer;
    const loader = new THREE.GLTFLoader(manager);
    const resourcePath = dependencyUrls.size ? 'https://sovereign.local/' : '';
    const json = extensionOf(file.name) === 'gltf' ? JSON.parse(text) : null;
    if (json) {
      const remap = (item) => {
        if (!item || typeof item.uri !== 'string' || /^(data:|blob:|https?:)/i.test(item.uri)) return;
        const clean = item.uri.split(/[?#]/)[0].replaceAll('\\', '/').split('/').pop().toLowerCase();
        if (dependencyUrls.has(clean)) item.uri = dependencyUrls.get(clean);
      };
      (json.buffers || []).forEach(remap);
      (json.images || []).forEach(remap);
    }
    return new Promise((resolve, reject) => {
      loader.parse(extensionOf(file.name) === 'gltf' ? JSON.stringify(json) : data, resourcePath, (gltf) => resolve({ root: gltf.scene, animations: gltf.animations || [] }), reject);
    });
  }

  async function loadObj(file, dependencies, token, urls) {
    if (!THREE.OBJLoader || !THREE.MTLLoader) throw new Error('loaderUnavailable');
    const text = await file.text();
    if (token !== loadToken) throw new Error('stale');
    const mtlFile = dependencies.find((item) => extensionOf(item.name) === 'mtl');
    const objText = text.replace(/^\s*mtllib\s+(.+)$/gim, (match, name) => {
      const clean = String(name).trim().split(/[?#]/)[0].replaceAll('\\', '/').split('/').pop().toLowerCase();
      const matchFile = dependencies.find((item) => String(item.name).toLowerCase() === clean && extensionOf(item.name) === 'mtl');
      return matchFile ? `mtllib ${fileUrl(matchFile, urls)}` : match;
    });
    const dependencyUrls = dependencyMap(dependencies.filter((item) => item !== mtlFile), urls);
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      if (/^blob:/i.test(String(url))) return url;
      return dependencyUrls.get(String(url).split(/[?#]/)[0].split('/').pop().toLowerCase()) || url;
    });
    const loader = new THREE.OBJLoader(manager);
    if (mtlFile) {
      const mtlLoader = new THREE.MTLLoader(manager);
      mtlLoader.setMaterialOptions({ side: THREE.DoubleSide });
      const mtlText = (await mtlFile.text()).replace(/^\s*(?:map_\w+|map)\s+(.+)$/gim, (match, name) => {
        const clean = String(name).trim().split(/\s+/).pop().split(/[?#]/)[0].replaceAll('\\', '/').split('/').pop().toLowerCase();
        return dependencyUrls.has(clean) ? match.replace(String(name).trim().split(/\s+/).pop(), dependencyUrls.get(clean)) : match;
      });
      const materials = mtlLoader.parse(mtlText, '');
      materials.preload();
      loader.setMaterials(materials);
    }
    const root = loader.parse(objText);
    return { root, animations: [] };
  }

  async function loadFiles(modelFile, dependencies = []) {
    if (!modelFile) throw new Error('modelRequired');
    const extension = extensionOf(modelFile.name);
    const limit = MODEL_LIMITS[extension];
    if (!limit) throw new Error('formatUnsupported');
    if (modelFile.size > limit * 1024 * 1024) throw new Error('fileTooLarge');
    if (dependencies.some((file) => file.size > 25 * 1024 * 1024)) throw new Error('dependencyTooLarge');
    const token = ++loadToken;
    const urls = [];
    let succeeded = false;
    setBusy(translate('realCharacter.loading', { name: modelFile.name }));
    try {
      const result = extension === 'obj' ? await loadObj(modelFile, dependencies, token, urls) : await loadGltf(modelFile, dependencies, token, urls);
      if (token !== loadToken) return null;
      const stats = prepareObject(result.root, result.animations, modelFile.name);
      urls.forEach((url) => activeUrls.add(url));
      succeeded = true;
      return stats;
    } finally {
      if (!succeeded) urls.forEach((url) => URL.revokeObjectURL(url));
      if (token === loadToken) setBusy('');
      onProgress?.(false);
    }
  }

  function playClip(index, play) {
    if (!mixer || !currentModel?.animations?.length) return false;
    if (currentAction) currentAction.stop();
    currentAction = null;
    if (play) {
      const clip = currentModel.animations[index] || currentModel.animations[0];
      currentAction = mixer.clipAction(clip);
      currentAction.reset().setLoop(THREE.LoopRepeat, Infinity);
      currentAction.timeScale = settings.playbackSpeed;
      currentAction.play();
    }
    return Boolean(currentAction);
  }

  function render(now) {
    if (disposed || !pageActive || document.hidden) { frame = 0; return; }
    const delta = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (mixer && currentAction) mixer.update(delta);
    if (settings.turntable && modelRoot && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) modelRoot.rotation.y += delta * 0.25;
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  }

  function start() {
    if (!frame && pageActive && !document.hidden && !disposed) {
      previous = performance.now();
      frame = requestAnimationFrame(render);
    }
  }

  function resize() {
    if (disposed) return;
    const bounds = canvas.parentElement.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const width = Math.round(bounds.width);
    const height = Math.round(bounds.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.8 ? 48 : 36;
    camera.updateProjectionMatrix();
  }

  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(resize);
  });
  observer.observe(canvas.parentElement);
  const visibility = () => { if (!pageActive) return; if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; } else start(); };
  document.addEventListener('visibilitychange', visibility);
  setSettings(settings);
  resize();

  return {
    async loadFiles(...args) { return loadFiles(...args); },
    setActive(next) { pageActive = Boolean(next); if (pageActive) { resize(); start(); } else if (frame) { cancelAnimationFrame(frame); frame = 0; } },
    setSettings,
    focus,
    resize,
    playClip,
    screenshot() {
      if (!modelRoot) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    getSettings() { return { ...settings }; },
    getModelInfo() { return currentModel ? { name: currentModel.name, animations: currentModel.animations.map((clip) => clip.name) } : null; },
    destroy() {
      disposed = true;
      clearModel();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      controls.dispose();
      renderer.dispose();
    },
  };
}
