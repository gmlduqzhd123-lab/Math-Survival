// Big thumbs: the joystick answers touches just outside its ring, and the optional floating stick appears under the thumb.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const url=(process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/')+'?qa=1';
async function touch(c,type,x,y){await c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]});if(type==='touchEnd')await new Promise(r=>setTimeout(r,80));}
async function start(browser,mode,hand='left'){
 const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
 await context.addInitScript(([mode,hand])=>localStorage.setItem('math-survival.controls.v1',JSON.stringify({mode,hand})),[mode,hand]);
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url);await p.waitForFunction(()=>window.__game);await p.locator('#startBtn').tap();await p.waitForFunction(()=>__game.clock>300);
 await p.evaluate(()=>{document.getElementById('tutorialPanel')?.remove();const r=__game;r.items=[];r.enemies=[];r.expDrops=[];r.answerOrbs=[];r.state.quizActive=false;r.state.lastQuiz=1e12;r.state.mission=null;r.state.paused=false;});await p.waitForTimeout(400);
 return {context,p,c:await context.newCDPSession(p),errors};
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(!process.env.CI?{channel:'msedge'}:{})});
 try{
  {const {context,p,c,errors}=await start(browser,'fixed');const b=await p.locator('#joystickZone').boundingBox();
   assert(b.width>=90,'joystick still small: '+b.width);
   // Just outside the ring, above-right of it.
   const x=b.x+b.width+b.width*0.15,y=b.y+b.height/2;await touch(c,'touchStart',x,y);
   assert(await p.evaluate(()=>__game.isJoystickActive&&__game.joystickDelta.x>0.5),'touch beside the ring did not grab the stick');
   await touch(c,'touchEnd');assert(await p.evaluate(()=>!__game.isJoystickActive));
   assert.deepEqual(errors,[]);console.log('PASS joystick reach: '+b.width+'px with a wider touch margin');await context.close();}
  for(const hand of ['left','right']){const {context,p,c,errors}=await start(browser,'floating',hand);const home=await p.locator('#joystickZone').boundingBox(),field=await p.locator('#playfield').boundingBox();
   // Upper field and the other half never grab the stick.
   await touch(c,'touchStart',hand==='left'?field.x+80:field.x+field.width-160,field.y+60);await touch(c,'touchEnd');
   await touch(c,'touchStart',hand==='left'?field.x+field.width*0.75:field.x+field.width*0.25,field.y+field.height*0.7);
   assert(await p.evaluate(()=>!__game.isJoystickActive),'wrong area grabbed the floating stick');await touch(c,'touchEnd');
   const x=hand==='left'?field.x+field.width*0.3:field.x+field.width*0.7,y=field.y+field.height*0.6,before=await p.evaluate(()=>__game.player.x);
   await touch(c,'touchStart',x,y);const moved=await p.locator('#joystickZone').boundingBox();
   assert(Math.abs(moved.x+moved.width/2-x)<2&&Math.abs(moved.y+moved.height/2-y)<2,'floating stick not under the thumb');
   await touch(c,'touchMove',x+60,y);await p.waitForTimeout(400);
   assert(await p.evaluate(b=>__game.joystickDelta.x>0.9&&__game.player.x>b,before),'floating stick did not move the player');
   await touch(c,'touchEnd');await p.waitForTimeout(50);const back=await p.locator('#joystickZone').boundingBox();
   assert(Math.abs(back.x-home.x)<1&&Math.abs(back.y-home.y)<1&&await p.evaluate(()=>!__game.isJoystickActive),'floating stick did not return home');
   assert.deepEqual(errors,[]);console.log('PASS floating joystick '+hand+' hand');await context.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
