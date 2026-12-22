function disposeObject(root) {
  const materials = new Set();
  const textures = new Set();
  root?.traverse((child) => {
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

export function createLifeBuilderViewport(canvas, { t, onModel, onError } = {}) {
  const byId = (id) => document.getElementById(id);
  const THREE = window.THREE;
  let renderer;
  let scene;
  let camera;
  let controls;
  let root = null;
  let active = false;
  let frame = 0;
  let resizeFrame = 0;
  let disposed = false;
  let turntable = false;
  let previous = performance.now();
  let modelUrl = '';
  let loadToken = 0;

  function fail(error) {
    console.warn('Life Builder viewport:', error);
    onError?.(error);
  }
  function stub() {
    return { setActive() {}, setTurntable() {}, focus() {}, resize() {}, async loadUrl() { throw new Error('viewerUnavailable'); }, screenshot() { return null; }, clear() {}, destroy() {} };
  }
  if (!THREE?.WebGLRenderer || !THREE.OrbitControls || !THREE.GLTFLoader) {
    fail(new Error('threeUnavailable'));
    return stub();
  }
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#15191f');
    camera = new THREE.PerspectiveCamera(36, 1, 0.01, 500);
    controls = new THREE.OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    scene.add(new THREE.HemisphereLight('#e7efff', '#283027', 1.35));
    const key = new THREE.DirectionalLight('#fff2df', 2.2);
    key.position.set(3, 5, 4);
    key.castShadow = true;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#d5f27c', 0.85);
    rim.position.set(-3, 2, -4);
    scene.add(rim);
    const grid = new THREE.GridHelper(10, 20, '#59664a', '#303741');
    grid.name = 'groundGrid';
    grid.material.transparent = true;
    grid.material.opacity = 0.42;
    scene.add(grid);
  } catch (error) {
    fail(error);
    return stub();
  }

  function busy(message) {
    const loading = byId('lifeBuilderLoading');
    if (loading) loading.hidden = !message;
    const text = byId('lifeBuilderLoadingText');
    if (text) text.textContent = message || '';
  }
  function clear() {
    loadToken += 1;
    if (root) { scene.remove(root); disposeObject(root); }
    root = null;
    if (modelUrl.startsWith('blob:')) URL.revokeObjectURL(modelUrl);
    modelUrl = '';
    busy('');
    ['lifeBuilderMeshCount', 'lifeBuilderVertexCount', 'lifeBuilderTriangleCount', 'lifeBuilderMaterialCount'].forEach((id) => { const node = byId(id); if (node) node.textContent = '—'; });
  }
  function focus() {
    if (!root) return;
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxSize = Math.max(size.x, size.y, size.z, 0.1);
    const distance = maxSize * (camera.aspect < 0.8 ? 2.25 : 1.75);
    controls.target.copy(center);
    camera.near = Math.max(0.001, maxSize / 1000);
    camera.far = Math.max(100, maxSize * 100);
    camera.position.set(center.x + distance * 0.55, center.y + size.y * 0.12, center.z + distance);
    camera.updateProjectionMatrix();
    controls.minDistance = maxSize * 0.12;
    controls.maxDistance = maxSize * 15;
    controls.update();
    const grid = scene.getObjectByName('groundGrid');
    if (grid) grid.position.y = box.min.y - Math.max(0.001, maxSize * 0.002);
  }
  function inspect() {
    let meshes = 0;
    let vertices = 0;
    let triangles = 0;
    const materials = new Set();
    root.updateMatrixWorld(true);
    root.traverse((child) => {
      if (!child.isMesh) return;
      meshes += 1;
      const count = child.geometry?.attributes?.position?.count || 0;
      vertices += count;
      triangles += child.geometry?.index ? child.geometry.index.count / 3 : count / 3;
      const list = Array.isArray(child.material) ? child.material : [child.material];
      list.filter(Boolean).forEach((material) => materials.add(material));
    });
    const values = { lifeBuilderMeshCount: meshes, lifeBuilderVertexCount: vertices.toLocaleString(), lifeBuilderTriangleCount: Math.round(triangles).toLocaleString(), lifeBuilderMaterialCount: materials.size };
    Object.entries(values).forEach(([id, value]) => { const node = byId(id); if (node) node.textContent = String(value); });
    return { meshes, vertices, triangles: Math.round(triangles), materials: materials.size };
  }
  async function loadUrl(url, name = 'generated-model.glb') {
    if (!url) throw new Error('modelRequired');
    const token = ++loadToken;
    let retainUrl = false;
    busy(t('lifeBuilder.loadingModel', { name }));
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`modelHttp${response.status}`);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 20 || new DataView(buffer).getUint32(0, true) !== 0x46546c67) throw new Error('invalidGlb');
      if (token !== loadToken) return null;
      const gltf = await new Promise((resolve, reject) => new THREE.GLTFLoader().parse(buffer, '', resolve, reject));
      if (token !== loadToken) return null;
      if (root) { scene.remove(root); disposeObject(root); }
      if (modelUrl.startsWith('blob:')) URL.revokeObjectURL(modelUrl);
      root = new THREE.Group();
      root.name = name;
      root.add(gltf.scene);
      scene.add(root);
      modelUrl = url.startsWith('blob:') ? url : '';
      retainUrl = Boolean(modelUrl);
      root.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
      const stats = inspect();
      focus();
      onModel?.({ name, url, stats });
      return stats;
    } finally {
      if (url.startsWith('blob:') && !retainUrl) URL.revokeObjectURL(url);
      if (token === loadToken) busy('');
    }
  }
  function render(now) {
    if (disposed || !active || document.hidden) { frame = 0; return; }
    const delta = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (turntable && root && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) root.rotation.y += delta * 0.25;
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  }
  function start() {
    if (!frame && active && !document.hidden && !disposed) { previous = performance.now(); frame = requestAnimationFrame(render); }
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
  const observer = new ResizeObserver(() => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(resize); });
  observer.observe(canvas.parentElement);
  const visibility = () => { if (!active) return; if (document.hidden && frame) { cancelAnimationFrame(frame); frame = 0; } else start(); };
  document.addEventListener('visibilitychange', visibility);
  resize();
  return {
    loadUrl,
    clear,
    focus,
    resize,
    setTurntable(value) { turntable = Boolean(value); },
    setActive(value) { active = Boolean(value); if (active) { resize(); start(); } else if (frame) { cancelAnimationFrame(frame); frame = 0; } },
    screenshot() { if (!root) return null; renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); },
    destroy() { disposed = true; clear(); cancelAnimationFrame(frame); cancelAnimationFrame(resizeFrame); observer.disconnect(); document.removeEventListener('visibilitychange', visibility); controls.dispose(); renderer.dispose(); },
  };
}
