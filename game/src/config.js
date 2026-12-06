// FARLIGHT — tuning constants. One job: every number the game balances on,
// so a balance change is one edit here and nowhere else.
export const VIEW = { width: 1280, height: 800 };
export const WORLD = { width: 4600, height: 3000 };
export const STEP = 1 / 60;

export const MISSION = {
  timeLimitSec: 900, // 15:00 on the clock
  fuelMax: 100,
  hullMax: 100,
  surveysToWin: 6,
  surveySeconds: 2.5,
  scanRange: 230, // centre-to-centre distance that allows a scan
  mineRange: 70,
  dockRange: 120,
  scoopRange: 300, // distance from Threnody's centre that refuels the ship
  orePrice: 6, // credits per ore sold at Hearthgate
  fuelPrice: 0.5, // credits per unit of fuel
  repairPrice: 2, // credits per hull point
  surveyScore: 150,
  relicScore: 200,
  flareWarnSec: 6,
  flarePeriodSec: 55,
  flareRange: 700, // distance from the star that takes flare damage
  flareDamage: 12,
  outOfFuelHullPerSec: 1.5,
  collisionSpeed: 120, // impact speed that hurts
  collisionDamage: 6,
};

export const SHIP = {
  thrustAccel: 300,
  turnRate: 3.4, // radians per second
  maxSpeed: 340,
  drag: 0.02, // velocity retained per second is e^-drag: the ship coasts far
  fuelBurnPerSec: 1.3,
  radius: 14,
};

export const PLANETS = [
  { id: 'verdant', name: 'Verdant Prime', type: 'ocean', x: 1500, y: 900, r: 64,
    base: '#1f8f7a', deep: '#0b3d33', glow: '#37e0b8',
    blurb: 'an ocean world under a green sky',
    find: 'Tide-locked kelp forests sing at 40 Hz. Biologists will want this.' },
  { id: 'emberline', name: 'Emberline', type: 'volcanic', x: 3100, y: 900, r: 58,
    base: '#c33d1e', deep: '#4d130a', glow: '#ff7a3c',
    blurb: 'a volcanic world, still cooling',
    find: 'Lava tubes hold stable 21 C pockets. A colony could hide here.' },
  { id: 'frostmere', name: 'Frostmere', type: 'ice', x: 3400, y: 2100, r: 52,
    base: '#9fc6e8', deep: '#274b6d', glow: '#cfe9ff',
    blurb: 'an ice world with a warm heart',
    find: 'Subglacial sea detected. Something moves under the ice.' },
  { id: 'threnody', name: 'Threnody', type: 'gas', x: 1200, y: 2200, r: 96,
    base: '#c9a35f', deep: '#6d4f22', glow: '#f2d492',
    blurb: 'a banded gas giant, rich in hydrogen',
    find: 'Hydrogen scoop confirmed. Fly close to refuel — carefully.' },
  { id: 'rusthold', name: 'Rusthold', type: 'desert', x: 2300, y: 500, r: 48,
    base: '#b06a35', deep: '#5d3013', glow: '#e8a05c',
    blurb: 'a rust-red desert world',
    find: 'A derelict lander rests in the dunes. Its hold is intact.' },
  { id: 'pale', name: 'The Pale', type: 'barren', x: 900, y: 1500, r: 44,
    base: '#8d8d94', deep: '#3c3c44', glow: '#cfcfd6',
    blurb: 'a quiet grey world',
    find: 'Monolith fragments, older than the star. No one built these.' },
];

export const STATION = { name: 'Hearthgate', x: 2300, y: 2450, r: 26 };
export const STAR = { name: 'Ember', x: 2300, y: 1500, r: 120 };

// Asteroid belt centres: the autopilot routes around them, and around the
// star's flare zone, instead of through them.
export const BELTS = [{ x: 1800, y: 1650 }, { x: 2950, y: 1850 }];

export const ANOMALIES = [
  { id: 'relic-1', kind: 'relic', name: 'Relic Fragment', x: 800, y: 700, r: 30,
    find: 'Relic Fragment recovered: a shard of something that was a machine.' },
  { id: 'relic-2', kind: 'relic', name: 'Relic Fragment', x: 3800, y: 1300, r: 30,
    find: 'Relic Fragment recovered: it hums in a key no instrument knows.' },
  { id: 'relic-3', kind: 'relic', name: 'Relic Fragment', x: 2600, y: 2700, r: 30,
    find: 'Relic Fragment recovered: warm, though the void here is cold.' },
  { id: 'cache-1', kind: 'cache', name: 'Supply Cache', x: 3900, y: 2300, r: 26,
    find: 'Supply cache cracked open: +25 fuel, +20 credits.' },
  { id: 'mites-1', kind: 'mites', name: 'Void Mites', x: 1600, y: 2500, r: 26,
    find: 'Void mites! They chewed the lines: −15 fuel before they were purged.' },
];
