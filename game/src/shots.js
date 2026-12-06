// FARLIGHT — screenshot scenes. One job: stage each ?shot= frame by playing
// the real rules forward from a fresh world with a simple autopilot, so a
// screenshot is what a short game really looks like, and the same seed
// always gives the same frame.
import { STEP, MISSION } from './config.js';
import { createWorld, step, launch, computeRoute, setAutopilot, SCREEN_TITLE, SCREEN_PLAY } from './world.js';

const SAMPLE = STEP;

/** Steer toward a point: rotate to face it, thrust when roughly aligned. */
function steer(world, tx, ty) {
  const ship = world.ship;
  const want = Math.atan2(ty - ship.y, tx - ship.x);
  let d = want - ship.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const input = { left: false, right: false, thrust: false, brake: false, scan: false, mine: false };
  if (d > 0.12) input.right = true;
  else if (d < -0.12) input.left = true;
  else input.thrust = true;
  const dist = Math.hypot(tx - ship.x, ty - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < 120 && speed > 70) input.thrust = false;
  if (dist < 60) input.brake = true;
  return input;
}

function idleInput() {
  return { left: false, right: false, thrust: false, brake: false, scan: false, mine: false };
}

/** Fly the waypoints in order, up to `secondsEach` per leg. */
function flyWaypoints(world, points, secondsEach) {
  for (const wp of points) {
    runFor(world, secondsEach, (w) => {
      const d = Math.hypot(wp.x - w.ship.x, wp.y - w.ship.y);
      if (d < 150) return idleInput();
      return steer(w, wp.x, wp.y);
    }, (w) => Math.hypot(wp.x - w.ship.x, wp.y - w.ship.y) < 150);
  }
}

function nearestRock(world) {
  let best = null;
  let bestD = Infinity;
  for (const a of world.asteroids) {
    if (a.ore <= 0) continue;
    const d = Math.hypot(a.x - world.ship.x, a.y - world.ship.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

/** Run the world forward `seconds`, steering with `pilot(state)` each step. */
function runFor(world, seconds, pilot, until) {
  const n = Math.round(seconds / SAMPLE);
  for (let i = 0; i < n; i += 1) {
    if (world.screen !== SCREEN_PLAY) break;
    if (until && until(world)) break;
    step(world, SAMPLE, pilot ? pilot(world) : idleInput());
  }
}

/** Fly to a planet and hold the scan until it reaches `targetProgress` (0-1). */
function flyToScanPartial(world, planet, targetProgress, timeoutSec) {
  flyWaypoints(world, computeRoute(world.ship.x, world.ship.y, planet.x, planet.y), 25);
  runFor(world, timeoutSec, (w) => {
    const d = Math.hypot(planet.x - w.ship.x, planet.y - w.ship.y) - planet.r;
    if (d < MISSION.scanRange - 20) return { ...idleInput(), scan: true, brake: true };
    return steer(w, planet.x, planet.y);
  }, (w) => planet.scanProgress >= targetProgress);
}

function flyToPlanet(world, planet, seconds) {
  flyWaypoints(world, computeRoute(world.ship.x, world.ship.y, planet.x, planet.y), 25);
  runFor(world, seconds, (w) => {
    const d = Math.hypot(planet.x - w.ship.x, planet.y - w.ship.y) - planet.r;
    if (d < MISSION.scanRange - 20) return { ...idleInput(), scan: true, brake: true };
    return steer(w, planet.x, planet.y);
  });
}

/**
 * Stage the named scene on a fresh world and return the screen to draw.
 * Scenes: title, map, play, discover. Anything else is the title.
 */
export function stageShot(name, seed) {
  const world = createWorld(seed);
  if (name === 'map') {
    launch(world);
    const target = world.planets[0];
    const via = computeRoute(world.ship.x, world.ship.y, target.x, target.y)[0]
      || { x: target.x, y: target.y };
    runFor(world, 6, (w) => steer(w, via.x, via.y));
    world.mapOpen = true;
    setAutopilot(world, target.x, target.y);
    return { world, screen: SCREEN_PLAY };
  }
  if (name === 'play') {
    launch(world);
    // Survey Verdant Prime, then work the belt near it: steer to the
    // nearest ore rock and mine it, holding station beside the rock.
    flyToPlanet(world, world.planets[0], 55);
    runFor(world, 22, (w) => {
      const rock = nearestRock(w);
      if (!rock) return idleInput();
      const d = Math.hypot(rock.x - w.ship.x, rock.y - w.ship.y) - rock.r;
      if (d < 60) return { ...idleInput(), mine: true, brake: true };
      return steer(w, rock.x, rock.y);
    });
    return { world, screen: SCREEN_PLAY };
  }
  if (name === 'discover') {
    launch(world);
    // Survey Verdant Prime first, then fly to Frostmere and stop the
    // frame mid-scan, the ring about two-thirds drawn.
    flyToPlanet(world, world.planets[0], 55);
    flyToScanPartial(world, world.planets[2], 0.6, 60);
    return { world, screen: SCREEN_PLAY };
  }
  // Title: let the world breathe a few seconds behind the title card.
  runFor(world, 5, null);
  world.screen = SCREEN_TITLE;
  return { world, screen: SCREEN_TITLE };
}
