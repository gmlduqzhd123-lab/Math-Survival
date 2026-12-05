import {ORB_HOLD_MS,DASH_TRAIL_MS} from './core.js';
import {bossStats} from './v3/performance.js';
import {drawAnimation} from './v3/graphics.js';
import {BOSSES,petStrength} from './v3/content-data.js';
import {MONSTERS} from './v3/monsters.js';
import {MAP_MARKERS,distanceText} from './v3/world.js';
// Extracted from upstream. Cross-system state is supplied by the shared runtime.
import {drawSprite,CHARACTER_GEAR} from './sprites.js';

const overlap=(a,b)=>a.left<b.right+3&&a.right+3>b.left&&a.top<b.bottom+3&&a.bottom+3>b.top;
function markerOffset(box,occupied,top,bottom,width){
 if(!occupied.some(other=>overlap(box,other)))return [0,0];
 const stepX=box.right-box.left+6;
 for(let step=1;step<=4;step++){
  for(const [dx,dy] of [[0,-28*step],[0,28*step],[stepX*step,0],[-stepX*step,0]]){
   const moved={left:box.left+dx,right:box.right+dx,top:box.top+dy,bottom:box.bottom+dy};
   if(moved.left>=2&&moved.right<=width-2&&moved.top>=top&&moved.bottom<=bottom&&!occupied.some(other=>overlap(moved,other)))return [dx,dy];
  }
 }
 return null;
}

export function createSystem(gameRuntime) {
function makePortals() {
      gameRuntime.portals = [];
      const colors = ["#f0abfc", "#67e8f9", "#fde047"];
      for (let i = 0; i < 3; i++) {
        // Portals avoid rocks and ponds so both ends stay reachable.
        const spot = () => { let p; for (let tries = 0; tries < 12; tries++) { p = { x: gameRuntime.rand(180, gameRuntime.state.worldW - 180), y: gameRuntime.rand(180, gameRuntime.state.worldH - 180) }; if (!gameRuntime.v3?.world.blocked(p.x, p.y, 110)) break; } return p; };
        const a = { ...spot(), color: colors[i], pair: i * 2 + 1, pulse: gameRuntime.rand(0, 6) };
        const b = { ...spot(), color: colors[i], pair: i * 2, pulse: gameRuntime.rand(0, 6) };
        gameRuntime.portals.push(a, b);
      }
    }

function checkPortals(now) {
      gameRuntime.state.portalCooldown = Math.max(0, gameRuntime.state.portalCooldown - (1000 / 60));
      if (gameRuntime.state.portalCooldown > 0) return;
      for (let i = 0; i < gameRuntime.portals.length; i++) {
        const p = gameRuntime.portals[i];
        if (Math.hypot(gameRuntime.player.x - p.x, gameRuntime.player.y - p.y) < 36) {
          const target = gameRuntime.portals[p.pair];
          if (!target) return;
          gameRuntime.player.x = gameRuntime.clamp(target.x + gameRuntime.rand(-55,55), gameRuntime.player.r, gameRuntime.state.worldW - gameRuntime.player.r);
          gameRuntime.player.y = gameRuntime.clamp(target.y + gameRuntime.rand(-55,55), gameRuntime.player.r, gameRuntime.state.worldH - gameRuntime.player.r);
          gameRuntime.player.invincible = Math.max(gameRuntime.player.invincible, 900);
          gameRuntime.state.portalCooldown = 1100;
          gameRuntime.updateCamera();
          gameRuntime.burst(gameRuntime.player.x, gameRuntime.player.y, p.color, 42, 5);
          gameRuntime.showToast("포털 이동! 새로운 위치로 순간이동했습니다.");
          gameRuntime.sfx("dash");
          return;
        }
      }
    }

function spawnBoss() {
      const p = gameRuntime.randomPointAroundPlayer(650, 820);
      const names = ["구구단 골렘", "분수 드래곤", "도형 마왕"];
      gameRuntime.enemies.push({
        x: p.x, y: p.y,
        r: 45,
        ...bossStats({hp:420 + gameRuntime.state.level * 55 + gameRuntime.state.bossIndex * 120,speed:0.58 + gameRuntime.state.bossIndex * 0.06,damage:18 + gameRuntime.state.bossIndex * 2},gameRuntime.state.difficulty),
        elite: true,
        tiny: false,
        boss: true,
        name: BOSSES[gameRuntime.state.currentMapKey].name,
        bossType: gameRuntime.state.currentMapKey, nextPattern: gameRuntime.gameNow() + 1800, patternIndex: 0,
        wobble: Math.random() * 10
      });
      gameRuntime.v3?.math.attachBoss(gameRuntime.enemies.at(-1));
      gameRuntime.state.bossIndex++;
      gameRuntime.showToast("⚠️ 수학 보스 등장! 무기와 아이템을 활용하세요!");
      gameRuntime.sfx("boom");
    }

function updatePet(now) {
      if(gameRuntime.v3?.content.petTick(now))return;
      if (!gameRuntime.state.running || gameRuntime.state.paused) return;
      if (now - gameRuntime.state.lastPetShot < Math.max(520, 1150 - gameRuntime.state.petLevel * 120)) return;
      if (gameRuntime.enemies.length === 0) return;
      gameRuntime.state.lastPetShot = now;

      const pet = gameRuntime.petPosition(now);
      let target = gameRuntime.enemies[0], best = Infinity;
      for (const e of gameRuntime.enemies) {
        const d = Math.hypot(pet.x - e.x, pet.y - e.y);
        if (d < best) { best = d; target = e; }
      }
      const a = Math.atan2(target.y - pet.y, target.x - pet.x);
      gameRuntime.projectiles.push({
        kind: "pet",
        x: pet.x, y: pet.y,
        vx: Math.cos(a) * 8.4,
        vy: Math.sin(a) * 8.4,
        r: 5,
        damage: petStrength('fairy',gameRuntime.state.petLevel),
        life: 58,
        pierce: 0,
        color: "#f0abfc"
      });
    }

function petPosition(now) {
      return {
        x: gameRuntime.player.x - 54 + Math.sin(now / 420) * 8,
        y: gameRuntime.player.y - 42 + Math.cos(now / 360) * 7
      };
    }

function makeDecorations() {
      gameRuntime.decorations = [];
      gameRuntime.stars = [];
      const m = gameRuntime.state.map;
      for (let i = 0; i < (gameRuntime.v2?.settings.low ? 45 : 150); i++) {
        gameRuntime.decorations.push({
          x: gameRuntime.rand(80, gameRuntime.state.worldW - 80),
          y: gameRuntime.rand(80, gameRuntime.state.worldH - 80),
          icon: m.deco[gameRuntime.randint(0, m.deco.length - 1)],
          size: gameRuntime.randint(21, 36),
          alpha: gameRuntime.rand(0.35, 0.82),
          rot: gameRuntime.rand(-0.18, 0.18)
        });
      }
      for (let i = 0; i < (gameRuntime.v2?.settings.low ? 25 : 180); i++) {
        gameRuntime.stars.push({
          x: Math.random() * gameRuntime.state.worldW,
          y: Math.random() * gameRuntime.state.worldH,
          r: Math.random() * 1.7 + 0.3,
          a: Math.random() * 0.5 + 0.16,
          tw: Math.random() * 6
        });
      }
    }

function spawnEnemy() {
      if(gameRuntime.v3)return gameRuntime.v3.battle.spawn();
      if (gameRuntime.state.mode === "explore") return;
      const p = gameRuntime.randomPointAroundPlayer(520, 760);
      const t = gameRuntime.state.time;
      const elite = Math.random() < Math.min(0.18, 0.03 + t / 1050);
      const tiny = !elite && Math.random() < 0.14;
      gameRuntime.enemies.push({
        x: p.x, y: p.y,
        r: elite ? 21 : tiny ? 12 : 16,
        hp: elite ? 58 + gameRuntime.state.level * 7 : tiny ? 18 + gameRuntime.state.level * 3 : 30 + gameRuntime.state.level * 4,
        maxHp: elite ? 58 + gameRuntime.state.level * 7 : tiny ? 18 + gameRuntime.state.level * 3 : 30 + gameRuntime.state.level * 4,
        speed: ((elite ? 0.96 : tiny ? 1.55 : 1.25) + Math.min(0.78, t / 180)) * ({easy:.7,normal:1,hard:1.25})[gameRuntime.state.difficulty],
        damage: (elite ? 13 : tiny ? 5 : 8) * ({easy:.65,normal:1,hard:1.4})[gameRuntime.state.difficulty],
        elite, tiny,
        wobble: Math.random() * 10
      });
    }

function drawBackground(now) {
      if(gameRuntime.v3?.world.draw())return;
      const m = gameRuntime.state.map;
      gameRuntime.ctx.fillStyle = m.base;
      gameRuntime.ctx.fillRect(0, 0, gameRuntime.canvas.width, gameRuntime.canvas.height);

      for (const s of gameRuntime.stars) {
        if (!gameRuntime.isNearScreen(s.x, s.y, 20)) continue;
        s.tw = gameRuntime.v2.settings.reduced ? s.tw : now / 800;
        gameRuntime.ctx.globalAlpha = s.a + Math.sin(s.tw) * 0.05;
        gameRuntime.ctx.fillStyle = "#ffffff";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(gameRuntime.worldToScreenX(s.x), gameRuntime.worldToScreenY(s.y), s.r, 0, Math.PI * 2);
        gameRuntime.ctx.fill();
      }
      gameRuntime.ctx.globalAlpha = 1;

      gameRuntime.ctx.save();
      gameRuntime.ctx.strokeStyle = m.grid;
      gameRuntime.ctx.lineWidth = 1;
      const grid = 80;
      const startX = Math.floor(gameRuntime.state.cameraX / grid) * grid;
      const endX = gameRuntime.state.cameraX + gameRuntime.canvas.width + grid;
      const startY = Math.floor(gameRuntime.state.cameraY / grid) * grid;
      const endY = gameRuntime.state.cameraY + gameRuntime.canvas.height + grid;
      gameRuntime.ctx.beginPath();
      for (let x = startX; x < endX; x += grid) {
        gameRuntime.ctx.moveTo(x - gameRuntime.state.cameraX, 0);
        gameRuntime.ctx.lineTo(x - gameRuntime.state.cameraX, gameRuntime.canvas.height);
      }
      for (let y = startY; y < endY; y += grid) {
        gameRuntime.ctx.moveTo(0, y - gameRuntime.state.cameraY);
        gameRuntime.ctx.lineTo(gameRuntime.canvas.width, y - gameRuntime.state.cameraY);
      }
      gameRuntime.ctx.stroke();
      gameRuntime.ctx.restore();

      gameRuntime.ctx.save();
      for (const d of gameRuntime.decorations) {
        if (!gameRuntime.isNearScreen(d.x, d.y, 60)) continue;
        // Bake the rotated emoji once; moving the camera only copies the sprite.
        const scale=Math.min(2,gameRuntime.viewport.dpr);
        if(!d.sprite||d.spriteScale!==scale){
          const side=Math.ceil(d.size*2),sprite=document.createElement('canvas');
          sprite.width=sprite.height=Math.ceil(side*scale);
          const context=sprite.getContext('2d');context.scale(scale,scale);
          context.translate(side/2,side/2);context.rotate(d.rot);
          context.font=`${d.size}px Apple Color Emoji, Segoe UI Emoji, Pretendard Variable, Malgun Gothic, sans-serif`;
          context.textAlign='center';context.textBaseline='middle';context.fillText(d.icon,0,0);
          d.sprite=sprite;d.spriteScale=scale;d.spriteSide=side;
        }
        gameRuntime.ctx.globalAlpha = d.alpha;
        gameRuntime.ctx.drawImage(d.sprite,gameRuntime.worldToScreenX(d.x)-d.spriteSide/2,gameRuntime.worldToScreenY(d.y)-d.spriteSide/2,d.spriteSide,d.spriteSide);
      }
      gameRuntime.ctx.restore();
      gameRuntime.ctx.globalAlpha = 1;

      // world border when visible
      gameRuntime.ctx.strokeStyle = "rgba(255,255,255,.28)";
      gameRuntime.ctx.lineWidth = 6;
      gameRuntime.ctx.strokeRect(-gameRuntime.state.cameraX, -gameRuntime.state.cameraY, gameRuntime.state.worldW, gameRuntime.state.worldH);
    }

function drawCutePlayer(now) {
      if(gameRuntime.v3?.content.drawCharacter(now))return;
      gameRuntime.ctx.save();
      gameRuntime.ctx.translate(gameRuntime.worldToScreenX(gameRuntime.player.x), gameRuntime.worldToScreenY(gameRuntime.player.y));

      // A dash already shows afterimages, so only damage invincibility blinks.
      if (gameRuntime.player.invincible > 0 && now >= (gameRuntime.player.dashUntil || 0)) gameRuntime.ctx.globalAlpha = gameRuntime.v2.settings.reduced ? 0.75 : 0.42 + Math.sin(now / 38) * 0.26;

      if (gameRuntime.state.shield > 0) {
        gameRuntime.ctx.strokeStyle = "rgba(125, 211, 252, .82)";
        gameRuntime.ctx.lineWidth = 5;
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(0, 0, gameRuntime.player.r + 13 + Math.sin(now / 150) * 2, 0, Math.PI * 2);
        gameRuntime.ctx.stroke();

        gameRuntime.ctx.fillStyle = "#e0f2fe";
        gameRuntime.ctx.font = "900 15px Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.textAlign = "center";
        gameRuntime.ctx.fillText("×" + gameRuntime.state.shield, 0, -39);
      }

      gameRuntime.ctx.fillStyle = ({explorer:"#f6b875",mage:"#a59dfb",guardian:"#65cdb5"})[gameRuntime.state.character] || "#60a5fa";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.moveTo(-13, 15);
      gameRuntime.ctx.quadraticCurveTo(0, 31, 15, 15);
      gameRuntime.ctx.lineTo(8, 7);
      gameRuntime.ctx.lineTo(-8, 7);
      gameRuntime.ctx.closePath();
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = "#fbbf24";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-14, -14, 9, 0, Math.PI * 2);
      gameRuntime.ctx.arc(14, -14, 9, 0, Math.PI * 2);
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = "#fde68a";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-14, -14, 4.5, 0, Math.PI * 2);
      gameRuntime.ctx.arc(14, -14, 4.5, 0, Math.PI * 2);
      gameRuntime.ctx.fill();

      const grad = gameRuntime.ctx.createRadialGradient(-7, -8, 4, 0, 0, gameRuntime.player.r + 4);
      grad.addColorStop(0, "#fff7ed");
      grad.addColorStop(0.45, "#fcd34d");
      grad.addColorStop(1, "#f59e0b");
      gameRuntime.ctx.fillStyle = grad;
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(0, 0, gameRuntime.player.r + 4, 0, Math.PI * 2);
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = gameRuntime.state.character === "guardian" ? "#0d9488" : gameRuntime.state.character === "explorer" ? "#c2853c" : "#7c3aed";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.moveTo(-9, -22);
      gameRuntime.ctx.lineTo(0, -42);
      gameRuntime.ctx.lineTo(10, -22);
      gameRuntime.ctx.closePath();
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = "#fef3c7";
      gameRuntime.ctx.fillRect(-10, -24, 20, 5);

      const blink = Math.sin(gameRuntime.player.blink) > 0.96 ? 1 : 0;
      gameRuntime.ctx.strokeStyle = "#111827";
      gameRuntime.ctx.lineWidth = 2.4;
      if (blink) {
        gameRuntime.ctx.beginPath(); gameRuntime.ctx.moveTo(-8, -4); gameRuntime.ctx.lineTo(-3, -4); gameRuntime.ctx.stroke();
        gameRuntime.ctx.beginPath(); gameRuntime.ctx.moveTo(3, -4); gameRuntime.ctx.lineTo(8, -4); gameRuntime.ctx.stroke();
      } else {
        gameRuntime.ctx.fillStyle = "#111827";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(-7, -5, 3.2, 0, Math.PI * 2);
        gameRuntime.ctx.arc(7, -5, 3.2, 0, Math.PI * 2);
        gameRuntime.ctx.fill();

        gameRuntime.ctx.fillStyle = "#ffffff";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(-8, -6, 1.1, 0, Math.PI * 2);
        gameRuntime.ctx.arc(6, -6, 1.1, 0, Math.PI * 2);
        gameRuntime.ctx.fill();
      }

      gameRuntime.ctx.fillStyle = "rgba(244,114,182,.65)";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-13, 3, 4, 0, Math.PI * 2);
      gameRuntime.ctx.arc(13, 3, 4, 0, Math.PI * 2);
      gameRuntime.ctx.fill();

      gameRuntime.ctx.strokeStyle = "#7c2d12";
      gameRuntime.ctx.lineWidth = 2.2;
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-3, 4, 4, 0.15, Math.PI - 0.15);
      gameRuntime.ctx.arc(3, 4, 4, 0.15, Math.PI - 0.15);
      gameRuntime.ctx.stroke();

      if (!drawSprite(gameRuntime.ctx,CHARACTER_GEAR[gameRuntime.state.character||'explorer'],28,-9,58)) {
      gameRuntime.ctx.strokeStyle = "#92400e";
      gameRuntime.ctx.lineWidth = 4;
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.moveTo(17, 10);
      gameRuntime.ctx.lineTo(28, -10);
      gameRuntime.ctx.stroke();

      gameRuntime.ctx.fillStyle = "#fde047";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(30, -13, 5, 0, Math.PI * 2);
      gameRuntime.ctx.fill();
      }

      gameRuntime.ctx.globalAlpha = 1;
      gameRuntime.ctx.restore();
    }

function drawEnemy(e, now) {
      const sx = gameRuntime.worldToScreenX(e.x), sy = gameRuntime.worldToScreenY(e.y);
      if (sx < -60 || sx > gameRuntime.canvas.width + 60 || sy < -60 || sy > gameRuntime.canvas.height + 60) return;

      // Monsters get a ground shadow, a dark outline and a red health bar: things to avoid never look like floor art or pickups.
      const size=e.r*2.7;
      if(e.species){gameRuntime.ctx.fillStyle='rgba(8,12,10,.42)';gameRuntime.ctx.beginPath();gameRuntime.ctx.ellipse(sx,sy+size*.4,size*.4,size*.11,0,0,Math.PI*2);gameRuntime.ctx.fill();}
      if(e.species&&drawAnimation(gameRuntime.ctx,'enemy-'+e.species,sx,sy,size,now,{reduced:gameRuntime.v2.settings.reduced,outline:'#1b1020'})){const ctx=gameRuntime.ctx;if(e.boss&&e.mathShield>0){ctx.save();ctx.strokeStyle='#38bdf8';ctx.lineWidth=3.5;ctx.setLineDash([7,5]);ctx.lineDashOffset=gameRuntime.v2.settings.reduced?0:-now/45;ctx.beginPath();ctx.arc(sx,sy,e.r+22,0,Math.PI*2);ctx.stroke();ctx.restore();}if(e.elite){ctx.strokeStyle='#f9ce66';ctx.lineWidth=3;ctx.beginPath();ctx.arc(sx,sy,e.r+5,0,Math.PI*2);ctx.stroke();}if(e.windupUntil>now){ctx.strokeStyle='#fde047';ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+Math.cos(e.aim)*140,sy+Math.sin(e.aim)*140);ctx.stroke();}drawEnemyBar(e,sx,sy-size*.5-6);if(e.boss&&e.mathShield>0)drawBossShieldBadge(ctx,sx,sy-size*.5-14,e.mathShield);return;}
      gameRuntime.ctx.save();
      gameRuntime.ctx.translate(sx, sy);
      if (now < gameRuntime.state.freezeUntil) gameRuntime.ctx.globalAlpha = 0.72;

      if (e.boss) {
        gameRuntime.ctx.fillStyle = "rgba(250,204,21,.22)";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(0, 0, e.r + 18 + Math.sin(now/180)*4, 0, Math.PI * 2);
        gameRuntime.ctx.fill();
        if (e.mathShield > 0) {
          gameRuntime.ctx.save();
          gameRuntime.ctx.strokeStyle = "#38bdf8";
          gameRuntime.ctx.lineWidth = 3.5;
          gameRuntime.ctx.setLineDash([7, 5]);
          gameRuntime.ctx.lineDashOffset = gameRuntime.v2.settings.reduced ? 0 : -now / 45;
          gameRuntime.ctx.beginPath();
          gameRuntime.ctx.arc(0, 0, e.r + 22, 0, Math.PI * 2);
          gameRuntime.ctx.stroke();
          gameRuntime.ctx.restore();
        }
      }

      gameRuntime.ctx.fillStyle = "rgba(8,12,10,.42)";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.ellipse(0, e.r * 0.95, e.r * 1.05, e.r * 0.3, 0, 0, Math.PI * 2);
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = e.species&&!e.elite ? MONSTERS[e.species].color : e.boss ? gameRuntime.state.map.accent : e.elite ? "#ec725f" : e.tiny ? "#45bba0" : gameRuntime.state.map.accent2;
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      gameRuntime.ctx.fill();
      gameRuntime.ctx.strokeStyle = "#1b1020";
      gameRuntime.ctx.lineWidth = 3;
      gameRuntime.ctx.stroke();

      gameRuntime.ctx.fillStyle = e.elite ? "#fecaca" : "#c4b5fd";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.moveTo(-e.r * 0.7, -e.r * 0.55);
      gameRuntime.ctx.lineTo(-e.r * 0.35, -e.r * 1.15);
      gameRuntime.ctx.lineTo(-e.r * 0.05, -e.r * 0.55);
      gameRuntime.ctx.moveTo(e.r * 0.7, -e.r * 0.55);
      gameRuntime.ctx.lineTo(e.r * 0.35, -e.r * 1.15);
      gameRuntime.ctx.lineTo(e.r * 0.05, -e.r * 0.55);
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = e.elite ? "#fecaca" : "#ddd6fe";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-e.r * 0.32, -e.r * 0.18, e.r * 0.17, 0, Math.PI * 2);
      gameRuntime.ctx.arc(e.r * 0.32, -e.r * 0.18, e.r * 0.17, 0, Math.PI * 2);
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = "#111827";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-e.r * 0.32, -e.r * 0.18, e.r * 0.07, 0, Math.PI * 2);
      gameRuntime.ctx.arc(e.r * 0.32, -e.r * 0.18, e.r * 0.07, 0, Math.PI * 2);
      gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = "#fee2e2";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.moveTo(-5, 5); gameRuntime.ctx.lineTo(-1, 12); gameRuntime.ctx.lineTo(2, 5); gameRuntime.ctx.lineTo(5, 12); gameRuntime.ctx.lineTo(8, 5);
      gameRuntime.ctx.fill();

      if (e.boss) {
        gameRuntime.ctx.fillStyle = "#facc15";
        gameRuntime.ctx.font = "900 26px Apple Color Emoji, Segoe UI Emoji, Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.textAlign = "center";
        gameRuntime.ctx.fillText(BOSSES[e.bossType]?.icon||"👾", 0, -e.r - 18);
        gameRuntime.ctx.font = "900 14px Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.strokeStyle = "rgba(0,0,0,.7)";
        gameRuntime.ctx.lineWidth = 4;
        gameRuntime.ctx.strokeText(e.name, 0, e.r + 24);
        gameRuntime.ctx.fillStyle = "#fff7ed";
        gameRuntime.ctx.fillText(e.name, 0, e.r + 24);
      }

      if (now < gameRuntime.state.freezeUntil) {
        gameRuntime.ctx.fillStyle = "rgba(191, 219, 254, .55)";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(0, 0, e.r + 4, 0, Math.PI * 2);
        gameRuntime.ctx.fill();
      }
      gameRuntime.ctx.restore();

      if(e.species&&MONSTERS[e.species]){gameRuntime.ctx.save();gameRuntime.ctx.font='14px Segoe UI Emoji';gameRuntime.ctx.textAlign='center';gameRuntime.ctx.fillText(MONSTERS[e.species].icon,sx,sy-e.r-5);if(e.windupUntil>now){gameRuntime.ctx.strokeStyle='#fde047';gameRuntime.ctx.lineWidth=3;gameRuntime.ctx.beginPath();gameRuntime.ctx.moveTo(sx,sy);gameRuntime.ctx.lineTo(sx+Math.cos(e.aim)*140,sy+Math.sin(e.aim)*140);gameRuntime.ctx.stroke();}gameRuntime.ctx.restore();}
      drawEnemyBar(e, sx, sy - e.r - 8);
      if (e.boss && e.mathShield > 0) drawBossShieldBadge(gameRuntime.ctx, sx, sy - e.r - 40, e.mathShield);
    }

function drawBossShieldBadge(ctx, sx, y, count) {
      ctx.save();
      ctx.font = "900 12px Pretendard Variable, Malgun Gothic, sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#1b1020";
      ctx.lineWidth = 4;
      const text = "🛡️×" + count;
      ctx.strokeText(text, sx, y);
      ctx.fillStyle = "#bae6fd";
      ctx.fillText(text, sx, y);
      ctx.restore();
    }

function drawEnemyBar(e, sx, y) {
      const ctx = gameRuntime.ctx, w = Math.max(26, e.r * 2 + 4), x = sx - w / 2;
      ctx.fillStyle = "#1b1020";
      ctx.fillRect(x - 2, y - 2, w + 4, 9);
      ctx.fillStyle = "#5b2a33";
      ctx.fillRect(x, y, w, 5);
      ctx.fillStyle = e.elite ? "#ff8a3d" : "#ff4d5e";
      ctx.fillRect(x, y, w * gameRuntime.clamp(e.hp / e.maxHp, 0, 1), 5);
    }

function drawPet(now) {
      const pet = gameRuntime.petPosition(now);
      const sx = gameRuntime.worldToScreenX(pet.x), sy = gameRuntime.worldToScreenY(pet.y);
      gameRuntime.ctx.save();
      gameRuntime.ctx.translate(sx, sy);
      gameRuntime.ctx.fillStyle = "#c4b5fd";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(0, 0, 14, 0, Math.PI * 2);
      gameRuntime.ctx.fill();
      gameRuntime.ctx.fillStyle = "#fef3c7";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-5, -2, 4, 0, Math.PI * 2);
      gameRuntime.ctx.arc(5, -2, 4, 0, Math.PI * 2);
      gameRuntime.ctx.fill();
      gameRuntime.ctx.fillStyle = "#111827";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.arc(-5, -2, 1.4, 0, Math.PI * 2);
      gameRuntime.ctx.arc(5, -2, 1.4, 0, Math.PI * 2);
      gameRuntime.ctx.fill();
      gameRuntime.ctx.fillStyle = "#facc15";
      gameRuntime.ctx.beginPath();
      gameRuntime.ctx.moveTo(0, 2);
      gameRuntime.ctx.lineTo(-4, 7);
      gameRuntime.ctx.lineTo(4, 7);
      gameRuntime.ctx.closePath();
      gameRuntime.ctx.fill();
      gameRuntime.ctx.font = "900 11px Pretendard Variable, Malgun Gothic, sans-serif";
      gameRuntime.ctx.fillStyle = "#fff";
      gameRuntime.ctx.textAlign = "center";
      gameRuntime.ctx.strokeStyle = "rgba(0,0,0,.55)";
      gameRuntime.ctx.lineWidth = 3;
      gameRuntime.ctx.strokeText("요정 Lv." + gameRuntime.state.petLevel, 0, -22);
      gameRuntime.ctx.fillText("요정 Lv." + gameRuntime.state.petLevel, 0, -22);
      gameRuntime.ctx.restore();
    }

// On touch screens the joystick and dash button sit over the bottom corners, so the minimap moves to the top right (below the landscape health/level strip).
function miniMapRect() {
      if(!gameRuntime.v2.playUI.mapVisible||gameRuntime.canvas.height<220)return null;
      // Same 4:3 shape as the world, about 30% of the play area wide.
      const top = document.body.classList.contains('mobile-play');
      const h = Math.min(180, gameRuntime.canvas.width*.3*.75, gameRuntime.canvas.height*.3), w = h/.75;
      const {top:inset=0,coachBottom=0}=gameRuntime.viewport;
      const underCoach=coachBottom&&coachBottom+h+68<gameRuntime.canvas.height?coachBottom+6:0;
      return {x:gameRuntime.canvas.width - w - (top?10:16),y:top?Math.max(inset+10,underCoach):gameRuntime.canvas.height-h-16,w,h};
    }

function drawMiniMap() {
      const rect = miniMapRect();
      if(!rect)return;
      const {x, y, w, h} = rect;
      gameRuntime.ctx.save();
      gameRuntime.ctx.globalAlpha = 0.86;
      gameRuntime.ctx.fillStyle = "rgba(15,23,42,.78)";
      gameRuntime.ctx.fillRect(x, y, w, h);
      gameRuntime.ctx.strokeStyle = "rgba(255,255,255,.35)";
      gameRuntime.ctx.lineWidth = 2;
      gameRuntime.ctx.strokeRect(x, y, w, h);

      gameRuntime.v3?.world.minimap(x,y,w,h);
      const px = x + (gameRuntime.player.x / gameRuntime.state.worldW) * w;
      const py = y + (gameRuntime.player.y / gameRuntime.state.worldH) * h;
      gameRuntime.ctx.fillStyle = "#facc15";
      gameRuntime.ctx.beginPath(); gameRuntime.ctx.arc(px, py, 4.5, 0, Math.PI * 2); gameRuntime.ctx.fill();

      gameRuntime.ctx.fillStyle = "#fb7185";
      gameRuntime.enemies.slice(0, 50).forEach(e => {
        if (e.boss) return;
        gameRuntime.ctx.fillRect(x + (e.x / gameRuntime.state.worldW) * w - 1, y + (e.y / gameRuntime.state.worldH) * h - 1, 2, 2);
      });
      if (gameRuntime.state.quizActive && !gameRuntime.state.mathPopup) {
        for (const orb of gameRuntime.answerOrbs) {
          const ox = x + (orb.x / gameRuntime.state.worldW) * w, oy = y + (orb.y / gameRuntime.state.worldH) * h;
          gameRuntime.ctx.fillStyle = "#38bdf8";
          gameRuntime.ctx.strokeStyle = "#ffffff";
          gameRuntime.ctx.lineWidth = 1;
          gameRuntime.ctx.beginPath(); gameRuntime.ctx.arc(ox, oy, 2.8, 0, Math.PI * 2); gameRuntime.ctx.fill(); gameRuntime.ctx.stroke();
        }
      }
      for (const item of gameRuntime.items) {
        if (item.type !== "bossTreasure") continue;
        const ix = x + (item.x / gameRuntime.state.worldW) * w, iy = y + (item.y / gameRuntime.state.worldH) * h;
        gameRuntime.ctx.fillStyle = "#facc15";
        gameRuntime.ctx.beginPath(); gameRuntime.ctx.arc(ix, iy, 3.8, 0, Math.PI * 2); gameRuntime.ctx.fill();
      }
      for (const e of gameRuntime.enemies) {
        if (!e.boss) continue;
        const bx = x + (e.x / gameRuntime.state.worldW) * w, by = y + (e.y / gameRuntime.state.worldH) * h;
        gameRuntime.ctx.fillStyle = "#ef4444";
        gameRuntime.ctx.strokeStyle = "#fde047";
        gameRuntime.ctx.lineWidth = 1.5;
        gameRuntime.ctx.beginPath(); gameRuntime.ctx.arc(bx, by, 4.2, 0, Math.PI * 2); gameRuntime.ctx.fill(); gameRuntime.ctx.stroke();
      }

      gameRuntime.ctx.strokeStyle = "#93c5fd";
      gameRuntime.ctx.lineWidth = 1;
      gameRuntime.ctx.strokeRect(x + (gameRuntime.state.cameraX / gameRuntime.state.worldW) * w, y + (gameRuntime.state.cameraY / gameRuntime.state.worldH) * h,
                     (gameRuntime.canvas.width / gameRuntime.state.worldW) * w, (gameRuntime.canvas.height / gameRuntime.state.worldH) * h);
      gameRuntime.ctx.restore();
    }

function draw() {
      const now = gameRuntime.gameNow();
      gameRuntime.ctx.setTransform(gameRuntime.viewport.dpr,0,0,gameRuntime.viewport.dpr,0,0);
      gameRuntime.drawBackground(now);
      gameRuntime.v2.draw(now);

      // Pickups hop, cast a small shadow, wear a bright rim and twinkle, so they read as "grab me" next to
      // flat floor decorations and outlined monsters.
      const still = gameRuntime.v2.settings.reduced;
      const twinkle = (ctx, x, y, size, phase) => {
        const k = still ? 0.7 : Math.max(0, Math.sin(phase));
        if (k < 0.15) return;
        ctx.fillStyle = `rgba(255,255,240,${0.95 * k})`;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rad = i % 2 ? size * 0.22 : size * k;
          ctx.lineTo(x + Math.cos(i * Math.PI / 4 - Math.PI / 2) * rad, y + Math.sin(i * Math.PI / 4 - Math.PI / 2) * rad);
        }
        ctx.closePath();
        ctx.fill();
      };
      for (const drop of gameRuntime.expDrops) {
        if (!gameRuntime.isNearScreen(drop.x, drop.y, 70)) continue;
        const sx = gameRuntime.worldToScreenX(drop.x), gy = gameRuntime.worldToScreenY(drop.y);
        const hop = still ? 0 : Math.abs(Math.sin(drop.pulse * 0.9)) * 6;
        const sy = gy - hop;
        const r = drop.r * 0.7;
        const fade = drop.life < 2500 ? 0.48 + Math.sin(now / 75) * 0.32 : 1;
        const ctx = gameRuntime.ctx;

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = "rgba(0,0,0,.28)";
        ctx.beginPath();
        ctx.ellipse(sx, gy + r * 0.85, r * (0.85 - hop * 0.03), r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255,244,170,.30)";
        ctx.beginPath();
        // Experience gems stay small and unlabeled so answer orbs remain the clearest thing on screen.
        ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createRadialGradient(sx - 3, sy - 4, 1, sx, sy, r);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.45, drop.color);
        grad.addColorStop(1, drop.color);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#fff7c2";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        twinkle(ctx, sx + r * 0.55, sy - r * 0.6, r * 0.75, drop.pulse * 1.3);
        ctx.restore();
      }

      const nearbyItem=gameRuntime.items.reduce((best,item)=>gameRuntime.distance(item,gameRuntime.player)<130&&(!best||gameRuntime.distance(item,gameRuntime.player)<gameRuntime.distance(best,gameRuntime.player))?item:best,null);
      for (const item of gameRuntime.items) {
        if (!gameRuntime.isNearScreen(item.x, item.y, 70)) continue;
        const spec = gameRuntime.itemTypes[item.type];
        const sx = gameRuntime.worldToScreenX(item.x), gy = gameRuntime.worldToScreenY(item.y);
        const hop = still ? 0 : Math.abs(Math.sin(item.pulse * 0.8)) * 7;
        const sy = gy - hop;
        const pulse = Math.sin(item.pulse) * 4;
        const fade = item.life < 2500 ? 0.45 + Math.sin(now / 80) * 0.35 : 1;

        gameRuntime.ctx.save();
        gameRuntime.ctx.globalAlpha = fade;
        gameRuntime.ctx.fillStyle = "rgba(0,0,0,.30)";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.ellipse(sx, gy + item.r + 6, item.r * 0.9 - hop * 0.6, 6, 0, 0, Math.PI * 2);
        gameRuntime.ctx.fill();

        if (spec.special) {
          // Boss reward: turning gold rays and a double ring so it reads as "pick me up" from afar.
          const ctx = gameRuntime.ctx, spin = still ? 0 : now / 900;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(spin);
          ctx.fillStyle = "rgba(255,221,87,.42)";
          for (let i = 0; i < 8; i++) {
            ctx.rotate(Math.PI / 4);
            ctx.beginPath();
            ctx.moveTo(-7, 0);
            ctx.lineTo(0, -(item.r + 34 + pulse));
            ctx.lineTo(7, 0);
            ctx.fill();
          }
          ctx.restore();
          ctx.strokeStyle = "#fff3a3";
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 6]);
          ctx.lineDashOffset = -spin * 30;
          ctx.beginPath();
          ctx.arc(sx, sy, item.r + 16 + pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        gameRuntime.ctx.fillStyle = spec.color + "55";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(sx, sy, item.r + 10 + pulse, 0, Math.PI * 2);
        gameRuntime.ctx.fill();

        gameRuntime.ctx.fillStyle = "rgba(255,255,255,.90)";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(sx, sy, item.r + 4, 0, Math.PI * 2);
        gameRuntime.ctx.fill();

        gameRuntime.ctx.strokeStyle = spec.color;
        gameRuntime.ctx.lineWidth = 4;
        gameRuntime.ctx.stroke();
        gameRuntime.ctx.strokeStyle = "#fffbe0";
        gameRuntime.ctx.lineWidth = 2.5;
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(sx, sy, item.r + 7, 0, Math.PI * 2);
        gameRuntime.ctx.stroke();

        gameRuntime.ctx.font = "900 25px Apple Color Emoji, Segoe UI Emoji, Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.textAlign = "center";
        gameRuntime.ctx.textBaseline = "middle";
        gameRuntime.ctx.fillStyle = "#111827";
        if(spec.special)gameRuntime.ctx.font = "900 34px Apple Color Emoji, Segoe UI Emoji, Pretendard Variable, Malgun Gothic, sans-serif";
        if(!drawSprite(gameRuntime.ctx,spec.sprite,sx,sy+1,52))gameRuntime.ctx.fillText(spec.icon, sx, sy + 1);
        twinkle(gameRuntime.ctx, sx + item.r * 0.8, sy - item.r * 0.8, 9, item.pulse * 1.1);

        gameRuntime.ctx.font = "900 12px Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.fillStyle = "#ffffff";
        gameRuntime.ctx.strokeStyle = "rgba(0,0,0,.55)";
        gameRuntime.ctx.lineWidth = 4;
        if(item===nearbyItem||spec.special){gameRuntime.ctx.strokeText(spec.name, sx, sy + item.r + 18);gameRuntime.ctx.fillText(spec.name, sx, sy + item.r + 18);}
        gameRuntime.ctx.restore();
      }

      const answerLabelBounds = [];
      for (const orb of gameRuntime.answerOrbs) {
        if (!gameRuntime.isNearScreen(orb.x, orb.y, 80)) continue;
        const sx = gameRuntime.worldToScreenX(orb.x), sy = gameRuntime.worldToScreenY(orb.y);
        const hint = gameRuntime.gameNow() < gameRuntime.state.hintUntil && orb.correct;
        const pulse = gameRuntime.v2.settings.reduced ? 0 : Math.sin(orb.pulse) * (hint ? 7 : 4);
        const holdRatio = orb.hold > 0 ? Math.min(1, orb.hold / ORB_HOLD_MS) : 0;
        const drawR = orb.r * (1 + (still ? 0 : 0.08 * holdRatio));

        gameRuntime.ctx.fillStyle = hint ? "rgba(250,204,21,.25)" : "rgba(56,189,248,.20)";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(sx, sy, drawR + 12 + pulse, 0, Math.PI * 2);
        gameRuntime.ctx.fill();

        const grad = gameRuntime.ctx.createRadialGradient(sx - 10, sy - 10, 4, sx, sy, drawR);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.35, hint ? "#fde68a" : "#bae6fd");
        grad.addColorStop(1, hint ? "#f59e0b" : "#38bdf8");
        gameRuntime.ctx.fillStyle = grad;
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(sx, sy, drawR + pulse * 0.3, 0, Math.PI * 2);
        gameRuntime.ctx.fill();

        gameRuntime.ctx.strokeStyle = hint ? "#fef3c7" : "rgba(255,255,255,.82)";
        gameRuntime.ctx.lineWidth = hint ? 5 : 3;
        gameRuntime.ctx.stroke();

        if (orb.hold > 0) {
          gameRuntime.ctx.strokeStyle = "rgba(255,255,255,.45)";
          gameRuntime.ctx.lineWidth = 7;
          gameRuntime.ctx.beginPath();
          gameRuntime.ctx.arc(sx, sy, drawR + 8, 0, Math.PI * 2);
          gameRuntime.ctx.stroke();
          gameRuntime.ctx.strokeStyle = "#16a34a";
          gameRuntime.ctx.lineWidth = 7;
          gameRuntime.ctx.beginPath();
          gameRuntime.ctx.arc(sx, sy, drawR + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * holdRatio);
          gameRuntime.ctx.stroke();
        }

        gameRuntime.ctx.fillStyle = "#082f49";
        const labelKey=`${orb.value}:${orb.r}:${gameRuntime.v2.settings.font}`;
        if(orb.labelKey!==labelKey || !Number.isFinite(orb.labelWidth)){
          let size=Math.max(16,Math.min(24*gameRuntime.v2.settings.font,orb.r*.85));
          gameRuntime.ctx.font=`650 ${size}px Pretendard Variable, Malgun Gothic, sans-serif`;
          while(size>16&&gameRuntime.ctx.measureText(orb.value).width>orb.r*1.8){size=Math.max(16,size-1);gameRuntime.ctx.font=`650 ${size}px Pretendard Variable, Malgun Gothic, sans-serif`;}
          orb.labelSize=size;orb.labelKey=labelKey;
          orb.labelWidth=gameRuntime.ctx.measureText(orb.value).width;
        }
        gameRuntime.ctx.font = `650 ${orb.labelSize}px Pretendard Variable, Malgun Gothic, sans-serif`;
        gameRuntime.ctx.textAlign = "center";
        gameRuntime.ctx.textBaseline = "middle";
        const {width, height} = gameRuntime.canvas;
        if (sx + drawR > 0 && sx - drawR < width && sy + drawR > 0 && sy - drawR < height) {
          // A moving camera can leave part of the orb outside the visible field.
          const marginX = Math.min(width / 2, orb.labelWidth / 2 + 2);
          const marginY = Math.min(height / 2, orb.labelSize / 2 + 2);
          const labelX = gameRuntime.clamp(sx, marginX, width - marginX);
          const labelY = gameRuntime.clamp(sy, marginY, height - marginY);
          gameRuntime.ctx.fillText(orb.value, labelX, labelY, Math.max(1, width - 4));
          answerLabelBounds.push({left:labelX-marginX,right:labelX+marginX,top:labelY-marginY,bottom:labelY+marginY});
        }

        if (hint) {
          gameRuntime.ctx.font = "900 13px Pretendard Variable, Malgun Gothic, sans-serif";
          gameRuntime.ctx.fillStyle = "#fff7ed";
          gameRuntime.ctx.strokeStyle = "rgba(0,0,0,.55)";
          gameRuntime.ctx.lineWidth = 4;
          gameRuntime.ctx.strokeText("힌트", sx, sy - 44);
          gameRuntime.ctx.fillText("힌트", sx, sy - 44);
        }
      }

      gameRuntime.v3?.dungeon.draw();
      for (const e of gameRuntime.enemies) gameRuntime.drawEnemy(e, now);

      for (const p of gameRuntime.projectiles) {
        const sx = gameRuntime.worldToScreenX(p.x), sy = gameRuntime.worldToScreenY(p.y);
        if (p.kind === "laser") {
          gameRuntime.ctx.save();
          gameRuntime.ctx.translate(sx, sy);
          gameRuntime.ctx.rotate(p.angle);
          gameRuntime.ctx.globalAlpha = Math.min(1, p.life / 10);
          gameRuntime.ctx.strokeStyle = "rgba(147,197,253,.35)";
          gameRuntime.ctx.lineWidth = p.r * 2.5;
          gameRuntime.ctx.beginPath(); gameRuntime.ctx.moveTo(0, 0); gameRuntime.ctx.lineTo(p.length, 0); gameRuntime.ctx.stroke();
          gameRuntime.ctx.strokeStyle = "#dbeafe";
          gameRuntime.ctx.lineWidth = p.r;
          gameRuntime.ctx.beginPath(); gameRuntime.ctx.moveTo(0, 0); gameRuntime.ctx.lineTo(p.length, 0); gameRuntime.ctx.stroke();
          gameRuntime.ctx.restore();
          gameRuntime.ctx.globalAlpha = 1;
          continue;
        }

        if (!gameRuntime.isNearScreen(p.x, p.y, 120)) continue;
        if (p.kind === "boomerang") {
          if(drawSprite(gameRuntime.ctx,'math-boomerang',sx,sy,p.r*3.2,gameRuntime.v2.settings.reduced?0:now/95))continue;
          gameRuntime.ctx.save();
          gameRuntime.ctx.translate(sx, sy);
          gameRuntime.ctx.rotate(gameRuntime.v2.settings.reduced ? 0 : now / 95);
          gameRuntime.ctx.fillStyle = "#fbbf24";
          gameRuntime.ctx.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9);
          gameRuntime.ctx.fillStyle = "#111827";
          gameRuntime.ctx.font = "900 14px Pretendard Variable, Malgun Gothic, sans-serif";
          gameRuntime.ctx.textAlign = "center";
          gameRuntime.ctx.textBaseline = "middle";
          gameRuntime.ctx.fillText("÷", 0, 0);
          gameRuntime.ctx.restore();
        } else if (p.kind === "chalk") {
          if(drawSprite(gameRuntime.ctx,'pencil-sword',sx,sy,36))continue;
          gameRuntime.ctx.strokeStyle = "#f8fafc";
          gameRuntime.ctx.lineWidth = 5;
          gameRuntime.ctx.beginPath();
          gameRuntime.ctx.moveTo(sx, sy - 10);
          gameRuntime.ctx.lineTo(sx + 6, sy + 10);
          gameRuntime.ctx.stroke();
        } else {
          const grad = gameRuntime.ctx.createRadialGradient(sx, sy, 1, sx, sy, p.r + 9);
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.45, p.color || "#fef08a");
          grad.addColorStop(1, "rgba(250,204,21,0)");
          gameRuntime.ctx.fillStyle = grad;
          gameRuntime.ctx.beginPath();
          gameRuntime.ctx.arc(sx, sy, p.r + 9, 0, Math.PI * 2);
          gameRuntime.ctx.fill();
        }
      }

      for (const pt of gameRuntime.particles) {
        if (!gameRuntime.isNearScreen(pt.x, pt.y, 60)) continue;
        gameRuntime.ctx.globalAlpha = gameRuntime.clamp(pt.life / 38, 0, 1);
        gameRuntime.ctx.fillStyle = pt.color;
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(gameRuntime.worldToScreenX(pt.x), gameRuntime.worldToScreenY(pt.y), pt.r, 0, Math.PI * 2);
        gameRuntime.ctx.fill();
      }
      gameRuntime.ctx.globalAlpha = 1;

      if (gameRuntime.state.satelliteLevel > 0) {
        for (let i = 0; i < gameRuntime.state.satelliteLevel; i++) {
          const ang = gameRuntime.state.satelliteAngle + (Math.PI * 2 / gameRuntime.state.satelliteLevel) * i;
          const sx = gameRuntime.worldToScreenX(gameRuntime.player.x + Math.cos(ang) * 50);
          const sy = gameRuntime.worldToScreenY(gameRuntime.player.y + Math.sin(ang) * 50);
          const grad = gameRuntime.ctx.createRadialGradient(sx - 4, sy - 4, 2, sx, sy, 12);
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.45, "#a5b4fc");
          grad.addColorStop(1, "rgba(99,102,241,.15)");
          gameRuntime.ctx.fillStyle = grad;
          gameRuntime.ctx.beginPath();
          gameRuntime.ctx.arc(sx, sy, 12, 0, Math.PI * 2);
          gameRuntime.ctx.fill();
          gameRuntime.ctx.fillStyle = "#312e81";
          gameRuntime.ctx.font = "900 13px Pretendard Variable, Malgun Gothic, sans-serif";
          gameRuntime.ctx.textAlign = "center";
          gameRuntime.ctx.textBaseline = "middle";
          gameRuntime.ctx.fillText("+", sx, sy);
        }
      }

      gameRuntime.drawPet(now);
      gameRuntime.ctx.save();
      for (const g of gameRuntime.player.dashTrail || []) {
        gameRuntime.ctx.globalAlpha = Math.max(0, 0.32 * (1 - (now - g.at) / DASH_TRAIL_MS));
        gameRuntime.ctx.fillStyle = "#bfdbfe";
        gameRuntime.ctx.beginPath();
        gameRuntime.ctx.arc(gameRuntime.worldToScreenX(g.x), gameRuntime.worldToScreenY(g.y), gameRuntime.player.r + 4, 0, Math.PI * 2);
        gameRuntime.ctx.fill();
      }
      gameRuntime.ctx.restore();
      gameRuntime.drawCutePlayer(now);

      for (const ft of gameRuntime.floatingTexts) {
        if (!gameRuntime.isNearScreen(ft.x, ft.y, 60)) continue;
        gameRuntime.ctx.globalAlpha = gameRuntime.clamp(ft.life / 45, 0, 1);
        const sx = gameRuntime.worldToScreenX(ft.x), sy = gameRuntime.worldToScreenY(ft.y);
        gameRuntime.ctx.font = `900 ${ft.big ? 28 : 18}px Pretendard Variable, Malgun Gothic, sans-serif`;
        gameRuntime.ctx.textAlign = "center";
        gameRuntime.ctx.strokeStyle = "rgba(0,0,0,.65)";
        gameRuntime.ctx.lineWidth = 5;
        gameRuntime.ctx.strokeText(ft.text, sx, sy);
        gameRuntime.ctx.fillStyle = ft.color;
        gameRuntime.ctx.fillText(ft.text, sx, sy);
      }
      gameRuntime.ctx.globalAlpha = 1;

      if (gameRuntime.state.running) {
        const ctx = gameRuntime.ctx, s = gameRuntime.state;
        const pillPath = (x, y, w, h, rad) => {
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, y, w, h, rad);
          else ctx.rect(x, y, w, h);
        };
        const {width,height}=gameRuntime.canvas;
        const top=(gameRuntime.viewport.top||0)+18;
        const bottomPad=document.body.classList.contains('mobile-play')?82:18;
        const maxY=Math.max(top+24,height-bottomPad);
        const occupied=answerLabelBounds;
        const map=miniMapRect();
        if(map)occupied.push({left:map.x,right:map.x+map.w,top:map.y,bottom:map.y+map.h});
        const prepareMarker = (wx, wy, label, fill, stroke, orbRadius = 0, waypointRadius = 0) => {
          const sx = gameRuntime.worldToScreenX(wx), sy = gameRuntime.worldToScreenY(wy);
          const onScreen=sx+orbRadius>=0&&sx-orbRadius<=width&&sy+orbRadius>=(orbRadius?0:top-18)&&sy-orbRadius<=height;
          if(onScreen&&!waypointRadius)return;
          const pin=onScreen&&waypointRadius>0;
          const cx = width / 2, cy = (top + maxY) / 2;
          const ang = pin?null:Math.atan2(sy - cy, sx - cx);
          const mx = gameRuntime.clamp(sx, 24, width - 24), my = gameRuntime.clamp(sy, top + 6, maxY - 6);
          const font = `800 ${orbRadius ? 16 : 12}px Pretendard Variable, Malgun Gothic, sans-serif`;
          ctx.save();ctx.font=font;
          const w = Math.min(Math.max(1, width - 4), ctx.measureText(label).width + 12);
          ctx.restore();
          const h = orbRadius ? 24 : 20;
          const minTop=Math.max(2,top-14),maxBottom=Math.min(height-2,maxY+12);
          const place=(lx,ly)=>{
            const box=pin?{left:lx,right:lx+w,top:ly,bottom:ly+h}:
              {left:Math.min(mx-13,lx),right:Math.max(mx+13,lx+w),top:Math.min(my-13,ly),bottom:Math.max(my+13,ly+h)};
            const offset=markerOffset(box,occupied,minTop,maxBottom,width);
            if(!offset&&!orbRadius)return null;
            const [dx,dy]=offset||[0,0];
            occupied.push({left:box.left+dx,right:box.right+dx,top:box.top+dy,bottom:box.bottom+dy});
            return {mx:mx+dx,my:my+dy,lx:lx+dx,ly:ly+dy,w,h,ang,font,label,fill,stroke};
          };
          if(pin){
            const lx=gameRuntime.clamp(sx-w/2,2,width-w-2);
            const clampY=y=>gameRuntime.clamp(y,minTop,Math.max(minTop,maxBottom-h));
            return place(lx,clampY(sy-waypointRadius-h-9))||
              place(lx,clampY(sy+waypointRadius+9))||place((width-w)/2,minTop);
          }
          const left = mx > width * 0.72 ? mx - w - 10 : mx < width * 0.28 ? mx + 14 : mx - w / 2;
          const lx = gameRuntime.clamp(left, 2, width - w - 2);
          const ly = gameRuntime.clamp(my + (my > maxY - 26 ? -h - 6 : my < top + 24 ? 14 : -h / 2), 2, height - h - 2);
          return place(lx,ly);
        };
        const drawMarker = marker => {
          if(!marker)return;
          const {mx,my,lx,ly,w,h,ang,font,label,fill,stroke}=marker;
          if(ang!==null){
            ctx.save();
            ctx.translate(mx, my);
            ctx.rotate(ang);
            ctx.fillStyle = fill;
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-4, 0); ctx.lineTo(-7, 7);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.save();
          ctx.font=font;
          ctx.fillStyle = "rgba(15, 23, 42, .88)";
          pillPath(lx, ly, w, h, 999);
          ctx.fill();
          ctx.strokeStyle = fill;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = "#fffdf7";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, lx + w / 2, ly + h / 2, Math.max(1, w - 12));
          ctx.restore();
        };
        const answerMarkers=s.quizActive&&!s.mathPopup
          ?gameRuntime.answerOrbs.map(orb=>prepareMarker(orb.x,orb.y,String(orb.value),"#38bdf8","#082f49",orb.r))
          :[];
        const waypoint=gameRuntime.v3?.world.waypoint();
        if(waypoint){
          const {name,color}=MAP_MARKERS[waypoint.type];
          const label='📍 '+waypoint.name+' '+name+' · '+waypoint.direction+' '+distanceText(waypoint.distance);
          const marker=prepareMarker(waypoint.x,waypoint.y,label,color,'#172438',0,waypoint.r);
          if((!marker||marker.ang===null)&&gameRuntime.isNearScreen(waypoint.x,waypoint.y,0)){
            ctx.save();ctx.strokeStyle=color;ctx.lineWidth=3;
            ctx.beginPath();ctx.arc(gameRuntime.worldToScreenX(waypoint.x),gameRuntime.worldToScreenY(waypoint.y),waypoint.r+8,0,Math.PI*2);ctx.stroke();ctx.restore();
          }
          drawMarker(marker);
        }
        for (const e of gameRuntime.enemies) if (e.boss && e.hp > 0) drawMarker(prepareMarker(e.x,e.y,"👑 보스","#fb7185","#1b1020"));
        for (const item of gameRuntime.items) if (item.type === "bossTreasure") drawMarker(prepareMarker(item.x,item.y,"👑 왕관","#facc15","#78350f"));
        const evIcons = { merchant: ["🦝 상인", "#fde68a", "#78350f"], altar: ["⛩️ 제단", "#c4b5fd", "#2e1065"], treasure: ["🎁 보물", "#fcd34d", "#78350f"], secret: ["🌀 포털", "#93c5fd", "#1e3a8a"] };
        for (const ev of gameRuntime.v3?.content?.events || []) {
          if (ev.used || ev.id===waypoint?.id || gameRuntime.distance(ev, gameRuntime.player) > 1400) continue;
          const spec = evIcons[ev.type];
          if (spec) drawMarker(prepareMarker(ev.x,ev.y,...spec));
        }
        const drawTopPill = (text, bg, fg, border) => {
          ctx.save();
          ctx.font = "700 13px Pretendard Variable, Malgun Gothic, sans-serif";
          const tw = ctx.measureText(text).width, pw = Math.min(gameRuntime.canvas.width - 24, tw + 22);
          const px = gameRuntime.canvas.width / 2 - pw / 2, py = (gameRuntime.viewport.top || 0) + 60;
          ctx.fillStyle = bg;
          pillPath(px, py, pw, 26, 999);
          ctx.fill();
          ctx.strokeStyle = border;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = fg;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(text, gameRuntime.canvas.width / 2, py + 13);
          ctx.restore();
        };
        if (s.quizActive && !s.mathPopup && s.mode !== "explore" && s.correct === 0 && s.wrong === 0 && gameRuntime.answerOrbs.length > 0) {
          drawTopPill("💡 정답 구슬 위에 잠깐 멈춰요!", "rgba(255, 250, 240, .92)", "#2f4a2e", "#2e7d3a");
        } else if (!s.quizActive && !s.mathPopup && s.mode !== "explore" && s.lastQuiz > 0) {
          const rem = Math.max(0, Math.ceil((gameRuntime.v2.quizInterval - (now - s.lastQuiz)) / 1000));
          if (rem > 0 && rem <= 30) drawTopPill("📝 다음 문제 " + rem + "초", "rgba(15, 23, 42, .72)", "#fffdf7", "#93c5fd");
        }
        const v3Modes = gameRuntime.v3?.modes, v3Dungeon = gameRuntime.v3?.dungeon;
        const fmtSec = sec => { const t = Math.max(0, Math.ceil(sec)); return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
        let modeLabel = "", modeBorder = "#93c5fd", modeBg = "rgba(15, 30, 39, .86)";
        if (v3Modes?.variant === "defense") {
          modeLabel = `🏰 성문 ${v3Modes.defenseHealth}% · 웨이브 ${v3Modes.wave}/20`;
          if (v3Modes.defenseHealth <= 35) { modeBorder = "#fb7185"; modeBg = "rgba(127, 29, 29, .86)"; }
        } else if (v3Dungeon?.active) {
          const left = 3 - (gameRuntime.v2.answers.length % 3);
          modeLabel = `🚪 ${v3Dungeon.room}번 방 · 다음 방 ${left}문항`;
          modeBorder = "#fde047";
        } else if (s.mode === "explore") {
          modeLabel = gameRuntime.v2.exploreProgress();
        } else if (Number.isFinite(s.winTime)) {
          const remSec = s.winTime - s.time;
          modeLabel = `⏱️ 남은 ${fmtSec(remSec)}`;
          if (remSec <= 60) { modeBorder = "#fbbf24"; modeBg = "rgba(120, 53, 15, .86)"; }
        } else if (gameRuntime.v2.config.mode === "boss") {
          modeLabel = `👑 보스 ${s.bossKills || 0}/3 처치`;
          modeBorder = "#fca5a5";
        }
        if (modeLabel) {
          const modeY = (gameRuntime.v3?.world.active && gameRuntime.areaLabelBox) ? gameRuntime.areaLabelBox.y + 40 : (gameRuntime.viewport.top || 0) + 12;
          ctx.save();
          ctx.font = "700 13px Pretendard Variable, Malgun Gothic, sans-serif";
          const tw = ctx.measureText(modeLabel).width, pw = Math.min(gameRuntime.canvas.width - 24, tw + 20);
          ctx.fillStyle = modeBg;
          pillPath(12, modeY, pw, 26, 999);
          ctx.fill();
          ctx.strokeStyle = modeBorder;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = "#fffdf7";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(modeLabel, 22, modeY + 13);
          ctx.restore();
        }
        const activeBuffs = [
          ["🔥 피버", (s.feverUntil || 0) - now, "#e2533c"],
          ["⚡ 속도", (s.speedUntil || 0) - now, "#84cc16"],
          ["❄️ 정지", (s.freezeUntil || 0) - now, "#38bdf8"],
          ["🧲 자석", (s.magnetUntil || 0) - now, "#f97316"],
          ["⭐ 2배", (s.doubleScoreUntil || 0) - now, "#facc15"],
          ["🌈 강화", (s.rainbowUntil || 0) - now, "#c084fc"],
          ["🍀 행운", (s.luckyUntil || 0) - now, "#4ade80"],
          ["🧊 느림", (s.slowUntil || 0) - now, "#93c5fd"]
        ].filter(([, ms]) => ms > 0).slice(0, 4);
        if (activeBuffs.length) {
          const mobile = document.body.classList.contains("mobile-play");
          let bx = 12;
          const by = gameRuntime.canvas.height - (mobile ? 104 : 34);
          const maxRight = gameRuntime.canvas.width - (mobile ? 90 : 210);
          ctx.save();
          ctx.font = "700 12px Pretendard Variable, Malgun Gothic, sans-serif";
          for (const [name, ms, color] of activeBuffs) {
            const label = `${name} ${Math.ceil(ms / 1000)}s`;
            const pw = ctx.measureText(label).width + 14;
            if (bx + pw > maxRight) break;
            ctx.fillStyle = "rgba(15, 23, 42, .82)";
            pillPath(bx, by, pw, 22, 999);
            ctx.fill();
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = "#fffdf7";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(label, bx + 7, by + 11);
            bx += pw + 6;
          }
          ctx.restore();
        }
        if (now < (s.hitFlashUntil || 0) && !still) {
          ctx.save();
          ctx.strokeStyle = `rgba(220, 38, 38, ${Math.min(0.45, ((s.hitFlashUntil - now) / 260) * 0.45)})`;
          ctx.lineWidth = 18;
          ctx.strokeRect(0, 0, gameRuntime.canvas.width, gameRuntime.canvas.height);
          ctx.restore();
        }
        if (s.hp > 0 && s.hp / (s.maxHp || 120) <= 0.3) {
          const pulse = still ? 0.38 : 0.24 + 0.2 * (0.5 + 0.5 * Math.sin(now / 180));
          ctx.save();
          ctx.strokeStyle = `rgba(220, 38, 38, ${pulse})`;
          ctx.lineWidth = 8;
          ctx.strokeRect(0, 0, gameRuntime.canvas.width, gameRuntime.canvas.height);
          ctx.restore();
        }
        for(const marker of answerMarkers)drawMarker(marker);
      }

      gameRuntime.drawMiniMap();

      if (!gameRuntime.state.running) {
        gameRuntime.ctx.save();
        gameRuntime.ctx.globalAlpha = 0.08;
        gameRuntime.ctx.fillStyle = "#ffffff";
        gameRuntime.ctx.font = "900 42px Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.textAlign = "center";
        gameRuntime.ctx.fillText("매쓰 서바이벌", gameRuntime.canvas.width / 2, gameRuntime.canvas.height / 2);
        gameRuntime.ctx.restore();
      }

      if (gameRuntime.state.paused && !gameRuntime.state.levelUpPending && !gameRuntime.state.mathPopup && !gameRuntime.state.merchantOpen && !gameRuntime.v2?.playUI?.isOpen) {
        gameRuntime.ctx.fillStyle = "rgba(0,0,0,.46)";
        gameRuntime.ctx.fillRect(0, 0, gameRuntime.canvas.width, gameRuntime.canvas.height);
        gameRuntime.ctx.fillStyle = "#fff";
        gameRuntime.ctx.textAlign = "center";
        gameRuntime.ctx.font = "900 54px Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.fillText("일시정지", gameRuntime.canvas.width / 2, gameRuntime.canvas.height / 2);
        gameRuntime.ctx.font = "700 22px Pretendard Variable, Malgun Gothic, sans-serif";
        gameRuntime.ctx.fillText("P 키를 누르면 계속합니다. 브금은 계속 유지됩니다.", gameRuntime.canvas.width / 2, gameRuntime.canvas.height / 2 + 44);
      }
    }
return { makePortals, checkPortals, spawnBoss, updatePet, petPosition, makeDecorations, spawnEnemy, drawBackground, drawCutePlayer, drawEnemy, drawPet, miniMapRect, drawMiniMap, draw };
}
