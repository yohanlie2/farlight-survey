// FARLIGHT — rendering. One job: paint everything the player sees on the
// canvas: nebulae, starfield, the star, planets, asteroids, the station,
// the ship, particles, scan rings, and the map view.
import { VIEW, WORLD, MISSION } from './config.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/** Camera for normal play: follows the ship, clamped to the sector. */
export function playCamera(world) {
  const scale = 1;
  const halfW = (VIEW.width / 2) / scale;
  const halfH = (VIEW.height / 2) / scale;
  return {
    x: clamp(world.ship.x, halfW, WORLD.width - halfW),
    y: clamp(world.ship.y, halfH, WORLD.height - halfH),
    scale, w: VIEW.width, h: VIEW.height,
  };
}

/** Camera for the map: the whole sector fitted on screen. */
export function mapCamera() {
  const scale = Math.min(VIEW.width / WORLD.width, VIEW.height / WORLD.height) * 0.96;
  return { x: WORLD.width / 2, y: WORLD.height / 2, scale, w: VIEW.width, h: VIEW.height };
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawStarfield(ctx, world, cam, time) {
  for (const s of world.stars) {
    const px = (s.x - cam.x * (0.15 + s.layer * 0.12)) * cam.scale + VIEW.width / 2;
    const py = (s.y - cam.y * (0.15 + s.layer * 0.12)) * cam.scale + VIEW.height / 2;
    if (px < -4 || px > VIEW.width + 4 || py < -4 || py > VIEW.height + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.3 + s.tw);
    ctx.globalAlpha = tw * (0.5 + s.layer * 0.22);
    circle(ctx, px, py, s.size * cam.scale, s.layer === 2 ? '#cfe4ff' : '#ffffff');
  }
  ctx.globalAlpha = 1;
}

function drawNebulae(ctx, world, cam) {
  for (const n of world.nebulae) {
    const px = (n.x - cam.x) * cam.scale + VIEW.width / 2;
    const py = (n.y - cam.y) * cam.scale + VIEW.height / 2;
    const r = n.r * cam.scale;
    if (px < -r || px > VIEW.width + r || py < -r || py > VIEW.height + r) continue;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `hsla(${n.hue}, 70%, 45%, 0.13)`);
    g.addColorStop(1, `hsla(${n.hue}, 70%, 45%, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
}

function drawStar(ctx, world, cam, time) {
  const s = world.star;
  const px = (s.x - cam.x) * cam.scale + VIEW.width / 2;
  const py = (s.y - cam.y) * cam.scale + VIEW.height / 2;
  const r = s.r * cam.scale;
  const pulse = 1 + 0.03 * Math.sin(time * 0.8);
  const corona = ctx.createRadialGradient(px, py, r * 0.4, px, py, r * 2.6);
  corona.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  corona.addColorStop(0.4, 'rgba(255, 140, 50, 0.18)');
  corona.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = corona;
  ctx.fillRect(px - r * 2.6, py - r * 2.6, r * 5.2, r * 5.2);
  const body = ctx.createRadialGradient(px - r * 0.25, py - r * 0.25, r * 0.1, px, py, r * pulse);
  body.addColorStop(0, '#fff6d8');
  body.addColorStop(0.55, '#ffcf6e');
  body.addColorStop(1, '#ff7a2a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(px, py, r * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 246, 216, 0.9)';
  ctx.font = `600 ${Math.max(13, 15 * cam.scale)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBER', px, py + r + 22 * cam.scale);
}

function drawPlanet(ctx, p, cam, time, showLabel) {
  const px = (p.x - cam.x) * cam.scale + VIEW.width / 2;
  const py = (p.y - cam.y) * cam.scale + VIEW.height / 2;
  const r = p.r * cam.scale;
  if (px < -r - 80 || px > VIEW.width + r + 80 || py < -r - 80 || py > VIEW.height + r + 80) return;
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(px, py, r * 0.85, px, py, r * 1.45);
  glow.addColorStop(0, p.glow + '44');
  glow.addColorStop(1, p.glow + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, r * 1.45, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  const body = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.1, px, py, r);
  body.addColorStop(0, p.base);
  body.addColorStop(1, p.deep);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  // Surface marks, rotating slowly with the planet.
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = Math.max(2, r * 0.08);
  if (p.type === 'gas') {
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.ellipse(px, py + i * r * 0.32, r * 1.05, r * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (p.type === 'volcanic') {
    ctx.fillStyle = 'rgba(255, 120, 40, 0.5)';
    for (let i = 0; i < 5; i += 1) {
      const a = p.spin + (i * 1.7);
      circle(ctx, px + Math.cos(a) * r * 0.55, py + Math.sin(a * 1.3) * r * 0.5, r * 0.13, 'rgba(255, 120, 40, 0.55)');
    }
  } else if (p.type === 'ice' || p.type === 'ocean') {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 4; i += 1) {
      const a = p.spin * 0.7 + i * 1.9;
      ctx.beginPath();
      ctx.ellipse(px + Math.cos(a) * r * 0.5, py + Math.sin(a) * r * 0.45, r * 0.34, r * 0.16, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 6; i += 1) {
      const a = p.spin + i * 2.4;
      circle(ctx, px + Math.cos(a) * r * 0.6, py + Math.sin(a * 1.1) * r * 0.55, r * 0.09, 'rgba(0,0,0,0.25)');
    }
  }
  // Night side shading.
  const shade = ctx.createLinearGradient(px - r, py - r, px + r, py + r);
  shade.addColorStop(0, 'rgba(255,255,255,0.10)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = shade;
  ctx.fillRect(px - r, py - r, r * 2, r * 2);
  ctx.restore();
  // Rings for the gas giant.
  if (p.type === 'gas') {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(242, 212, 146, 0.5)';
    ctx.lineWidth = Math.max(3, r * 0.09);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.7, r * 0.42, 0, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();
  }
  // Surveyed checkmark ring.
  if (p.surveyed) {
    ctx.strokeStyle = '#7be0a3';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(px, py, r + 10 * cam.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (showLabel) {
    ctx.fillStyle = '#e8f0ff';
    ctx.font = `600 ${Math.max(12, 14 * cam.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(p.surveyed ? `✓ ${p.name}` : p.name, px, py + r + 20 * cam.scale);
  }
}

function drawAsteroids(ctx, world, cam) {
  for (const a of world.asteroids) {
    if (a.ore <= 0) continue;
    const px = (a.x - cam.x) * cam.scale + VIEW.width / 2;
    const py = (a.y - cam.y) * cam.scale + VIEW.height / 2;
    const r = a.r * cam.scale;
    if (px < -r - 20 || px > VIEW.width + r + 20 || py < -r - 20 || py > VIEW.height + r + 20) continue;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a.rot);
    ctx.fillStyle = '#8a7a62';
    ctx.strokeStyle = '#5d5040';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const pts = 7;
    for (let i = 0; i <= pts; i += 1) {
      const ang = (i / pts) * Math.PI * 2;
      const rr = r * (0.78 + 0.22 * Math.sin(ang * 3 + a.rot));
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d8c08a';
    circle(ctx, -r * 0.25, -r * 0.15, r * 0.16, '#d8c08a');
    circle(ctx, r * 0.3, r * 0.25, r * 0.12, '#d8c08a');
    ctx.restore();
  }
}

function drawStation(ctx, world, cam, time) {
  const s = world.station;
  const px = (s.x - cam.x) * cam.scale + VIEW.width / 2;
  const py = (s.y - cam.y) * cam.scale + VIEW.height / 2;
  const r = s.r * cam.scale;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(time * 0.15);
  ctx.strokeStyle = '#9fb6d8';
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
  circle(ctx, px, py, r * 0.22, '#ffd76a');
  ctx.fillStyle = '#e8f0ff';
  ctx.font = `600 ${Math.max(12, 14 * cam.scale)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('HEARTHGATE', px, py + r + 20 * cam.scale);
}

function drawAnomalies(ctx, world, cam, time) {
  for (const a of world.anomalies) {
    if (a.found) continue;
    const px = (a.x - cam.x) * cam.scale + VIEW.width / 2;
    const py = (a.y - cam.y) * cam.scale + VIEW.height / 2;
    const r = a.r * cam.scale;
    const pulse = 1 + 0.15 * Math.sin(time * 2.4);
    const color = a.kind === 'mites' ? '#c05a7a' : a.kind === 'cache' ? '#7be0a3' : '#e8c96a';
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(px, py, r * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.font = `${Math.max(15, 19 * cam.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('?', px, py + 7 * cam.scale);
  }
}

function drawShip(ctx, world, cam) {
  const s = world.ship;
  const px = (s.x - cam.x) * cam.scale + VIEW.width / 2;
  const py = (s.y - cam.y) * cam.scale + VIEW.height / 2;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(s.angle + Math.PI / 2);
  const k = cam.scale;
  if (s.thrusting) {
    const flick = 14 + Math.random() * 10;
    const grad = ctx.createLinearGradient(0, 10 * k, 0, (10 + flick + 14) * k);
    grad.addColorStop(0, 'rgba(255, 220, 130, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 140, 60, 0.8)');
    grad.addColorStop(1, 'rgba(255, 80, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-5 * k, 10 * k);
    ctx.lineTo(0, (10 + flick + 12) * k);
    ctx.lineTo(5 * k, 10 * k);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a slim survey dart.
  ctx.fillStyle = '#dfe8f5';
  ctx.strokeStyle = '#5a6b84';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -16 * k);
  ctx.lineTo(10 * k, 10 * k);
  ctx.lineTo(4 * k, 6 * k);
  ctx.lineTo(-4 * k, 6 * k);
  ctx.lineTo(-10 * k, 10 * k);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#37b6ff';
  circle(ctx, 0, -4 * k, 3.4 * k, '#37b6ff');
  ctx.fillStyle = '#ff7a3c';
  ctx.fillRect(-7 * k, 7 * k, 3 * k, 3 * k);
  ctx.fillRect(4 * k, 7 * k, 3 * k, 3 * k);
  ctx.restore();
  // Autopilot destination marker.
  if (s.auto) {
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.8)';
    ctx.lineWidth = 1.5;
    const ax = (s.auto.x - cam.x) * cam.scale + VIEW.width / 2;
    const ay = (s.auto.y - cam.y) * cam.scale + VIEW.height / 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ax - 14, ay);
    ctx.lineTo(ax + 14, ay);
    ctx.moveTo(ax, ay - 14);
    ctx.lineTo(ax, ay + 14);
    ctx.stroke();
  }
}

function drawParticles(ctx, world, cam) {
  for (const pt of world.particles) {
    const px = (pt.x - cam.x) * cam.scale + VIEW.width / 2;
    const py = (pt.y - cam.y) * cam.scale + VIEW.height / 2;
    ctx.globalAlpha = Math.max(0, 1 - pt.life / pt.maxLife);
    circle(ctx, px, py, pt.size * cam.scale, pt.color);
  }
  ctx.globalAlpha = 1;
}

function drawScan(ctx, world, cam) {
  const p = world.scanTarget;
  if (!p) return;
  const px = (p.x - cam.x) * cam.scale + VIEW.width / 2;
  const py = (p.y - cam.y) * cam.scale + VIEW.height / 2;
  const r = (p.r + 26) * cam.scale;
  const sx = (world.ship.x - cam.x) * cam.scale + VIEW.width / 2;
  const sy = (world.ship.y - cam.y) * cam.scale + VIEW.height / 2;
  ctx.strokeStyle = 'rgba(120, 220, 255, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(px, py);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#78dcff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(px, py, r, -Math.PI / 2, -Math.PI / 2 + p.scanProgress * Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 220, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#bfeaff';
  ctx.font = `600 ${Math.max(12, 14 * cam.scale)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${p.name.toUpperCase()} ${Math.round(p.scanProgress * 100)}%`, px, py + r + 22 * cam.scale);
}

function drawMine(ctx, world, cam) {
  const rock = world.mineTarget;
  if (!rock) return;
  const px = (rock.x - cam.x) * cam.scale + VIEW.width / 2;
  const py = (rock.y - cam.y) * cam.scale + VIEW.height / 2;
  ctx.strokeStyle = '#d8c08a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(px, py, (rock.r + 12) * cam.scale, -Math.PI / 2, -Math.PI / 2 + (world.mineProgress / 0.8) * Math.PI * 2);
  ctx.stroke();
}

function drawFlareWarning(ctx, world) {
  if (world.flare.phase === 'warn') {
    const t = MISSION.flareWarnSec - world.flare.t;
    ctx.fillStyle = '#ffb347';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ SOLAR FLARE IN ${Math.ceil(t)} — CLEAR THE STAR ⚠`, VIEW.width / 2, 116);
  }
  if (world.flareFlash > 0) {
    ctx.fillStyle = `rgba(255, 190, 90, ${world.flareFlash * 0.28})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawScoop(ctx, world, cam) {
  if (!world.scooping) return;
  const p = world.planets.find((q) => q.id === 'threnody');
  const sx = (world.ship.x - cam.x) * cam.scale + VIEW.width / 2;
  const sy = (world.ship.y - cam.y) * cam.scale + VIEW.height / 2;
  const px = (p.x - cam.x) * cam.scale + VIEW.width / 2;
  const py = (p.y - cam.y) * cam.scale + VIEW.height / 2;
  ctx.strokeStyle = 'rgba(242, 212, 146, 0.6)';
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 7]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(px, py);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#f2d492';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCOOPING HYDROGEN +FUEL', sx, sy - 30);
}

/** Paint one frame. `mapMode` draws the sector chart instead of the play view. */
export function draw(ctx, world, cam, time, mapMode) {
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawNebulae(ctx, world, cam);
  drawStarfield(ctx, world, cam, time);
  drawStar(ctx, world, cam, time);
  for (const p of world.planets) drawPlanet(ctx, p, cam, time, mapMode);
  drawAsteroids(ctx, world, cam);
  drawStation(ctx, world, cam, time);
  drawAnomalies(ctx, world, cam, time);
  drawParticles(ctx, world, cam);
  drawShip(ctx, world, cam);
  if (!mapMode) {
    drawScan(ctx, world, cam);
    drawMine(ctx, world, cam);
    drawScoop(ctx, world, cam);
    drawFlareWarning(ctx, world);
  }
  if (mapMode) {
    // Route line from the ship to its autopilot target.
    if (world.ship.auto) {
      const sx = (world.ship.x - cam.x) * cam.scale + VIEW.width / 2;
      const sy = (world.ship.y - cam.y) * cam.scale + VIEW.height / 2;
      const ax = (world.ship.auto.x - cam.x) * cam.scale + VIEW.width / 2;
      const ay = (world.ship.auto.y - cam.y) * cam.scale + VIEW.height / 2;
      ctx.strokeStyle = 'rgba(120, 200, 255, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Header bar below the HUD (the top bar and objective pill sit above it).
    ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
    ctx.fillRect(0, 100, VIEW.width, 44);
    ctx.fillStyle = '#e8f0ff';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SECTOR CHART — THE EMBER REACH', 18, 129);
    ctx.textAlign = 'right';
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#9fb6d8';
    ctx.fillText('click a world to fly there · M to close', VIEW.width - 18, 128);
  }
}
