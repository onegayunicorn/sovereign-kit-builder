import { createZipBlob, downloadBlob } from './zip_builder.js';

export const MOTION_LIBRARY = [
  'Idle','Idle 1','Idle 2','Idle 3','Idle 4','Idle 5','Idle 6','Idle 7','Idle 8','Idle 9','Idle 10','Idle 11','Idle 12','Idle 13','Idle 14','Idle 15',
  'Casual Walk','Walking','Walking 2','Walk Backward','Walk Turn Left','Walk Turn Right','Unsteady Walk','Stumble Walk','Sneaky Walk','Confident Strut','Flirty Strut','Stage Walk','Penguin Walk','Zombie Walk','Frankenstein Walk','Mummy Stagger','Elderly Shaky Walk','Injured Walk','Limping Walk',
  'Run 2','Run 3','Run Fast','Running','Run and Jump','Run and Leap','Run to Walk Transition','Sprint and Sudden Stop',
  'Jump Attack','Jump Down from Wall','Jump Over Obstacle','Jump Rope','Jumping Jacks','Backflip','Wall Flip','Leap of Faith','Regular Jump','Happy Jump Female','Happy Jump Male',
  'Wave One Hand','Big Wave Hello','Hello Run','Call Gesture','Checkout Gesture','Listening Gesture','Talk with Hands Open','Talk Passionately','Stand and Chat','Sitting Answering Questions','Discuss While Moving','Phone Conversation','Texting Walk','Walking with Phone',
  'Agree Gesture','Alert','Finger Wag No','Shrug','Head Hold in Pain','Face Punch Reaction','Hit Reaction','BeHit FlyUp','Knock Down','Fall Down','Dead','Sleep','Sit and Drink','Stand and Drink','Chair Sit Idle Female','Chair Sit Idle Male','Sit Cross-legged','Lie Down, Hands Spread',
  'Boxing Practice','Boxing Guard, Prep Straight Punch','Punch Combo','Kick a Soccer Ball','High Kick','Roundhouse Kick','Spartan Kick','Sword Parry','Two-handed Parry','Mage Spell Cast','Charged Spell Cast','Archery Shot','Rifle Aim Turn Right','Forward Reload (subtle)','Standing Reload','Running Reload',
  'All Night Dance','Boom Dance','Bubble Dance','Gangnam Groove','Hip Hop Dance','Pop Dance LSA2','Joyful Dance with Hand Sway','You Groove','Ymca Dance','Clapping Run','Victory Cheer','Cheer with Both Hands',
  'Push Up','Situps','Bicycle Crunch','Air Squat','Burpee Exercise','Kettlebell Swing','Bicep Curl','Cardio Dance',
  'Climb Stairs','Ladder Climb','Climb Up Rope','Grab Bar and Swing Forward','Bar Hang Idle','Parkour Vault','Vault and Land','Unarmed Vault','Dodge and Counter','Roll Dodge','Forward Roll and Fire',
  'Open Door','Collect Object','Carry Heavy Object Walk','Female Stand Pick Fruit Basket','Male Bend Over Pick Up','Formal Bow','Gentlemans Bow','Victory','Victory Fist Pump'
];

export const CHARACTER_PROMPT = `A clay sculpture figurine of Rick Sanchez with an exposed pink brain, wearing his white lab coat, light teal undershirt, brown trousers, and dark shoes. Distinctive light blue spiky hair, green drool dripping from his mouth, bored cynical expression, handcrafted stop-motion claymation aesthetic, neutral standing A-pose with arms slightly away from the torso, clean plain background, studio lighting.`;

export const MOTION_PROMPT = `A cynical, loose character idle stance with casual swaying, subtle head tilt, and occasional expressive hand gesture, smooth natural humanoid motion.`;

export const PLACEHOLDER_OBJ = `# Wavefront OBJ test placeholder
# Humanoid A-Pose low-poly dummy
o Rick_Placeholder
v -0.15 1.55 0.15
v 0.15 1.55 0.15
v 0.15 1.85 0.15
v -0.15 1.85 0.15
v -0.15 1.55 -0.15
v 0.15 1.55 -0.15
v 0.15 1.85 -0.15
v -0.15 1.85 -0.15
v -0.25 0.80 0.12
v 0.25 0.80 0.12
v 0.30 1.50 0.12
v -0.30 1.50 0.12
v -0.25 0.80 -0.12
v 0.25 0.80 -0.12
v 0.30 1.50 -0.12
v -0.30 1.50 -0.12
v 0.30 1.45 0.08
v 0.75 0.95 0.08
v 0.70 0.90 -0.08
v 0.30 1.40 -0.08
v -0.30 1.45 0.08
v -0.75 0.95 0.08
v -0.70 0.90 -0.08
v -0.30 1.40 -0.08
v 0.05 0.00 0.08
v 0.22 0.00 0.08
v 0.24 0.80 0.08
v 0.05 0.80 0.08
v -0.22 0.00 0.08
v -0.05 0.00 0.08
v -0.05 0.80 0.08
v -0.24 0.80 0.08
f 1 2 3 4
f 5 8 7 6
f 1 5 6 2
f 2 6 7 3
f 3 7 8 4
f 5 1 4 8
f 9 10 11 12
f 13 16 15 14
f 9 13 14 10
f 10 14 15 11
f 11 15 16 12
f 13 9 12 16
f 17 18 19 20
f 21 22 23 24
f 25 26 27 28
f 29 30 31 32
`;

export const TEST_LOADER_JS = [
  "import * as THREE from 'three';",
  "import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';",
  "import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';",
  "const scene = new THREE.Scene();",
  "const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);",
  "camera.position.set(0, 1.5, 3);",
  "const objLoader = new OBJLoader();",
  "objLoader.load('./test_placeholder.obj', (obj) => { obj.position.set(-1, 0, 0); scene.add(obj); });",
  "const gltfLoader = new GLTFLoader();",
  "gltfLoader.load('./rick_animated.glb', (gltf) => { gltf.scene.position.set(1, 0, 0); scene.add(gltf.scene); console.log('Rick GLB animations:', gltf.animations); });",
  ""
].join('\n');

export const INSPECT_GLB_JS = [
  "/** inspect_glb.js — Run: node inspect_glb.js ./assets/rick_animated.glb — npm i @gltf-transform/core */",
  "import { NodeIO } from '@gltf-transform/core';",
  "const io = new NodeIO();",
  "const doc = await io.read(process.argv[2] || './assets/rick_animated.glb');",
  "const root = doc.getRoot();",
  "console.log('Meshes:', root.listMeshes().length, 'Materials:', root.listMaterials().length, 'Textures:', root.listTextures().length, 'Skins:', root.listSkins().length, 'Animations:', root.listAnimations().length);",
  "root.listAnimations().forEach((a, i) => console.log(i + 1, a.getName() || 'Unnamed', a.listChannels().length + ' channels'));",
  "root.listMeshes().forEach((m, i) => console.log('Mesh', i + 1, m.getName() || 'DefaultMesh'));",
  ""
].join('\n');

export function animatedTestHtml() {
  const lines = [
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>3D Character Animation Test Harness</title>',
    '<style>body{margin:0;overflow:hidden;background:#0d1117;font-family:sans-serif}#ui{position:absolute;top:16px;left:16px;background:rgba(22,27,34,.88);border:1px solid #30363d;border-radius:8px;padding:14px 18px;color:#e6edf3;z-index:10;max-width:320px}h3{color:#39ff14;margin:0 0 8px}p{color:#8b949e;font-size:12px;line-height:1.4}.btn{background:#238636;color:#fff;border:0;padding:8px 12px;border-radius:6px;cursor:pointer}#status{margin-top:10px;color:#58a6ff;font-size:12px}</style>',
    '<script async src="https://unpkg.com/es-module-shims@1.6.3/dist/es-module-shims.js"></script>',
    '<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script>',
    '</head><body><div id="ui"><h3>Character Animation Test</h3><p>Procedural rig test. Drop your downloaded <b>rick_animated.glb</b> beside this file (or use the file picker in the Sovereign Portal version) to test your actual asset.</p><button class="btn" id="toggle">Switch Motion Mode</button><div id="status">Active: Procedural Rig Test</div></div><div id="c"></div>',
    '<script type="module">',
    "import * as THREE from 'three'; import { OrbitControls } from 'three/addons/controls/OrbitControls.js'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';",
    "const scene=new THREE.Scene(); scene.background=new THREE.Color(0x0e1117);",
    "const camera=new THREE.PerspectiveCamera(45,innerWidth/innerHeight,0.1,50); camera.position.set(0,1.4,3.2);",
    "const renderer=new THREE.WebGLRenderer({antialias:true}); renderer.setSize(innerWidth,innerHeight); document.getElementById('c').appendChild(renderer.domElement);",
    "const controls=new OrbitControls(camera,renderer.domElement); controls.target.set(0,0.9,0); controls.enableDamping=true;",
    "scene.add(new THREE.AmbientLight(0xffffff,0.9)); const dl=new THREE.DirectionalLight(0xffffff,2); dl.position.set(2,4,3); scene.add(dl);",
    "const floor=new THREE.Mesh(new THREE.CircleGeometry(3,32),new THREE.MeshStandardMaterial({color:0x161b22})); floor.rotation.x=-Math.PI/2; scene.add(floor);",
    "const g=new THREE.Group(); scene.add(g); const mat=new THREE.MeshStandardMaterial({color:0x58a6ff}); const hm=new THREE.MeshStandardMaterial({color:0xff7b72});",
    "const pelvis=new THREE.Group(); pelvis.position.y=0.85; g.add(pelvis);",
    "const torso=new THREE.Mesh(new THREE.BoxGeometry(0.35,0.5,0.2),mat); torso.position.y=0.25; pelvis.add(torso);",
    "const head=new THREE.Group(); head.position.y=0.55; pelvis.add(head); const headMesh=new THREE.Mesh(new THREE.SphereGeometry(0.18,16,16),hm); headMesh.position.y=0.15; head.add(headMesh);",
    "function arm(x){const a=new THREE.Group(); a.position.set(x,0.45,0); const m=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.4),mat); m.position.y=-0.2; a.add(m); pelvis.add(a); return a;}",
    "const la=arm(0.24), ra=arm(-0.24); la.rotation.z=-0.4; ra.rotation.z=0.4;",
    "let mode=0; document.getElementById('toggle').onclick=()=>{mode=(mode+1)%2; document.getElementById('status').textContent=mode?'Active: Swaying Walk Cycle':'Active: Gentle Idle / Breathing';};",
    "new GLTFLoader().load('./rick_animated.glb',gltf=>{scene.remove(g); scene.add(gltf.scene); if(gltf.animations.length){const mx=new THREE.AnimationMixer(gltf.scene); mx.clipAction(gltf.animations[0]).play(); renderer.setAnimationLoop(()=>{mx.update(0.016); controls.update(); renderer.render(scene,camera);}); document.getElementById('status').textContent='Loaded Rick GLB ('+gltf.animations.length+' animations)';}},undefined,()=>console.log('Procedural rig fallback')); ",
    "const clock=new THREE.Clock(); (function anim(){requestAnimationFrame(anim); const t=clock.getElapsedTime(); if(mode===0){pelvis.position.y=0.85+Math.sin(t*2)*0.015; head.rotation.y=Math.sin(t*1.2)*0.15; head.rotation.x=Math.sin(t*2)*0.05; la.rotation.z=-0.4+Math.sin(t*2)*0.05; ra.rotation.z=0.4-Math.sin(t*2)*0.05;}else{pelvis.position.y=0.85+Math.abs(Math.sin(t*4))*0.03; pelvis.rotation.y=Math.sin(t*2)*0.1; la.rotation.x=Math.sin(t*4)*0.4; ra.rotation.x=-Math.sin(t*4)*0.4;} controls.update(); renderer.render(scene,camera);})();",
    "addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight);});",
    '</script></body></html>'
  ];
  return lines.join('\n');
}

export const TIMELINE_BEATS = [
  { n: 1, title: 'Root', medium: 'Now', scale: 1, desc: 'Save the baseline transform, speed and collision radius. Start at scale 1.' },
  { n: 2, title: 'Route A', medium: 'Past: reduce', scale: 0.1, desc: 'Our present simulates a smaller past medium.' },
  { n: 3, title: 'Nested future', medium: 'Future: enlarge', scale: 10, desc: 'That past simulates an enlarged future, which simulates our present.' },
  { n: 4, title: 'Return', medium: 'Present: reset', scale: 1, desc: 'Reveal the nested present, then restore root scale 1.' },
  { n: 5, title: 'Route B', medium: 'Future: enlarge', scale: 10, desc: 'Our present simulates a larger future medium.' },
  { n: 6, title: 'Nested past', medium: 'Past: reduce', scale: 0.1, desc: 'That future simulates a reduced past, which simulates our present.' },
  { n: 7, title: 'Return', medium: 'Present: reset', scale: 1, desc: 'Compare both nested presents; restore the baseline without accumulated drift.' }
];

function modeForMotion(name) {
  const s = String(name || '').toLowerCase();
  if (/dance|groove|ymca|cheer|clap/.test(s)) return 'dance';
  if (/punch|kick|attack|shoot|archery|sword|slash|boxing|spell|reload|aim/.test(s)) return 'action';
  if (/walk|run|sprint|jog|strut|stagger|limp|stumble|vault|climb|jump|leap|roll|dodge/.test(s)) return 'walk';
  if (/sit|lie|sleep|dead|fall|knock/.test(s)) return 'rest';
  return 'idle';
}

function parseGlb(buffer) {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== 'glTF') throw new Error('not-glb');
  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== 0x4e4f534a) throw new Error('bad-json-chunk');
  const text = new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen));
  const j = JSON.parse(text);
  return {
    meshes: (j.meshes || []).length,
    materials: (j.materials || []).length,
    skins: (j.skins || []).length,
    animations: (j.animations || []).map((a) => a.name || 'Unnamed'),
    nodes: (j.nodes || []).length
  };
}

export function createPortalAnimation({ t, notify }) {
  const root = document.querySelector('[data-app-page="portal"]');
  if (!root) return { bind() {} };
  const $ = (id) => root.querySelector(`#${id}`) || document.getElementById(id);
  const characterViewVisible = () => root.querySelector('[data-portal-tab="character"]')?.getAttribute('aria-pressed') === 'true';
  let mode = 'idle';
  let raf = 0;
  let beatIndex = 0;
  let currentScale = 1;
  const visited = new Set([1]);
  let blockedTried = false;
  let scaleFollowed = false;

  function downloadText(name, content, type = 'text/plain') {
    downloadBlob(new Blob([content], { type }), name);
  }

  function drawMannequin(now) {
    const canvas = $('portalAnimCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 260;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.fillStyle = '#060a0e'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,255,136,.25)'; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    const tSec = now / 1000;
    const cx = w / 2;
    let bob = 0, sway = 0, armSwing = 0, armRaise = 0, legSwing = 0, headTilt = 0;
    if (mode === 'idle') { bob = Math.sin(tSec * 2) * 3; sway = Math.sin(tSec * 1.2) * 4; armSwing = Math.sin(tSec * 2) * 5; headTilt = Math.sin(tSec * 1.2) * 0.12; }
    if (mode === 'walk') { bob = -Math.abs(Math.sin(tSec * 4)) * 6; sway = Math.sin(tSec * 2) * 8; armSwing = Math.sin(tSec * 4) * 26; legSwing = Math.sin(tSec * 4) * 22; }
    if (mode === 'dance') { bob = -Math.abs(Math.sin(tSec * 6)) * 8; sway = Math.sin(tSec * 3) * 14; armRaise = -30 + Math.sin(tSec * 6) * 18; armSwing = Math.sin(tSec * 6) * 30; legSwing = Math.sin(tSec * 6) * 10; }
    if (mode === 'action') { bob = Math.sin(tSec * 5) * 2; armSwing = Math.sin(tSec * 5) * 34; armRaise = -18; legSwing = Math.sin(tSec * 5) * 12; headTilt = 0.08; }
    if (mode === 'rest') { bob = 14; armSwing = 4; legSwing = 4; }
    const pelvis = { x: cx + sway, y: h * 0.52 + bob };
    const chest = { x: pelvis.x + sway * 0.3, y: pelvis.y - h * 0.22 };
    const head = { x: chest.x + Math.sin(headTilt) * 20, y: chest.y - h * 0.16 };
    const hipL = { x: pelvis.x - 14, y: pelvis.y + 4 };
    const hipR = { x: pelvis.x + 14, y: pelvis.y + 4 };
    const footY = h * 0.88;
    const footL = { x: hipL.x + Math.sin((legSwing * Math.PI) / 180) * 34, y: footY };
    const footR = { x: hipR.x - Math.sin((legSwing * Math.PI) / 180) * 34, y: footY };
    const kneeL = { x: (hipL.x + footL.x) / 2, y: (hipL.y + footY) / 2 };
    const kneeR = { x: (hipR.x + footR.x) / 2, y: (hipR.y + footY) / 2 };
    const shL = { x: chest.x - 22, y: chest.y + 6 };
    const shR = { x: chest.x + 22, y: chest.y + 6 };
    const handL = { x: shL.x - 16 + Math.sin((armSwing * Math.PI) / 180) * 18, y: shL.y + 52 + armRaise * 0.4 };
    const handR = { x: shR.x + 16 - Math.sin((armSwing * Math.PI) / 180) * 18, y: shR.y + 52 + armRaise * 0.4 };
    const elbL = { x: (shL.x + handL.x) / 2 - 6, y: (shL.y + handL.y) / 2 };
    const elbR = { x: (shR.x + handR.x) / 2 + 6, y: (shR.y + handR.y) / 2 };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 7;
    const limb = (a, b, c) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke(); };
    limb(hipL, kneeL, footL); limb(hipR, kneeR, footR); limb(shL, elbL, handL); limb(shR, elbR, handR);
    ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(pelvis.x, pelvis.y); ctx.lineTo(chest.x, chest.y); ctx.stroke();
    ctx.fillStyle = '#ff7b72'; ctx.beginPath(); ctx.arc(head.x, head.y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d4ff00';
    [pelvis, chest, head, shL, shR, elbL, elbR, handL, handR, hipL, hipR, kneeL, kneeR, footL, footR].forEach((p) => { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#9fd8bb'; ctx.font = '11px monospace';
    ctx.fillText(`${mode.toUpperCase()} · ${$('portalMotionSelect')?.value || ''}`, 10, 18);
  }

  function renderTimeline() {
    const beat = TIMELINE_BEATS[beatIndex];
    const title = $('portalTimelineTitle');
    const desc = $('portalTimelineDesc');
    const visual = $('portalTimelineVisual');
    const checks = $('portalTimelineChecks');
    const prog = $('portalTimelineProgress');
    if (!title || !beat) return;
    title.textContent = `${t('portal.tlBeat')} ${beat.n}/7 · ${beat.title} — ${beat.medium}`;
    desc.textContent = beat.desc;
    const scaleEl = $('portalTimelineScale');
    if (scaleEl) scaleEl.textContent = `${t('portal.tlScale')}: ${currentScale}× · ${t('portal.tlSpeed')}: ${currentScale}× · ${t('portal.tlRadius')}: ${currentScale}×`;
    if (visual) {
      visual.replaceChildren();
      const mk = (label, size, cls) => {
        const d = document.createElement('div');
        d.className = `portal-tl-box ${cls}`;
        d.style.width = `${size}px`; d.style.height = `${size}px`;
        const s = document.createElement('span'); s.textContent = label; d.append(s); visual.append(d);
      };
      mk('ROOT 1×', 54, 'root');
      mk(`NESTED ${currentScale}×`, Math.max(22, Math.min(110, 30 * currentScale)), 'nested');
    }
    const checksData = [
      { label: t('portal.tlCheckRoutes'), ok: visited.has(2) && visited.has(5) && visited.has(7) },
      { label: t('portal.tlCheckScale'), ok: scaleFollowed },
      { label: t('portal.tlCheckBlocked'), ok: blockedTried },
      { label: t('portal.tlCheckReturn'), ok: currentScale === 1 && (beat.n === 1 || beat.n === 4 || beat.n === 7) && visited.size >= 4 }
    ];
    const done = checksData.filter((c) => c.ok).length;
    if (prog) prog.textContent = `${done}/4`;
    if (checks) {
      checks.replaceChildren();
      checksData.forEach((c) => {
        const li = document.createElement('li');
        li.className = c.ok ? 'ok' : '';
        li.textContent = `${c.ok ? '✓' : '○'} ${c.label}`;
        checks.append(li);
      });
    }
  }

  function goBeat(delta) {
    const next = Math.max(0, Math.min(TIMELINE_BEATS.length - 1, beatIndex + delta));
    const beat = TIMELINE_BEATS[next];
    const blocked = $('portalTimelineBlocked')?.checked;
    if (blocked && beat.scale !== currentScale) {
      blockedTried = true;
      notify(t('portal.tlBlockedMsg'));
      renderTimeline();
      return;
    }
    beatIndex = next;
    visited.add(beat.n);
    if (beat.scale !== currentScale) scaleFollowed = true;
    currentScale = beat.scale;
    renderTimeline();
  }

  function setScale(value) {
    const clamped = Math.max(0.1, Math.min(10, Number(value) || 1));
    const blocked = $('portalTimelineBlocked')?.checked;
    if (blocked && clamped !== currentScale) {
      blockedTried = true;
      notify(t('portal.tlBlockedMsg'));
      renderTimeline();
      return;
    }
    currentScale = clamped;
    scaleFollowed = true;
    renderTimeline();
  }

  function bind() {
    const select = $('portalMotionSelect');
    if (select) {
      select.replaceChildren();
      MOTION_LIBRARY.forEach((name) => {
        const o = document.createElement('option');
        o.value = name; o.textContent = name; select.append(o);
      });
      select.value = 'Idle';
      select.addEventListener('change', () => {
        mode = modeForMotion(select.value);
        const st = $('portalAnimStatus');
        if (st) st.textContent = `${t('portal.animActive')}: ${select.value} (${mode})`;
      });
    }
    $('portalMotionModeBtn')?.addEventListener('click', () => {
      const order = ['idle', 'walk', 'dance', 'action', 'rest'];
      mode = order[(order.indexOf(mode) + 1) % order.length];
      const st = $('portalAnimStatus');
      if (st) st.textContent = `${t('portal.animActive')}: ${mode}`;
    });
    const canvas = $('portalAnimCanvas');
    if (canvas) {
      const loop = (now) => { if (characterViewVisible()) drawMannequin(now); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    }
    $('portalGlbInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const out = $('portalAnimStats');
      if (!file || !out) return;
      out.hidden = false;
      try {
        const buf = await file.arrayBuffer();
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.glb')) {
          const info = parseGlb(buf);
          out.textContent = `${file.name} · ${t('portal.animMeshes')}: ${info.meshes} · ${t('portal.animMaterials')}: ${info.materials} · ${t('portal.animSkins')}: ${info.skins} · ${t('portal.animClips')}: ${info.animations.length ? info.animations.join(', ') : '0'}`;
        } else if (lower.endsWith('.obj')) {
          const text = new TextDecoder().decode(buf);
          const v = (text.match(/^v\s/gm) || []).length;
          const f = (text.match(/^f\s/gm) || []).length;
          out.textContent = `${file.name} · ${t('portal.animVertices')}: ${v} · ${t('portal.animFaces')}: ${f}`;
        } else {
          out.textContent = t('portal.animUnsupported');
        }
      } catch {
        out.textContent = t('portal.animInspectError');
      }
    });
    $('portalDownloadHarnessBtn')?.addEventListener('click', () => downloadText('animated_test.html', animatedTestHtml(), 'text/html'));
    $('portalDownloadObjBtn')?.addEventListener('click', () => downloadText('test_placeholder.obj', PLACEHOLDER_OBJ));
    $('portalDownloadLoaderBtn')?.addEventListener('click', () => downloadText('test_loader.js', TEST_LOADER_JS, 'text/javascript'));
    $('portalDownloadInspectBtn')?.addEventListener('click', () => downloadText('inspect_glb.js', INSPECT_GLB_JS, 'text/javascript'));
    $('portalDownloadPromptsBtn')?.addEventListener('click', () => downloadText('rick_prompts.md', `# Character Design Prompt\n\n${CHARACTER_PROMPT}\n\n# Animation Motion Prompt\n\n${MOTION_PROMPT}\n\n# GLB Download\n\nDownload your animated Rick GLB from the Meshy Canvas card (Rick Second Video Animation), rename it to rick_animated.glb, and place it beside animated_test.html.\n`, 'text/markdown'));
    $('portalDownloadAllAnimBtn')?.addEventListener('click', () => {
      try {
        const blob = createZipBlob([
          { path: 'animated_test.html', content: animatedTestHtml() },
          { path: 'test_placeholder.obj', content: PLACEHOLDER_OBJ },
          { path: 'test_loader.js', content: TEST_LOADER_JS },
          { path: 'inspect_glb.js', content: INSPECT_GLB_JS },
          { path: 'rick_prompts.md', content: `# Character Design Prompt\n\n${CHARACTER_PROMPT}\n\n# Animation Motion Prompt\n\n${MOTION_PROMPT}\n` },
          { path: 'motions.txt', content: MOTION_LIBRARY.join('\n') },
          { path: 'recursive_timeline.md', content: TIMELINE_BEATS.map((b) => `${b.n}. ${b.title} (${b.medium}, scale ${b.scale}) — ${b.desc}`).join('\n') }
        ], 'rick-animation-test-kit');
        downloadBlob(blob, 'rick-animation-test-kit.zip');
        notify(t('portal.animKitDone'));
      } catch { notify(t('portal.exportError')); }
    });
    $('portalTimelinePrev')?.addEventListener('click', () => goBeat(-1));
    $('portalTimelineNext')?.addEventListener('click', () => goBeat(1));
    $('portalScale01')?.addEventListener('click', () => setScale(0.1));
    $('portalScale1')?.addEventListener('click', () => setScale(1));
    $('portalScale10')?.addEventListener('click', () => setScale(10));
    $('portalTimelineBlocked')?.addEventListener('change', renderTimeline);
    renderTimeline();
  }
  return { bind, destroy() { cancelAnimationFrame(raf); } };
}
