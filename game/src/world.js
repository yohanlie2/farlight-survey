// FARLIGHT — the world and its rules. One job: build the Reach from a seed
// and step it forward: thrust and drift, scanning, mining, docking, flares,
// collisions, scooping, and the win/lose conditions.
import { MISSION, SHIP, PLANETS, STATION, STAR, ANOMALIES, BELTS, WORLD, STEP } from './config.js';
import { mulberry32, range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** Waypoints around the belts and the star's flare zone, computed once per
 * leg so a route never flip-flops. When an obstacle blocks the way, both
 * sides are tried and the shorter whole route wins, so a detour around one
 * hazard never blunders into another. */
export function computeRoute(fromX, fromY, tx, ty) {
  const obstacles = [
    ...BELTS.map((b) => ({ x: b.x, y: b.y, clear: 560, push: 720 })),
    { x: STAR.x, y: STAR.y, clear: STAR.r + MISSION.flareRange + 130, push: STAR.r + MISSION.flareRange + 280 },
  ];
  const legLen = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  function routeFrom(cx, cy, depth) {
    const dx = tx - cx;
    const dy = ty - cy;
    const len = Math.hypot(dx, dy);
    if (len < 1) return [];
    let hit = null;
    for (const o of obstacles) {
      // An obstacle that holds the ship or the target is not in the way:
      // the route is meant to start or end inside it.
      if (Math.hypot(cx - o.x, cy - o.y) < o.clear) continue;
      if (Math.hypot(tx - o.x, ty - o.y) < o.clear) continue;
      let t = ((o.x - cx) * dx + (o.y - cy) * dy) / (len * len);
      t = Math.max(0, Math.min(1, t));
      if (Math.hypot(o.x - (cx + dx * t), o.y - (cy + dy * t)) < o.clear) { hit = o; break; }
    }
    if (!hit) return [];
    if (depth > 3) return null; // no clear route this deep: reject, don't pretend
    const nx = -dy / len;
    const ny = dx / len;
    let best = null;
    let bestLen = Infinity;
    for (const side of [1, -1]) {
      const wp = { x: hit.x + nx * side * hit.push, y: hit.y + ny * side * hit.push };
      const rest = routeFrom(wp.x, wp.y, depth + 1);
      if (rest === null) continue;
      let total = legLen(cx, cy, wp.x, wp.y);
      let px = wp.x;
      let py = wp.y;
      for (const q of rest) { total += legLen(px, py, q.x, q.y); px = q.x; py = q.y; }
      total += legLen(px, py, tx, ty);
      if (total < bestLen) { bestLen = total; best = [wp, ...rest]; }
    }
    return best;
  }
  return routeFrom(fromX, fromY, 0) || [];
}

/** Pick a parking orbit for a planet: prefer the ship's side, but move around
 * the planet when a belt or the star crowds that side, so the ship never has
 * to crawl in through rocks to park. The orbit stays 150 units off the
 * surface, inside the 230-unit scan range. */
function parkingAngle(world, planet) {
  const hazards = [
    ...BELTS.map((b) => ({ x: b.x, y: b.y, r: 450 })),
    { x: world.star.x, y: world.star.y, r: 950 },
  ];
  const shipAng = Math.atan2(world.ship.y - planet.y, world.ship.x - planet.x);
  let bestAng = shipAng;
  let bestScore = -Infinity;
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const px = planet.x + Math.cos(ang) * (planet.r + 150);
    const py = planet.y + Math.sin(ang) * (planet.r + 150);
    let clearance = Infinity;
    for (const h of hazards) clearance = Math.min(clearance, Math.hypot(px - h.x, py - h.y) - h.r);
    const dAng = Math.abs(((ang - shipAng + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const score = clearance - dAng * 25;
    if (score > bestScore) { bestScore = score; bestAng = ang; }
  }
  return bestAng;
}

/** Point the autopilot at (x, y), routing around belts and the flare zone. */
export function setAutopilot(world, x, y) {
  // Never fly into a planet or the station: stop at a parking orbit instead,
  // on the ship's own side, close enough to scan or dock from.
  let name = null;
  for (const p of world.planets) {
    if (Math.hypot(x - p.x, y - p.y) < p.r + 120) {
      const ang = parkingAngle(world, p);
      x = p.x + Math.cos(ang) * (p.r + 150);
      y = p.y + Math.sin(ang) * (p.r + 150);
      name = p.name;
      break;
    }
  }
  if (Math.hypot(x - world.station.x, y - world.station.y) < 160) {
    const ang = Math.atan2(world.ship.y - world.station.y, world.ship.x - world.station.x);
    x = world.station.x + Math.cos(ang) * 120;
    y = world.station.y + Math.sin(ang) * 120;
    name = world.station.name;
  }
  world.ship.route = computeRoute(world.ship.x, world.ship.y, x, y);
  world.ship.auto = { x, y };
  world.ship.autoName = name;
}

function turnToward(angle, target, maxStep) {
  let d = target - angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) <= maxStep) return target;
  return angle + Math.sign(d) * maxStep;
}

/** Close enough to count as arrived: strictly inside the radius. A bounce
 * off a rock near the target must never switch the autopilot off — the ship
 * turns back and tries again instead of stranding itself. */
function reached(ship, tx, ty, radius) {
  return dist(ship.x, ship.y, tx, ty) < radius;
}

export function createWorld(seed) {
  const rand = mulberry32(seed);
  const planets = PLANETS.map((p) => ({
    ...p,
    surveyed: false,
    scanProgress: 0,
    spin: rand() * Math.PI * 2,
    spinRate: range(rand, 0.02, 0.08) * (rand() < 0.5 ? -1 : 1),
  }));
  const asteroids = [];
  const belts = [
    { x: BELTS[0].x, y: BELTS[0].y, n: 26, spread: 420 },
    { x: BELTS[1].x, y: BELTS[1].y, n: 24, spread: 380 },
  ];
  for (const belt of belts) {
    for (let i = 0; i < belt.n; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * belt.spread;
      // Rocks orbit their belt centre instead of drifting away: the belts
      // keep their shape, so a route around them stays around them.
      asteroids.push({
        cx: belt.x, cy: belt.y,
        orbitR: r, angle: a, omega: range(rand, -0.02, 0.02),
        x: belt.x + Math.cos(a) * r,
        y: belt.y + Math.sin(a) * r,
        r: range(rand, 10, 26),
        ore: 3,
        rot: rand() * Math.PI * 2,
        vr: range(rand, -0.3, 0.3),
        hitCooldown: 0,
      });
    }
  }
  const anomalies = ANOMALIES.map((a) => ({ ...a, found: false }));
  // A drifting starfield in three parallax layers, fixed by the seed.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [150, 90, 45][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rand() * WORLD.width,
        y: rand() * WORLD.height,
        layer,
        size: range(rand, 0.6, 1.6 + layer * 0.7),
        tw: rand() * Math.PI * 2,
      });
    }
  }
  const nebulae = [];
  for (let i = 0; i < 7; i += 1) {
    nebulae.push({
      x: rand() * WORLD.width,
      y: rand() * WORLD.height,
      r: range(rand, 300, 700),
      hue: [265, 200, 320, 20, 160][i % 5],
    });
  }
  return {
    seed,
    screen: SCREEN_TITLE,
    timeLeft: MISSION.timeLimitSec,
    elapsed: 0,
    score: 0,
    fuel: MISSION.fuelMax,
    hull: MISSION.hullMax,
    ore: 0,
    credits: 40,
    relics: 0,
    ship: {
      x: STATION.x, y: STATION.y - 130, vx: 0, vy: 0,
      angle: -Math.PI / 2, thrusting: false,
      auto: null, // {x, y} autopilot destination, or null
      autoName: null, // name of the place the autopilot is flying to, or null
      route: [], // waypoints the autopilot flies first, in order
    },
    planets,
    asteroids,
    anomalies,
    stars,
    nebulae,
    station: { ...STATION },
    star: { ...STAR },
    log: [],
    particles: [],
    mapOpen: false,
    docked: false,
    banner: null, // {title, sub, t}
    scanTarget: null,
    scanHold: false,
    mineHold: false,
    mineTarget: null,
    mineProgress: 0,
    flare: { phase: 'idle', t: 0, nextIn: 30 },
    scooping: false,
    flareFlash: 0,
    stats: { surveyed: 0, mined: 0, docked: 0 },
    endReason: '',
    best: 0,
  };
}

export function surveysDone(world) {
  return world.planets.filter((p) => p.surveyed).length;
}

export function log(world, text) {
  world.log.push({ t: world.elapsed, text });
  if (world.log.length > 7) world.log.shift();
}

export function showBanner(world, title, sub) {
  world.banner = { title, sub: sub || '', t: 0 };
}

function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0, maxLife: 0.5 + Math.random() * 0.5,
      size: 1.5 + Math.random() * 2.5, color,
    });
  }
}

function nearestPlanet(world, maxD) {
  let best = null;
  let bestD = maxD;
  for (const p of world.planets) {
    const d = dist(world.ship.x, world.ship.y, p.x, p.y) - p.r;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function nearestAsteroid(world, maxD) {
  let best = null;
  let bestD = maxD;
  for (const a of world.asteroids) {
    if (a.ore <= 0) continue;
    const d = dist(world.ship.x, world.ship.y, a.x, a.y) - a.r;
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

function nearestAnomaly(world, maxD) {
  let best = null;
  let bestD = maxD;
  for (const a of world.anomalies) {
    if (a.found) continue;
    const d = dist(world.ship.x, world.ship.y, a.x, a.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

/** One fixed step of the simulation. `input` is {left,right,thrust,brake,scan,mine,autopilot}. */
export function step(world, dt, input) {
  if (world.screen !== SCREEN_PLAY || world.docked) {
    // The world still breathes on the title screen.
    for (const p of world.planets) p.spin += p.spinRate * dt;
    if (world.banner) world.banner.t += dt;
    return;
  }
  const ship = world.ship;
  world.elapsed += dt;
  world.timeLeft -= dt;

  // --- steering: keyboard rotate/thrust, or mouse autopilot ---
  ship.thrusting = false;
  if (input.left) ship.angle -= SHIP.turnRate * dt;
  if (input.right) ship.angle += SHIP.turnRate * dt;
  let wantThrust = !!input.thrust;
  if (ship.auto) {
    // Follow the route's waypoints first, then the destination itself.
    let target = ship.auto;
    let targetRadius = 80;
    while (ship.route.length > 0) {
      const wp = ship.route[0];
      if (reached(ship, wp.x, wp.y, 120)) ship.route.shift();
      else { target = wp; targetRadius = 120; break; }
    }
    const d = dist(ship.x, ship.y, target.x, target.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (target === ship.auto && reached(ship, target.x, target.y, targetRadius)) {
      if (ship.autoName) {
        log(world, ship.autoName === world.station.name
          ? `Arrived at ${ship.autoName} — press H to dock.`
          : `Arrived at ${ship.autoName} — hold E to scan.`);
      }
      ship.auto = null;
      ship.autoName = null;
      ship.route = [];
      // Parking brake: settle at the orbit instead of coasting on past it.
      ship.vx *= 0.3;
      ship.vy *= 0.3;
    } else {
      const want = angleTo(ship.x, ship.y, target.x, target.y);
      ship.angle = turnToward(ship.angle, want, SHIP.turnRate * dt);
      const aligned = Math.abs(((want - ship.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.5;
      // Coast once up to speed: thrusting at full speed only burns fuel.
      wantThrust = aligned && speed < 230 && (d > 60 || speed < 60);
      // Ease off as the target nears, so the ship settles instead of orbiting it.
      if (d < 160 && speed > 150) {
        const f = Math.exp(-0.9 * dt);
        ship.vx *= f;
        ship.vy *= f;
      }
      if (input.brake) { ship.auto = null; ship.autoName = null; ship.route = []; }
    }
  }
  if (input.brake) {
    ship.vx *= Math.pow(0.12, dt);
    ship.vy *= Math.pow(0.12, dt);
  }
  if (wantThrust && world.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    world.fuel = Math.max(0, world.fuel - SHIP.fuelBurnPerSec * dt);
    ship.thrusting = true;
    // Exhaust sparks behind the ship.
    const bx = ship.x - Math.cos(ship.angle) * 18;
    const by = ship.y - Math.sin(ship.angle) * 18;
    world.particles.push({
      x: bx, y: by,
      vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 40,
      vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 40,
      life: 0, maxLife: 0.35, size: 2.5, color: '#ffb347',
    });
  }
  // Drag and speed cap.
  const dragF = Math.exp(-SHIP.drag * dt);
  ship.vx *= dragF;
  ship.vy *= dragF;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft walls of the sector.
  if (ship.x < 60) { ship.x = 60; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 60) { ship.x = WORLD.width - 60; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 60) { ship.y = 60; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 60) { ship.y = WORLD.height - 60; ship.vy = -Math.abs(ship.vy) * 0.5; }

  for (const p of world.planets) p.spin += p.spinRate * dt;

  // --- hydrogen scoop near Threnody ---
  const threnody = world.planets.find((p) => p.id === 'threnody');
  world.scooping = false;
  if (threnody && dist(ship.x, ship.y, threnody.x, threnody.y) < threnody.r + MISSION.scoopRange
    && world.fuel < MISSION.fuelMax) {
    world.fuel = Math.min(MISSION.fuelMax, world.fuel + 8 * dt);
    world.scooping = true;
  }

  // --- scanning ---
  const planet = nearestPlanet(world, MISSION.scanRange);
  if (input.scan && planet && !planet.surveyed) {
    world.scanTarget = planet;
    planet.scanProgress += dt / MISSION.surveySeconds;
    // Hold position while scanning: the surveyor locks on and the ship
    // station-keeps, so a slow drift out of range cannot stall the scan.
    ship.vx *= Math.pow(0.12, dt);
    ship.vy *= Math.pow(0.12, dt);
    if (Math.random() < dt * 6) burst(world, planet.x, planet.y, planet.glow, 1, 30);
    if (planet.scanProgress >= 1) {
      planet.surveyed = true;
      planet.scanProgress = 0;
      world.scanTarget = null;
      world.score += MISSION.surveyScore;
      world.stats.surveyed += 1;
      log(world, `Surveyed ${planet.name} — ${planet.blurb}. +${MISSION.surveyScore} score.`);
      showBanner(world, `DISCOVERED: ${planet.name.toUpperCase()}`, planet.find);
    }
  } else {
    if (world.scanTarget) world.scanTarget.scanProgress = Math.max(0, world.scanTarget.scanProgress - dt * 0.5);
    world.scanTarget = null;
  }

  // --- mining ---
  const rock = nearestAsteroid(world, MISSION.mineRange);
  if (input.mine && rock) {
    world.mineTarget = rock;
    world.mineProgress += dt;
    if (world.mineProgress >= 0.8) {
      world.mineProgress = 0;
      rock.ore -= 1;
      world.ore += 1;
      world.stats.mined += 1;
      burst(world, rock.x, rock.y, '#d8c08a', 6, 60);
      if (rock.ore <= 0 && world.elapsed - (world.lastOreLog || -99) > 25) {
        world.lastOreLog = world.elapsed;
        log(world, 'Asteroid depleted. Its ore is yours now.');
      }
    }
  } else {
    world.mineTarget = null;
    world.mineProgress = 0;
  }

  // --- anomalies: fly close and they trigger ---
  const anomaly = nearestAnomaly(world, 70);
  if (anomaly) {
    anomaly.found = true;
    if (anomaly.kind === 'relic') {
      world.relics += 1;
      world.score += MISSION.relicScore;
      log(world, `${anomaly.find} +${MISSION.relicScore} score.`);
      showBanner(world, 'RELIC FRAGMENT RECOVERED', anomaly.find);
      burst(world, anomaly.x, anomaly.y, '#e8c96a', 24, 120);
    } else if (anomaly.kind === 'cache') {
      world.fuel = Math.min(MISSION.fuelMax, world.fuel + 25);
      world.credits += 20;
      log(world, `${anomaly.find}`);
      showBanner(world, 'SUPPLY CACHE', anomaly.find);
      burst(world, anomaly.x, anomaly.y, '#7be0a3', 18, 100);
    } else if (anomaly.kind === 'mites') {
      world.fuel = Math.max(0, world.fuel - 15);
      log(world, `${anomaly.find}`);
      showBanner(world, 'VOID MITES', anomaly.find);
      burst(world, anomaly.x, anomaly.y, '#c05a7a', 18, 100);
    }
  }

  // --- asteroid collisions ---
  for (const a of world.asteroids) {
    a.angle += a.omega * dt;
    a.x = a.cx + Math.cos(a.angle) * a.orbitR;
    a.y = a.cy + Math.sin(a.angle) * a.orbitR;
    a.rot += a.vr * dt;
    if (a.hitCooldown > 0) a.hitCooldown -= dt;
    const d = dist(ship.x, ship.y, a.x, a.y);
    if (d < a.r + SHIP.radius && a.hitCooldown <= 0) {
      a.hitCooldown = 1;
      const sp = Math.hypot(ship.vx, ship.vy);
      // Bounce off.
      const nx = (ship.x - a.x) / (d || 1);
      const ny = (ship.y - a.y) / (d || 1);
      ship.vx = nx * Math.max(90, sp * 0.6);
      ship.vy = ny * Math.max(90, sp * 0.6);
      if (sp > MISSION.collisionSpeed) {
        world.hull = Math.max(0, world.hull - MISSION.collisionDamage);
        log(world, `Hull scrape on an asteroid —${MISSION.collisionDamage} hull.`);
        burst(world, ship.x, ship.y, '#ff8a5c', 10, 90);
      }
    }
  }

  // --- solar flare cycle ---
  const flare = world.flare;
  if (flare.phase === 'idle') {
    flare.nextIn -= dt;
    if (flare.nextIn <= 0) {
      flare.phase = 'warn';
      flare.t = 0;
      log(world, 'WARNING: solar flare building on Ember. Get clear of the star!');
    }
  } else if (flare.phase === 'warn') {
    flare.t += dt;
    if (flare.t >= MISSION.flareWarnSec) {
      flare.phase = 'hit';
      flare.t = 0;
      world.flareFlash = 1;
      if (dist(ship.x, ship.y, world.star.x, world.star.y) < world.star.r + MISSION.flareRange) {
        world.hull = Math.max(0, world.hull - MISSION.flareDamage);
        log(world, `Solar flare caught the ship —${MISSION.flareDamage} hull.`);
        burst(world, ship.x, ship.y, '#ffd76a', 20, 140);
      } else {
        log(world, 'Solar flare washed over the Reach. You were clear of it.');
      }
    }
  } else {
    flare.t += dt;
    if (flare.t >= 2) {
      flare.phase = 'idle';
      flare.nextIn = MISSION.flarePeriodSec;
    }
  }
  if (world.flareFlash > 0) world.flareFlash = Math.max(0, world.flareFlash - dt * 1.5);

  // --- out of fuel: the ship slowly takes damage ---
  if (world.fuel <= 0 && world.hull > 0) {
    world.hull = Math.max(0, world.hull - MISSION.outOfFuelHullPerSec * dt);
  }

  // --- particles ---
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const pt = world.particles[i];
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.life >= pt.maxLife) world.particles.splice(i, 1);
  }
  if (world.banner) world.banner.t += dt;

  // --- endings ---
  if (world.hull <= 0) {
    world.screen = SCREEN_OVER;
    world.endReason = world.fuel <= 0
      ? 'The ship broke apart, adrift and out of fuel.'
      : 'Hull integrity lost. The Reach keeps its secrets.';
  } else if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.screen = SCREEN_OVER;
    world.endReason = 'The mission window closed with the survey unfinished.';
  }
}

/** Dock at Hearthgate: sell ore, buy fuel and repairs. Returns a summary line. */
export function dock(world) {
  const d = dist(world.ship.x, world.ship.y, world.station.x, world.station.y);
  if (d > MISSION.dockRange + 40) return null;
  world.docked = true;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.ship.auto = null;
  world.ship.route = [];
  world.stats.docked += 1;
  if (surveysDone(world) >= MISSION.surveysToWin) {
    // Bringing the survey home ends the game in a win.
    world.score += Math.round(world.timeLeft);
    world.screen = SCREEN_WIN;
    world.endReason = 'All six worlds surveyed. The data is home.';
    world.docked = false;
    return 'win';
  }
  log(world, `Docked at ${world.station.name}. Sell ore, refuel, repair.`);
  return 'docked';
}

export function undock(world) {
  world.docked = false;
}

export function sellOre(world) {
  if (world.ore <= 0) return 0;
  const earned = world.ore * MISSION.orePrice;
  world.credits += earned;
  world.score += world.ore * 2;
  world.ore = 0;
  return earned;
}

export function buyFuel(world) {
  const need = MISSION.fuelMax - world.fuel;
  if (need <= 0) return 0;
  const afford = Math.floor(world.credits / MISSION.fuelPrice);
  const units = Math.min(need, afford);
  if (units <= 0) return 0;
  world.fuel += units;
  world.credits -= units * MISSION.fuelPrice;
  return units;
}

export function repair(world) {
  const need = MISSION.hullMax - world.hull;
  if (need <= 0) return 0;
  const afford = Math.floor(world.credits / MISSION.repairPrice);
  const units = Math.min(need, afford);
  if (units <= 0) return 0;
  world.hull += units;
  world.credits -= units * MISSION.repairPrice;
  return units;
}

export function launch(world) {
  world.screen = SCREEN_PLAY;
  log(world, 'Launched from Hearthgate. Survey all six worlds, then come home.');
  log(world, 'Click anywhere to fly there. Hold E near a planet to scan it.');
}

export function resetWorld(world, seed) {
  const fresh = createWorld(seed === undefined ? world.seed : seed);
  fresh.best = world.best;
  Object.keys(fresh).forEach((k) => { world[k] = fresh[k]; });
}
