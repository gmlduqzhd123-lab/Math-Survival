import {selectUpgradeCards,upgradeChange} from './v3/weapons-data.js';
import {PETS,petStrength} from './v3/content-data.js';
// Levels come 1.5x sooner than the original 90 + 34·level curve; answer rewards stay half a level.
export const EXP_RATE = 1.5;
// Extracted from upstream. Cross-system state is supplied by the shared runtime.
export function createSystem(gameRuntime) {
function giveChestReward(now) {
      gameRuntime.v3?.weapons.chest(crypto.randomUUID());
      const rewards = [
        () => { gameRuntime.state.exp += 65; gameRuntime.floatingTexts.push({x:gameRuntime.player.x,y:gameRuntime.player.y-50,text:"경험치 +65",life:60,color:"#86efac"}); },
        () => { gameRuntime.state.shield = Math.min(8, gameRuntime.state.shield + 2); gameRuntime.floatingTexts.push({x:gameRuntime.player.x,y:gameRuntime.player.y-50,text:"보호막 +2",life:60,color:"#93c5fd"}); },
        () => { gameRuntime.state.attackPower += 4; gameRuntime.state.weaponLevel++; gameRuntime.floatingTexts.push({x:gameRuntime.player.x,y:gameRuntime.player.y-50,text:"무기 강화!",life:60,color:"#fde047"}); },
        () => { gameRuntime.state.hp = gameRuntime.clamp(gameRuntime.state.hp + 45 + gameRuntime.state.healBonus, 0, gameRuntime.state.maxHp); gameRuntime.floatingTexts.push({x:gameRuntime.player.x,y:gameRuntime.player.y-50,text:"대회복!",life:60,color:"#fb7185"}); },
        () => { gameRuntime.spawnItem(gameRuntime.player.x + gameRuntime.rand(-120,120), gameRuntime.player.y + gameRuntime.rand(-120,120), "gem"); gameRuntime.spawnItem(gameRuntime.player.x + gameRuntime.rand(-120,120), gameRuntime.player.y + gameRuntime.rand(-120,120), "clover"); }
      ];
      rewards[gameRuntime.randint(0, rewards.length - 1)]();
      gameRuntime.checkLevelUp();
      gameRuntime.updateWeaponInfo();
    }

function expNeed() { return Math.round((90 + gameRuntime.state.level * 34) / EXP_RATE); }

function checkLevelUp() {
      let need = gameRuntime.expNeed();
      while (gameRuntime.state.exp >= need) {
        gameRuntime.state.exp -= need;
        gameRuntime.state.level++;
        gameRuntime.state.levelUpQueue++;
        need = gameRuntime.expNeed();
      }
      if(gameRuntime.state.mode==="explore"){gameRuntime.state.levelUpQueue=0;return;}
      // In the math popup the reward card waits until the student has read the explanation.
      if (gameRuntime.state.levelUpQueue > 0 && !gameRuntime.state.levelUpPending && !gameRuntime.state.mathPopup) gameRuntime.openLevelUpPanel();
    }

function upgradeOptions(all=false) {
      const s=gameRuntime.state,p=gameRuntime.player;
      const nextSpread=Math.min(5,s.weaponSpread+1),nextPierce=Math.min(4,s.weaponPierce+1);
      const nextRate=Math.min(s.fireRate,Math.max(175,s.fireRate-42));
      const pet=gameRuntime.v3?.content.pet||'fairy',strength=petStrength(pet,s.petLevel);
      const options = [
        { emoji:"🐹", title:"캐릭터 성장", desc:"체력이 차고 더 빠르게 움직여요.", changes:[upgradeChange('체력 한도',s.maxHp,s.maxHp+15),upgradeChange('이동 속도',p.speed,p.speed+.12,'',2)], apply(){s.maxHp+=15;s.hp=Math.min(s.maxHp,s.hp+25+s.healBonus);p.speed+=.12;} },
        { emoji:"❤️", sprite:"healing-heart", title:"회복력 강화", desc:"정답을 맞히거나 하트를 먹으면 체력이 더 많이 차요.", changes:[upgradeChange('정답으로 차는 체력',12+s.healBonus,16+s.healBonus),upgradeChange('보호막 수',s.shield,Math.min(8,s.shield+1),'개')], apply(){s.healBonus+=4;s.shield=Math.min(8,s.shield+1);s.hp=Math.min(s.maxHp,s.hp+18);} },
        { emoji:"🔮", sprite:"knowledge-staff", slot:"magic", title:"마법구 강화", desc:"마법구가 더 빠르게 날아가요.", changes:[upgradeChange('한 번 피해',s.attackPower,s.attackPower+5,'',1)], apply(){s.weaponLevel++;s.attackPower+=5;s.projectileSpeed+=.35;} },
        { emoji:"🏹", title:"다중 발사", desc:"한 번에 여러 방향으로 마법구를 쏴요.", changes:[upgradeChange('마법구 수',s.weaponSpread,nextSpread,'개'),upgradeChange('한 번 피해',s.attackPower,s.attackPower+2,'',1)], apply(){s.weaponLevel++;s.weaponSpread=nextSpread;s.attackPower+=2;} },
        { emoji:"💥", title:"관통 마법", desc:"마법구가 몬스터를 뚫고 계속 날아가요.", changes:[upgradeChange('뚫고 지나가는 적',s.weaponPierce,nextPierce,'마리'),upgradeChange('한 번 피해',s.attackPower,s.attackPower+3,'',1)], apply(){s.weaponLevel++;s.weaponPierce=nextPierce;s.attackPower+=3;} },
        { emoji:"⚡", title:"연사 강화", desc:"마법구를 연달아 빠르게 쏴요.", changes:[upgradeChange('발사 간격',s.fireRate/1000,nextRate/1000,'초',2),upgradeChange('날아가는 속도',s.projectileSpeed,s.projectileSpeed+.22,'',2)], apply(){s.weaponLevel++;s.fireRate=nextRate;s.projectileSpeed+=.22;} }
      ];
      for(const [slot,field,max,emoji,title,desc,sprite] of [
        ['satellite','satelliteLevel',5,'🪐','회전 위성','캐릭터 주위를 빙글빙글 돌며 공격해요.'],
        ['laser','laserLevel',4,'📏','수학 레이저','가까운 몬스터를 향해 긴 빛줄기를 쏴요.'],
        ['boomerang','boomerangLevel',4,'📋','부메랑 칠판','칠판이 날아갔다 돌아오며 몬스터를 공격해요.','math-boomerang'],
        ['chalk','chalkRainLevel',4,'✏️','분필 비','하늘에서 분필이 떨어져 여러 몬스터를 맞혀요.','pencil-sword']
      ]){
        const level=s[field];
        if(level>=max)continue;
        const [label,before,after,unit]=slot==='satellite'?['위성 수',level,level+1,'개']:slot==='chalk'?['떨어지는 분필',level?chalkCount(level):0,chalkCount(level+1),'개']:['한 번 피해',level?legacyDamage(slot,level):0,legacyDamage(slot,level+1),''];
        options.push({emoji,title,desc,sprite,slot,changes:[upgradeChange(label,before,after,unit)],apply(){s[field]++;s.weaponLevel++;if(slot==='laser')s.attackPower+=2;}});
      }
      if(strength!==null&&s.petLevel<5)options.push({
        emoji:PETS[pet].icon,title:pet==='fairy'?'수학요정 강화':PETS[pet].name+' 강화',
        desc:pet==='cloud'?'회복 구름이 체력을 더 많이 채워 줘요.':'함께 다니는 친구의 공격이 더 세져요.',
        changes:[upgradeChange(pet==='cloud'?'한 번에 차는 체력':'친구의 한 번 피해',strength,petStrength(pet,s.petLevel+1))],
        apply(){s.petLevel++;s.weaponLevel++;}
      });
      const choices=[...(gameRuntime.v3?gameRuntime.v3.weapons.filterLegacy(options):options), ...gameRuntime.v2.upgrades()];
      return all?choices:selectUpgradeCards(choices,gameRuntime.v3?.weapons.levels||{});
    }

function chooseUpgrade(option) {
      if (!gameRuntime.state.levelUpPending) return;
      if (gameRuntime.levelUpPanel.contains(document.activeElement)) document.activeElement.blur();
      option.apply();
      gameRuntime.state.upgradeTitles=[];
      queueMicrotask(()=>gameRuntime.v2.saveRun());
      gameRuntime.state.levelUpQueue--;
      gameRuntime.state.levelUpPending = false;
      gameRuntime.levelUpPanel.classList.remove("show");
      gameRuntime.updateWeaponInfo();
      if (gameRuntime.state.weaponLevel >= 3) gameRuntime.unlockAchievement("weapon3", "무기 레벨 3");
      if (gameRuntime.state.level >= 5) gameRuntime.unlockAchievement("level5", "레벨 5");
      gameRuntime.sfx("correct");
      gameRuntime.showToast(`${option.title} 선택! 더 강해졌습니다.`);
      if (gameRuntime.state.levelUpQueue > 0) {
        gameRuntime.openLevelUpPanel();
      } else {
        gameRuntime.state.paused = false;
      }
    }

function spawnExpDrops(x, y, totalValue, count = 1) {
      const pieces = Math.max(1, count);
      for (let i = 0; i < pieces; i++) {
        const a = gameRuntime.rand(0, Math.PI * 2);
        const spread = gameRuntime.rand(12, 42);
        const value = Math.max(1, Math.round(totalValue / pieces));
        gameRuntime.expDrops.push({
          x: gameRuntime.clamp(x + Math.cos(a) * spread, 30, gameRuntime.state.worldW - 30),
          y: gameRuntime.clamp(y + Math.sin(a) * spread, 30, gameRuntime.state.worldH - 30),
          vx: Math.cos(a) * gameRuntime.rand(0.5, 1.8),
          vy: Math.sin(a) * gameRuntime.rand(0.5, 1.8),
          r: 9 + Math.min(7, value * 0.18),
          value,
          life: 17000,
          pulse: Math.random() * 6,
          color: value >= 25 ? "#fef08a" : value >= 10 ? "#86efac" : "#93c5fd"
        });
      }
    }

function collectExpDrop(drop) {
      drop.collected = true;
      gameRuntime.state.exp += drop.value;
      gameRuntime.scorePlus(6 + drop.value);
      gameRuntime.floatingTexts.push({
        x: drop.x,
        y: drop.y - 20,
        text: `EXP +${drop.value}`,
        life: 46,
        color: drop.color
      });
      gameRuntime.burst(drop.x, drop.y, drop.color, 10, 2.8);
      gameRuntime.playTone(760 + Math.min(400, drop.value * 8), .045, "triangle", .07);
      gameRuntime.checkLevelUp();
    }

function spawnItem(x = null, y = null, forcedType = null) {
      const keys = Object.keys(gameRuntime.itemTypes).filter(key => !gameRuntime.itemTypes[key].special);
      const type = forcedType || keys[gameRuntime.randint(0, keys.length - 1)];
      const spec = gameRuntime.itemTypes[type];
      const p = x == null ? gameRuntime.randomVisiblePoint() : {x, y};
      const item = {
        type,
        x: gameRuntime.clamp(p.x, 42, gameRuntime.state.worldW - 42),
        y: gameRuntime.clamp(p.y, 42, gameRuntime.state.worldH - 42),
        r: 20,
        born: gameRuntime.gameNow(),
        life: 15500,
        pulse: Math.random() * 6,
        color: spec.color,
        icon: spec.icon,
        name: spec.name
      };
      gameRuntime.items.push(item);
      return item;
    }

function applyItem(item, now) {
      gameRuntime.itemTypes[item.type].apply(now, item);
      gameRuntime.updateMission("collect", 1);
      gameRuntime.burst(item.x, item.y, item.color, 22, 3.4);
      gameRuntime.floatingTexts.push({ x: item.x, y: item.y - 28, text: item.name, life: 55, color: item.color });
    }

function shoot(now) {
      const effectiveFireRate = now < gameRuntime.state.feverUntil ? gameRuntime.state.fireRate * 0.58 : gameRuntime.state.fireRate;
      if (now - gameRuntime.state.lastShot < effectiveFireRate) return;
      if (gameRuntime.enemies.length === 0) return;
      gameRuntime.state.lastShot = now;

      let target = gameRuntime.enemies[0], best = Infinity;
      for (const e of gameRuntime.enemies) {
        const d = gameRuntime.distance(gameRuntime.player, e);
        if (d < best) { best = d; target = e; }
      }

      const powerMul = now < gameRuntime.state.rainbowUntil ? 1.22 : 1;
      const baseAng = Math.atan2(target.y - gameRuntime.player.y, target.x - gameRuntime.player.x);
      const count = gameRuntime.state.weaponSpread;
      const gap = 0.17;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * gap;
        const ang = baseAng + offset;
        gameRuntime.projectiles.push({
          kind: "orb",
          x: gameRuntime.player.x, y: gameRuntime.player.y,
          vx: Math.cos(ang) * gameRuntime.state.projectileSpeed,
          vy: Math.sin(ang) * gameRuntime.state.projectileSpeed,
          r: 6 + Math.min(3, gameRuntime.state.weaponLevel * 0.28),
          damage: gameRuntime.state.attackPower * powerMul,
          life: 86,
          pierce: gameRuntime.state.weaponPierce,
          color: "#fef08a"
        });
      }
      gameRuntime.playTone(520 + gameRuntime.state.weaponLevel * 18, .045, "square", .045);
    }

const legacyDamage=(slot,level)=>slot==='laser'?62+level*24:36+level*12;
const chalkCount=level=>4+level*2;
function fireLaser(now) {
      if (gameRuntime.state.laserLevel <= 0 || gameRuntime.enemies.length === 0) return;
      const delay = Math.max(1150, 3600 - gameRuntime.state.laserLevel * 420);
      if (now - gameRuntime.state.lastLaser < delay) return;
      gameRuntime.state.lastLaser = now;

      let target = gameRuntime.enemies[0], best = Infinity;
      for (const e of gameRuntime.enemies) {
        const d = gameRuntime.distance(gameRuntime.player, e);
        if (d < best) { best = d; target = e; }
      }

      const ang = Math.atan2(target.y - gameRuntime.player.y, target.x - gameRuntime.player.x);
      const length = 760 + gameRuntime.state.laserLevel * 80;
      const damage = legacyDamage('laser',gameRuntime.state.laserLevel);

      gameRuntime.projectiles.push({
        kind: "laser",
        x: gameRuntime.player.x, y: gameRuntime.player.y,
        angle: ang,
        length,
        r: 12 + gameRuntime.state.laserLevel * 2,
        damage,
        life: 16,
        color: "#93c5fd"
      });

      for (const e of gameRuntime.enemies) {
        const dx = e.x - gameRuntime.player.x;
        const dy = e.y - gameRuntime.player.y;
        const along = dx * Math.cos(ang) + dy * Math.sin(ang);
        const side = Math.abs(-dx * Math.sin(ang) + dy * Math.cos(ang));
        if (along > 0 && along < length && side < 28 + gameRuntime.state.laserLevel * 4) {
          gameRuntime.damageEnemy(e,damage);
        }
      }
      gameRuntime.sfx("speed");
    }

function fireBoomerang(now) {
      if (gameRuntime.state.boomerangLevel <= 0) return;
      const delay = Math.max(1250, 3600 - gameRuntime.state.boomerangLevel * 380);
      if (now - gameRuntime.state.lastBoomerang < delay) return;
      gameRuntime.state.lastBoomerang = now;

      const dir = Math.atan2(
        (gameRuntime.keys["ArrowDown"] || gameRuntime.keys["s"] ? 1 : 0) - (gameRuntime.keys["ArrowUp"] || gameRuntime.keys["w"] ? 1 : 0),
        (gameRuntime.keys["ArrowRight"] || gameRuntime.keys["d"] ? 1 : 0) - (gameRuntime.keys["ArrowLeft"] || gameRuntime.keys["a"] ? 1 : 0)
      );
      const angle = Number.isFinite(dir) ? dir : gameRuntime.rand(0, Math.PI * 2);
      gameRuntime.projectiles.push({
        kind: "boomerang",
        x: gameRuntime.player.x, y: gameRuntime.player.y,
        ox: gameRuntime.player.x, oy: gameRuntime.player.y,
        angle,
        speed: 7.4 + gameRuntime.state.boomerangLevel * 0.55,
        t: 0,
        r: 16 + gameRuntime.state.boomerangLevel * 2,
        damage: legacyDamage('boomerang',gameRuntime.state.boomerangLevel),
        life: 95,
        pierce: 99,
        color: "#fbbf24"
      });
      gameRuntime.sfx("item");
    }

function fireChalkRain(now) {
      if (gameRuntime.state.chalkRainLevel <= 0) return;
      const delay = Math.max(1550, 4300 - gameRuntime.state.chalkRainLevel * 460);
      if (now - gameRuntime.state.lastChalkRain < delay) return;
      gameRuntime.state.lastChalkRain = now;

      const count = chalkCount(gameRuntime.state.chalkRainLevel);
      for (let i = 0; i < count; i++) {
        const p = gameRuntime.randomPointAroundPlayer(80, 420);
        gameRuntime.projectiles.push({
          kind: "chalk",
          x: p.x + gameRuntime.rand(-60, 60),
          y: p.y - 330,
          vx: gameRuntime.rand(-0.8, 0.8),
          vy: 8 + gameRuntime.rand(0, 2),
          r: 7,
          damage: 26 + gameRuntime.state.chalkRainLevel * 8,
          life: 62,
          pierce: 1,
          color: "#f8fafc"
        });
      }
      gameRuntime.sfx("dash");
    }

function burst(x, y, color, count = 20, speed = 3) {
      count = gameRuntime.v2?.settings.reduced ? 0 : gameRuntime.v2?.settings.low ? Math.min(count, 5) : count;
      for (let i = 0; i < count; i++) {
        const a = gameRuntime.rand(0, Math.PI * 2);
        const s = gameRuntime.rand(0.7, speed);
        gameRuntime.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: gameRuntime.rand(1.5, 4.5), life: gameRuntime.randint(18, 45), color });
      }
    }

function explode(x, y, radius, damage, big) {
      gameRuntime.burst(x, y, big ? "#facc15" : "#93c5fd", big ? 54 : 24, big ? 6 : 4);
      for (const e of gameRuntime.enemies) {
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < radius) gameRuntime.damageEnemy(e,damage * (1 - d / radius * 0.35));
      }
    }
return { giveChestReward, expNeed, checkLevelUp, upgradeOptions, chooseUpgrade, spawnExpDrops, collectExpDrop, spawnItem, applyItem, shoot, fireLaser, fireBoomerang, fireChalkRain, burst, explode };
}
