const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';
(async()=>{for(const engine of (process.env.ENGINES||'chromium,webkit').split(',')){
 const browser=await({chromium,webkit}[engine]).launch({headless:true});try{
 for(const [width,height]of [[320,568],[844,390],[1280,800]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:width<1000}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url+'?qa=1');await p.waitForFunction(()=>window.__game);await p.locator('#startBtn').tap();
  await p.waitForFunction(()=>__game.tutorial.active);assert(await p.locator('#tutorialCoach').isVisible());
  // Random portals can teleport a player mid-dash. This check measures travel on the starting plaza.
  await p.evaluate(()=>{__game.items=[];__game.expDrops=[];__game.portals=[];});
  await p.locator('#game').tap({position:{x:150,y:120}});await p.keyboard.down('d');await p.waitForFunction(()=>__game.tutorial.step===1);await p.keyboard.up('d');
  const dashStart = await p.evaluate(()=>__game.player.x);
  await p.locator('#dashBtn').tap();
  await p.waitForFunction(()=>__game.player.dashCooldown>0 && __game.player.dashSteps===0);
  const dashEnd = await p.evaluate(()=>__game.player.x);
  assert(dashEnd > dashStart + 90, 'a tap without movement input dashes in the last facing direction');
  assert.equal(await p.evaluate(()=>__game.tutorial.step),2);
  const layout=await p.evaluate(()=>{const q=id=>document.getElementById(id).getBoundingClientRect().toJSON();return {coach:q('tutorialCoach'),joy:q('joystickZone'),dash:q('dashBtn'),w:document.documentElement.scrollWidth};});
  assert(layout.w<=width);assert(layout.coach.bottom<=layout.joy.top&&layout.coach.bottom<=layout.dash.top,'coach overlaps controls');
  await p.evaluate(()=>{__game.resolveAnswer(__game.answerOrbs.find(o=>o.correct));});await p.waitForFunction(()=>!__game.tutorial.active);
  assert.equal(await p.evaluate(()=>__game.v2.answers.length),1,'coach must not award a duplicate answer');
  await p.reload();await p.waitForFunction(()=>window.__game);
  await p.locator('.originalHelp > summary').tap();await p.locator('#replayTutorial').tap();
  assert(await p.locator('#newAdventureDialog').isVisible());await p.locator('#cancelNewAdventure').tap();
  await p.locator('#continueBtn').tap();assert.equal(await p.evaluate(()=>__game.tutorial.active),false);
  await p.evaluate(()=>__game.tutorial.start(true));await p.locator('#skipTutorial').tap();assert.equal(await p.evaluate(()=>__game.tutorial.active),false);
  await p.evaluate(()=>{__game.tutorial.start(true);__game.clock+=30001;__game.tutorial.tick();});assert.equal(await p.evaluate(()=>__game.tutorial.active),false);
  assert.deepEqual(errors,[]);console.log(`PASS tutorial ${engine} ${width}x${height}: move, dash, answer, skip, persistence, timeout`);await context.close();
 }
 const c=await browser.newContext(),p=await c.newPage();await p.addInitScript(()=>{Storage.prototype.setItem=()=>{throw Error('blocked');};});await p.goto(url+'?qa=1');await p.waitForFunction(()=>window.__game);await p.locator('#startBtn').click();await p.locator('#skipTutorial').click();await p.evaluate(()=>__game.resetGame());assert.equal(await p.evaluate(()=>__game.tutorial.active),false);await c.close();
 }finally{await browser.close();}
}})().catch(e=>{console.error(e);process.exit(1);});
