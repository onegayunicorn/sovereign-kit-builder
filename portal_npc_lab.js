import { createZipBlob, downloadBlob } from './zip_builder.js';
import { inspectModel } from './model_inspect.js';

const WAYPOINTS = {
  workbench: { x: -0.32, y: 0.08, scale: 0.92, labelKey: 'portal.npcWpBench' },
  portal: { x: 0, y: -0.14, scale: 0.78, labelKey: 'portal.npcWpPortal' },
  player: { x: 0, y: 0.16, scale: 1.05, labelKey: 'portal.npcWpPlayer' }
};

export const NPC_LAB_CSS = [
  '/* Rick C-137 AI NPC Live Lab — cyberpunk laboratory styling */',
  '*{box-sizing:border-box;margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,monospace}',
  'body{background:#090c10;overflow:hidden;color:#c9d1d9}',
  '#canvas-container{width:100vw;height:100vh;position:absolute;top:0;left:0}',
  '#hud{position:absolute;top:20px;left:20px;width:310px;background:rgba(13,17,23,.88);border:1px solid #30363d;border-left:3px solid #39ff14;border-radius:8px;padding:16px;backdrop-filter:blur(10px);z-index:10;box-shadow:0 8px 24px rgba(0,0,0,.5)}',
  '.hud-header{display:flex;align-items:center;gap:8px}.hud-header h2{font-size:15px;color:#f0f6fc}',
  '.status-dot{width:8px;height:8px;background:#39ff14;border-radius:50%;box-shadow:0 0 8px #39ff14}',
  '.hud-sub{font-size:12px;color:#8b949e;margin-top:4px}',
  '.trait-bars{margin-top:14px;display:flex;flex-direction:column;gap:8px}',
  '.trait-row{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#8b949e}',
  '.bar-bg{width:120px;height:6px;background:#21262d;border-radius:3px;overflow:hidden}',
  '.bar-fill{height:100%;background:#39ff14;transition:width .3s ease}',
  '.tag{background:#238636;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:bold}',
  '.section-label{font-size:11px;font-weight:bold;text-transform:uppercase;color:#8b949e;margin:12px 0 6px}',
  '.btn-group{display:flex;gap:6px}.btn{flex:1;background:#21262d;border:1px solid #30363d;color:#c9d1d9;padding:6px;border-radius:4px;font-size:11px;cursor:pointer}.btn:hover{background:#30363d;border-color:#39ff14;color:#39ff14}',
  '.memory-section ul{list-style:none;max-height:80px;overflow-y:auto;font-size:11px;color:#58a6ff;display:flex;flex-direction:column;gap:4px}',
  '#chat-widget{position:absolute;bottom:20px;right:20px;width:380px;max-height:480px;background:rgba(13,17,23,.9);border:1px solid #30363d;border-top:3px solid #39ff14;border-radius:8px;display:flex;flex-direction:column;backdrop-filter:blur(10px);z-index:10;box-shadow:0 8px 24px rgba(0,0,0,.5)}',
  '#chat-logs{flex:1;padding:14px;overflow-y:auto;max-height:320px;display:flex;flex-direction:column;gap:10px;font-size:13px;line-height:1.4}',
  '.msg{padding:8px 12px;border-radius:6px;word-break:break-word}',
  '.msg.user{background:#1f2937;color:#e5e7eb;align-self:flex-end;border-right:2px solid #58a6ff}',
  '.msg.npc{background:#161b22;color:#39ff14;align-self:flex-start;border-left:2px solid #39ff14}',
  '#chat-form{display:flex;padding:10px;border-top:1px solid #30363d;gap:8px}',
  '#chat-input{flex:1;background:#0d1117;border:1px solid #30363d;color:#f0f6fc;padding:8px 12px;border-radius:4px;outline:none;font-size:13px}',
  '#chat-input:focus{border-color:#39ff14}',
  '#send-btn{background:#238636;border:none;color:#fff;padding:8px 14px;border-radius:4px;cursor:pointer;font-weight:bold}',
  '#send-btn:hover{background:#2ea043}',
  ''
].join('\n');

export const NPC_LAB_INDEX_HTML = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '<head>',
  '<meta charset="UTF-8" />',
  '<meta name="viewport" content="width=device-width, initial-scale=1.0"/>',
  '<title>Rick C-137 AI NPC Live Lab</title>',
  '<link rel="stylesheet" href="style.css" />',
  '<script async src="https://unpkg.com/es-module-shims@1.6.3/dist/es-module-shims.js"></script>',
  '<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>',
  '</head>',
  '<body>',
  '<div id="canvas-container"></div>',
  '<div id="hud">',
  '  <div class="hud-header"><span class="status-dot"></span><h2>Rick Sanchez (C-137)</h2></div>',
  '  <p class="hud-sub">Status: <span id="current-task">Patrolling Lab</span></p>',
  '  <div class="trait-bars">',
  '    <div class="trait-row"><span>Impatience</span><div class="bar-bg"><div class="bar-fill" id="trait-impatience" style="width:75%"></div></div></div>',
  '    <div class="trait-row"><span>Nihilism</span><div class="bar-bg"><div class="bar-fill" id="trait-nihilism" style="width:90%"></div></div></div>',
  '    <div class="trait-row"><span>Inebriation</span><div class="bar-bg"><div class="bar-fill" id="trait-inebriation" style="width:60%"></div></div></div>',
  '    <div class="trait-row"><span>Current Expression</span><span id="npc-expression" class="tag">Cynical Smirk</span></div>',
  '  </div>',
  '  <div class="waypoint-controls"><p class="section-label">Path Navigation</p><div class="btn-group">',
  '    <button class="btn" onclick="window.sendToWaypoint(\'workbench\')">Workbench</button>',
  '    <button class="btn" onclick="window.sendToWaypoint(\'portal\')">Portal</button>',
  '    <button class="btn" onclick="window.sendToWaypoint(\'player\')">Center Focus</button>',
  '  </div></div>',
  '  <div class="memory-section"><p class="section-label">Memory Bank (<span id="memory-count">0</span> items)</p><ul id="memory-list"></ul></div>',
  '</div>',
  '<div id="chat-widget">',
  '  <div id="chat-logs"><div class="msg npc"><strong>Rick:</strong> *burp* What do you want? I\'m busy calibrating the portal gun.</div></div>',
  '  <form id="chat-form"><input type="text" id="chat-input" placeholder="Talk to Rick..." autocomplete="off" /><button type="submit" id="send-btn">Send</button></form>',
  '</div>',
  '<script type="module" src="app.js"></script>',
  '</body></html>',
  ''
].join('\n');

export const NPC_LAB_APP_JS = [
  "import * as THREE from 'three';",
  "import { OrbitControls } from 'three/addons/controls/OrbitControls.js';",
  "import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';",
  '',
  '/* 1. Three.js visual canvas: sci-fi garage lighting + glowing dimension portal */',
  "const container = document.getElementById('canvas-container');",
  'const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0d12); scene.fog = new THREE.FogExp2(0x0a0d12, 0.12);',
  'const camera = new THREE.PerspectiveCamera(45, innerWidth/innerHeight, 0.1, 100); camera.position.set(0,1.4,3.2);',
  'const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance"});',
  'renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,2));',
  'renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;',
  'renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; container.appendChild(renderer.domElement);',
  'const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.target.set(0,0.9,0); controls.maxPolarAngle = Math.PI/2 - 0.02;',
  'scene.add(new THREE.AmbientLight(0x223344, 0.8));',
  'const keyLight = new THREE.DirectionalLight(0xffffff, 2.2); keyLight.position.set(3,5,4); keyLight.castShadow = true; scene.add(keyLight);',
  'const portalGroup = new THREE.Group(); portalGroup.position.set(0,1.2,-2.5); scene.add(portalGroup);',
  'const portalRing = new THREE.Mesh(new THREE.TorusGeometry(1.2,0.05,16,80), new THREE.MeshBasicMaterial({color:0x39ff14})); portalGroup.add(portalRing);',
  'const portalLight = new THREE.PointLight(0x39ff14, 4.0, 8); portalGroup.add(portalLight);',
  'const floor = new THREE.Mesh(new THREE.CircleGeometry(4,48), new THREE.MeshStandardMaterial({color:0x12171f, roughness:0.4, metalness:0.5}));',
  'floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; scene.add(floor);',
  '',
  '/* 2. NPC engine: traits, memory, expressions, waypoint pathfinding */',
  'class RickNPCEngine {',
  '  constructor(){',
  '    this.traits = { impatience:75, nihilism:90, inebriation:60 };',
  "    this.currentExpression = 'Cynical Smirk'; this.memories = [];",
  '    this.root = new THREE.Group(); scene.add(this.root);',
  '    this.headNode = null; this.leftArm = null; this.rightArm = null; this.mixer = null;',
  '    this.waypoints = { workbench:new THREE.Vector3(-1.2,0,-0.6), portal:new THREE.Vector3(0,0,-1.5), player:new THREE.Vector3(0,0,0) };',
  '    this.targetWaypoint = this.waypoints.player.clone(); this.isMoving = false; this.moveSpeed = 1.4;',
  '    this._buildFallbackMannequin(); this._loadRealGLBIfPresent();',
  '  }',
  '  _buildFallbackMannequin(){',
  '    const mat = new THREE.MeshStandardMaterial({color:0x8ecae6, roughness:0.4});',
  '    const coatMat = new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.5});',
  '    const brainMat = new THREE.MeshStandardMaterial({color:0xffb5a7, roughness:0.3});',
  '    this.pelvis = new THREE.Group(); this.pelvis.position.y = 0.85; this.root.add(this.pelvis);',
  '    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.16,0.65,12), coatMat); body.position.y = 0.32; this.pelvis.add(body);',
  '    this.headNode = new THREE.Group(); this.headNode.position.y = 0.72; this.pelvis.add(this.headNode);',
  '    this.headNode.add(new THREE.Mesh(new THREE.SphereGeometry(0.16,16,16), mat));',
  '    const brain = new THREE.Mesh(new THREE.SphereGeometry(0.12,16,16), brainMat); brain.position.y = 0.14; brain.scale.set(1.1,0.8,1.1); this.headNode.add(brain);',
  '    const mkArm = (x, rz) => { const a = new THREE.Group(); a.position.set(x,0.55,0); a.rotation.z = rz; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.45), coatMat); m.position.y = -0.22; a.add(m); this.pelvis.add(a); return a; };',
  '    this.leftArm = mkArm(0.24,-0.3); this.rightArm = mkArm(-0.24,0.3);',
  '  }',
  '  _loadRealGLBIfPresent(){',
  '    new GLTFLoader().load("./rick_animated.glb", (gltf) => {',
  '      this.root.clear(); this.root.add(gltf.scene);',
  '      if (gltf.animations && gltf.animations.length){ this.mixer = new THREE.AnimationMixer(gltf.scene); this.mixer.clipAction(gltf.animations[0]).play(); }',
  "      this.updateExpression('Animated C-137');",
  '    }, undefined, () => console.log("No rick_animated.glb yet — running procedural live rig."));',
  '  }',
  '  moveTo(key){ if(!this.waypoints[key]) return; this.targetWaypoint.copy(this.waypoints[key]); this.isMoving = true;',
  "    document.getElementById('current-task').innerText = 'Moving to ' + key.toUpperCase(); }",
  "  updateExpression(name){ this.currentExpression = name; document.getElementById('npc-expression').innerText = name; }",
  '  remember(fact){ if(this.memories.includes(fact)) return; this.memories.push(fact);',
  "    const li = document.createElement('li'); li.innerText = '• ' + fact; document.getElementById('memory-list').appendChild(li);",
  "    document.getElementById('memory-count').innerText = this.memories.length; }",
  '  respondToDialogue(text){',
  '    const lower = text.toLowerCase();',
  "    if (lower.includes('my name is') || lower.includes(\"i'm\")){",
  "      const name = text.replace(/my name is|i'm/gi,'').trim(); this.remember('User name: ' + name); this.updateExpression('Annoyed Recognition');",
  "      return '*burp* Yeah, whatever ' + name + \". Don't expect a medal for having a name.\"; }",
  "    if (lower.includes('portal') || lower.includes('science') || lower.includes('dimension')){",
  '      this.traits.inebriation = Math.min(100, this.traits.inebriation+10); this.traits.impatience = Math.max(20, this.traits.impatience-15);',
  "      this.updateExpression('Arrogant Grin'); this.remember('Discussed multidimensional physics'); this.updateHUD();",
  "      return 'Finally, someone with more than two brain cells. Multidimensional travel is trivial once you harness dark matter resonance, pal.'; }",
  '    this.traits.impatience = Math.min(100, this.traits.impatience+8); this.updateExpression(\'Cynical Smirk\'); this.updateHUD();',
  "    return \"*burp* Look, I've got three galaxies to outsmart before dinner. What's your point?\"; }",
  '  updateHUD(){',
  "    document.getElementById('trait-impatience').style.width = this.traits.impatience + '%';",
  "    document.getElementById('trait-nihilism').style.width = this.traits.nihilism + '%';",
  "    document.getElementById('trait-inebriation').style.width = this.traits.inebriation + '%'; }",
  '  update(delta, time){',
  '    if (this.mixer) this.mixer.update(delta);',
  '    if (this.isMoving){',
  '      const dir = new THREE.Vector3().subVectors(this.targetWaypoint, this.root.position); const dist = dir.length();',
  '      if (dist > 0.05){ dir.normalize(); this.root.position.addScaledVector(dir, this.moveSpeed*delta); this.root.lookAt(this.targetWaypoint.x, this.root.position.y, this.targetWaypoint.z); }',
  "      else { this.isMoving = false; document.getElementById('current-task').innerText = 'Idling'; } }",
  '    if (!this.mixer && this.headNode){',
  '      this.pelvis.position.y = 0.85 + Math.sin(time*2)*0.015;',
  '      this.headNode.rotation.y = Math.sin(time*1.1)*0.12; this.headNode.rotation.x = Math.sin(time*2.2)*0.04;',
  '      this.leftArm.rotation.x = Math.sin(time*1.5)*0.1; this.rightArm.rotation.x = -Math.sin(time*1.5)*0.1; } }',
  '}',
  'const rick = new RickNPCEngine();',
  'window.sendToWaypoint = (wp) => rick.moveTo(wp);',
  '',
  '/* 3. Chat controller */',
  "const chatForm = document.getElementById('chat-form'); const chatInput = document.getElementById('chat-input'); const chatLogs = document.getElementById('chat-logs');",
  "chatForm.addEventListener('submit', (e) => { e.preventDefault(); const text = chatInput.value.trim(); if(!text) return;",
  "  appendMessage('user', text); chatInput.value = '';",
  "  setTimeout(() => appendMessage('npc', '<strong>Rick:</strong> ' + rick.respondToDialogue(text)), 400); });",
  'function appendMessage(sender, html){ const div = document.createElement("div"); div.className = "msg " + sender; div.innerHTML = html; chatLogs.appendChild(div); chatLogs.scrollTop = chatLogs.scrollHeight; }',
  '',
  '/* 4. Render loop */',
  'const clock = new THREE.Clock();',
  'function animate(){ requestAnimationFrame(animate); const delta = clock.getDelta(); const time = clock.getElapsedTime();',
  '  portalLight.intensity = 3.5 + Math.sin(time*4)*1.0; portalRing.rotation.z = time*0.3;',
  '  rick.update(delta, time); controls.update(); renderer.render(scene, camera); }',
  'animate();',
  "addEventListener('resize', () => { camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });",
  ''
].join('\n');

export function npcLabFiles() {
  return [
    { path: 'index.html', content: NPC_LAB_INDEX_HTML },
    { path: 'style.css', content: NPC_LAB_CSS },
    { path: 'app.js', content: NPC_LAB_APP_JS },
    { path: 'README.md', content: [
      '# Rick C-137 AI NPC Live Lab',
      '',
      '1. Save index.html, style.css and app.js in one folder.',
      '2. Serve it locally: python3 -m http.server 8000  (or npx serve).',
      '3. Download your Rick GLB from the Meshy Canvas card ("Rick Second Video Animation" -> Download -> GLB) and save it as rick_animated.glb beside app.js.',
      '4. The lab auto-loads the GLB and plays its animation; until then the built-in clay rig runs.',
      '',
      'Features: Three.js garage scene with glowing portal, orbit camera, dynamic traits (impatience / nihilism / inebriation), expressions, persistent memory bank, waypoint pathfinding (workbench / portal / player), and chat.',
      ''
    ].join('\n') }
  ];
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createPortalNpcLab({ t, notify }) {
  const byId = (id) => document.getElementById(id);
  const root = document.querySelector('[data-app-page="portal"]');
  const characterViewVisible = () => root?.querySelector('[data-portal-tab="character"]')?.getAttribute('aria-pressed') === 'true';
  function bind() {
    const canvas = byId('portalNpcCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const traits = { impatience: 75, nihilism: 90, inebriation: 60 };
    let expression = 'Cynical Smirk';
    const memories = [];
    let pos = { ...WAYPOINTS.player };
    let target = { ...WAYPOINTS.player };
    let moving = false;
    let walkPhase = 0;
    let drag = null;
    let running = true;

    function updateHud() {
      const setBar = (id, v) => { const el = byId(id); if (el) el.style.width = clamp(Math.round(v), 0, 100) + '%'; };
      setBar('portalNpcImpatience', traits.impatience);
      setBar('portalNpcNihilism', traits.nihilism);
      setBar('portalNpcInebriation', traits.inebriation);
      const expr = byId('portalNpcExpression'); if (expr) expr.textContent = expression;
    }
    function setTask(key) {
      const el = byId('portalNpcTask');
      if (el) el.textContent = key ? t('portal.npcMoving', { where: t(WAYPOINTS[key].labelKey) }) : t('portal.npcIdling');
    }
    function remember(fact) {
      if (memories.includes(fact)) return;
      memories.push(fact);
      const list = byId('portalNpcMemoryList');
      if (list) {
        const li = document.createElement('li');
        li.textContent = '• ' + fact;
        list.append(li);
      }
      const count = byId('portalNpcMemoryCount');
      if (count) count.textContent = String(memories.length);
    }
    function appendMsg(who, text) {
      const log = byId('portalNpcChatLog');
      if (!log) return;
      const div = document.createElement('div');
      div.className = 'portal-msg ' + (who === 'user' ? 'user' : '');
      const label = document.createElement('span');
      label.className = 'who';
      label.textContent = who === 'user' ? t('portal.npcYou') : 'Rick';
      const body = document.createElement('span');
      body.textContent = text;
      div.append(label, body);
      log.append(div);
      log.scrollTop = log.scrollHeight;
    }
    function respond(text) {
      const lower = text.toLowerCase();
      const nameMatch = text.match(/my name is\s+([A-Za-z][A-Za-z ]*)/i) || text.match(/i'm\s+([A-Za-z][A-Za-z ]*)/i);
      if (nameMatch) {
        const name = nameMatch[1].trim().split(/\s+/).slice(0, 2).join(' ');
        remember(t('portal.npcMemName', { name }));
        expression = t('portal.npcExprAnnoyed');
        traits.impatience = clamp(traits.impatience + 5, 0, 100);
        updateHud();
        return t('portal.npcReplyName', { name });
      }
      if (/(portal|science|dimension|physics|quantum|wormhole)/.test(lower)) {
        traits.inebriation = clamp(traits.inebriation + 10, 0, 100);
        traits.impatience = clamp(traits.impatience - 15, 0, 100);
        expression = t('portal.npcExprGrin');
        remember(t('portal.npcMemPhysics'));
        updateHud();
        return t('portal.npcReplyScience');
      }
      if (/(morty|stupid|idiot|dumb)/.test(lower)) {
        traits.impatience = clamp(traits.impatience + 18, 0, 100);
        expression = t('portal.npcExprAnnoyed');
        updateHud();
        return t('portal.npcReplyInsult');
      }
      if (/(help|teach|explain|how)/.test(lower)) {
        traits.impatience = clamp(traits.impatience - 8, 0, 100);
        expression = t('portal.npcExprGrin');
        remember(t('portal.npcMemHelp'));
        updateHud();
        return t('portal.npcReplyHelp');
      }
      if (/(hello|hi|hey)/.test(lower)) {
        expression = t('portal.npcExprSmirk');
        updateHud();
        return t('portal.npcReplyHello');
      }
      traits.impatience = clamp(traits.impatience + 8, 0, 100);
      expression = t('portal.npcExprSmirk');
      updateHud();
      return t('portal.npcReplyDefault');
    }

    document.querySelectorAll('[data-npc-wp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-npc-wp');
        if (!WAYPOINTS[key]) return;
        target = { ...WAYPOINTS[key] };
        moving = true;
        setTask(key);
        notify(t('portal.npcSent', { where: t(WAYPOINTS[key].labelKey) }));
      });
    });

    const form = byId('portalNpcForm');
    if (form) {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const input = byId('portalNpcInput');
        const text = (input?.value || '').trim();
        if (!text) return;
        appendMsg('user', text);
        input.value = '';
        setTimeout(() => appendMsg('rick', respond(text)), 350);
      });
    }

    const glbInput = byId('portalNpcGlbInput');
    if (glbInput) {
      glbInput.addEventListener('change', async () => {
        const file = glbInput.files?.[0];
        const out = byId('portalNpcGlbStatus');
        if (!file || !out) return;
        out.hidden = false;
        try {
          const inspection = inspectModel(file.name, new Uint8Array(await file.arrayBuffer()));
          if (!inspection.inspected) throw new Error('invalid model');
          out.textContent = t('portal.npcGlbLoaded', {
            name: file.name,
            meshes: inspection.meshes,
            vertices: inspection.vertices,
            triangles: inspection.triangles,
            animations: inspection.animations,
          });
        } catch {
          out.textContent = t('portal.npcGlbError');
        }
      });
    }

    function downloadText(name, content) {
      downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), name);
    }
    const wire = (id, name, content) => {
      const btn = byId(id);
      if (btn) btn.addEventListener('click', () => {
        try { downloadText(name, content); notify(t('portal.npcDownloaded', { name })); }
        catch (error) { notify(t('portal.npcDownloadError')); }
      });
    };
    wire('portalNpcDownloadHtmlBtn', 'index.html', NPC_LAB_INDEX_HTML);
    wire('portalNpcDownloadCssBtn', 'style.css', NPC_LAB_CSS);
    wire('portalNpcDownloadJsBtn', 'app.js', NPC_LAB_APP_JS);
    const zipBtn = byId('portalNpcDownloadZipBtn');
    if (zipBtn) zipBtn.addEventListener('click', () => {
      try {
        downloadBlob(createZipBlob(npcLabFiles(), 'Rick_C137_NPC_Live_Lab'), 'rick-c137-npc-live-lab.zip');
        notify(t('portal.npcKitDone'));
      } catch (error) { notify(t('portal.npcDownloadError')); }
    });

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    }
    let resizeFrame = 0;
    const scheduleResize = () => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(resize); };
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(scheduleResize);
      observer.observe(canvas.parentElement || canvas);
    } else window.addEventListener('resize', scheduleResize);
    resize();

    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = (e.clientX - drag.x) / canvas.clientWidth;
      const dy = (e.clientY - drag.y) / canvas.clientHeight;
      drag = { x: e.clientX, y: e.clientY };
      pos.x = clamp(pos.x + dx * 0.4, -0.45, 0.45);
      pos.y = clamp(pos.y + dy * 0.3, -0.25, 0.3);
      target = { ...pos };
      moving = false;
      setTask(null);
    });
    canvas.addEventListener('pointerup', () => { drag = null; });

    function drawRick(w, h, time) {
      const cx = w / 2 + pos.x * w;
      const groundY = h * 0.78 + pos.y * h * 0.4;
      const s = (h / 260) * pos.scale;
      const bob = moving ? Math.abs(Math.sin(walkPhase)) * 4 * s : Math.sin(time * 2) * 1.5 * s;
      const sway = moving ? Math.sin(walkPhase) * 0.06 : Math.sin(time * 1.1) * 0.03;
      const footY = groundY;
      const hipY = footY - 52 * s + bob;
      const shoulderY = hipY - 44 * s;
      const headY = shoulderY - 22 * s;
      ctx.save();
      ctx.translate(cx, 0);
      ctx.rotate(sway * 0.4);
      // legs
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 9 * s; ctx.lineCap = 'round';
      const legSwing = moving ? Math.sin(walkPhase) * 12 * s : 0;
      ctx.beginPath(); ctx.moveTo(-6 * s, hipY); ctx.lineTo(-6 * s + legSwing, footY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6 * s, hipY); ctx.lineTo(6 * s - legSwing, footY); ctx.stroke();
      // shoes
      ctx.fillStyle = '#222';
      ctx.fillRect(-12 * s + legSwing, footY - 3 * s, 12 * s, 5 * s);
      ctx.fillRect(2 * s - legSwing, footY - 3 * s, 12 * s, 5 * s);
      // lab coat torso
      ctx.fillStyle = '#f4f6f8';
      ctx.beginPath();
      ctx.moveTo(-16 * s, shoulderY); ctx.lineTo(16 * s, shoulderY);
      ctx.lineTo(13 * s, hipY + 8 * s); ctx.lineTo(-13 * s, hipY + 8 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#9fd8d4';
      ctx.fillRect(-5 * s, shoulderY + 2 * s, 10 * s, 26 * s);
      // arms
      const armSwing = moving ? Math.sin(walkPhase) * 14 * s : Math.sin(time * 1.5) * 3 * s;
      ctx.strokeStyle = '#f4f6f8'; ctx.lineWidth = 8 * s;
      ctx.beginPath(); ctx.moveTo(-15 * s, shoulderY + 4 * s); ctx.lineTo(-22 * s + armSwing, hipY + 6 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(15 * s, shoulderY + 4 * s); ctx.lineTo(22 * s - armSwing, hipY + 6 * s); ctx.stroke();
      // head
      const tilt = Math.sin(time * 1.3) * 0.08 + (traits.inebriation > 70 ? 0.12 : 0);
      ctx.save();
      ctx.translate(0, headY); ctx.rotate(tilt);
      ctx.fillStyle = '#bfe3f2';
      ctx.beginPath(); ctx.arc(0, 0, 13 * s, 0, Math.PI * 2); ctx.fill();
      // exposed brain
      ctx.fillStyle = '#ffb5a7';
      ctx.beginPath(); ctx.ellipse(0, -9 * s, 10 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e08a7a'; ctx.lineWidth = 1.2 * s;
      ctx.beginPath(); ctx.arc(-3 * s, -10 * s, 3 * s, 0.3, 2.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(3 * s, -9 * s, 3 * s, 0.4, 2.8); ctx.stroke();
      // spiky hair
      ctx.fillStyle = '#7cc7e8';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 6 * s - 3 * s, -11 * s);
        ctx.lineTo(i * 6 * s, -19 * s);
        ctx.lineTo(i * 6 * s + 3 * s, -11 * s);
        ctx.closePath(); ctx.fill();
      }
      // eyes + drool
      ctx.fillStyle = '#123';
      ctx.beginPath(); ctx.arc(-4.5 * s, 1 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5 * s, 1 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#39ff14'; ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo(3 * s, 7 * s); ctx.lineTo(4 * s, 12 * s); ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    function frame(now) {
      if (!running) return;
      if (!characterViewVisible()) { requestAnimationFrame(frame); return; }
      const time = now / 1000;
      const w = canvas.width; const h = canvas.height;
      if (moving) {
        const dx = target.x - pos.x; const dy = target.y - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.012) { moving = false; setTask(null); }
        else {
          const step = 0.0035;
          pos.x += (dx / dist) * step; pos.y += (dy / dist) * step;
          pos.scale += (target.scale - pos.scale) * 0.05;
          walkPhase += 0.22;
        }
      }
      // background garage
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#0a0d12'); grad.addColorStop(1, '#12171f');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      // portal ring
      const px = w / 2; const py = h * 0.42; const pr = h * 0.3;
      const pulse = 0.75 + Math.sin(time * 4) * 0.25;
      ctx.save();
      ctx.shadowColor = '#39ff14'; ctx.shadowBlur = 30 * pulse;
      ctx.strokeStyle = '#39ff14'; ctx.lineWidth = Math.max(3, h * 0.012);
      ctx.beginPath(); ctx.arc(px, py, pr, time * 0.3, time * 0.3 + Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      const pg = ctx.createRadialGradient(px, py, 4, px, py, pr);
      pg.addColorStop(0, 'rgba(57,255,20,0.5)'); pg.addColorStop(1, 'rgba(57,255,20,0.04)');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // floor
      ctx.strokeStyle = 'rgba(57,255,20,0.18)'; ctx.lineWidth = 1;
      for (let i = 0; i <= 8; i += 1) {
        const y = h * 0.62 + (i / 8) * h * 0.36;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      // workbench
      ctx.fillStyle = '#2a2f38';
      ctx.fillRect(w * 0.06, h * 0.6, w * 0.22, h * 0.05);
      ctx.fillRect(w * 0.08, h * 0.65, w * 0.03, h * 0.14);
      ctx.fillRect(w * 0.23, h * 0.65, w * 0.03, h * 0.14);
      ctx.fillStyle = '#39ff14';
      ctx.beginPath(); ctx.arc(w * 0.13, h * 0.58, h * 0.02, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#58a6ff';
      ctx.fillRect(w * 0.19, h * 0.55, w * 0.03, h * 0.05);
      drawRick(w, h, time);
      requestAnimationFrame(frame);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        const visible = entries[0]?.isIntersecting;
        if (visible && !running) { running = true; requestAnimationFrame(frame); }
        if (!visible) running = false;
      }).observe(canvas);
    }
    updateHud();
    appendMsg('rick', t('portal.npcWelcome'));
    requestAnimationFrame(frame);
  }
  return { bind };
}
