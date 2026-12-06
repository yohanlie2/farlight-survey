// FARLIGHT — the game shell. One job: own the loop and the screens. It
// wires input, world, rendering and HUD together, and stages ?shot=
// frames for screenshots without ever starting the real loop.
import { VIEW, STEP, MISSION } from './config.js';
import {
  createWorld, step, launch, dock, undock, sellOre, buyFuel, repair,
  log, showBanner, resetWorld, setAutopilot, SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN, SCREEN_OVER,
} from './world.js';
import { createInput } from './input.js';
import { draw, playCamera, mapCamera } from './render.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';
import { unlockAudio, setThrust, blip, scanTick, chime, clunk, alarm, coin } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const els = {
  fuelFill: document.getElementById('fuel-fill'),
  fuelText: document.getElementById('fuel-text'),
  hullFill: document.getElementById('hull-fill'),
  hullText: document.getElementById('hull-text'),
  oreText: document.getElementById('ore-text'),
  creditsText: document.getElementById('credits-text'),
  dataText: document.getElementById('data-text'),
  timeText: document.getElementById('time-text'),
  scoreText: document.getElementById('score-text'),
  relicText: document.getElementById('relic-text'),
  objective: document.getElementById('objective'),
  logList: document.getElementById('log-list'),
  banner: document.getElementById('banner'),
  bannerTitle: document.getElementById('banner-title'),
  bannerSub: document.getElementById('banner-sub'),
  dockBtn: document.getElementById('dock-btn'),
  scanBtn: document.getElementById('scan-btn'),
  mineBtn: document.getElementById('mine-btn'),
  scoopNote: document.getElementById('scoop-note'),
  lowFuel: document.getElementById('low-fuel'),
  dockPanel: document.getElementById('dock-panel'),
  dockOre: document.getElementById('dock-ore'),
  dockCredits: document.getElementById('dock-credits'),
  dockFuel: document.getElementById('dock-fuel'),
  dockHull: document.getElementById('dock-hull'),
  sellBtn: document.getElementById('sell-btn'),
  fuelBtn: document.getElementById('fuel-btn'),
  repairBtn: document.getElementById('repair-btn'),
  undockBtn: document.getElementById('undock-btn'),
  endOverlay: document.getElementById('end-overlay'),
  endTitle: document.getElementById('end-title'),
  endReason: document.getElementById('end-reason'),
  endScore: document.getElementById('end-score'),
  titleOverlay: document.getElementById('title-overlay'),
  launchBtn: document.getElementById('launch-btn'),
  againBtn: document.getElementById('again-btn'),
  mapBtn: document.getElementById('map-btn'),
  helpLine: document.getElementById('help-line'),
};

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot');
const hud = createHud(els);

let world;
let time = 0;
let last = performance.now();
let cam = { x: 2300, y: 1500, scale: 1, w: VIEW.width, h: VIEW.height };
let prevFlarePhase = 'idle';
let prevSurveys = 0;
let prevRelics = 0;
let prevOre = 0;
let prevHull = MISSION.hullMax;

const input = createInput(canvas, () => cam);

function currentCamera() {
  return world.mapOpen ? mapCamera() : playCamera(world);
}

function openMap() {
  if (world.screen !== SCREEN_PLAY) return;
  world.mapOpen = true;
  els.mapBtn.textContent = '✕ CLOSE MAP';
  blip();
}

function closeMap() {
  world.mapOpen = false;
  els.mapBtn.textContent = '🗺 MAP (M)';
}

function tryDock() {
  const res = dock(world);
  if (res === 'win') {
    finish(true);
  } else if (res === 'docked') {
    hud.showDock(world,
      () => { const e = sellOre(world); if (e > 0) { coin(); log(world, `Sold ore for ${e} credits.`); } },
      () => { const u = buyFuel(world); if (u > 0) { coin(); log(world, `Refuelled ${u} units.`); } },
      () => { const u = repair(world); if (u > 0) { coin(); log(world, `Repaired ${u} hull.`); } },
      () => { undock(world); });
    blip();
  }
}

function finish(won) {
  setThrust(false);
  hud.hideDock();
  closeMap();
  const best = Math.max(world.best, world.score);
  try { localStorage.setItem('farlight-best', String(best)); } catch { /* private mode */ }
  world.best = best;
  hud.showEnd(world, won);
  if (won) chime();
}

function startGame() {
  unlockAudio();
  resetWorld(world, seed);
  hud.hideEnd();
  els.titleOverlay.classList.remove('show');
  launch(world);
  prevSurveys = 0;
  prevRelics = 0;
  prevOre = 0;
  prevHull = MISSION.hullMax;
  prevFlarePhase = 'idle';
}

// --- screenshot staging: one frozen frame, no loop ---
if (shotName) {
  const staged = stageShot(shotName, seed);
  world = staged.world;
  if (shotName === 'title') {
    // A scenic frame for the title card: Ember and the inner worlds at the edges.
    cam = { x: 2050, y: 1250, scale: 0.8, w: VIEW.width, h: VIEW.height };
  } else {
    cam = world.mapOpen ? mapCamera() : playCamera(world);
  }
  draw(ctx, world, cam, 0, world.mapOpen);
  hud.update(world);
  if (world.screen === SCREEN_TITLE) els.titleOverlay.classList.add('show');
  // A frozen frame: nothing else runs.
} else {
  world = createWorld(seed);
  try { world.best = Number(localStorage.getItem('farlight-best') || '0') || 0; } catch { /* private mode */ }
  document.getElementById('best-line').textContent = world.best > 0
    ? `Best survey so far: ${world.best} points.`
    : 'First flight? The Reach is waiting.';
  els.titleOverlay.classList.add('show');

  els.launchBtn.addEventListener('click', startGame);
  els.againBtn.addEventListener('click', startGame);
  els.mapBtn.addEventListener('click', () => (world.mapOpen ? closeMap() : openMap()));
  els.scanBtn.addEventListener('click', () => { unlockAudio(); });
  els.mineBtn.addEventListener('click', () => { unlockAudio(); });
  els.dockBtn.addEventListener('click', () => { unlockAudio(); tryDock(); });
  canvas.addEventListener('click', unlockAudio);
  window.addEventListener('keydown', (e) => {
    unlockAudio();
    if (e.code === 'KeyM' && world.screen === SCREEN_PLAY) {
      if (world.mapOpen) closeMap(); else openMap();
    }
    if (e.code === 'KeyH' && world.screen === SCREEN_PLAY) tryDock();
    if (e.code === 'Enter' && world.screen === SCREEN_TITLE) startGame();
    if (e.code === 'Enter' && (world.screen === SCREEN_WIN || world.screen === SCREEN_OVER)) startGame();
  });

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;

    // Mouse click: fly there (or pick a world on the map).
    const click = input.consumeClick();
    if (click && world.screen === SCREEN_PLAY && !world.docked) {
      // Clicking near a planet targets the planet itself.
      let tx = click.x;
      let ty = click.y;
      for (const p of world.planets) {
        if (Math.hypot(click.x - p.x, click.y - p.y) < p.r + 60) {
          tx = p.x;
          ty = p.y;
          break;
        }
      }
      setAutopilot(world, tx, ty);
      if (world.mapOpen) closeMap();
      blip();
    }

    const held = input.read();
    held.brake = held.brake || input.brakeKey();
    held.scan = held.scan || els.scanBtn.matches(':active');
    held.mine = held.mine || els.mineBtn.matches(':active');

    step(world, dt, held);
    cam = currentCamera();

    // Sound cues on state changes.
    setThrust(world.ship.thrusting && world.screen === SCREEN_PLAY);
    if (world.flare.phase === 'warn' && prevFlarePhase !== 'warn') alarm();
    prevFlarePhase = world.flare.phase;
    const surveys = world.planets.filter((p) => p.surveyed).length;
    if (surveys > prevSurveys) chime();
    prevSurveys = surveys;
    if (world.relics > prevRelics) chime();
    prevRelics = world.relics;
    if (world.ore > prevOre) coin();
    prevOre = world.ore;
    if (world.hull < prevHull - 0.5) clunk();
    prevHull = world.hull;
    if (world.scanTarget && Math.random() < dt * 4) scanTick();

    draw(ctx, world, cam, time, world.mapOpen);
    hud.update(world);
    if (world.screen === SCREEN_WIN && !els.endOverlay.classList.contains('show')) finish(true);
    if (world.screen === SCREEN_OVER && !els.endOverlay.classList.contains('show')) finish(false);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
