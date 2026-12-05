const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');

const root=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';
const phone={width:844,height:390};
const desktop={width:1366,height:768};
const settings={
 grade:3,domain:'all',unit:'all',level:1,auto:true,mode:'survival',gameMode:'survival',target:10,limit:0,
 character:'explorer',weapon:'storm',questionMode:'orbs',combat:'normal',map:'forest',pet:'fairy',muted:true
};
const openSettings=page=>page.locator('#homeSettings > summary').click();

async function createContext(browser,viewport=desktop){
 const mobile=viewport===phone;
 const context=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 await context.addInitScript(initial=>{
  const key='math-survival-2.settings';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(initial));
 },settings);
 return context;
}

async function ready(page,address=root){
 page.setDefaultTimeout(12000);
 const url=new URL(address);url.searchParams.set('qa','1');
 await page.goto(url.href);
 await page.waitForFunction(()=>window.__game);
}

async function rightAnswer(page,touch=false){
 const index=await page.evaluate(()=>__game.state.problem.options.findIndex(value=>__game.v2.isCorrect(value,__game.state.problem.answer)));
 assert(index>=0);
 const answer=page.locator('#answerAccess button').nth(index);
 const next=page.locator('#continueQuestion');
 if(touch){await answer.tap();await next.tap();}
 else{await answer.click();await next.click();}
}

async function growthAcrossTabs(browser,watch){
 const context=await createContext(browser);
 try{
  const tabs=await Promise.all([context.newPage(),context.newPage(),context.newPage()]);
  for(const page of tabs)watch(page);
  await Promise.all(tabs.map(page=>ready(page)));
  for(const [index,page] of tabs.slice(0,2).entries()){
   await page.bringToFront();
   await page.locator('#studentNo').fill(String([7,12][index]));
   await page.locator('#studentNo').press('Tab');
   await openSettings(page);
   await page.selectOption('#mode','explore');
   await page.fill('#target','1');
   await page.locator('#startBtn').click();
   await rightAnswer(page);
   assert.match(await page.locator('#resultTitle').innerText(),/목표 문항 완료/);
   assert.match(await page.locator('.rewardBanner').innerText(),index===0?/\+13G/:/\+3G/);
  }
  const stale=tabs[2];
  await stale.bringToFront();
  await openSettings(stale);
  await stale.locator('#musicVolume').press('ArrowLeft');
  await stale.reload();
  await stale.waitForFunction(()=>window.__game);
  const saved=await stale.evaluate(()=>{
   const {data}=__game.v3.progress;
   const learning=__game.v2.store.data.records.map(row=>[row.studentNo,row.answers.length]).sort((a,b)=>a[0]-b[0]);
   return {history:data.history.length,settled:new Set(data.settled).size,coins:data.coins,correct:data.stats.correct,music:data.audio.music,learning};
  });
  assert.deepEqual(saved,{history:2,settled:2,coins:16,correct:2,music:.55,learning:[[7,1],[12,1]]});
 }finally{await context.close();}
}

async function assignments(browser,watch){
 const context=await createContext(browser,phone),page=await context.newPage();
 watch(page);
 try{
  await ready(page);
  await page.locator('#startBtn').tap();
  const ordinary=await page.evaluate(()=>__game.v3.runId);
  await page.locator('#pauseBtn').tap();
  await page.locator('#saveExitBtn').tap();
  await page.locator('#continueBtn').waitFor();

  await openSettings(page);
  await page.locator('#gradeCards [data-grade="5"]').tap();
  await page.selectOption('#mode','explore');
  await page.selectOption('#domain','number');
  await page.selectOption('#unit','g5-frac');
  await page.fill('#target','2');
  await page.locator('#homeExtras > summary').tap();
  await page.locator('#teacherTools > summary').tap();
  await page.locator('#createTask').tap();
  const first=await page.inputValue('#taskURL');
  await page.locator('#createTask').tap();
  const second=await page.inputValue('#taskURL');
  assert.notEqual(first,second);

  await ready(page,first);
  assert(await page.locator('#continueBtn').isHidden());
  assert.match(await page.locator('#startBtn').innerText(),/과제 시작/);
  await page.locator('#startBtn').tap();
  assert(await page.locator('#newAdventureDialog').isHidden());
  const lesson=await page.evaluate(()=>({id:__game.v3.runId,grade:__game.v2.config.grade,unit:__game.state.problem.unit,mode:__game.state.mode}));
  assert.deepEqual({grade:lesson.grade,unit:lesson.unit,mode:lesson.mode},{grade:5,unit:'g5-frac',mode:'explore'});
  await rightAnswer(page,true);
  await page.locator('#pauseBtn').tap();
  await page.locator('#saveExitBtn').tap();
  await page.reload();
  await page.waitForFunction(()=>window.__game);
  assert.match(await page.locator('#continueBtn').innerText(),/과제 이어하기/);
  await page.locator('#continueBtn').tap();
  assert.deepEqual(await page.evaluate(()=>[__game.v3.runId,__game.v2.answers.length]),[lesson.id,1]);

  await ready(page,second);
  assert(await page.locator('#continueBtn').isHidden());
  assert.match(await page.locator('#startBtn').innerText(),/과제 시작/);
  await page.locator('.assignmentHome').tap();
  await page.waitForFunction(()=>window.__game&&!new URL(location.href).searchParams.has('task'));
  assert.equal(await page.inputValue('#grade'),'3');
  await page.locator('#continueBtn').tap();
  assert.deepEqual(await page.evaluate(()=>[__game.v3.runId,__game.state.mode]),[ordinary,'survival']);
 }finally{await context.close();}
}

async function markersAndWaypoint(browser,watch){
 const context=await createContext(browser,phone),page=await context.newPage();
 watch(page);
 try{
  await ready(page);
  await page.locator('#startBtn').tap();
  await page.waitForFunction(()=>__game.v3.world.guide()?.places.length>0&&!document.getElementById('mapPlacesBtn').hidden);
  const labels=await page.evaluate(()=>{
   const r=__game,s=r.state,ctx=r.ctx;
   const {x,y}=r.player,orbs=r.answerOrbs,treasure=r.v3.content.events.find(event=>event.type==='treasure'&&!event.fixed);
   // Force the two pointers to the same edge position while using the real renderer.
   const offscreen={x:s.cameraX-70,y:s.cameraY+r.canvas.height*.65};
   const position={x:treasure.x,y:treasure.y};
   const fill=ctx.fillText,labels=[];
   r.answerOrbs=[{...orbs[0],...offscreen,value:'3초'}];Object.assign(treasure,offscreen);
   ctx.fillText=function(text,tx,ty,maxWidth){
    if(text==='3초'||text==='🎁 보물'){
     const half=Math.min(maxWidth??Infinity,ctx.measureText(text).width)/2;
     labels.push({text,left:tx-half,right:tx+half,top:ty-8,bottom:ty+8});
    }
    return fill.apply(this,arguments);
   };
   try{r.draw();}
   finally{ctx.fillText=fill;r.answerOrbs=orbs;Object.assign(treasure,position);Object.assign(r.player,{x,y});}
   return labels;
  });
  const answer=labels.at(-1),treasures=labels.filter(label=>label.text==='🎁 보물');
  assert.equal(answer?.text,'3초');
  assert(treasures.length>0);
  for(const label of treasures)assert(label.right<=answer.left||answer.right<=label.left||label.bottom<=answer.top||answer.bottom<=label.top);

  await page.locator('#mapPlacesBtn').tap();
  const place=page.locator('#discoveredPlaces button').first();
  const id=await place.getAttribute('data-waypoint');
  assert.match(await place.innerText(),/쪽 · 약 \d+칸/);
  await place.tap();
  assert.equal(await place.getAttribute('aria-pressed'),'true');
  const before=await page.evaluate(()=>__game.v3.world.waypoint().distance);
  await page.locator('#resumePlay').tap();
  await page.keyboard.down('d');
  await page.waitForFunction(distance=>__game.v3.world.waypoint()?.distance<distance-10,before);
  await page.keyboard.up('d');
  await page.locator('#pauseBtn').tap();
  await page.reload();await page.waitForFunction(()=>window.__game);
  await page.locator('#continueBtn').tap();
  const resumed=await page.evaluate(()=>__game.v3.world.waypoint());
  assert.equal(resumed.id,id);
  assert(resumed.distance<before-10);
  const nearLabel=await page.evaluate(()=>{
   const game=__game,point=game.v3.world.waypoint(),ctx=game.ctx,fillText=ctx.fillText,labels=[];
   game.player.x=point.x-90;game.player.y=point.y+24;game.updateCamera();
   ctx.fillText=function(text,...args){if(String(text).startsWith('📍'))labels.push(String(text));return fillText.call(this,text,...args);};
   try{game.draw();}finally{ctx.fillText=fillText;}
   return {visible:game.isNearScreen(point.x,point.y,0),name:point.name,labels};
  });
  assert(nearLabel.visible);
  assert(nearLabel.labels.some(label=>label.includes(nearLabel.name)&&label.includes('보물방')&&label.includes('약 90칸')),JSON.stringify(nearLabel));
  await page.evaluate(()=>{const game=__game,point=game.v3.world.waypoint();game.player.x=point.x;game.player.y=point.y;game.updateCamera();});
  await page.waitForFunction(()=>!__game.v3.world.waypoint());
 }finally{await context.close();}
}

async function mutedMusic(browser,watch){
 const context=await createContext(browser,phone),page=await context.newPage();
 const requests=[];watch(page);
 page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/math-survival-bgm.mp3'))requests.push(request.url());});
 try{
  await ready(page);
  await page.locator('#startBtn').tap();
  await page.waitForFunction(()=>__game.clock>150);
  assert.deepEqual(await page.evaluate(()=>[__game.muted,__game.audioReady]),[true,false]);
  assert.equal(requests.length,0);
  await page.locator('#pauseBtn').tap();
  await page.locator('#playSound').tap();
  assert.match(await page.locator('#playSound').innerText(),/소리 끄기/);
  if(!await page.evaluate(()=>!!(window.AudioContext||window.webkitAudioContext))){
   assert.deepEqual(await page.evaluate(()=>[__game.muted,__game.audioReady]),[false,false]);
   assert.equal(requests.length,0);
   console.log('Web Audio unavailable in this browser; checked the mute control and no network fetch.');
   return;
  }
  await page.waitForFunction(()=>__game.musicTimer?.status==='playing');
  assert.equal(requests.length,1);
  await page.evaluate(()=>window.audioSource=__game.musicTimer.source);
  await page.locator('#playSound').tap();
  assert.equal(await page.evaluate(()=>__game.masterGain.gain.value),0);
  await page.locator('#playSound').tap();
  assert(await page.evaluate(()=>!__game.muted&&__game.musicTimer.source===audioSource));
  assert.equal(requests.length,1);
 }finally{await context.close();}
}

async function upgradeNumbers(browser,watch){
 const context=await createContext(browser),page=await context.newPage();
 watch(page);
 try{
  await ready(page);
  await page.locator('#startBtn').click();
  await page.evaluate(()=>{
   __game.state.levelUpQueue=1;
   __game.openLevelUpPanel(['캐릭터 성장','숫자 폭풍 2단계','구슬 주판 1단계']);
  });
  const cards=page.locator('.upgradeBtn');
  assert.match(await cards.nth(0).innerText(),/체력 한도 140 → 155/);
  assert.match(await cards.nth(1).innerText(),/구슬 수 8개 → 10개/);
  assert.match(await cards.nth(1).innerText(),/한 번 피해 20 → 25/);
  assert.match(await cards.nth(2).innerText(),/구슬 수 0개 → 2개/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>__game.state.newWeapons.storm),2);
  assert(await cards.first().isHidden());
 }finally{await context.close();}
}

(async()=>{
 for(const engine of (process.env.ENGINES||'chromium').split(',')){
  const browser=await {chromium,webkit}[engine].launch(),errors=[];
  const watch=page=>page.on('pageerror',error=>errors.push(error.message));
  try{
   for(const check of [growthAcrossTabs,assignments,markersAndWaypoint,mutedMusic,upgradeNumbers]){
    await check(browser,watch);
    console.log(`PASS ${engine} ${check.name}`);
   }
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
