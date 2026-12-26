// Runs the in-page controls test in headless Chrome in real time. Needs the local server (npm start).
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const url = process.argv[2] || 'http://localhost:8377/index.html?seed=7&smoke&lowfx', port = 9377;
const shot = process.argv[3];
const ch = spawn(CHROME, ['--headless=new', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--window-size=1400,900',
  `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ar-'))}`, '--no-first-run', url], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let code = 1;
try {
  let page;
  for (let i = 0; i < 40 && !page; i++) { await sleep(250); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page'); } catch {} }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let id = 0; const pend = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
  const send = (method, params = {}) => new Promise(r => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async e => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
  let out = '';
  const hold = +(process.argv[4] || 0);       // with a third argument: just wait that many seconds, then screenshot
  if (hold) { await sleep(hold * 1000); out = 'errors ' + await ev('JSON.stringify(__game.errors)') + ' frames ' + await ev('__game.frames()') + ' DONE'; }
  for (let i = 0; i < 1000 && !hold; i++) {
    await sleep(500);
    out = await ev(`(document.querySelector('#smoke')||{}).textContent || ('waiting, game time ' + (window.__game ? __game.S.time.toFixed(1) + ' s, frames ' + __game.frames() : '?'))`);
    if (out.includes('DONE')) break;
  }
  console.log(out);
  if (shot) { const r = await send('Page.captureScreenshot', { format: 'png' }); (await import('node:fs')).writeFileSync(shot, Buffer.from(r.data, 'base64')); }
  code = out.includes('DONE') && !out.includes('FAIL') ? 0 : 1;
} finally { ch.kill(); }
process.exit(code);
