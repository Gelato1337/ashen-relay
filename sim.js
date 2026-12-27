// Ashen Relay: game rules. No rendering in this file, so whole matches can run in node.
// Convention: yaw 0 faces +z; forward = (sin yaw, 0, cos yaw); right = (-cos yaw, 0, sin yaw).

export const WORLD = 1200;      // half of the map side
export const WATER = -16;       // brine level; ground units hover over it
export const UNIT_CAP = 16;
export const KINDS = {
  relay:  { name: 'Relay',  base: true, hp: 3000, speed: 11, range: 260, dmg: 14, reload: 0.35, pspeed: 260, radius: 16,  hover: 42,  turn: 1.2 },
  skiff:  { name: 'Skiff',  cost: 120, build: 3, hp: 160, speed: 38, range: 170, dmg: 12, reload: 0.6,  pspeed: 240, radius: 5,   hover: 2.5, turn: 2.6 },
  kite:   { name: 'Kite',   cost: 200, build: 4, hp: 110, speed: 68, range: 160, dmg: 8,  reload: 0.22, pspeed: 300, radius: 5,   hover: 38,  turn: 2.2, air: true },
  lancer: { name: 'Lancer', cost: 260, build: 5, hp: 320, speed: 22, range: 310, dmg: 60, reload: 2.4,  pspeed: 320, radius: 6.5, hover: 3,   turn: 1.6, big: true },
  // Tideborn: cheap, many, short reach; everything heals when left alone for a few seconds
  bell:     { name: 'Bell',     base: true, hp: 2600, regen: 5, speed: 13, range: 230, dmg: 11, reload: 0.3, pspeed: 240, radius: 16, hover: 42, turn: 1.2 },
  mote:     { name: 'Mote',     cost: 70,  build: 2,   hp: 76,  regen: 4,  speed: 46, range: 125, dmg: 6,  reload: 0.3,  pspeed: 230, radius: 4,   hover: 2,  turn: 3.2 },
  lantern:  { name: 'Lantern',  cost: 150, build: 3.5, hp: 75,  regen: 4,  speed: 60, range: 210, dmg: 0,  reload: 1,    pspeed: 200, radius: 4.5, hover: 30, turn: 2.6, air: true, burst: { dmg: 95, r: 30 } },
  thresher: { name: 'Thresher', cost: 240, build: 5,   hp: 380, regen: 5, speed: 30, range: 85,  dmg: 20, reload: 0.28, pspeed: 220, radius: 7,   hover: 3,  turn: 2 },
  // Drifters (human): fast and fragile, hit hard and slowly; the Howl lobs shells over hills
  windhold: { name: 'Windhold', base: true, hp: 2700, speed: 24, range: 240, dmg: 12, reload: 0.3, pspeed: 260, radius: 16, hover: 42, turn: 1.6 },
  runner:   { name: 'Runner',  cost: 90,  build: 2.5, hp: 90,  speed: 58, range: 150, dmg: 18, reload: 1.1, pspeed: 280, radius: 4.5, hover: 2.2, turn: 3.4 },
  shrike:   { name: 'Shrike',  cost: 190, build: 4,   hp: 90,  speed: 80, range: 170, dmg: 27, reload: 1.4, pspeed: 240, radius: 5,   hover: 40,  turn: 2.4, air: true, splash: 12, big: true },
  howl:     { name: 'Howl',    cost: 240, build: 5,   hp: 150, speed: 30, range: 380, dmg: 48, reload: 3.2, pspeed: 115, radius: 6,   hover: 2.6, turn: 1.8, splash: 22, lob: true, big: true },
  // Concord (human): few and costly; shields soak damage and recharge, the Halo mends what is near it
  arc:      { name: 'Arc',     base: true, hp: 2800, shield: 300, speed: 9, range: 270, dmg: 15, reload: 0.35, pspeed: 300, radius: 16, hover: 42, turn: 1.2 },
  warden:   { name: 'Warden',  cost: 190, build: 4,   hp: 150, shield: 65,  speed: 32, range: 180, dmg: 12, reload: 0.5, pspeed: 300, radius: 5,   hover: 2.8, turn: 2.4 },
  halo:     { name: 'Halo',    cost: 210, build: 4.5, hp: 100, shield: 60,  speed: 55, range: 150, dmg: 0,  reload: 1,   pspeed: 300, radius: 4.5, hover: 26,  turn: 2.4, air: true, heal: { r: 60, rate: 8 } },
  bastion:  { name: 'Bastion', cost: 380, build: 7,   hp: 360, shield: 130, speed: 18, range: 260, dmg: 7,  reload: 0.2, pspeed: 340, radius: 7,   hover: 3.2, turn: 1.4 },
  // more aircraft: helicopters hover and can stop in the air, jets never stop
  gyre:     { name: 'Gyre',    cost: 230, build: 4.5, hp: 190, speed: 44, range: 190, dmg: 8,  reload: 0.2,  pspeed: 300, radius: 5.5, hover: 24, turn: 2.2, air: true, heli: true },
  gale:     { name: 'Gale',    cost: 170, build: 3.5, hp: 105, speed: 56, range: 155, dmg: 24, reload: 1.2,  pspeed: 240, radius: 4.5, hover: 22, turn: 2.8, air: true, heli: true, splash: 10 },
  javelin:  { name: 'Javelin', cost: 240, build: 4.5, hp: 90,  shield: 40, speed: 96, range: 190, dmg: 15, reload: 0.3, pspeed: 340, radius: 5, hover: 46, turn: 2.0, air: true },
  drone:    { name: 'Drone',   cost: 45,  build: 1.2, hp: 28,  speed: 62, range: 115, dmg: 4,  reload: 0.25, pspeed: 260, radius: 2.6, hover: 14, turn: 3.6, air: true, heli: true },
  // a missile the player flies: it goes off on fire, on touching ground or an enemy, or when its fuel runs out
  cruise:   { name: 'Cruise Missile', guided: true, air: true, hp: 30, speed: 150, range: 0, dmg: 0, reload: 1, pspeed: 1, radius: 3, hover: 40, turn: 2, fuel: 22, burst: { dmg: 260, r: 45, baseMul: 0.25 } },
  // buildings, the same for every faction; they are placed near the base and never move
  power:    { name: 'Power Station', building: true, cost: 250, build: 8, hp: 500, income: 6, speed: 0, range: 0, dmg: 0, reload: 1, pspeed: 1, radius: 9, hover: 6, turn: 0 },
  radar:    { name: 'Radar',         building: true, cost: 150, build: 6, hp: 300, sight: 900, speed: 0, range: 0, dmg: 0, reload: 1, pspeed: 1, radius: 7, hover: 6, turn: 0 },
  gun:      { name: 'Gun Station',   building: true, cost: 280, build: 8, hp: 420, speed: 0, range: 270, dmg: 10, reload: 0.25, pspeed: 320, radius: 8, hover: 6, turn: 0 },
};
export const BUILDINGS = ['power', 'radar', 'gun'], BUILD_CAP = 6, BUILD_REACH = 320;
// a missile launched from the base at any point in reach: wrecks units and buildings, does little to a base
export const MISSILE = { cost: 300, cooldown: 20, dmg: 260, splash: 45, reach: 1500, speed: 190, baseMul: 0.25 };
export const FACTIONS = {
  foundry: { id: 'foundry', name: 'Foundry', human: true, base: 'relay', units: ['skiff', 'kite', 'lancer', 'gyre', 'drone'], cap: 16, start: ['skiff', 'skiff'], rush: 8,
    cycle: ['skiff', 'drone', 'skiff', 'kite', 'skiff', 'lancer', 'gyre'] },
  drift: { id: 'drift', name: 'Drifters', human: true, base: 'windhold', units: ['runner', 'shrike', 'howl', 'gale', 'drone'], cap: 18, start: ['runner', 'runner', 'runner'], rush: 9,
    cycle: ['runner', 'drone', 'runner', 'shrike', 'runner', 'howl', 'gale'] },
  concord: { id: 'concord', name: 'Concord', human: true, base: 'arc', units: ['warden', 'halo', 'bastion', 'javelin', 'drone'], cap: 11, start: ['warden', 'warden'], rush: 7,
    cycle: ['warden', 'drone', 'warden', 'halo', 'warden', 'bastion', 'javelin'] },
  tide: { id: 'tide', name: 'Tideborn', base: 'bell', units: ['mote', 'lantern', 'thresher'], cap: 20, start: ['mote', 'mote', 'mote'], rush: 12,
    cycle: ['mote', 'mote', 'lantern', 'mote', 'thresher', 'mote', 'lantern'] },
};
const BASES = [{ x: -800, z: -700 }, { x: 800, z: 700 }];
const PYLON_AT = [[-480, -420], [420, -420], [0, 0], [-420, 420], [480, 420]];
const CAP_R = 80;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// Missions. 1: destroy the enemy base. 2: own the centre pylon until your clock reaches the time, or destroy the enemy
// base; the enemy has the same clock and the same two ways to win.
export const MISSIONS = {
  1: { id: 1, name: 'Breakthrough', type: 'assault', seed: 7 },
  2: { id: 2, name: 'The Crossing', type: 'hold', pylons: [2], need: 180, seed: 11 },
};
// How the computer commander plays at each level. All three follow the same rules as the player; only the easy and
// medium ones get less income. think: seconds between decisions. rush: extra units wanted before attacking.
// after: no attack before this time. go / flee: strength against what it can see, needed to attack / low enough to fall back.
export const DIFF = {
  easy:   { mul: 0.5,  think: 5,   rush: 4, after: 480, missiles: false, bank: 250, guns: 0, power: 1, radar: false, defend: false, retreat: false, counter: false, group: false, go: 0,   flee: 0,    squad: 1, guard: 1 },
  medium: { mul: 0.85, think: 2.5, rush: 0, after: 240, missiles: true,  bank: 250, guns: 1, power: 1, radar: false, defend: true,  retreat: false, counter: false, group: true,  go: 0.9, flee: 0,    squad: 2, guard: 2 },
  hard:   { mul: 1,    think: 1.2, rush: -1, after: 210, missiles: true, bank: 100, guns: 0, power: 5, radar: true,  defend: false, retreat: true,  counter: false, group: true,  go: 1.4, flee: 0.3, squad: 1, guard: 1, mass: true, eco: true },      // found by self-play search (test/train.mjs), checked on fresh terrain
};
export function createSim(seed = 7, opt = {}) {
  const fac = (opt.factions || ['foundry', 'tide']).map(f => FACTIONS[f]);
  let rs = seed >>> 0;
  const rnd = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------- terrain ----------
  const hash = (ix, iz) => { let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const noise = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  };
  const raw = (x, z) => (noise(x / 380, z / 380) - 0.5) * 150 + (noise(x / 140 + 9, z / 140 + 3) - 0.5) * 60 + (noise(x / 45 + 31, z / 45 + 17) - 0.5) * 14;
  const pads = [...BASES.map(b => ({ x: b.x, z: b.z, r: 170 })), ...PYLON_AT.map(p => ({ x: p[0], z: p[1], r: 90 }))];
  for (const p of pads) p.h = Math.max(raw(p.x, p.z), WATER + 6);
  function height(x, z) {
    let h = raw(x, z);
    for (const p of pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r) { let w = 1 - d / p.r; w = w * w * (3 - 2 * w); h += (p.h - h) * Math.min(1, w * 1.6); }
    }
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m > WORLD - 120) h += (m - (WORLD - 120)) * 0.9;   // rim of hills around the map
    return h;
  }
  const ground = (x, z) => Math.max(height(x, z), WATER);
  function rayGround(ox, oy, oz, dx, dy, dz, max = 900) {
    for (let t = 0; t < max; t += 5) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (y < ground(x, z)) return { x, y, z, t, hit: true };
    }
    return { x: ox + dx * max, y: oy + dy * max, z: oz + dz * max, t: max, hit: false };
  }

  // ---------- state ----------
  const S = {
    time: 0, ents: [], proj: [], events: [], over: false, winner: -1, control: 0,
    pylons: PYLON_AT.map(([x, z], i) => ({ i, x, z, y: 0, owner: -1, p: 0 })),
    teams: [
      { energy: 320, queue: [], ai: false, aiT: 1, cyc: 0, attack: false, mul: 1, diff: opt.diff0 || 'medium' },
      { energy: 320, queue: [], ai: true, aiT: 1, cyc: 0, attack: false, mul: (DIFF[opt.difficulty] || DIFF.medium).mul, diff: DIFF[opt.difficulty] ? opt.difficulty : 'medium' },
    ],
    mission: Object.assign({ type: 'assault' }, typeof opt.mission === 'object' ? opt.mission : MISSIONS[opt.mission] || {}), hold: [0, 0], holder: -1,
  };
  for (const p of S.pylons) p.y = ground(p.x, p.z);
  const ev = (t, o) => { if (S.events.length < 400) S.events.push(Object.assign({ t }, o)); };
  let nextId = 1;
  const byId = id => { if (!id) return null; for (const e of S.ents) if (e.id === id) return e.alive ? e : null; return null; };

  function spawn(kind, team, x, z) {
    const K = KINDS[kind], o = BASES[1 - team], yaw = Math.atan2(o.x - x, o.z - z);
    const e = { id: nextId++, kind, team, x, z, y: ground(x, z) + K.hover, yaw, pitch: 0, aimYaw: yaw, aimPitch: 0,
      hp: K.hp, sh: K.shield || 0, cd: rnd(), scan: rnd() * 0.3, order: null, home: { x, z }, target: 0, alive: true, hitT: 0 };
    S.ents.push(e);
    return e;
  }
  const relays = BASES.map((b, t) => spawn(fac[t].base, t, b.x, b.z));
  S.control = relays[0].id;
  for (let t = 0; t < 2; t++) fac[t].start.forEach((k, i, all) => {
    const a = relays[t].yaw + (i - (all.length - 1) / 2) * 0.9;
    spawn(k, t, BASES[t].x + Math.sin(a) * 45, BASES[t].z + Math.cos(a) * 45);
  });

  const army = t => S.ents.filter(e => e.alive && e.team === t && !KINDS[e.kind].base && !KINDS[e.kind].building && !KINDS[e.kind].guided);
  const buildings = t => S.ents.filter(e => e.alive && e.team === t && KINDS[e.kind].building);
  const owned = t => S.pylons.filter(p => p.owner === t).length;
  const income = t => (4 + 5 * owned(t) + buildings(t).reduce((a, e) => a + (KINDS[e.kind].income || 0), 0)) * S.teams[t].mul;

  function build(t, kind, x, z) {
    const T = S.teams[t], K = KINDS[kind];
    if (K && K.building && relays[t].alive) {
      const b = relays[t], mine = buildings(t), queued = T.queue.filter(q => KINDS[q.kind].building);
      if (x == null) { const a = rnd() * 6.283, r = 70 + rnd() * 90; x = b.x + Math.cos(a) * r; z = b.z + Math.sin(a) * r; }   // the computer picks a spot by its base
      if (T.energy < K.cost) return 'Not enough energy';
      if (mine.length + queued.length >= BUILD_CAP) return 'Building limit reached';
      if (Math.hypot(x - b.x, z - b.z) > BUILD_REACH) return `Too far from your ${KINDS[b.kind].name}`;
      if (height(x, z) < WATER + 1) return 'Cannot build on the brine';
      if (mine.concat(queued).some(o => Math.hypot(o.x - x, o.z - z) < 24) || S.pylons.some(p => Math.hypot(p.x - x, p.z - z) < 24)) return 'Too close to another structure';
      if (T.queue.length >= 5) return 'Build queue full';
      T.energy -= K.cost; T.queue.push({ kind, t: K.build, of: K.build, x, z });
      return '';
    }
    if (!K || !fac[t].units.includes(kind) || !relays[t].alive) return 'no';
    if (T.energy < K.cost) return 'Not enough energy';
    if (army(t).length + T.queue.filter(q => !KINDS[q.kind].building).length >= fac[t].cap) return 'Unit limit reached';
    if (T.queue.length >= 5) return 'Build queue full';
    T.energy -= K.cost; T.queue.push({ kind, t: K.build, of: K.build });
    return '';
  }
  function strike(t, x, z) {
    const T = S.teams[t], b = relays[t];
    if (!b.alive) return 'no';
    if (T.strikeCd > 0) return `Missile ready in ${Math.ceil(T.strikeCd)} s`;
    if (T.energy < MISSILE.cost) return 'Not enough energy';
    let dx = x - b.x, dz = z - b.z; const d = Math.hypot(dx, dz) || 1;
    if (d > MISSILE.reach) return 'Out of missile reach';
    const G = 70, Tf = Math.max(2.5, d / MISSILE.speed), y0 = b.y + 20;
    T.energy -= MISSILE.cost; T.strikeCd = MISSILE.cooldown;
    S.proj.push({ x: b.x, y: y0, z: b.z, vx: dx / Tf, vy: (ground(x, z) - y0) / Tf + 0.5 * G * Tf, vz: dz / Tf, g: G, life: Tf + 2,
      dmg: MISSILE.dmg, team: t, big: true, splash: MISSILE.splash, missile: true, baseMul: MISSILE.baseMul, tx: x, tz: z });
    ev('launch', { x: b.x, y: y0, z: b.z, team: t, tx: x, tz: z, eta: Tf });
    return '';
  }
  function launchGuided(t) {     // the same missile, flown by hand
    const T = S.teams[t], b = relays[t];
    if (!b.alive) return 'no';
    if (T.strikeCd > 0) return `Missile ready in ${Math.ceil(T.strikeCd)} s`;
    if (T.energy < MISSILE.cost) return 'Not enough energy';
    T.energy -= MISSILE.cost; T.strikeCd = MISSILE.cooldown;
    const e = spawn('cruise', t, b.x, b.z); e.y = b.y + 26; e.yaw = e.aimYaw = b.yaw; e.fuel = KINDS.cruise.fuel;
    if (t === 0) S.control = e.id;
    ev('launch', { x: e.x, y: e.y, z: e.z, team: t, guided: true, id: e.id });
    return '';
  }
  function detonate(id) { const e = byId(id); if (e && e.team === 0 && KINDS[e.kind].burst) burst(e); }
  function release() { S.control = 0; }
  function stop(ids) { for (const e of ids.map(byId)) if (e && e.team === 0) { e.order = null; e.home = { x: e.x, z: e.z }; } }
  function order(ids, x, z, am = true) {
    x = clamp(x, -WORLD + 60, WORLD - 60); z = clamp(z, -WORLD + 60, WORLD - 60);
    const list = ids.map(byId).filter(e => e && e.team === 0 && e.id !== S.control && !KINDS[e.kind].building);
    list.forEach((e, i) => {   // spread arrivals on a small spiral so a group does not stack on one point
      const a = i * 2.4, r = KINDS[e.kind].base ? 0 : 9 * Math.sqrt(i);
      e.order = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, am };
    });
    return list.length;
  }
  function possess(id) {
    const e = byId(id);
    if (!e || e.team !== 0) return false;
    S.control = id; e.order = null; return true;
  }

  // ---------- combat ----------
  function fire(e, tx, ty, tz, spread, mult, reach) {
    const K = KINDS[e.kind], oy = e.y + (K.base ? -8 : 1.5);
    if (K.lob) {             // a shell thrown in an arc that lands on the target point
      let lx = tx - e.x, lz = tz - e.z, ld = Math.hypot(lx, lz) || 1; const max = K.range * 1.15, G = 70;
      if (ld > max) { lx *= max / ld; lz *= max / ld; ld = max; ty = ground(e.x + lx, e.z + lz); }
      lx += (rnd() - 0.5) * spread * ld * 1.5; lz += (rnd() - 0.5) * spread * ld * 1.5;
      const T = Math.max(0.5, ld / K.pspeed);
      S.proj.push({ x: e.x, y: oy + 2, z: e.z, vx: lx / T, vy: (ty - oy - 2) / T + 0.5 * G * T, vz: lz / T, g: G,
        life: T + 1.5, dmg: K.dmg * mult, team: e.team, big: true, splash: K.splash, kind: e.kind, pl: e.id === S.control });
      e.cd = K.reload; ev('shot', { x: e.x, y: oy, z: e.z, kind: e.kind, team: e.team });
      return;
    }
    let dx = tx - e.x, dy = ty - oy, dz = tz - e.z, d = Math.hypot(dx, dy, dz) || 1;
    dx = dx / d + (rnd() - 0.5) * spread; dy = dy / d + (rnd() - 0.5) * spread * 0.6; dz = dz / d + (rnd() - 0.5) * spread;
    d = Math.hypot(dx, dy, dz); dx /= d; dy /= d; dz /= d;
    const m = K.radius * 0.8;
    S.proj.push({ x: e.x + dx * m, y: oy + dy * m, z: e.z + dz * m, vx: dx * K.pspeed, vy: dy * K.pspeed, vz: dz * K.pspeed,
      life: K.range * reach / K.pspeed, dmg: K.dmg * mult, team: e.team, big: !!K.big, splash: K.splash || 0, kind: e.kind, pl: e.id === S.control });
    e.cd = K.reload;
    ev('shot', { x: e.x, y: oy, z: e.z, kind: e.kind, team: e.team, pl: e.id === S.control });
  }
  function damage(e, dmg) {
    if (!e.alive) return;
    if (e.id === S.control) dmg *= 0.7;       // a unit you drive is tougher
    if (e.sh > 0) {                           // shields take the damage first
      const a = Math.min(e.sh, dmg); e.sh -= a; dmg -= a; e.hitT = 0.25;
      ev('shield', { id: e.id, x: e.x, y: e.y, z: e.z, r: KINDS[e.kind].radius, team: e.team, down: e.sh <= 0 });
      if (dmg <= 0) return;
    }
    e.hp -= dmg; e.hitT = 0.25;
    if (e.hp <= 0) {
      e.alive = false;
      ev('boom', { x: e.x, y: e.y, z: e.z, big: !!KINDS[e.kind].base, kind: e.kind, team: e.team });
      if (KINDS[e.kind].base) { S.over = true; S.winner = 1 - e.team; }
      else if (e.id === S.control) { S.control = 0; ev('ejected', { kind: e.kind }); }
    }
  }
  function clear(a, b) {     // true when no hill stands between the two
    const n = Math.max(4, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 14)), ay = a.y + 1.5;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (ay + (b.y - ay) * t < ground(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }
  function burst(e) {        // a Lantern goes off: everything hostile close by is hurt, the Lantern is gone
    const B = KINDS[e.kind].burst, mult = e.id === S.control && !KINDS[e.kind].guided ? 1.5 : 1;
    e.alive = false;
    ev('boom', { x: e.x, y: e.y, z: e.z, kind: e.kind, team: e.team, burst: true });
    for (const o of S.ents) {
      if (!o.alive || o.team === e.team) continue;
      if (Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) - KINDS[o.kind].radius < B.r) damage(o, B.dmg * mult * (B.baseMul && KINDS[o.kind].base ? B.baseMul : 1));
    }
    if (e.id === S.control) { S.control = 0; ev('ejected', { burst: true, kind: e.kind }); }
  }
  function nearestEnemy(e, r) {
    let best = null, bd = r * r;
    for (const o of S.ents) {
      if (!o.alive || o.team === e.team) continue;
      const d = (o.x - e.x) ** 2 + (o.z - e.z) ** 2 + (o.y - e.y) ** 2;
      if (d < bd && (KINDS[e.kind].lob || clear(e, o))) { bd = d; best = o; }
    }
    return best;
  }

  // ---------- units ----------
  function steer(e, K, tx, tz, dt) {
    const d = angDiff(Math.atan2(tx - e.x, tz - e.z), e.yaw), mt = K.turn * dt;
    e.yaw += clamp(d, -mt, mt);
    const v = K.speed * (K.air && !K.heli ? 1 : Math.max(0, Math.cos(d)));
    e.x += Math.sin(e.yaw) * v * dt; e.z += Math.cos(e.yaw) * v * dt;
  }
  function think(e, dt) {
    const K = KINDS[e.kind];
    e.scan -= dt;
    if (e.scan <= 0) {
      e.scan = 0.3 + rnd() * 0.1; const n = nearestEnemy(e, K.range * 1.25); e.target = n ? n.id : 0;
      if (K.heal && !e.order) {               // a mender with nothing to do keeps to the nearest friendly ground unit
        let best = null, bd = 1e12;
        for (const o of S.ents) { if (!o.alive || o.team !== e.team || o === e || KINDS[o.kind].air) continue; const d = (o.x - e.x) ** 2 + (o.z - e.z) ** 2 + (KINDS[o.kind].base ? 4e5 : 0); if (d < bd) { bd = d; best = o; } }
        if (best) e.home = { x: best.x, z: best.z };
      }
    }
    const tgt = byId(e.target);
    const engage = tgt && (K.dmg || K.burst) && (!e.order || e.order.am);
    if (K.air && !K.heli) {
      let px, pz;
      e.dive = null;
      if (engage && K.burst) {
        px = tgt.x; pz = tgt.z; e.dive = tgt.y;
        if (Math.hypot(tgt.x - e.x, tgt.y - e.y, tgt.z - e.z) < KINDS[tgt.kind].radius + 8) { burst(e); return; }
      }
      else if (engage) { const a = S.time * 0.9 + e.id; px = tgt.x + Math.cos(a) * 70; pz = tgt.z + Math.sin(a) * 70; }
      else if (e.order) {
        px = e.order.x; pz = e.order.z;
        if (Math.hypot(px - e.x, pz - e.z) < 50) { e.home = { x: px, z: pz }; e.order = null; }
      } else { const a = S.time * 0.5 + e.id, r = K.heal ? 26 : 60; px = e.home.x + Math.cos(a) * r; pz = e.home.z + Math.sin(a) * r; }
      steer(e, K, px, pz, dt);
    } else {
      let dest = null;
      if (K.building) dest = null;
      else if (engage && !K.base) { if (Math.hypot(tgt.x - e.x, tgt.z - e.z) > K.range * 0.8) dest = tgt; }
      else if (e.order) {
        dest = e.order;
        if (Math.hypot(dest.x - e.x, dest.z - e.z) < 10) { e.home = { x: dest.x, z: dest.z }; e.order = null; dest = null; }
      } else if (Math.hypot(e.home.x - e.x, e.home.z - e.z) > 14) dest = e.home;
      if (dest) steer(e, K, dest.x, dest.z, dt);
    }
    if (tgt) {
      const d = Math.hypot(tgt.x - e.x, tgt.y - e.y, tgt.z - e.z), lead = d / K.pspeed;
      const tx = tgt.x + (tgt.dx || 0) * lead, tz = tgt.z + (tgt.dz || 0) * lead, ty = tgt.y;
      e.aimYaw = Math.atan2(tx - e.x, tz - e.z);
      e.aimPitch = Math.atan2(ty - e.y, Math.hypot(tx - e.x, tz - e.z));
      if (K.dmg && d <= K.range && e.cd <= 0) fire(e, tx, ty, tz, 0.05, 1, 1.3);
    } else { e.aimYaw += angDiff(e.yaw, e.aimYaw) * Math.min(1, dt * 3); e.aimPitch *= 0.9; }
  }
  function drive(e, inp, dt) {
    const K = KINDS[e.kind];
    e.yaw = e.aimYaw = inp.yaw; e.aimPitch = inp.pitch;
    const fx = Math.sin(inp.yaw), fz = Math.cos(inp.yaw), rx = -fz, rz = fx;
    let mx = inp.mx || 0, sx = inp.sx || 0;
    if (K.air && !K.heli) {
      const cp = Math.cos(inp.pitch), v = K.speed * (1 + 0.35 * mx);
      e.x += (fx * cp * v + rx * sx * K.speed * 0.5) * dt;
      e.z += (fz * cp * v + rz * sx * K.speed * 0.5) * dt;
      e.y = clamp(e.y + Math.sin(inp.pitch) * v * dt, ground(e.x, e.z) + 5, 260);
      e.pitch = inp.pitch;
    } else {
      const n = Math.hypot(mx, sx) || 1, v = K.speed * 1.15;
      e.x += (fx * mx + rx * sx) / n * v * dt; e.z += (fz * mx + rz * sx) / n * v * dt;
    }
    if (inp.fire && K.burst) burst(e);
    else if (inp.fire && K.dmg && e.cd <= 0 && inp.aim) fire(e, inp.aim.x, inp.aim.y, inp.aim.z, 0.006, 1.5, 1.7);
  }

  // ---------- computer commander ----------
  // The computer commander plays the strategy only: what to build, where to expand, when to attack, defend or fall back.
  // It gives the same orders a player gives on the map and knows only what its own units and Radars can see.
  const ROLE = { skiff: 'line', kite: 'air', lancer: 'range', gyre: 'air', drone: 'swarm', runner: 'line', shrike: 'splash', howl: 'siege', gale: 'splash',
    warden: 'line', halo: 'mend', bastion: 'range', javelin: 'air', mote: 'swarm', lantern: 'splash', thresher: 'line' };
  const worth = e => KINDS[e.kind].cost || 0;
  function pickUnit(t, D, units, foes) {
    const F = fac[t], T = S.teams[t];
    if (!D.counter) return F.cycle[T.cyc % F.cycle.length];
    // weigh each unit by what the enemy is fielding, then build what the army has least of for its weight
    const n = foes.length || 1, swarm = foes.filter(e => worth(e) < 100).length / n, air = foes.filter(e => KINDS[e.kind].air).length / n, hard = foes.filter(e => KINDS[e.kind].hp >= 300 || KINDS[e.kind].building).length / n;
    let best = null, bs = -1;
    for (const k of F.units) {
      const r = ROLE[k]; let w = r === 'line' ? 1.5 : r === 'mend' ? 0.35 : r === 'swarm' ? 0.8 : 1;
      if (foes.length >= 3) { if (r === 'splash') w *= 1 + swarm * 2.2; if (r === 'air' || r === 'line') w *= 1 + air * 1.2; if (r === 'range' || r === 'siege') w *= 1 + hard * 2; }
      if (r === 'mend' && units.filter(u => u.kind === k).length >= 2) w = 0;
      const have = units.filter(u => u.kind === k).length + T.queue.filter(q => q.kind === k).length, s = w / (have + 1);
      if (s > bs) { bs = s; best = k; }
    }
    return best;
  }
  function commander(t) {
    const T = S.teams[t], D = DIFF[T.diff] || DIFF.medium, F = fac[t], units = army(t), base = relays[t], foeBase = relays[1 - t];
    const foes = S.ents.filter(e => e.alive && e.team !== t && !KINDS[e.kind].base && sees(t, e));
    const mine = buildings(t), count = k => mine.filter(b => b.kind === k).length + T.queue.filter(q => q.kind === k).length;
    // ---- production
    if (D.missiles && T.energy >= MISSILE.cost + D.bank && !(T.strikeCd > 0)) {     // a missile at a Gun Station, else at the thickest knot of enemies
      const g = foes.filter(e => !KINDS[e.kind].air); let best = g.find(e => e.kind === 'gun'), bn = 2;
      if (!best) for (const e of g) { const n = g.filter(o => (o.x - e.x) ** 2 + (o.z - e.z) ** 2 < 40 * 40).length; if (n > bn) { bn = n; best = e; } }
      if (best) strike(t, best.x, best.z);
    }
    const wantPower = count('power') < D.power && S.time > (D.eco ? 30 + 45 * count('power') : 55 + 75 * count('power')), wantGun = D.guns && S.time > 150 && count('gun') < D.guns, wantRadar = D.radar && S.time > 210 && !count('radar');
    if (wantPower && T.energy >= KINDS.power.cost) build(t, 'power');
    else if (wantGun && T.energy >= KINDS.gun.cost) build(t, 'gun');
    else if (wantRadar && T.energy >= KINDS.radar.cost) build(t, 'radar');
    else if (!(wantPower && units.length >= 4 && D.counter)) {          // the hard commander saves for its Power Stations once it has a few units
      const k = pickUnit(t, D, units, foes);
      if (!build(t, k)) T.cyc++; else if (units.length < 4) build(t, F.units[0]);
    }
    // ---- what must be answered now
    const busy = new Set();
    if (D.defend) {
      const raid = foes.filter(e => Math.hypot(e.x - base.x, e.z - base.z) < 400);
      if (raid.length) for (const u of units) if (Math.hypot(u.x - base.x, u.z - base.z) < 700 && !KINDS[u.kind].heal) { u.order = { x: raid[0].x, z: raid[0].z, am: true }; busy.add(u.id); }
      for (const p of S.pylons) {             // a pylon of ours that is being taken: the nearest free units go back
        if (p.owner !== t || !foes.some(e => Math.hypot(e.x - p.x, e.z - p.z) < CAP_R * 1.6)) continue;
        units.filter(u => !busy.has(u.id) && !KINDS[u.kind].heal).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, D.squad + 1).forEach(u => { u.order = { x: p.x + (rnd() - 0.5) * 40, z: p.z + (rnd() - 0.5) * 40, am: true }; busy.add(u.id); });
      }
    }
    // ---- posture: attack when strong enough, fall back when the fight is lost
    const power = units.reduce((a, u) => a + worth(u) * (0.4 + 0.6 * u.hp / KINDS[u.kind].hp), 0), foePower = foes.reduce((a, e) => a + (worth(e) || 250), 0) + 1;
    const goal = S.mission.type === 'hold' ? S.mission.pylons.map(i => S.pylons[i]) : [];
    const goalHeld = goal.length && goal.every(p => p.owner === t);
    if (!T.attack && units.length >= F.rush + D.rush && S.time > D.after && (!D.group || power >= foePower * D.go || units.length >= F.cap - 2)) T.attack = true;
    else if (T.attack && (units.length <= 3 || (D.retreat && power < foePower * D.flee && units.length < F.rush))) { T.attack = false; if (D.retreat) for (const u of units) if (!busy.has(u.id)) { u.order = { x: base.x + (rnd() - 0.5) * 120, z: base.z + (rnd() - 0.5) * 120, am: false }; busy.add(u.id); } }
    // the attack goes for the objective; with none, a careful commander takes the enemy's pylons before the base
    let target = foeBase;
    if (goal.length) target = goalHeld ? null : goal.find(p => p.owner !== t);
    else if (D.group) { const theirs = S.pylons.filter(p => p.owner === 1 - t).sort((a, b) => Math.hypot(a.x - base.x, a.z - base.z) - Math.hypot(b.x - base.x, b.z - base.z)); if (theirs.length && units.length < F.cap - 3) target = theirs[0]; }
    // ---- guards stay on a held objective; everyone else gets a task
    if (goal.length) for (const p of goal) if (p.owner === t) units.filter(u => !busy.has(u.id) && Math.hypot(u.x - p.x, u.z - p.z) < 130).slice(0, D.guard).forEach(u => busy.add(u.id));
    // the hard commander attacks as one body: gather at the pylon nearest the target, then go together
    if (D.mass && T.attack && target && target.alive !== false) {
      const body = units.filter(u => !busy.has(u.id) && u.id !== S.control && !KINDS[u.kind].heal);
      const own = S.pylons.filter(p => p.owner === t).sort((a, b) => Math.hypot(a.x - target.x, a.z - target.z) - Math.hypot(b.x - target.x, b.z - target.z))[0] || base;
      const stage = Math.hypot(own.x - target.x, own.z - target.z) < Math.hypot(base.x - target.x, base.z - target.z) ? own : base;
      const there = body.filter(u => Math.hypot(u.x - stage.x, u.z - stage.z) < 150), gone = body.filter(u => u.wave === T.waveN);
      if (T.wave !== 'go' && there.length >= Math.max(4, body.length * 0.7)) { T.wave = 'go'; T.waveN = (T.waveN || 0) + 1; for (const u of there) u.wave = T.waveN; }
      if (T.wave === 'go' && !gone.length) T.wave = 'gather';
      for (const u of body) {
        if (T.wave === 'go' && u.wave === T.waveN) { if (!u.order) u.order = { x: target.x + (rnd() - 0.5) * 110, z: target.z + (rnd() - 0.5) * 110, am: true }; }
        else if (Math.hypot(u.x - stage.x, u.z - stage.z) > 110 && !(u.order && Math.hypot(u.order.x - stage.x, u.order.z - stage.z) < 120)) u.order = { x: stage.x + (rnd() - 0.5) * 120, z: stage.z + (rnd() - 0.5) * 120, am: true };
      }
      if (T.wave === 'go') { const late = body.filter(u => u.wave !== T.waveN && Math.hypot(u.x - stage.x, u.z - stage.z) < 150); if (late.length >= 4) for (const u of late) u.wave = T.waveN; }
    } else if (D.mass) T.wave = 'gather';
    const free = S.pylons.filter(p => p.owner !== t), load = new Map();
    for (const u of units) {
      if (u.order || u.id === S.control || KINDS[u.kind].heal || busy.has(u.id)) continue;
      if (T.attack && target && target.alive !== false && !D.mass) { u.order = { x: target.x + (rnd() - 0.5) * 110, z: target.z + (rnd() - 0.5) * 110, am: true }; continue; }
      if (T.attack && target && target.alive !== false && D.mass) continue;      // handled as one body below
      let best = null, bs = 1e9;
      for (const p of free) { const s = Math.hypot(p.x - u.x, p.z - u.z) + 170 * Math.max(0, (load.get(p) || 0) - D.squad + 1) - (goal.includes(p) ? 500 : 0) + (D.group ? Math.hypot(p.x - base.x, p.z - base.z) * 0.4 : 0); if (s < bs) { bs = s; best = p; } }
      if (best) { load.set(best, (load.get(best) || 0) + 1); if (Math.hypot(best.x - u.x, best.z - u.z) > 45) u.order = { x: best.x + (rnd() - 0.5) * 50, z: best.z + (rnd() - 0.5) * 50, am: true }; }
      else if (goalHeld) { const p = goal[u.id % goal.length]; if (Math.hypot(p.x - u.x, p.z - u.z) > 70) u.order = { x: p.x + (rnd() - 0.5) * 80, z: p.z + (rnd() - 0.5) * 80, am: true }; }
    }
  }

  // ---------- one step ----------
  function step(dt, inp) {
    if (S.over) return;
    S.time += dt;
    for (let t = 0; t < 2; t++) {
      const T = S.teams[t];
      T.energy = Math.min(2000, T.energy + income(t) * dt);
      if (T.strikeCd > 0) T.strikeCd -= dt;
      const q = T.queue[0];
      if (q && (q.t -= dt) <= 0) {
        T.queue.shift();
        const r = relays[t], a = r.yaw + (rnd() - 0.5) * 2.2, d = 50 + rnd() * 30;
        const u = q.x != null ? spawn(q.kind, t, q.x, q.z) : spawn(q.kind, t, r.x + Math.sin(a) * d, r.z + Math.cos(a) * d);
        ev('spawn', { id: u.id, kind: q.kind, team: t, x: u.x, y: u.y, z: u.z });
      }
      if (T.ai && (T.aiT -= dt) <= 0) { T.aiT = (DIFF[T.diff] || DIFF.medium).think; commander(t); }
    }
    const lim = WORLD - 40;
    for (const e of S.ents) {
      if (!e.alive) continue;
      const K = KINDS[e.kind], ox = e.x, oz = e.z;
      e.cd -= dt; e.hitT -= dt;
      if (K.regen && e.hitT < -3 && e.hp < K.hp) e.hp = Math.min(K.hp, e.hp + K.regen * dt);
      if (K.shield && e.hitT < -4 && e.sh < K.shield) e.sh = Math.min(K.shield, e.sh + K.shield * 0.12 * dt);
      if (K.heal) {
        e.healing = [];
        for (const o of S.ents) {
          if (!o.alive || o.team !== e.team || o === e || o.hp >= KINDS[o.kind].hp) continue;
          if (Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) - KINDS[o.kind].radius > K.heal.r) continue;
          o.hp = Math.min(KINDS[o.kind].hp, o.hp + K.heal.rate * dt); e.healing.push(o.id);
        }
      }
      if (e.id === S.control && inp) drive(e, inp, dt); else think(e, dt);
      e.x = clamp(e.x, -lim, lim); e.z = clamp(e.z, -lim, lim);
      if (K.guided && e.alive) {
        e.fuel -= dt;
        let hit = e.fuel <= 0 || e.y <= ground(e.x, e.z) + 5.3;
        for (const o of S.ents) if (!hit && o.alive && o.team !== e.team && Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z) < KINDS[o.kind].radius + 7) hit = true;
        if (hit) { burst(e); continue; }
      }
      e.dx = (e.x - ox) / dt; e.dz = (e.z - oz) / dt;
      if (!(K.air && !K.heli && e.id === S.control && inp)) {
        let gy = ground(e.x, e.z);
        if (K.air) gy = Math.max(gy, ground(e.x + Math.sin(e.yaw) * 45, e.z + Math.cos(e.yaw) * 45));
        e.y += ((e.dive != null ? Math.max(e.dive, gy + 4) : gy + K.hover) - e.y) * Math.min(1, dt * 4);
        if (K.air) e.pitch = 0;
      }
    }
    // ground units push each other apart
    for (let i = 0; i < S.ents.length; i++) {
      const a = S.ents[i]; if (!a.alive || KINDS[a.kind].base || KINDS[a.kind].air || KINDS[a.kind].building) continue;
      for (let j = i + 1; j < S.ents.length; j++) {
        const b = S.ents[j]; if (!b.alive || KINDS[b.kind].base || KINDS[b.kind].air || KINDS[b.kind].building) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = KINDS[a.kind].radius + KINDS[b.kind].radius + 2;
        if (d < min && d > 0.01) { const k = (min - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
      }
    }
    // projectiles
    const splash = (p, x, y, z, direct) => {
      if (!p.splash) return;
      for (const o of S.ents) {
        if (!o.alive || o.team === p.team || o === direct) continue;
        if (Math.hypot(o.x - x, o.y - y, o.z - z) - KINDS[o.kind].radius < p.splash) damage(o, p.dmg * 0.6 * (p.baseMul && KINDS[o.kind].base ? p.baseMul : 1));
      }
    };
    for (const p of S.proj) {
      if (p.g) p.vy -= p.g * dt;
      const sx = p.vx * dt, sy = p.vy * dt, sz = p.vz * dt, ss = sx * sx + sy * sy + sz * sz;
      for (const e of S.ents) {
        if (!e.alive || e.team === p.team) continue;
        const ex = e.x - p.x, ey = e.y - p.y, ez = e.z - p.z, r = KINDS[e.kind].radius + 1;
        const t = clamp((ex * sx + ey * sy + ez * sz) / ss, 0, 1);
        const qx = ex - sx * t, qy = (ey - sy * t) * (KINDS[e.kind].base ? 0.5 : 1), qz = ez - sz * t;
        if (qx * qx + qy * qy + qz * qz < r * r) {
          p.life = 0; ev('hit', { x: p.x + sx * t, y: p.y + sy * t, z: p.z + sz * t, big: p.big, splash: p.splash, team: p.team, missile: p.missile, pl: p.pl });
          damage(e, p.dmg * (p.baseMul && KINDS[e.kind].base ? p.baseMul : 1)); if (p.pl && !e.alive) ev('kill', { kind: e.kind }); splash(p, p.x + sx * t, p.y + sy * t, p.z + sz * t, e); break;
        }
      }
      p.x += sx; p.y += sy; p.z += sz; p.life -= dt;
      if (p.life > 0 && p.y < ground(p.x, p.z)) { p.life = 0; ev('hit', { x: p.x, y: p.y, z: p.z, big: p.big, dirt: true, wet: p.y <= WATER + 0.5, splash: p.splash, team: p.team, missile: p.missile }); splash(p, p.x, p.y, p.z, null); }
    }
    S.proj = S.proj.filter(p => p.life > 0);
    S.ents = S.ents.filter(e => e.alive);
    // pylons
    for (const p of S.pylons) {
      let n = 0;
      for (const e of S.ents) if (!KINDS[e.kind].building && (e.x - p.x) ** 2 + (e.z - p.z) ** 2 < CAP_R * CAP_R) n += e.team === 0 ? 1 : -1;
      if (!n) continue;
      const was = p.owner;
      p.p = clamp(p.p + Math.sign(n) * 0.1 * Math.min(3, Math.abs(n)) * dt, -1, 1);
      if (p.p >= 1) p.owner = 0; else if (p.p <= -1) p.owner = 1;
      else if ((p.owner === 0 && p.p <= 0) || (p.owner === 1 && p.p >= 0)) p.owner = -1;
      if (p.owner !== was) ev('cap', { i: p.i, owner: p.owner, was });
    }
    // the hold missions: a clock runs for whoever owns every objective pylon
    if (S.mission.type === 'hold' && !S.over) {
      const h = [0, 1].find(t => S.mission.pylons.every(i => S.pylons[i].owner === t)), was = S.holder;
      S.holder = h === undefined ? -1 : h;
      if (S.holder !== was) ev('holder', { team: S.holder, was });
      if (S.holder >= 0 && (S.hold[S.holder] += dt) >= S.mission.need) { S.over = true; S.winner = S.holder; S.won = 'hold'; ev('held', { team: S.holder }); }
    }
  }

    // what team t can currently see of the other side: near its units, far around a Radar
  const sees = (t, o) => KINDS[o.kind].base || S.ents.some(e => e.alive && e.team === t && (e.x - o.x) ** 2 + (e.z - o.z) ** 2 < (KINDS[e.kind].sight || (KINDS[e.kind].base ? 520 : 380)) ** 2);
  return { launchGuided, detonate, release, stop, strike, buildings, sees, fac, S, step, build, order, possess, byId, height, ground, rayGround, army, owned, income, relays, CAP_R };
}
