const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const url=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';
const out=process.env.CONTROLS_OUT||'test-results/controls-layout';
const profiles=[['small-phone',320,568],['phone',390,844],['landscape',844,390],['tablet',768,1024]];
const results=[];fs.mkdirSync(out,{recursive:true});
const closeEnough=(actual,expected,message)=>assert(Math.abs(actual-expected)<1.5,`${message}: ${actual} vs ${expected}`);

async function boot(page){await page.goto(url+'?qa=1');await page.waitForFunction(()=>window.__game);}
async function openSettings(page){
 if(!await page.locator('#playMenu').isVisible())await page.locator('#pauseBtn').tap();
 if(!await page.locator('#playPreferences').evaluate(e=>e.open))await page.locator('#playPreferences > summary').tap();
}
async function choose(page,hand,size,lift){
 await page.selectOption('#menuControlHand',hand);await page.selectOption('#menuControlSize',size);
 const slider=page.locator('#menuControlLift');await slider.focus();await slider.press('Home');
 for(let i=0;i<lift/8;i++)await slider.press('ArrowRight');
 for(const prefix of ['homeControl','menuControl']){
  assert.equal(await page.inputValue('#'+prefix+'Hand'),hand);
  assert.equal(await page.inputValue('#'+prefix+'Size'),size);
  assert.equal(await page.inputValue('#'+prefix+'Lift'),String(lift));
 }
}
async function isolate(page){
 await page.evaluate(()=>{const r=__game;r.items=[];r.enemies=[];r.expDrops=[];r.answerOrbs=[];
  r.state.quizActive=false;r.state.lastQuiz=1e12;r.state.mission=null;r.player.dashCooldown=0;
  r.state.hp=r.state.maxHp;r.v2.playUI.sync();});
}
async function geometry(page,hand,size,lift){
 const m=await page.evaluate(()=>{
  const box=id=>document.getElementById(id).getBoundingClientRect().toJSON();
  return {field:box('playfield'),joy:box('joystickZone'),dash:box('dashBtn'),skill:box('skillBtn'),
   width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,
   scrollHeight:document.documentElement.scrollHeight,landscape:matchMedia('(orientation:landscape) and (max-height:550px)').matches,
   hand:document.body.dataset.moveHand,borderBottom:parseFloat(getComputedStyle(document.getElementById('playfield')).borderBottomWidth),
   lift:parseFloat(document.getElementById('playfield').style.getPropertyValue('--control-lift'))};
 });
 assert.equal(m.hand,hand);assert(m.scrollWidth<=m.width+1&&m.scrollHeight<=m.height+1,'page overflow');
 const expected=Math.max(44,Math.min((m.landscape?96:110)+({small:-20,normal:0,large:24}[size]),(m.field.width-32)/2,m.field.height-24));
 closeEnough(m.joy.width,expected,'joystick diameter');closeEnough(m.dash.width,expected,'dash diameter');
 closeEnough(m.joy.height,expected,'joystick height');closeEnough(m.dash.height,expected,'dash height');
 closeEnough(m.lift,Math.max(0,Math.min(lift,m.field.height-expected-16)),'bounded offset');
 for(const button of [m.joy,m.dash]){
  assert(button.width>=44&&button.height>=44,'small touch target');
  const bounds=m.landscape?{left:0,right:m.width,top:0,bottom:m.height}:m.field;
  assert(button.left>=bounds.left&&button.right<=bounds.right&&button.top>=bounds.top&&button.bottom<=bounds.bottom,'control outside viewport/field');
  closeEnough(bounds.bottom-button.bottom,(m.landscape?14:8+m.borderBottom)+m.lift,'control bottom offset');
 }
 assert(hand==='left'?m.joy.right<m.dash.left:m.dash.right<m.joy.left,'hand positions did not swap');
 if(m.skill.width>0)assert((m.skill.left>=Math.min(m.joy.right,m.dash.right)-1)&&(m.skill.right<=Math.max(m.joy.left,m.dash.left)+1),'skill overlaps side buttons');
 return m;
}
async function moveAndDash(context,page,engine){
 await isolate(page);const joy=await page.locator('#joystickZone').boundingBox(),dash=await page.locator('#dashBtn').boundingBox();
 const x=joy.x+joy.width/2,y=joy.y+joy.height/2,before=await page.evaluate(()=>__game.player.x);
 await page.evaluate(()=>{window.controlPointerEvidence=[];for(const id of ['joystickZone','dashBtn'])document.getElementById(id).addEventListener('pointerdown',e=>controlPointerEvidence.push({id,trusted:e.isTrusted,type:e.pointerType}),{once:true});});
 if(engine==='chromium'){
  const c=await context.newCDPSession(page),a={id:1,x,y},d={id:2,x:dash.x+dash.width/2,y:dash.y+dash.height/2};
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
  a.x+=20;await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[a]});
  await page.waitForFunction(b=>__game.player.x>b,before);
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,d]});
  await page.waitForFunction(()=>__game.player.dashCooldown>0);
  await c.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await c.detach();
 }else{
  // Playwright WebKit offers trusted taps, but no continuous touch-drag API.
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+20,y);
  await page.waitForFunction(b=>__game.player.x>b,before);await page.mouse.up();await page.locator('#dashBtn').tap();
  await page.waitForFunction(()=>__game.player.dashCooldown>0);
 }
 assert(await page.evaluate(()=>!__game.isJoystickActive&&!__game.keys[' ']));
 const events=await page.evaluate(()=>controlPointerEvidence);assert.equal(events.length,2);assert(events.every(e=>e.trusted));
 if(engine==='chromium')assert(events.every(e=>e.type==='touch'));
 return engine==='chromium'?'trusted two-finger touch move/dash/cancel':'trusted pointer drag and touch dash; continuous touch drag not claimed';
}
async function rotateHeld(context,page,engine,width,height){
 await isolate(page);const b=await page.locator('#joystickZone').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
 let c;if(engine==='chromium'){
  c=await context.newCDPSession(page);await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
 }else{await page.mouse.move(x,y);await page.mouse.down();}
 assert(await page.evaluate(()=>__game.isJoystickActive));
 await page.setViewportSize({width:height,height:width});await page.waitForFunction(()=>!__game.isJoystickActive);
 assert(await page.evaluate(()=>__game.joystickDelta.x===0&&__game.joystickDelta.y===0&&Object.values(__game.keys).every(x=>!x)));
 if(c){await c.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await c.detach();}else await page.mouse.up();
 await page.waitForTimeout(120);await geometry(page,'right','large',48);
}

(async()=>{
 for(const engine of (process.env.ENGINES||'chromium,webkit').split(',')){
  const browser=await(engine==='webkit'?webkit:chromium).launch({headless:true});
  try{
   for(const [name,width,height] of profiles){
    const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true}),page=await context.newPage(),errors=[],cases=[];
    page.on('pageerror',e=>errors.push(e.message));
    try{
     await boot(page);await page.locator('#startBtn').tap();await openSettings(page);
     for(const hand of ['left','right'])for(const [size,lift] of [['small',0],['normal',24],['large',48]]){
      await choose(page,hand,size,lift);await page.locator('#resumePlay').tap();await isolate(page);await page.waitForTimeout(90);
      const measured=await geometry(page,hand,size,lift),input=size==='large'?await moveAndDash(context,page,engine):null;
      cases.push({hand,size,lift,diameter:measured.joy.width,input});await openSettings(page);
     }
     await page.locator('#resumePlay').tap();await rotateHeld(context,page,engine,width,height);
     await page.screenshot({path:path.join(out,`${engine}-${name}-rotated.png`)});
     const runId=await page.evaluate(()=>__game.v3.runId);
     await page.reload();await page.waitForFunction(()=>window.__game);
     assert.deepEqual(await page.evaluate(()=>__game.v2.playUI.controls.preferences),{hand:'right',size:'large',lift:48,mode:'fixed'});
     await page.locator('#continueBtn').tap();await page.waitForTimeout(90);await geometry(page,'right','large',48);
     assert.equal(await page.evaluate(()=>__game.v3.runId),runId);
     await openSettings(page);await page.locator('#playPreferences [data-reset]').tap();
     assert.deepEqual(await page.evaluate(()=>__game.v2.playUI.controls.preferences),{hand:'left',size:'normal',lift:0,mode:'fixed'});
     await page.locator('#resumePlay').tap();await page.waitForTimeout(90);await geometry(page,'left','normal',0);
     assert.deepEqual(errors,[]);results.push({engine,name,pass:true,cases,persistence:true,reset:true,rotation:true});
     console.log(`PASS controls ${engine} ${name}: 6 layouts, both hands input, rotation, persistence, reset`);
    }catch(error){results.push({engine,name,pass:false,cases,error:error.stack,errors});console.error(`FAIL controls ${engine} ${name}: ${error.stack}`);}
    finally{await context.close();}
   }
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    await context.addInitScript(()=>{for(const method of ['getItem','setItem','removeItem'])Storage.prototype[method]=()=>{throw new DOMException('Storage blocked','SecurityError');};});
    await boot(page);await page.locator('#startBtn').tap();await openSettings(page);await choose(page,'right','large',48);
    await page.locator('#resumePlay').tap();await isolate(page);await page.waitForTimeout(90);await geometry(page,'right','large',48);
    await moveAndDash(context,page,engine);assert.deepEqual(errors,[]);results.push({engine,name:'storage-denied',pass:true});
    console.log(`PASS controls ${engine} storage denied: settings and gameplay remain usable`);
   }catch(error){results.push({engine,name:'storage-denied',pass:false,error:error.stack,errors});console.error(`FAIL controls ${engine} storage denied: ${error.stack}`);}
   finally{await context.close();}
  }finally{await browser.close();}
 }
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({url,scope:'Browser emulation. Chromium trusted CDP multitouch; WebKit trusted mouse drag and touch taps. No physical-device test.',results},null,2));
 if(results.some(r=>!r.pass))process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1);});
