# Ashen Relay

An original command-and-drive strategy game for the browser: you run a flying base, build units, and can take the
controls of any of them. This folder holds the demo skirmish (one map, one computer opponent).

## Run

    cd ashen-relay
    python3 -m http.server 8377
    # open http://localhost:8377

The page needs a local server because it loads JavaScript modules; opening index.html as a file does not work.

## Files

- `sim.js`: all rules (terrain, units, combat, pylons, computer commander). No drawing, runs in node.
- `main.js`: drawing (three.js), camera, input, sound, HUD and map.
- `index.html`: page, HUD markup and styles.
- `vendor/three.module.js`, `vendor/jsm/`: three.js 0.170 and its bloom add-ons (MIT licence, see `vendor/THREE_LICENSE`).
- `test/sim.test.js`: plays whole matches in node and checks the rules. `node test/sim.test.js`
- `test/smoke.js`, `test/run_smoke.mjs`: goes through the real key and mouse handlers in headless Chrome.
  `node test/run_smoke.mjs` (server must be running)
- `test/balance.mjs`: 24 computer-against-computer matches on equal income, to tune the factions against each other.
- `test/shots.sh`: retakes the screenshots in `screenshots/`. For a moment in a running fight use
  `node test/run_smoke.mjs URL out.png SECONDS` (real time; headless Chrome draws only a few frames a second).

## What is in the demo

Four factions (Foundry, Drifters, Concord are human; Tideborn is alien), each with a flying base and its own units,
including fighter jets, helicopters and cheap drones for the human sides. Every faction can place a Power Station,
a Radar and a Gun Station near its base and fire a missile from the base. Enemies show on the map only near your
units or inside Radar range.

## How it plays

One battle on three levels, joined by the mouse wheel:

- **SEAT**: first person inside one machine (the match opens in your base). You drive and fire; a driven unit hits
  harder and takes less damage. Each kind of machine has its own sight.
- **FIELD**: roll the wheel back and the camera rises above the machine you were in. Select with the mouse, right-click
  to move or attack, A for attack-move. The view only goes where your units or a Radar can see, and enemies outside
  that are not drawn.
- **MAP**: roll back again for the whole war as a chart, with the same mouse and keys.

T and G do the same as the wheel (up a level, down a level), and a two-finger scroll on a trackpad works too.
Without a mouse: arrow keys look, Space fires, Shift zooms, a two-finger click or Ctrl+click is the right button.
All sound is synthesized in the browser (no sound files). The top-left panel shows frames per second.

Rolling forward drops you from the map to the field at the mouse position, then into the seat of the unit under the
mouse. Units you are not driving follow their orders. The demo mission gives ten objectives that walk through all three
levels (`?nobrief` turns it off). Tab opens the map from anywhere, M is a see-through map while driving, Ctrl+M returns
to the base with the map open, Z flies a cruise missile by hand.

## Missions and the enemy commander

- **Mission 1, Breakthrough:** destroy the enemy base.
- **Mission 2, The Crossing:** own pylon C for three minutes in total, or destroy the enemy base. The enemy has the
  same clock and the same two ways to win.

The computer commander has three levels (easy, medium, hard). It plays the strategy only, gives the orders a player
gives on the map, and knows only what its units and Radars see. Easy and medium also get less income (0.5 and 0.85 of
yours); hard gets the same as you. The hard level's settings were found by a self-play search (`test/train.mjs`) and
checked on terrain the search had not seen. `node test/ladder.mjs 2` plays the levels against each other; add
`'{}' equal` to compare them at equal income.

## URL switches

- `?f=` and `?e=`: the player's and the enemy's faction (`foundry`, `drift`, `concord`, `tide`). The start screen sets these.
- `?m=1` or `?m=2`: the mission. `?d=easy|medium|hard`: the enemy commander's level.
- `?seed=N`: another terrain.
- `?lowfx`: no shadows, no bloom, coarser ground, for slow machines.
- `?cmd`: open in the free camera instead of the base seat.
- `?auto`: both sides run by the computer (for watching and screenshots); `&t=SECONDS` skips ahead,
  `&in=skiff` puts the camera in a unit (`&chase` for the outside camera), `&map` opens the map.
