// Open index.html?seed=7&smoke : goes through the real key and mouse handlers and lists the results on the page.
// Waits count drawn frames and game seconds, so the test also holds when the browser draws slowly.
const frame = () => new Promise(r => requestAnimationFrame(r));
const frames = async n => { while (n-- > 0) await frame(); };
const game = async sec => { const S = window.__game.S, t = S.time + sec; while (S.time < t && !S.over) await frame(); };
const R = [], ok = (c, m) => R.push((c ? 'ok   ' : 'FAIL ') + m);
const key = (code, o = {}, type = 'keydown') => dispatchEvent(new KeyboardEvent(type, Object.assign({ code, bubbles: true, cancelable: true }, o)));
const mouse = (type, x, y, o = {}) => document.body.dispatchEvent(new MouseEvent(type, Object.assign({ clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true }, o)));
const KINDS_DMG = u => u && !['halo', 'power', 'radar', 'lantern'].includes(u.kind);
const click = (x, y, o) => { mouse('mousedown', x, y, o); mouse('mouseup', x, y, o); };
(async () => {
  try {
    await frames(5);
    const G = window.__game, S = G.S, sim = G.sim, base = sim.relays[0], T = S.teams[0], W = innerWidth, H = innerHeight;
    const t0 = S.time; await frames(5);
    ok(S.time === t0, 'game waits behind the start screen');
    document.getElementById('go').click(); await frames(5);
    ok(S.time > 0 && G.state().mode === 'unit' && S.control === base.id, 'START puts the player in the seat of the base');
    key('KeyB'); ok(G.state().mode === 'cmd' && S.control === 0, 'B opens the free camera with no unit driven');

    // free camera
    key('Digit1'); ok(T.queue.length === 1, 'key 1 queues a Skiff');
    key('Digit3'); ok(T.queue.length === 1, 'key 3 is refused without the energy');
    await game(3.5);
    ok(sim.army(0).length === 3, 'the Skiff is delivered');
    const u = sim.army(0)[0]; let p = G.screenOf(u);
    click(p.x, p.y); ok(G.sel.size === 1 && G.sel.has(u.id), 'a click selects the unit under the mouse');
    mouse('mousedown', 5, 5); mouse('mousemove', W - 5, H - 5); mouse('mouseup', W - 5, H - 5);
    ok(G.sel.size === 3, 'dragging a box selects the units inside it');
    key('Digit2', { shiftKey: true }); click(W / 2, 40); ok(G.sel.size === 0, 'a click on empty ground clears the selection');
    key('Digit2', { altKey: true }); ok(G.sel.size === 3, 'a stored group is called back');
    const M = G.MINI(), ax = M.x + M.k * (-480 + 1200), ay = M.y + M.k * (-420 + 1200);
    mouse('contextmenu', ax, ay);
    let ord = sim.army(0).filter(a => a.order);
    ok(ord.length === 3 && Math.hypot(ord[0].order.x + 480, ord[0].order.z + 420) < 30 && ord[0].order.am === false, 'right-click on the minimap sends the selection there');
    key('KeyS'); ok(sim.army(0).every(a => !a.order), 'S stops the selection');
    key('KeyA'); ok(G.state().pending === 'attack', 'A arms attack-move'); click(ax, ay);
    ord = sim.army(0).filter(a => a.order); ok(ord.length === 3 && ord[0].order.am === true && !G.state().pending, 'the next click sends them on attack-move');
    T.energy = 2000;
    key('Digit6'); ok(G.state().pending === 'power', 'key 6 arms Power Station placement');
    click(W / 2 + 90, H / 2 - 40); ok(T.queue.some(q => q.kind === 'power') && !G.state().pending, 'a click places it near the base');
    key('KeyX'); click(W / 2 - 200, H / 2 - 150); ok(T.strikeCd > 0 && S.proj.some(q => q.missile), 'X then a click fires the missile at that spot');
    const cx = G.cmd.x; key('ArrowRight'); await frames(20); key('ArrowRight', {}, 'keyup'); ok(G.cmd.x > cx + 5, 'arrow keys pan the command view');
    G.cmd.x = base.x; G.cmd.z = base.z;

    // the seat
    G.sel.clear(); G.sel.add(u.id); key('KeyF');
    ok(S.control === u.id && G.state().mode === 'unit', 'F takes the seat of the selected unit');
    let shots = 0; const push = S.events.push; S.events.push = function (e) { if (e.t === 'shot' && e.team === 0 && e.kind === u.kind) shots++; return push.apply(this, arguments); };
    const ux = u.x, uz = u.z; key('KeyW'); G.set({ fire: true, pitch: 0.1 }); await game(1.5); G.set({ fire: false }); key('KeyW', {}, 'keyup');
    ok(shots >= 2 && Math.hypot(u.x - ux, u.z - uz) > 15, `the driven unit moves and fires (${shots} shots)`);
    mouse('mousedown', 10, 10, { button: 2 }); ok(G.zoomed(), 'holding the right button zooms the sight'); mouse('mouseup', 10, 10, { button: 2 });
    const f0 = G.state().fp; key('KeyV'); ok(G.state().fp !== f0, 'V switches between the seat and the chase camera');
    key('KeyC'); ok(S.control !== u.id && S.control !== base.id && S.control !== 0, 'C jumps to the next unit');
    key('KeyR'); ok(S.control === base.id, 'R takes the seat of the base');
    const bx = base.x, bz = base.z; key('KeyW'); await game(1.5); key('KeyW', {}, 'keyup');
    ok(Math.hypot(base.x - bx, base.z - bz) > 8, 'W moves the base');
    key('KeyB'); ok(G.state().mode === 'cmd' && S.control === 0, 'B leaves the seat for the free camera');
    key('KeyB'); ok(G.state().mode === 'unit' && S.control === base.id, 'B again goes back to the last seat');

    // the missile flown by hand
    T.energy = 2000; T.strikeCd = 0; key('KeyZ');
    const m = sim.byId(S.control);
    ok(m && m.kind === 'cruise' && G.state().mode === 'unit', 'Z launches a cruise missile with the player in it');
    await game(1.2); const flew = m && Math.hypot(m.x - base.x, m.z - base.z) > 100;
    G.set({ fire: true }); await frames(3); G.set({ fire: false });
    await frames(3); ok(flew && !sim.byId(m.id) && S.control === base.id && G.state().mode === 'unit', 'it flies, a click detonates it, and the player is back in the seat it was launched from');

    // the three levels on the wheel
    key('KeyR'); ok(G.level() === 0, 'level 0: the seat');
    G.wheel(true); ok(G.level() === 1 && S.control === 0 && Math.hypot(G.cmd.x - base.x, G.cmd.z - base.z) < 5, 'wheel back: the field view, above the machine you were in');
    for (let i = 0; i < 14 && G.level() === 1; i++) G.wheel(true);
    ok(G.level() === 2 && G.state().mapOpen, 'wheel back again: the map');
    mouse('mousemove', 20, 20); G.wheel(false); ok(G.level() === 1, 'wheel forward: back to the field');
    const far = { x: sim.relays[1].x, z: sim.relays[1].z }; ok(!G.eyesOn(far.x, far.z) && G.eyesOn(base.x, base.z), 'the field view has eyes only near your own forces');
    const M2 = G.MINI(); click(M2.x + M2.k * (far.x + 1200), M2.y + M2.k * (far.z + 1200)); ok(Math.hypot(G.cmd.x - far.x, G.cmd.z - far.z) > 500, 'it refuses to jump where you cannot see');
    for (let i = 0; i < 20 && G.level() === 1; i++) G.wheel(false);
    ok(G.level() === 0 && S.control !== 0, 'wheel forward again: into the seat of the nearest unit');
    await frames(40);
    // the same levels on the keys, and playing without a mouse
    key('KeyR'); key('KeyT'); ok(G.level() === 1, 'T goes up a level');
    key('KeyT'); ok(G.level() === 2, 'T again reaches the map');
    key('KeyG'); ok(G.level() === 1, 'G comes down a level');
    key('KeyG'); ok(G.level() === 0 && S.control !== 0, 'G again lands in a seat');
    await frames(40);
    const drv = sim.byId(S.control), yaw0 = drv.yaw; key('ArrowLeft'); await frames(20); key('ArrowLeft', {}, 'keyup');
    ok(Math.abs(sim.byId(S.control).yaw - yaw0) > 0.1, 'arrow keys turn the view without a mouse');
    let sp = 0; const push2 = S.events.push; S.events.push = function (e) { if (e.t === 'shot' && e.pl) sp++; return push2.apply(this, arguments); };
    key('Space'); await game(1.2); key('Space', {}, 'keyup'); ok(sp >= 1 || !KINDS_DMG(sim.byId(S.control)), `Space fires (${sp} shots)`);
    key('ShiftLeft'); await frames(3); ok(G.zoomed(), 'Shift zooms the sight'); key('ShiftLeft', {}, 'keyup'); await frames(3);
    ok(G.audio(), 'the sound layer started with the match');
    // the see-through map and the full map
    key('KeyC'); const seat = S.control; key('KeyM'); ok(G.state().glass && !G.state().mapOpen && S.control === seat, 'M shows the see-through map without taking the controls');
    const sx0 = sim.byId(seat).x, sz0 = sim.byId(seat).z; key('KeyW'); await game(1); key('KeyW', {}, 'keyup');
    ok(Math.hypot(sim.byId(seat).x - sx0, sim.byId(seat).z - sz0) > 10, 'the vehicle still drives with it open');
    key('KeyM'); ok(!G.state().glass, 'M closes it');
    key('KeyM', { ctrlKey: true }); ok(S.control === base.id && G.state().mapOpen && G.state().mapFull, 'Ctrl+M returns to the base and opens the map full screen');
    key('Tab'); ok(!G.state().mapOpen, 'Tab closes it');
    // the map window, opened from the seat
    key('Tab'); ok(G.state().mapOpen && G.state().mode === 'unit' && S.control === base.id, 'Tab opens the map without leaving the seat');
    key('KeyQ'); ok(G.sel.size === 3, 'map: Q selects the whole army');
    const B = G.mapRect(), bx2 = B.x + B.k * (-480 + 1200), by2 = B.y + B.k * (-420 + 1200);
    mouse('contextmenu', bx2, by2);
    ok(sim.army(0).filter(a => a.order && Math.abs(a.order.x + 480) < 15).length === 3, 'map: right-click sends the selection to pylon A');
    key('KeyS'); ok(sim.army(0).every(a => !a.order), 'map: S stops them');
    key('KeyA'); click(bx2, by2); ok(sim.army(0).filter(a => a.order && a.order.am).length === 3 && !G.state().pending, 'map: A then a click sends them on attack-move');
    let spot = null;      // dry ground near the base, clear of the Power Station
    for (let i = 0; i < 24 && !spot; i++) { const a = i * 0.26, x = base.x + Math.cos(a) * 110, z = base.z + Math.sin(a) * 110; if (sim.height(x, z) > -12 && S.ents.concat(T.queue).every(o => !(o.kind === 'power') || Math.hypot((o.x || 0) - x, (o.z || 0) - z) > 40)) spot = { x, z }; }
    T.energy = 2000; key('Digit7'); click(B.x + B.k * (spot.x + 1200), B.y + B.k * (spot.z + 1200));
    ok(T.queue.some(q => q.kind === 'radar'), `map: key 7 then a click places a Radar by the base (${G.state().pending}; ${(document.getElementById('log').firstChild || {}).textContent})`);
    T.strikeCd = 0; const n0 = S.proj.filter(q => q.missile).length; mouse('mousemove', bx2 + 30, by2 + 30); key('KeyX');
    ok(S.proj.filter(q => q.missile).length === n0 + 1 || T.strikeCd > 0, 'map: X fires the missile at the mouse position');
    key('Tab'); ok(!G.state().mapOpen, 'Tab closes the map');
    key('KeyN'); key('KeyN'); key('Escape');     // (E is left out here: it would send the army to the crosshair instead)
    await game(30);
    const near = S.ents.filter(e => e.team === 0 && Math.hypot(e.x + 480, e.z + 420) < 110).length;
    ok(near >= 1 || S.pylons[0].owner === 0, `the sent units reach pylon A (${near} there, pylon progress ${S.pylons[0].p.toFixed(2)})`);
    ok(S.ents.some(e => e.kind === 'power' && e.team === 0), 'the Power Station stands');
    ok(G.brief() >= 1, `the demo mission advanced past its first objective (now at ${G.brief() + 1} of 10)`);
    ok(G.frames() > 500, `frames drawn: ${G.frames()}`);
    ok(G.errors.length === 0, 'no script errors ' + JSON.stringify(G.errors));
  } catch (e) { R.push('FAIL threw: ' + e.stack); }
  const p = document.createElement('pre'); p.id = 'smoke'; p.textContent = R.join('\n') + '\nDONE';
  p.style.cssText = 'position:fixed;top:0;left:260px;z-index:9;background:#000;color:#fff;padding:8px;margin:0;font-size:10px'; document.body.append(p);
})();
