const TAU = Math.PI * 2;

function material(color, options = {}) {
  return new window.THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.02, ...options });
}

export function createCharacterViewport(canvas, { onError } = {}) {
  const THREE = window.THREE;
  if (!THREE || !THREE.OrbitControls) {
    onError?.('threeUnavailable');
    return { setState() {}, focus() {}, resize() {}, setActive() {}, destroy() {} };
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (error) {
    onError?.(error);
    return { setState() {}, focus() {}, resize() {}, setActive() {}, destroy() {} };
  }

  const host = canvas.parentElement || canvas;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1016');
  scene.fog = new THREE.Fog('#0b1016', 7, 13);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
  const controls = new THREE.OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minDistance = 3.1;
  controls.maxDistance = 7;
  controls.minPolarAngle = Math.PI * 0.2;
  controls.maxPolarAngle = Math.PI * 0.72;
  controls.target.set(0, 1.25, 0);

  const root = new THREE.Group();
  const upperBody = new THREE.Group();
  const headPivot = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  const hairGroup = new THREE.Group();
  root.add(upperBody, headPivot, leftArm, rightArm, leftLeg, rightLeg, hairGroup);
  scene.add(root);

  scene.add(new THREE.HemisphereLight('#dcecff', '#253027', 1.35));
  const key = new THREE.DirectionalLight('#fff2df', 2.1);
  key.position.set(3, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight('#a9cc52', 1.25);
  rim.position.set(-3, 3, -3);
  scene.add(rim);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.7, 64), material('#111820', { roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.015;
  scene.add(floor);
  const grid = new THREE.GridHelper(6, 24, '#35432d', '#202a31');
  grid.position.y = -0.01;
  grid.material.transparent = true;
  grid.material.opacity = 0.42;
  scene.add(grid);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.065, 64), new THREE.MeshBasicMaterial({ color: '#a9cc52', transparent: true, opacity: 0.42, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.002;
  scene.add(ring);

  const parts = {};
  function mesh(name, geometry, parent, position = [0, 0, 0]) {
    const item = new THREE.Mesh(geometry, material('#ffffff'));
    item.name = name;
    item.position.set(...position);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    parts[name] = item;
    return item;
  }
  function ellipsoid(name, parent, position, scale) {
    const item = mesh(name, new THREE.SphereGeometry(1, 28, 20), parent, position);
    item.scale.set(...scale);
    return item;
  }
  function limb(name, parent, position, radius, length) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(...position);
    parent.add(group);
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 16), material('#ffffff'));
    const capTop = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), cylinder.material);
    const capBottom = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), cylinder.material);
    capTop.position.y = length / 2;
    capBottom.position.y = -length / 2;
    group.add(cylinder, capTop, capBottom);
    parts[name] = group;
    return group;
  }

  ellipsoid('torso', upperBody, [0, 1.45, 0], [0.34, 0.46, 0.2]);
  ellipsoid('hips', root, [0, 0.98, 0], [0.29, 0.2, 0.18]);
  limb('neck', upperBody, [0, 1.91, 0], 0.085, 0.12);
  headPivot.position.set(0, 2.08, 0);
  ellipsoid('head', headPivot, [0, 0, 0], [0.23, 0.29, 0.22]);
  ellipsoid('nose', headPivot, [0, -0.015, 0.215], [0.035, 0.055, 0.045]);
  [-1, 1].forEach((side) => {
    const suffix = side < 0 ? 'Left' : 'Right';
    ellipsoid(`eye${suffix}`, headPivot, [side * 0.078, 0.035, 0.202], [0.027, 0.032, 0.016]);
    ellipsoid(`ear${suffix}`, headPivot, [side * 0.225, 0, 0], [0.035, 0.065, 0.035]);
  });
  [['Left', -1, leftArm], ['Right', 1, rightArm]].forEach(([suffix, side, pivot]) => {
    pivot.position.set(side * 0.36, 1.72, 0);
    limb(`sleeve${suffix}`, pivot, [side * 0.035, -0.18, 0], 0.105, 0.25);
    limb(`arm${suffix}`, pivot, [side * 0.055, -0.48, 0], 0.078, 0.34);
    ellipsoid(`hand${suffix}`, pivot, [side * 0.055, -0.75, 0], [0.085, 0.11, 0.075]);
  });
  [['Left', -1, leftLeg], ['Right', 1, rightLeg]].forEach(([suffix, side, pivot]) => {
    pivot.position.set(side * 0.16, 0.98, 0);
    limb(`leg${suffix}`, pivot, [0, -0.4, 0], 0.115, 0.55);
    limb(`shin${suffix}`, pivot, [0, -0.76, 0], 0.09, 0.28);
    const shoe = mesh(`shoe${suffix}`, new THREE.BoxGeometry(0.22, 0.15, 0.38), pivot, [0, -0.96, 0.07]);
    shoe.geometry.translate(0, 0, 0.03);
  });
  mesh('jacketZip', new THREE.BoxGeometry(0.025, 0.7, 0.025), upperBody, [0, 1.46, 0.205]);
  mesh('jacketCollarLeft', new THREE.BoxGeometry(0.18, 0.07, 0.08), upperBody, [-0.1, 1.84, 0.12]);
  mesh('jacketCollarRight', new THREE.BoxGeometry(0.18, 0.07, 0.08), upperBody, [0.1, 1.84, 0.12]);
  ellipsoid('hairCap', hairGroup, [0, 2.23, -0.025], [0.235, 0.15, 0.225]);
  ellipsoid('hairAfro', hairGroup, [0, 2.29, -0.02], [0.31, 0.25, 0.28]);
  const ponytail = limb('ponytail', hairGroup, [0, 2.02, -0.25], 0.075, 0.34);
  ponytail.rotation.x = -0.28;

  let state = null;
  let pageActive = !canvas.closest('[hidden]');
  let active = pageActive && !document.hidden;
  let frame = 0;
  let resizeFrame = 0;
  let previous = performance.now();
  let elapsed = 0;
  let disposed = false;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function paint(name, color) {
    const item = parts[name];
    if (!item) return;
    item.traverse((child) => { if (child.material?.color) child.material.color.set(color); });
  }

  function setState(next) {
    state = { ...next };
    const head = state.head;
    const chest = state.chest;
    const arms = state.arms;
    const legs = state.legs;
    headPivot.scale.setScalar(head);
    headPivot.position.y = 1.99 + 0.09 * head + (legs - 1) * 0.72;
    upperBody.scale.set(1, 1, 1);
    upperBody.position.y = (legs - 1) * 0.72;
    hairGroup.position.y = headPivot.position.y - 2.08 + upperBody.position.y;
    hairGroup.scale.setScalar(head);
    parts.torso.scale.x = 0.34 * chest;
    parts.torso.scale.z = 0.2 * Math.sqrt(chest);
    parts.hips.scale.x = 0.29 * chest;
    parts.hips.position.y = 0.98 * legs;
    ['Left', 'Right'].forEach((suffix) => {
      const side = suffix === 'Left' ? -1 : 1;
      const arm = side < 0 ? leftArm : rightArm;
      const leg = side < 0 ? leftLeg : rightLeg;
      arm.position.set(side * 0.36 * chest, 1.72 + upperBody.position.y, 0);
      arm.scale.set(arms, 1, arms);
      leg.position.set(side * 0.16 * chest, 0.98 * legs, 0);
      leg.scale.set(arms, legs, arms);
      paint(`eye${suffix}`, state.eyeColor);
      paint(`leg${suffix}`, state.bottomStyle === 'shorts' ? state.skinColor : state.bottomColor);
      paint(`shin${suffix}`, state.bottomStyle === 'shorts' ? state.skinColor : state.bottomColor);
      paint(`shoe${suffix}`, state.shoeColor);
      paint(`sleeve${suffix}`, state.topStyle === 'sleeveless' ? state.skinColor : state.topColor);
      paint(`arm${suffix}`, state.skinColor);
      paint(`hand${suffix}`, state.skinColor);
      parts[`sleeve${suffix}`].visible = state.topStyle !== 'sleeveless';
      parts[`arm${suffix}`].position.y = state.topStyle === 'sleeveless' ? -0.36 : -0.48;
      parts[`leg${suffix}`].scale.y = state.bottomStyle === 'shorts' ? 0.58 : 1;
      parts[`leg${suffix}`].position.y = state.bottomStyle === 'shorts' ? -0.23 : -0.4;
      parts[`shin${suffix}`].visible = state.bottomStyle !== 'shorts';
    });
    ['torso', 'neck', 'head', 'nose', 'earLeft', 'earRight'].forEach((name) => paint(name, state.skinColor));
    paint('torso', state.topColor);
    paint('hips', state.bottomColor);
    paint('jacketZip', '#c7d0d8');
    ['jacketZip', 'jacketCollarLeft', 'jacketCollarRight'].forEach((name) => { parts[name].visible = state.topStyle === 'jacket'; });
    paint('hairCap', state.hairColor);
    paint('hairAfro', state.hairColor);
    paint('ponytail', state.hairColor);
    parts.hairCap.visible = ['short', 'ponytail'].includes(state.hairStyle);
    parts.hairAfro.visible = state.hairStyle === 'afro';
    parts.ponytail.visible = state.hairStyle === 'ponytail';
  }

  function resize() {
    if (disposed) return;
    const bounds = host.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const width = Math.max(1, Math.round(bounds.width));
    const height = Math.max(1, Math.round(bounds.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 0.85 ? 46 : 34;
    camera.updateProjectionMatrix();
  }

  function focus() {
    camera.position.set(3.4, 2.25, 4.6);
    controls.target.set(0, 1.25, 0);
    controls.update();
  }

  function render(now) {
    if (!active || disposed) { frame = 0; return; }
    const delta = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (!reduceMotion) elapsed += delta;
    if (state?.turntable && !reduceMotion) root.rotation.y += delta * state.turntable * 0.65;
    const sway = state?.sway && !reduceMotion ? Math.sin(elapsed * 2.1) * 0.075 : 0;
    leftArm.rotation.z = sway;
    rightArm.rotation.z = -sway;
    leftLeg.rotation.z = sway * 0.24;
    rightLeg.rotation.z = -sway * 0.24;
    upperBody.rotation.z = sway * 0.18;
    headPivot.rotation.z = -sway * 0.3;
    parts.ponytail.rotation.z = sway * 1.8;
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  }

  function start() {
    if (frame || disposed) return;
    previous = performance.now();
    frame = requestAnimationFrame(render);
  }
  function setActive(next) {
    pageActive = Boolean(next);
    active = pageActive && !document.hidden;
    if (active) { resize(); start(); } else if (frame) { cancelAnimationFrame(frame); frame = 0; }
  }
  function visibilityChanged() { setActive(pageActive); }

  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(resize);
  });
  observer.observe(host);
  document.addEventListener('visibilitychange', visibilityChanged);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  focus();
  resize();
  if (active) start();

  return {
    setState, focus, resize, setActive,
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', visibilityChanged);
      controls.dispose();
      scene.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((item) => item.dispose());
        }
      });
      renderer.dispose();
    },
  };
}
