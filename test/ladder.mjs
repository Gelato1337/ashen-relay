// Computer against computer at different levels. node test/ladder.mjs [seeds] ['{"hard":{"go":1.3}}'] [equal]
// Each side plays with its level's own income unless the third argument is "equal" (then only the decisions differ).
import { createSim, FACTIONS, DIFF, MISSIONS } from '../sim.js';
const seeds = +(process.argv[2] || 3), over = JSON.parse(process.argv[3] || '{}'), equal = process.argv[4] === 'equal';
for (const k in over) Object.assign(DIFF[k], over[k]);
const ids = Object.keys(FACTIONS), DT = 1 / 30;
export function duel(a, b, mission) {
  let wa = 0, wb = 0, none = 0, tt = 0, n = 0;
  for (const fa of ids) for (const fb of ids) for (let seed = 1; seed <= seeds; seed++) for (const flip of [0, 1]) {
    const d = flip ? [b, a] : [a, b];
    const g = createSim(mission ? MISSIONS[mission].seed + seed : seed, { factions: [fa, fb], diff0: d[0], difficulty: d[1], mission });
    g.S.teams[0].ai = true; g.S.teams[0].mul = equal ? 1 : DIFF[d[0]].mul; if (equal) g.S.teams[1].mul = 1;
    while (!g.S.over && g.S.time < 2400) { g.step(DT, null); g.S.events.length = 0; }
    n++; tt += g.S.time;
    if (!g.S.over) none++; else if ((g.S.winner === 0) !== !!flip) wa++; else wb++;
  }
  return { a, b, wa, wb, none, n, min: (tt / n / 60).toFixed(1) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  for (const m of [1, 2]) for (const [a, b] of [['medium', 'easy'], ['hard', 'medium'], ['hard', 'easy']]) {
    const r = duel(a, b, m || undefined);
    console.log(`mission ${m} ${a} v ${b}: ${a} ${r.wa}, ${b} ${r.wb}, unfinished ${r.none} of ${r.n}; mean ${r.min} min`);
  }
}
