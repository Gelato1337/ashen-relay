// Faction balance probe: computer against computer on equal income, every pairing, each faction on each side.
// Optional overrides: node test/balance.mjs '{"mote":{"hp":60}}' [seeds]
import { createSim, KINDS, FACTIONS } from '../sim.js';
const o = JSON.parse(process.argv[2] || '{}'), seeds = +(process.argv[3] || 5);
for (const k in o) Object.assign(KINDS[k] || FACTIONS[k], o[k]);
const ids = Object.keys(FACTIONS), DT = 1 / 30, w = {}, n = {}, pair = {}; let none = 0, tt = 0, m = 0;
for (const a of ids) { w[a] = 0; n[a] = 0; }
for (const a of ids) for (const b of ids) {
  if (a === b) continue;
  for (let seed = 1; seed <= seeds; seed++) {
    const g = createSim(seed, { factions: [a, b] }); g.S.teams[0].ai = true; g.S.teams[0].mul = g.S.teams[1].mul = 1;
    while (!g.S.over && g.S.time < 2400) { g.step(DT, null); g.S.events.length = 0; }
    n[a]++; n[b]++; m++; tt += g.S.time;
    if (!g.S.over) { none++; continue; }
    const win = [a, b][g.S.winner], k = [a, b].sort().join(' v '); w[win]++;
    pair[k] = pair[k] || {}; pair[k][win] = (pair[k][win] || 0) + 1;
  }
}
console.log(JSON.stringify(o));
console.log(ids.map(a => `${a} ${(100 * w[a] / n[a]).toFixed(0)}%`).join('  '), ' unfinished', none, ' mean minutes', (tt / m / 60).toFixed(1));
console.log(Object.entries(pair).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n'));
