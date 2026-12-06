// FARLIGHT — the HUD. One job: everything drawn in DOM over the canvas:
// the top bar (fuel, hull, ore, credits, data, time, score), the discovery
// log, the objective line, banners, and the dock panel.
import { MISSION } from './config.js';
import { surveysDone } from './world.js';

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createHud(els) {
  let lastLogCount = 0;
  let lastBanner = null;

  function setBar(el, frac, good) {
    el.style.width = `${Math.max(0, Math.min(100, frac * 100))}%`;
    el.className = 'bar-fill' + (good ? '' : ' low');
  }

  return {
    update(world) {
      setBar(els.fuelFill, world.fuel / MISSION.fuelMax, world.fuel > 25);
      els.fuelText.textContent = `${Math.floor(world.fuel)}`;
      setBar(els.hullFill, world.hull / MISSION.hullMax, world.hull > 30);
      els.hullText.textContent = `${Math.floor(world.hull)}`;
      els.oreText.textContent = `${world.ore}`;
      els.creditsText.textContent = `${Math.floor(world.credits)}`;
      els.dataText.textContent = `${surveysDone(world)}/${MISSION.surveysToWin}`;
      els.timeText.textContent = fmtTime(world.timeLeft);
      els.scoreText.textContent = `${world.score}`;
      els.relicText.textContent = `${world.relics}/3`;

      const done = surveysDone(world);
      els.objective.textContent = done >= MISSION.surveysToWin
        ? 'Survey complete — dock at Hearthgate to bring it home.'
        : `Survey the six worlds: ${done} of ${MISSION.surveysToWin} done. Then dock at Hearthgate.`;

      if (world.log.length !== lastLogCount) {
        lastLogCount = world.log.length;
        els.logList.innerHTML = '';
        for (const entry of world.log.slice(-6)) {
          const li = document.createElement('li');
          li.textContent = entry.text;
          els.logList.appendChild(li);
        }
      }

      if (world.banner && world.banner !== lastBanner) {
        lastBanner = world.banner;
        els.bannerTitle.textContent = world.banner.title;
        els.bannerSub.textContent = world.banner.sub;
        els.banner.classList.add('show');
        clearTimeout(els.banner._t);
        els.banner._t = setTimeout(() => els.banner.classList.remove('show'), 4200);
      }

      // Context buttons: what the ship can do right here, right now.
      const nearStation = Math.hypot(world.ship.x - world.station.x, world.ship.y - world.station.y)
        < MISSION.dockRange + 40;
      els.dockBtn.disabled = !nearStation || world.screen !== 'play';
      const nearPlanet = world.planets.some((p) => !p.surveyed
        && Math.hypot(world.ship.x - p.x, world.ship.y - p.y) - p.r < MISSION.scanRange);
      els.scanBtn.disabled = !nearPlanet || world.screen !== 'play';
      els.scanBtn.classList.toggle('active', !!world.scanTarget);
      const nearRock = world.asteroids.some((a) => a.ore > 0
        && Math.hypot(world.ship.x - a.x, world.ship.y - a.y) - a.r < MISSION.mineRange);
      els.mineBtn.disabled = !nearRock || world.screen !== 'play';
      els.mineBtn.classList.toggle('active', !!world.mineTarget);
      els.scoopNote.style.display = world.scooping ? 'block' : 'none';
      els.lowFuel.style.display = world.fuel <= 0 && world.screen === 'play' ? 'block' : 'none';
    },

    showDock(world, onSell, onFuel, onRepair, onUndock) {
      els.dockPanel.classList.add('show');
      const refresh = () => {
        els.dockOre.textContent = `${world.ore} ore`;
        els.dockCredits.textContent = `${Math.floor(world.credits)} cr`;
        els.dockFuel.textContent = `${Math.floor(world.fuel)} / ${MISSION.fuelMax}`;
        els.dockHull.textContent = `${Math.floor(world.hull)} / ${MISSION.hullMax}`;
        els.sellBtn.disabled = world.ore <= 0;
        els.fuelBtn.disabled = world.fuel >= MISSION.fuelMax || world.credits < MISSION.fuelPrice;
        els.repairBtn.disabled = world.hull >= MISSION.hullMax || world.credits < MISSION.repairPrice;
      };
      els.sellBtn.onclick = () => { onSell(); refresh(); };
      els.fuelBtn.onclick = () => { onFuel(); refresh(); };
      els.repairBtn.onclick = () => { onRepair(); refresh(); };
      els.undockBtn.onclick = () => {
        els.dockPanel.classList.remove('show');
        onUndock();
      };
      refresh();
    },

    hideDock() { els.dockPanel.classList.remove('show'); },

    showEnd(world, won) {
      els.endTitle.textContent = won ? 'SURVEY COMPLETE' : 'MISSION LOST';
      els.endReason.textContent = world.endReason;
      els.endScore.textContent = `Score ${world.score} · Worlds surveyed ${surveysDone(world)}/${MISSION.surveysToWin} · Relics ${world.relics}/3 · Ore mined ${world.stats.mined}`;
      els.endOverlay.classList.add('show');
    },

    hideEnd() { els.endOverlay.classList.remove('show'); },
  };
}
