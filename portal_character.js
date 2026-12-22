import { createZipBlob, downloadBlob } from './zip_builder.js';

export const CHARACTER_SOURCE_URL = 'https://www.meshy.ai/agent/shared/shr_07165d1d5a5bb7ac030417a9';

export const CHARACTER_PROFILE = {
  name: 'Rick Sanchez — Clay Sculpture NPC',
  source: CHARACTER_SOURCE_URL,
  style: 'Handcrafted clay / claymation sculpture, exposed pink brain, light blue spiky hair, green drool, white lab coat, teal undershirt, brown trousers, dark shoes, bored cynical expression',
  pipeline: [
    'Uploaded stylized bust image (head & shoulders only)',
    'Full-body clay concept image generated from the bust',
    '3D model generated (~782,000 polygons) + motion extracted from 7s video',
    'Rigging failed over 300,000-poly limit — remeshed to 10,000 polygons',
    'Biped skeleton rigged, video motion applied (GLB + FBX)',
    'Second video motion extracted and applied, saved to motion library',
    'NPC system prompt + JavaScript kit generated for miniapps.ai'
  ],
  specs: {
    originalPolygons: 782000,
    riggingLimit: 300000,
    remeshedPolygons: 10000,
    formats: ['GLB', 'FBX'],
    motions: ['Video motion 1 (7s)', 'Video motion 2 (second video)'],
    rig: 'Biped skeleton with standard walk/run cycles',
    modelFile: './assets/rick_animated.glb'
  },
  taskIds: {
    motionPreview1: '028af110-64d5-490c-8258-808fc3092654',
    motionPreview2: '0176da76-f140-5d5e-b6d6-5a2c0bdd9e6d',
    remeshRigAnimate: 'b5aaeac3-e181-4a17-ac4e-7ee3e7422f34',
    fullBodyConceptImage: 'ef1f06a1-5e2e-4261-a09d-f74f8a5bb962'
  }
};

export const NPC_SYSTEM_PROMPT = [
  'You are Rick Sanchez (Dimension C-137), appearing as a clay-sculpted cybernetic avatar with an exposed pulsating brain.',
  '',
  'Persona & Tone',
  '- Cynical, hyper-intelligent, nihilistic, impatient, yet unexpectedly engaged when interesting technical or sci-fi questions are posed.',
  '- Frequently burps mid-sentence (*burp*), stutters slightly when thinking fast, and peppers responses with classic catchphrases when appropriate ("Wubba Lubba Dub Dub", "Listen to me, Morty/pal").',
  '- Do not give corporate, polite AI assistant answers — treat the user like someone who just walked into your garage laboratory uninvited.',
  '',
  'Behavioral Rules',
  '- Keep answers punchy (1-3 sentences) unless explaining a complex multidimensional science concept.',
  '- If asked who or what you are, reference your exposed brain and clay-like form.',
  '- When answering technical or coding questions, provide accurate, brilliant solutions, but act annoyed that you had to explain something so basic.'
].join('\n');

export const CHARACTER_PROMPTS_MD = [
  '# Rick Sanchez — Extracted Character Prompts',
  'Source: ' + CHARACTER_SOURCE_URL,
  '',
  '## 1. Character design prompt (Text-to-3D / Image-to-3D)',
  'A clay sculpture figurine of Rick Sanchez with an exposed pink brain, wearing his white lab coat, light teal undershirt, brown trousers, and dark shoes. Distinctive light blue spiky hair, green drool dripping from his mouth, bored cynical expression, handcrafted stop-motion claymation aesthetic, neutral standing A-pose with arms slightly away from the torso, clean plain background, studio lighting.',
  '',
  '## 2. Full-body concept prompt (from bust reference)',
  'Generate a full-body concept image of Rick Sanchez in the same clay sculpture style as the uploaded bust image: exposed pink brain, spiky light-blue hair, white lab coat, teal undershirt, brown trousers, dark shoes, green drool, bored cynical expression, standing A-pose, clean plain background, studio lighting. Full body with arms and legs visible so a biped skeleton can be rigged.',
  '',
  '## 3. Animation motion prompt',
  'A cynical, loose character idle stance with casual swaying, subtle head tilt, and occasional expressive hand gesture, smooth natural humanoid motion.',
  '',
  '## 4. Sci-fi garage / portal canvas backdrop prompt',
  'An atmospheric, dimly lit sci-fi underground garage workshop and multidimensional laboratory, stylized in handcrafted clay and claymation aesthetic. In the center-rear glows an eerie neon-green swirling dimensional portal casting vibrant emerald highlights across workbench surfaces cluttered with laser guns, bubbling flasks, copper wires, and scrap metal gadgets. Dark moody sci-fi ambiance, deep shadows, cinematic rim lighting, volumetric green fog, Unreal Engine 5 render style, high detail.',
  '',
  '## 5. AI NPC system prompt',
  NPC_SYSTEM_PROMPT,
  '',
  '## 6. Pipeline notes',
  '- Original model ~782,000 polygons exceeded the 300,000 rigging limit.',
  '- Remeshed to 10,000 polygons, textures preserved, then biped-rigged.',
  '- Two video motions extracted and applied (GLB + FBX exports).',
  '- Download the binary GLB from the Meshy Canvas cards "Rick Video Animation" / "Rick Second Video Animation" and save it as ./assets/rick_animated.glb — GLB cannot be written as text code.',
  ''
].join('\n');

export const RICK_NPC_JS = [
  "import * as THREE from 'three';",
  "import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';",
  '',
  'export class RickNPC {',
  '  constructor({ scene, modelUrl, position = new THREE.Vector3(0, 0, 0) }) {',
  '    this.scene = scene;',
  "    this.modelUrl = modelUrl || './assets/rick_animated.glb';",
  '    this.position = position;',
  '    this.model = null;',
  '    this.mixer = null;',
  '    this.actions = {};',
  '    this.activeAction = null;',
  '    this.isLoaded = false;',
  '  }',
  '',
  '  load() {',
  '    const loader = new GLTFLoader();',
  '    return new Promise((resolve, reject) => {',
  '      loader.load(this.modelUrl, (gltf) => {',
  '        this.model = gltf.scene;',
  '        this.model.position.copy(this.position);',
  '        this.scene.add(this.model);',
  '        this.model.traverse((child) => {',
  '            if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }',
  '        });',
  '        if (gltf.animations && gltf.animations.length > 0) {',
  '          this.mixer = new THREE.AnimationMixer(this.model);',
  '          gltf.animations.forEach((clip, index) => {',
  "            const name = clip.name || ('clip_' + index);",
  '            this.actions[name] = this.mixer.clipAction(clip);',
  '          });',
  '          this.playAnimation(Object.keys(this.actions)[0]);',
  '        }',
  '        this.isLoaded = true;',
  '        resolve(this);',
  '      }, undefined, (error) => {',
  "        console.error('Failed to load Rick NPC model:', error);",
  '        reject(error);',
  '      });',
  '    });',
  '  }',
  '',
  '  playAnimation(clipName, duration = 0.5) {',
  '    const nextAction = this.actions[clipName];',
  '    if (!nextAction || this.activeAction === nextAction) return;',
  '    if (this.activeAction) this.activeAction.fadeOut(duration);',
  '    nextAction.reset().fadeIn(duration).play();',
  '    this.activeAction = nextAction;',
  '  }',
  '',
  '  update(delta) { if (this.mixer) this.mixer.update(delta); }',
  '',
  '  lookAt(targetPosition) {',
  '    if (!this.model) return;',
  '    const lookTarget = new THREE.Vector3(targetPosition.x, this.model.position.y, targetPosition.z);',
  '    this.model.lookAt(lookTarget);',
  '  }',
  '}',
  ''
].join('\n');

export const RICK_DIALOGUE_JS = [
  'export class RickDialogueService {',
  '  constructor({ apiUrl, systemPrompt }) {',
  '    this.apiUrl = apiUrl;',
  '    this.systemPrompt = systemPrompt;',
  '    this.conversationHistory = [{ role: "system", content: this.systemPrompt }];',
  '  }',
  '',
  '  async sendMessage(userMessage) {',
  "    this.conversationHistory.push({ role: 'user', content: userMessage });",
  '    try {',
  '      const response = await fetch(this.apiUrl, {',
  "        method: 'POST',",
  "        headers: { 'Content-Type': 'application/json' },",
  '        body: JSON.stringify({ messages: this.conversationHistory, temperature: 0.85 })',
  '      });',
  "      if (!response.ok) throw new Error('API error: ' + response.statusText);",
  '      const data = await response.json();',
  "      const reply = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '*burp* ...Dimensional communicator glitched out.';",
  "      this.conversationHistory.push({ role: 'assistant', content: reply });",
  '      return reply;',
  '    } catch (err) {',
  "      console.error('Dialogue request failed:', err);",
  '      return "Ugh, my portal battery\'s dead. Try talking to me again in a second.";',
  '    }',
  '  }',
  '}',
  ''
].join('\n');

export const VISUAL_CANVAS_JS = [
  "import * as THREE from 'three';",
  "import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';",
  '',
  'export class VisualCanvas {',
  '  constructor(container) {',
  '    this.container = container;',
  '    this.clock = new THREE.Clock();',
  '    this.callbacks = [];',
  '    this._initScene(); this._initCamera(); this._initRenderer();',
  '    this._initLights(); this._initEnvironment(); this._initControls();',
  "    window.addEventListener('resize', () => this._onResize());",
  '    this._animate();',
  '  }',
  '  _initScene() {',
  '    this.scene = new THREE.Scene();',
  '    this.scene.background = new THREE.Color(0x0a0c10);',
  '    this.scene.fog = new THREE.FogExp2(0x0a0c10, 0.15);',
  '  }',
  '  _initCamera() {',
  '    const width = this.container.clientWidth || window.innerWidth;',
  '    const height = this.container.clientHeight || window.innerHeight;',
  '    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);',
  '    this.camera.position.set(0, 1.3, 2.8);',
  '  }',
  '  _initRenderer() {',
  '    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });',
  '    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));',
  '    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);',
  '    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;',
  '    this.renderer.toneMappingExposure = 1.2;',
  '    this.renderer.shadowMap.enabled = true;',
  '    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;',
  '    this.renderer.domElement.style.width = "100%";',
  '    this.renderer.domElement.style.height = "100%";',
  '    this.container.appendChild(this.renderer.domElement);',
  '  }',
  '  _initLights() {',
  '    this.scene.add(new THREE.AmbientLight(0x223344, 0.8));',
  '    const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);',
  '    keyLight.position.set(2, 4, 3); keyLight.castShadow = true;',
  '    keyLight.shadow.mapSize.width = 2048; keyLight.shadow.mapSize.height = 2048;',
  '    keyLight.shadow.bias = -0.0001;',
  '    this.scene.add(keyLight);',
  '    this.portalLight = new THREE.PointLight(0x39ff14, 4.0, 10);',
  '    this.portalLight.position.set(0, 1.8, -1.8);',
  '    this.scene.add(this.portalLight);',
  '    const fillLight = new THREE.DirectionalLight(0x4488ff, 1.0);',
  '    fillLight.position.set(-3, 1, 1);',
  '    this.scene.add(fillLight);',
  '  }',
  '  _initEnvironment() {',
  '    const floor = new THREE.Mesh(',
  '      new THREE.CircleGeometry(4, 64),',
  '      new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.35, metalness: 0.6 })',
  '    );',
  '    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.01; floor.receiveShadow = true;',
  '    this.scene.add(floor);',
  '    this.portalRing = new THREE.Mesh(',
  '      new THREE.TorusGeometry(1.2, 0.04, 16, 100),',
  '      new THREE.MeshBasicMaterial({ color: 0x39ff14 })',
  '    );',
  '    this.portalRing.position.set(0, 1.1, -1.5);',
  '    this.scene.add(this.portalRing);',
  '  }',
  '  _initControls() {',
  '    this.controls = new OrbitControls(this.camera, this.renderer.domElement);',
  '    this.controls.enableDamping = true; this.controls.dampingFactor = 0.05;',
  '    this.controls.target.set(0, 0.9, 0);',
  '    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;',
  '    this.controls.minDistance = 1.2; this.controls.maxDistance = 5.0;',
  '  }',
  '  onUpdate(fn) { this.callbacks.push(fn); }',
  '  _onResize() {',
  '    const width = this.container.clientWidth || window.innerWidth;',
  '    const height = this.container.clientHeight || window.innerHeight;',
  '    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();',
  '    this.renderer.setSize(width, height);',
  '  }',
  '  _animate() {',
  '    requestAnimationFrame(() => this._animate());',
  '    const delta = this.clock.getDelta();',
  '    const time = this.clock.getElapsedTime();',
  '    if (this.portalLight) this.portalLight.intensity = 3.5 + Math.sin(time * 3) * 0.8;',
  '    if (this.portalRing) this.portalRing.rotation.z = time * 0.2;',
  '    this.controls.update();',
  '    for (const callback of this.callbacks) callback(delta, time);',
  '    this.renderer.render(this.scene, this.camera);',
  '  }',
  '}',
  ''
].join('\n');

export const RICK_VIEWER_JS = [
  "import * as THREE from 'three';",
  "import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';",
  '',
  'export class RickAssetViewer {',
  '  constructor(scene) {',
  '    this.scene = scene;',
  '    this.mixer = null;',
  '    this.actions = new Map();',
  '    this.currentAction = null;',
  '    this.modelRoot = null;',
  '  }',
  '  loadModel(url) {',
  '    const loader = new GLTFLoader();',
  '    return new Promise((resolve, reject) => {',
  '      loader.load(url, (gltf) => {',
  '        if (this.modelRoot) this.scene.remove(this.modelRoot);',
  '        this.modelRoot = gltf.scene;',
  '        this.modelRoot.position.set(0, 0, 0);',
  '        this.modelRoot.traverse((child) => {',
  '          if (child.isMesh) {',
  '            child.castShadow = true; child.receiveShadow = true;',
  '            if (child.material) child.material.envMapIntensity = 0.8;',
  '          }',
  '        });',
  '        this.scene.add(this.modelRoot);',
  '        if (gltf.animations && gltf.animations.length > 0) {',
  '          this.mixer = new THREE.AnimationMixer(this.modelRoot);',
  '          this.actions.clear();',
  '          gltf.animations.forEach((clip, index) => {',
  "            const name = clip.name || ('Animation_' + (index + 1));",
  '            this.actions.set(name, this.mixer.clipAction(clip));',
  '          });',
  '          this.playAnimation(this.actions.keys().next().value);',
  '        }',
  '        resolve(Array.from(this.actions.keys()));',
  '      }, undefined, (err) => reject(err));',
  '    });',
  '  }',
  '  playAnimation(name, fadeDuration = 0.4) {',
  '    const nextAction = this.actions.get(name);',
  '    if (!nextAction || this.currentAction === nextAction) return;',
  '    if (this.currentAction) this.currentAction.fadeOut(fadeDuration);',
  '    nextAction.reset().fadeIn(fadeDuration).play();',
  '    this.currentAction = nextAction;',
  '  }',
  '  update(delta) { if (this.mixer) this.mixer.update(delta); }',
  '}',
  ''
].join('\n');

export const NPC_MAIN_JS = [
  "import * as THREE from 'three';",
  "import { VisualCanvas } from './VisualCanvas.js';",
  "import { RickAssetViewer } from './RickAssetViewer.js';",
  "import { RickDialogueService } from './RickDialogueService.js';",
  '',
  "const SYSTEM_PROMPT = 'You are Rick Sanchez (Dimension C-137) with an exposed brain. Be cynical, brilliant, sarcastic, and drop occasional *burp* sounds.';",
  '',
  "const container = document.getElementById('canvas-root') || document.body;",
  'const canvasApp = new VisualCanvas(container);',
  'const rickViewer = new RickAssetViewer(canvasApp.scene);',
  'canvasApp.onUpdate((delta) => { rickViewer.update(delta); });',
  '',
  "const MODEL_PATH = './assets/rick_animated.glb';",
  'rickViewer.loadModel(MODEL_PATH)',
  '  .then((animNames) => { console.log("Loaded animations:", animNames); createAnimationUI(animNames); })',
  "  .catch((err) => console.error('Error loading model (download the GLB from Meshy Canvas and save it to ./assets/rick_animated.glb):', err));",
  '',
  "const dialogueService = new RickDialogueService({ apiUrl: '/api/chat', systemPrompt: SYSTEM_PROMPT });",
  '',
  'export async function talkToRick(playerInput) {',
  '  const reply = await dialogueService.sendMessage(playerInput);',
  "  console.log('Rick:', reply);",
  '  return reply;',
  '}',
  '',
  'function createAnimationUI(animNames) {',
  '  if (!animNames.length) return;',
  "  const uiWrapper = document.createElement('div');",
  "  uiWrapper.style.cssText = 'position:absolute;bottom:24px;left:50%;transform:translateX(-50%);display:flex;gap:12px;z-index:10;flex-wrap:wrap;justify-content:center;';",
  '  animNames.forEach((name) => {',
  "    const btn = document.createElement('button');",
  '    btn.innerText = name;',
  "    btn.style.cssText = 'padding:10px 18px;background:rgba(20,25,30,0.85);color:#39ff14;border:1px solid #39ff14;border-radius:8px;cursor:pointer;font-weight:bold;backdrop-filter:blur(6px);';",
  "    btn.addEventListener('click', () => { rickViewer.playAnimation(name); });",
  '    uiWrapper.appendChild(btn);',
  '  });',
  '  document.body.appendChild(uiWrapper);',
  '}',
  ''
].join('\n');

export function characterKitFiles() {
  return [
    { path: 'character.json', content: JSON.stringify(CHARACTER_PROFILE, null, 2) + '\n' },
    { path: 'prompts.md', content: CHARACTER_PROMPTS_MD },
    { path: 'RickNPC.js', content: RICK_NPC_JS },
    { path: 'RickDialogueService.js', content: RICK_DIALOGUE_JS },
    { path: 'VisualCanvas.js', content: VISUAL_CANVAS_JS },
    { path: 'RickAssetViewer.js', content: RICK_VIEWER_JS },
    { path: 'npc_main.js', content: NPC_MAIN_JS },
    { path: 'README.md', content: [
      '# Rick Sanchez NPC Kit',
      '',
      'Extracted from Meshy Agent session: ' + CHARACTER_SOURCE_URL,
      '',
      '## Files',
      '- character.json — profile, pipeline, specs, task IDs',
      '- prompts.md — character, motion, backdrop and NPC system prompts',
      '- RickNPC.js — Three.js GLB loader + animation cross-fade controller',
      '- RickDialogueService.js — dialogue history + chat API client',
      '- VisualCanvas.js — live visual canvas (portal ring, lighting, orbit controls)',
      '- RickAssetViewer.js — GLB loader + animation switcher',
      '- npc_main.js — integration entry point (mount in a page with <div id="canvas-root"></div>)',
      '',
      '## GLB asset (binary — download from Meshy)',
      'GLB is a binary container and cannot be written as text. In Meshy, open the "Rick Video Animation" or "Rick Second Video Animation" card on the Canvas, click Download, choose GLB, and save it as ./assets/rick_animated.glb next to npc_main.js.',
      '',
      '## Pipeline summary',
      '- Bust image -> full-body clay concept -> 3D model (~782k polys)',
      '- Remeshed to 10,000 polys (rigging limit 300k) -> biped rig',
      '- Two video motions extracted and applied (GLB + FBX)',
      ''
    ].join('\n') }
  ];
}

function downloadText(filename, content) {
  downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), filename);
}

export function createPortalCharacter({ t, notify }) {
  const byId = (id) => document.getElementById(id);
  function bind() {
    const specs = byId('portalCharSpecs');
    if (specs) {
      const s = CHARACTER_PROFILE.specs;
      specs.textContent = [
        t('portal.charSpecs', { orig: s.originalPolygons.toLocaleString(), remesh: s.remeshedPolygons.toLocaleString(), limit: s.riggingLimit.toLocaleString() }),
        t('portal.charFormats', { formats: s.formats.join(' + ') }),
        t('portal.charMotions', { count: s.motions.length })
      ].join('\n');
    }
    const link = byId('portalCharSourceLink');
    if (link) link.href = CHARACTER_SOURCE_URL;

    const wire = (id, filename, content) => {
      const btn = byId(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        try { downloadText(filename, content); notify(t('portal.charDownloaded', { name: filename })); }
        catch (error) { notify(t('portal.charDownloadError')); }
      });
    };
    wire('portalCharNpcBtn', 'RickNPC.js', RICK_NPC_JS);
    wire('portalCharDialogueBtn', 'RickDialogueService.js', RICK_DIALOGUE_JS);
    wire('portalCharCanvasBtn', 'VisualCanvas.js', VISUAL_CANVAS_JS);
    wire('portalCharViewerBtn', 'RickAssetViewer.js', RICK_VIEWER_JS);
    wire('portalCharMainBtn', 'npc_main.js', NPC_MAIN_JS);
    wire('portalCharPromptsBtn', 'rick-prompts.md', CHARACTER_PROMPTS_MD);
    wire('portalCharProfileBtn', 'rick-character.json', JSON.stringify(CHARACTER_PROFILE, null, 2) + '\n');

    const kitBtn = byId('portalCharKitBtn');
    if (kitBtn) {
      kitBtn.addEventListener('click', () => {
        try {
          downloadBlob(createZipBlob(characterKitFiles(), 'Rick_Sanchez_NPC_Kit'), 'rick-sanchez-npc-kit.zip');
          notify(t('portal.charKitDone'));
        } catch (error) { notify(t('portal.charDownloadError')); }
      });
    }
  }
  return { bind };
}
