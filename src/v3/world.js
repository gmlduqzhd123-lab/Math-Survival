// Original vector landscapes. Roads and landmark plazas stay walkable; obstacles come from terrain.js.
import {makeObstacles,obstacleGrid,blocked as blockedAt,constrain as constrainIn,drawObstacle,decorateTile} from './terrain.js';
import {MAP_EVENTS} from './content-data.js';
export const WORLD_SIZE={width:7200,height:5400};
export const MAP_MARKERS={
 treasure:{symbol:'■',color:'#ffe08b',name:MAP_EVENTS.treasure.name},
 merchant:{symbol:'▲',color:'#a7fff0',name:'상인'},
 altar:{symbol:'✚',color:'#ffc0df',name:MAP_EVENTS.altar.name},
 secret:{symbol:'◆',color:'#dec4ff',name:MAP_EVENTS.secret.name}
};
const compass=['동쪽','남동쪽','남쪽','남서쪽','서쪽','북서쪽','북쪽','북동쪽'];
export const distanceText=distance=>distance<10?'10칸 이내':'약 '+Math.round(distance/10)*10+'칸';
const THEMES={
 forest:{names:['이끼 유적','반딧불 숲','달빛 연못','버섯 마을','세계수 광장','바람 언덕','숨은 보물숲','나무 정령터','별빛 계곡'],colors:['#264837','#183f36','#254c48','#385139','#203f30','#41523b','#294936','#234739','#304f48'],landmarks:['ruin','tree','arch','camp','tree','tower','ruin','tree','arch'],stone:'#a7c6a1',light:'#f6db89'},
 desert:{names:['모래 유적','황금 사구','오아시스','카라반 쉼터','태양 신전','바람 협곡','숨은 황금터','수정 사막','고대 성문'],colors:['#68462b','#75532f','#47655b','#695236','#755733','#5c4236','#735b39','#594f4c','#624632'],landmarks:['ruin','tower','tree','camp','ruin','arch','ruin','crystal','arch'],stone:'#e6be84',light:'#ffde80'},
 library:{names:['잊힌 서고','별자리 정원','달빛 회랑','책방 쉼터','지혜의 탑','마법 회랑','비밀 서재','수정 열람실','별의 성문'],colors:['#343454','#252d51','#383d65','#3d3654','#282e50','#434367','#363155','#303c68','#343a61'],landmarks:['ruin','crystal','arch','camp','tower','arch','ruin','crystal','arch'],stone:'#adb9e2',light:'#ffe3a0'},
 ocean:{names:['조개 유적','산호 숲','물결 다리','항해자 쉼터','바다의 성','푸른 동굴','숨은 진주터','빛나는 산호','해저 성문'],colors:['#285962','#1c4a5c','#306772','#375c67','#204a5c','#285565','#2c6270','#244e66','#305b6c'],landmarks:['ruin','crystal','arch','camp','tower','arch','ruin','crystal','arch'],stone:'#9ccfcd',light:'#c8f2d5'},
 clockwork:{names:['오래된 공방','톱니 정원','시간의 다리','발명가 쉼터','거대 시계탑','태엽 광장','비밀 금고','수정 공방','시간의 성문'],colors:['#4c394d','#473343','#62505b','#57454b','#443349','#5b445b','#50424c','#4a405c','#574253'],landmarks:['ruin','crystal','arch','camp','tower','ruin','ruin','crystal','arch'],stone:'#d0b592',light:'#ffdc92'},
 sky:{names:['구름 유적','무지개 정원','하늘 다리','여행자 쉼터','천상의 탑','바람 광장','숨은 별의 터','별빛 수정원','하늘 성문'],colors:['#3a596d','#405f78','#506d83','#476872','#345368','#526880','#435d78','#405677','#4c677e'],landmarks:['ruin','tree','arch','camp','tower','arch','ruin','crystal','arch'],stone:'#c9e5dd',light:'#ffe9aa'}
};
export function worldLayout(key){const t=THEMES[key];if(!t)return null;const regions=t.names.map((name,i)=>({id:i,name,color:t.colors[i],kind:t.landmarks[i],x:i%3*2400,y:Math.floor(i/3)*1800,w:2400,h:1800,cx:i%3*2400+1200,cy:Math.floor(i/3)*1800+900}));const roads=[];for(const z of regions){if(z.id%3<2)roads.push([z.cx,z.cy,z.cx+2400,z.cy]);if(z.id<6)roads.push([z.cx,z.cy,z.cx,z.cy+1800]);}
 const types=['altar','secret','treasure','merchant','treasure','altar','treasure','merchant','secret'];
 const sites=regions.map(z=>({id:`world-${key}-${z.id}`,type:types[z.id],x:z.cx+320,y:z.cy+180,r:32,used:false,fixed:true,region:z.id,...(types[z.id]==='secret'?{destination:{x:regions[6].cx+320,y:regions[6].cy+180}}:{})}));
 return {key,...WORLD_SIZE,regions,roads,sites,obstacles:makeObstacles(key,WORLD_SIZE,regions,roads,sites),stone:t.stone,light:t.light};
}
export function regionAt(layout,x,y){return layout?.regions[Math.min(2,Math.max(0,Math.floor(y/1800)))*3+Math.min(2,Math.max(0,Math.floor(x/2400)))];}
export function visibleChunks(x,y,w,h,side=300){const chunks=[];for(let cy=Math.max(0,Math.floor(y/side));cy<=Math.min(Math.ceil(WORLD_SIZE.height/side)-1,Math.floor((y+h)/side));cy++)for(let cx=Math.max(0,Math.floor(x/side));cx<=Math.min(Math.ceil(WORLD_SIZE.width/side)-1,Math.floor((x+w)/side));cx++)chunks.push([cx,cy]);return chunks;}
function random(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function landmark(z,l){const image=document.createElement('canvas');image.width=760;image.height=600;const c=image.getContext('2d');c.translate(380,300);c.lineJoin='round';c.lineCap='round';ellipse(c,0,160,285,72,'rgba(0,0,0,.22)');
 // Layered paving, steps and carved ornaments add scale without frame-time effects.
 ellipse(c,0,170,255,55,'#536b63');ellipse(c,0,157,247,51,l.stone);ellipse(c,0,157,222,43,z.color);
 c.strokeStyle=l.stone;c.lineWidth=3;for(let i=0;i<18;i++){const a=i*Math.PI/9;c.beginPath();c.moveTo(Math.cos(a)*220,157+Math.sin(a)*41);c.lineTo(Math.cos(a)*247,157+Math.sin(a)*51);c.stroke();}
 for(let i=0;i<3;i++){c.fillStyle=i%2?l.stone:'#647d75';c.fillRect(-88-i*12,192+i*11,176+i*24,10);}
 c.strokeStyle=l.stone;c.lineWidth=12;
 if(z.kind==='tree'){c.fillStyle='#78614c';c.beginPath();c.moveTo(-62,170);c.lineTo(-44,-80);c.lineTo(42,-80);c.lineTo(75,170);c.closePath();c.fill();for(let i=0;i<5;i++)ellipse(c,(i-2)*72,-100-Math.sin(i)*70,130,105,i%2?'#5e976f':'#397a61');c.strokeStyle='#b2d68a';c.lineWidth=4;for(let i=0;i<7;i++)ellipse(c,(i-3)*39,-140+(i%3)*38,7,10,l.light);}
 else if(z.kind==='tower'){c.fillStyle=l.stone;c.fillRect(-92,-150,184,315);c.fillStyle='#536571';c.fillRect(-67,-140,134,280);c.fillStyle=l.stone;for(let y=-150;y<180;y+=72)c.fillRect(-112,y,224,15);c.beginPath();c.moveTo(-135,-150);c.lineTo(0,-270);c.lineTo(135,-150);c.closePath();c.fill();ellipse(c,0,-60,55,55,l.light);c.strokeStyle='#605e72';c.lineWidth=6;c.beginPath();c.moveTo(0,-99);c.lineTo(0,-60);c.lineTo(28,-42);c.stroke();c.fillStyle='#162e3b';c.fillRect(-32,75,64,88);}
 else if(z.kind==='crystal'){for(let i=0;i<5;i++){const x=(i-2)*66,h=170+(i%3)*62;c.fillStyle=i%2?l.stone:l.light;c.beginPath();c.moveTo(x-37,155);c.lineTo(x-35,155-h);c.lineTo(x,110-h);c.lineTo(x+35,155-h);c.lineTo(x+37,155);c.closePath();c.fill();c.fillStyle='rgba(255,255,255,.28)';c.fillRect(x-18,165-h,12,h-35);}}
 else if(z.kind==='camp'){c.fillStyle=l.stone;c.fillRect(-195,70,390,110);for(let i=-1;i<=1;i++){c.fillStyle=i%2?'#deb47b':'#7baa9e';c.beginPath();c.moveTo(i*132-66,70);c.lineTo(i*132,-130);c.lineTo(i*132+66,70);c.fill();}c.fillStyle='#433f44';c.fillRect(-28,92,56,88);ellipse(c,0,205,40,15,l.light);}
 else {c.fillStyle=l.stone;for(const x of [-215,155]){c.fillRect(x,-105,60,285);c.fillRect(x-15,-130,90,25);c.fillRect(x-15,165,90,20);}if(z.kind==='arch'){c.lineWidth=60;c.beginPath();c.arc(0,-60,185,Math.PI,0);c.stroke();c.lineWidth=8;c.strokeStyle=l.light;c.beginPath();c.arc(0,-60,185,Math.PI,0);c.stroke();}else{c.fillRect(-165,-120,330,35);for(let i=0;i<4;i++){c.fillStyle=i%2?l.light:l.stone;c.fillRect(-145+i*78,105+(i%2)*30,63,35);}}}
 c.strokeStyle=l.light;c.lineWidth=3;for(const x of [-215,215]){c.beginPath();c.moveTo(x,108);c.lineTo(x+12,121);c.lineTo(x,134);c.lineTo(x-12,121);c.closePath();c.stroke();}
 c.fillStyle=l.light;c.font='15px Jua, sans-serif';c.textAlign='center';c.fillText(z.name,0,253);
 return image;
}
export function createWorld(r){let layout=null,grid=new Map(),key='',visited=new Set(),current=-1,waypointId=null;let side=300,quality=null;const chunks=new Map(),art=new Map();
 function active(){return !!layout&&r.state.worldW===WORLD_SIZE.width&&r.state.worldH===WORLD_SIZE.height&&!r.v3?.dungeon.active;}
 function sync(){const next=r.state.currentMapKey;if(next!==key){key=next;layout=worldLayout(key);grid=obstacleGrid(layout?.obstacles||[]);chunks.clear();art.clear();visited.clear();current=-1;waypointId=null;}return active();}
 function start(){key='';visited=new Set();sync();}
 function tick(){if(!sync())return;const z=regionAt(layout,r.player.x,r.player.y);if(current!==z.id){current=z.id;if(!visited.has(z.id)){visited.add(z.id);r.showToast('🧭 '+z.name+' · 발견 '+visited.size+'/9');}}}
 function tile(cx,cy){const id=cx+','+cy;if(chunks.has(id))return chunks.get(id);const image=document.createElement('canvas');image.width=image.height=300;const c=image.getContext('2d'),rand=random(cx*7919+cy*104729+key.length*17),z=regionAt(layout,cx*side,cy*side);c.fillStyle=z.color;c.fillRect(0,0,300,300);for(const region of layout.regions){const left=Math.max(cx*side,region.x),top=Math.max(cy*side,region.y),right=Math.min((cx+1)*side,region.x+region.w),bottom=Math.min((cy+1)*side,region.y+region.h);if(right>left&&bottom>top){c.fillStyle=region.color;c.fillRect((left-cx*side)*300/side,(top-cy*side)*300/side,(right-left)*300/side,(bottom-top)*300/side);}}const count=r.v2.settings.low?12:25;for(let i=0;i<count;i++){const x=rand()*300,y=rand()*300,rad=8+rand()*20;c.globalAlpha=.08+rand()*.12;ellipse(c,x,y,rad,rad*.45,layout.stone);c.strokeStyle=layout.stone;c.lineWidth=2;c.beginPath();c.moveTo(x,y);c.lineTo(x-6,y-12);c.moveTo(x,y);c.lineTo(x+6,y-16);c.stroke();}c.globalAlpha=1;decorateTile(c,key,rand,300/side,r.v2.settings.low);chunks.set(id,image);if(chunks.size>40)chunks.delete(chunks.keys().next().value);return image;}
 function draw(){if(!sync())return false;const c=r.ctx,s=r.state;const nextSide=[300,600,1200].find(size=>visibleChunks(s.cameraX,s.cameraY,r.canvas.width,r.canvas.height,size).length<=40)||1200;if(nextSide!==side||quality!==r.v2.settings.low){side=nextSide;quality=r.v2.settings.low;chunks.clear();}c.save();for(const [x,y] of visibleChunks(s.cameraX,s.cameraY,r.canvas.width,r.canvas.height,side))c.drawImage(tile(x,y),x*side-s.cameraX,y*side-s.cameraY,side,side);
 for(const road of layout.roads){if(Math.max(road[0],road[2])+140<s.cameraX||Math.min(road[0],road[2])-140>s.cameraX+r.canvas.width||Math.max(road[1],road[3])+140<s.cameraY||Math.min(road[1],road[3])-140>s.cameraY+r.canvas.height)continue;for(const [width,color] of [[180,'rgba(0,0,0,.12)'],[146,'rgba(233,220,175,.10)'],[3,'rgba(255,242,197,.18)']]){c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.moveTo(road[0]-s.cameraX,road[1]-s.cameraY);c.lineTo(road[2]-s.cameraX,road[3]-s.cameraY);c.stroke();}}
 for(const o of layout.obstacles)if(r.isNearScreen(o.x,o.y,o.r+90))drawObstacle(c,o,o.x-s.cameraX,o.y-s.cameraY,layout,r.v2.settings.reduced?0:r.gameNow());
 for(const z of layout.regions){if(!r.isNearScreen(z.cx,z.cy,440))continue;if(!art.has(z.id))art.set(z.id,landmark(z,layout));if(art.size>4){const oldest=art.keys().next().value;if(oldest!==z.id)art.delete(oldest);}c.drawImage(art.get(z.id),z.cx-s.cameraX-380,z.cy-s.cameraY-300);}
 c.strokeStyle='rgba(255,255,255,.28)';c.lineWidth=6;c.strokeRect(-s.cameraX,-s.cameraY,s.worldW,s.worldH);const z=regionAt(layout,r.player.x,r.player.y);c.font='16px Jua, sans-serif';c.textAlign='left';const text='🧭 '+z.name+' · '+visited.size+'/9';c.fillStyle='rgba(15,30,39,.88)';const labelW=Math.min(r.canvas.width-24,c.measureText(text).width+24),labelY=r.viewport.top?r.viewport.top+8:12+labelW+8<=r.canvas.width/2-30?12:68;r.areaLabelBox={y:labelY,w:labelW};c.fillRect(12,labelY,labelW,34);c.fillStyle='#fff6d9';c.fillText(text,24,labelY+23);c.restore();return true;}
 function minimap(x,y,w,h){if(!sync())return;const c=r.ctx;for(const z of layout.regions){c.fillStyle=visited.has(z.id)?z.color:'#283842';c.fillRect(x+z.x/layout.width*w,y+z.y/layout.height*h,w/3,h/3);}c.strokeStyle='#b9d6c0';c.lineWidth=1;for(const road of layout.roads){c.beginPath();c.moveTo(x+road[0]/layout.width*w,y+road[1]/layout.height*h);c.lineTo(x+road[2]/layout.width*w,y+road[3]/layout.height*h);c.stroke();}for(const o of layout.obstacles){if(o.kind!=='pond'||!visited.has(o.region))continue;c.fillStyle='#6fb6d6';c.beginPath();c.arc(x+o.x/layout.width*w,y+o.y/layout.height*h,Math.max(1.5,o.r/layout.width*w),0,Math.PI*2);c.fill();}
  c.save();c.font=`bold ${w>=120?16:13}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;c.strokeStyle='#172438';
  for(const site of layout.sites){
   if(site.used||!visited.has(site.region))continue;
   const {symbol,color}=MAP_MARKERS[site.type],sx=x+site.x/layout.width*w,sy=y+site.y/layout.height*h;
   if(site.id===waypointId){
    c.beginPath();c.arc(sx,sy,10,0,Math.PI*2);c.strokeStyle='#fff5aa';c.lineWidth=2;c.stroke();
    c.strokeStyle='#172438';c.lineWidth=3;
   }
   c.fillStyle=color;c.strokeText(symbol,sx,sy);c.fillText(symbol,sx,sy);
  }
  c.restore();
 }
 function placeInfo(site){
  const dx=site.x-r.player.x,dy=site.y-r.player.y,distance=Math.hypot(dx,dy);
  const direction=distance<80?'바로 근처':compass[(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8];
  return {...site,name:layout.regions[site.region].name,direction,distance};
 }
 function waypoint(){
  if(!active()||!waypointId)return null;
  const site=layout.sites.find(site=>site.id===waypointId&&!site.used&&visited.has(site.region));
  return site?placeInfo(site):null;
 }
 function toggleWaypoint(id){
  if(!sync()||!layout.sites.some(site=>site.id===id&&!site.used&&visited.has(site.region)))return false;
  waypointId=waypointId===id?null:id;
  return true;
 }
 function guide(){
  if(!sync())return null;
  const places=layout.sites.filter(site=>visited.has(site.region)).map(placeInfo).sort((a,b)=>Number(a.used)-Number(b.used)||a.distance-b.distance);
  return {current:regionAt(layout,r.player.x,r.player.y).name,places,waypointId:waypoint()?.id??null};
 }
 function save(){return {visited:[...visited],used:active()?layout.sites.filter(x=>x.used).map(x=>x.id):[],waypointId:waypoint()?.id??null};}
 function load(d){key='';sync();visited=new Set(d.visited);current=-1;if(active())for(const site of layout.sites)site.used=d.used.includes(site.id);waypointId=typeof d.waypointId==='string'?d.waypointId:null;}
 // Obstacles only exist on the overworld; dungeons and older fixed maps are unaffected.
 function blocked(x,y,pad=0){return active()&&blockedAt(grid,x,y,pad);}
 function constrain(e,target){return active()&&constrainIn(grid,e,target);}
 return {start,tick,draw,minimap,guide,waypoint,toggleWaypoint,sync,save,load,blocked,constrain,get active(){return active();},get layout(){return layout;},get sites(){return active()?layout.sites:[];},get visited(){return visited;},get cacheSize(){return {chunks:chunks.size,landmarks:art.size};}};
}
