// Ashen Relay: drawing, input, sound. The rules live in sim.js.
import * as THREE from 'three';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from './vendor/jsm/postprocessing/ShaderPass.js';
import { createSim, KINDS, FACTIONS, BUILDINGS, MISSILE, MISSIONS, DIFF, WORLD, WATER } from './sim.js';

const $ = s => document.querySelector(s);
const Q = new URLSearchParams(location.search);
const AUTO = Q.has('auto');                       // ?auto: both sides computer-run, for checks and screenshots
const PF = FACTIONS[Q.get('f')] ? Q.get('f') : 'foundry';                                   // the player's faction
const EF = FACTIONS[Q.get('e')] ? Q.get('e') : PF === 'tide' ? 'foundry' : 'tide';         // the enemy's
const MI = MISSIONS[Q.get('m')] || MISSIONS[1], LEVEL = DIFF[Q.get('d')] ? Q.get('d') : 'medium';      // the mission and the enemy commander's level
const sim = createSim(+(Q.get('seed') || MI.seed), { factions: [PF, EF], mission: MI.id, difficulty: LEVEL });
const DESC = {
  foundry: 'Heavy industry. Few, sturdy machines with long reach: Skiff hover tanks, Kite aircraft and the Lancer long gun.',
  drift: 'Salt-flat nomads under sail. Fast and fragile, they hit hard and slowly: Runner skimmers, Shrike rocket planes and the Howl, which lobs shells over hills.',
  concord: 'High technology, few units. Shields soak up damage and recharge: Warden tanks, the Halo that mends what is near it, and the slow Bastion.',
  tide: 'Creatures of the brine. Cheap, many, and they heal when left alone: Motes swarm, Lanterns fly in and burst, Threshers brawl up close.',
};
const FAC = sim.fac, CAP = FAC[0].cap, BASE = KINDS[FAC[0].base].name, FOEBASE = KINDS[FAC[1].base].name;
// keys 1-5 raise units, 6-8 place buildings at the crosshair, X fires the missile
const HOTBAR = [0, 1, 2, 3, 4].map(i => FAC[0].units[i] || null).concat(BUILDINGS);
const BLURB = { skiff: 'hover tank', kite: 'aircraft', lancer: 'long gun', mote: 'fast swarmer', lantern: 'flies in, bursts', thresher: 'close-range brute',
  runner: 'fast skimmer', shrike: 'rocket plane', howl: 'lobs shells', warden: 'shielded tank', halo: 'mends allies', bastion: 'shielded heavy',
  gyre: 'gunship helicopter', gale: 'rocket helicopter', javelin: 'fighter jet', drone: 'cheap drone', power: '+6 energy/s', radar: 'sees far', gun: 'defence turret' };
BLURB.kite = 'fighter jet';
const S = sim.S;
const errors = [];
addEventListener('error', e => errors.push(String(e.message)));
if (AUTO) S.teams[0].ai = true;
for (let t = +(Q.get('t') || 0); t > 0; t -= 1 / 30) { sim.step(1 / 30, null); S.events.length = 0; }
if (Q.get('in')) { const u = S.ents.find(e => e.team === 0 && e.kind === Q.get('in')); if (u) S.control = u.id; }

const TC = [0x4ff0d0, 0xff3d6e], TCSS = ['#4ff0d0', '#ff3d6e'], NEUTRAL = '#d8cfc0';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- scene ----------
// Night on the salt flats: moonlight with shadows, an ember strip where the sun went down, glowing machine lights.
const LOW = Q.has('lowfx');                       // ?lowfx: no shadows, no bloom, coarser ground (slow machines)
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: LOW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
renderer.shadowMap.enabled = !LOW; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x10131f, 0.0007);
const camera = new THREE.PerspectiveCamera(62, 1, 1, 8000);
const EMBER = new THREE.Vector3(0.55, 0, 0.82).normalize();     // where the sun went down
const MOON = new THREE.Vector3(-0.5, 0.6, 0.32).normalize();

function radialTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const RADIAL = radialTex();

const skyGroup = new THREE.Group(); scene.add(skyGroup);
const skyMesh = (() => {
  const g = new THREE.SphereGeometry(5000, 64, 32), p = g.attributes.position, col = [];
  const zen = new THREE.Color(0x03040a), hor = new THREE.Color(0x10131f), emb = new THREE.Color(0xff5a1e), c = new THREE.Color(), e = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 5000, y = p.getY(i) / 5000, z = p.getZ(i) / 5000, h = Math.max(0, y), r = Math.hypot(x, z) || 1;
    const az = Math.max(0, (x * EMBER.x + z * EMBER.z) / r);
    c.copy(hor).lerp(zen, Math.pow(Math.min(1, h * 1.7), 0.6));
    c.add(e.copy(emb).multiplyScalar(az ** 12 * Math.exp(-h * 16) * 0.95 + az ** 3 * Math.exp(-h * 7) * 0.05));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -3; skyGroup.add(m); return m;
})();
(() => {
  const pos = [];
  for (let i = 0; i < 2200; i++) {
    const a = Math.random() * Math.PI * 2, y = 0.04 + Math.random() * 0.96, r = Math.sqrt(1 - y * y);
    pos.push(Math.cos(a) * r * 4800, y * 4800, Math.sin(a) * r * 4800);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const s = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xc8d4ff, size: 1.5, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, opacity: 0.8 }));
  s.renderOrder = -2; s.frustumCulled = false; skyGroup.add(s);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(95, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.6, 1.9), fog: false, depthWrite: false }));
  moon.position.copy(MOON).multiplyScalar(4600); moon.lookAt(0, 0, 0); moon.renderOrder = -1; skyGroup.add(moon);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: RADIAL, color: 0x5a6aa8, transparent: true, blending: THREE.AdditiveBlending, fog: false, depthWrite: false, opacity: 0.5 }));
  halo.position.copy(MOON).multiplyScalar(4650); halo.lookAt(0, 0, 0); halo.renderOrder = -1; skyGroup.add(halo);
})();
{ // reflections on metal and brine come from the sky itself
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(skyMesh.clone());
  scene.environment = pm.fromScene(es, 0, 1, 12000).texture; scene.environmentIntensity = 0.75; pm.dispose();
}
scene.add(new THREE.HemisphereLight(0x5a6684, 0x100e0d, 0.75));
const moonL = new THREE.DirectionalLight(0xc6d2f2, 3.1);
moonL.castShadow = !LOW; moonL.shadow.mapSize.set(2048, 2048); moonL.shadow.bias = -0.0004; moonL.shadow.normalBias = 1.2;
Object.assign(moonL.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, near: 10, far: 1700 });
scene.add(moonL, moonL.target);
const rimL = new THREE.DirectionalLight(0xff6a30, 0.22); rimL.position.copy(EMBER).setY(0.1); scene.add(rimL);

// tiling noise for ground grain and ripples
function noiseMaps(n, base = 16) {
  const hsh = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s + 1, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const H = new Float32Array(n * n); let amp = 0.5, tot = 0;
  for (let o = 0; o < 4; o++, amp *= 0.6) {
    const P = base << o, sc = P / n; tot += amp;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x * sc, fy = y * sc, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = hsh(ix % P, iy % P, o), b = hsh((ix + 1) % P, iy % P, o), c = hsh(ix % P, (iy + 1) % P, o), d = hsh((ix + 1) % P, (iy + 1) % P, o);
      H[y * n + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
    }
  }
  const alb = new Uint8Array(n * n * 4), nor = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, h = H[i] / tot, v = 175 + 80 * h;
    alb.set([v, v, v, 255], i * 4);
    const dx = (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) / tot * 7, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) / tot * 7, l = Math.hypot(dx, dy, 1);
    nor.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], i * 4);
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { albedo: tex(alb, true), normal: tex(nor, false), H, tot };
}
const GRAIN = noiseMaps(256);
// the salt flat: plates with dark cracks between them, each plate a slightly different tone
function crackMaps(n, cells) {
  let r = 77; const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
  const g = Math.round(Math.sqrt(cells)), pts = [];
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) pts.push([(i + 0.02 + rnd() * 0.96) / g, (j + 0.02 + rnd() * 0.96) / g, 0.86 + rnd() * 0.14]);
  const Hh = new Float32Array(n * n), alb = new Uint8Array(n * n * 4), nor = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, ci = Math.floor(u * g), cj = Math.floor(v * g); let d1 = 9, d2 = 9, tone = 1;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const p = pts[((cj + b + g) % g) * g + (ci + a + g) % g]; let dx = Math.abs(p[0] - u), dy = Math.abs(p[1] - v); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy;
      const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; tone = p[2]; } else if (d < d2) d2 = d;
    }
    const e = (d2 - d1) * g, k = clamp(e / 0.07, 0, 1), h = k * k * (3 - 2 * k), fine = GRAIN.H[(y % 256) * 256 + (x % 256)] / GRAIN.tot;
    Hh[y * n + x] = h + (fine - 0.5) * 0.22 + (1 - clamp(e / 0.5, 0, 1)) * 0.12;        // plates curl up a little at the rim
    const c = (150 + 95 * h) * tone * (0.9 + fine * 0.2); alb.set([c, c * 0.985, c * 0.96, 255], (y * n + x) * 4);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (Hh[y * n + (x + 1) % n] - Hh[y * n + (x + n - 1) % n]) * 2.2, dy = (Hh[((y + 1) % n) * n + x] - Hh[((y + n - 1) % n) * n + x]) * 2.2, l = Math.hypot(dx, dy, 1);
    nor.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * n + x) * 4);
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { albedo: tex(alb, true), normal: tex(nor, false) };
}
const CRACK = crackMaps(LOW ? 256 : 512, 256);
// plating for the machines: panel seams, rivets and wear
function panelMaps(n) {
  let r = 5; const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 26; i++) { const w = 20 + rnd() * 90, h = 14 + rnd() * 70, px = rnd() * n, py = rnd() * n, v = 205 + rnd() * 50; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(px, py, w, h); x.strokeStyle = '#555'; x.lineWidth = 1.2; x.strokeRect(px, py, w, h); for (const [a, b] of [[3, 3], [w - 3, 3], [3, h - 3], [w - 3, h - 3]]) { x.fillStyle = '#888'; x.beginPath(); x.arc(px + a, py + b, 1.1, 0, 7); x.fill(); } }
  x.strokeStyle = '#3c3c3c'; x.lineWidth = 2; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * n / 2, 0); x.lineTo(i * n / 2, n); x.moveTo(0, i * n / 2); x.lineTo(n, i * n / 2); x.stroke(); }
  x.globalAlpha = 0.35; for (let i = 0; i < 90; i++) { const px = rnd() * n, py = rnd() * n, l = 4 + rnd() * 22, a = rnd() * 6.283; x.strokeStyle = rnd() < 0.5 ? '#fff' : '#777'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
  x.globalAlpha = 1;
  const d = x.getImageData(0, 0, n, n).data, nor = new Uint8Array(n * n * 4), hh = (i, j) => d[(((j + n) % n) * n + (i + n) % n) * 4] / 255;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = (hh(i + 1, j) - hh(i - 1, j)) * 2.2, dy = (hh(i, j + 1) - hh(i, j - 1)) * 2.2, l = Math.hypot(dx, dy, 1); nor.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (j * n + i) * 4); }
  const wrap = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.anisotropy = 4; t.needsUpdate = true; return t; };
  const albedo = wrap(new THREE.CanvasTexture(c)); albedo.colorSpace = THREE.SRGBColorSpace;
  const nt = new THREE.DataTexture(nor, n, n); nt.generateMipmaps = true; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter;
  return { albedo, normal: wrap(nt) };
}
const PANEL = panelMaps(256);
const ripple = GRAIN.normal.clone(); ripple.repeat.set(160, 160); ripple.needsUpdate = true;

// terrain: ash and basalt, salt crust near the brine, rust on the heights
(() => {
  const N = LOW ? 150 : 250, size = 2 * WORLD + 1400;
  const g = new THREE.PlaneGeometry(size, size, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, sim.height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3);
  const ash = new THREE.Color(0x6f6a66), crust = new THREE.Color(0xbdb6ad), rust = new THREE.Color(0x7c4a3a), rock = new THREE.Color(0x2c2b33), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i), up = n.getY(i);
    c.copy(ash).lerp(crust, clamp(1 - (h - WATER) / 16, 0, 1) * 0.85).lerp(rust, clamp((h - 30) / 60, 0, 1) * 0.75).lerp(rock, clamp((0.95 - up) * 7, 0, 1));
    if (h < WATER) c.multiplyScalar(0.45);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const map = CRACK.albedo, nm = CRACK.normal;
  map.repeat.set(95, 95); nm.repeat.set(95, 95);
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nm, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.9, metalness: 0.02, envMapIntensity: 0.2 }));
  ground.material.onBeforeCompile = sh => {
    sh.uniforms.uWater = { value: WATER };
    sh.vertexShader = 'varying vec3 vGPos; varying float vGUp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGPos = position; vGUp = normal.y;');
    sh.fragmentShader = 'varying vec3 vGPos; varying float vGUp; uniform float uWater;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float macro = texture2D(map, vGPos.xz * 0.0011).r * 0.6 + texture2D(map, vGPos.zx * 0.0043 + 0.37).r * 0.4;      // patches of lighter and darker salt
      diffuseColor.rgb *= 0.62 + 0.62 * macro;
      float slope = smoothstep(0.94, 0.8, vGUp);                                                                    // slopes lose the plates and show layered rock
      float strata = 0.5 + 0.5 * sin(vGPos.y * 1.9 + sin(vGPos.x * 0.07) * 2.4 + sin(vGPos.z * 0.05) * 2.0);
      vec3 rock = mix(vec3(0.055, 0.05, 0.06), vec3(0.16, 0.13, 0.12), strata) * (0.7 + 0.6 * texture2D(map, vGPos.xz * 0.06).r);
      diffuseColor.rgb = mix(diffuseColor.rgb, rock, slope);
      float damp = smoothstep(uWater + 6.0, uWater + 0.5, vGPos.y);                                                  // the shore is dark and wet
      diffuseColor.rgb *= mix(1.0, 0.42, damp);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.35, smoothstep(uWater + 6.0, uWater + 0.5, vGPos.y));');
  };
  ground.receiveShadow = true; ground.castShadow = true; scene.add(ground);
  const w = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.MeshStandardMaterial({ color: 0x050f14, roughness: 0.3, metalness: 0.85, normalMap: ripple, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.94 }));
  w.rotation.x = -Math.PI / 2; w.position.y = WATER; w.receiveShadow = true; scene.add(w);
})();

// ---------- machines ----------
const stdm = (color, metalness, roughness) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const hull = stdm(0x474d5a, 0.75, 0.4), hull2 = stdm(0x8a909c, 0.7, 0.34), dark = stdm(0x101216, 0.5, 0.35), glass = stdm(0x030508, 1, 0.06);
const glow = TC.map(c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.8) }));
const rust = stdm(0x8a5a3c, 0.55, 0.55), wood = stdm(0x2b2422, 0.3, 0.7), cloth = new THREE.MeshStandardMaterial({ color: 0xd6c49c, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
const ceramic = stdm(0xdfe2e8, 0.2, 0.28), ceramic2 = stdm(0x8d95a8, 0.55, 0.3);
for (const m of [hull, hull2, rust, ceramic, ceramic2]) { m.map = PANEL.albedo; m.normalMap = PANEL.normal; m.normalScale = new THREE.Vector2(0.9, 0.9); m.roughnessMap = PANEL.albedo; m.roughness = Math.min(1, m.roughness + 0.25); }
const dishM = new THREE.MeshStandardMaterial({ color: 0x9aa0ac, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide });
const blur = new THREE.MeshBasicMaterial({ color: 0x8090a0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
const FMAT = { foundry: [hull, hull2], drift: [rust, wood], concord: [ceramic, ceramic2] };
// Tideborn: dark wet skin and glowing translucent membranes
const flesh = new THREE.MeshStandardMaterial({ color: 0x241f33, metalness: 0.15, roughness: 0.26 });
const membrane = TC.map(c => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.25), emissive: c, emissiveIntensity: 0.55, transparent: true, opacity: 0.62, roughness: 0.2, metalness: 0, side: THREE.DoubleSide, depthWrite: false }));
const padMat = TC.map(c => new THREE.MeshBasicMaterial({ map: RADIAL, color: c, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
FMAT.tide = [flesh, flesh];
const part = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
const fwd = g => g.rotateX(Math.PI / 2);          // turn a y-axis shape to point along +z
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// armour plate from the right half of a top-view outline (x, z), nose first; bevelled, centred on y
function plate(half, depth, bevel = 0.3) {
  const pts = half.concat(half.slice().reverse().filter(q => q[0] > 0).map(([x, z]) => [-x, z])), s = new THREE.Shape();
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, steps: 1 });
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.13, uv.getY(i) * 0.13);     // plating at one scale on every hull
  g.rotateX(Math.PI / 2); g.translate(0, depth / 2, 0); return g;
}
const GEO = {
  skiffHull: plate([[0, 6.2], [2.4, 3.2], [3, -3.6], [2.2, -5.2]], 1.1, 0.35),
  lancerHull: plate([[0, 6.5], [2.8, 5], [3.4, -5], [2.4, -6.8]], 2, 0.45),
  lancerTur: plate([[0, 3], [1.7, 2], [2, -2.4], [1.2, -3]], 1.4, 0.3),
  kiteWing: plate([[0, 7.5], [1.1, 2.5], [7.5, -3.6], [7.2, -5], [1.6, -3.4], [0.9, -5.2]], 0.45, 0.2),
  podS: fwd(new THREE.CapsuleGeometry(0.85, 6, 4, 10)), podL: fwd(new THREE.CapsuleGeometry(1.15, 10, 4, 10)), fus: fwd(new THREE.CapsuleGeometry(1.05, 7, 4, 10)),
  sph: new THREE.SphereGeometry(1, 16, 12), octa: new THREE.OctahedronGeometry(1),
  turS: new THREE.CylinderGeometry(1.35, 1.75, 1, 12),
  barrelS: fwd(new THREE.CylinderGeometry(0.28, 0.28, 5.2, 8)), collarS: fwd(new THREE.CylinderGeometry(0.44, 0.44, 0.8, 8)),
  barrelL: fwd(new THREE.CylinderGeometry(0.5, 0.62, 13, 10)), collarL: fwd(new THREE.CylinderGeometry(0.85, 0.85, 0.7, 10)), muzzleL: fwd(new THREE.CylinderGeometry(0.56, 0.56, 0.5, 10)),
  relayBody: new THREE.LatheGeometry([[0, -30], [2, -24], [3.5, -14], [7, -8], [9, -2.5], [9.4, -2], [9.4, 2], [9, 2.5], [7, 8], [4, 14], [4.7, 15], [4.7, 16], [3, 18], [2, 26], [0.7, 30], [0, 34]].map(([r, y]) => new THREE.Vector2(r, y)), 28),
  ringHouse: new THREE.TorusGeometry(17, 1.5, 8, 48).rotateX(Math.PI / 2), ringGlow: new THREE.TorusGeometry(18.7, 0.5, 6, 48).rotateX(Math.PI / 2),
  ringSmall: new THREE.TorusGeometry(7.6, 0.7, 6, 28).rotateX(Math.PI / 2), band: new THREE.CylinderGeometry(9.6, 9.6, 1.2, 28, 1, true),
  pad: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  runnerHull: plate([[0, 5.5], [1.3, 2.5], [1.6, -3.5], [1, -4.5]], 0.9, 0.3), howlHull: plate([[0, 5.2], [2.8, 4.2], [3, -5], [2.2, -6]], 1.2, 0.35),
  shrikeWing: plate([[0, 1.5], [6.8, 3.8], [7.1, 2.5], [1.5, -2.2]], 0.35, 0.15), bargeHull: plate([[0, 27], [7, 16], [9, -14], [6, -21]], 4, 1),
  bastionBody: plate([[0, 3.2], [2.6, 2.2], [2.8, -2.6], [1.8, -3.4]], 7, 0.4),
  podXS: fwd(new THREE.CapsuleGeometry(0.5, 4, 4, 8)), barrelStub: fwd(new THREE.CylinderGeometry(0.42, 0.5, 2.8, 8)), mortar: fwd(new THREE.CylinderGeometry(0.9, 1.15, 7, 12)),
  haloRing: new THREE.TorusGeometry(3.6, 0.6, 10, 36).rotateX(Math.PI / 2), arcRing: new THREE.TorusGeometry(19, 2.6, 12, 56).rotateX(Math.PI / 2),
  javWing: plate([[0, 4], [1.2, 3], [7.2, -3.2], [7, -4.6], [1.4, -2.2]], 0.3, 0.12), disc: new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
  dome: new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), tendril: new THREE.CylinderGeometry(0.3, 0.04, 1, 6).translate(0, -0.5, 0),
  spike: new THREE.ConeGeometry(1, 1, 7), rim: new THREE.TorusGeometry(1, 0.07, 6, 28).rotateX(Math.PI / 2),
};
function makeMachine(kind, team) {
  const g = new THREE.Group(), turret = new THREE.Group(), barrel = new THREE.Group(), G = glow[team];
  g.rotation.order = 'YXZ'; g.add(turret); turret.add(barrel);
  let spin = null, pad = null, padSize = 0, pulse = null, elev = null, pulseBase = kind === 'bell' ? 4.2 : 1.25, spinRate = 0.8;
  const rotors = [];
  const sway = [], M = membrane[team];
  const tendril = (parent, x, y, z, len, thick, tip) => {
    const t = new THREE.Group(); t.position.set(x, y, z); parent.add(t); sway.push(t);
    part(t, GEO.tendril, flesh).scale.set(thick, len, thick);
    if (tip) part(t, GEO.sph, G, 0, -len, 0).scale.setScalar(tip);
    return t;
  };
  if (kind === 'skiff') {
    part(g, GEO.skiffHull, hull, 0, 0.2, 0);
    for (const s of [1, -1]) { part(g, GEO.podS, dark, 3.1 * s, -0.55, -0.6); part(g, box(0.5, 0.12, 5.4), G, 3.1 * s, -1.43, -0.6); part(g, box(1.2, 0.5, 0.25), G, 1.3 * s, 0.3, -5.55); }
    part(g, GEO.sph, glass, 0, 0.95, 2.3).scale.set(1.1, 0.5, 1.9);
    turret.position.set(0, 1.3, -1.2); part(turret, GEO.turS, hull2); part(turret, GEO.sph, G, 0, 0.6, -0.5).scale.setScalar(0.28);
    part(barrel, GEO.barrelS, hull2, 0, 0.1, 3.2); part(barrel, GEO.collarS, dark, 0, 0.1, 5.5);
    padSize = 20;
  } else if (kind === 'lancer') {
    part(g, GEO.lancerHull, hull, 0, 0.3, 0);
    for (const s of [1, -1]) {
      part(g, GEO.podL, dark, 4.3 * s, -0.9, 0); part(g, box(0.6, 0.12, 9), G, 4.3 * s, -2.08, 0);
      part(g, box(1.6, 0.6, 2), hull2, 3.5 * s, -0.3, 3); part(g, box(1.6, 0.6, 2), hull2, 3.5 * s, -0.3, -3.4);
    }
    part(g, box(3.4, 0.5, 0.3), G, 0, 0.6, -7.2);
    turret.position.set(0, 2.2, -1); part(turret, GEO.lancerTur, hull2); part(turret, GEO.sph, glass, 0, 0.8, 1.2).scale.set(0.9, 0.4, 1.2);
    part(barrel, GEO.barrelL, hull, 0, 0, 8.5); part(barrel, GEO.collarL, dark, 0, 0, 4); part(barrel, GEO.collarL, dark, 0, 0, 9.5); part(barrel, GEO.muzzleL, G, 0, 0, 15.2);
    padSize = 30;
  } else if (kind === 'kite' || kind === 'javelin') {       // fighter jets
    const A = kind === 'kite' ? hull : ceramic, B = kind === 'kite' ? hull2 : ceramic2;
    part(g, GEO.fus, A, 0, 0.2, 0.5).scale.set(0.8, 0.8, 1.5); part(g, kind === 'kite' ? GEO.kiteWing : GEO.javWing, A, 0, 0, -0.5);
    const nose = part(g, GEO.spike, B, 0, 0.2, 8.6); nose.scale.set(0.8, 4.4, 0.8); nose.rotation.x = Math.PI / 2;
    part(g, GEO.sph, glass, 0, 0.95, 3.2).scale.set(0.6, 0.5, 2.1); part(g, box(5.6, 0.12, 1.8), A, 0, 0.2, -6.2);
    for (const s of [1, -1]) {
      const fin = part(g, box(0.15, 2.7, 2.6), B, 1.25 * s, 1.5, -5.4); fin.rotation.z = -0.3 * s;
      part(g, box(0.9, 0.9, 3.4), B, 1.3 * s, -0.25, 1);
      const burn = part(g, GEO.spike, G, 0.6 * s, 0.2, -7.9); burn.scale.set(0.55, 2.6, 0.55); burn.rotation.x = -Math.PI / 2;
      part(g, box(0.4, 0.15, 1), G, 7 * s, 0.1, -4);
    }
  } else if (kind === 'gyre' || kind === 'gale') {          // helicopters
    const heavy = kind === 'gyre', A = heavy ? hull : rust, B = heavy ? hull2 : wood;
    part(g, GEO.sph, A, 0, 0, 1).scale.set(heavy ? 2 : 1.6, 1.7, 3.3); part(g, GEO.sph, glass, 0, 0.15, 3).scale.set(heavy ? 1.6 : 1.3, 1.25, 1.7);
    part(g, box(0.5, 0.6, 7.4), A, 0, 0.5, -5.2); part(g, box(0.15, 2.5, 1.5), B, 0, 1.6, -8.4); part(g, box(2.6, 0.12, 0.9), B, 0, 0.6, -8.2);
    part(g, new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8), B, 0, 2.1, 0.6); part(g, box(1.4, 0.7, 2.4), B, 0, 1.6, -0.6); part(g, box(0.8, 0.4, 0.2), G, 0, 1.6, -1.85);
    const main = new THREE.Group(); main.position.set(0, 2.85, 0.6); g.add(main); rotors.push({ o: main, ax: 'y', sp: 30 });
    part(main, box(13.5, 0.08, 0.6), dark); part(main, box(0.6, 0.08, 13.5), dark); part(main, GEO.disc, blur).scale.setScalar(6.8);
    const tail = new THREE.Group(); tail.position.set(0.5, 1.6, -8.5); g.add(tail); rotors.push({ o: tail, ax: 'x', sp: 44 });
    part(tail, box(0.06, 2.7, 0.3), dark); part(tail, box(0.06, 0.3, 2.7), dark);
    for (const s of [1, -1]) {
      part(g, box(0.2, 0.2, 5.2), B, 1.6 * s, -2.1, 0.8); part(g, box(0.15, 1.1, 0.15), B, 1.5 * s, -1.6, 2.2); part(g, box(0.15, 1.1, 0.15), B, 1.5 * s, -1.6, -0.4);
      if (heavy) { part(g, box(2.6, 0.2, 1.3), A, 2.6 * s, -0.3, 0.4); part(g, GEO.barrelStub, dark, 3.2 * s, -0.7, 0.8); }
      else part(g, GEO.barrelStub, dark, 1.9 * s, -0.9, 1.4);
      part(g, box(0.25, 0.15, 0.25), G, (heavy ? 3.9 : 1.6) * s, -0.2, 0.4);
    }
    turret.position.set(0, -1.5, 3.2); part(turret, GEO.sph, dark).scale.setScalar(0.7); part(barrel, GEO.barrelS, dark, 0, 0, 1.6).scale.set(1, 1, 0.6);
  } else if (kind === 'drone') {
    const [A, B] = FMAT[FAC[team].id];
    part(g, box(1.3, 0.55, 1.9), A); part(g, GEO.sph, G, 0, 0, 1).scale.setScalar(0.28);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, arm = part(g, box(0.2, 0.12, 2.6), B, Math.sin(a) * 1.3, 0.1, Math.cos(a) * 1.3); arm.rotation.y = a;
      const r = new THREE.Group(); r.position.set(Math.sin(a) * 2.4, 0.4, Math.cos(a) * 2.4); g.add(r); rotors.push({ o: r, ax: 'y', sp: 50 + i * 4 });
      part(r, box(2, 0.04, 0.18), dark); part(r, GEO.disc, blur).scale.setScalar(1.05);
    }
    turret.position.set(0, -0.5, 0.3); part(barrel, GEO.barrelS, dark, 0, 0, 0.8).scale.set(0.7, 0.7, 0.35);
  } else if (KINDS[kind].building) {
    const [A, B] = FMAT[FAC[team].id];
    part(g, new THREE.CylinderGeometry(KINDS[kind].radius, KINDS[kind].radius + 1.5, 2.4, 10), dark, 0, -5, 0);
    if (kind === 'power') {
      for (const s of [1, -1]) { part(g, new THREE.CylinderGeometry(3, 3, 9, 16), A, 4.2 * s, 0.6, -1.5); part(g, GEO.sph, A, 4.2 * s, 5.1, -1.5).scale.set(3, 1.4, 3); part(g, GEO.rim, G, 4.2 * s, 2, -1.5).scale.setScalar(3.08); }
      part(g, new THREE.CylinderGeometry(0.9, 1.3, 14, 10), B, 0, 3, -6); part(g, GEO.rim, G, 0, 9.8, -6).scale.setScalar(1);
      pulse = part(g, GEO.sph, G, 0, -1, 4.2); pulseBase = 2.1; part(g, GEO.rim, B, 0, -1, 4.2).scale.setScalar(3.1);
      for (const s of [1, -1]) part(g, box(0.5, 0.5, 5), B, 2 * s, -3.4, 1.6);
    } else if (kind === 'radar') {
      part(g, new THREE.CylinderGeometry(0.7, 1.5, 13, 8), A, 0, 2, 0); part(g, box(3.4, 2.4, 3.4), B, 0, -2.8, 0);
      spin = new THREE.Group(); spin.position.set(0, 9, 0); g.add(spin); spinRate = 1.6;
      const dish = part(spin, GEO.dome, dishM, 0, 0.6, -1.2); dish.scale.set(5.2, 2.2, 5.2); dish.rotation.x = -Math.PI / 2 - 0.25;
      part(spin, box(0.2, 0.2, 4.6), B, 0, 0.9, 1.4); part(spin, GEO.sph, G, 0, 1.2, 3.7).scale.setScalar(0.5); part(spin, box(1.4, 1.2, 1.4), B);
      part(g, GEO.sph, G, 0, -1.4, 1.8).scale.setScalar(0.4);
    } else {
      part(g, new THREE.CylinderGeometry(3.4, 4.6, 5.4, 10), A, 0, -2.2, 0); part(g, GEO.rim, G, 0, -0.2, 0).scale.setScalar(3.5);
      turret.position.set(0, 1.6, 0); part(turret, GEO.lancerTur, B).scale.setScalar(1.55); part(turret, box(2.2, 1.4, 2), dark, 0, 0.3, -4.2);
      for (const s of [1, -1]) { part(barrel, GEO.barrelL, A, 1.15 * s, 0.2, 7).scale.set(0.9, 0.9, 0.78); part(barrel, GEO.muzzleL, G, 1.15 * s, 0.2, 12.2).scale.setScalar(0.9); }
    }
  } else if (kind === 'runner') {          // Drifters: light frames, rust and canvas, tall fins
    part(g, GEO.runnerHull, rust, 0, 0.2, 0);
    for (const s of [1, -1]) { part(g, GEO.podXS, wood, 2.9 * s, -0.5, -0.4); part(g, box(2.4, 0.22, 0.5), wood, 1.7 * s, -0.2, 1.2); part(g, box(2.4, 0.22, 0.5), wood, 1.7 * s, -0.2, -2); part(g, box(0.35, 0.1, 3.4), G, 2.9 * s, -1.02, -0.4); }
    part(g, box(0.12, 3.4, 2.8), cloth, 0, 2.3, -3.2); part(g, box(0.2, 3.8, 0.2), wood, 0, 2.3, -1.9);
    part(g, GEO.sph, G, 0, 0.75, 4.6).scale.setScalar(0.32); part(g, box(1.6, 0.4, 0.2), G, 0, 0.3, -4.75);
    turret.position.set(0, 1, 0.6); part(turret, box(1.5, 0.8, 1.8), wood); part(barrel, GEO.barrelStub, rust, 0, 0, 1.9);
    padSize = 16;
  } else if (kind === 'shrike') {
    part(g, GEO.fus, rust, 0, 0.2, 1).scale.set(0.85, 0.85, 0.8); part(g, GEO.shrikeWing, rust, 0, 0.1, 0);
    part(g, GEO.sph, glass, 0, 0.85, 2.8).scale.set(0.6, 0.45, 1.5);
    for (const s of [1, -1]) {
      part(g, box(0.4, 0.4, 6.5), wood, 2.3 * s, 0.1, -3.6); part(g, box(0.12, 2, 1.6), cloth, 2.3 * s, 1.2, -6.2);
      part(g, GEO.barrelStub, wood, 4.3 * s, -0.5, 1.2); part(g, box(0.5, 0.5, 0.25), G, 2.3 * s, 0.1, -6.95); part(g, box(0.3, 0.15, 0.9), G, 6.9 * s, 0.1, 3);
    }
    part(g, box(5, 0.14, 1.3), rust, 0, 0.5, -6.3);
  } else if (kind === 'howl') {
    part(g, GEO.howlHull, rust, 0, 0.2, 0); part(g, box(3.6, 1.5, 2.4), wood, 0, 1.5, 3.6); part(g, box(3, 0.7, 0.2), glass, 0, 1.7, 4.85);
    for (const s of [1, -1]) { part(g, GEO.podL, wood, 3.5 * s, -0.8, -0.4).scale.set(0.75, 0.75, 0.85); part(g, box(0.5, 0.1, 7), G, 3.5 * s, -1.62, -0.4); part(g, box(2.6, 0.35, 0.6), wood, 4 * s, -0.6, -4.6).rotation.z = 0.5 * s; }
    part(g, box(2.4, 0.4, 0.25), G, 0, 0.5, -6.2); part(g, box(0.12, 2.6, 2.2), cloth, 0, 2.2, -5);
    turret.position.set(0, 1.3, -1.6); part(turret, GEO.turS, wood).scale.setScalar(1.5);
    part(barrel, GEO.mortar, rust, 0, 0, 3); part(barrel, GEO.muzzleL, G, 0, 0, 6.6).scale.setScalar(1.7);
    elev = -0.85; padSize = 28;
  } else if (kind === 'windhold') {        // a hovering barge under sail
    part(g, GEO.bargeHull, rust, 0, -5, 0); part(g, box(1, 10, 30), wood, 0, -12, -2);
    part(g, box(9, 5.5, 11), wood, 0, 1.2, -9); part(g, box(6, 3.4, 6), rust, 0, 5.6, -9);
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) part(g, box(0.25, 1.2, 1.8), G, 4.6 * s, 1.8, -12 + i * 3);
    [[12, 26, 15], [1, 32, 18], [-8, 22, 12]].forEach(([z, h, w], i) => {
      part(g, new THREE.CylinderGeometry(0.4, 0.6, h, 8), wood, 0, h / 2 - 3, z);
      const sail = new THREE.Group(); sail.position.set(0, h - 4, z); g.add(sail); sway.push(sail);
      part(sail, box(w, h * 0.62, 0.18), cloth, 0, -h * 0.33, 0.6).rotation.y = 0.12 * (i % 2 ? 1 : -1); part(sail, box(w + 1, 0.4, 0.4), wood);
      part(g, GEO.sph, G, 0, h - 2.4, z).scale.setScalar(0.8);
    });
    part(g, GEO.sph, G, 0, -2, 26).scale.setScalar(1.1);
    for (const s of [1, -1]) for (const z of [12, -2, -14]) part(g, box(1.4, 0.4, 4), G, 5 * s, -7.6, z);
    turret.position.set(0, -9, 6); part(turret, GEO.turS, wood).scale.setScalar(2.4); part(barrel, GEO.barrelL, rust, 0, 0, 8);
    const L = new THREE.PointLight(TC[team], 7000, 340, 2); L.position.set(0, -26, 0); g.add(L);
    padSize = 95;
  } else if (kind === 'warden') {          // Concord: pale ceramic shells with lit seams
    part(g, GEO.sph, ceramic).scale.set(2.9, 1.45, 4.4); part(g, GEO.rim, G).scale.set(3.05, 1, 4.6);
    for (const s of [1, -1]) { part(g, GEO.podS, ceramic2, 3.3 * s, -0.5, -0.5).scale.set(0.8, 0.8, 0.75); part(g, box(0.45, 0.1, 4), G, 3.3 * s, -1.22, -0.5); }
    part(g, GEO.sph, glass, 0, 0.9, 2).scale.set(1.2, 0.6, 1.6); part(g, box(1.8, 0.35, 0.2), G, 0, 0.1, -4.3);
    turret.position.set(0, 1.5, -1); part(turret, GEO.sph, ceramic2).scale.set(1.5, 0.75, 1.7);
    for (const s of [1, -1]) { part(barrel, GEO.barrelS, ceramic2, 0.55 * s, 0, 3); part(barrel, GEO.sph, G, 0.55 * s, 0, 5.7).scale.setScalar(0.3); }
    padSize = 19;
  } else if (kind === 'halo') {
    part(g, GEO.haloRing, ceramic); part(g, GEO.rim, G).scale.setScalar(4.25);
    pulse = part(g, GEO.sph, G); pulse.scale.setScalar(1.25);
    for (let i = 0; i < 3; i++) part(g, box(0.3, 0.3, 3.2), ceramic2, Math.sin(i * 2.094) * 2, 0, Math.cos(i * 2.094) * 2).rotation.y = i * 2.094;
    part(g, GEO.spike, G, 0, -1.4, 0).scale.set(0.5, -2, 0.5);
  } else if (kind === 'bastion') {
    part(g, GEO.bastionBody, ceramic, 0, 3, 0); part(g, GEO.rim, G, 0, -0.9, 0).scale.setScalar(4.6);
    for (const s of [1, -1]) { const p = new THREE.Group(); p.position.set(4.8 * s, 3.2, 0); g.add(p); sway.push(p); part(p, box(0.7, 6.4, 5), ceramic2); part(p, box(0.12, 5.4, 0.5), G, -0.42 * s, 0, 0); }
    part(g, box(1.6, 5, 0.2), G, 0, 3, 3.75); part(g, box(2.4, 0.4, 0.2), G, 0, 0.4, -3.9);
    turret.position.set(0, 7.6, 0); part(turret, GEO.sph, ceramic2).scale.set(1.8, 1.3, 1.8); part(barrel, GEO.barrelS, ceramic2, 0, 0, 2.8).scale.set(1.3, 1.3, 1.1); part(barrel, GEO.sph, G, 0, 0, 5.8).scale.setScalar(0.55);
    padSize = 30;
  } else if (kind === 'arc') {             // a ring station around a core
    part(g, GEO.arcRing, ceramic); part(g, GEO.sph, ceramic2).scale.setScalar(6.5); part(g, GEO.band, G).scale.set(0.69, 0.8, 0.69);
    part(g, new THREE.CylinderGeometry(0.55, 0.55, 64, 8), ceramic2); part(g, GEO.octa, G, 0, 34, 0).scale.set(1.3, 3, 1.3); part(g, GEO.octa, G, 0, -34, 0).scale.set(1.3, 3, 1.3);
    spin = new THREE.Group(); g.add(spin); part(spin, GEO.rim, G).scale.setScalar(16);
    for (let i = 0; i < 3; i++) { const s = part(spin, box(12, 0.9, 1.5), ceramic2, Math.cos(i * 2.094) * 11.5, 0, Math.sin(i * 2.094) * 11.5); s.rotation.y = -i * 2.094; }
    part(g, GEO.rim, G, 0, 2.7, 0).scale.setScalar(19); part(g, GEO.rim, G, 0, -2.7, 0).scale.setScalar(19);
    turret.position.set(0, -8, 0); part(barrel, GEO.barrelL, ceramic2, 0, 0, 9); part(barrel, GEO.muzzleL, G, 0, 0, 15.7);
    const L = new THREE.PointLight(TC[team], 7000, 340, 2); L.position.set(0, -26, 0); g.add(L);
    padSize = 95;
  } else if (kind === 'mote') {
    part(g, GEO.sph, flesh).scale.set(2.2, 1.3, 3.8);
    for (let i = 0; i < 3; i++) { const sp = part(g, GEO.spike, flesh, 0, 1.1 - i * 0.15, 1.2 - i * 1.6); sp.scale.set(0.45, 2 - i * 0.3, 0.45); sp.rotation.x = -0.7; }
    for (const s of [1, -1]) { part(g, GEO.sph, G, 0.95 * s, 0.45, 3).scale.setScalar(0.34); part(g, GEO.sph, M, 2.5 * s, 0, -0.2).scale.set(1.9, 0.12, 1.5); }
    tendril(g, 0, 0, -3.4, 5, 0.9, 0.4).rotation.x = -1.35;
    padSize = 15;
  } else if (kind === 'lantern') {
    part(g, GEO.dome, M).scale.set(3.3, 3.6, 3.3); part(g, GEO.rim, flesh).scale.setScalar(3.3);
    pulse = part(g, GEO.sph, G, 0, 1.1, 0); pulse.scale.setScalar(1.25);
    for (let i = 0; i < 6; i++) tendril(g, Math.cos(i * 1.047) * 2.4, 0, Math.sin(i * 1.047) * 2.4, 6 + (i % 3) * 1.6, 0.6, i % 2 ? 0.22 : 0);
  } else if (kind === 'thresher') {
    part(g, GEO.sph, flesh, 0, 0, -0.5).scale.set(4.9, 3.4, 5.2); part(g, GEO.sph, flesh, 0, -0.2, -5.6).scale.set(3.7, 2.6, 4.2);
    for (let i = 0; i < 4; i++) { const sp = part(g, GEO.spike, flesh, 0, 3 - i * 0.25, 1.6 - i * 2.2); sp.scale.set(0.8, 3.4 - i * 0.4, 0.8); sp.rotation.x = -0.6; }
    for (const s of [1, -1]) { part(g, GEO.sph, G, 4.3 * s, 0.3, -0.5).scale.setScalar(1.05); part(g, GEO.sph, G, 3.3 * s, 0.2, -5.4).scale.setScalar(0.8); part(g, GEO.sph, G, 3.6 * s, 0.4, 2.6).scale.setScalar(0.7); }
    tendril(g, 0, 0, -9, 7, 1.6, 0.5).rotation.x = -1.4;
    // the head turns toward the target
    part(turret, GEO.sph, flesh, 0, 0.2, 5.6).scale.set(2.9, 2.2, 3.2);
    for (const s of [1, -1]) {
      const horn = part(turret, GEO.spike, hull2, 2.1 * s, 0, 9.4); horn.scale.set(0.75, 6.5, 0.75); horn.rotation.set(Math.PI / 2, 0, -0.28 * s);
      part(turret, GEO.sph, G, 1.5 * s, 1.3, 7.4).scale.setScalar(0.42);
    }
    part(barrel, GEO.sph, G, 0, -0.2, 8.5).scale.setScalar(0.7);
    padSize = 30;
  } else if (kind === 'bell') {
    part(g, GEO.dome, M, 0, 4, 0).scale.set(17, 15, 17); part(g, GEO.rim, flesh, 0, 4, 0).scale.setScalar(17);
    part(g, GEO.dome, flesh, 0, 2, 0).scale.set(9.5, 11, 9.5); part(g, GEO.rim, flesh, 0, 2, 0).scale.setScalar(9.5);
    pulse = part(g, GEO.sph, G, 0, 1, 0); pulse.scale.setScalar(4.2);
    part(g, GEO.spike, flesh, 0, -9, 0).scale.set(6, -18, 6);
    for (let i = 0; i < 12; i++) tendril(g, Math.cos(i * 0.5236) * 14.5, 4, Math.sin(i * 0.5236) * 14.5, 24 + (i % 4) * 5, 2.2, i % 3 ? 0 : 0.7);
    for (let i = 0; i < 4; i++) tendril(g, Math.cos(i * 1.571 + 0.6) * 5, -6, Math.sin(i * 1.571 + 0.6) * 5, 32, 4, 1.2);
    turret.position.set(0, -8, 0);
    const L = new THREE.PointLight(TC[team], 7000, 340, 2); L.position.set(0, -26, 0); g.add(L);
    padSize = 95;
  } else {
    part(g, GEO.relayBody, hull); part(g, GEO.band, G, 0, 0, 0);
    part(g, GEO.ringSmall, hull2, 0, -13.5, 0); part(g, GEO.ringSmall, hull2, 0, 13, 0);
    part(g, GEO.octa, G, 0, 37, 0).scale.set(1.6, 3.4, 1.6); part(g, GEO.octa, G, 0, -32, 0).scale.set(1.4, 2.6, 1.4);
    spin = new THREE.Group(); g.add(spin); part(spin, GEO.ringHouse, hull2); part(spin, GEO.ringGlow, G);
    for (let i = 0; i < 4; i++) { const s = part(spin, box(8.5, 0.9, 1.3), hull2, Math.cos(i * Math.PI / 2) * 12.8, 0, Math.sin(i * Math.PI / 2) * 12.8); s.rotation.y = -i * Math.PI / 2; }
    turret.position.set(0, -8, 0); part(barrel, GEO.barrelL, hull2, 0, 0, 9); part(barrel, GEO.muzzleL, G, 0, 0, 15.7);
    const L = new THREE.PointLight(TC[team], 7000, 340, 2); L.position.set(0, -26, 0); g.add(L);
    padSize = 95;
  }
  g.traverse(o => { if (o.isMesh && o.material !== G) o.castShadow = o.receiveShadow = true; });
  if (padSize) { pad = new THREE.Mesh(GEO.pad, padMat[team]); pad.scale.setScalar(padSize); pad.renderOrder = 2; scene.add(pad); }
  let lamp = null;
  if (padSize && padSize < 60 && FAC[team].human) { lamp = new THREE.Mesh(GEO.pad, headM); lamp.scale.set(11, 1, 30); lamp.renderOrder = 2; scene.add(lamp); }
  scene.add(g);
  return { g, turret, barrel, spin, pad, lamp, sway, pulse, elev, kind, rotors, pulseBase, spinRate };
}
const headM = new THREE.MeshBasicMaterial({ map: RADIAL, color: 0xfff0d0, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
const meshes = new Map();

// pylons: mast, owner-coloured ring and lamp, and a tall light column to find them from afar
const pylonFx = S.pylons.map(p => {
  const g = new THREE.Group(); g.position.set(p.x, p.y, p.z);
  part(g, new THREE.CylinderGeometry(1.3, 4.6, 58, 8), hull, 0, 29, 0);
  part(g, new THREE.CylinderGeometry(6.5, 8, 3, 8), dark, 0, 1.5, 0);
  for (const y of [14, 28, 42]) part(g, new THREE.CylinderGeometry(3.4 - y * 0.04, 3.6 - y * 0.04, 1.2, 8), hull2, 0, y, 0);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const mat = new THREE.MeshBasicMaterial({ color: NEUTRAL });
  const ring = part(g, new THREE.TorusGeometry(9, 0.8, 6, 32).rotateX(Math.PI / 2), mat, 0, 52, 0);
  part(g, GEO.octa, mat, 0, 62, 0).scale.set(1.6, 3.2, 1.6);
  const beam = part(g, new THREE.CylinderGeometry(1.1, 1.1, 900, 6, 1, true), new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0, 512, 0);
  const lamp = new THREE.PointLight(NEUTRAL, 9000, 300, 2); lamp.position.set(0, 46, 0); g.add(lamp);
  scene.add(g); return { ring, beam, mat, lamp, col: new THREE.Color() };
});

// bolts, blasts and flashes
const BOLTS = 400;
const bolts = new THREE.InstancedMesh(fwd(new THREE.CapsuleGeometry(0.4, 5, 3, 6)), new THREE.MeshBasicMaterial({ fog: false }), BOLTS);
bolts.frustumCulled = false; bolts.count = 0; scene.add(bolts);
const boltCol = TC.map(c => new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.3).multiplyScalar(3.2)), M4 = new THREE.Matrix4();
const Q4 = new THREE.Quaternion(), ZAX = new THREE.Vector3(0, 0, 1), V3 = new THREE.Vector3(), P3 = new THREE.Vector3(), SC = new THREE.Vector3();
bolts.setColorAt(0, boltCol[0]);
const blasts = Array.from({ length: 72 }, () => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  m.visible = false; scene.add(m); return { m, t: 0, life: 1, size: 1 };
});
let blastI = 0;
function blast(x, y, z, size, life, color) {
  const b = blasts[blastI++ % blasts.length];
  b.m.position.set(x, y, z); b.m.material.color.set(color); b.m.visible = true; b.t = 0; b.life = life; b.size = size;
}
const flashes = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffa860, 0, 420, 2); scene.add(l); return l; });
let flashI = 0;
function flash(x, y, z, power) { const l = flashes[flashI++ % flashes.length]; l.position.set(x, y + 4, z); l.intensity = power; }

let composer = null, grade = null;
if (!LOW) {
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.6, 1.0));
  // the finish: a touch of lens fringing at the edges, darkened corners, cool shadows, fine grain
  grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); } void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec3 c; c.r = texture2D(tDiffuse, vUv + d * r2 * 0.014).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - d * r2 * 0.014).b; c *= 1.0 - smoothstep(0.16, 0.72, r2) * 0.62; float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c * vec3(0.9, 1.0, 1.1), c, smoothstep(0.0, 0.45, l)); c += (h(vUv * 900.0) - 0.5) * 0.02 * (1.0 - min(1.0, l)); gl_FragColor = vec4(max(c, 0.0), 1.0); }' });
  composer.addPass(grade);
  composer.addPass(new OutputPass());
}

// ---------- effects ----------
// Two particle clouds (glowing sparks, soft smoke and dust), ground shock rings, shield bubbles and mending beams.
function makeParticles(n, additive) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), size = new Float32Array(n);
  const st = { vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n), life: new Float32Array(n), max: new Float32Array(n), grav: new Float32Array(n), drag: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n), a: new Float32Array(n) };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('pcolor', new THREE.BufferAttribute(col, 4)); geo.setAttribute('psize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 600 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec4 pcolor; attribute float psize; varying vec4 vc; uniform float scale; void main(){ vc = pcolor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = psize * scale / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec4 vc; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float k = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vc.rgb, vc.a * k * k); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = additive ? 4 : 3; scene.add(pts);
  let next = 0;
  return {
    mat,
    // o: x y z, vx vy vz, life, s0 s1 (size at birth and death, metres), r g b a, grav, drag
    emit(o) {
      const i = next; next = (next + 1) % n;
      pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z;
      st.vx[i] = o.vx || 0; st.vy[i] = o.vy || 0; st.vz[i] = o.vz || 0; st.life[i] = st.max[i] = o.life;
      st.grav[i] = o.grav || 0; st.drag[i] = o.drag || 0; st.s0[i] = o.s0; st.s1[i] = o.s1 == null ? o.s0 : o.s1; st.a[i] = o.a == null ? 1 : o.a;
      col[i * 4] = o.r; col[i * 4 + 1] = o.g; col[i * 4 + 2] = o.b;
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (st.life[i] <= 0) { if (size[i]) size[i] = 0; continue; }
        st.life[i] -= dt; const k = 1 - Math.max(0, st.life[i]) / st.max[i], d = Math.exp(-st.drag[i] * dt);
        st.vx[i] *= d; st.vy[i] = st.vy[i] * d - st.grav[i] * dt; st.vz[i] *= d;
        pos[i * 3] += st.vx[i] * dt; pos[i * 3 + 1] += st.vy[i] * dt; pos[i * 3 + 2] += st.vz[i] * dt;
        size[i] = st.life[i] > 0 ? st.s0[i] + (st.s1[i] - st.s0[i]) * k : 0;
        col[i * 4 + 3] = st.a[i] * (1 - k) * Math.min(1, k * 12);
      }
      geo.attributes.position.needsUpdate = geo.attributes.pcolor.needsUpdate = geo.attributes.psize.needsUpdate = true;
    },
  };
}
const sparks = makeParticles(LOW ? 1200 : 3600, true), smoke = makeParticles(LOW ? 600 : 1800, false);
const rnd1 = () => Math.random() * 2 - 1;
const TCOL = TC.map(c => new THREE.Color(c)), HOT = new THREE.Color(0xffb060);
function sparkBurst(x, y, z, count, speed, c, life = 0.8, size = 1.4, grav = 30) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.283, u = Math.random() * 1.4 - 0.4, r = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u))), v = speed * (0.35 + Math.random() * 0.65);
    sparks.emit({ x, y, z, vx: Math.cos(a) * r * v, vy: u * v, vz: Math.sin(a) * r * v, life: life * (0.5 + Math.random() * 0.7), s0: size, s1: 0.1, r: c.r * 2.4, g: c.g * 2.4, b: c.b * 2.4, grav, drag: 0.9 });
  }
}
function smokePuff(x, y, z, count, spread, size, shade = 0.05, life = 2.2, rise = 5, alpha = 0.5) {
  for (let i = 0; i < count; i++)
    smoke.emit({ x: x + rnd1() * spread, y: y + Math.random() * spread * 0.6, z: z + rnd1() * spread, vx: rnd1() * spread * 0.7, vy: rise * (0.5 + Math.random()), vz: rnd1() * spread * 0.7,
      life: life * (0.6 + Math.random() * 0.7), s0: size * 0.5, s1: size * (1.6 + Math.random()), r: shade, g: shade, b: shade * 1.15, a: alpha, drag: 0.8 });
}
// shock rings lie on the ground and spread
const rings = Array.from({ length: 20 }, () => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  m.visible = false; m.renderOrder = 2; scene.add(m); return { m, t: 0, life: 1, size: 1 };
});
let ringI = 0;
function ring(x, y, z, size, life, color, bright = 1.6) {
  const r = rings[ringI++ % rings.length];
  r.m.position.set(x, y, z); r.m.material.color.set(color).multiplyScalar(bright); r.m.visible = true; r.t = 0; r.life = life; r.size = size;
}
// shield bubbles flare where a Concord shield takes a hit
const bubbles = Array.from({ length: 14 }, () => {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true, fog: false }));
  m.visible = false; scene.add(m); return { m, t: 1, id: 0 };
});
let bubbleI = 0;
function bubble(e) {
  let b = bubbles.find(q => q.id === e.id && q.m.visible) || bubbles[bubbleI++ % bubbles.length];
  b.id = e.id; b.t = 0; b.m.visible = true; b.m.scale.setScalar(e.r * (e.r > 10 ? 1.9 : 1.7)); b.m.material.color.set(TC[e.team]).multiplyScalar(e.down ? 3 : 1.5); b.m.position.set(e.x, e.y, e.z);
}
// mending beams from a Halo to what it repairs
const BEAMS = 24, beamPos = new Float32Array(BEAMS * 6);
const beamGeo = new THREE.BufferGeometry(); beamGeo.setAttribute('position', new THREE.BufferAttribute(beamPos, 3));
const beamLines = new THREE.LineSegments(beamGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(1.2, 2.6, 2.0), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
beamLines.frustumCulled = false; scene.add(beamLines);
// where a lobbed shell will land, shown while you drive the gun
const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(TC[0]).multiplyScalar(2), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
aimRing.visible = false; aimRing.renderOrder = 2; scene.add(aimRing);
let shake = 0, hurt = 0;
const camDist = (x, y, z) => Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);

function fxExplosion(e) {
  const big = e.big, c = e.burst ? TCOL[e.team] : HOT, gy = sim.ground(e.x, e.z);
  sparkBurst(e.x, e.y, e.z, big ? 260 : e.burst ? 70 : 42, big ? 95 : 42, c, big ? 2.4 : 1.1, big ? 3.2 : 1.6);
  sparkBurst(e.x, e.y, e.z, big ? 90 : 16, big ? 40 : 18, TCOL[e.team], big ? 2.8 : 1.3, big ? 2.4 : 1.2, 12);
  smokePuff(e.x, e.y, e.z, big ? 60 : 12, big ? 16 : 4, big ? 26 : 9, 0.035, big ? 5 : 2.6, big ? 9 : 5, 0.6);
  ring(e.x, Math.max(gy, WATER) + 1, e.z, big ? 190 : e.burst ? 60 : 34, big ? 1.6 : 0.6, e.burst ? TC[e.team] : 0xffc890);
  if (e.y - gy < 14) smokePuff(e.x, gy + 1, e.z, big ? 30 : 8, big ? 20 : 6, big ? 18 : 7, 0.16, 2.4, 2, 0.35);
  shake = Math.max(shake, (big ? 3.5 : 1.1) * clamp(1 - camDist(e.x, e.y, e.z) / (big ? 1400 : 320), 0, 1));
}
function fxHit(e) {
  if (camDist(e.x, e.y, e.z) > 900) return;
  if (e.wet) {
    for (let i = 0; i < (e.splash ? 26 : 7); i++) sparks.emit({ x: e.x + rnd1() * 2, y: WATER + 0.5, z: e.z + rnd1() * 2, vx: rnd1() * 7, vy: 14 + Math.random() * (e.splash ? 30 : 14), vz: rnd1() * 7, life: 0.9, s0: 1.2, s1: 0.2, r: 0.5, g: 0.7, b: 0.8, grav: 38, drag: 0.4 });
    ring(e.x, WATER + 0.4, e.z, e.splash ? 22 : 7, 0.8, 0x7fb8c8, 0.7);
  } else if (e.dirt) {
    smokePuff(e.x, e.y + 0.5, e.z, e.splash ? 10 : 2, e.splash ? 5 : 1, e.splash ? 9 : 3.5, 0.17, 1.5, 4, 0.4);
    sparkBurst(e.x, e.y + 0.5, e.z, e.splash ? 22 : 4, e.splash ? 30 : 14, HOT, 0.6, 1);
  } else sparkBurst(e.x, e.y, e.z, e.big ? 16 : 6, e.big ? 30 : 18, HOT, 0.5, 1.1);
  if (e.splash) { ring(e.x, Math.max(sim.ground(e.x, e.z), WATER) + 0.8, e.z, e.splash * 1.3, 0.5, 0xffc890); flash(e.x, e.y, e.z, 60000); shake = Math.max(shake, 0.8 * clamp(1 - camDist(e.x, e.y, e.z) / 260, 0, 1)); }
}
function fxSpawn(e) {
  const c = TCOL[e.team], gy = sim.ground(e.x, e.z);
  for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, r = 3 + Math.random() * 7; sparks.emit({ x: e.x + Math.cos(a) * r, y: gy + Math.random() * 3, z: e.z + Math.sin(a) * r, vx: -Math.cos(a) * 2, vy: 10 + Math.random() * 22, vz: -Math.sin(a) * 2, life: 0.9 + Math.random() * 0.6, s0: 1.3, s1: 0.1, r: c.r * 2.2, g: c.g * 2.2, b: c.b * 2.2, drag: 0.6 }); }
  ring(e.x, gy + 0.8, e.z, 22, 0.7, TC[e.team]);
}
function fxCapture(p, owner) {
  const c = owner < 0 ? new THREE.Color(NEUTRAL) : TCOL[owner];
  ring(p.x, p.y + 0.8, p.z, sim.CAP_R, 1.3, owner < 0 ? NEUTRAL : TC[owner]); ring(p.x, p.y + 0.8, p.z, sim.CAP_R * 0.5, 0.9, owner < 0 ? NEUTRAL : TC[owner]);
  for (let i = 0; i < 120; i++) { const a = Math.random() * 6.283, r = 2 + Math.random() * 5; sparks.emit({ x: p.x + Math.cos(a) * r, y: p.y + Math.random() * 56, z: p.z + Math.sin(a) * r, vx: Math.cos(a) * 16, vy: 6 + Math.random() * 26, vz: Math.sin(a) * 16, life: 1.2 + Math.random(), s0: 1.5, s1: 0.1, r: c.r * 2.2, g: c.g * 2.2, b: c.b * 2.2, drag: 1.2 }); }
}
// trails, dust, engine glow and other effects that follow the units every frame
let fxAcc = 0;
function fxFrame(dt, now) {
  fxAcc += dt; const tick = fxAcc > 0.05; if (tick) fxAcc = 0;
  const cur = me(); let nb = 0;
  for (const e of S.ents) {
    const K = KINDS[e.kind], m = meshes.get(e.id); if (!m) continue;
    const d = camDist(e.x, e.y, e.z), c = TCOL[e.team], v = Math.hypot(e.dx || 0, e.dz || 0);
    if (m.born == null) m.born = now;
    const grow = clamp((now - m.born) / 550, 0, 1); m.g.scale.setScalar(K.base ? 1 : K.building ? 1 : 0.25 + 0.75 * grow * (2 - grow));
    if (K.heal && e.healing) for (const id of e.healing) {
      const o = sim.byId(id); if (!o || nb >= BEAMS) continue;
      beamPos.set([e.x, e.y - 1, e.z, o.x, o.y + 1, o.z], nb * 6); nb++;
      if (tick) sparks.emit({ x: o.x + rnd1() * 3, y: o.y + 1, z: o.z + rnd1() * 3, vy: 7, life: 0.7, s0: 1.1, s1: 0.1, r: 0.6, g: 2.2, b: 1.6 });
    }
    if (!tick || d > 700) continue;
    const bx = -Math.sin(e.yaw), bz = -Math.cos(e.yaw);
    if (K.base) {
      for (let i = 0; i < 2; i++) sparks.emit({ x: e.x + rnd1() * 5, y: e.y - 24, z: e.z + rnd1() * 5, vx: rnd1() * 2, vy: -14 - Math.random() * 12, vz: rnd1() * 2, life: 1, s0: 2.2, s1: 0.2, r: c.r * 1.6, g: c.g * 1.6, b: c.b * 1.6 });
      if (e.hp < K.hp * 0.5) smokePuff(e.x + rnd1() * 6, e.y + rnd1() * 10, e.z + rnd1() * 6, 1, 2, 9, 0.03, 3, 8, 0.5);
    } else if (K.building) {
      if (K.income && Math.random() < 0.5) sparks.emit({ x: e.x, y: e.y + 9.8, z: e.z - 6, vx: rnd1() * 1.5, vy: 8 + Math.random() * 6, vz: rnd1() * 1.5, life: 1.4, s0: 1.4, s1: 0.1, r: c.r * 2, g: c.g * 2, b: c.b * 2 });
    } else if (K.air && !K.heli) {
      sparks.emit({ x: e.x + bx * K.radius, y: e.y + 0.3, z: e.z + bz * K.radius, vx: bx * 6, vz: bz * 6, life: 0.45, s0: K.burst || K.heal ? 1.6 : 2.2, s1: 0.2, r: c.r * 2, g: c.g * 2, b: c.b * 2 });
    } else if (v > 8 && !K.air) {
      const gy = sim.ground(e.x, e.z), wet = gy <= WATER + 0.01;
      if (wet) sparks.emit({ x: e.x + bx * 3 + rnd1() * 2, y: WATER + 0.4, z: e.z + bz * 3 + rnd1() * 2, vx: bx * 4 + rnd1() * 3, vy: 5 + Math.random() * 6, vz: bz * 4 + rnd1() * 3, life: 0.7, s0: 1, s1: 0.2, r: 0.4, g: 0.6, b: 0.7, grav: 24 });
      else smoke.emit({ x: e.x + bx * K.radius * 0.7 + rnd1() * 2, y: gy + 0.6, z: e.z + bz * K.radius * 0.7 + rnd1() * 2, vx: bx * 3 + rnd1() * 2, vy: 1.5 + Math.random() * 2, vz: bz * 3 + rnd1() * 2, life: 1.3, s0: 2, s1: 5 + K.radius * 0.6, r: 0.2, g: 0.19, b: 0.2, a: 0.22, drag: 1 });
    }
    if (e.hp < K.hp * 0.35 && !K.base) smokePuff(e.x, e.y + 1, e.z, 1, 1, 4, 0.03, 1.6, 6, 0.5);
  }
  beamGeo.setDrawRange(0, nb * 2); beamGeo.attributes.position.needsUpdate = true;
  if (tick) {
    for (const p of S.proj) {
      if (camDist(p.x, p.y, p.z) > 800) continue;
      if (p.g) { smoke.emit({ x: p.x, y: p.y, z: p.z, life: 1.1, s0: 1.6, s1: 4.5, r: 0.1, g: 0.09, b: 0.09, a: 0.4, vy: 1 }); sparks.emit({ x: p.x, y: p.y, z: p.z, life: 0.3, s0: 2.6, s1: 0.4, r: 2.4, g: 1.3, b: 0.5 }); }
      else if (p.big) sparks.emit({ x: p.x, y: p.y, z: p.z, life: 0.28, s0: 1.8, s1: 0.2, r: TCOL[p.team].r * 2, g: TCOL[p.team].g * 2, b: TCOL[p.team].b * 2 });
    }
    for (const p of S.pylons) {
      if (p.owner < 0 || camDist(p.x, p.y, p.z) > 900) continue;
      const a = Math.random() * 6.283, c = TCOL[p.owner];
      sparks.emit({ x: p.x + Math.cos(a) * 7, y: p.y + 2, z: p.z + Math.sin(a) * 7, vx: -Math.cos(a) * 1.5, vy: 16 + Math.random() * 10, vz: -Math.sin(a) * 1.5, life: 2.6, s0: 1.2, s1: 0.1, r: c.r * 2, g: c.g * 2, b: c.b * 2 });
    }
  }
  sparks.update(dt); smoke.update(dt);
  for (const r of rings) { if (!r.m.visible) continue; r.t += dt; const k = r.t / r.life; if (k >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(r.size * (0.1 + 0.9 * Math.sqrt(k))); r.m.material.opacity = (1 - k) ** 1.6; }
  for (const b of bubbles) { if (!b.m.visible) continue; b.t += dt * 2.6; if (b.t >= 1) { b.m.visible = false; continue; } const o = sim.byId(b.id); if (o) b.m.position.set(o.x, o.y, o.z); b.m.rotation.y += dt; b.m.material.opacity = 0.55 * (1 - b.t); }
  const lob = aim && !mapOpen && (mode === 'unit' ? KINDS[cur.kind].lob : pending && pending !== 'attack');
  aimRing.visible = !!lob;
  if (lob) { const s = (mode === 'unit' ? KINDS[cur.kind].splash : pending === 'missile' ? MISSILE.splash : KINDS[pending].radius * 1.5) * (1 + Math.sin(now * 0.006) * 0.06); aimRing.scale.setScalar(s); aimRing.position.set(aim.x, Math.max(sim.ground(aim.x, aim.z), WATER) + 0.7, aim.z); }
  if (mode === 'unit' && cur.hitT > 0.2) hurt = 1;
  hurt = Math.max(0, hurt - dt * 1.8); shake = Math.max(0, shake - dt * 3.2);
  $('#hurt').style.opacity = hurt * 0.75;
}

// ---------- world dressing ----------
// Things that make the flats feel inhabited: glowing reeds on the shore, crystals, stones, rim spires, flying creatures,
// clouds, an aurora, a ringed planet, wrecks and scorch marks. None of it affects the rules.
const lifeRnd = (s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(991 + (+(Q.get('seed') || MI.seed)));
const clearOfSites = (x, z, r) => sim.relays.every(b => Math.hypot(b.home.x - x, b.home.z - z) > r + 90) && S.pylons.every(p => Math.hypot(p.x - x, p.z - z) > r);
const uTime = { value: 0 };
function scatter(mesh, count, pick, each) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(); let n = 0;
  for (let tries = 0; tries < count * 30 && n < count; tries++) {
    const x = (lifeRnd() * 2 - 1) * (WORLD + 250), z = (lifeRnd() * 2 - 1) * (WORLD + 250), h = sim.height(x, z);
    if (!pick(x, z, h)) continue;
    e.set(0, lifeRnd() * 6.283, 0); sc.set(1, 1, 1); p.set(x, h, z); col.setRGB(1, 1, 1);
    each(p, e, sc, col, x, z, h); q.setFromEuler(e); m.compose(p, q, sc); mesh.setMatrixAt(n, m); mesh.setColorAt(n, col); n++;
  }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
const inside = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < WORLD - 60;
{
  const K = LOW ? 0.4 : 1;
  // low stones everywhere on dry ground; small enough for hover units to pass over
  const stones = scatter(new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x5b5860, roughness: 0.95, metalness: 0.05, flatShading: true }), 1400 * K), 1400 * K,
    (x, z, h) => h > WATER + 1.5 && clearOfSites(x, z, 30), (p, e, sc) => { const s = 0.4 + lifeRnd() ** 2 * 2.2; sc.set(s * (0.7 + lifeRnd() * 0.8), s * 0.55, s * (0.7 + lifeRnd() * 0.8)); e.x = lifeRnd() * 0.6; e.z = lifeRnd() * 0.6; p.y += s * 0.15; });
  stones.castShadow = stones.receiveShadow = true;
  // salt crystals that glow faintly, in two colours
  scatter(new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ fog: true }), 420 * K), 420 * K,
    (x, z, h) => h > WATER + 3 && clearOfSites(x, z, 40), (p, e, sc, col) => { const s = 0.35 + lifeRnd() * 0.7; sc.set(s * 0.5, s * (1.6 + lifeRnd() * 2), s * 0.5); e.x = (lifeRnd() - 0.5) * 0.9; e.z = (lifeRnd() - 0.5) * 0.9; p.y += s; if (lifeRnd() < 0.55) col.setRGB(0.35, 1.5, 1.7); else col.setRGB(1.3, 0.5, 1.8); col.multiplyScalar(0.5 + lifeRnd() * 0.9); });
  // reeds along the shore, lit at the tips, swaying in the wind
  const reedMat = new THREE.MeshBasicMaterial({ fog: true });
  reedMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float sw = sin(uTime * 1.6 + instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27); transformed.x += sw * 0.28 * position.y * position.y; transformed.z += cos(uTime * 1.1 + instanceMatrix[3].x * 0.2) * 0.16 * position.y * position.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.06 + 1.5 * smoothstep(0.35, 1.0, vReedY);').replace('void main() {', 'varying float vReedY;\nvoid main() {');
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vReedY;\nvoid main() {\n vReedY = position.y;');
  };
  scatter(new THREE.InstancedMesh(new THREE.ConeGeometry(0.13, 1, 4).translate(0, 0.5, 0), reedMat, 5200 * K), 5200 * K,
    (x, z, h) => h > WATER - 1.2 && h < WATER + 4.5 && inside(x, z), (p, e, sc, col) => { sc.set(1, 1.6 + lifeRnd() * 3.2, 1); p.y = Math.max(p.y, WATER) - 0.1; e.x = (lifeRnd() - 0.5) * 0.3; e.z = (lifeRnd() - 0.5) * 0.3; col.setRGB(0.25, 1.4, 1.0).multiplyScalar(0.5 + lifeRnd()); if (lifeRnd() < 0.12) col.setRGB(1.6, 0.9, 0.3); });
  // basalt spires and old pylons out on the rim hills, beyond where units can go: a skyline
  const spires = scatter(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 1.25, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x35333c, roughness: 0.9, flatShading: true }), 300 * K), 300 * K,
    (x, z) => !inside(x, z) && Math.max(Math.abs(x), Math.abs(z)) < WORLD + 230, (p, e, sc) => { const s = 2 + lifeRnd() * 5; sc.set(s, 14 + lifeRnd() ** 2 * 60, s); e.x = (lifeRnd() - 0.5) * 0.25; e.z = (lifeRnd() - 0.5) * 0.25; p.y -= 3; });
  spires.castShadow = true;
  scatter(new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ fog: true }), 90 * K), 90 * K,
    (x, z) => !inside(x, z) && Math.max(Math.abs(x), Math.abs(z)) < WORLD + 200, (p, e, sc, col) => { const s = 1.5 + lifeRnd() * 3; sc.set(s * 0.5, s * 3, s * 0.5); p.y += s * 2; col.setRGB(0.3, 1.3, 1.6).multiplyScalar(0.6 + lifeRnd()); });
}
// the faint ring on the ground that shows how close you must be to hold a pylon
const capRings = S.pylons.map(p => {
  const m = new THREE.Mesh(new THREE.RingGeometry(sim.CAP_R - 0.7, sim.CAP_R, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(p.x, p.y + 1.2, p.z); m.renderOrder = 2; scene.add(m); return m;
});

// sky: slow clouds, an aurora, a ringed planet
const cloudTex = (() => {
  const n = 256, N = noiseMaps(n, 4), d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const v = N.H[i] / N.tot, a = clamp((v - 0.5) * 4.5, 0, 1); d.set([255, 255, 255, a * a * 255], i * 4); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.repeat.set(3, 3); t.needsUpdate = true; return t;
})();
const clouds = new THREE.Mesh(new THREE.PlaneGeometry(22000, 22000).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: cloudTex, color: 0x39456e, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
clouds.position.y = 1300; clouds.renderOrder = -1; skyGroup.add(clouds);
const aurora = (() => {
  const seg = 80, pos = [], uv = [], idx = [], a0 = Math.atan2(EMBER.z, EMBER.x) + Math.PI - 1.0;
  for (let i = 0; i <= seg; i++) { const t = i / seg, a = a0 + t * 2.0, r = 4300 + Math.sin(t * 9) * 260; for (const y of [520, 1900]) { pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(t, y > 600 ? 1 : 0); } }
  for (let i = 0; i < seg; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float w = (sin(vUv.x * 46.0 + uTime * 0.5) * 0.5 + 0.5) * (sin(vUv.x * 15.0 - uTime * 0.23) * 0.5 + 0.5); w = 0.2 + 0.8 * w; float v = smoothstep(0.0, 0.12, vUv.y) * pow(1.0 - vUv.y, 2.2); float e = sin(3.14159 * vUv.x); vec3 c = mix(vec3(0.15, 1.0, 0.7), vec3(0.6, 0.25, 1.0), vUv.y * 1.4); gl_FragColor = vec4(c * 0.9, v * w * e * 0.55); }' }));
  m.renderOrder = -1; m.frustumCulled = false; skyGroup.add(m); return m;
})();
{
  const d = new THREE.Vector3(-0.78, 0.2, -0.59).normalize(), planet = new THREE.Mesh(new THREE.SphereGeometry(430, 48, 32), new THREE.ShaderMaterial({ uniforms: { L: { value: EMBER.clone().setY(-0.25).normalize() } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 L; varying vec3 vN; void main(){ float d = max(0.0, dot(normalize(vN), L)); float band = 0.72 + 0.28 * sin(vN.y * 26.0 + sin(vN.y * 7.0) * 2.0); vec3 c = mix(vec3(0.75, 0.42, 0.3), vec3(0.95, 0.8, 0.6), band) * (0.015 + pow(d, 0.8) * 0.9); gl_FragColor = vec4(c, 1.0); }' }));
  planet.position.copy(d).multiplyScalar(4500); planet.renderOrder = -1.5; skyGroup.add(planet);
  const pr = new THREE.Mesh(new THREE.RingGeometry(560, 860, 96), new THREE.MeshBasicMaterial({ color: 0x9a7f6c, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  pr.position.copy(planet.position); pr.rotation.set(1.25, 0.35, 0); pr.renderOrder = -1.4; skyGroup.add(pr);
}

// flying creatures: small glowing gliders that circle over the brine in loose flocks
const GLIDERS = LOW ? 18 : 54;
const gliderGeo = plate([[0, 1.6], [0.35, 0.3], [2.6, -0.9], [0.5, -0.5], [0.25, -1.5]], 0.08, 0.04);
const gliders = new THREE.InstancedMesh(gliderGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.5, 1.3), fog: true }), GLIDERS);
gliders.frustumCulled = false; scene.add(gliders);
const flocks = [0, 1, 2].map(() => { let x = 0, z = 0; for (let i = 0; i < 60; i++) { x = (lifeRnd() * 2 - 1) * 900; z = (lifeRnd() * 2 - 1) * 900; if (sim.height(x, z) < WATER) break; } return { x, z }; });
const gl8 = Array.from({ length: GLIDERS }, (_, i) => ({ f: flocks[i % 3], r: 25 + lifeRnd() * 70, a: lifeRnd() * 6.283, sp: (0.25 + lifeRnd() * 0.3) * (lifeRnd() < 0.5 ? 1 : -1), y: 9 + lifeRnd() * 26, ph: lifeRnd() * 6.283 }));
const GM = new THREE.Matrix4(), GQ = new THREE.Quaternion(), GE = new THREE.Euler(0, 0, 0, 'YXZ'), GP = new THREE.Vector3(), GS = new THREE.Vector3();

// wrecks burn where a machine went down; scorch marks stay
const scorchMat = new THREE.MeshBasicMaterial({ map: RADIAL, color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false });
const scorches = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(GEO.pad, scorchMat); m.visible = false; m.renderOrder = 1; scene.add(m); return m; });
const wreckMat = new THREE.MeshStandardMaterial({ color: 0x0c0b0d, roughness: 0.8, metalness: 0.4, flatShading: true });
const wrecks = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), wreckMat); m.visible = false; m.castShadow = true; scene.add(m); return { m, t: 0, r: 1 }; });
let scorchI = 0, wreckI = 0;
function scorch(x, z, size) { const gy = sim.height(x, z); if (gy < WATER + 0.3) return; const m = scorches[scorchI++ % scorches.length]; m.position.set(x, gy + 0.35, z); m.scale.setScalar(size); m.visible = true; }
function wreck(e) {
  const gy = sim.height(e.x, e.z); scorch(e.x, e.z, KINDS[e.kind].radius * 5);
  if (gy < WATER + 0.3 || KINDS[e.kind].burst || KINDS[e.kind].radius < 3) return;
  const w = wrecks[wreckI++ % wrecks.length], r = KINDS[e.kind].radius;
  w.m.position.set(e.x, gy + r * 0.2, e.z); w.m.scale.set(r * 0.9, r * 0.38, r * 1.2); w.m.rotation.set(lifeRnd() * 0.5, lifeRnd() * 6.283, lifeRnd() * 0.5); w.m.visible = true; w.t = 26; w.r = r;
}
let lifeAcc = 0, starT = 6;
function lifeFrame(dt, now) {
  uTime.value = now * 0.001;
  cloudTex.offset.x += dt * 0.0016; cloudTex.offset.y += dt * 0.0007;
  const cp = camera.position;
  for (let i = 0; i < GLIDERS; i++) {
    const b = gl8[i]; b.a += b.sp * dt;
    const x = b.f.x + Math.cos(b.a) * b.r, z = b.f.z + Math.sin(b.a) * b.r * 0.8, flap = Math.sin(now * 0.009 + b.ph);
    GE.set(0, -b.a + (b.sp > 0 ? 0 : Math.PI), (b.sp > 0 ? -0.35 : 0.35) + flap * 0.12); GQ.setFromEuler(GE);
    GM.compose(GP.set(x, Math.max(sim.ground(x, z), WATER) + b.y + Math.sin(b.a * 3 + b.ph) * 3, z), GQ, GS.set(1 + flap * 0.18, 1, 1)); gliders.setMatrixAt(i, GM);
  }
  gliders.instanceMatrix.needsUpdate = true;
  S.pylons.forEach((p, i) => { capRings[i].material.color.set(p.owner < 0 ? NEUTRAL : TCSS[p.owner]); capRings[i].material.opacity = 0.22 + 0.2 * Math.abs(p.p) + (Math.abs(p.p) < 1 && p.p ? 0.2 * Math.sin(now * 0.008) : 0); });
  for (const w of wrecks) {
    if (!w.m.visible) continue;
    w.t -= dt; if (w.t <= 0) { w.m.visible = false; continue; }
    if (w.t < 3) w.m.position.y -= dt * w.r * 0.25;
    if (Math.random() < dt * 14 && camDist(w.m.position.x, w.m.position.y, w.m.position.z) < 600) {
      const k = Math.min(1, w.t / 12), px = w.m.position.x + rnd1() * w.r * 0.6, pz = w.m.position.z + rnd1() * w.r * 0.6;
      if (k > 0.25) sparks.emit({ x: px, y: w.m.position.y + w.r * 0.3, z: pz, vx: rnd1() * 1.5, vy: 5 + Math.random() * 7, vz: rnd1() * 1.5, life: 0.7, s0: w.r * 0.55 * k, s1: 0.2, r: 2.6, g: 1.1 + Math.random() * 0.6, b: 0.25 });
      smoke.emit({ x: px, y: w.m.position.y + w.r * 0.5, z: pz, vx: 2 + rnd1(), vy: 6 + Math.random() * 4, vz: 0.6 + rnd1(), life: 3.2, s0: w.r * 0.5, s1: w.r * 2.2, r: 0.03, g: 0.03, b: 0.035, a: 0.5 * k + 0.1, drag: 0.3 });
    }
  }
  lifeAcc += dt; if (lifeAcc < 0.06) return; lifeAcc = 0;
  // salt drifting on the wind around the camera, mist in the hollows, rings on the brine
  for (let i = 0; i < (LOW ? 1 : 3); i++) sparks.emit({ x: cp.x + rnd1() * 90, y: cp.y + rnd1() * 30 - 4, z: cp.z + rnd1() * 90, vx: 7 + rnd1() * 2, vy: rnd1() * 0.8, vz: 2.5 + rnd1() * 2, life: 4, s0: 0.45, s1: 0.45, r: 0.5, g: 0.55, b: 0.62, a: 0.7 });
  if (!LOW) { const x = cp.x + rnd1() * 330, z = cp.z + rnd1() * 330, h = sim.height(x, z); if (h < WATER + 14) smoke.emit({ x, y: Math.max(h, WATER) + 2 + Math.random() * 4, z, vx: 2.4 + rnd1(), vy: 0.15, vz: 0.8 + rnd1(), life: 9, s0: 26, s1: 60, r: 0.22, g: 0.25, b: 0.34, a: 0.075, drag: 0 }); }
  if (Math.random() < 0.12) { const x = cp.x + rnd1() * 280, z = cp.z + rnd1() * 280; if (sim.height(x, z) < WATER - 0.5) ring(x, WATER + 0.3, z, 3 + Math.random() * 5, 1.6, 0x5f98a8, 0.5); }
  if ((starT -= 0.06) < 0) {             // a shooting star
    starT = 7 + Math.random() * 14;
    const a = Math.random() * 6.283, el = 0.35 + Math.random() * 0.4, R0 = 3000, x = cp.x + Math.cos(a) * Math.cos(el) * R0, y = cp.y + Math.sin(el) * R0, z = cp.z + Math.sin(a) * Math.cos(el) * R0, da = a + 1.9, vx = Math.cos(da) * 900, vz = Math.sin(da) * 900;
    for (let i = 0; i < 26; i++) sparks.emit({ x: x + vx * i * 0.012, y: y - 260 * i * 0.012, z: z + vz * i * 0.012, vx, vy: -260, vz, life: 0.25 + i * 0.022, s0: 26, s1: 3, r: 1.6, g: 1.8, b: 2.2 });
  }
}

// ---------- sound ----------
// Everything is synthesized: no sound files. Sounds are placed left/right and faded by distance from the camera,
// and a little of each goes through a long echo so the flats sound open.
let ac = null, muted = false, master = null, wet = null, noiseBuf = null, lastShotAt = 0, shotBudget = 0;
function audioStart() {
  if (ac) return;
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (err) { return; }
  master = ac.createGain(); master.gain.value = 0.9;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; master.connect(comp).connect(ac.destination);
  const n = ac.sampleRate * 2.6, imp = ac.createBuffer(2, n, ac.sampleRate);          // the echo: decaying noise
  for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
  const conv = ac.createConvolver(); conv.buffer = imp; wet = ac.createGain(); wet.gain.value = 0.32; wet.connect(conv).connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  // wind over the flats, always on, slowly rising and falling
  const w = ac.createBufferSource(); w.buffer = noiseBuf; w.loop = true; const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.6;
  const wg = ac.createGain(); wg.gain.value = 0.05; const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.03; lfo.connect(lg).connect(wg.gain);
  const lfo2 = ac.createOscillator(), lg2 = ac.createGain(); lfo2.frequency.value = 0.07; lg2.gain.value = 160; lfo2.connect(lg2).connect(wf.frequency);
  w.connect(wf).connect(wg).connect(master); w.start(); lfo.start(); lfo2.start();
  engineStart();
}
// where a sound sits: loudness by distance, left/right by where it is on screen
const camRight = new THREE.Vector3();
function locate(p, reach = 650) {
  if (!p) return { v: 1, pan: 0 };
  const dx = p.x - camera.position.x, dy = (p.y || 0) - camera.position.y, dz = p.z - camera.position.z, d = Math.hypot(dx, dy, dz) || 1;
  camRight.setFromMatrixColumn(camera.matrixWorld, 0);
  return { v: clamp(1 - d / reach, 0, 1) ** 2, pan: clamp((dx * camRight.x + dz * camRight.z) / d, -1, 1) * 0.8 };
}
function out(node, pan, echo = 0.5) {     // node -> stereo position -> master, with a share to the echo
  const p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (p.pan) p.pan.value = pan;
  node.connect(p); p.connect(master); if (echo) { const s = ac.createGain(); s.gain.value = echo; p.connect(s).connect(wet); }
}
function osc(type, f0, f1, dur, vol, pan = 0, echo = 0.4, delay = 0) {
  if (!ac || muted || vol < 0.003) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  o.connect(g); out(g, pan, echo); o.start(t); o.stop(t + dur + 0.02);
}
function noise(type, f0, f1, dur, vol, pan = 0, echo = 0.5, q = 0.8, delay = 0) {
  if (!ac || muted || vol < 0.003) return;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + delay;
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  s.connect(f).connect(g); out(g, pan, echo); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
// the two old helpers, kept for the small interface sounds
function tone(freq, dur, type, vol, slide = 0.5) { osc(type, freq, freq * slide, dur, vol, 0, 0.15); }
function thud(vol, dur) { noise('lowpass', 700, 120, dur, vol, 0, 0.6); }
const near = e => locate(e).v;

const GUN = { lancer: 'cannon', howl: 'mortar', shrike: 'rocket', gale: 'rocket', runner: 'cannon', skiff: 'auto', kite: 'auto', gyre: 'chain', gun: 'chain', drone: 'pop', relay: 'auto', windhold: 'cannon',
  warden: 'beam', bastion: 'beam', javelin: 'beam', arc: 'beam', mote: 'spit', thresher: 'spit', bell: 'spit' };
function sfxShot(e) {
  if (!ac || muted) return;
  const now = performance.now(); if (now - lastShotAt > 90) { lastShotAt = now; shotBudget = 5; } if (shotBudget-- <= 0) return;      // a firefight must not become a wall of noise
  const { v, pan } = locate(e), k = GUN[e.kind] || 'auto', own = e.pl ? 1.5 : 1, j = 0.92 + Math.random() * 0.16; if (v < 0.02) return;
  if (k === 'cannon') { noise('lowpass', 1400, 160, 0.3, 0.5 * v * own, pan, 0.8); osc('sine', 150 * j, 38, 0.32, 0.5 * v * own, pan, 0.5); }
  else if (k === 'mortar') { osc('sine', 110 * j, 30, 0.5, 0.6 * v * own, pan, 0.7); noise('lowpass', 500, 90, 0.45, 0.4 * v * own, pan, 0.9); }
  else if (k === 'rocket') { noise('bandpass', 900, 2600, 0.5, 0.26 * v * own, pan, 0.6, 1.2); osc('sawtooth', 190 * j, 70, 0.22, 0.12 * v * own, pan); }
  else if (k === 'chain') { noise('highpass', 1800, 900, 0.07, 0.2 * v * own, pan, 0.4); osc('square', 210 * j, 90, 0.07, 0.11 * v * own, pan, 0.3); }
  else if (k === 'pop') { osc('square', 760 * j, 300, 0.05, 0.06 * v * own, pan, 0.2); }
  else if (k === 'beam') { osc('sawtooth', 2100 * j, 420, 0.14, 0.085 * v * own, pan, 0.5); osc('sine', 1050 * j, 300, 0.16, 0.08 * v * own, pan, 0.5); }
  else if (k === 'spit') { noise('bandpass', 500, 1900 * j, 0.11, 0.2 * v * own, pan, 0.4, 3); osc('sine', 300 * j, 130, 0.1, 0.07 * v * own, pan, 0.3); }
  else { noise('highpass', 2400, 1200, 0.06, 0.15 * v * own, pan, 0.4); osc('square', 320 * j, 120, 0.08, 0.09 * v * own, pan, 0.3); }
}
function sfxBoom(e, size = 1) {           // size 1 a vehicle, 3 a missile, 6 a base
  const { v, pan } = locate(e, 650 + size * 500), g = Math.max(v, size > 4 ? 0.45 : 0); if (g < 0.02) return;
  noise('lowpass', 2600, 70, 0.5 + size * 0.35, 0.75 * g, pan, 1); osc('sine', 95, 26, 0.6 + size * 0.4, 0.8 * g, pan, 0.7);
  for (let i = 0; i < 3 + size * 2; i++) noise('bandpass', 1500 + Math.random() * 3000, 600, 0.05, 0.16 * g, clamp(pan + rnd1() * 0.4, -1, 1), 0.5, 4, 0.08 + Math.random() * (0.5 + size * 0.25));      // debris crackle
}
function sfxHit(e) {
  const { v, pan } = locate(e, 420); if (v < 0.03) return;
  if (e.wet) noise('bandpass', 700, 2400, 0.25, 0.16 * v, pan, 0.5, 1.5);
  else if (e.dirt) noise('lowpass', 900, 200, 0.12, 0.2 * v, pan, 0.5);
  else { const f = 1500 + Math.random() * 1800; osc('triangle', f, f * 0.6, 0.09, 0.07 * v, pan, 0.6); osc('square', f * 1.51, f * 0.9, 0.05, 0.03 * v, pan, 0.6); }
}
const sfx = {
  ok: () => osc('triangle', 660, 880, 0.07, 0.07), deny: () => { osc('square', 150, 120, 0.1, 0.05); osc('square', 113, 90, 0.14, 0.05, 0, 0.1, 0.07); },
  up: () => { noise('bandpass', 400, 2200, 0.28, 0.1, 0, 0.6, 1.4); osc('sine', 300, 620, 0.22, 0.05); }, down: () => { noise('bandpass', 2200, 400, 0.28, 0.1, 0, 0.6, 1.4); osc('sine', 620, 300, 0.22, 0.05); },
  seat: () => { osc('sine', 520, 1040, 0.16, 0.09); noise('highpass', 3000, 6000, 0.12, 0.04); },
  chime: () => [523, 659, 784, 1047].forEach((f, i) => osc('triangle', f, f, 0.5, 0.07, 0, 0.8, i * 0.09)),
  lost: () => [523, 415, 311].forEach((f, i) => osc('triangle', f, f, 0.45, 0.07, 0, 0.8, i * 0.12)),
  ready: p => { const { v, pan } = locate(p, 900); osc('sine', 330, 660, 0.25, 0.08 * Math.max(0.3, v), pan, 0.7); },
  launch: p => { const { v, pan } = locate(p, 2000); noise('bandpass', 300, 3200, 1.6, 0.35 * Math.max(0.35, v), pan, 0.9, 1); osc('sawtooth', 80, 240, 1.4, 0.12 * Math.max(0.35, v), pan, 0.6); },
  siren: () => { for (let i = 0; i < 4; i++) { osc('square', 880, 880, 0.16, 0.06, 0, 0.3, i * 0.34); osc('square', 660, 660, 0.16, 0.06, 0, 0.3, i * 0.34 + 0.17); } },
  shield: p => { const { v, pan } = locate(p, 380); osc('sine', 1900, 900, 0.18, 0.05 * v, pan, 0.7); },
  alarm: () => osc('square', 1240, 1240, 0.09, 0.05, 0, 0.1),
  mark: () => osc('square', 1700, 1500, 0.035, 0.05, 0, 0),
};
// the machine you sit in: a hum that follows your speed, different for each family
let eng = null;
function engineStart() {
  const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), n = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain(), chop = ac.createOscillator(), cg = ac.createGain();
  o1.type = 'sawtooth'; o2.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0; n.buffer = noiseBuf; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 900; ng.gain.value = 0;
  chop.type = 'square'; chop.frequency.value = 20; cg.gain.value = 0; chop.connect(cg).connect(ng.gain);
  o1.connect(f); o2.connect(f); f.connect(g).connect(master); n.connect(nf).connect(ng).connect(master);
  o1.start(); o2.start(); n.start(); chop.start(); eng = { o1, o2, f, g, nf, ng, chop, cg };
}
function engineFrame(cur, on) {
  if (!eng) return;
  const t = ac.currentTime, K = KINDS[cur.kind], v = Math.hypot(cur.dx || 0, cur.dz || 0) / Math.max(10, K.speed || 10), set = (p, x, k = 0.12) => p.setTargetAtTime(x, t, k);
  let f = 52, tone = 0.05, cut = 260, nz = 0, nf = 900, chop = 0, rate = 20;
  if (!on || muted) { tone = 0; }
  else if (K.heli) { f = 44; tone = 0.03; nz = 0.1; nf = 520; chop = 0.09; rate = cur.kind === 'drone' ? 58 : 21 + v * 4; cut = 220; }
  else if (K.guided) { f = 90; tone = 0.03; nz = 0.16; nf = 2600; cut = 700; }
  else if (K.air) { f = 70 + v * 40; tone = 0.035; nz = 0.07 + v * 0.07; nf = 1700 + v * 1600; cut = 500; }
  else if (K.base) { f = 38; tone = 0.07; cut = 180; nz = 0.015; nf = 300; }
  else if (K.building) { f = 60; tone = 0.03; cut = 200; }
  else if (FAC[0].id === 'tide') { f = 62 + v * 30; tone = 0.035; cut = 420; nz = 0.02; nf = 500; }
  else { f = 48 + v * 42; tone = 0.05 + v * 0.03; cut = 240 + v * 420; nz = 0.02 + v * 0.05; nf = 700; }
  set(eng.o1.frequency, f); set(eng.o2.frequency, f * 1.503); set(eng.f.frequency, cut); set(eng.g.gain, tone); set(eng.nf.frequency, nf); set(eng.ng.gain, on && !muted ? nz : 0); set(eng.cg.gain, on && !muted ? chop : 0); set(eng.chop.frequency, rate, 0.3);
}
let alarmT = 0;
function soundFrame(dt) {
  if (!ac) return;
  master.gain.setTargetAtTime(muted ? 0 : mapOpen ? 0.5 : 0.9, ac.currentTime, 0.2);
  const cur = me(), seat = mode === 'unit' && running && !S.over;
  engineFrame(cur, seat);
  if (seat && cur.hp < KINDS[cur.kind].hp * 0.3 && (alarmT -= dt) <= 0) { alarmT = 0.85; sfx.alarm(); }
}

// ---------- player state ----------
// Two ways to play at any moment: the command view (select and order units from above) and the seat of one unit.
let running = AUTO, mapOpen = Q.has('map'), mode = 'cmd', fp = !Q.has('chase'), camYaw = 0, camPitch = -0.12, firing = false, aim = null, aimFoe = null;
let seeMap = Q.has('glass'), mapFull = Q.has('fullmap');     // M: a see-through map while you keep driving; Ctrl+M: back to the base with the map full screen
let pending = null;          // what the next left click does in the command view: a building kind, 'missile' or 'attack'
let lastUnit = 0;
const cmd = { x: sim.relays[0].x, z: sim.relays[0].z, h: 260, gy: 0 }, groups = {};
const keys = new Set(), sel = new Set();
const me = () => sim.byId(S.control) || sim.relays[0];
const CAM = { cruise: { back: 14, up: 4 }, gyre: { back: 24, up: 8 }, gale: { back: 21, up: 7 }, javelin: { back: 26, up: 7 }, drone: { back: 12, up: 4 }, power: { back: 46, up: 24 }, radar: { back: 46, up: 24 }, gun: { back: 34, up: 14 },
  windhold: { back: 120, up: 66 }, arc: { back: 110, up: 62 }, runner: { back: 18, up: 7 }, shrike: { back: 22, up: 6 }, howl: { back: 25, up: 11 }, warden: { back: 20, up: 8 }, halo: { back: 20, up: 7 }, bastion: { back: 28, up: 15 },
  bell: { back: 105, up: 62 }, mote: { back: 18, up: 7 }, lantern: { back: 20, up: 6 }, thresher: { back: 27, up: 11 }, relay: { back: 105, up: 62 }, skiff: { back: 21, up: 8.5 }, lancer: { back: 25, up: 10 }, kite: { back: 22, up: 6 } };
const dir = new THREE.Vector3(), tmp = new THREE.Vector3();
let prevSeat = 0, wantCmd = false;
if (Q.has('cmd')) sim.release();          // ?cmd: open in the free camera
else { if (!(Q.get('in') && sim.byId(S.control) && sim.byId(S.control).kind === Q.get('in'))) sim.possess(sim.relays[0].id); mode = 'unit'; camYaw = me().yaw; lastUnit = S.control; }

function say(text, color) {
  const d = document.createElement('div'); d.textContent = text; if (color) d.style.color = color;
  $('#log').prepend(d);
  setTimeout(() => { d.style.opacity = 0; }, 4500); setTimeout(() => d.remove(), 5600);
  while ($('#log').children.length > 6) $('#log').lastChild.remove();
}
const gl = $('#gl'), locked = () => document.pointerLockElement === gl;
const grab = () => { if (!AUTO && !locked() && gl.requestPointerLock) { try { const p = gl.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* not allowed right now */ } } };
// The three levels are one zoom: SEAT (inside a machine), FIELD (above the fight, only where you have eyes), MAP (the whole war).
const level = () => (mapOpen ? 2 : mode === 'cmd' ? 1 : 0);
const fromPos = new THREE.Vector3(), fromQ = new THREE.Quaternion(), toQ = new THREE.Quaternion(); let blendT = 0, lastStep = 0;
const startBlend = () => { fromPos.copy(camera.position); fromQ.copy(camera.quaternion); blendT = 1; };
const eyesOn = (x, z) => S.ents.some(e => e.team === 0 && (e.x - x) ** 2 + (e.z - z) ** 2 < ((KINDS[e.kind].sight || (KINDS[e.kind].base ? 520 : 380)) + 60) ** 2);
const stats = { kills: 0, flew: false, fieldAttack: false, mapOrders: 0, fieldSelect: 0 };
function enter(id) {                       // take the seat of a unit
  if (S.control !== id) startBlend();
  const cur = sim.byId(S.control);
  if (cur && cur.id !== id && KINDS[cur.kind].guided) sim.detonate(cur.id);
  if (!sim.possess(id)) return false;
  const e = me(); mode = 'unit'; pending = null; lastUnit = id; mapOpen = false;
  camYaw = e.yaw; camPitch = KINDS[e.kind].base ? -0.12 : 0; sel.delete(id);
  sfx.seat(); grab(); jumpT = 1; zoom = zoomMouse = false;
  return true;
}
function toCommand() {                     // back to the view from above
  startBlend();
  const e = sim.byId(S.control);
  if (e) { cmd.x = e.x; cmd.z = e.z; if (KINDS[e.kind].guided) { wantCmd = true; sim.detonate(e.id); } }
  sim.release(); mode = 'cmd'; firing = false; mapOpen = false;
  if (locked()) document.exitPointerLock();
}
const fail = r => { say(r, '#ffb9a0'); sfx.deny(); };
function tryBuild(kind) {
  if (!kind) return;
  if (kind === 'missile' || KINDS[kind].building) {
    if (mode === 'cmd' || mapOpen) { pending = pending === kind ? null : kind; return; }      // pick the spot with the mouse
    if (kind === 'missile') return launch(aim && aim.x, aim && aim.z);
    return place(kind, aim);
  }
  const r = sim.build(0, kind);
  if (r) fail(r); else tone(660, 0.07, 'triangle', 0.08, 1.3);
}
function place(kind, at) {
  if (!(at && at.ground)) return fail('Point at the ground near your base to place a building');
  const r = sim.build(0, kind, at.x, at.z);
  if (r) fail(r); else { tone(660, 0.07, 'triangle', 0.08, 1.3); ring(at.x, sim.ground(at.x, at.z) + 0.8, at.z, 16, 0.7, TC[0]); }
  return !r;
}
function launch(x, z) {
  if (x == null) return;
  const r = sim.strike(0, x, z);
  if (r) fail(r);
}
function fly() {                           // launch a missile and steer it yourself
  const from = S.control, r = sim.launchGuided(0);
  if (r) return fail(r);
  prevSeat = from; mapOpen = false; stats.flew = true; startBlend();
  const e = me(); mode = 'unit'; pending = null; camYaw = e.yaw; camPitch = 0.25; grab();
}
function aimedFriend() {
  let best = null, bs = 0.09;
  for (const e of S.ents) {
    if (e.team !== 0 || e.id === S.control) continue;
    tmp.set(e.x, e.y, e.z).sub(camera.position); const t = tmp.dot(dir); if (t < 5 || t > 900) continue;
    const off = Math.sqrt(Math.max(0, tmp.lengthSq() - t * t)) / t;
    if (off < bs) { bs = off; best = e; }
  }
  return best;
}
function sendHere() {
  if (!aim) return;
  const ids = sel.size ? [...sel] : sim.army(0).map(e => e.id);
  const n = sim.order(ids, aim.x, aim.z);
  if (n) { say(`${n} unit${n > 1 ? 's' : ''} sent`); blast(aim.x, sim.ground(aim.x, aim.z) + 2, aim.z, 14, 0.6, TC[0]); tone(440, 0.08, 'triangle', 0.07, 1.2); }
}
// command view helpers: the ground under a screen point, the unit nearest a screen point
const ray = new THREE.Vector3();
function groundAt(sx, sy) {
  ray.set(sx / W * 2 - 1, -(sy / H * 2 - 1), 0.5).unproject(camera).sub(camera.position).normalize();
  return sim.rayGround(camera.position.x, camera.position.y, camera.position.z, ray.x, ray.y, ray.z, 3000);
}
function screenOf(e) { return project(e.x, e.y, e.z); }
function pick(sx, sy, team, max = 26) {
  let best = null, bd = max;
  for (const e of S.ents) { if (e.team !== team) continue; const s = screenOf(e); if (!s) continue; const d = Math.hypot(s.x - sx, s.y - sy) - (KINDS[e.kind].base ? 30 : 0); if (d < bd) { bd = d; best = e; } }
  return best;
}
const MINI = () => ({ x: W - 194, y: H - 194, s: 180, k: 180 / (2 * WORLD) });
const onMini = (x, y) => { const R = MINI(); return x >= R.x && y >= R.y && x <= R.x + R.s && y <= R.y + R.s ? { x: (x - R.x) / R.k - WORLD, z: (y - R.y) / R.k - WORLD } : null; };
function orderTo(x, z, am) {
  if (sel.size) { if (mapOpen) stats.mapOrders++; else if (mode === 'cmd' && am) stats.fieldAttack = true; }
  const n = sim.order([...sel], x, z, am);
  if (n) { tone(440, 0.08, 'triangle', 0.07, 1.2); pings.push({ x, z, t: 0 }); ring(x, Math.max(sim.ground(x, z), WATER) + 0.8, z, 12, 0.5, am ? 0xff8a5a : TC[0]); }
}

// ---------- input ----------
addEventListener('keydown', e => {
  if (e.code === 'Tab' || e.code === 'KeyM') {
    e.preventDefault(); if (!running || e.repeat) return;
    if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey) {          // the see-through map: look only, the controls stay with the vehicle
      if (mapOpen) { mapOpen = false; if (mode === 'unit') grab(); } else seeMap = !seeMap;
      return;
    }
    const full = e.code === 'KeyM';                                // Ctrl+M: return to the base, map full screen
    if (full && !mapOpen) { if (S.control !== sim.relays[0].id) enter(sim.relays[0].id); mapOpen = true; mapFull = true; }
    else { mapOpen = !mapOpen; mapFull = false; }
    seeMap = false; pending = null; mouse.down = null;
    if (mapOpen && locked()) document.exitPointerLock(); if (!mapOpen && mode === 'unit') grab();
    return;
  }
  if (!running || e.repeat) return;
  keys.add(e.code);
  const digit = /^Digit[1-8]$/.test(e.code) ? +e.code[5] : 0;
  if (digit && e.shiftKey && (mode === 'cmd' || mapOpen)) { groups[digit] = [...sel]; say(`Group ${digit}: ${sel.size} units`); }
  else if (digit && e.altKey && (mode === 'cmd' || mapOpen)) { sel.clear(); for (const id of groups[digit] || []) if (sim.byId(id)) sel.add(id); e.preventDefault(); }
  else if (digit) tryBuild(HOTBAR[digit - 1]);
  if (e.code === 'KeyX') { if (mapOpen) { const R = mapRect(); launch((mouse.x - R.x) / R.k - WORLD, (mouse.y - R.y) / R.k - WORLD); } else tryBuild('missile'); }
  if (e.code === 'KeyZ') fly();
  if (e.code === 'KeyT') levelUp();        // T: up a level (seat -> field -> map); G: down a level. The same as the wheel.
  if (e.code === 'KeyG') levelDown();
  if (e.code === 'KeyB') { if (mode === 'unit') toCommand(); else enter(sim.byId(lastUnit) ? lastUnit : sim.relays[0].id); }      // the free camera, an extra
  if (e.code === 'KeyN') { muted = !muted; say(muted ? 'Sound off' : 'Sound on'); }
  if (e.code === 'KeyR') enter(sim.relays[0].id);
  if (e.code === 'KeyC') { const a = sim.army(0); if (a.length) { const i = a.findIndex(u => u.id === S.control); enter(a[(i + 1) % a.length].id); } }
  if (e.code === 'Escape') pending = null;
  if (mapOpen) {
    if (e.code === 'KeyQ') { sel.clear(); for (const u of sim.army(0)) if (u.id !== S.control) sel.add(u.id); }
    if (e.code === 'KeyA' && sel.size) pending = 'attack';
    if (e.code === 'KeyS') sim.stop([...sel]);
    return;
  }
  if (mode === 'unit') {
    if (e.code === 'KeyF') { const u = aimedFriend(); if (u) enter(u.id); else say('No friendly unit under the crosshair'); }
    if (e.code === 'KeyE') sendHere();
    if (e.code === 'KeyV') fp = !fp;
  } else {
    if (e.code === 'KeyF') { const u = sel.size === 1 ? sim.byId([...sel][0]) : pick(mouse.x, mouse.y, 0); if (u) enter(u.id); else say('Select one unit, or point at one, to take its seat'); }
    if (e.code === 'KeyA' && sel.size) pending = 'attack';
    if (e.code === 'KeyS') sim.stop([...sel]);
    if (e.code === 'KeyQ') { sel.clear(); for (const u of sim.army(0)) sel.add(u.id); }
    if (e.code === 'Space') { cmd.x = sim.relays[0].x; cmd.z = sim.relays[0].z; e.preventDefault(); }
  }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); firing = false; mouse.moved = false; });
const mouse = { x: innerWidth / 2, y: innerHeight / 2, down: null, lastClick: 0, lastId: 0, moved: false };
addEventListener('mousemove', e => {
  if (locked()) { const k = 0.0022 * fovNow / 62; camYaw -= e.movementX * k; camPitch = clamp(camPitch - e.movementY * k, -1.15, 1.15); }
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.moved = true;
});
document.addEventListener('mouseleave', () => { mouse.moved = false; });
function wheelStep(out, now) {             // one notch of the wheel; returns after a change of level so a spin does not skip one
  if (now - lastStep < 380) return;
  const mark = () => { lastStep = now; (out ? sfx.up : sfx.down)(); };
  if (mapOpen) {                           // MAP -> FIELD (or back into the seat the map was opened from)
    if (out) return;
    const R = mapRect(), x = (mouse.x - R.x) / R.k - WORLD, z = (mouse.y - R.y) / R.k - WORLD;
    mapOpen = false; mapFull = false; pending = null; mark();
    if (mode === 'unit') grab(); else { if (Math.abs(x) <= WORLD && Math.abs(z) <= WORLD && eyesOn(x, z)) { cmd.x = x; cmd.z = z; } cmd.h = 480; }
    return;
  }
  if (mode === 'unit') { if (out) { toCommand(); cmd.h = 150; mark(); } return; }      // SEAT -> FIELD, above the machine you were in
  if (out) { if (cmd.h >= 500) { mapOpen = true; mapFull = true; pending = null; mouse.down = null; mark(); } else cmd.h = Math.min(520, cmd.h * 1.14); }      // FIELD -> MAP
  else if (cmd.h <= 105) {                 // FIELD -> SEAT: the unit under the mouse, else the nearest one
    let u = pick(mouse.x, mouse.y, 0, 150);
    if (!u) { let bd = 1e9; for (const o of S.ents) { if (o.team !== 0 || KINDS[o.kind].guided) continue; const d = Math.hypot(o.x - cmd.x, o.z - cmd.z); if (d < bd) { bd = d; u = o; } } }
    if (u && enter(u.id)) mark();
  } else cmd.h = Math.max(95, cmd.h * 0.88);
}
let wheelAcc = 0, wheelAt = 0;
addEventListener('wheel', e => {          // a wheel notch is one big step, a trackpad sends many small ones: add them up
  if (!running || S.over) return;
  const now = performance.now(); if (now - wheelAt > 250) wheelAcc = 0; wheelAt = now; wheelAcc += e.deltaY * (e.deltaMode ? 30 : 1);
  if (Math.abs(wheelAcc) >= 40) { wheelStep(wheelAcc > 0, now); wheelAcc = 0; }
}, { passive: true });
const levelUp = () => { const n = performance.now() + 1e7 * (wheelN++); if (mode === 'cmd' && !mapOpen) cmd.h = 520; wheelStep(true, n); };
const levelDown = () => { const n = performance.now() + 1e7 * (wheelN++); if (mode === 'cmd' && !mapOpen) cmd.h = 100; wheelStep(false, n); };
addEventListener('mousedown', e => {
  if (!running || (e.target.closest && e.target.closest('button'))) return;
  if (mapOpen) {
    if (e.button !== 0) return;
    const R = mapRect(), x = (e.clientX - R.x) / R.k - WORLD, z = (e.clientY - R.y) / R.k - WORLD, inside = Math.abs(x) <= WORLD && Math.abs(z) <= WORLD;
    if (pending && inside) {
      if (pending === 'missile') { launch(x, z); pending = null; }
      else if (pending === 'attack') { orderTo(x, z, true); pending = null; }
      else if (place(pending, { x, z, ground: true }) && !e.shiftKey) pending = null;
    } else if (inside) mouse.down = { x: e.clientX, y: e.clientY };
    return;
  }
  if (mode === 'unit') { if (e.button === 2) zoomMouse = true; if (!locked() && !AUTO) { grab(); return; } if (e.button === 0) firing = true; return; }
  if (e.button !== 0) return;
  const mini = onMini(e.clientX, e.clientY), g = mini ? { x: mini.x, z: mini.z, hit: true } : groundAt(e.clientX, e.clientY), at = { x: g.x, z: g.z, ground: g.hit };
  if (pending === 'missile') { launch(at.x, at.z); pending = null; }
  else if (pending === 'attack') { orderTo(at.x, at.z, true); pending = null; }
  else if (pending) { if (place(pending, at) && !e.shiftKey) pending = null; }
  else if (mini) { if (eyesOn(mini.x, mini.z)) { cmd.x = mini.x; cmd.z = mini.z; } else fail('No eyes there: the field view goes only where your units or a Radar can see'); }
  else mouse.down = { x: e.clientX, y: e.clientY };
});
addEventListener('mouseup', e => {
  if (e.button === 0) firing = false;
  if (e.button === 2) zoomMouse = false;
  if (!mouse.down || e.button !== 0) return;
  const d = mouse.down; mouse.down = null;
  const click = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6, x0 = Math.min(d.x, e.clientX), x1 = Math.max(d.x, e.clientX), y0 = Math.min(d.y, e.clientY), y1 = Math.max(d.y, e.clientY);
  if (mapOpen) {
    const R = mapRect(), army = S.ents.filter(u => u.team === 0), at = u => ({ x: R.x + R.k * (u.x + WORLD), y: R.y + R.k * (u.z + WORLD) });
    if (click) {
      let best = null, bd = 16;
      for (const u of army) { const s = at(u), dd = Math.hypot(s.x - e.clientX, s.y - e.clientY); if (dd < bd) { bd = dd; best = u; } }
      const now = performance.now();
      if (best && best.id === mouse.lastId && now - mouse.lastClick < 380) { enter(best.id); return; }
      mouse.lastClick = now; mouse.lastId = best ? best.id : 0;
      if (!e.shiftKey) sel.clear();
      if (best && best.id !== S.control) sel.add(best.id);
    } else {
      if (!e.shiftKey) sel.clear();
      for (const u of army) { const s = at(u); if (u.id !== S.control && !KINDS[u.kind].base && !KINDS[u.kind].building && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1) sel.add(u.id); }
    }
    return;
  }
  if (click) {                             // one unit; a second quick click takes every unit of that kind in view
    const u = pick(e.clientX, e.clientY, 0), now = performance.now();
    if (u && u.id === mouse.lastId && now - mouse.lastClick < 380) { for (const o of sim.army(0)) if (o.kind === u.kind && screenOf(o)) sel.add(o.id); }
    else { if (!e.shiftKey) sel.clear(); if (u) { if (e.shiftKey && sel.has(u.id)) sel.delete(u.id); else sel.add(u.id); } }
    stats.fieldSelect = Math.max(stats.fieldSelect, sel.size);
    mouse.lastClick = now; mouse.lastId = u ? u.id : 0;
  } else {
    if (!e.shiftKey) sel.clear();
    for (const u of sim.army(0)) { const s = screenOf(u); if (s && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1) sel.add(u.id); }
    stats.fieldSelect = Math.max(stats.fieldSelect, sel.size);
  }
});
addEventListener('contextmenu', e => {
  e.preventDefault();
  if (!running) return;
  if (mapOpen) {
    if (pending) { pending = null; return; }
    const R = mapRect(), x = (e.clientX - R.x) / R.k - WORLD, z = (e.clientY - R.y) / R.k - WORLD;
    if (sel.size && Math.abs(x) <= WORLD && Math.abs(z) <= WORLD) orderTo(x, z, !e.shiftKey);
    return;
  }
  if (mode !== 'cmd') return;
  if (pending) { pending = null; return; }
  if (!sel.size) return;
  const mini = onMini(e.clientX, e.clientY), foe = mini ? null : pick(e.clientX, e.clientY, 1);
  if (foe) return orderTo(foe.x, foe.z, true);                  // right-click an enemy: go and fight it
  const g = mini || groundAt(e.clientX, e.clientY);
  orderTo(g.x, g.z, false);                                     // right-click the ground: move there
});
function commandFrame(dt) {                // pan the command view with the arrow keys or the screen edges
  if (mode === 'unit' && running && !mapOpen) {            // in the seat the arrow keys look around, for playing without a mouse
    const k = 1.5 * dt * fovNow / 62;
    camYaw += ((keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0)) * k; camPitch = clamp(camPitch + ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * k * 0.7, -1.15, 1.15);
    zoom = zoomMouse || keys.has('ShiftLeft') || keys.has('ShiftRight');
  }
  if (mode !== 'cmd' || !running || mapOpen) return;
  let px = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0), pz = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
  if (mouse.moved && !mouse.down && document.hasFocus()) { if (mouse.x < 6) px = -1; else if (mouse.x > W - 6) px = 1; if (mouse.y < 6) pz = -1; else if (mouse.y > H - 6) pz = 1; }
  const nx = clamp(cmd.x + px * cmd.h * 1.7 * dt, -WORLD, WORLD), nz = clamp(cmd.z + pz * cmd.h * 1.7 * dt, -WORLD, WORLD);
  if (eyesOn(nx, nz)) { cmd.x = nx; cmd.z = nz; } else if (eyesOn(nx, cmd.z)) cmd.x = nx; else if (eyesOn(cmd.x, nz)) cmd.z = nz;     // the view stops at the edge of what you can see
}
$('#build').innerHTML = HOTBAR.map((k, i) => k ? `<button data-k="${k}" class="${KINDS[k].building ? 'bld' : ''}"><kbd>${i + 1}</kbd>${KINDS[k].name}<small>${KINDS[k].cost} · ${BLURB[k]}</small><i></i></button>` : '').join('')
  + `<button data-k="missile" class="msl"><kbd>X</kbd>Missile<small>${MISSILE.cost} · strike</small><i></i></button><button data-k="fly" class="msl"><kbd>Z</kbd>Cruise<small>${MISSILE.cost} · fly it</small><i></i></button><div id="queue"></div>`;
for (const b of document.querySelectorAll('#build button')) b.addEventListener('click', () => { if (running) { if (b.dataset.k === 'fly') fly(); else tryBuild(b.dataset.k); } });
$('#foename').textContent = `Enemy ${FOEBASE} · ${FAC[1].name}`;
for (const el of document.querySelectorAll('.basename')) el.textContent = BASE;
for (const el of document.querySelectorAll('.unitnames')) el.textContent = FAC[0].units.map(k => KINDS[k].name).join(' / ');
{
  const link = (key, id) => { const q = new URLSearchParams(location.search); q.set(key, id); return '?' + q; };
  $('#factions').innerHTML = Object.values(FACTIONS).map(F => `<a href="${link('f', F.id)}" class="${F.id === PF ? 'on' : ''}"><b>${F.name.toUpperCase()}<em>${F.human ? 'human' : 'alien'}</em></b><span>${DESC[F.id]} Up to ${F.cap} units.</span></a>`).join('');
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const goalText = M => M.type === 'hold' ? `Hold pylon ${M.pylons.map(i => 'ABCDE'[i]).join(' and ')} for ${mmss(M.need)} in total, or destroy the enemy base. The enemy is trying to do the same.` : 'Destroy the enemy base.';
  $('#missions').innerHTML = Object.values(MISSIONS).map(M => `<a href="${link('m', M.id)}" class="${M.id === MI.id ? 'on' : ''}"><b>MISSION ${M.id} · ${M.name.toUpperCase()}</b><span>${goalText(M)}</span></a>`).join('');
  $('#level').innerHTML = 'Enemy commander: ' + [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']].map(([k, n]) => `<a href="${link('d', k)}" class="${k === LEVEL ? 'on' : ''}">${n}</a>`).join('');
  $('#enemy').innerHTML = 'Enemy: ' + Object.values(FACTIONS).map(F => `<a href="${link('e', F.id)}" class="${F.id === EF ? 'on' : ''}">${F.name}</a>`).join('');
}
$('#go').addEventListener('click', () => {
  $('#start').hidden = true; running = true;
  audioStart();
  enter(sim.relays[0].id);
  say(`You are in your ${BASE}. Tab opens the map to command; F takes the seat of a unit.`);
});
if (AUTO) $('#start').hidden = true;

function readInput() {
  if (mode !== 'unit' || !sim.byId(S.control)) return null;
  if (S.teams[0].ai && AUTO && !Q.get('in')) return null;
  return {
    yaw: camYaw, pitch: camPitch, aim,
    mx: mapOpen ? 0 : (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), sx: mapOpen ? 0 : (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
    fire: (firing || keys.has('Space')) && !mapOpen,
  };
}

// ---------- per frame ----------
function handleEvents() {
  for (const e of S.events) {
    if (e.t === 'spawn') fxSpawn(e);
    if (e.t === 'hit' && e.pl && !e.dirt) { hitMark = 0.16; sfx.mark(); }
    if (e.t === 'kill') { stats.kills++; killT = 1.6; hitMark = 0.3; killName = KINDS[e.kind].name; tone(880, 0.2, 'triangle', 0.1, 0.6); }
    if (e.t === 'launch' && e.guided) { lastUnit = e.id; say('Cruise missile away: steer with the mouse, click to detonate', TCSS[0]); sfx.launch(e); sparkBurst(e.x, e.y, e.z, 40, 30, HOT, 0.9, 2); }
    else if (e.t === 'launch') {
      say(e.team === 0 ? 'Missile away' : 'Enemy missile launched!', e.team === 0 ? TCSS[0] : TCSS[1]); sfx.launch(e); if (e.team === 1) sfx.siren();
      sparkBurst(e.x, e.y, e.z, 40, 30, HOT, 0.9, 2); ring(e.tx, Math.max(sim.ground(e.tx, e.tz), WATER) + 0.9, e.tz, MISSILE.splash, e.eta, TC[e.team], 1.2); pings.push({ x: e.tx, z: e.tz, t: -2, foe: e.team === 1 });
    }
    if (e.t === 'hit' && e.splash && e.dirt) scorch(e.x, e.z, e.splash * 1.6);
    if (e.t === 'hit' && e.missile) { fxExplosion({ x: e.x, y: e.y + 3, z: e.z, team: e.team }); sparkBurst(e.x, e.y + 2, e.z, 140, 70, HOT, 1.8, 2.6); smokePuff(e.x, e.y + 2, e.z, 30, 12, 20, 0.04, 4.5, 8, 0.6); flash(e.x, e.y, e.z, 500000); ring(e.x, e.y + 1, e.z, 90, 1, 0xffc890); shake = Math.max(shake, 2.6 * clamp(1 - camDist(e.x, e.y, e.z) / 700, 0, 1)); sfxBoom(e, 3); }
    if (e.t === 'shot') { blast(e.x, e.y, e.z, KINDS[e.kind].big ? 5 : 2.2, 0.07, TC[e.team]); sfxShot(e); }
    else if (e.t === 'hit') { fxHit(e); sfxHit(e); if (e.splash && !e.missile) sfxBoom(e, 0.6); blast(e.x, e.y, e.z, e.big ? 9 : 3.5, e.big ? 0.4 : 0.22, e.dirt ? 0xd8b89a : 0xfff0c0); if (e.big) thud(0.25 * near(e), 0.3); }
    else if (e.t === 'boom') {
      fxExplosion(e); if (!e.big) wreck(e);
      flash(e.x, e.y, e.z, e.big ? 900000 : e.burst ? 260000 : 90000);
      if (e.burst) blast(e.x, e.y, e.z, 34, 0.55, TC[e.team]);
      blast(e.x, e.y, e.z, e.big ? 120 : 22, e.big ? 2.2 : 0.7, 0xffb060); blast(e.x, e.y, e.z, e.big ? 60 : 11, e.big ? 1.2 : 0.4, 0xffffff);
      sfxBoom(e, e.big ? 6 : e.burst ? 1.6 : 1);
      if (e.team === 0 && !KINDS[e.kind].base) say(`${KINDS[e.kind].name} lost`, '#ffb9a0');
    }
    else if (e.t === 'spawn' && e.team === 0) { say(`${KINDS[e.kind].name} ready`); blast(e.x, e.y, e.z, 16, 0.5, TC[0]); sfx.ready(e); }
    else if (e.t === 'shield') { bubble(e); sfx.shield(e); }
    else if (e.t === 'holder') {
      if (e.team === 0) { say('You hold the objective: your clock is running', TCSS[0]); sfx.chime(); }
      else if (e.team === 1) { say('The enemy holds the objective: their clock is running!', TCSS[1]); sfx.siren(); }
      else say(e.was === 0 ? 'You lost the objective: your clock has stopped' : 'The enemy lost the objective', '#ffb9a0');
    }
    else if (e.t === 'cap') {
      const n = 'ABCDE'[e.i]; fxCapture(S.pylons[e.i], e.owner);
      if (e.owner === 0) { say(`Pylon ${n} captured`, TCSS[0]); sfx.chime(); }
      else if (e.owner === 1) say(`Enemy captured pylon ${n}`, TCSS[1]);
      else if (e.was === 0) { say(`Pylon ${n} lost`, '#ffb9a0'); sfx.lost(); }
    }
    else if (e.t === 'ejected') {          // your seat is gone: back to the one you launched from, else to the base
      say(e.kind === 'cruise' ? 'Missile detonated.' : e.burst ? 'Lantern burst.' : `Your unit was destroyed. Back in the ${BASE}.`, '#ffb9a0');
      if (wantCmd || S.control) wantCmd = false;
      else { const back = e.kind === 'cruise' && sim.byId(prevSeat) ? prevSeat : sim.relays[0].id; if (sim.possess(back)) { const r = me(); mode = 'unit'; lastUnit = back; camYaw = r.yaw; camPitch = KINDS[r.kind].base ? -0.12 : 0; } else { mode = 'cmd'; if (locked()) document.exitPointerLock(); } }
    }
  }
  S.events.length = 0;
}

function syncScene(dt, now) {
  const seen = new Set();
  for (const e of S.ents) {
    seen.add(e.id);
    let m = meshes.get(e.id);
    if (!m) { m = makeMachine(e.kind, e.team); meshes.set(e.id, m); }
    if (e.team === 1) { const vis = mode === 'unit' || sim.sees(0, e); m.g.visible = vis; if (m.pad) m.pad.visible = vis; if (m.lamp) m.lamp.visible = vis; }
    m.g.position.set(e.x, e.y + (KINDS[e.kind].base || KINDS[e.kind].building ? 0 : Math.sin(now * 0.003 + e.id) * 0.25), e.z);
    for (const r of m.rotors) r.o.rotation[r.ax] += dt * r.sp;
    m.g.rotation.y = e.yaw; m.g.rotation.x = -(e.pitch || 0);
    const seat = fp && mode === 'unit' && e.id === S.control;         // from the seat you see only your own gun
    if (m.seat !== seat) { m.seat = seat; for (const ch of m.g.children) ch.visible = !seat || ch === m.turret; if (m.pad) m.pad.visible = !seat; }
    m.turret.rotation.y = e.aimYaw - e.yaw; m.barrel.rotation.x = m.elev != null ? m.elev : -e.aimPitch;
    if (m.spin) m.spin.rotation.y += dt * m.spinRate;
    for (let i = 0; i < m.sway.length; i++) { const t = m.sway[i]; if (t.rotation.x > -1) { t.rotation.x = Math.sin(now * 0.0013 + i * 1.7 + e.id) * 0.16; t.rotation.z = Math.cos(now * 0.0011 + i * 2.3 + e.id) * 0.14; } else t.rotation.y = Math.sin(now * 0.004 + e.id) * 0.35; }
    if (m.pulse) m.pulse.scale.setScalar(m.pulseBase * (1 + Math.sin(now * 0.004 + e.id) * 0.13));
    if (m.pad) m.pad.position.set(e.x, sim.ground(e.x, e.z) + 0.6, e.z);
    if (m.lamp) { const lx = e.x + Math.sin(e.aimYaw) * 17, lz = e.z + Math.cos(e.aimYaw) * 17; m.lamp.position.set(lx, sim.ground(lx, lz) + 0.7, lz); m.lamp.rotation.y = e.aimYaw; }
  }
  for (const [id, m] of meshes) if (!seen.has(id)) { scene.remove(m.g); if (m.pad) scene.remove(m.pad); if (m.lamp) scene.remove(m.lamp); meshes.delete(id); }
  S.pylons.forEach((p, i) => {
    const f = pylonFx[i], c = p.owner < 0 ? NEUTRAL : TCSS[p.owner];
    f.beam.material.color.set(c); f.lamp.color.set(c); f.mat.color.set(c).multiplyScalar(p.owner < 0 ? 1.3 : 2.8); f.ring.rotation.y += dt * (0.4 + Math.abs(p.p));
  });
  for (const l of flashes) l.intensity *= Math.exp(-dt * 7);
  ripple.offset.x += dt * 0.004; ripple.offset.y += dt * 0.0025;
  let n = 0;
  for (const p of S.proj) {
    if (n >= BOLTS) break;
    const s = p.missile ? 5 : p.big ? 2.2 : 1;
    Q4.setFromUnitVectors(ZAX, V3.set(p.vx, p.vy, p.vz).normalize());
    M4.compose(P3.set(p.x, p.y, p.z), Q4, SC.set(s, s, s)); bolts.setMatrixAt(n, M4); bolts.setColorAt(n, boltCol[p.team]); n++;
  }
  bolts.count = n; bolts.instanceMatrix.needsUpdate = true; if (bolts.instanceColor) bolts.instanceColor.needsUpdate = true;
  for (const b of blasts) {
    if (!b.m.visible) continue;
    b.t += dt; const k = b.t / b.life;
    if (k >= 1) { b.m.visible = false; continue; }
    b.m.scale.setScalar(b.size * (0.25 + 0.75 * Math.sqrt(k))); b.m.material.opacity = 0.8 * (1 - k) ** 1.5;
  }
}

function updateCamera(dt) {               // the camera for the current level, eased across a change of level or seat
  aimCamera();
  if (blendT > 0) {
    blendT = Math.max(0, blendT - dt * 2.3); const k = 1 - blendT * blendT * (3 - 2 * blendT);
    toQ.copy(camera.quaternion); camera.position.lerpVectors(fromPos, camera.position, k); camera.quaternion.slerpQuaternions(fromQ, toQ, k); skyGroup.position.copy(camera.position);
  }
}
function aimCamera() {
  if (mode === 'cmd') {                    // looking down from the south, north at the top like the map
    if (fovNow !== 62) { fovNow = 62; camera.fov = 62; camera.updateProjectionMatrix(); }
    const g0 = sim.ground(cmd.x, cmd.z); cmd.gy += (g0 - cmd.gy) * 0.08;
    camera.position.set(cmd.x, cmd.gy + cmd.h, cmd.z + cmd.h * 0.62); camera.lookAt(cmd.x, cmd.gy, cmd.z);
    if (shake > 0.01) { camera.position.x += rnd1() * shake; camera.position.y += rnd1() * shake; }
    skyGroup.position.copy(camera.position);
    moonL.target.position.set(cmd.x, cmd.gy, cmd.z); moonL.position.set(cmd.x, cmd.gy, cmd.z).addScaledVector(MOON, 800);
    camera.updateMatrixWorld(); camera.getWorldDirection(dir);
    const g = groundAt(mouse.x, mouse.y); aim = { x: g.x, y: g.y, z: g.z, ground: g.hit }; aimFoe = null;
    return;
  }
  const e = me(), mm = meshes.get(e.id), ty = mm ? mm.turret.position.y : 1;
  const c = fp ? { back: KINDS[e.kind].base || KINDS[e.kind].air ? -KINDS[e.kind].radius * 0.4 : -1.6, up: KINDS[e.kind].base ? -14 : KINDS[e.kind].air ? 0.6 : ty + 1.25 } : CAM[e.kind], cp = Math.cos(camPitch);
  if (!readInput()) { camYaw = e.yaw; camPitch = KINDS[e.kind].base ? -0.12 : -0.05; }
  { const want = (zoom ? 24 : 62) + 26 * jumpT * jumpT; if (Math.abs(want - fovNow) > 0.05) { fovNow += (want - fovNow) * 0.3; camera.fov = fovNow; camera.updateProjectionMatrix(); } }
  dir.set(Math.sin(camYaw) * cp, Math.sin(camPitch), Math.cos(camYaw) * cp);
  camera.position.set(e.x - dir.x * c.back, e.y + c.up - (fp ? 0 : dir.y * c.back * 0.6), e.z - dir.z * c.back);
  const gy = sim.ground(camera.position.x, camera.position.z) + 2; if (camera.position.y < gy) camera.position.y = gy;
  camera.lookAt(tmp.copy(camera.position).add(dir));
  if (shake > 0.01) { camera.position.x += rnd1() * shake; camera.position.y += rnd1() * shake; camera.position.z += rnd1() * shake; camera.rotation.z += rnd1() * shake * 0.004; }
  skyGroup.position.copy(camera.position);
  moonL.target.position.set(e.x, e.y, e.z); moonL.position.set(e.x, e.y, e.z).addScaledVector(MOON, 800);
  // what the crosshair points at: an enemy close to the line, else the ground, else a far point
  const o = camera.position, s = Math.max(0, c.back) + KINDS[e.kind].radius;
  const g = sim.rayGround(o.x + dir.x * s, o.y + dir.y * s, o.z + dir.z * s, dir.x, dir.y, dir.z, 900);
  aim = { x: g.x, y: g.y, z: g.z, ground: g.hit }; aimFoe = null;
  let bt = g.t + s;
  for (const u of S.ents) {
    if (u.team === 0) continue;
    tmp.set(u.x, u.y, u.z).sub(o); const t = tmp.dot(dir); if (t < s || t > bt) continue;
    if (Math.sqrt(Math.max(0, tmp.lengthSq() - t * t)) < KINDS[u.kind].radius + 2.5) { bt = t; aimFoe = u; aim = { x: o.x + dir.x * t, y: o.y + dir.y * t, z: o.z + dir.z * t, ground: false }; }
  }
}

// ---------- overlay: markers, crosshair, maps ----------
// ---------- the seat: instruments ----------
// One sight per family of machine, a compass tape, a target box, hit marks and the list of seats you can jump to.
const SIGHT = { relay: 'base', windhold: 'base', arc: 'base', bell: 'hive', skiff: 'tank', runner: 'tank', warden: 'tank', lancer: 'long', bastion: 'long', howl: 'arc', gun: 'twin',
  gyre: 'heli', gale: 'heli', drone: 'drone', kite: 'jet', javelin: 'jet', shrike: 'jet', halo: 'mend', cruise: 'tv', mote: 'claw', thresher: 'claw', lantern: 'burst', power: 'none', radar: 'none' };
const HUDC = 'rgba(170,255,238,.95)', HUDD = 'rgba(170,255,238,.5)', AMBER = '#ffc46b';
let hitMark = 0, killT = 0, killName = '', jumpT = 0, zoom = false, fovNow = 62;
const ink = (color, w = 1.5) => { ctx.lineWidth = w + 2; ctx.strokeStyle = 'rgba(4,8,12,.55)'; ctx.stroke(); ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke(); };
const seg = (x1, y1, x2, y2) => { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); };
const label = (t, x, y, color = HUDC, align = 'center', size = 11) => { ctx.font = `${size}px ui-monospace, Menlo, monospace`; ctx.textAlign = align; ctx.fillStyle = 'rgba(4,8,12,.7)'; ctx.fillText(t, x + 1, y + 1); ctx.fillStyle = color; ctx.fillText(t, x, y); };
const corners = (x, y, w, h, n) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { seg(x + a * w, y + b * h, x + a * (w - n), y + b * h); seg(x + a * w, y + b * h, x + a * w, y + b * (h - n)); } };
const bearing = (dx, dz) => Math.atan2(dx, -dz);          // north is the top of the map

function drawSight(cur, cx, cy, hot, now) {
  const K = KINDS[cur.kind], kind = SIGHT[cur.kind] || 'tank', c = hot ? TCSS[1] : HUDC, t = now * 0.001, pxDeg = H / fovNow;
  ctx.beginPath();
  if (kind === 'tank') {
    for (const [a, b] of [[1, 0], [-1, 0], [0, -1]]) seg(cx + a * 7, cy + b * 7, cx + a * 20, cy + b * 20);
    for (let i = 1; i <= 3; i++) seg(cx - 14 + i * 3, cy + 6 + i * 11, cx + 14 - i * 3, cy + 6 + i * 11);
    seg(cx, cy + 7, cx, cy + 44); corners(cx, cy, 46, 34, 9);
  } else if (kind === 'long') {
    seg(cx - 150, cy, cx - 10, cy); seg(cx + 10, cy, cx + 150, cy); seg(cx, cy + 10, cx, cy + 110); seg(cx, cy - 10, cx, cy - 46);
    for (let i = 1; i <= 5; i++) { seg(cx - i * 22, cy - 4, cx - i * 22, cy + 4); seg(cx + i * 22, cy - 4, cx + i * 22, cy + 4); seg(cx - 4, cy + i * 18, cx + 4, cy + i * 18); }
    ctx.moveTo(cx + 78, cy); ctx.arc(cx, cy, 78, 0, 6.283);
  } else if (kind === 'arc') {
    seg(cx - 60, cy, cx - 8, cy); seg(cx + 8, cy, cx + 60, cy);
    for (let i = 0; i < 4; i++) { ctx.moveTo(cx - 30 + i * 5, cy - 14 - i * 12); ctx.quadraticCurveTo(cx, cy - 26 - i * 14, cx + 30 - i * 5, cy - 14 - i * 12); }
    for (let i = -2; i <= 2; i++) seg(cx + i * 24, cy + 6, cx + i * 24, cy + (i ? 12 : 18));
  } else if (kind === 'twin') {
    for (const s of [1, -1]) { seg(cx + s * 26, cy - 30, cx + s * 26, cy + 30); for (let i = -2; i <= 2; i++) seg(cx + s * 26, cy + i * 12, cx + s * (i ? 20 : 14), cy + i * 12); }
    ctx.moveTo(cx + 11, cy); ctx.arc(cx, cy, 11, 0, 6.283);
  } else if (kind === 'heli') {
    ctx.moveTo(cx + 18, cy); ctx.arc(cx, cy, 18, 0, 6.283);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) seg(cx + a * 18, cy + b * 18, cx + a * 28, cy + b * 28);
    const hy = cy + camPitch * 57.3 * pxDeg;                // the horizon bar
    seg(cx - 190, hy, cx - 70, hy); seg(cx + 70, hy, cx + 190, hy); seg(cx - 190, hy, cx - 190, hy + 8); seg(cx + 190, hy, cx + 190, hy + 8);
  } else if (kind === 'jet') {
    ctx.moveTo(cx + 9, cy); ctx.arc(cx, cy, 9, 0, 6.283); seg(cx - 9, cy, cx - 26, cy); seg(cx + 9, cy, cx + 26, cy); seg(cx, cy - 9, cx, cy - 18);
    const pd = camPitch * 57.3;
    for (let d = -60; d <= 60; d += 10) { const y = cy + (pd - d) * pxDeg; if (Math.abs(y - cy) > 210 || Math.abs(y - cy) < 26) continue; const w = d ? 54 : 120; seg(cx - w - 36, y, cx - 36, y); seg(cx + 36, y, cx + w + 36, y); if (d) { seg(cx - w - 36, y, cx - w - 36, y + (d > 0 ? 7 : -7)); seg(cx + w + 36, y, cx + w + 36, y + (d > 0 ? 7 : -7)); } }
  } else if (kind === 'drone') {
    corners(cx, cy, 16, 16, 6); seg(cx - 30, cy, cx - 22, cy); seg(cx + 22, cy, cx + 30, cy);
  } else if (kind === 'mend') {
    ctx.moveTo(cx + 26, cy); ctx.arc(cx, cy, 26, 0, 6.283); seg(cx - 9, cy, cx + 9, cy); seg(cx, cy - 9, cx, cy + 9);
  } else if (kind === 'tv') {
    corners(cx, cy, 190, 130, 30); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) seg(cx + a * 12, cy + b * 12, cx + a * 46, cy + b * 46);
    for (let i = -3; i <= 3; i++) { seg(cx - 190, cy + i * 30, cx - 180, cy + i * 30); seg(cx + 180, cy + i * 30, cx + 190, cy + i * 30); }
  } else if (kind === 'claw' || kind === 'hive') {
    const n = kind === 'hive' ? 5 : 3, r = kind === 'hive' ? 44 : 24;
    for (let i = 0; i < n; i++) { const a = t * 0.6 + i * 6.283 / n; ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.arc(cx, cy, r, a, a + 6.283 / n * 0.55); ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.lineTo(cx + Math.cos(a + 0.5) * (r - 13), cy + Math.sin(a + 0.5) * (r - 13)); }
  } else if (kind === 'burst') {
    const r = 34 + Math.sin(t * 6) * 5; ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, 6.283); ctx.moveTo(cx + 12, cy); ctx.arc(cx, cy, 12, 0, 6.283);
  } else if (kind === 'base') {
    for (const s of [1, -1]) { seg(cx + s * 84, cy - 34, cx + s * 96, cy - 34); seg(cx + s * 96, cy - 34, cx + s * 96, cy + 34); seg(cx + s * 96, cy + 34, cx + s * 84, cy + 34); }
    seg(cx, cy - 9, cx + 9, cy); seg(cx + 9, cy, cx, cy + 9); seg(cx, cy + 9, cx - 9, cy); seg(cx - 9, cy, cx, cy - 9);
    for (let i = -3; i <= 3; i++) if (i) seg(cx + i * 20, cy + 30, cx + i * 20, cy + 36);
  }
  if (kind !== 'none') ink(c);
  ctx.fillStyle = c; ctx.fillRect(cx - 1, cy - 1, 2, 2);
  // readouts that belong to the sight
  if (kind === 'arc' && aim) label(`RANGE ${Math.round(Math.hypot(aim.x - cur.x, aim.z - cur.z))} m · ${(Math.max(0.5, Math.hypot(aim.x - cur.x, aim.z - cur.z) / K.pspeed)).toFixed(1)} s`, cx, cy + 34);
  if (kind === 'tv') { const g = cur.y - sim.ground(cur.x, cur.z); label('CRUISE · CLICK TO DETONATE', cx, cy - 144); label(`FUEL ${Math.max(0, cur.fuel).toFixed(1)} s`, cx - 180, cy + 146, cur.fuel < 6 ? AMBER : HUDC, 'left'); label(`ALT ${Math.round(g)} m`, cx + 180, cy + 146, HUDC, 'right'); ctx.fillStyle = 'rgba(170,255,238,.25)'; ctx.fillRect(cx - 110, cy + 142, 220, 4); ctx.fillStyle = cur.fuel < 6 ? AMBER : HUDC; ctx.fillRect(cx - 110, cy + 142, 220 * clamp(cur.fuel / K.fuel, 0, 1), 4); if (g < 60 && Math.sin(t * 14) > 0) label('TERMINAL', cx, cy + 70, AMBER, 'center', 14); }
  if (kind === 'burst') label('CLICK TO BURST', cx, cy + 58);
  if (kind === 'mend') label(`MENDING ${(cur.healing || []).length}`, cx, cy + 46, '#9dffc8');
  if (kind === 'long' && zoom) label('ZOOM', cx + 92, cy - 70, HUDD, 'left');
}

function drawSeat(cur, dt, now) {
  const K = KINDS[cur.kind], cx = W / 2, cy = H / 2, hot = !!aimFoe, friend = hot ? null : aimedFriend();
  ctx.textBaseline = 'middle';
  // compass tape with bearings to the pylons and both bases
  const hdg = bearing(dir.x, dir.z), tw = 230, px = 300 / Math.PI * 1.4, ty = 30;
  ctx.beginPath(); seg(cx - tw, ty + 10, cx + tw, ty + 10); seg(cx, ty + 10, cx - 5, ty + 17); seg(cx, ty + 10, cx + 5, ty + 17);
  for (let d = 0; d < 360; d += 15) { let a = d * Math.PI / 180 - hdg; a = Math.atan2(Math.sin(a), Math.cos(a)); const x = cx + a * px; if (Math.abs(x - cx) > tw) continue; seg(x, ty + 10, x, ty + (d % 45 ? 5 : 1)); if (d % 45 === 0) label(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][d / 45], x, ty - 8, d % 90 ? HUDD : HUDC); }
  ink(HUDD, 1);
  const pip = (x, z, text, color) => { let a = bearing(x - cur.x, z - cur.z) - hdg; a = Math.atan2(Math.sin(a), Math.cos(a)); const sx = cx + clamp(a * px, -tw, tw); label(text, sx, ty + 26, color, 'center', 10); };
  for (const p of S.pylons) pip(p.x, p.z, OBJ.has(p.i) ? `[${'ABCDE'[p.i]}]` : 'ABCDE'[p.i], OBJ.has(p.i) ? AMBER : p.owner < 0 ? NEUTRAL : TCSS[p.owner]);
  pip(sim.relays[1].x, sim.relays[1].z, '◆', TCSS[1]); if (!K.base) pip(sim.relays[0].x, sim.relays[0].z, '◆', TCSS[0]);
  label(String(Math.round(((hdg * 57.3) % 360 + 360) % 360)).padStart(3, '0'), cx, ty + 44, HUDC, 'center', 12);
  // speed and height, for everything that moves
  if (K.speed) { const v = Math.hypot(cur.dx || 0, cur.dz || 0); label(`SPD ${String(Math.round(v)).padStart(3, ' ')}`, cx - 150, cy + 4, HUDD, 'right'); label(`ALT ${String(Math.round(cur.y - sim.ground(cur.x, cur.z))).padStart(3, ' ')}`, cx + 150, cy + 4, HUDD, 'left'); }
  drawSight(cur, cx, cy, hot, now);
  // what the sight is on
  if (aimFoe) {
    const s = screenOf(aimFoe), T = KINDS[aimFoe.kind], d = Math.hypot(aimFoe.x - cur.x, aimFoe.y - cur.y, aimFoe.z - cur.z);
    if (s) { const r = clamp(T.radius * (H / fovNow) * 57.3 / Math.max(20, d) * 1.3, 16, 150); ctx.beginPath(); corners(s.x, s.y, r, r, r * 0.35); ink(TCSS[1]);
      label(`${T.name.toUpperCase()} · ${Math.round(d)} m`, s.x, s.y - r - 12, TCSS[1]); ctx.fillStyle = 'rgba(4,8,12,.6)'; ctx.fillRect(s.x - r, s.y + r + 6, r * 2, 4); ctx.fillStyle = TCSS[1]; ctx.fillRect(s.x - r, s.y + r + 6, r * 2 * clamp(aimFoe.hp / T.hp, 0, 1), 4);
      if (K.dmg) label(d <= K.range * 1.7 ? 'IN RANGE' : 'OUT OF RANGE', cx, cy + 60, d <= K.range * 1.7 ? HUDC : AMBER, 'center', 10); }
  } else if (friend) {
    const s = screenOf(friend); if (s) { ctx.beginPath(); corners(s.x, s.y, 22, 22, 8); ink('#fff'); }
    label(`F · TAKE THE SEAT OF THIS ${KINDS[friend.kind].name.toUpperCase()}`, cx, cy + 62, '#fff');
  }
  // your shot landed
  if (hitMark > 0) { hitMark -= dt; const g = 7, l = killT > 0.9 ? 22 : 15; ctx.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) seg(cx + a * g, cy + b * g, cx + a * l, cy + b * l); ink(killT > 0.9 ? AMBER : '#fff', 2); }
  if (killT > 0) { killT -= dt; ctx.globalAlpha = clamp(killT * 2, 0, 1); label(`${killName.toUpperCase()} DESTROYED`, cx, cy + 92, AMBER, 'center', 13); ctx.globalAlpha = 1; }
  if (cur.hp < K.hp * 0.3 && Math.sin(now * 0.012) > 0) label('HULL CRITICAL', cx, cy - 110, TCSS[1], 'center', 13);
  if (!locked() && running && !AUTO && !S.over) label('CLICK TO TAKE THE CONTROLS', cx, cy + 124, '#fff', 'center', 14);
  // the seats you can jump to
  const seats = [sim.relays[0]].concat(sim.army(0)).slice(0, 13), sx = W - 206, sy = 84;
  label('SEATS · C NEXT · F JUMP', sx, sy - 12, HUDD, 'left', 10);
  seats.forEach((u, i) => {
    const y = sy + i * 15 + 6, on = u.id === S.control, U = KINDS[u.kind];
    if (on) { ctx.fillStyle = 'rgba(170,255,238,.16)'; ctx.fillRect(sx - 6, y - 7, 198, 14); }
    label(`${on ? '▸' : ' '} ${U.name}`, sx, y, on ? '#fff' : HUDC, 'left', 10);
    ctx.fillStyle = 'rgba(4,8,12,.6)'; ctx.fillRect(sx + 118, y - 2, 66, 4); ctx.fillStyle = u.hitT > 0 ? '#fff' : u.hp < U.hp * 0.3 ? TCSS[1] : HUDC; ctx.fillRect(sx + 118, y - 2, 66 * clamp(u.hp / U.hp, 0, 1), 4);
  });
  // the jump itself: a short flash and two bars that open
  if (jumpT > 0) { jumpT = Math.max(0, jumpT - dt * 2.8); const k = jumpT * jumpT; ctx.fillStyle = `rgba(170,255,238,${k * 0.32})`; ctx.fillRect(0, 0, W, H); ctx.fillStyle = `rgba(4,8,12,${Math.min(1, k * 1.6)})`; ctx.fillRect(0, 0, W, H * 0.5 * k); ctx.fillRect(0, H - H * 0.5 * k, W, H * 0.5 * k); if (jumpT > 0.2) label(`SEAT · ${K.name.toUpperCase()}`, cx, cy - 150, '#fff', 'center', 16); }
}

const OBJ = new Set(S.mission.type === 'hold' ? S.mission.pylons : []);
const KEYS_CMD = 'FIELD · <kbd>G</kbd> down to a seat · <kbd>T</kbd> up to the map · <kbd>drag</kbd> select · <kbd>right-click</kbd> move · <kbd>A</kbd> attack-move · <kbd>S</kbd> stop · <kbd>F</kbd> take a seat · <kbd>B</kbd> back to your seat';
const KEYS_UNIT = 'SEAT · <kbd>T</kbd> up to the field · <kbd>M</kbd> see-through map · <kbd>Tab</kbd> orders · <kbd>F</kbd> enter unit · <kbd>C</kbd> next unit · <kbd>R</kbd> base · <kbd>E</kbd> send units here · <kbd>V</kbd> camera · <kbd>Z</kbd> fly a missile';
const ov = $('#ov'), ctx = ov.getContext('2d');
let W = 0, H = 0;
const pings = [];
const mapImg = (() => {                     // a chart: height bands, contour lines, the brine in flat teal
  const n = 360, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), im = x.createImageData(n, n), hs = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) hs[j * n + i] = sim.height((i + 0.5) / n * 2 * WORLD - WORLD, (j + 0.5) / n * 2 * WORLD - WORLD);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h = hs[j * n + i], hr = hs[j * n + Math.min(n - 1, i + 1)], hd = hs[Math.min(n - 1, j + 1) * n + i], o = (j * n + i) * 4;
    const band = Math.floor((h - WATER) / 16), line = band !== Math.floor((hr - WATER) / 16) || band !== Math.floor((hd - WATER) / 16);
    const sh = clamp((hs[Math.max(0, j - 1) * n + Math.max(0, i - 1)] - h) / 6, -1, 1) * 14, k = clamp((h - WATER) / 110, 0, 1);
    let r = 26 + k * 34 - sh, g = 34 + k * 30 - sh, b = 44 + k * 22 - sh;
    if (h < WATER) { const shore = (hr >= WATER) || (hd >= WATER); r = shore ? 60 : 8; g = shore ? 150 : 30; b = shore ? 150 : 40; }
    else if (line) { r += 30; g += 44; b += 46; }
    im.data[o] = r; im.data[o + 1] = g; im.data[o + 2] = b; im.data[o + 3] = 245;
  }
  x.putImageData(im, 0, 0); return c;
})();
// what you cannot see is shaded: a coarse grid, redrawn a few times a second
const fogC = document.createElement('canvas'); fogC.width = fogC.height = 48; const fogX = fogC.getContext('2d'); let fogT = 0;
function fogFrame(dt) {
  if ((fogT -= dt) > 0) return; fogT = 0.4;
  const n = 48, im = fogX.createImageData(n, n), mine = S.ents.filter(e => e.team === 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const wx = (i + 0.5) / n * 2 * WORLD - WORLD, wz = (j + 0.5) / n * 2 * WORLD - WORLD; let a = 150;
    for (const e of mine) { const s = KINDS[e.kind].sight || (KINDS[e.kind].base ? 520 : 380), d = Math.hypot(e.x - wx, e.z - wz); if (d < s) { a = Math.min(a, d < s - 90 ? 0 : 150 * (d - s + 90) / 90); if (!a) break; } }
    im.data[(j * n + i) * 4 + 3] = a;
  }
  fogX.putImageData(im, 0, 0);
}
function mapRect() {
  if (mapFull || seeMap && !mapOpen) { const s = Math.min(W - 120, H - (mapFull ? 250 : 170)); return { x: (W - s) / 2, y: mapFull ? 84 : (H - s) / 2 - 10, s, k: s / (2 * WORLD) }; }
  const s = Math.min(W * 0.56, H - 240); return { x: (W - s) / 2 + Math.min(120, (W - s) / 4), y: 84, s, k: s / (2 * WORLD) };
}     // a window on the right; the world stays in view
function resize() {
  W = innerWidth; H = innerHeight; const r = Math.min(devicePixelRatio, 2);
  renderer.setSize(W, H, false); if (composer) { composer.setPixelRatio(r); composer.setSize(W, H); }
  sparks.mat.uniforms.scale.value = smoke.mat.uniforms.scale.value = H * r / (2 * Math.tan(camera.fov * Math.PI / 360));
  camera.aspect = W / H; camera.updateProjectionMatrix();
  ov.width = W * r; ov.height = H * r; ctx.setTransform(r, 0, 0, r, 0, 0);
}
addEventListener('resize', resize); resize();
function project(x, y, z) {
  tmp.set(x, y, z).project(camera);
  return tmp.z > 1 || tmp.z < -1 ? null : { x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H };
}
function drawMap(R, full, see) {
  const X = x => R.x + R.k * (x + WORLD), Y = z => R.y + R.k * (z + WORLD);
  if (see) ctx.globalAlpha = 0.28;
  ctx.drawImage(mapImg, R.x, R.y, R.s, R.s); ctx.imageSmoothingEnabled = true; if (!see) ctx.drawImage(fogC, R.x, R.y, R.s, R.s);
  ctx.globalAlpha = see ? 0.8 : 1;
  ctx.strokeStyle = 'rgba(79,240,208,.5)'; ctx.lineWidth = 1; ctx.strokeRect(R.x + 0.5, R.y + 0.5, R.s, R.s);
  if (full) {                              // grid squares 400 m on a side, lettered and numbered
    ctx.strokeStyle = 'rgba(170,255,238,.09)'; ctx.beginPath(); for (let i = 1; i < 6; i++) { seg(R.x + i * R.s / 6, R.y, R.x + i * R.s / 6, R.y + R.s); seg(R.x, R.y + i * R.s / 6, R.x + R.s, R.y + i * R.s / 6); } ctx.stroke();
    ctx.font = '10px ui-monospace, Menlo, monospace'; ctx.fillStyle = 'rgba(170,255,238,.45)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 6; i++) { ctx.fillText('ABCDEF'[i], R.x + (i + 0.5) * R.s / 6, R.y - 8); ctx.fillText(String(i + 1), R.x - 9, R.y + (i + 0.5) * R.s / 6); }
    ctx.strokeStyle = HUDC; ctx.lineWidth = 2; ctx.beginPath(); corners(R.x + R.s / 2, R.y + R.s / 2, R.s / 2 + 5, R.s / 2 + 5, 22); ctx.stroke();
  }
  ctx.font = `${full ? 13 : 9}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of S.pylons) {
    const x = X(p.x), y = Y(p.z), r = full ? 9 : 5, c = p.owner < 0 ? NEUTRAL : TCSS[p.owner];
    if (full) { ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.arc(x, y, sim.CAP_R * R.k, 0, 7); ctx.stroke(); }
    ctx.fillStyle = 'rgba(15,16,28,.85)'; ctx.strokeStyle = c; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (p.p && Math.abs(p.p) < 1) { ctx.strokeStyle = TCSS[p.p > 0 ? 0 : 1]; ctx.beginPath(); ctx.arc(x, y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.abs(p.p) * Math.PI * 2); ctx.stroke(); }
    if (full) { ctx.fillStyle = c; ctx.fillText('ABCDE'[p.i], x, y + 1); }
    if (OBJ.has(p.i)) { ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, r + (full ? 11 : 6), 0, 7); ctx.stroke(); ctx.setLineDash([]); if (full) { ctx.fillStyle = AMBER; ctx.fillText('OBJECTIVE', x, y - r - 20); } }
  }
  for (const e of S.ents) {
    if (e.team === 1 && !sim.sees(0, e)) continue;        // enemies show only near your units or inside Radar range
    const x = X(e.x), y = Y(e.z), r = (KINDS[e.kind].base ? 6 : KINDS[e.kind].hp >= 300 || e.kind === 'howl' ? 3.6 : 2.8) * (full ? 1.5 : 1);
    if (full && e.order && e.team === 0) { ctx.strokeStyle = 'rgba(79,240,208,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X(e.order.x), Y(e.order.z)); ctx.stroke(); }
    ctx.fillStyle = TCSS[e.team];
    if (KINDS[e.kind].base) { ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.fillStyle = '#10131f'; ctx.fillRect(x - r / 2, y - r / 2, r, r); }
    else if (KINDS[e.kind].building) { ctx.strokeStyle = TCSS[e.team]; ctx.lineWidth = 1.5; ctx.strokeRect(x - r, y - r, r * 2, r * 2); if (full && KINDS[e.kind].sight) { ctx.strokeStyle = 'rgba(79,240,208,.18)'; ctx.beginPath(); ctx.arc(x, y, KINDS[e.kind].sight * R.k, 0, 7); ctx.stroke(); } }
    else if (KINDS[e.kind].heli) { ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, 7); ctx.fill(); ctx.strokeStyle = TCSS[e.team]; ctx.lineWidth = 1; ctx.beginPath(); seg(x - r * 1.7, y, x + r * 1.7, y); seg(x, y - r * 1.7, x, y + r * 1.7); ctx.stroke(); }
    else if (KINDS[e.kind].air) { ctx.beginPath(); ctx.moveTo(x + Math.sin(e.yaw) * r * 1.8, y + Math.cos(e.yaw) * r * 1.8); ctx.lineTo(x + Math.sin(e.yaw + 2.4) * r * 1.4, y + Math.cos(e.yaw + 2.4) * r * 1.4); ctx.lineTo(x + Math.sin(e.yaw - 2.4) * r * 1.4, y + Math.cos(e.yaw - 2.4) * r * 1.4); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    if (sel.has(e.id)) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r + 3.5, 0, 7); ctx.stroke(); }
    if (e.id === S.control) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(camYaw) * (r + 16), y + Math.cos(camYaw) * (r + 16)); ctx.stroke();
    }
  }
  if (full && pending && pending !== 'attack') { const b = sim.relays[0]; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(X(b.x), Y(b.z), (pending === 'missile' ? MISSILE.reach : 320) * R.k, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  ctx.globalAlpha = 1;
  for (const p of pings) { ctx.strokeStyle = p.foe ? `rgba(255,61,110,${Math.min(1, 1 - p.t)})` : `rgba(79,240,208,${Math.min(1, 1 - p.t)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(p.x), Y(p.z), 4 + Math.max(0, p.t) * 22, 0, 7); ctx.stroke(); }
}
function drawOverlay(dt) {
  ctx.clearRect(0, 0, W, H);
  for (const p of pings) p.t += dt * 1.6;
  while (pings.length && pings[0].t >= 1) pings.shift();
  for (const id of sel) if (!sim.byId(id)) sel.delete(id);
  const cur = mode === 'cmd' ? { x: cmd.x, z: cmd.z, kind: 'relay' } : me();
  $('#keys').style.display = mapOpen ? 'none' : '';
  gl.style.filter = mapOpen ? 'blur(2px) saturate(.55) brightness(.75)' : ''; fogFrame(dt);
  $('#keys').innerHTML = mode === 'cmd' ? KEYS_CMD : KEYS_UNIT; document.body.style.cursor = mode === 'cmd' && pending ? 'crosshair' : '';
  if (mapOpen) {
    const R = mapRect(); ctx.fillStyle = 'rgba(5,8,14,.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(6,10,16,.9)'; ctx.fillRect(R.x - 26, R.y - 52, R.s + 52, R.s + 106); ctx.strokeStyle = 'rgba(170,255,238,.35)'; ctx.lineWidth = 1; ctx.strokeRect(R.x - 25.5, R.y - 51.5, R.s + 51, R.s + 105);
    ctx.textBaseline = 'middle'; label(mapFull ? 'TACTICAL MAP · FULL' : 'TACTICAL MAP', R.x - 12, R.y - 36, HUDC, 'left', 14); label(`${FAC[0].name.toUpperCase()} · ${$('#clock').textContent} · IN THE ${KINDS[me().kind].name.toUpperCase()}`, R.x + R.s + 12, R.y - 36, HUDD, 'right', 11);
    drawMap(R, true);
    { const hx = (mouse.x - R.x) / R.k - WORLD, hz = (mouse.y - R.y) / R.k - WORLD; let hov = null, hd = 26 / R.k; for (const u of S.ents) { if (u.team === 1 && !sim.sees(0, u)) continue; const d = Math.hypot(u.x - hx, u.z - hz); if (d < hd) { hd = d; hov = u; } }
      if (hov) { const U = KINDS[hov.kind]; label(`${hov.team ? 'ENEMY ' : ''}${U.name.toUpperCase()} · HULL ${Math.max(0, Math.ceil(hov.hp))}/${U.hp}${hov.team ? '' : ' · DOUBLE-CLICK TO TAKE THE SEAT'}`, mouse.x + 14, mouse.y - 14, hov.team ? TCSS[1] : '#fff', 'left', 11); } }
    if (mouse.down) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(mouse.down.x, mouse.down.y, mouse.x - mouse.down.x, mouse.y - mouse.down.y); }
    ctx.fillStyle = pending ? AMBER : '#b7a99c'; ctx.textAlign = 'center'; ctx.font = '12px ui-monospace, Menlo, monospace';
    ctx.fillText(pending ? (pending === 'attack' ? 'ATTACK-MOVE: click the destination' : pending === 'missile' ? 'MISSILE: click the target' : `PLACE ${KINDS[pending].name.toUpperCase()}: click inside the ring`) : `${sel.size} SELECTED`, R.x + R.s / 2, R.y - 36);
    ctx.fillStyle = '#b7a99c'; ctx.fillText('drag select · right-click send · A attack-move · S stop · Q all', R.x + R.s / 2, R.y + R.s + 20);
    ctx.fillText('double-click a unit to take its seat · 6 7 8 X then click · wheel in to the field', R.x + R.s / 2, R.y + R.s + 37);
    return;
  }
  ctx.font = '11px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of S.pylons) {
    const s = project(p.x, p.y + 78, p.z); if (!s) continue;
    const c = p.owner < 0 ? NEUTRAL : TCSS[p.owner], d = Math.hypot(p.x - cur.x, p.z - cur.z);
    ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.fillStyle = 'rgba(15,16,28,.7)';
    ctx.beginPath(); ctx.moveTo(s.x, s.y - 10); ctx.lineTo(s.x + 10, s.y); ctx.lineTo(s.x, s.y + 10); ctx.lineTo(s.x - 10, s.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c; ctx.fillText('ABCDE'[p.i], s.x, s.y + 1);
    if (p.p && Math.abs(p.p) < 1) { ctx.strokeStyle = TCSS[p.p > 0 ? 0 : 1]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(s.x, s.y, 15, -Math.PI / 2, -Math.PI / 2 + Math.abs(p.p) * Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(241,233,223,.75)'; ctx.fillText(`${Math.round(d)} m`, s.x, s.y - 20);
    if (OBJ.has(p.i)) { ctx.fillStyle = AMBER; ctx.fillText('OBJECTIVE', s.x, s.y - 34); ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s.x, s.y, 20, 0, 7); ctx.stroke(); }
  }
  for (const e of S.ents) {
    if (e.id === S.control || (mode === 'cmd' && e.team === 1 && !sim.sees(0, e))) continue;
    const d = Math.hypot(e.x - cur.x, e.z - cur.z), K = KINDS[e.kind];
    if (d > 800 && !KINDS[e.kind].base) continue;
    const s = project(e.x, e.y + K.radius + (KINDS[e.kind].base ? 22 : 4), e.z); if (!s) continue;
    const w = KINDS[e.kind].base ? 70 : 30;
    ctx.fillStyle = 'rgba(10,10,20,.6)'; ctx.fillRect(s.x - w / 2, s.y - 2, w, 4);
    ctx.fillStyle = e.hitT > 0 ? '#fff' : TCSS[e.team]; ctx.fillRect(s.x - w / 2, s.y - 2, w * clamp(e.hp / K.hp, 0, 1), 4);
    if (K.shield) { ctx.fillStyle = '#bfe6ff'; ctx.fillRect(s.x - w / 2, s.y - 5, w * clamp(e.sh / K.shield, 0, 1), 2); }
    if (sel.has(e.id)) { ctx.fillStyle = '#fff'; ctx.fillRect(s.x - 2, s.y - 9, 4, 4); }
    if (KINDS[e.kind].base) { ctx.fillStyle = TCSS[e.team]; ctx.fillText(`${e.team ? 'ENEMY' : 'YOUR'} ${KINDS[e.kind].name.toUpperCase()} · ${Math.round(d)} m`, s.x, s.y - 12); }
  }
  if (mode === 'cmd') {
    ctx.lineWidth = 1.5;
    for (const id of sel) { const u = sim.byId(id), p = u && screenOf(u); if (!p) continue; const r = clamp(KINDS[u.kind].radius * 900 / Math.max(60, Math.hypot(u.x - camera.position.x, u.y - camera.position.y, u.z - camera.position.z)), 7, 60); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.6, 0, 0, 7); ctx.stroke(); }
    if (mouse.down) { ctx.strokeStyle = TCSS[0]; ctx.fillStyle = 'rgba(79,240,208,.08)'; ctx.fillRect(mouse.down.x, mouse.down.y, mouse.x - mouse.down.x, mouse.y - mouse.down.y); ctx.strokeRect(mouse.down.x, mouse.down.y, mouse.x - mouse.down.x, mouse.y - mouse.down.y); }
    if (pending) { ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(pending === 'attack' ? 'attack-move: click the ground' : pending === 'missile' ? 'missile: click the target' : `place ${KINDS[pending].name}: click near your ${BASE}`, mouse.x + 16, mouse.y + 18); ctx.textAlign = 'center'; }
  } else drawSeat(cur, dt, performance.now());
  if (seeMap && mode === 'unit') { const R = mapRect(); drawMap(R, true, true); ctx.textBaseline = 'middle'; label('MAP · M closes · Tab to give orders · Ctrl+M base and full map', R.x + R.s / 2, R.y + R.s + 16, HUDD); }
  else drawMap({ x: W - 194, y: H - 194, s: 180, k: 180 / (2 * WORLD) }, false);
  if (!AUTO || Q.has('gauge')) drawGauge();
}

// the gauge on the left edge: which of the three levels you are on
function drawGauge() {
  const L = level(), x = 22, y0 = H / 2 - 44, names = ['SEAT', 'FIELD', 'MAP'];
  ctx.textBaseline = 'middle'; ctx.beginPath(); seg(x, y0, x, y0 + 88); ink(HUDD, 1);
  for (let i = 0; i < 3; i++) { const y = y0 + 88 - i * 44, on = i === L; ctx.beginPath(); seg(x - (on ? 9 : 5), y, x + (on ? 9 : 5), y); ink(on ? '#fff' : HUDD, on ? 2.5 : 1); label(names[i], x + 16, y, on ? '#fff' : HUDD, 'left', on ? 12 : 10); }
  label('T ▲  G ▼', x + 16, y0 + 106, HUDD, 'left', 9); label('or wheel', x + 16, y0 + 119, HUDD, 'left', 9);
}
// the demo mission: ten objectives that walk through the three levels
const baseStart = { x: sim.relays[0].x, z: sim.relays[0].z }, army0 = sim.army(0).length, UN = FAC[0].units.map(k => KINDS[k].name);
const BRIEF = [
  ['SEAT', `You are in your ${BASE}. Drive it a little: W A S D, the mouse looks.`, () => Math.hypot(sim.relays[0].x - baseStart.x, sim.relays[0].z - baseStart.z) > 12],
  ['SEAT', `Raise two units: keys 1 to 5 (${UN.slice(0, 3).join(', ')}...).`, () => sim.army(0).length >= army0 + 2],
  ['FIELD', 'Roll the wheel back: you rise above the fight. Drag a box around three of your units.', () => level() === 1 && stats.fieldSelect >= 3],
  ['MAP', 'Roll back again: the whole war. Right-click a pylon to send the selection there.', () => stats.mapOrders > 0],
  ['MAP', 'Hold a pylon: keep more of your machines beside it than the enemy has.', () => sim.owned(0) >= 1],
  ['MAP', `Press 6, then click near your ${BASE} to place a Power Station.`, () => S.ents.some(e => e.team === 0 && e.kind === 'power') || S.teams[0].queue.some(q => q.kind === 'power')],
  ['FIELD', 'Roll the wheel in over your units. Select them, press A and click: attack-move toward the enemy.', () => stats.fieldAttack],
  ['SEAT', 'Roll in once more on one unit to sit in it. Destroy an enemy yourself: a driven unit hits harder.', () => stats.kills >= 1],
  ['SEAT', 'Press Z: launch a cruise missile and fly it into the enemy. Click detonates.', () => stats.flew && !KINDS[me().kind].guided],
  ['ALL', `Bring down the enemy ${FOEBASE}. Use the map for the war, the field for the fight, the seat for the kill.`, () => S.over && S.winner === 0],
];
let briefI = Q.has('nobrief') || AUTO || MI.id !== 1 ? BRIEF.length : 0, briefT = 0, briefShown = -1;
function briefFrame(dt) {
  if (!running || briefI >= BRIEF.length) { if (briefShown !== briefI) { briefShown = briefI; $('#brief').hidden = true; } return; }
  if ((briefT -= dt) <= 0) { briefT = 0.25; if (BRIEF[briefI][2]()) { briefI++; sfx.chime(); if (briefI >= BRIEF.length) say('Demo complete.', TCSS[0]); } }
  if (briefShown !== briefI && briefI < BRIEF.length) { briefShown = briefI; const b = BRIEF[briefI]; $('#brief').hidden = false; $('#brief').innerHTML = `<small>OBJECTIVE ${briefI + 1} / ${BRIEF.length} · <b class="lv${b[0]}">${b[0]}</b></small>${b[1]}`; $('#brief').classList.remove('new'); void $('#brief').offsetWidth; $('#brief').classList.add('new'); }
}
let wheelN = 1, zoomMouse = false;
let hudT = 0;
function hud(dt) {
  if ((hudT -= dt) > 0) return; hudT = 0.1;
  const T = S.teams[0], e = me(), K = KINDS[e.kind], n = sim.army(0).length;
  $('#energy').textContent = Math.floor(T.energy);
  $('#income').textContent = `+${sim.income(0).toFixed(0)}/s`;
  $('#pyl').textContent = `${sim.owned(0)} you · ${sim.owned(1)} enemy`;
  $('#units').textContent = `${n} / ${CAP}`;
  $('#clock').textContent = `${Math.floor(S.time / 60)}:${String(Math.floor(S.time % 60)).padStart(2, '0')}`;
  $('#fps').textContent = `${Math.round(fpsNow)} fps`;
  { const M = S.mission, fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    if (M.type === 'hold') {
      const names = M.pylons.map(i => 'ABCDE'[i]).join(' and '), st = S.holder === 0 ? 'YOU HOLD IT' : S.holder === 1 ? 'THE ENEMY HOLDS IT' : 'NOBODY HOLDS IT';
      $('#objective').innerHTML = `<small>OBJECTIVE · MISSION ${MI.id}</small>Hold pylon ${names} for ${fmt(M.need)}<em>or destroy the enemy ${FOEBASE}</em><div class="st s${S.holder}">${st}</div>`
        + `<div class="clock"><span>You</span><div class="bar"><i style="width:${clamp(S.hold[0] / M.need, 0, 1) * 100}%"></i></div><span>${fmt(S.hold[0])}</span></div>`
        + `<div class="clock foe"><span>Enemy</span><div class="bar"><i style="width:${clamp(S.hold[1] / M.need, 0, 1) * 100}%"></i></div><span>${fmt(S.hold[1])}</span></div>`;
    } else $('#objective').innerHTML = `<small>OBJECTIVE · MISSION ${MI.id}</small>Destroy the enemy ${FOEBASE}<em>and keep your ${BASE} alive</em>`;
  }
  $('#vsh').parentNode.style.display = K.shield && mode === 'unit' ? '' : 'none'; if (K.shield) $('#vsh').style.width = `${clamp(e.sh / K.shield, 0, 1) * 100}%`;
  $('#vname').textContent = mapOpen ? 'Map' : mode === 'cmd' ? 'Field view' : K.name; $('#vhp').style.width = mode === 'cmd' ? '0' : `${clamp(e.hp / K.hp, 0, 1) * 100}%`;
  if (mode === 'cmd') { const by = {}; for (const id of sel) { const u = sim.byId(id); if (u) by[KINDS[u.kind].name] = (by[KINDS[u.kind].name] || 0) + 1; } $('#vsub').textContent = sel.size ? Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ') : 'nothing selected'; }
  else $('#vsub').textContent = `hull ${Math.max(0, Math.ceil(e.hp))} / ${K.hp} · Tab opens the map`;
  const er = sim.relays[1]; $('#foehp').style.width = `${clamp(er.hp / KINDS[er.kind].hp, 0, 1) * 100}%`;
  const q = T.queue[0];
  for (const b of document.querySelectorAll('#build button')) {
    const k = b.dataset.k;
    if (k === 'missile' || k === 'fly') { b.classList.toggle('off', T.energy < MISSILE.cost || T.strikeCd > 0); b.classList.toggle('on', pending === 'missile' && k === 'missile'); b.querySelector('i').style.width = T.strikeCd > 0 ? `${(1 - T.strikeCd / MISSILE.cooldown) * 100}%` : '0'; continue; }
    b.classList.toggle('on', pending === k);
    b.classList.toggle('off', T.energy < KINDS[k].cost || (!KINDS[k].building && n + T.queue.filter(x => !KINDS[x.kind].building).length >= CAP));
    b.querySelector('i').style.width = q && q.kind === k ? `${(1 - q.t / q.of) * 100}%` : '0';
  }
  $('#queue').textContent = T.queue.length ? `building ${T.queue.length}` : '';
  if (S.over && $('#end').hidden) {
    $('#end').hidden = false; if (locked()) document.exitPointerLock();
    const won = S.winner === 0, t = $('#clock').textContent;
    $('#endt').textContent = won ? 'VICTORY' : 'DEFEAT'; $('#endt').style.color = TCSS[won ? 0 : 1];
    $('#endp').textContent = S.won === 'hold' ? (won ? `You held the objective for the full time. Mission ${MI.id} complete in ${t}, against the ${LEVEL} commander.` : `The enemy held the objective for the full time. Mission ${MI.id} lost after ${t}.`) : won ? `You destroyed the enemy ${FOEBASE} in ${t}, against the ${LEVEL} commander.` : `The enemy destroyed your ${BASE} after ${t}.`;
  }
}

let last = performance.now(), frames = 0, fpsNow = 60;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); fpsNow += (1000 / Math.max(1, now - last) - fpsNow) * 0.05; last = now; frames++;
  if (running && !S.over) sim.step(dt, readInput());
  commandFrame(dt); handleEvents(); syncScene(dt, now); fxFrame(dt, now); lifeFrame(dt, now); updateCamera(dt); briefFrame(dt); soundFrame(dt);
  if (grade) grade.uniforms.time.value = now * 0.001;
  if (composer) composer.render(); else renderer.render(scene, camera);
  drawOverlay(dt); hud(dt);
}
requestAnimationFrame(frame);
window.__game = { mission: MI, difficulty: LEVEL, levelUp, levelDown, audio: () => !!ac, level, wheel: out => wheelStep(out, performance.now() + 1e6 * (wheelN++)), brief: () => briefI, stats, eyesOn, zoomed: () => zoom || zoomMouse, screenOf, MINI, cmd, state: () => ({ mode, pending, fp, mapOpen, glass: seeMap, mapFull }), mapRect, sim, S, errors, enter, tryBuild, sendHere, sel, frames: () => frames, set: o => { if ('map' in o) mapOpen = o.map; if ('yaw' in o) camYaw = o.yaw; if ('pitch' in o) camPitch = o.pitch; if ('fire' in o) firing = o.fire; }, keys };
if (Q.has('smoke')) import('./test/smoke.js');
