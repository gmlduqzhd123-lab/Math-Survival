import {NEW_CHARACTERS} from './v3/content-data.js';
import {drawSprite,WEAPON_SPRITES} from './sprites.js';
import {upgradeChange} from './v3/weapons-data.js';
export const CHARACTERS={
 explorer:{name:'용감한 탐험가',icon:'🐹',color:'#f6b875',hp:140,speed:4.8,attack:24,rate:490,description:'체력 140 · 빠른 이동 · 탐험 폭발'},
 mage:{name:'번개 마법사',icon:'🧙',color:'#a59dfb',hp:100,speed:4.35,attack:26,rate:350,description:'체력 100 · 빠른 공격 · 시간 번개'},
 guardian:{name:'수학 수호자',icon:'🛡️',color:'#65cdb5',hp:170,speed:3.9,attack:22,rate:510,description:'체력 170 · 보호막 2 · 수호 회복'}
};
Object.assign(CHARACTERS,NEW_CHARACTERS);
export const WEAPONS={storm:{description:"캐릭터 주위로 숫자 구슬을 쏴요.",name:'숫자 폭풍',icon:'🌀',evolution:'무한 숫자 폭풍'},compass:{description:"컴퍼스가 날아갔다 돌아오며 몬스터를 맞혀요.",name:'황금 컴퍼스',icon:'📐',evolution:'태양 컴퍼스'},fraction:{description:"가까운 몬스터를 공격하고 보호막을 조금씩 채워요.",name:'분수 방패',icon:'🛡️',evolution:'완전 분수 방패'},lightning:{description:"번개가 여러 몬스터를 차례로 맞혀요.",name:'연산 번개',icon:'⚡',evolution:'연쇄 연산 번개'}};
function classicWeaponStats(id,level,evolved){
 const mul=evolved?2:1;
 const basic={cooldown:(id==='lightning'?1700:2200)/mul};
 if(id==='storm')return {...basic,count:6+level*2,damage:(15+level*5)*mul};
 if(id==='compass')return {...basic,count:evolved?4:2,damage:(25+level*8)*mul};
 if(id==='fraction')return {count:evolved?2:1,damage:(12+level*5)*mul};
 return {...basic,count:level+(evolved?3:0),damage:(30+level*8)*mul};
}
export function hazardContains(h,p){if(h.shape==='circle')return Math.hypot(p.x-h.x,p.y-h.y)<h.r+p.r;if(h.shape==='ring'){const d=Math.hypot(p.x-h.x,p.y-h.y);return Math.abs(d-h.r)<h.width+p.r;}if(h.shape==='rect')return Math.abs(p.x-h.x)<h.w/2+p.r&&Math.abs(p.y-h.y)<h.h/2+p.r;
 const dx=p.x-h.x,dy=p.y-h.y,c=Math.cos(h.angle),s=Math.sin(h.angle),along=dx*c+dy*s,across=-dx*s+dy*c;return along>-p.r&&along<h.length+p.r&&Math.abs(across)<h.width+p.r;}
export function createCombatV2(r,settings){
 let hazards=[],lines=[],lastShield=0;const s=r.state,p=r.player;
 function reset(){hazards=[];lines=[];lastShield=0;s.newWeapons={storm:0,compass:0,fraction:0,lightning:0};s.weaponTimes={};s.evolved={};s.skillReady=0;s.bossKills=0;}
 function evolved(key){if(s.newWeapons[key]>=3&&s.bestCombo>=5){if(!s.evolved[key])r.showToast(WEAPONS[key].evolution+' 진화! (Lv.3 + 최고 5콤보)');s.evolved[key]=true;}return !!s.evolved[key];}
 function damage(amount){if(p.invincible>0)return;if(s.shield>0){s.shield--;r.showToast('보호막이 공격을 막았습니다!');r.explode(p.x,p.y,80,22,false);r.sfx('shield');}else{s.hp-=amount*(1-(r.v3?.weapons.passives.armor||0)*.06);s.combo=0;s.hitFlashUntil=r.gameNow()+260;r.sfx('hit');}p.invincible=850;}
 function skill(){if(!s.running||s.paused||r.gameNow()<s.skillReady)return;s.skillReady=r.gameNow()+14000;const id=s.character;if(r.v3?.content.skill())return;
  if(id==='mage'){s.freezeUntil=r.gameNow()+3000;r.explode(p.x,p.y,350,90,true);}
  else if(id==='guardian'){s.hp=Math.min(s.maxHp,s.hp+45);s.shield=Math.min(8,s.shield+2);r.explode(p.x,p.y,160,50,true);}
  else{p.invincible=2000;r.explode(p.x,p.y,260,130,true);}r.showToast(CHARACTERS[id].name+' 특수 스킬!');r.sfx('level');}
 function add(h,now){hazards.push({...h,fireAt:now+1250,expireAt:now+2050,damage:({easy:10,normal:18,hard:26})[s.difficulty]});}
 function bossPatterns(now){for(const e of r.enemies.filter(e=>e.boss&&e.hp>0)){
  if(e.midBoss||!['forest','desert','library'].includes(e.bossType))continue;if(now<e.nextPattern||now<s.freezeUntil)continue;e.nextPattern=now+3800/(1+((e.phase||1)-1)*.3);const second=e.patternIndex++%2===1;
  if(e.bossType==='forest'){
   if(!second)add({shape:'circle',x:p.x,y:p.y,r:100,label:'골렘 내려찍기'},now);
   else for(let i=0;i<6;i++)add({shape:'beam',x:e.x,y:e.y,angle:i*Math.PI/3,length:650,width:20,label:'구구단 충격파'},now);
  }else if(e.bossType==='desert'){
   if(!second){const angle=Math.atan2(p.y-e.y,p.x-e.x);for(let i=-1;i<=1;i++)add({shape:'beam',x:e.x,y:e.y,angle:angle+i*.25,length:800,width:24,label:'분수 화염'},now);}
   else for(let i=0;i<3;i++)add({shape:'circle',x:p.x+(i-1)*140,y:p.y+(i-1)*80,r:70,label:'용의 운석'},now+i*180);
  }else{
   if(!second)add({shape:'rect',x:p.x,y:p.y,w:260,h:100,label:'사각형 봉인'},now);
   else add({shape:'ring',x:e.x,y:e.y,r:220,width:28,label:'도형 고리'},now);
  }
 }}
 function tick(now){
  bossPatterns(now);for(const h of hazards)if(now>=h.fireAt&&now<h.expireAt&&hazardContains(h,p))damage(h.damage);hazards=hazards.filter(h=>now<h.expireAt);
  lines=lines.filter(l=>now<l.until);
  const rainbowMul=now<s.rainbowUntil?1.22:1,feverMul=now<s.feverUntil?1/1.35:1;
  for(const [key,lvl] of Object.entries(s.newWeapons)){
   if(!lvl||!WEAPONS[key])continue;const ev=evolved(key),stats=classicWeaponStats(key,lvl,ev);
   if(key==='fraction'){
    if(now-lastShield>=1000){lastShield=now;for(const e of r.enemies){if(Math.hypot(e.x-p.x,e.y-p.y)<75+e.r)r.damageEnemy(e,stats.damage*rainbowMul);}}
    if(now-(s.weaponTimes.fraction||0)>10000){s.shield=Math.min(8,s.shield+stats.count);s.weaponTimes.fraction=now;}continue;
   }
   if(now-(s.weaponTimes[key]||0)<stats.cooldown*feverMul||!r.enemies.length)continue;s.weaponTimes[key]=now;
   if(key==='storm'){for(let i=0;i<stats.count;i++){const angle=i*Math.PI*2/stats.count;r.projectiles.push({kind:'orb',x:p.x,y:p.y,vx:Math.cos(angle)*6,vy:Math.sin(angle)*6,r:8,damage:stats.damage*rainbowMul,life:75,pierce:ev?2:0,color:'#67e8f9'});}}
   if(key==='compass'){for(let i=0;i<stats.count;i++)r.projectiles.push({kind:'boomerang',x:p.x,y:p.y,t:0,angle:i*Math.PI/2,speed:7,r:14,damage:stats.damage*rainbowMul,life:95,pierce:2,color:'#facc15'});}
   if(key==='lightning'){let from={x:p.x,y:p.y};const targets=[...r.enemies].sort((a,b)=>r.distance(a,p)-r.distance(b,p)).slice(0,stats.count);for(const e of targets){r.damageEnemy(e,stats.damage*rainbowMul);lines.push({x:from.x,y:from.y,tx:e.x,ty:e.y,until:now+250});from=e;}r.sfx('speed');}
  }
 }
 function draw(now){const ctx=r.ctx;
  if(!settings.low){ctx.save();ctx.globalAlpha=.3;ctx.font='20px Segoe UI Emoji';const icon={forest:'🍃',desert:'✨',library:'✦'}[s.currentMapKey]||'✦';for(let i=0;i<8;i++){const t=settings.reduced?0:now/80;ctx.fillStyle=s.map.accent2;ctx.fillText(icon,(i*147+t)%r.canvas.width,(i*97+t*.25)%r.canvas.height);}ctx.restore();}
  for(const portal of r.portals){if(!r.isNearScreen(portal.x,portal.y,80))continue;ctx.save();ctx.translate(r.worldToScreenX(portal.x),r.worldToScreenY(portal.y));ctx.rotate(settings.reduced?0:now/900);ctx.strokeStyle=portal.color;ctx.lineWidth=4;ctx.globalAlpha=.7;ctx.beginPath();ctx.ellipse(0,0,24,36,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
  for(const h of hazards){ctx.save();ctx.translate(r.worldToScreenX(h.x),r.worldToScreenY(h.y));const active=now>=h.fireAt;ctx.fillStyle=active?'rgba(251,113,133,.6)':'rgba(250,204,21,.22)';ctx.strokeStyle=active?'#fb7185':'#fde047';ctx.lineWidth=3;ctx.setLineDash(active?[]:[9,6]);ctx.beginPath();
   if(h.shape==='circle')ctx.arc(0,0,h.r,0,Math.PI*2);
   else if(h.shape==='ring'){ctx.lineWidth=h.width*2;ctx.arc(0,0,h.r,0,Math.PI*2);}
   else if(h.shape==='rect')ctx.rect(-h.w/2,-h.h/2,h.w,h.h);
   else{ctx.rotate(h.angle);ctx.rect(0,-h.width,h.length,h.width*2);}if(h.shape!=='ring')ctx.fill();ctx.stroke();ctx.restore();
  }
  for(const l of lines){ctx.strokeStyle='#fde047';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(r.worldToScreenX(l.x),r.worldToScreenY(l.y));ctx.lineTo(r.worldToScreenX(l.tx),r.worldToScreenY(l.ty));ctx.stroke();}
  if(s.newWeapons.fraction){ctx.strokeStyle=s.evolved.fraction?'#facc15':'#7dd3fc';ctx.lineWidth=4;ctx.beginPath();ctx.arc(r.worldToScreenX(p.x),r.worldToScreenY(p.y),75,0,Math.PI*2);ctx.stroke();
   const angle=settings.reduced?0:now/1100;drawSprite(ctx,'invincibility-shield',r.worldToScreenX(p.x)+Math.cos(angle)*75,r.worldToScreenY(p.y)+Math.sin(angle)*75,40);
  }
  ctx.strokeStyle=CHARACTERS[s.character||'explorer'].color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(r.worldToScreenX(p.x),r.worldToScreenY(p.y),p.r+7,0,Math.PI*2);ctx.stroke();
 }
 function upgrades(){return Object.entries(WEAPONS).filter(([key])=>s.newWeapons[key]<3).map(([key,w])=>{
  const cur=s.newWeapons[key]||0,ev=!!s.evolved[key],before=classicWeaponStats(key,cur,ev),after=classicWeaponStats(key,cur+1,ev||cur===2&&s.bestCombo>=5);
  const [countName,unit]={storm:['구슬 수','개'],compass:['컴퍼스 수','개'],fraction:['10초마다 채우는 보호막','개'],lightning:['한 번에 맞히는 적','마리']}[key];
  const changes=[upgradeChange(countName,cur?before.count:0,after.count,unit),upgradeChange('한 번 피해',cur?before.damage:0,after.damage)].filter(Boolean);
  return {slot:key,emoji:w.icon,sprite:WEAPON_SPRITES[key],badge:cur===0?'NEW':`Lv.${cur}→${cur+1}`,badgeKind:cur===0?'new':'level',title:w.name+' '+(cur+1)+'단계',desc:w.description,changes,tip:'3단계 + 정답 5번 연속 = '+w.evolution,apply(){s.newWeapons[key]++;s.weaponLevel++;}};
 });}
 return {save:()=>({lastShield}),load(d){hazards=[];lines=[];lastShield=d.lastShield||0;},reset,tick,draw,skill,upgrades,hazards:()=>hazards,evolved};
}
