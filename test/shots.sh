#!/bin/bash
# Takes the standard set of screenshots into screenshots/. Needs the local server on port 8377.
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
D="$(cd "$(dirname "$0")/.." && pwd)/screenshots"
mkdir -p "$D"
shot() {
  "$CH" --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --window-size=1400,850 \
    --virtual-time-budget=3000 --screenshot="$D/$1" "http://localhost:8377/index.html?$2" >/dev/null 2>&1
}
shot 1_relay.png "auto&t=262"
shot 2_skiff.png "auto&t=200&in=skiff"
shot 3_kite.png "auto&t=215&in=kite"
shot 4_lancer.png "auto&t=300&in=lancer"
shot 5_map.png "auto&t=170&map"
shot 6_start.png "seed=7"
shot 7_tide_bell.png "auto&t=200&f=tide"
shot 8_tide_mote.png "auto&t=215&f=tide&in=mote"
shot 9_tide_thresher.png "auto&t=250&f=tide&in=thresher"
shot 10_tide_lantern.png "auto&t=200&f=tide&in=lantern"
shot 11_drift_windhold.png "auto&t=200&f=drift&e=concord"
shot 12_drift_runner.png "auto&t=230&f=drift&e=concord&in=runner"
shot 13_drift_howl.png "auto&t=215&f=drift&e=foundry&in=howl"
shot 14_drift_shrike.png "auto&t=240&f=drift&e=tide&in=shrike"
shot 15_concord_arc.png "auto&t=200&f=concord&e=drift"
shot 16_concord_warden.png "auto&t=240&f=concord&e=tide&in=warden"
shot 17_concord_bastion.png "auto&t=330&f=concord&e=foundry&in=bastion"
shot 18_concord_halo.png "auto&t=260&f=concord&e=drift&in=halo"
shot 23_foundry_gyre.png "auto&t=260&f=foundry&e=drift&in=gyre"
shot 24_concord_javelin.png "auto&t=215&f=concord&e=tide&in=javelin"
shot 25_drift_gale.png "auto&t=260&f=drift&e=tide&in=gale"
shot 26_drone.png "auto&t=150&f=foundry&e=tide&in=drone"
shot 27_gun_station.png "auto&t=330&f=foundry&e=tide&in=gun"
shot 28_power_station.png "auto&t=330&f=concord&e=tide&in=power"
ls -la "$D"
