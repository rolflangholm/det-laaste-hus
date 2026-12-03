import * as THREE from './three.module.min.js';

const $ = s => document.querySelector(s);
const V3 = THREE.Vector3;
const now = () => performance.now();
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeIO = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Personlige data fra linket (#d=...) ---------- */
function readData() {
  const m = location.hash.match(/d=([A-Za-z0-9_-]+)/) || location.search.match(/[?&]d=([A-Za-z0-9_-]+)/);
  if (!m) return {};
  try {
    let b = m[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    const bin = atob(b);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const o = JSON.parse(new TextDecoder().decode(bytes));
    return (o && typeof o === 'object') ? o : {};
  } catch (e) { return {}; }
}
const D = readData();
const NAME = (D.n || '').toString().trim().slice(0, 40);
const ROLE = (D.r || '').toString().trim().slice(0, 40);
const FROM = (D.f || '').toString().trim().slice(0, 60);
const DUE = (D.t || '').toString().trim().slice(0, 40);
const PHONE = (D.p || '').toString().replace(/[^\d+]/g, '').slice(0, 16);
const PL = !!D.m;
const W_ = PL ? { du: 'I', Du: 'I', dig: 'jer', din: 'jeres' } : { du: 'du', Du: 'Du', dig: 'dig', din: 'din' };
const KEY = 'laastehus:' + (location.hash || 'x');
const QS = new URLSearchParams(location.search);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};

/* ---------- Lyd (WebAudio – ingen filer) ---------- */
const Snd = {
  ctx: null, master: null, muted: store.get('lh:muted') === '1',
  init() {
    if (this.ctx) { this.ctx.resume && this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(c.destination);
      const buf = c.createBuffer(1, 1, 22050), src = c.createBufferSource(); src.buffer = buf; src.connect(c.destination); src.start(0);
    } catch (e) { this.ctx = null; }
  },
  tone(f, dur, vol, type = 'sine', when = 0, to = 0) {
    const c = this.ctx; if (!c || this.muted) return;
    const t = c.currentTime + when, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  bell(f, vol = 0.14, when = 0) { this.tone(f, 1.4, vol, 'sine', when); this.tone(f * 2, 0.6, vol * 0.22, 'sine', when); },
  tap() { this.tone(520, 0.07, 0.05, 'triangle'); },
  tick() { this.tone(1500, 0.035, 0.05, 'square'); this.tone(380, 0.05, 0.05, 'triangle'); },
  press(i) { this.bell([392, 440, 523.25, 587.33][i] || 440, 0.13); },
  wrong() { this.tone(180, 0.28, 0.09, 'sawtooth', 0, 120); },
  unlock() { this.tone(900, 0.05, 0.08, 'square'); this.tone(500, 0.09, 0.09, 'square', 0.08); this.bell(659.25, 0.1, 0.2); this.bell(987.77, 0.09, 0.32); },
  door() { this.tone(160, 0.8, 0.045, 'sawtooth', 0, 95); this.tone(60, 0.25, 0.12, 'sine', 0.75, 40); },
  pickup() { [659.25, 880, 1174.66].forEach((f, i) => this.bell(f, 0.11, i * 0.08)); },
  paper() { this.tone(2400, 0.05, 0.02, 'triangle'); this.tone(1800, 0.06, 0.02, 'triangle', 0.05); },
  rise() { [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5].forEach((f, i) => this.bell(f, 0.07, i * 0.28)); },
  fanfare() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.bell(f, 0.15, i * 0.13));
    [261.63, 329.63, 392.0, 523.25].forEach(f => this.tone(f, 3.2, 0.05, 'triangle', 0.7));
    [1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => this.bell(f, 0.06, 0.9 + i * 0.09));
  },
  toggle() {
    this.muted = !this.muted; store.set('lh:muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    drawMute();
  }
};
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
function drawMute() {
  $('#mute').innerHTML = Snd.muted
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="#fbf3e3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="#fbf3e3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
  $('#mute').setAttribute('aria-label', Snd.muted ? 'Slå lyd til' : 'Slå lyd fra');
}
drawMute();
$('#mute').addEventListener('click', () => { Snd.init(); Snd.toggle(); });
document.addEventListener('visibilitychange', () => {
  if (!Snd.ctx) return;
  if (document.hidden) Snd.ctx.suspend && Snd.ctx.suspend(); else Snd.ctx.resume && Snd.ctx.resume();
});

/* ---------- Konfetti (2D-lag ovenpå) ---------- */
const FX = (() => {
  const cv = $('#fx'), ctx = cv.getContext('2d');
  let W, H, ps = [], run = false, rainUntil = 0;
  const COLS = ['#eccb85', '#a9d6b8', '#f0a37f', '#c9b8ff', '#fff6e5', '#d9b25a', '#8fc7d9'];
  function resize() { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); }
  addEventListener('resize', resize); resize();
  function add(x, y, vx, vy) { ps.push({ x, y, vx, vy, r: rand(0, 6.28), vr: rand(-0.2, 0.2), w: rand(6, 11), h: rand(4, 7), c: COLS[(Math.random() * COLS.length) | 0], k: Math.random() < 0.3 ? 1 : 0, sw: rand(0, 6.28) }); }
  function loop() {
    ctx.clearRect(0, 0, W, H);
    if (now() < rainUntil) for (let i = 0; i < 3; i++) add(rand(0, W), -10, rand(-1, 1), rand(1, 3));
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.vy += 0.09; p.vx *= 0.985; p.vy = Math.min(p.vy, 4.2); p.sw += 0.08;
      p.x += p.vx + Math.sin(p.sw) * 0.6; p.y += p.vy; p.r += p.vr;
      if (p.y > H + 20) { ps.splice(i, 1); continue; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.k === 1) { ctx.beginPath(); ctx.arc(0, 0, p.h * 0.6, 0, 6.283); ctx.fill(); }
      else { ctx.scale(1, Math.cos(p.sw)); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      ctx.restore();
    }
    if (ps.length || now() < rainUntil) requestAnimationFrame(loop); else { run = false; ctx.clearRect(0, 0, W, H); }
  }
  function go() { if (!run) { run = true; requestAnimationFrame(loop); } }
  return {
    burst(x, y, n = 120, power = 11) { for (let i = 0; i < n; i++) { const a = rand(0, 6.283), s = rand(power * 0.3, power); add(x, y, Math.cos(a) * s, Math.sin(a) * s - power * 0.45); } go(); },
    rain(ms) { rainUntil = Math.max(rainUntil, now() + ms); go(); }
  };
})();

/* ---------- Symboler (samme tegninger på malerier, tavle og låse) ---------- */
const COL = { tri: '#f2d16b', cir: '#8fd0e8', sq: '#f09a7a' };
const SVG = {
  tree: '<svg viewBox="0 0 40 40"><rect x="17.5" y="29" width="5" height="8" fill="#8a5a36"/><path d="M20 3 33 31H7z" fill="#5a9a68"/></svg>',
  star: '<svg viewBox="0 0 40 40"><path d="M20 3l5 11.5 12.5 1.2-9.4 8.3 2.8 12.2L20 29.8 9.1 36.2l2.8-12.2-9.4-8.3L15 14.5z" fill="#f2c94c"/></svg>',
  boat: '<svg viewBox="0 0 40 40"><path d="M21 4v22H7z" fill="#fbf3e3"/><path d="M23 10v16h10z" fill="#f09a7a"/><path d="M4 29h32l-5 8H9z" fill="#9a6a44"/></svg>',
  tri: `<svg viewBox="0 0 40 40"><path d="M20 5 36 34H4z" fill="${COL.tri}"/></svg>`,
  cir: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="${COL.cir}"/></svg>`,
  sq: `<svg viewBox="0 0 40 40"><rect x="6" y="6" width="28" height="28" fill="${COL.sq}"/></svg>`,
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="#fbf3e3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 15 7-7 7 7"/></svg>',
  dn: '<svg viewBox="0 0 24 24" fill="none" stroke="#fbf3e3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 9 7 7 7-7"/></svg>'
};

/* ---------- Three.js-grundlag ---------- */
const canvas = $('#gl');
let renderer, scene, camera, maxAniso = 4;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { document.body.classList.add('nogl'); }
if (!renderer) throw new Error('WebGL utilgængelig');
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
scene = new THREE.Scene();
scene.background = new THREE.Color('#14110e');
camera = new THREE.PerspectiveCamera(70, 1, 0.05, 60);
camera.rotation.order = 'YXZ';

const matCache = new Map();
function mat(color, o) {
  const k = 'L' + color + (o ? JSON.stringify(o) : '');
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshLambertMaterial({ color, ...(o || {}) }); matCache.set(k, m); }
  return m;
}
function std(color, rough = 0.5, metal = 0.1, o) {
  const k = 'S' + color + rough + metal + (o ? JSON.stringify(o) : '');
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(o || {}) }); matCache.set(k, m); }
  return m;
}
function mesh(geo, color, x = 0, y = 0, z = 0, parent, o) {
  const m = new THREE.Mesh(geo, (color && color.isMaterial) ? color : mat(color, o));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
const box = (w, h, d, c, x, y, z, p, o) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, p, o);
const cyl = (rt, rb, h, c, x, y, z, p, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, p);
const sph = (r, c, x, y, z, p) => mesh(new THREE.SphereGeometry(r, 20, 14), c, x, y, z, p);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  return t;
}
function plankTex(base, line, n = 9) {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const pw = w / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(0,0,0,${0.02 + ((i * 37) % 5) * 0.02})`; g.fillRect(i * pw, 0, pw, h);
      g.fillStyle = line; g.fillRect(i * pw, 0, 2, h);
      const off = ((i * 53) % 7) / 7 * h;
      g.fillRect(i * pw, off, pw, 2); g.fillRect(i * pw, (off + h * 0.55) % h, pw, 2);
    }
  });
}
const flatTex = (tex, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })); return m; };

const NORMAL = { back: new V3(0, 0, 1), left: new V3(1, 0, 0), right: new V3(-1, 0, 0) };
function onWall(o, wall, a, y, off = 0.03) {
  if (wall === 'back') o.position.set(a, y, -3 + off);
  else if (wall === 'left') { o.position.set(-3 + off, y, a); o.rotation.y = Math.PI / 2; }
  else { o.position.set(3 - off, y, a); o.rotation.y = -Math.PI / 2; }
  return o;
}

/* ---------- Rum, ting man kan trykke på ---------- */
const rooms = [];
function newRoom(name, bg) {
  const R = { name, bg, group: new THREE.Group(), pick: [], items: [], dots: [], dotsOn: false };
  R.group.visible = false; scene.add(R.group); rooms.push(R);
  return R;
}
const dotTex = canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,240,200,.9)'); gr.addColorStop(0.5, 'rgba(255,220,140,.25)'); gr.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});
function addItem(R, obj, def) {
  def.obj = obj; def.room = R; obj.userData.item = def;
  R.pick.push(obj); R.items.push(def);
  if (def.dot) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, transparent: true, depthTest: false, depthWrite: false }));
    s.position.copy(def.dot); s.scale.setScalar(0.16); s.visible = false; s.renderOrder = 10; s.userData.ph = rand(0, 6);
    R.group.add(s); R.dots.push(s); def.dotSprite = s;
  }
  return def;
}
const decor = (R, obj, text) => addItem(R, obj, { onTap: () => toast(text) });

function shell(g, wallCol, floorTex, ceilCol = '#f6f0e4', trim = '#e6dac4') {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshLambertMaterial({ map: floorTex }));
  f.rotation.x = -Math.PI / 2; f.receiveShadow = true; g.add(f);
  [[0, 1.5, -3.05, 6.2, 3, 0.1], [0, 1.5, 3.05, 6.2, 3, 0.1], [-3.05, 1.5, 0, 0.1, 3, 6.2], [3.05, 1.5, 0, 0.1, 3, 6.2]]
    .forEach(([x, y, z, w, h, d]) => { box(w, h, d, wallCol, x, y, z, g).castShadow = false; });
  box(6.2, 0.1, 6.2, ceilCol, 0, 3.05, 0, g).castShadow = false;
  box(6, 0.12, 0.03, trim, 0, 0.06, -2.985, g); box(0.03, 0.12, 6, trim, -2.985, 0.06, 0, g); box(0.03, 0.12, 6, trim, 2.985, 0.06, 0, g);
}
function roomLights(g, { hemi = 1.1, sun = 1.6, sunPos = [3.5, 4.5, 2.5], sunCol = 0xfff1dc, lamp = null, lampI = 4.5, lampCol = 0xffd9a0 } = {}) {
  g.add(new THREE.HemisphereLight(0xfff6e8, 0x8a7460, hemi));
  const d = new THREE.DirectionalLight(sunCol, sun);
  d.position.set(...sunPos); d.target.position.set(0, 0, -0.8); g.add(d, d.target);
  d.castShadow = true; d.shadow.mapSize.set(1024, 1024);
  const sc = d.shadow.camera; sc.left = -4.6; sc.right = 4.6; sc.top = 4.6; sc.bottom = -4.6; sc.near = 0.5; sc.far = 14;
  d.shadow.bias = -0.0006; d.shadow.normalBias = 0.03;
  if (lamp) { const p = new THREE.PointLight(lampCol, lampI, 9, 2); p.position.set(...lamp); g.add(p); }
}
function painting(tex, w, h, frame = '#5b3d28') {
  const g = new THREE.Group();
  box(w + 0.14, h + 0.14, 0.05, frame, 0, 0, 0, g);
  const p = flatTex(tex, w, h); p.position.z = 0.027; g.add(p);
  return g;
}
function door(leafCol, panelCol) {
  const g = new THREE.Group();
  box(1.14, 2.2, 0.06, '#e6dcc8', 0, 1.1, 0, g);
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 2.08), new THREE.MeshBasicMaterial({ color: 0x120e0b })); hole.position.set(0, 1.06, 0.032); g.add(hole);
  const pivot = new THREE.Group(); pivot.position.set(-0.47, 0, 0.06); g.add(pivot);
  box(0.94, 2.08, 0.05, leafCol, 0.47, 1.06, 0, pivot);
  box(0.62, 0.72, 0.02, panelCol, 0.47, 1.52, 0.03, pivot); box(0.62, 0.72, 0.02, panelCol, 0.47, 0.56, 0.03, pivot);
  mesh(new THREE.SphereGeometry(0.045, 16, 12), std('#d9b25a', 0.35, 0.2), 0.84, 1.02, 0.06, pivot);
  g.userData.pivot = pivot;
  return g;
}
function padlock() {
  const g = new THREE.Group();
  mesh(new THREE.BoxGeometry(0.15, 0.13, 0.05), std('#d9b25a', 0.4, 0.2), 0, 0, 0, g);
  const sh = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.013, 8, 20, Math.PI), std('#b9bec4', 0.3, 0.3)); sh.position.y = 0.065; sh.castShadow = true; g.add(sh);
  mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.052, 12), std('#3a2c1c', 0.6, 0), 0, -0.005, 0.002, g).rotation.x = Math.PI / 2;
  return g;
}
function keyMesh() {
  const g = new THREE.Group(), m = std('#e2bb5c', 0.35, 0.2);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 8, 20), m); bow.rotation.x = Math.PI / 2; bow.castShadow = true; g.add(bow);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.15, 10), m); sh.rotation.z = Math.PI / 2; sh.position.x = 0.115; sh.castShadow = true; g.add(sh);
  mesh(new THREE.BoxGeometry(0.014, 0.008, 0.035), m, 0.165, 0, 0.02, g); mesh(new THREE.BoxGeometry(0.014, 0.008, 0.028), m, 0.14, 0, 0.017, g);
  return g;
}
function plant(scale = 1) {
  const g = new THREE.Group();
  cyl(0.16, 0.12, 0.26, '#c8643c', 0, 0.13, 0, g);
  [[0, 0.5, 0, 0.2], [0.12, 0.42, 0.05, 0.15], [-0.1, 0.45, -0.06, 0.16], [0.02, 0.68, 0.02, 0.15], [-0.05, 0.4, 0.12, 0.13]].forEach(([x, y, z, r]) => sph(r, '#5a8f5f', x, y, z, g));
  g.scale.setScalar(scale);
  return g;
}
function floorLamp() {
  const g = new THREE.Group();
  cyl(0.14, 0.16, 0.03, '#3a3430', 0, 0.015, 0, g); cyl(0.015, 0.015, 1.45, '#3a3430', 0, 0.74, 0, g);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 0.3, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a8, side: THREE.DoubleSide })); sh.position.y = 1.55; g.add(sh);
  return g;
}
function windowPane(w, h) {
  const g = new THREE.Group();
  box(w + 0.14, h + 0.14, 0.06, '#f4eee2', 0, 0, 0, g).castShadow = false;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (c, cw, ch) => { const gr = c.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, '#bfe3f2'); gr.addColorStop(0.7, '#f3f0dc'); gr.addColorStop(1, '#d9e6c4'); c.fillStyle = gr; c.fillRect(0, 0, cw, ch); }) }));
  p.position.z = 0.032; g.add(p);
  box(0.04, h, 0.03, '#f4eee2', 0, 0, 0.04, g).castShadow = false; box(w, 0.04, 0.03, '#f4eee2', 0, 0, 0.04, g).castShadow = false;
  return g;
}
let seed = 7; const srand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function bookshelf(w, h, d, rows) {
  const g = new THREE.Group(), wood = '#6b4630';
  box(w, h, 0.04, '#553624', 0, h / 2, -d / 2 + 0.02, g); box(0.05, h, d, wood, -w / 2, h / 2, 0, g); box(0.05, h, d, wood, w / 2, h / 2, 0, g);
  const cols = ['#8d5a44', '#51707a', '#7b6a93', '#a58a52', '#5e7a5c', '#8f4f55', '#3f4f66', '#b58f6a', '#6f6258'];
  for (let r = 0; r <= rows; r++) {
    const y = r * (h / rows); box(w, 0.04, d, wood, 0, Math.min(h - 0.02, y + 0.02), 0, g);
    if (r === rows) break;
    let x = -w / 2 + 0.08;
    while (x < w / 2 - 0.12) {
      const bw = 0.04 + srand() * 0.05, bh = (h / rows) * (0.55 + srand() * 0.3);
      if (srand() < 0.12) { x += 0.1; continue; }
      box(bw, bh, d * 0.7, cols[(srand() * cols.length) | 0], x + bw / 2, y + 0.04 + bh / 2, 0.02, g); x += bw + 0.006;
    }
  }
  return g;
}

/* Maleri-motiver */
function starPath(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath();
}
const texTrees = () => canvasTex(768, 592, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#f6e7c6'); s.addColorStop(1, '#f3cf9c'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f29b6b'; g.beginPath(); g.arc(w * 0.8, h * 0.24, 46, 0, 7); g.fill();
  g.fillStyle = '#c9d6a2'; g.beginPath(); g.ellipse(w * 0.3, h * 1.02, w * 0.6, h * 0.42, 0, 0, 7); g.fill();
  g.fillStyle = '#a9c188'; g.beginPath(); g.ellipse(w * 0.78, h * 1.08, w * 0.55, h * 0.4, 0, 0, 7); g.fill();
  [[0.16, 0.74, 1.0], [0.38, 0.68, 1.25], [0.6, 0.8, 0.9], [0.83, 0.76, 1.1]].forEach(([fx, fy, sc]) => {
    const x = w * fx, y = h * fy, u = 62 * sc;
    g.fillStyle = '#8a5a36'; g.fillRect(x - u * 0.12, y, u * 0.24, u * 0.75);
    g.fillStyle = '#4f8a5b'; g.beginPath(); g.moveTo(x, y - u * 2.6); g.lineTo(x + u, y + u * 0.1); g.lineTo(x - u, y + u * 0.1); g.closePath(); g.fill();
  });
});
const texStars = () => canvasTex(880, 608, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#1d2547'); s.addColorStop(1, '#3d3f78'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fbf3e3'; g.beginPath(); g.arc(w * 0.13, h * 0.5, 50, 0, 7); g.fill();
  g.fillStyle = '#2f3566'; g.beginPath(); g.arc(w * 0.13 + 24, h * 0.5 - 14, 44, 0, 7); g.fill();
  g.fillStyle = '#151a36'; g.beginPath(); g.ellipse(w * 0.3, h * 1.1, w * 0.55, h * 0.36, 0, 0, 7); g.fill();
  g.fillStyle = '#1b2142'; g.beginPath(); g.ellipse(w * 0.8, h * 1.12, w * 0.5, h * 0.34, 0, 0, 7); g.fill();
  g.fillStyle = '#f2c94c';
  [[0.24, 0.2, 36], [0.48, 0.14, 30], [0.76, 0.22, 38], [0.38, 0.44, 30], [0.62, 0.48, 34], [0.88, 0.52, 28]].forEach(([fx, fy, r]) => { starPath(g, w * fx, h * fy, r); g.fill(); });
});
const texBoats = () => canvasTex(768, 592, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h * 0.5); s.addColorStop(0, '#cfe7ee'); s.addColorStop(1, '#f6ead0'); g.fillStyle = s; g.fillRect(0, 0, w, h * 0.5);
  g.fillStyle = '#3f8f96'; g.fillRect(0, h * 0.46, w, h);
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 16; i++) { const x = (i * 97) % w, y = h * 0.52 + ((i * 61) % (h * 0.44)); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 22, y - 9, x + 44, y); g.stroke(); }
  [[0.2, 0.64, 1.15, '#f09a7a'], [0.54, 0.56, 0.9, '#f2c94c'], [0.8, 0.76, 1.2, '#fbf3e3']].forEach(([fx, fy, sc, col]) => {
    const x = w * fx, y = h * fy, u = 54 * sc;
    g.fillStyle = '#6b4630'; g.fillRect(x - 3, y - u * 2.1, 6, u * 2.1);
    g.fillStyle = col; g.beginPath(); g.moveTo(x + 8, y - u * 2.0); g.lineTo(x + 8, y - u * 0.25); g.lineTo(x + u * 1.25, y - u * 0.25); g.closePath(); g.fill();
    g.fillStyle = '#fbf3e3'; g.beginPath(); g.moveTo(x - 8, y - u * 1.6); g.lineTo(x - 8, y - u * 0.25); g.lineTo(x - u * 0.9, y - u * 0.25); g.closePath(); g.fill();
    g.fillStyle = '#9a6a44'; g.beginPath(); g.moveTo(x - u * 1.3, y - u * 0.1); g.lineTo(x + u * 1.5, y - u * 0.1); g.lineTo(x + u * 1.05, y + u * 0.5); g.lineTo(x - u * 0.95, y + u * 0.5); g.closePath(); g.fill();
  });
});
function chalkShape(g, kind, cx, cy, s) {
  if (kind === 'tri') { g.fillStyle = COL.tri; g.beginPath(); g.moveTo(cx, cy - s * 0.55); g.lineTo(cx + s * 0.58, cy + s * 0.45); g.lineTo(cx - s * 0.58, cy + s * 0.45); g.closePath(); g.fill(); }
  else if (kind === 'cir') { g.fillStyle = COL.cir; g.beginPath(); g.arc(cx, cy, s * 0.5, 0, 7); g.fill(); }
  else { g.fillStyle = COL.sq; g.fillRect(cx - s * 0.45, cy - s * 0.45, s * 0.9, s * 0.9); }
}
function eqLine(g, x, y, a, op, b, res, s, col) {
  g.font = `800 ${s}px Nunito, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  chalkShape(g, a, x, y, s); g.fillStyle = col; g.fillText(op, x + s * 1.35, y + s * 0.04);
  chalkShape(g, b, x + s * 2.7, y, s); g.fillStyle = col; g.fillText('=', x + s * 4.05, y + s * 0.04);
  if (res) g.fillText(res, x + s * 5.4, y + s * 0.04);
}
const texBoard = () => canvasTex(1024, 680, (g, w, h) => {
  g.fillStyle = '#2c3a35'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.012 + (i % 3) * 0.008})`; g.beginPath(); g.ellipse((i * 211) % w, (i * 137) % h, 120, 26, (i % 5) * 0.4, 0, 7); g.fill(); }
  eqLine(g, 190, 150, 'tri', '+', 'tri', '6', 112, '#f4f1e8');
  eqLine(g, 190, 340, 'tri', '+', 'cir', '10', 112, '#f4f1e8');
  g.globalAlpha = 0.5; eqLine(g, 190, 530, 'cir', '−', 'sq', '', 112, '#f4f1e8'); g.globalAlpha = 1;
  g.fillStyle = 'rgba(244,241,232,.2)'; g.beginPath(); g.ellipse(800, 534, 105, 54, -0.15, 0, 7); g.fill();
  g.fillStyle = 'rgba(244,241,232,.14)'; g.beginPath(); g.ellipse(770, 520, 80, 36, 0.3, 0, 7); g.fill();
});
const texSlip = () => canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#f4e8c9'; g.fillRect(0, 0, w, h);
  eqLine(g, 70, 128, 'cir', '−', 'sq', '2', 68, '#3a2c1c');
});
const texNote = () => canvasTex(256, 360, (g, w, h) => {
  g.fillStyle = '#f7ecd2'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(60,40,20,.55)'; g.lineWidth = 5; g.lineCap = 'round';
  [[70, 180], [118, 200], [166, 150], [214, 190]].forEach(([y, len]) => { g.beginPath(); g.moveTo(34, y); g.lineTo(34 + len, y + 3); g.stroke(); });
});

/* ---------- Kamera ---------- */
const cam = { home: new V3(0, 1.5, 2.2), yaw: 0, pitch: -0.04, focus: null, yawMax: 1.4 };
const tPos = new V3(), tQuat = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new V3(0, 1, 0);
function fit(center, normal, w, h, pad = 1.2, lower = 0, raise = 0) {
  const tv = Math.tan(camera.fov * Math.PI / 360), th = tv * camera.aspect;
  const d = Math.min(4.6, Math.max((h / 2) / tv, (w / 2) / th) * pad);
  const pos = center.clone().addScaledVector(normal.clone().normalize(), d), look = center.clone();
  const sh = lower * d * tv; pos.y -= sh; look.y -= sh; pos.y += raise;
  pos.x = clamp(pos.x, -2.8, 2.8); pos.z = clamp(pos.z, -2.8, 2.8); pos.y = clamp(pos.y, 0.4, 2.8);
  return { pos, look };
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = camera.aspect < 0.8 ? 70 : (camera.aspect < 1.3 ? 60 : 50);
  camera.updateProjectionMatrix();
  const hf = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
  cam.yawMax = clamp(1.72 - hf, 0.5, 1.42);
  if (focusItem && focusItem.focus) cam.focus = focusItem.focus();
}
addEventListener('resize', resize);

/* ---------- UI-hjælpere ---------- */
let toastT = 0;
function toast(t, ms = 2800, up = false) {
  const el = $('#toast'); el.textContent = t; el.classList.toggle('up', up || !!focusItem || $('#lock').classList.contains('on')); el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
}
function titleCard(k, t) {
  $('#tcK').textContent = k; $('#tcT').textContent = t; $('#titleCard').classList.add('on');
  setTimeout(() => $('#titleCard').classList.remove('on'), 2400);
}
const inv = {};
function addInv(id, emoji, label, onClick) {
  if (inv[id]) return;
  const b = document.createElement('button'); b.textContent = emoji; b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick); $('#inv').appendChild(b); inv[id] = b;
}
function removeInv(id) { if (inv[id]) { inv[id].remove(); delete inv[id]; } }
function showNote(html) { $('#noteTxt').innerHTML = html; $('#note').classList.add('on'); Snd.paper(); }
$('#noteClose').addEventListener('click', () => $('#note').classList.remove('on'));
$('#note').addEventListener('click', e => { if (e.target.id === 'note') $('#note').classList.remove('on'); });

/* Kodelås-panel */
let lockDef = null;
function openLock(def) {
  lockDef = def;
  $('#lockTitle').textContent = def.title;
  const wrap = $('#wheels'); wrap.innerHTML = '';
  $('#lock').classList.remove('ok');
  def.val.forEach((v, i) => {
    const el = document.createElement('div'); el.className = 'wheel';
    el.innerHTML = `<div class="sym">${def.syms[i]}</div><button aria-label="Op">${SVG.up}</button><div class="dig">${v}</div><button aria-label="Ned">${SVG.dn}</button>`;
    const [up, dn] = el.querySelectorAll('button'), dig = el.querySelector('.dig');
    const turn = dlt => {
      if (def.done) return;
      def.val[i] = (def.val[i] + dlt + 10) % 10; dig.textContent = def.val[i]; Snd.tick(); buzz(6); lastAct = now();
      if (def.val.every((x, k) => x === def.code[k])) {
        def.done = true; $('#lock').classList.add('ok');
        setTimeout(() => { closeLock(); def.solved(); }, 550);
      }
    };
    up.addEventListener('click', () => turn(1)); dn.addEventListener('click', () => turn(-1));
    wrap.appendChild(el);
  });
  $('#lock').classList.add('on'); $('#back').classList.remove('on'); $('#inv').style.display = 'none';
}
function closeLock() { $('#lock').classList.remove('on'); $('#inv').style.display = ''; lockDef = null; }
$('#lockClose').addEventListener('click', () => clearFocus());

/* ---------- Spiltilstand ---------- */
const S = { room: 0, started: false, boxOpen: false, hasKey: false, caseOpen: false, hasSlip: false, done: false, hintN: {} };
let busy = false, focusItem = null, lastAct = now(), curRoom = null;

function setFocus(item) {
  if (focusItem && focusItem !== item && focusItem.onBlur) focusItem.onBlur();
  focusItem = item; cam.focus = item.focus();
  $('#back').classList.add('on'); Snd.tap();
  if (item.onFocus) item.onFocus();
}
function clearFocus() {
  if (focusItem && focusItem.onBlur) focusItem.onBlur();
  focusItem = null; cam.focus = null; $('#back').classList.remove('on'); closeLock();
}
$('#back').addEventListener('click', () => { if (!busy) clearFocus(); });

const anims = [];
function anim(dur, fn, done, ease = easeIO) { anims.push({ t: 0, dur, fn, done, ease }); }

function showDots(R = curRoom) { R.dotsOn = true; }
function stage() {
  if (S.room === 0) return 'r1';
  if (S.room === 1) return !S.boxOpen ? 'r2box' : (!S.hasKey ? 'r2key' : 'r2door');
  return S.hasSlip ? 'r3b' : 'r3a';
}
const HINTS = {
  r1: ['Kig ' + W_.dig + ' omkring – træk med fingeren. Der hænger tre malerier i stuen, og døren har en lås med tre symboler.',
    'Tryk på et maleri for at gå helt tæt på. Hvor mange træer, stjerner og både er der?',
    'Der er 4 træer, 6 stjerner og 3 både. Koden er 4 – 6 – 3.'],
  r2box: ['Der ligger en seddel på skrivebordet, og ved siden af står en æske med fire farvede knapper.',
    'På hylden står fire vaser i de samme farver som knapperne. Hvilken vase er mindst – og hvilken er størst?',
    'Tryk på knapperne i denne rækkefølge: blå, gul, rød, hvid.'],
  r2key: ['Æsken er åben. Tag nøglen, der ligger i den.'],
  r2door: ['Nøglen passer til døren. Tryk på døren.'],
  r3a: ['Tavlen har regnestykker – men det sidste er visket ud. Det må stå et andet sted på loftet.',
    'Kig i den gamle kuffert til højre.'],
  r3b: ['Start med det øverste regnestykke: ▲ + ▲ = 6. Hvad er ▲ så?',
    '▲ er 3. Så må ● være 7, fordi 3 + 7 = 10. Og ● − ■ = 2 …',
    '▲ = 3, ● = 7, ■ = 5. Koden til kisten er 3 – 7 – 5.']
};
function openHint() {
  const st = stage(), list = HINTS[st];
  const n = Math.min(list.length, (S.hintN[st] || 0) + 1); S.hintN[st] = n;
  $('#hintTitle').textContent = `Hint ${n} af ${list.length}`;
  $('#hintText').textContent = list[n - 1];
  $('#hintMore').hidden = n >= list.length;
  $('#hint').classList.add('on'); showDots(); Snd.tap(); lastAct = now();
}
$('#hintBtn').addEventListener('click', () => { if (!busy && !S.done) openHint(); });
$('#hintMore').addEventListener('click', openHint);
$('#hintClose').addEventListener('click', () => $('#hint').classList.remove('on'));

function openDoor(d, lookX, then) {
  busy = true; Snd.door();
  anim(1.1, t => { d.userData.pivot.rotation.y = -1.8 * t; }, () => {
    cam.focus = { pos: new V3(lookX, 1.45, -1.9), look: new V3(lookX, 1.3, -4) };
    setTimeout(then, 450);
  });
}
function gotoRoom(i, instant) {
  busy = true;
  $('#fade').classList.add('on');
  setTimeout(() => {
    rooms.forEach((R, k) => { R.group.visible = k === i; });
    curRoom = rooms[i]; S.room = i;
    scene.background.set(curRoom.bg);
    focusItem = null; cam.focus = null; cam.yaw = 0; cam.pitch = -0.04;
    $('#back').classList.remove('on'); closeLock(); $('#hint').classList.remove('on');
    camTarget(); camera.position.copy(tPos); camera.quaternion.copy(tQuat);
    $('#roomTag').innerHTML = `<b>${i + 1}/3</b> · ${curRoom.name}`;
    lastAct = now();
    setTimeout(() => { $('#fade').classList.remove('on'); titleCard(`Rum ${i + 1} af 3`, curRoom.name); busy = false; if (curRoom.onEnter) curRoom.onEnter(); }, 250);
  }, instant ? 0 : 600);
}

/* ---------- RUM 1: Stuen ---------- */
function buildRoom1() {
  const R = newRoom('Stuen', '#2a231d'), g = R.group;
  shell(g, '#efe4d0', plankTex('#b9895c', 'rgba(70,40,20,.35)'));
  roomLights(g, { sunPos: [3.6, 4.4, 2.6], lamp: [0, 1.9, -0.4] });
  box(2.9, 0.02, 2.0, '#c8643c', 0, 0.011, -0.7, g).castShadow = false; box(2.5, 0.022, 1.6, '#ecd6ad', 0, 0.012, -0.7, g).castShadow = false;

  const sofa = new THREE.Group(); sofa.position.set(-1.05, 0, -2.45); g.add(sofa);
  box(2.1, 0.4, 0.9, '#4f7479', 0, 0.25, 0, sofa); box(2.1, 0.55, 0.22, '#4f7479', 0, 0.7, -0.34, sofa);
  box(0.22, 0.6, 0.9, '#456a6f', -1.05, 0.4, 0, sofa); box(0.22, 0.6, 0.9, '#456a6f', 1.05, 0.4, 0, sofa);
  box(0.5, 0.36, 0.14, '#e0a93b', -0.55, 0.66, -0.16, sofa).rotation.x = -0.25; box(0.5, 0.36, 0.14, '#efe4d0', 0.5, 0.66, -0.16, sofa).rotation.x = -0.25;
  decor(R, sofa, 'En blød sofa. Der gemmer sig ikke noget mellem puderne.');

  const table = new THREE.Group(); table.position.set(-0.7, 0, -1.2); g.add(table);
  cyl(0.5, 0.5, 0.05, '#8a5f3c', 0, 0.42, 0, table, 32); cyl(0.05, 0.05, 0.4, '#6b4630', 0, 0.2, 0, table); cyl(0.28, 0.3, 0.03, '#6b4630', 0, 0.015, 0, table);
  cyl(0.07, 0.055, 0.1, '#f6f1e6', 0.15, 0.495, 0.05, table); box(0.3, 0.035, 0.2, '#51707a', -0.14, 0.462, -0.05, table).rotation.y = 0.3;
  decor(R, table, 'En kop kold te og en bog. Her har nogen haft det rart.');

  const cab = new THREE.Group(); cab.position.set(-2.72, 0, -0.5); g.add(cab);
  box(0.5, 0.75, 1.7, '#8a5f3c', 0, 0.4, 0, cab); box(0.54, 0.04, 1.76, '#6b4630', 0, 0.79, 0, cab);
  [-0.42, 0.42].forEach(z => sph(0.025, '#d9b25a', 0.26, 0.45, z, cab));
  const pl = plant(0.7); pl.position.set(0, 0.81, 0.55); cab.add(pl);
  decor(R, cab, 'En gammel skænk. Lågerne binder – der er vist ikke noget i den.');

  const lamp = floorLamp(); lamp.position.set(2.5, 0, -2.5); g.add(lamp); decor(R, lamp, 'Lampen lyser varmt.');
  const bigPlant = plant(1.5); bigPlant.position.set(-2.55, 0, -2.5); g.add(bigPlant); decor(R, bigPlant, 'En grøn plante. Den trives.');
  const chair = new THREE.Group(); chair.position.set(2.3, 0, 0.35); chair.rotation.y = -Math.PI / 2 + 0.3; g.add(chair);
  box(0.8, 0.38, 0.8, '#c8643c', 0, 0.24, 0, chair); box(0.8, 0.6, 0.18, '#c8643c', 0, 0.68, -0.31, chair); box(0.16, 0.5, 0.8, '#b55a36', -0.4, 0.4, 0, chair); box(0.16, 0.5, 0.8, '#b55a36', 0.4, 0.4, 0, chair);
  decor(R, chair, 'En lænestol med udsigt til det hele.');
  const win = windowPane(1.1, 1.3); onWall(win, 'right', 1.0, 1.6); g.add(win); decor(R, win, 'Udenfor skinner solen.');

  const addP = (tex, wall, a, y, w, h) => {
    const p = painting(tex, w, h); onWall(p, wall, a, y); g.add(p);
    const c = p.position.clone();
    addItem(R, p, { dot: c.clone().addScaledVector(NORMAL[wall], 0.12), focus: () => fit(c, NORMAL[wall], w + 0.2, h + 0.2, 1.1) });
  };
  addP(texStars(), 'back', -1.05, 1.82, 1.3, 0.9);
  addP(texTrees(), 'left', -0.5, 1.72, 1.1, 0.85);
  addP(texBoats(), 'right', -1.15, 1.72, 1.1, 0.85);

  const d = door('#2f6f73', '#2a6367'); onWall(d, 'back', 1.75, 0, 0.04); g.add(d);
  const pk = padlock(); pk.position.set(0.84, 1.22, 0.07); d.userData.pivot.add(pk);
  const lockC = new V3(1.75 + 0.2, 1.2, -2.9);
  const LOCK = {
    title: 'Tre hjul · tre symboler', syms: [SVG.tree, SVG.star, SVG.boat], code: [4, 6, 3], val: [0, 0, 0],
    solved() {
      Snd.unlock(); buzz([30, 40, 60]); focusItem = null; $('#back').classList.remove('on');
      anim(0.6, t => { pk.position.y = 1.22 - t * 1.2; pk.rotation.z = t * 1.5; }, () => { pk.visible = false; }, t => t * t);
      setTimeout(() => openDoor(d, 1.75, () => gotoRoom(1)), 350);
    }
  };
  R.lock = LOCK;
  addItem(R, d, { dot: lockC.clone().add(new V3(0.15, 0, 0.2)), focus: () => fit(lockC, NORMAL.back, 1.0, 1.0, 1.25, 0.55), onFocus: () => openLock(LOCK), onBlur: closeLock });
  R.onEnter = () => { if (!S.coached) { S.coached = true; setTimeout(() => toast('Træk med fingeren for at kigge rundt. Tryk på ting for at undersøge dem.', 5200), 2200); } };
  return R;
}

/* ---------- RUM 2: Arbejdsværelset ---------- */
const BTN = [['gul', '#f0c23a'], ['hvid', '#f6f1e6'], ['blå', '#2f73b8'], ['rød', '#cf4b32']];
const ORDER = [2, 0, 3, 1]; // blå, gul, rød, hvid (mindste til største vase)
function buildRoom2() {
  const R = newRoom('Arbejdsværelset', '#20241f'), g = R.group;
  shell(g, '#b9c7ae', plankTex('#8f6542', 'rgba(50,28,14,.4)'), '#f1eee2');
  roomLights(g, { sunPos: [3.6, 4.4, 3.0], lamp: [-0.5, 1.9, -0.2] });
  cyl(1.35, 1.35, 0.02, '#51707a', 0.2, 0.011, -0.6, g, 40).castShadow = false; cyl(1.1, 1.1, 0.022, '#e6dac4', 0.2, 0.012, -0.6, g, 40).castShadow = false;

  const bs = bookshelf(3.0, 2.5, 0.36, 5); bs.position.set(-1.25, 0, -2.8); g.add(bs);
  decor(R, bs, 'Bøger fra gulv til loft. Ingen af dem ser ud til at være hule.');

  // skrivebord ved venstre væg
  const desk = new THREE.Group(); desk.position.set(-2.6, 0, -0.45); g.add(desk);
  box(0.78, 0.05, 1.8, '#8a5f3c', 0, 0.755, 0, desk);
  [[-0.33, -0.84], [0.33, -0.84], [-0.33, 0.84], [0.33, 0.84]].forEach(([x, z]) => box(0.06, 0.73, 0.06, '#6b4630', x, 0.365, z, desk));
  box(0.7, 0.3, 0.5, '#7a5233', 0, 0.58, 0.6, desk);
  const dl = new THREE.Group(); dl.position.set(-0.2, 0.78, 0.7); desk.add(dl);
  cyl(0.09, 0.1, 0.02, '#2f6f73', 0, 0.01, 0, dl); cyl(0.012, 0.012, 0.36, '#2f6f73', 0, 0.19, 0, dl);
  const dsh = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.14, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a8, side: THREE.DoubleSide })); dsh.position.set(0.06, 0.38, 0); dsh.rotation.z = -0.5; dl.add(dsh);
  decor(R, desk, 'Et solidt skrivebord med seddel, lampe og en lille æske.');

  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.33), new THREE.MeshBasicMaterial({ map: texNote() }));
  note.rotation.x = -Math.PI / 2; note.rotation.z = 1.35; note.position.set(-2.5, 0.783, -0.98); g.add(note);
  const noteHit = box(0.42, 0.06, 0.36, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), -2.5, 0.8, -0.98, g); noteHit.castShadow = false;
  const readNote = () => showNote('»Tryk fra den mindste<br>til den største.«');
  addItem(R, noteHit, { dot: new V3(-2.5, 0.86, -0.98), onTap: readNote });
  addItem(R, note, { onTap: readNote });

  // æsken med fire knapper
  const bb = new THREE.Group(); bb.position.set(-2.6, 0.78, -0.3); bb.rotation.y = Math.PI / 2; g.add(bb);
  box(0.64, 0.16, 0.36, '#7a5233', 0, 0.08, 0, bb);
  const felt = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), new THREE.MeshBasicMaterial({ color: 0x3b2230 })); felt.rotation.x = -Math.PI / 2; felt.position.y = 0.1605; bb.add(felt);
  const lid = new THREE.Group(); lid.position.set(0, 0.16, -0.18); bb.add(lid);
  box(0.64, 0.05, 0.36, '#94673f', 0, 0.027, 0.18, lid);
  const lamps = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), new THREE.MeshBasicMaterial({ color: 0x3a2c1c })); m.position.set(-0.105 + i * 0.07, 0.09, 0.181); bb.add(m); return m; });
  const key = keyMesh(); key.position.set(-0.07, 0.175, 0.01); key.rotation.y = 0.4; key.visible = false; bb.add(key);
  const boxC = new V3(-2.6, 0.92, -0.3);
  const boxItem = addItem(R, bb, { dot: new V3(-2.5, 1.06, -0.3), focus: () => fit(boxC, new V3(1, 0.62, 0), 0.82, 0.62, 1.12) });
  let seq = [];
  const btnMesh = [];
  BTN.forEach(([, col], i) => {
    const b = mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.032, 24), std(col, 0.35, 0.05), -0.21 + i * 0.14, 0.068, 0.18, lid); btnMesh.push(b);
    const hit = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), -0.21 + i * 0.14, 0.09, 0.18, lid); hit.castShadow = false;
    addItem(R, hit, { parent: boxItem, onTap: () => press(i) });
  });
  function press(i) {
    if (S.boxOpen) { takeKey(); return; }
    if (busy) return;
    Snd.press(i); buzz(10);
    const b = btnMesh[i]; anim(0.22, t => { b.position.y = 0.068 - Math.sin(t * Math.PI) * 0.018; }, null, t => t);
    lamps[seq.length].material.color.set(BTN[i][1]); seq.push(i);
    if (seq.length < 4) return;
    if (seq.every((v, k) => v === ORDER[k])) {
      S.boxOpen = true; busy = true;
      setTimeout(() => {
        Snd.unlock(); buzz([30, 40, 60]); key.visible = true;
        anim(0.9, t => { lid.rotation.x = -1.95 * t; }, () => { busy = false; toast('Æsken springer op. Der ligger en nøgle i den!', 3200); }, easeOut);
      }, 350);
    } else {
      busy = true;
      setTimeout(() => {
        Snd.wrong(); buzz(120);
        anim(0.4, t => { bb.position.z = -0.3 + Math.sin(t * Math.PI * 6) * 0.012 * (1 - t); }, () => { lamps.forEach(l => l.material.color.set(0x3a2c1c)); seq = []; busy = false; toast('Æsken brummer. Det var ikke den rigtige rækkefølge.', 2600); }, t => t);
      }, 300);
    }
  }
  R.press = press;
  addItem(R, key, { parent: boxItem, onTap: takeKey });
  boxItem.onTap = () => takeKey(); // et tryk hvor som helst på den åbne æske tager nøglen
  function takeKey() {
    if (!S.boxOpen || S.hasKey || busy) return;
    S.hasKey = true; Snd.pickup(); buzz(20);
    anim(0.5, t => { key.position.y = 0.175 + t * 0.25; key.rotation.y = 0.4 + t * 5; key.scale.setScalar(1 - t * 0.9); }, () => {
      key.visible = false; addInv('key', '🔑', 'Nøgle', () => toast('En lille messingnøgle. Den må passe til en dør.'));
      clearFocus(); toast('Du har fået en nøgle.', 2400);
    });
  }
  R.takeKey = takeKey;

  // hylde med fire vaser på højre væg
  const shelf = new THREE.Group(); shelf.position.set(2.82, 1.22, -1.05); g.add(shelf);
  box(0.34, 0.04, 2.1, '#6b4630', 0, 0, 0, shelf); box(0.3, 0.2, 0.04, '#6b4630', 0, -0.11, -0.8, shelf); box(0.3, 0.2, 0.04, '#6b4630', 0, -0.11, 0.8, shelf);
  const vGeo = new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.16, 0.12], [0.2, 0.34], [0.17, 0.58], [0.09, 0.78], [0.075, 0.9], [0.11, 1]].map(p => new THREE.Vector2(p[0], p[1])), 28);
  [[3, 0.5, -0.72], [2, 0.22, -0.25], [1, 0.66, 0.24], [0, 0.36, 0.74]].forEach(([ci, s, z]) => {
    const v = new THREE.Mesh(vGeo, std(BTN[ci][1], 0.3, 0.05, { side: THREE.DoubleSide })); v.scale.setScalar(s); v.position.set(0, 0.02, z); v.castShadow = true; shelf.add(v);
  });
  box(0.44, 0.9, 2.3, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), -0.03, 0.34, 0, shelf).castShadow = false; // stort trykfelt
  const shC = new V3(2.82, 1.5, -1.05);
  addItem(R, shelf, { dot: new V3(2.6, 1.6, -1.05), focus: () => fit(shC, NORMAL.right, 2.2, 0.95, 1.08) });

  // pynt
  const arm = new THREE.Group(); arm.position.set(2.2, 0, -1.1); arm.rotation.y = -Math.PI / 2 + 0.25; g.add(arm);
  box(0.8, 0.38, 0.8, '#7b6a93', 0, 0.24, 0, arm); box(0.8, 0.6, 0.18, '#7b6a93', 0, 0.68, -0.31, arm); box(0.16, 0.5, 0.8, '#6c5c84', -0.4, 0.4, 0, arm); box(0.16, 0.5, 0.8, '#6c5c84', 0.4, 0.4, 0, arm);
  decor(R, arm, 'En god læsestol.');
  const globe = new THREE.Group(); globe.position.set(1.0, 0, -2.5); g.add(globe);
  cyl(0.2, 0.24, 0.6, '#6b4630', 0, 0.3, 0, globe); cyl(0.02, 0.02, 0.2, '#d9b25a', 0, 0.7, 0, globe);
  const ball = sph(0.24, '#4f8fa8', 0, 0.98, 0, globe); sph(0.1, '#7fae74', 0.16, 1.05, 0.1, globe); sph(0.09, '#7fae74', -0.12, 0.92, 0.17, globe); sph(0.08, '#7fae74', 0.02, 1.12, -0.17, globe);
  R.spin = ball.parent;
  decor(R, globe, 'Jorden drejer stille rundt.');
  const clock = new THREE.Group(); onWall(clock, 'left', -0.45, 2.0); g.add(clock);
  cyl(0.26, 0.26, 0.04, '#6b4630', 0, 0, 0, clock, 32).rotation.x = Math.PI / 2; cyl(0.22, 0.22, 0.045, '#f6f1e6', 0, 0, 0.003, clock, 32).rotation.x = Math.PI / 2;
  box(0.02, 0.13, 0.01, '#2a231d', 0.03, 0.05, 0.03, clock).rotation.z = -0.5; box(0.015, 0.18, 0.01, '#2a231d', -0.05, 0.06, 0.03, clock).rotation.z = 0.7;
  decor(R, clock, 'Uret er gået i stå. Tiden står stille herinde.');
  const win = windowPane(1.1, 1.3); onWall(win, 'right', 1.35, 1.6); g.add(win); decor(R, win, 'Udenfor skinner solen.');

  const d = door('#c8643c', '#b55a36'); onWall(d, 'back', 2.0, 0, 0.04); g.add(d);
  box(0.06, 0.13, 0.012, std('#d9b25a', 0.4, 0.2), 0.84, 1.18, 0.03, d.userData.pivot); cyl(0.012, 0.012, 0.014, '#1a1410', 0.84, 1.19, 0.035, d.userData.pivot, 10).rotation.x = Math.PI / 2;
  addItem(R, d, {
    dot: new V3(2.3, 1.2, -2.7),
    onTap() {
      if (busy) return;
      if (!S.hasKey) { Snd.wrong(); toast('Døren er låst. Der må ligge en nøgle et sted.'); return; }
      removeInv('key'); Snd.unlock(); buzz([30, 40, 60]);
      cam.focus = fit(new V3(2.0, 1.2, -2.9), NORMAL.back, 1.2, 2.0, 1.1);
      busy = true; setTimeout(() => openDoor(d, 2.0, () => gotoRoom(2)), 500);
    }
  });
  return R;
}

/* ---------- RUM 3: Loftet ---------- */
function buildRoom3() {
  const R = newRoom('Loftet', '#1c1611'), g = R.group;
  shell(g, '#b08a63', plankTex('#8a6a4c', 'rgba(40,24,12,.45)', 7), '#8a6a4c', '#7a5a3e');
  roomLights(g, { sunPos: [-2.5, 4.6, 3.2], sun: 1.2, hemi: 0.95, lamp: [0, 2.1, -0.9], lampI: 7, lampCol: 0xffcf8a });
  [-2.1, -0.75, 0.6, 1.95].forEach(z => box(6, 0.16, 0.16, '#5b3d28', 0, 2.92, z, g));
  // pære
  cyl(0.006, 0.006, 0.5, '#2a231d', 0, 2.75, -0.9, g); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff0c4 })); bulb.position.set(0, 2.46, -0.9); g.add(bulb);
  // rundt vindue
  const rw = new THREE.Group(); rw.position.set(0, 2.15, -2.97); g.add(rw);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color: 0xfbe9c4 })); disc.position.z = 0.012; rw.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.045, 10, 40), mat('#5b3d28')); rw.add(ring);
  box(0.04, 0.86, 0.03, '#5b3d28', 0, 0, 0.02, rw); box(0.86, 0.04, 0.03, '#5b3d28', 0, 0, 0.02, rw);
  decor(R, rw, 'Et lille rundt vindue. Solen står lavt.');
  cyl(1.2, 1.2, 0.02, '#8f4f55', 0, 0.011, -1.9, g, 40).castShadow = false; cyl(0.95, 0.95, 0.022, '#c9a47a', 0, 0.012, -1.9, g, 40).castShadow = false;

  // kisten
  const chest = new THREE.Group(); chest.position.set(0, 0, -2.0); g.add(chest);
  box(1.0, 0.5, 0.6, '#7a5233', 0, 0.25, 0, chest);
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ color: 0xffe9b0 })); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.502; inner.visible = false; chest.add(inner);
  [-0.34, 0.34].forEach(x => box(0.07, 0.52, 0.62, std('#d9b25a', 0.45, 0.2), x, 0.25, 0, chest));
  const clid = new THREE.Group(); clid.position.set(0, 0.5, -0.3); chest.add(clid);
  box(1.0, 0.16, 0.6, '#8a5f3c', 0, 0.08, 0.3, clid); box(0.94, 0.08, 0.5, '#94673f', 0, 0.2, 0.3, clid);
  [-0.34, 0.34].forEach(x => { box(0.07, 0.18, 0.62, std('#d9b25a', 0.45, 0.2), x, 0.085, 0.3, clid); box(0.07, 0.085, 0.52, std('#d9b25a', 0.45, 0.2), x, 0.205, 0.3, clid); });
  box(0.3, 0.2, 0.03, std('#d9b25a', 0.4, 0.2), 0, 0.37, 0.305, chest);
  [-0.09, 0, 0.09].forEach(x => { cyl(0.035, 0.035, 0.03, '#f6f1e6', x, 0.37, 0.325, chest, 16).rotation.x = Math.PI / 2; });
  const glow = new THREE.PointLight(0xffd98a, 0, 6, 2); glow.position.set(0, 0.8, 0); chest.add(glow);
  const chC = new V3(0, 0.5, -1.9);
  const LOCK = {
    title: 'Kistens lås', syms: [SVG.tri, SVG.cir, SVG.sq], code: [3, 7, 5], val: [0, 0, 0],
    solved() { focusItem = null; $('#back').classList.remove('on'); reveal(); }
  };
  R.lock = LOCK; R.chest = { group: chest, lid: clid, glow, inner };
  addItem(R, chest, { dot: new V3(0, 0.75, -1.6), focus: () => fit(chC, new V3(0, 0.35, 1), 1.25, 1.0, 1.2, 0.5), onFocus: () => { if (!S.done) openLock(LOCK); }, onBlur: closeLock });

  // tavle
  const bw = 1.6, bh = 1.06;
  const board = painting(texBoard(), bw, bh, '#8a5f3c'); onWall(board, 'left', -0.8, 1.6); g.add(board);
  box(bw + 0.1, 0.04, 0.09, '#8a5f3c', 0, -bh / 2 - 0.08, 0.05, board); box(0.12, 0.03, 0.03, '#f6f1e6', 0.3, -bh / 2 - 0.05, 0.06, board);
  const bC = board.position.clone();
  addItem(R, board, { dot: bC.clone().add(new V3(0.12, 0, 0)), focus: () => fit(bC, NORMAL.left, bw + 0.2, bh + 0.2, 1.08) });

  // kuffert på kasse
  box(0.95, 0.6, 0.8, '#9a7a56', 2.4, 0.3, -0.9, g); box(0.97, 0.04, 0.82, '#876a4a', 2.4, 0.2, -0.9, g); box(0.97, 0.04, 0.82, '#876a4a', 2.4, 0.42, -0.9, g);
  const sc = new THREE.Group(); sc.position.set(2.38, 0.6, -0.9); sc.rotation.y = -Math.PI / 2; g.add(sc);
  box(0.8, 0.14, 0.5, '#8a4f3a', 0, 0.07, 0, sc);
  const sfelt = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.42), new THREE.MeshBasicMaterial({ color: 0x46302a })); sfelt.rotation.x = -Math.PI / 2; sfelt.position.y = 0.1405; sc.add(sfelt);
  const slid = new THREE.Group(); slid.position.set(0, 0.14, -0.25); sc.add(slid);
  box(0.8, 0.12, 0.5, '#9a5a42', 0, 0.06, 0.25, slid); box(0.06, 0.125, 0.51, '#5b3d28', -0.26, 0.06, 0.25, slid); box(0.06, 0.125, 0.51, '#5b3d28', 0.26, 0.06, 0.25, slid);
  box(0.16, 0.03, 0.03, '#5b3d28', 0, 0.07, 0.255, sc);
  const slip = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), new THREE.MeshBasicMaterial({ map: texSlip() })); slip.rotation.x = -Math.PI / 2; slip.rotation.z = 0.2; slip.position.set(0.02, 0.146, 0.02); slip.visible = false; sc.add(slip);
  const scC = new V3(2.38, 0.8, -0.9);
  const slipHtml = `<div class="eq">${SVG.cir} − ${SVG.sq} = 2</div>`;
  const caseItem = addItem(R, sc, {
    dot: new V3(2.2, 0.95, -0.9), focus: () => fit(scC, new V3(-1, 0.75, 0), 1.0, 0.8, 1.12),
    onFocus() {
      if (S.caseOpen) return;
      S.caseOpen = true; Snd.door(); slip.visible = true;
      anim(0.9, t => { slid.rotation.x = -1.75 * t; }, () => toast('Kufferten er næsten tom. Der ligger kun en lille seddel.', 3000), easeOut);
    }
  });
  const slipHit = box(0.46, 0.08, 0.3, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0.02, 0.17, 0.02, sc); slipHit.castShadow = false;
  function takeSlip() {
    if (!S.caseOpen || S.hasSlip || busy) return;
    S.hasSlip = true; slip.visible = false; Snd.pickup(); buzz(20);
    addInv('slip', '📄', 'Seddel', () => showNote(slipHtml));
    showNote(slipHtml);
  }
  R.takeSlip = takeSlip;
  addItem(R, slipHit, { parent: caseItem, onTap: takeSlip });

  // pynt
  const boxes = new THREE.Group(); boxes.position.set(-2.3, 0, -2.3); g.add(boxes);
  box(0.8, 0.55, 0.7, '#a98463', 0, 0.275, 0, boxes); box(0.6, 0.4, 0.5, '#b8946f', 0.05, 0.75, 0.02, boxes).rotation.y = 0.3; box(0.5, 0.4, 0.5, '#a98463', 0.75, 0.2, 0.25, boxes).rotation.y = -0.2;
  decor(R, boxes, 'Flyttekasser med gamle bøger og julepynt.');
  const stand = new THREE.Group(); stand.position.set(2.5, 0, -2.5); g.add(stand);
  cyl(0.2, 0.22, 0.04, '#5b3d28', 0, 0.02, 0, stand); cyl(0.025, 0.025, 1.7, '#5b3d28', 0, 0.87, 0, stand);
  [0, 1, 2, 3].forEach(i => { const h = box(0.22, 0.025, 0.025, '#5b3d28', Math.cos(i * 1.57) * 0.1, 1.62, Math.sin(i * 1.57) * 0.1, stand); h.rotation.y = -i * 1.57; h.rotation.z = 0.4; });
  cyl(0.2, 0.26, 0.04, '#3f4f66', 0, 1.74, 0, stand); cyl(0.13, 0.14, 0.14, '#3f4f66', 0, 1.82, 0, stand);
  decor(R, stand, 'En gammel hat på et stumtjener. Den har set bedre dage.');
  const roll = cyl(0.11, 0.11, 1.6, '#51707a', -2.55, 0.8, 0.9, g, 16); roll.rotation.z = 0.18; decor(R, roll, 'Et sammenrullet tæppe.');
  const stool = new THREE.Group(); stool.position.set(-1.6, 0, -1.9); g.add(stool);
  cyl(0.2, 0.2, 0.05, '#6b4630', 0, 0.45, 0, stool); [0, 2.1, 4.2].forEach(a => { const l = cyl(0.02, 0.02, 0.46, '#6b4630', Math.cos(a) * 0.13, 0.22, Math.sin(a) * 0.13, stool, 8); });
  decor(R, stool, 'En lille skammel.');
  return R;
}

/* ---------- Bodyen i kisten ---------- */
function printTex() {
  return canvasTex(768, 520, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let lines;
    const role = (ROLE || '').toUpperCase();
    if (!role) lines = ['VERDEN'];
    else {
      g.font = "700 150px Fraunces, Georgia, serif";
      if (g.measureText(role).width > w * 1.5 && role.includes(' ')) {
        const parts = role.split(' '); let best = 1, bd = 1e9;
        for (let i = 1; i < parts.length; i++) { const a = parts.slice(0, i).join(' ').length, b = parts.slice(i).join(' ').length; if (Math.abs(a - b) < bd) { bd = Math.abs(a - b); best = i; } }
        lines = [parts.slice(0, best).join(' '), parts.slice(best).join(' ')];
      } else lines = [role];
    }
    g.fillStyle = '#c98b2b'; g.font = "800 70px Nunito, system-ui, sans-serif";
    const two = lines.length > 1;
    g.fillText('Hej', w / 2, two ? 70 : 110);
    let fs = two ? 120 : 160; g.font = `700 ${fs}px Fraunces, Georgia, serif`;
    while (Math.max(...lines.map(l => g.measureText(l).width)) > w - 40 && fs > 40) { fs -= 4; g.font = `700 ${fs}px Fraunces, Georgia, serif`; }
    g.fillStyle = '#3b3340';
    if (two) { g.fillText(lines[0], w / 2, 195); g.fillText(lines[1], w / 2, 195 + fs * 1.02); }
    else g.fillText(lines[0], w / 2, 250);
    // lille hjerte
    const hy = two ? 195 + fs * 1.02 + fs * 0.75 : 250 + fs * 0.85, hx = w / 2, s = 26;
    g.fillStyle = '#e0a93b'; g.beginPath(); g.moveTo(hx, hy + s * 0.9);
    g.bezierCurveTo(hx - s * 1.6, hy - s * 0.2, hx - s * 0.8, hy - s * 1.2, hx, hy - s * 0.35);
    g.bezierCurveTo(hx + s * 0.8, hy - s * 1.2, hx + s * 1.6, hy - s * 0.2, hx, hy + s * 0.9); g.fill();
  });
}
function buildBody() {
  const g = new THREE.Group();
  const sh = new THREE.Shape();
  sh.moveTo(0, 0.36); sh.quadraticCurveTo(0.12, 0.37, 0.13, 0.5);
  sh.lineTo(0.4, 0.42); sh.lineTo(0.55, 0.27); sh.lineTo(0.45, 0.13); sh.lineTo(0.3, 0.2);
  sh.quadraticCurveTo(0.27, 0, 0.29, -0.12); sh.lineTo(0.31, -0.26);
  sh.quadraticCurveTo(0.14, -0.3, 0.1, -0.5); sh.lineTo(-0.1, -0.5);
  sh.quadraticCurveTo(-0.14, -0.3, -0.31, -0.26); sh.lineTo(-0.29, -0.12);
  sh.quadraticCurveTo(-0.27, 0, -0.3, 0.2); sh.lineTo(-0.45, 0.13); sh.lineTo(-0.55, 0.27); sh.lineTo(-0.4, 0.42);
  sh.lineTo(-0.13, 0.5); sh.quadraticCurveTo(-0.12, 0.37, 0, 0.36);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 4, curveSegments: 18 });
  geo.translate(0, 0, -0.03);
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#fdf8ee', roughness: 0.95, metalness: 0 })); body.castShadow = true; g.add(body);
  const trim = new THREE.MeshStandardMaterial({ color: '#e0a93b', roughness: 0.9 });
  const q = (a, c, b, n = 10) => { const out = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push(new V3(u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], 0)); } return out; };
  const tube = (pts, r = 0.05) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 8), trim); g.add(m); return m; };
  tube([...q([-0.13, 0.5], [-0.12, 0.37], [0, 0.36]), ...q([0, 0.36], [0.12, 0.37], [0.13, 0.5]).slice(1)], 0.052);
  [1, -1].forEach(s => {
    tube(q([0.31 * s, -0.26], [0.14 * s, -0.3], [0.1 * s, -0.5]), 0.05);
    tube([new V3(0.55 * s, 0.27, 0), new V3(0.5 * s, 0.2, 0), new V3(0.45 * s, 0.13, 0)], 0.05);
  });
  [-0.055, 0, 0.055].forEach(x => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), std('#d7dbde', 0.3, 0.3)); s.position.set(x, -0.455, 0.054); g.add(s); });
  const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.338), new THREE.MeshBasicMaterial({ map: printTex(), transparent: true, depthWrite: false }));
  pr.position.set(0, 0.03, 0.0535); g.add(pr);
  g.userData.print = pr;
  return g;
}

/* ---------- Afsløringen ---------- */
let body = null, sparks = null, revealT = 0;
function makeSparks(parent) {
  const n = 90, pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = rand(-0.4, 0.4); pos[i * 3 + 1] = rand(0.5, 2.4); pos[i * 3 + 2] = rand(-0.25, 0.25); vel.push(rand(0.25, 0.8)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dotTex, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2a0, opacity: 0 }));
  pts.userData.vel = vel; parent.add(pts);
  return pts;
}
function fitRole() {
  const el = $('#rvRole'), max = el.parentElement.clientWidth - 36;
  el.style.whiteSpace = 'nowrap'; let fs = 56; el.style.fontSize = fs + 'px';
  while (el.scrollWidth > max && fs > 36) { fs -= 2; el.style.fontSize = fs + 'px'; }
  if (el.scrollWidth > max) { el.style.whiteSpace = 'normal'; fs = 44; el.style.fontSize = fs + 'px'; while ((el.scrollWidth > max || el.offsetHeight > fs * 2.3) && fs > 18) { fs -= 2; el.style.fontSize = fs + 'px'; } }
}
let GUESS = '';
// Kisten går på klem, og den sidste gåde ligger øverst. Først når den er besvaret, kommer afsløringen.
function reveal(skipRiddle) {
  const R = rooms[2], C = R.chest;
  S.done = true; busy = true; closeLock(); $('#hint').classList.remove('on'); $('#hud').classList.add('off'); $('#inv').style.display = 'none';
  R.dotsOn = false; R.dots.forEach(d => { d.visible = false; });
  Snd.unlock(); buzz([40, 60, 40]);
  cam.focus = { pos: new V3(0, 1.5, 0.3), look: new V3(0, 0.75, -2.0) };
  if (!body) { body = buildBody(); R.group.add(body); }
  body.visible = false;
  if (!sparks) sparks = makeSparks(C.group);
  if (skipRiddle) return finishReveal();
  setTimeout(() => {
    Snd.door(); C.inner.visible = true;
    anim(1.1, t => { C.lid.rotation.x = -0.42 * t; C.glow.intensity = 1.6 * t; }, null, easeOut);
  }, 500);
  setTimeout(() => {
    $('#rdQ').textContent = `Gæt ikke min størrelse. Gæt, hvem jeg er – og hvad jeg skal kalde ${W_.dig}, når vi mødes.`;
    $('#riddle').classList.add('on'); Snd.paper();
  }, 1900);
}
function answerRiddle(giveUp) {
  const v = $('#rdIn').value.trim().slice(0, 60);
  if (!v && !giveUp) { const f = $('#rdForm'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); Snd.wrong(); $('#rdIn').focus(); return; }
  GUESS = giveUp ? '' : v;
  $('#rdIn').blur(); $('#riddle').classList.remove('on'); Snd.press();
  setTimeout(finishReveal, 450);
}
$('#rdForm').addEventListener('submit', e => { e.preventDefault(); answerRiddle(false); });
$('#rdSkip').addEventListener('click', () => answerRiddle(true));
function finishReveal() {
  const R = rooms[2], C = R.chest;
  const lid0 = C.lid.rotation.x, glow0 = C.glow.intensity;
  setTimeout(() => {
    Snd.door(); C.inner.visible = true;
    anim(1.5, t => { C.lid.rotation.x = lid0 + (-1.9 - lid0) * t; C.glow.intensity = glow0 + (8 - glow0) * t; sparks.material.opacity = t; }, null, easeOut);
  }, 500);
  setTimeout(() => {
    Snd.rise(); body.visible = true;
    const end = new V3(0, 1.62, -1.25);
    anim(3.0, t => {
      body.position.set(0, 0.55 + (end.y - 0.55) * t, -2.0 + (end.z + 2.0) * t);
      body.rotation.y = (1 - t) * Math.PI * 4; body.scale.setScalar(0.2 + 0.46 * t);
    }, () => { revealT = now(); }, easeOut);
    setTimeout(() => { cam.focus = fit(end, new V3(0, 0, 1), 0.86, 0.78, 1.18, 0.5); }, 900);
  }, 1900);
  setTimeout(() => {
    $('#rvPre').textContent = ROLE ? W_.Du + ' bliver' : 'Hold da op …';
    const el = $('#rvRole'); el.textContent = ROLE || 'Vi venter en baby!'; el.style.textTransform = ROLE ? 'uppercase' : 'none';
    $('#rvBig').textContent = 'Der kommer en lille ny til familien! 👶';
    if (DUE) { $('#rvDue').hidden = false; $('#rvDue').textContent = '🗓️ Termin: ' + DUE; }
    if (FROM) { $('#rvFrom').hidden = false; $('#rvFrom').innerHTML = 'Kærlig hilsen <b></b> 💛'; $('#rvFrom b').textContent = FROM; }
    if (GUESS) { $('#rvGuess').hidden = false; $('#rvGuess').innerHTML = `${W_.Du} gættede: <b></b>`; $('#rvGuess b').textContent = '»' + GUESS + '«'; }
    if (PHONE) {
      const txt = encodeURIComponent('Jeg har lige åbnet kisten i Det låste hus!! 🥹' + (GUESS ? ' Mit gæt på gåden var: ' + GUESS : ''));
      const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      $('#reply').href = 'sms:' + PHONE + (ios ? '&' : '?') + 'body=' + txt; $('#reply').hidden = false;
    }
    $('#reveal').classList.add('on'); fitRole();
    Snd.fanfare(); buzz([90, 50, 90, 50, 260]);
    FX.burst(innerWidth / 2, innerHeight * 0.3, 160, 13);
    setTimeout(() => FX.burst(innerWidth * 0.15, innerHeight * 0.3, 70, 9), 450);
    setTimeout(() => FX.burst(innerWidth * 0.85, innerHeight * 0.3, 70, 9), 700);
    FX.rain(6000);
    store.set(KEY, 'done');
  }, 6200);
}
$('#moreConfetti').addEventListener('click', () => { FX.burst(innerWidth / 2, innerHeight * 0.3, 140, 12); FX.rain(2500); Snd.bell(1046.5, 0.1); Snd.bell(1318.5, 0.08, 0.1); buzz(30); });
$('#replay').addEventListener('click', () => { store.set(KEY, ''); location.reload(); });

/* ---------- Input ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let pd = null;
canvas.addEventListener('pointerdown', e => {
  pd = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: now(), moved: 0 };
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  lastAct = now();
});
canvas.addEventListener('pointermove', e => {
  if (!pd || e.pointerId !== pd.id) return;
  if (e.pointerType === 'mouse' && e.buttons === 0) { pd = null; return; }
  const dx = e.clientX - pd.lx, dy = e.clientY - pd.ly; pd.lx = e.clientX; pd.ly = e.clientY;
  pd.moved += Math.abs(dx) + Math.abs(dy);
  if (!focusItem && !busy && S.started && !S.done) {
    const k = 0.0052;
    cam.yaw = clamp(cam.yaw + dx * k, -cam.yawMax, cam.yawMax);
    cam.pitch = clamp(cam.pitch + dy * k, -0.55, 0.4);
    if (pd.moved > 30) S.looked = true;
  }
});
const endPtr = e => {
  if (!pd || e.pointerId !== pd.id) return;
  const p = pd; pd = null;
  if (e.type === 'pointerup' && p.moved < 12 && now() - p.t < 700) tap(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
function tap(x, y) {
  if (busy || !S.started || S.done) return;
  $('#hint').classList.remove('on');
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(curRoom.pick, true);
  let item = null;
  for (const h of hits) {
    let o = h.object, vis = true;
    for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
    if (!vis) continue;
    while (o && !o.userData.item) o = o.parent;
    if (o) { item = o.userData.item; break; }
  }
  if (!item) return;
  if (item.parent && focusItem !== item.parent) item = item.parent;
  if (item.focus && focusItem !== item) setFocus(item);
  else if (item.onTap) item.onTap();
}
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault());

/* ---------- Løkke ---------- */
function camTarget() {
  if (cam.focus) { tPos.copy(cam.focus.pos); tmpM.lookAt(cam.focus.pos, cam.focus.look, UP); tQuat.setFromRotationMatrix(tmpM); }
  else { tPos.copy(cam.home); tmpE.set(cam.pitch, cam.yaw, 0); tQuat.setFromEuler(tmpE); }
}
let last = now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (t - last) / 1000); last = t;
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i]; a.t += dt; const k = Math.min(1, a.t / a.dur); a.fn(a.ease(k));
    if (k >= 1) { anims.splice(i, 1); if (a.done) a.done(); }
  }
  camTarget();
  const k = 1 - Math.exp(-dt * (cam.focus ? 4.5 : 9));
  camera.position.lerp(tPos, k); camera.quaternion.slerp(tQuat, k);
  if (curRoom) {
    if (!curRoom.dotsOn && S.started && !S.done && !focusItem && t - lastAct > 30000) curRoom.dotsOn = true;
    for (const d of curRoom.dots) {
      d.visible = curRoom.dotsOn && !S.done;
      if (d.visible) { const s = 0.13 + Math.sin(t / 380 + d.userData.ph) * 0.035; d.scale.setScalar(s); d.material.opacity = 0.75 + Math.sin(t / 380 + d.userData.ph) * 0.2; }
    }
    if (curRoom.spin) curRoom.spin.rotation.y += dt * 0.15;
  }
  if (sparks && S.done) {
    const p = sparks.geometry.attributes.position, v = sparks.userData.vel;
    for (let i = 0; i < v.length; i++) { let y = p.getY(i) + v[i] * dt; if (y > 2.6) y = 0.5; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t / 600 + i) * 0.0015); }
    p.needsUpdate = true;
  }
  if (body && revealT) { const s = (t - revealT) / 1000; body.rotation.y = Math.sin(s * 0.9) * 0.32; body.position.y = 1.62 + Math.sin(s * 1.5) * 0.025; }
  renderer.render(scene, camera);
}

/* ---------- Start ---------- */
$('#hello').textContent = NAME ? 'Hej ' + NAME : 'Hej';
$('#introText').textContent = 'Et sted i huset står en gammel kiste. Det, der ligger i den, er til ' + W_.dig + '. Find vej gennem de tre rum.';

async function boot() {
  try { if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load('800 60px Nunito'), document.fonts.load('700 60px Fraunces')]), wait(2500)]); } catch (e) {}
  buildRoom1(); buildRoom2(); buildRoom3();
  resize();
  rooms[0].group.visible = true; curRoom = rooms[0]; scene.background.set(curRoom.bg);
  cam.yaw = 0.35; camTarget(); camera.position.copy(tPos); camera.quaternion.copy(tQuat);
  requestAnimationFrame(frame);
  $('#loading').hidden = true; $('#start').hidden = false;
  if (store.get(KEY) === 'done') {
    const b = document.createElement('button'); b.className = 'linkbtn'; b.textContent = 'Gå direkte til kisten'; b.style.display = 'block'; b.style.margin = '14px auto 0';
    b.addEventListener('click', () => begin(2, true)); $('#start').after(b);
  }
  const rq = QS.get('rum');
  if (rq && /^[1-3]$/.test(rq)) begin(+rq - 1); else if (rq === 'slut') begin(2, true);
}
function begin(room = 0, straightToEnd = false) {
  Snd.init(); Snd.unlock(); buzz(20);
  S.started = true; $('#intro').classList.add('off'); $('#hud').classList.remove('off');
  if (room === 2) { S.boxOpen = S.hasKey = true; }
  if (room === 0) { cam.yaw = 0; $('#roomTag').innerHTML = `<b>1/3</b> · ${curRoom.name}`; setTimeout(() => { titleCard('Rum 1 af 3', curRoom.name); curRoom.onEnter(); }, 500); }
  else gotoRoom(room, true);
  if (straightToEnd) setTimeout(() => { rooms[2].lock.done = true; reveal(true); }, 1600);
}
$('#start').addEventListener('click', () => begin(0));

// Testkrog til udvikling
if (QS.has('debug')) window.__hus = { S, rooms, cam, tap, reveal, get busy() { return busy; }, get focus() { return focusItem; }, camera, THREE };

boot().catch(e => { console.error(e); document.body.classList.add('nogl'); });
