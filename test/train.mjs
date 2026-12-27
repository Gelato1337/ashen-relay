// Self-play search for commander settings. Each candidate plays a fixed opponent level on both missions with EQUAL
// income, every faction pairing, each side of the map. node test/train.mjs <candidates> <rngSeed> <opponent> [seedOffset] [baseJSON]
import { createSim, FACTIONS, DIFF, MISSIONS } from '../sim.js';
const N = +(process.argv[2] || 10), opp = process.argv[4] || 'medium', off = +(process.argv[5] || 0), base = JSON.parse(process.argv[6] || 'null');
let r = (+(process.argv[3] || 1) * 2654435761) >>> 0; const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
const ids = Object.keys(FACTIONS), DT = 1 / 30, pick = a => a[Math.floor(rnd() * a.length)];
export function fitness(cand) {
  DIFF.cand = Object.assign({}, DIFF.hard, cand, { mul: 1 }); let w = 0, n = 0;
  for (const m of [1, 2]) for (const fa of ids) for (const fb of ids) for (const flip of [0, 1]) {
    const d = flip ? [opp, 'cand'] : ['cand', opp];
    const g = createSim(MISSIONS[m].seed + off + ids.indexOf(fa) * 3 + ids.indexOf(fb), { factions: [fa, fb], diff0: d[0], difficulty: d[1], mission: m });
    g.S.teams[0].ai = true; g.S.teams[0].mul = g.S.teams[1].mul = 1;
    while (!g.S.over && g.S.time < 1800) { g.step(DT, null); g.S.events.length = 0; }
    n++; if (g.S.over && (g.S.winner === 0) !== !!flip) w++;
  }
  return w / n;
}
if (base) { console.log(JSON.stringify({ fit: +fitness(base).toFixed(3), cand: base })); process.exit(0); }
for (let i = 0; i < N; i++) {
  const c = { think: pick([1.2, 2]), rush: pick([-2, -1, 0, 1, 2]), after: pick([90, 150, 210, 270]), power: pick([1, 2, 3, 4, 5]), guns: pick([0, 1]), radar: pick([false, true]), bank: pick([100, 250, 500]),
    mass: pick([false, true]), eco: pick([false, true]), retreat: pick([false, true]), counter: pick([false, true]), group: pick([false, true]), go: pick([0.6, 0.9, 1.15, 1.4]), flee: pick([0.3, 0.5, 0.7]), squad: pick([1, 2, 3]), guard: pick([1, 2, 3, 4]), defend: pick([false, true]), missiles: pick([false, true]) };
  console.log(JSON.stringify({ fit: +fitness(c).toFixed(3), cand: c }));
}
