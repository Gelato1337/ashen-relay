// Plays whole matches without a browser and checks the rules hold together.
import { createSim, KINDS, FACTIONS, MISSIONS, DIFF } from '../sim.js';

const DT = 1 / 30;
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) failed++; };

function play(seed, setup, maxMin = 40, tick) {
  const g = createSim(seed); setup && setup(g);
  const st = { caps: 0, shots: 0, deaths: 0, nan: false };
  while (!g.S.over && g.S.time < maxMin * 60) {
    g.step(DT, tick ? tick(g) : null);
    for (const e of g.S.events) { if (e.t === 'cap') st.caps++; if (e.t === 'shot') st.shots++; if (e.t === 'boom') st.deaths++; }
    g.S.events.length = 0;
    for (const e of g.S.ents) if (!(isFinite(e.x) && isFinite(e.y) && isFinite(e.z) && isFinite(e.yaw))) st.nan = true;
  }
  return { g, st };
}
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// 1. Computer against computer, several seeds: matches must end and use every system.
for (const seed of [7, 8, 9]) {
  const { g, st } = play(seed, g => { g.S.teams[0].ai = true; });
  console.log(`seed ${seed}: winner ${g.S.winner} at ${mmss(g.S.time)}, captures ${st.caps}, shots ${st.shots}, units lost ${st.deaths}`);
  check(g.S.over, `seed ${seed}: match ends within 40 minutes`);
  check(st.caps >= 4 && st.shots > 200 && st.deaths > 5 && !st.nan, `seed ${seed}: pylons change hands, units fight, no broken numbers`);
}

// 2. A player who does nothing must lose.
{
  const { g } = play(7, null);
  console.log(`idle player: winner ${g.S.winner} at ${mmss(g.S.time)}`);
  check(g.S.over && g.S.winner === 1, 'an idle player loses');
}

// 3. Player commands: build, order, possess, drive, fire.
{
  const g = createSim(7), S = g.S;
  check(g.build(0, 'lancer') === '' && S.teams[0].energy === 60, 'building takes the energy');
  check(g.build(0, 'kite') === 'Not enough energy', 'building is refused without energy');
  for (let i = 0; i < 6 / DT; i++) g.step(DT, null);
  const lancer = S.ents.find(e => e.team === 0 && e.kind === 'lancer');
  check(!!lancer, 'the unit appears after its build time');
  const skiff = S.ents.find(e => e.team === 0 && e.kind === 'skiff');
  g.order([skiff.id], -480, -420);
  for (let i = 0; i < 40 / DT; i++) g.step(DT, null);
  check(Math.hypot(skiff.x + 480, skiff.z + 420) < 30, 'an ordered unit reaches its destination');
  check(S.pylons[0].owner === 0, 'a unit at a pylon captures it');
  check(g.income(0) === 9, 'a captured pylon raises income');
  check(g.possess(lancer.id) && S.control === lancer.id, 'the player can take over a unit');
  const x0 = lancer.x, z0 = lancer.z; S.events.length = 0;
  for (let i = 0; i < 2 / DT; i++) g.step(DT, { yaw: 0, pitch: 0, mx: 1, sx: 0, fire: true, aim: { x: lancer.x, y: lancer.y, z: lancer.z + 300 } });
  check(lancer.z - z0 > 40 && Math.abs(lancer.x - x0) < 1, 'a driven unit moves where the player steers');
  check(S.events.some(e => e.t === 'shot' && e.kind === 'lancer'), 'a driven unit fires on command');
  lancer.hp = 1; lancer.alive && (S.ents.find(e => e.id === lancer.id).hp = -1);
  check(!g.possess(999) && !g.possess(g.relays[1].id), 'enemy units cannot be taken over');
}

// 4. A player who builds and attacks with simple orders can win the demo, with either faction.
{
  let won = 0, n = 0;
  for (const f of [['foundry', 'tide'], ['tide', 'foundry']]) for (const seed of [7, 8]) {
    let acc = 0; n++;
    const g = createSim(seed, { factions: f, difficulty: 'easy' });
    while (!g.S.over && g.S.time < 2400) {
      if ((acc += DT) > 3) {
        acc = 0;
        const mine = g.army(0);
        g.build(0, g.fac[0].units[Math.floor(g.S.time / 3) % 3]);
        const free = g.S.pylons.filter(p => p.owner !== 0), idle = mine.filter(u => !u.order).map(u => u.id);
        if (mine.length >= 12 && g.relays[1].alive) g.order(mine.map(u => u.id), g.relays[1].x, g.relays[1].z);
        else if (free.length && idle.length) g.order(idle, free[0].x, free[0].z);
      }
      g.step(DT, null); g.S.events.length = 0;
    }
    console.log(`scripted ${f[0]} player, seed ${seed}: winner ${g.S.winner} at ${mmss(g.S.time)}`);
    if (g.S.winner === 0) won++;
  }
  check(won >= 3, `a player who builds and attacks beats the easy commander (${won} of ${n} matches)`);
}

// 5. Faction balance: computer against computer on equal income, every pairing, each faction on each side of the map.
{
  const ids = Object.keys(FACTIONS), w = {}, n = {}; let none = 0, m = 0;
  for (const a of ids) { w[a] = 0; n[a] = 0; }
  for (const a of ids) for (const b of ids) {
    if (a === b) continue;
    for (const seed of [1, 2, 3, 4]) {
      const g = createSim(seed, { factions: [a, b] }); g.S.teams[0].ai = true; g.S.teams[0].mul = g.S.teams[1].mul = 1;
      while (!g.S.over && g.S.time < 2400) { g.step(DT, null); g.S.events.length = 0; }
      n[a]++; n[b]++; m++;
      if (g.S.over) w[[a, b][g.S.winner]]++; else none++;
    }
  }
  const share = ids.map(a => Math.round(100 * w[a] / n[a]));
  console.log(`faction win share over ${m} even matches: ${ids.map((a, i) => `${a} ${share[i]}%`).join(', ')}; unfinished ${none}`);
  check(none <= m * 0.15 && share.every(p => p >= 30 && p <= 70), 'every faction wins between 30% and 70% of its even matches');
}
// 6. Tideborn as the player: Lantern bursts and healing.
{
  const g = createSim(7, { factions: ['tide', 'foundry'] }), S = g.S;
  check(g.build(0, 'skiff') === 'no' && g.build(0, 'mote') === '', 'a faction can only build its own units');
  S.teams[0].energy = 500; g.build(0, 'lantern');
  for (let i = 0; i < 7 / DT; i++) g.step(DT, null);
  const lan = S.ents.find(e => e.team === 0 && e.kind === 'lantern'), foe = S.ents.find(e => e.team === 1 && e.kind === 'skiff');
  foe.x = lan.x + 10; foe.z = lan.z; foe.y = lan.y; const hp0 = foe.hp;
  g.possess(lan.id); g.step(DT, { yaw: 0, pitch: 0, mx: 0, sx: 0, fire: true, aim: { x: 0, y: 0, z: 0 } });
  check(!lan.alive && foe.hp < hp0 && S.control === 0, 'a driven Lantern bursts on fire, hurts what is near, and leaves the player without a seat');
  const mote = S.ents.find(e => e.team === 0 && e.kind === 'mote'); mote.hp = 20;
  for (let i = 0; i < 6 / DT; i++) g.step(DT, null);
  check(mote.hp > 25, 'Tideborn units heal when left alone');
}

// 7. Concord shields and mending, Drifter shells.
{
  const g = createSim(7, { factions: ['concord', 'drift'] }), S = g.S;
  const w = S.ents.find(e => e.team === 0 && e.kind === 'warden'), foe = S.ents.filter(e => e.team === 1 && e.kind === 'runner');
  S.proj.push({ x: w.x, y: w.y, z: w.z - 3, vx: 0, vy: 0, vz: 30, life: 1, dmg: 40, team: 1, splash: 0 });
  g.step(DT, null);
  check(w.sh === 25 && w.hp === 150, 'a shield takes the damage before the hull');
  for (let i = 0; i < 8 / DT; i++) g.step(DT, null);
  check(w.sh > 40, 'a shield recharges when the unit is left alone');
  S.teams[0].energy = 500; g.build(0, 'halo');
  for (let i = 0; i < 6 / DT; i++) g.step(DT, null);
  const halo = S.ents.find(e => e.kind === 'halo'); w.hp = 60; halo.x = w.x; halo.z = w.z + 20;
  for (let i = 0; i < 1 / DT; i++) g.step(DT, null);
  check(w.hp > 65 && halo.healing.includes(w.id), 'a Halo mends a damaged unit near it');
  foe[1].x = foe[0].x + 8; foe[1].z = foe[0].z; const h0 = foe[0].hp, h1 = foe[1].hp;
  S.proj.push({ x: foe[0].x, y: foe[0].y + 3, z: foe[0].z, vx: 0, vy: -40, vz: 0, life: 1, dmg: 40, team: 0, splash: 20 });
  g.step(DT, null);
  check(foe[0].hp < h0 && foe[1].hp < h1, 'a shell with splash hurts the units around its target');
  const g2 = createSim(7, { factions: ['drift', 'foundry'] });
  g2.S.teams[0].energy = 500; g2.build(0, 'howl');
  for (let i = 0; i < 6 / DT; i++) g2.step(DT, null);
  const howl = g2.S.ents.find(e => e.kind === 'howl'), tx = howl.x + 200, tz = howl.z + 150;
  g2.possess(howl.id); g2.S.events.length = 0;
  g2.step(DT, { yaw: 0, pitch: 0, mx: 0, sx: 0, fire: true, aim: { x: tx, y: g2.ground(tx, tz), z: tz } });
  let land = null;
  for (let i = 0; i < 8 / DT && !land; i++) { g2.step(DT, { yaw: 0, pitch: 0, mx: 0, sx: 0, fire: false }); land = g2.S.events.find(e => e.t === 'hit' && e.splash); }
  check(land && Math.hypot(land.x - tx, land.z - tz) < 25, 'a Howl shell flies in an arc and lands on the aim point');
}

// 8. Buildings and helicopters.
{
  const g = createSim(7), S = g.S, b = g.relays[0];
  S.teams[0].energy = 2000;
  check(g.build(0, 'power', b.x + 2000, b.z).startsWith('Too far'), 'a building must be placed near the base');
  check(g.build(0, 'power', b.x + 60, b.z + 20) === '' && g.build(0, 'gun', b.x + 62, b.z + 22) === 'Too close to another structure', 'buildings cannot overlap');
  g.build(0, 'gun', b.x - 60, b.z + 40); g.build(0, 'radar', b.x, b.z + 90);
  const inc0 = g.income(0);
  for (let i = 0; i < 26 / DT; i++) g.step(DT, null);
  const pw = S.ents.find(e => e.kind === 'power'), gun = S.ents.find(e => e.kind === 'gun' && e.team === 0), x0 = pw.x;
  check(pw && Math.abs(pw.x - (b.x + 60)) < 0.01 && g.income(0) === inc0 + 6, 'a Power Station appears where ordered and adds income');
  g.order([pw.id], 0, 0); for (let i = 0; i < 60; i++) g.step(DT, null);
  check(pw.x === x0 && g.army(0).every(u => !KINDS[u.kind].building), 'buildings never move and are not part of the army');
  const foe = S.ents.find(e => e.team === 1 && !KINDS[e.kind].base); foe.x = gun.x + 100; foe.z = gun.z; foe.order = null; foe.home = { x: foe.x, z: foe.z };
  const hp0 = foe.hp; for (let i = 0; i < 4 / DT; i++) g.step(DT, null);
  check(foe.hp < hp0 || !foe.alive, 'a Gun Station fires on enemies in range');
  const far = S.ents.find(e => e.team === 1 && KINDS[e.kind].cost && e.alive); far.x = b.x + 700; far.z = b.z; far.home = { x: far.x, z: far.z }; far.order = null;
  check(g.sees(0, far), 'a Radar shows enemies far from the base');
  S.ents.find(e => e.kind === 'radar').alive = false; g.step(DT, null);
  check(!g.sees(0, far), 'without the Radar the same enemy is hidden');
  g.build(0, 'gyre'); for (let i = 0; i < 6 / DT; i++) g.step(DT, null);
  const heli = S.ents.find(e => e.kind === 'gyre'); g.possess(heli.id);
  const hx = heli.x, hz = heli.z; for (let i = 0; i < 30; i++) g.step(DT, { yaw: 0, pitch: 0, mx: 0, sx: 0, fire: false });
  check(Math.hypot(heli.x - hx, heli.z - hz) < 0.5 && heli.y - g.ground(heli.x, heli.z) > 15, 'a helicopter can hold still in the air');
}

// 9. Drones and the missile.
{
  const g = createSim(7), S = g.S, b = g.relays[0];
  S.teams[0].energy = 400; S.teams[1].ai = false;
  check(g.build(0, 'drone') === '' && S.teams[0].energy === 355, 'a Drone is cheap to raise');
  const foe = S.ents.filter(e => e.team === 1 && e.kind === 'mote'); foe.forEach((f, i) => { f.x = b.x + 600 + i * 8; f.z = b.z + 300; f.home = { x: f.x, z: f.z }; });
  check(g.strike(0, b.x + 5000, b.z).startsWith('Out of'), 'the missile has a limited reach');
  check(g.strike(0, foe[0].x + 8, foe[0].z) === '' && S.teams[0].energy === 55 && g.strike(0, 0, 0).startsWith('Missile ready'), 'a missile costs energy and then needs time to reload');
  for (let i = 0; i < 9 / DT; i++) g.step(DT, null);
  check(foe.every(f => !f.alive), 'the missile lands on its target and destroys the units there');
  const g3 = createSim(7, { factions: ['foundry', 'foundry'] }), r3 = g3.relays[1]; g3.S.teams[0].energy = 400; r3.x = g3.relays[0].x + 500; r3.z = g3.relays[0].z; r3.home = { x: r3.x, z: r3.z };
  g3.strike(0, r3.x, r3.z); for (let i = 0; i < 8 / DT; i++) g3.step(DT, null);
  check(r3.hp < 3000 && r3.hp > 3000 - 100, 'a missile does only a little damage to a base');
}

// 10. The missile flown by hand.
{
  const g = createSim(7), S = g.S, b = g.relays[0]; S.teams[0].energy = 400; S.teams[1].ai = false;
  check(g.launchGuided(0) === '' && KINDS[g.byId(S.control).kind].guided && S.teams[0].energy === 100, 'launching a guided missile puts the player in it');
  const m = g.byId(S.control), foe = S.ents.find(e => e.team === 1 && e.kind === 'mote'); foe.x = b.x + 300; foe.z = b.z + 200; foe.home = { x: foe.x, z: foe.z };
  let n = 0;
  while (m.alive && n++ < 20 / DT) { const yaw = Math.atan2(foe.x - m.x, foe.z - m.z), d = Math.hypot(foe.x - m.x, foe.z - m.z); g.step(DT, { yaw, pitch: Math.atan2(foe.y - m.y, d), mx: 0, sx: 0, fire: false }); }
  check(!m.alive && !foe.alive && S.control === 0, 'steered into an enemy it goes off and destroys it');
  S.teams[0].energy = 400; S.teams[0].strikeCd = 0; g.launchGuided(0); const m2 = g.byId(S.control);
  for (let i = 0; i < 25 / DT && m2.alive; i++) g.step(DT, { yaw: 0, pitch: 0.3, mx: 0, sx: 0, fire: false });
  check(!m2.alive, 'a guided missile goes off when its fuel runs out');
  check(g.army(0).every(u => u.kind !== 'cruise'), 'a missile is never part of the army');
}

// 11. Missions and commander levels.
{
  const g = createSim(11, { mission: 2 }), S = g.S; S.teams[1].ai = false;
  check(S.mission.type === 'hold' && S.mission.pylons[0] === 2 && S.mission.need === 180, 'mission 2 asks for the centre pylon for three minutes');
  const u = g.army(0); u.forEach(e => { e.x = (Math.random() - 0.5) * 30; e.z = (Math.random() - 0.5) * 30; e.home = { x: e.x, z: e.z }; });
  for (let i = 0; i < 20 / DT; i++) g.step(DT, null);
  check(S.holder === 0 && S.hold[0] > 3 && S.hold[1] === 0, 'the clock runs for the side that owns the objective');
  const h0 = S.hold[0]; S.pylons[2].owner = -1; S.pylons[2].p = 0; u.forEach(e => { e.x += 500; e.home = { x: e.x, z: e.z }; });
  for (let i = 0; i < 3 / DT; i++) g.step(DT, null);
  check(S.holder === -1 && Math.abs(S.hold[0] - h0) < 0.1, 'the clock stops when the objective is lost, and keeps its time');
  S.hold[0] = 179.5; S.pylons[2].owner = 0; S.pylons[2].p = 1; u.forEach(e => { e.x -= 500; e.home = { x: e.x, z: e.z }; });
  for (let i = 0; i < 2 / DT && !S.over; i++) g.step(DT, null);
  check(S.over && S.winner === 0 && S.won === 'hold', 'reaching the time wins the mission');
  const g2 = createSim(11, { mission: 2 }); g2.relays[1].hp = 1; g2.S.proj.push({ x: g2.relays[1].x, y: g2.relays[1].y, z: g2.relays[1].z - 3, vx: 0, vy: 0, vz: 30, life: 1, dmg: 50, team: 0, splash: 0 });
  g2.step(DT, null);
  check(g2.S.over && g2.S.winner === 0 && g2.S.won !== 'hold', 'destroying the enemy base also wins mission 2');
  // each level must beat the one below it, with its own income, on both missions
  const ids = Object.keys(FACTIONS);
  const duel = (a, b, m) => { let wa = 0, n = 0; for (const fa of ids) for (const fb of ids) for (const flip of [0, 1]) { const d = flip ? [b, a] : [a, b], g = createSim(MISSIONS[m].seed + 1, { factions: [fa, fb], diff0: d[0], difficulty: d[1], mission: m }); g.S.teams[0].ai = true; g.S.teams[0].mul = DIFF[d[0]].mul; while (!g.S.over && g.S.time < 2400) { g.step(DT, null); g.S.events.length = 0; } n++; if (g.S.over && (g.S.winner === 0) !== !!flip) wa++; } return [wa, n]; };
  for (const m of [1, 2]) for (const [a, b] of [['medium', 'easy'], ['hard', 'medium']]) { const [w, n] = duel(a, b, m); console.log(`mission ${m}: ${a} beats ${b} in ${w} of ${n}`); check(w >= n * 0.62, `mission ${m}: the ${a} commander beats the ${b} one`); }
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
