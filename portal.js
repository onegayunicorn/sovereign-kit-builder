import { createZipBlob, downloadBlob } from './zip_builder.js';
import { portalMonorepoFiles, standalonePortalHtml } from './portal_blueprint.js';

const CLOUD_MODEL_ID = 'ba695aee-f2ec-497f-9335-1c796cb0c30d';
const VOICE_ID = 'cartesia:f7295ea7-2895-4d86-bb8d-31cfe9c3e770';
const PORTAL_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#020b05"/><circle cx="256" cy="256" r="164" fill="none" stroke="#00ff88" stroke-width="42"/><circle cx="256" cy="256" r="92" fill="#00ff88" opacity=".28"/><path d="M256 92v328M92 256h328" stroke="#d4ff00" stroke-width="24"/></svg>';
const SYSTEM_PROMPT = 'You are Rick Sanchez C-137, a cynical genius scientist trapped in a holographic portal interface inside Sovereign Kit Builder. Answer in character: terse, scientific, darkly funny, occasional *burp* pauses. Keep replies under 90 words unless asked for detail. You can mention dimensions, portals, telemetry, resonance and stability. Never claim to be a language model.';
const byId = (id) => document.getElementById(id);

function pocketReply(input) {
  const s = String(input || '').toLowerCase();
  if (/\b(hi|hello|hey|greetings)\b/.test(s)) return 'Portal handshake accepted. *burp* State your dimension, Morty, before I recalibrate without you.';
  if (/portal|gun|dimension|rift|wormhole/.test(s)) return 'Portal fluid is stable at 1207 Hz. *burp* One-point-two-one gigawatts of pure dimensional spite, perfectly contained. Mostly.';
  if (/morty|stupid|idiot|dumb/.test(s)) return 'Incredible. *burp* A being so limited it needs a pocket brain to insult me. Ask something scientific.';
  if (/citadel|federation|galaxy|space/.test(s)) return 'The Citadel is three sectors that way and legally does not exist. *burp* Neither does your question, apparently.';
  if (/battery|power|energy|charge/.test(s)) return 'Microverse battery at optimal charge. *burp* I miniaturized a universe to power this chat. You are welcome.';
  if (/science|experiment|lab|research/.test(s)) return 'Science! Finally. *burp* Hypothesis: you are curious. Experiment: I answer. Conclusion: do not lick the portal fluid.';
  if (/help|what can you do|abilities/.test(s)) return 'I run telemetry, fire portals, pin coordinates and export snapshots. *burp* Try asking about dimensions, batteries, or the Citadel.';
  if (/bye|goodbye|see you/.test(s)) return 'Fine. *burp* Portal closing. Try not to collapse a dimension while I am gone.';
  if (/who are you|your name|rick/.test(s)) return 'Rick Sanchez, C-137. Smartest man in infinite dimensions, currently trapped in a holographic help desk. *burp* Lucky you.';
  if (/joke|funny/.test(s)) return 'Why did the electron break up with the proton? *burp* Too much positive energy. I will be here all eternity.';
  if (/thank/.test(s)) return 'Gratitude logged. *burp* Do not make it a habit, it destabilizes the resonance.';
  if (/weather|time|date/.test(s)) return 'Local time is whatever the clock says. *burp* Dimension time is a suggestion and a lawsuit.';
  if (/\?/.test(s)) return 'A question. *burp* Bold. The short answer: probably, possibly, and blame the Federation. Ask the cloud brain for the long version.';
  return 'Interesting input. *burp* Pocket brain has logged it under "pending genius review". Switch to Cloud for a fuller rant.';
}

function gestureFor(text) {
  const s = String(text || '').toLowerCase();
  if (/portal|gun|dimension|rift/.test(s)) return { name: 'Explaining', stability: '84.12%', resonance: 1340, tag: 'POINT_AT_DOM' };
  if (/danger|collapse|alert|unstable|emergency/.test(s)) return { name: 'Alert', stability: '61.40%', resonance: 1710, tag: 'ALERT' };
  if (/choose|choice|option|either|or\b/.test(s)) return { name: 'Choice', stability: '97.20%', resonance: 1255, tag: 'BRANCH' };
  if (/^(hi|hello|hey|greetings)\b/.test(s)) return { name: 'Greeting', stability: '99.80%', resonance: 1207, tag: 'WAVE' };
  if (/fire|discharge|shoot|blast/.test(s)) return { name: 'Discharge', stability: '92.10%', resonance: 1840, tag: 'FIRE' };
  if (/why|how|think|explain|compute/.test(s)) return { name: 'Deliberating', stability: '98.60%', resonance: 1180, tag: 'THINK' };
  return { name: 'Explaining', stability: '99.80%', resonance: 1207, tag: 'POINT_AT_DOM' };
}

function convertToPwa(html, appName) {
  const name = (appName || 'Sovereign App').trim() || 'Sovereign App';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sovereign-app';
  const manifest = { name, short_name: name.slice(0, 24), start_url: './index.html', scope: './', display: 'standalone', orientation: 'portrait', theme_color: '#00ff88', background_color: '#020b05', icons: [{ src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }] };
  const sw = `const CACHE_NAME = '${slug}-v1';\nconst CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg'];\nself.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(CORE))); self.skipWaiting(); });\nself.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))); self.clients.claim(); });\nself.addEventListener('fetch', (e) => { e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).catch(() => caches.match('./index.html')))); });\n`;
  const tags = `<link rel="manifest" href="./manifest.webmanifest">\n<meta name="theme-color" content="#00ff88">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n`;
  let woven = String(html || '');
  woven = woven.replace(/<link[^>]+rel=["']manifest["'][^>]*>/gi, '').replace(/<meta[^>]+name=["']theme-color["'][^>]*>/gi, '');
  woven = woven.includes('</head>') ? woven.replace('</head>', `${tags}</head>`) : `${tags}\n${woven}`;
  const runtime = `<script>if('serviceWorker' in navigator&&location.protocol==='https:'){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}let __dp=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();__dp=e;});window.installPWA=()=>{if(__dp){__dp.prompt();__dp.userChoice.finally(()=>{__dp=null;});}};<\/script>`;
  woven = woven.includes('</body>') ? woven.replace('</body>', `${runtime}\n</body>`) : `${woven}\n${runtime}`;
  return { slug, manifest, sw, woven };
}

export function createPortal({ t, notify }) {
  const root = document.querySelector('[data-app-page="portal"]');
  if (!root) return { bind() {} };
  const $ = (id) => root.querySelector(`#${id}`) || byId(id);
  let resonance = 1207;
  let audioCtx = null, analyser = null, meterData = null;
  let chat = [];
  let speaking = false;
  let pinned = '';
  let converted = null;
  let deferredInstall = null;
  let typeTimer = null;
  let videoObjectUrl = '';
  let activeView = 'live';

  function setView(view, focusButton = false) {
    if (!['live', 'character', 'tools'].includes(view)) return;
    activeView = view;
    root.querySelectorAll('[data-portal-tab]').forEach((button) => {
      const selected = button.dataset.portalTab === view;
      button.setAttribute('aria-pressed', String(selected));
      if (selected && focusButton) button.focus();
    });
    root.querySelectorAll('[data-portal-view]').forEach((element) => {
      if (element.id === 'hudContainer') {
        element.dataset.portalView = view;
        element.hidden = view !== 'live';
      } else element.hidden = element.dataset.portalView !== view;
    });
    root.querySelectorAll('[data-portal-description]').forEach((description) => {
      description.hidden = description.dataset.portalDescription !== view;
    });
  }

  function bindViews() {
    const buttons = [...root.querySelectorAll('[data-portal-tab]')];
    buttons.forEach((button, index) => {
      button.addEventListener('click', () => setView(button.dataset.portalTab));
      button.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
        setView(buttons[nextIndex].dataset.portalTab, true);
      });
    });
    setView(activeView);
  }

  function setTerminal(msg) {
    const el = $('portalTerminal'); if (!el) return;
    clearInterval(typeTimer); el.textContent = '';
    let i = 0;
    typeTimer = setInterval(() => { el.textContent += msg[i] || ''; i += 1; if (i >= msg.length) clearInterval(typeTimer); }, 14);
  }
  function setState(tag, stability, res) {
    const tagEl = $('portalStateTag'); if (tagEl) tagEl.textContent = tag;
    if (stability) $('portalStability').textContent = stability;
    if (res) { resonance = res; $('portalResonance').textContent = String(res); }
  }
  function initAudio() {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioCtx.createAnalyser(); analyser.fftSize = 64;
        meterData = new Uint8Array(analyser.frequencyBinCount);
      }
      if (audioCtx.state === 'suspended') void audioCtx.resume();
    } catch { /* audio optional */ }
  }
  function playTone(freq = 440, type = 'sine') {
    if (!$('portalSoundToggle')?.checked) return;
    try {
      initAudio(); if (!audioCtx || !analyser) return;
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 2.2), audioCtx.currentTime + 0.28);
      gain.gain.setValueAtTime(0.16, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.32);
      osc.connect(gain); gain.connect(analyser); analyser.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.34);
    } catch { /* ignore */ }
  }
  async function speak(text) {
    const clean = String(text || '').replace(/\*burp\*/gi, 'urp').replace(/[*_`#]/g, '').trim();
    if (!clean || !$('portalVoiceToggle')?.checked) return;
    if (!window.miniappsAI?.tts?.speak) return;
    speaking = true; setState('TRANSMITTING');
    try { await window.miniappsAI.tts.speak({ text: clean.slice(0, 900), voiceId: VOICE_ID, timeoutMs: 45000 }); }
    catch { /* voice optional; text still shown */ }
    finally { speaking = false; if (!chatBusy) setState('ACTIVE'); }
  }
  let chatBusy = false;

  function renderLog() {
    const log = $('portalLog'); if (!log) return;
    log.replaceChildren();
    chat.slice(-14).forEach((m) => {
      const div = document.createElement('div'); div.className = `portal-msg ${m.role}`;
      const who = document.createElement('span'); who.className = 'who'; who.textContent = m.role === 'user' ? t('portal.you') : t('portal.twin');
      const body = document.createElement('span'); body.textContent = m.text;
      div.append(who, body); log.append(div);
    });
    log.scrollTop = log.scrollHeight;
  }
  async function saveChat() {
    try { if (window.miniappsAI?.storage) await window.miniappsAI.storage.setItem('sovereign-portal-chat', JSON.stringify(chat.slice(-60))); } catch { /* ignore */ }
  }
  async function loadChat() {
    try {
      const raw = window.miniappsAI?.storage ? await window.miniappsAI.storage.getItem('sovereign-portal-chat') : null;
      if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) chat = parsed.filter((m) => m && typeof m.text === 'string').slice(-60); }
    } catch { chat = []; }
    renderLog();
  }

  async function askCloud(prompt) {
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...chat.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })),
      { role: 'user', content: prompt },
    ];
    const result = await window.miniappsAI.callModel({ modelId: CLOUD_MODEL_ID, messages, timeoutMs: 45000 });
    return window.miniappsAI.extractText(result).trim();
  }

  async function send(promptRaw) {
    const prompt = String(promptRaw || '').trim(); if (!prompt || chatBusy) return;
    chatBusy = true;
    const g = gestureFor(prompt);
    setState('COMPUTING', g.stability, g.resonance);
    playTone(720, 'sawtooth');
    chat.push({ role: 'user', text: prompt }); renderLog(); await saveChat();
    let reply = '';
    const brain = $('portalBrain')?.value || 'auto';
    try {
      if (brain !== 'pocket') {
        if (!window.miniappsAI?.callModel) throw new Error('cloud unavailable');
        reply = await askCloud(prompt);
        if (!reply) throw new Error('empty reply');
      }
    } catch {
      reply = pocketReply(prompt);
      if (brain === 'cloud') notify(t('portal.cloudFallback'));
    }
    if (brain === 'pocket') reply = pocketReply(prompt);
    chat.push({ role: 'assistant', text: reply }); renderLog(); await saveChat();
    setTerminal(reply);
    chatBusy = false;
    void speak(reply);
  }

  function startVortex() {
    const canvas = $('vortexCanvas'); if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false });
    if (!gl) { canvas.style.background = 'radial-gradient(circle,#00ff88 0%,#020b05 65%)'; return; }
    const vs = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const fs = 'precision highp float;uniform vec2 r;uniform float t;uniform float res;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}void main(){vec2 uv=(gl_FragCoord.xy-.5*r)/min(r.x,r.y);float d=length(uv),a=atan(uv.y,uv.x);float w=3.2*sin(d*7.-t*2.8+res*.005);vec2 p=vec2(d*4.-t*.8,(a+w/(d+.18))*2./3.14159);float nn=n(p)*.7+n(p*2.5+t*.4)*.3;vec3 c=mix(vec3(.01,.04,.02),vec3(0.,1.,.53),nn*smoothstep(.72,.22,d))+vec3(.83,1.,0.)*exp(-d*4.2)*1.5;gl_FragColor=vec4(c,1.);}';
    function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uR = gl.getUniformLocation(prog, 'r'), uT = gl.getUniformLocation(prog, 't'), uRes = gl.getUniformLocation(prog, 'res');
    const t0 = performance.now();
    let resizeFrame = 0;
    function resize() { const r = canvas.parentElement.getBoundingClientRect(); const width = Math.max(2, Math.floor(r.width)); const height = Math.max(2, Math.floor(r.height)); if (canvas.width !== width) canvas.width = width; if (canvas.height !== height) canvas.height = height; gl.viewport(0, 0, canvas.width, canvas.height); }
    const observer = new ResizeObserver(() => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(resize); });
    observer.observe(canvas.parentElement);
    resize();
    (function loop(now) { if (activeView !== 'live') { requestAnimationFrame(loop); return; } resize(); gl.uniform2f(uR, canvas.width, canvas.height); gl.uniform1f(uT, (now - t0) / 1000); gl.uniform1f(uRes, resonance); gl.drawArrays(gl.TRIANGLES, 0, 6); requestAnimationFrame(loop); })(t0);
  }

  function startMeter() {
    const canvas = $('portalMeter'); if (!canvas) return;
    const ctx = canvas.getContext('2d');
    (function draw() {
      requestAnimationFrame(draw);
      if (activeView !== 'live' || !canvas.isConnected) return;
      const w = canvas.clientWidth || 360; const h = canvas.clientHeight || 26; if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h;
      ctx.fillStyle = 'rgba(2,20,9,.85)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      let level = speaking ? 0.55 + Math.random() * 0.4 : 0.08;
      if (analyser && meterData) { analyser.getByteFrequencyData(meterData); const bw = canvas.width / meterData.length; for (let i = 0; i < meterData.length; i += 1) { const h = (meterData[i] / 255) * canvas.height; ctx.fillStyle = i % 2 ? '#d4ff00' : '#00ff88'; ctx.fillRect(i * bw, canvas.height - h, Math.max(1, bw - 1), h); } }
      else { const bars = 28; for (let i = 0; i < bars; i += 1) { const h = Math.max(2, Math.sin(performance.now() / 300 + i) * 4 + level * canvas.height * (0.4 + Math.random() * 0.6)); ctx.fillStyle = i % 2 ? '#d4ff00' : '#00ff88'; ctx.fillRect((canvas.width / bars) * i, canvas.height - h, canvas.width / bars - 1, h); } }
    })();
  }

  function bindVideo() {
    const video = $('portalVideo'), input = $('portalVideoInput'), stage = $('portalVideoStage');
    if (!video || !input) return;
    let cuesOn = true, rafId = 0, lastCueKey = '';
    const cuesFor = (dur) => ([
      { id: 'injector', start: dur * 0.08, end: dur * 0.45, x: 52, y: 48, label: 'Calibrate fluid' },
      { id: 'telemetry', start: dur * 0.3, end: dur * 0.7, x: 50, y: 18, label: 'Scan telemetry' },
      { id: 'branch', start: dur * 0.55, end: dur * 0.95, type: 'branch', choices: [{ label: 'Dimension C-137', seek: dur * 0.1 }, { label: 'Dimension J-19Z7', seek: dur * 0.6 }] },
    ]);
    function renderOverlay() {
      const overlay = $('portalOverlay'), hot = $('portalHotspotCanvas');
      if (!overlay || !hot || !video.duration) return;
      const time = video.currentTime;
      $('portalTime').textContent = `T: ${time.toFixed(2)}s`;
      const active = cuesOn ? cuesFor(video.duration).filter((c) => time >= c.start && time <= c.end) : [];
      const key = active.map((c) => c.id).join(',');
      const ctx = hot.getContext('2d');
      hot.width = stage.clientWidth; hot.height = stage.clientHeight;
      ctx.clearRect(0, 0, hot.width, hot.height);
      active.filter((c) => c.type !== 'branch').forEach((c) => {
        const px = (c.x / 100) * hot.width, py = (c.y / 100) * hot.height, pulse = 12 + Math.sin(time * 6) * 4;
        ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 2; ctx.shadowColor = '#00ff88'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(px, py, pulse, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fillStyle = '#00ff88'; ctx.fill();
      });
      if (key === lastCueKey) return; lastCueKey = key;
      overlay.replaceChildren();
      active.forEach((c) => {
        if (c.type === 'branch') {
          const box = document.createElement('div'); box.className = 'portal-branch';
          const label = document.createElement('span'); label.textContent = t('portal.branchPoint');
          box.append(label);
          c.choices.forEach((ch) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'portal-btn portal-btn-small'; b.textContent = ch.label; b.addEventListener('click', () => { video.currentTime = ch.seek; void video.play().catch(() => {}); }); box.append(b); });
          overlay.append(box);
        } else {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'portal-hotspot'; b.style.left = `${c.x}%`; b.style.top = `${c.y}%`; b.textContent = c.label;
          b.addEventListener('click', () => { playTone(880); setTerminal(`${c.label}: telemetry acknowledged at ${resonance} Hz.`); });
          overlay.append(b);
        }
      });
    }
    function loop(now, meta) { renderOverlay(); if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(loop); else rafId = requestAnimationFrame(() => loop(performance.now())); }
    input.addEventListener('change', () => {
      const file = input.files?.[0]; if (!file) return;
      if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
      videoObjectUrl = URL.createObjectURL(file); video.src = videoObjectUrl;
      $('portalStageEmpty').hidden = true; $('portalStageBar').hidden = false;
      void video.play().catch(() => {});
      if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(loop); else rafId = requestAnimationFrame(() => loop(performance.now()));
      notify(t('portal.videoLoaded'));
    });
    $('portalPlayBtn')?.addEventListener('click', () => {
      if (video.paused) { void video.play().catch(() => {}); $('portalPlayBtn').textContent = t('portal.pause'); }
      else { video.pause(); $('portalPlayBtn').textContent = t('portal.play'); }
    });
    $('portalSpeedBtn')?.addEventListener('click', (e) => {
      const next = video.playbackRate >= 2 ? 0.5 : video.playbackRate >= 1 ? 2 : 1;
      video.playbackRate = next; e.currentTarget.textContent = `${next}×`;
    });
    $('portalCuesBtn')?.addEventListener('click', () => { cuesOn = !cuesOn; lastCueKey = ''; renderOverlay(); });
  }

  function bind() {
    bindViews(); startVortex(); startMeter(); bindVideo(); void loadChat();
    const tick = () => { const el = $('portalClock'); if (el) el.textContent = new Date().toTimeString().split(' ')[0]; };
    tick(); setInterval(tick, 1000);
    if (navigator.getBattery) navigator.getBattery().then((b) => { const upd = () => { $('portalBattery').textContent = `PWR: ${Math.round(b.level * 100)}%`; }; upd(); b.addEventListener('levelchange', upd); }).catch(() => {});
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; const btn = $('portalInstallBtn'); if (btn) btn.hidden = false; });
    $('portalInstallBtn')?.addEventListener('click', async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice.catch(() => {}); deferredInstall = null; $('portalInstallBtn').hidden = true; });

    $('portalForm')?.addEventListener('submit', (e) => { e.preventDefault(); const v = $('portalInput').value; $('portalInput').value = ''; void send(v); });
    $('portalMicBtn')?.addEventListener('click', () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { setTerminal(t('portal.micUnsupported')); notify(t('portal.micUnsupported')); return; }
      try {
        const rec = new SR(); rec.continuous = false; rec.interimResults = false;
        setTerminal(t('portal.listening')); playTone(600);
        rec.onresult = (ev) => { const text = ev.results[0][0].transcript; if (text) void send(text); };
        rec.onerror = () => setTerminal(t('portal.micError'));
        rec.start();
      } catch { setTerminal(t('portal.micError')); }
    });
    $('portalFireBtn')?.addEventListener('click', () => { playTone(1207, 'sawtooth'); const r = 1000 + Math.floor(Math.random() * 800); setState('FIRING', '92.10%', r); setTerminal(t('portal.fired', { hz: r })); });
    $('portalPinBtn')?.addEventListener('click', () => {
      playTone(880); pinned = chat.filter((m) => m.role === 'assistant').slice(-1)[0]?.text || $('portalTerminal').textContent;
      const box = $('portalPinned'); box.hidden = false; box.textContent = pinned; setTerminal(t('portal.pinned', { hz: resonance }));
    });
    $('portalCollapseBtn')?.addEventListener('click', async () => {
      playTone(180, 'triangle'); setState('COLLAPSED', '0.00%', 0);
      try { await window.miniappsAI?.tts?.stop?.(); } catch { /* ignore */ }
      setTerminal(t('portal.collapsed'));
      setTimeout(() => setState('ACTIVE', '99.80%', 1207), 1800);
    });
    $('portalExportBtn')?.addEventListener('click', () => {
      const payload = { dimension: $('portalDim')?.textContent || 'C-137', resonance, stability: $('portalStability')?.textContent || '99.8%', exportedAt: new Date().toISOString(), pinned, messages: chat };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `portal-c137-${Date.now()}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
      setTerminal(t('portal.exported'));
    });
    $('portalConvertBtn')?.addEventListener('click', () => {
      const html = $('portalConvertHtml').value;
      if (!html.trim()) { notify(t('portal.convertEmpty')); return; }
      converted = convertToPwa(html, $('portalConvertName').value);
      const out = $('portalConvertOutput'); out.hidden = false;
      out.textContent = `${t('portal.convertFiles', { size: converted.woven.length })}\n\n${JSON.stringify(converted.manifest, null, 2)}`;
      $('portalConvertDownloadBtn').disabled = false;
      notify(t('portal.convertDone'));
    });
    $('portalConvertDownloadBtn')?.addEventListener('click', () => {
      if (!converted) return;
      const blob = createZipBlob([
        { path: 'index.html', content: converted.woven },
        { path: 'manifest.webmanifest', content: JSON.stringify(converted.manifest, null, 2) },
        { path: 'sw.js', content: converted.sw },
        { path: 'icon.svg', content: PORTAL_ICON_SVG },
      ], `${converted.slug}-pwa`);
      downloadBlob(blob, `${converted.slug}-pwa.zip`);
    });
    $('portalBlueprintBtn')?.addEventListener('click', () => {
      try { downloadBlob(createZipBlob(portalMonorepoFiles(), 'sovereign-portal-monorepo'), 'sovereign-portal-monorepo.zip'); notify(t('portal.blueprintDone')); }
      catch { notify(t('portal.exportError')); }
    });
    $('portalStandaloneBtn')?.addEventListener('click', () => {
      const blob = new Blob([standalonePortalHtml()], { type: 'text/html' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'rick-c137-portal.html'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 8000);
    });
  }
  return { bind };
}
