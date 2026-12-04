import {NEW_WEAPONS,LEGACY_WEAPONS,PASSIVES,EVOLUTIONS,ULTIMATES,weaponStats,eligibleEvolution,weaponUpgradeChanges,upgradeChange} from './weapons-data.js';
export function createWeapons(r,battle){let levels={},passives={},evolved={},times={},breaks={},effects=[],unlocked={},animationUntil=0,chests=new Set();
 const s=r.state,p=r.player;
 function start(){levels={magic:1,[s.startWeapon||'storm']:1};passives={};evolved={};times={};breaks={};effects=[];unlocked={};chests=new Set();animationUntil=0;for(const id of Object.keys(NEW_WEAPONS))s.newWeapons[id]=levels[id]||0;}
 function hasRoom(id){return Object.hasOwn(levels,id)||Object.keys(levels).length<6;}
 function gain(id){if(!hasRoom(id))return false;levels[id]=(levels[id]||0)+1;if(Object.hasOwn(NEW_WEAPONS,id))s.newWeapons[id]=Math.min(5,levels[id]);return true;}
 function hit(e,damage,critical=true){if(e.hp<=0)return;const crit=critical&&Math.random()<.06+(passives.luck||0)*.04+(r.v3?.progress.data.upgrades.luck||0)*.015,amount=damage*(crit?1.75:1);if(r.v3?.math)r.v3.math.damage(e,amount);else e.hp-=amount;if(crit&&!r.v2.settings.low){r.floatingTexts.push({x:e.x,y:e.y-e.r,text:'치명타 '+Math.ceil(amount),color:'#ffd971',life:30});}r.burst(e.x,e.y,'#fee4a6',crit?8:3,2);}
 function emit(w,angle,homing=false){if(r.projectiles.length>=280)return;r.projectiles.push({kind:'orb',weapon:w.id,x:p.x,y:p.y,vx:Math.cos(angle)*7,vy:Math.sin(angle)*7,r:6+Math.min(5,w.count),damage:w.damage,life:Math.min(130,Math.ceil(w.range/7)),pierce:w.pierce,color:w.color,homing});}
 function effect(w,x,y,radius,life=450){effects.push({weapon:w.id,style:w.style,x,y,r:radius,until:r.gameNow()+life,color:w.color});if(effects.length>45)effects.shift();}
 function attack(id,w,now){const targets=battle.grid.near(p.x,p.y,Math.max(700,w.range)),target=targets.sort((a,b)=>r.distance(a,p)-r.distance(b,p))[0];if(!target)return false;const angle=Math.atan2(target.y-p.y,target.x-p.x);w={...w,id};
  if(['spread','fan','homing'].includes(w.style)){for(let i=0;i<w.count;i++)emit(w,angle+(i-(w.count-1)/2)*(w.style==='fan'?.2:.12),w.style==='homing');}
  else if(w.style==='return'){for(let i=0;i<w.count;i++)r.projectiles.push({kind:'boomerang',weapon:id,x:p.x,y:p.y,t:0,angle:angle+i*.5,speed:7,r:14,damage:w.damage,life:95,pierce:w.pierce,color:w.color});}
  else if(w.style==='beam'){const hits=new Set();for(let i=0;i<w.count;i++){const ray=angle+(i-(w.count-1)/2)*.18,c=Math.cos(ray),sn=Math.sin(ray);let pierced=0;for(const e of targets){const dx=e.x-p.x,dy=e.y-p.y,along=dx*c+dy*sn,side=Math.abs(-dx*sn+dy*c);if(along>0&&along<w.range&&side<28+e.r&&!hits.has(e)&&pierced<=w.pierce){hit(e,w.damage);hits.add(e);pierced++;}}effects.push({style:'beam',x:p.x,y:p.y,angle:ray,r:w.range,until:now+300,color:w.color});}}
  else if(w.style==='rain'){for(let i=0;i<w.count;i++){const x=target.x+(i-(w.count-1)/2)*36;r.projectiles.push({kind:'chalk',weapon:id,x,y:target.y-220,vx:0,vy:8,r:9,damage:w.damage,life:60,pierce:w.pierce,color:w.color});}}
  else if(w.style==='zone'){for(let i=0;i<w.count;i++)effects.push({weapon:id,style:'zone',x:target.x+Math.cos(i*2)*50,y:target.y+Math.sin(i*2)*50,r:w.range,until:now+2600,nextHit:now,damage:w.damage,color:w.color});}
  else if(w.style==='orbit'){for(let i=0;i<w.count;i++){const offset=i*Math.PI*2/w.count,a=now/450+offset,x=p.x+Math.cos(a)*w.range,y=p.y+Math.sin(a)*w.range,hits=new Set();for(const e of battle.grid.near(x,y,35)){hit(e,w.damage);hits.add(e.uid||e);}effects.push({weapon:id,style:'orbit',x,y,r:18,orbitRadius:w.range,offset,damage:w.damage,hits,until:now+(w.cooldown||650),color:w.color});}}
  else{const origin=w.style==='blast'?target:p;for(const e of battle.grid.near(origin.x,origin.y,w.range)){hit(e,w.damage);if(w.style==='slow')e.slowUntil=now+2000;}effect(w,origin.x,origin.y,w.range);}
  return true;
 }
 function syncLegacy(){levels.magic=Math.max(levels.magic||1,Math.min(3,Math.floor((s.attackPower-20)/5)));for(const [id,field]of Object.entries({satellite:'satelliteLevel',laser:'laserLevel',boomerang:'boomerangLevel',chalk:'chalkRainLevel'}))if(s[field])levels[id]=s[field];for(const id of ['storm','compass','fraction','lightning'])if(s.newWeapons[id])levels[id]=s.newWeapons[id];}
 function tick(now){syncLegacy();const feverMul=now<s.feverUntil?0.72:1,rainbowMul=now<s.rainbowUntil?1.22:1;for(const [id,level]of Object.entries(levels)){if(!NEW_WEAPONS[id])continue;const stats=weaponStats(id,Math.min(level,5),passives,!!evolved[id],breaks[id]||0);if(now-(times[id]||0)>=Math.max(160,stats.cooldown*feverMul)&&attack(id,{...stats,damage:stats.damage*rainbowMul},now))times[id]=now;}
  for(const fx of effects)if(fx.style==='orbit'&&now<fx.until){const a=now/450+fx.offset;fx.x=p.x+Math.cos(a)*fx.orbitRadius;fx.y=p.y+Math.sin(a)*fx.orbitRadius;for(const e of battle.grid.near(fx.x,fx.y,35))if(!fx.hits.has(e.uid||e)){fx.hits.add(e.uid||e);hit(e,fx.damage);}}
  for(const fx of effects)if(now<fx.until&&fx.style==='zone'&&now>=(fx.nextHit||0)){fx.nextHit=now+550;for(const e of battle.grid.near(fx.x,fx.y,fx.r))hit(e,fx.damage);}
  effects=effects.filter(fx=>now<fx.until).slice(-60);
  for(const ultimate of ULTIMATES){if(!ultimate.weapons.every(id=>evolved[id]))continue;unlocked[ultimate.id]=true;if(now-(times[ultimate.id]||0)>=9000&&(s.mathEnergy||0)>=20){if(attack(ultimate.id,{style:ultimate.style,range:360,count:10,damage:100,pierce:5,color:ultimate.color},now)){s.mathEnergy-=20;times[ultimate.id]=now;r.showToast('🌠 '+ultimate.name);}}}
 }
 function chest(id){syncLegacy();if(chests.has(id))return null;chests.add(id);const recipe=EVOLUTIONS.find(recipe=>eligibleEvolution(recipe,levels,passives,evolved));if(!recipe)return null;evolved[recipe.weapon]=true;s.evolved[recipe.weapon]=true;animationUntil=r.gameNow()+1400;
  if(!NEW_WEAPONS[recipe.weapon]){if(recipe.weapon==='magic')s.attackPower+=18;if(recipe.weapon==='satellite')s.satelliteLevel=Math.max(4,s.satelliteLevel);if(recipe.weapon==='laser')s.laserLevel=Math.max(4,s.laserLevel);if(recipe.weapon==='boomerang')s.boomerangLevel=Math.max(4,s.boomerangLevel);if(recipe.weapon==='chalk')s.chalkRainLevel=Math.max(4,s.chalkRainLevel);}
  r.showToast('✨ '+recipe.name);r.sfx('level');return recipe;
 }
 function passiveChange(id,level){
  if(id==='heart')return upgradeChange('체력 한도',s.maxHp,s.maxHp+12);
  if(id==='energy')return upgradeChange('정답으로 얻는 에너지',12+2*level,14+2*level);
  if(id==='magnet')return upgradeChange('보석을 줍는 거리',140+20*level,160+20*level,'칸');
  if(id==='luck')return upgradeChange('강한 공격이 나올 확률',6+4*level+(r.v3?.progress.data.upgrades.luck||0)*1.5,10+4*level+(r.v3?.progress.data.upgrades.luck||0)*1.5,'%',1);
  const [label,step]={
   power:['새 무기 추가 공격력',8],haste:['새 무기 공격 간격 줄이기',6],
   area:['새 무기 추가 공격 범위',8],armor:['부딪힐 때 피해 줄이기',6]
  }[id];
  return upgradeChange(label,step*level,step*(level+1),'%');
 }
 function upgrades(){
  const out=[],allWeapons={...LEGACY_WEAPONS,...NEW_WEAPONS};
  for(const [id,w] of Object.entries(NEW_WEAPONS)){
   if(!hasRoom(id))continue;
   const level=levels[id]||0;
   const changes=weaponUpgradeChanges(id,level,passives,!!evolved[id],breaks[id]||0);
   if(level<5)out.push({
    slot:id,emoji:w.icon,badge:level===0?'NEW':`Lv.${level}→${level+1}`,badgeKind:level===0?'new':'level',
    title:w.name+' '+(level+1)+'단계',desc:w.description,changes,
    tip:`5단계 + ${PASSIVES[EVOLUTIONS.find(x=>x.weapon===id).passive].name} 2단계 + 보물상자 = 진화`,
    apply(){gain(id);s.weaponLevel++;}
   });
   else out.push({
    slot:id,emoji:w.icon,badge:'한계 돌파',badgeKind:'break',title:w.name+' 더 강하게',
    desc:'5단계의 무기를 한 번 더 강화해요.',changes,
    apply(){breaks[id]=(breaks[id]||0)+1;s.weaponLevel++;}
   });
  }
  for(const [id,spec] of Object.entries(PASSIVES)){
   const level=passives[id]||0;
   if(level>=5||!level&&Object.keys(passives).length>=6)continue;
   const matches=EVOLUTIONS.filter(x=>x.passive===id);
   const owned=matches.find(x=>levels[x.weapon]>0&&!evolved[x.weapon]);
   const tip=owned?`⭐ 보유 중인 ${allWeapons[owned.weapon].name} 진화에 필요해요!`:
    `진화 재료: ${matches.slice(0,2).map(x=>allWeapons[x.weapon].name).join('·')}`;
   out.push({
    emoji:spec.icon,badge:level===0?'NEW':`Lv.${level}→${level+1}`,badgeKind:owned?'synergy':level===0?'new':'level',
    title:spec.name+' '+(level+1)+'단계',desc:spec.description,changes:[passiveChange(id,level)],tip,
    apply(){passives[id]=(passives[id]||0)+1;if(id==='power')s.attackPower+=3;if(id==='haste')s.fireRate=Math.max(150,s.fireRate*.94);if(id==='heart'){s.maxHp+=12;s.hp=Math.min(s.maxHp,s.hp+12);}if(id==='armor')s.shield=Math.min(8,s.shield+1);}
   });
  }
  return out;
 }
 function filterLegacy(options){return options.filter(o=>!o.slot||hasRoom(o.slot)).map(o=>({...o,apply(){if(o.slot&&!hasRoom(o.slot))return;if(o.slot)gain(o.slot);o.apply();}}));}
 function draw(now){const ctx=r.ctx;for(const fx of effects){if(!r.isNearScreen(fx.x,fx.y,fx.r))continue;ctx.save();ctx.globalAlpha=.4;ctx.strokeStyle=fx.color;ctx.fillStyle=fx.color;ctx.lineWidth=fx.style==='beam'?12:3;ctx.beginPath();const x=r.worldToScreenX(fx.x),y=r.worldToScreenY(fx.y);if(fx.style==='beam'){ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(fx.angle)*fx.r,y+Math.sin(fx.angle)*fx.r);}else{ctx.arc(x,y,fx.r,0,Math.PI*2);if(!r.v2.settings.reduced)ctx.fill();}ctx.stroke();ctx.restore();}
  if(now<animationUntil&&!r.v2.settings.reduced){ctx.strokeStyle='#f9d77b';ctx.lineWidth=6;ctx.beginPath();ctx.arc(r.worldToScreenX(p.x),r.worldToScreenY(p.y),40+(1400-(animationUntil-now))/12,0,Math.PI*2);ctx.stroke();}}
 // Saved runs keep owned weapons, passives and evolutions; on-screen effects start fresh.
 function save(){return structuredClone({levels,passives,evolved,times,breaks,unlocked,chests:[...chests]});}
 function load(d){levels={...d.levels};passives={...d.passives};evolved={...d.evolved};times={...d.times};breaks={...d.breaks};unlocked={...d.unlocked};chests=new Set(d.chests);effects=[];animationUntil=0;}
 return {start,tick,draw,gain,hit,chest,upgrades,filterLegacy,attack,save,load,get levels(){return levels;},get passives(){return passives;},get evolved(){return evolved;},get ultimates(){return unlocked;},get breaks(){return breaks;},get effects(){return effects;}};
}
