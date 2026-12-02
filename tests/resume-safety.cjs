const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';
const KEY='math-survival-3.saves.v1';
(async()=>{for(const engine of (process.env.ENGINES||'chromium,webkit').split(',')){
 const b=await({chromium,webkit}[engine]).launch({headless:true});try{
 const c=await b.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const reload=async()=>{await p.reload();await p.waitForFunction(()=>window.__game);};
 await p.goto(url+'?qa=1');await p.waitForFunction(()=>window.__game);await require('./home-settings.cjs')(p);await p.selectOption('#questionMode','popup');await p.locator('#startBtn').tap();
 await p.locator('#mathPopup').waitFor({state:'visible'});await p.waitForTimeout(350);await p.locator('#popupHint').tap();
 const before=await p.evaluate(()=>{__game.v2.saveRun();return {id:__game.state.problem.instanceId,run:__game.v3.runId,answer:__game.state.problem.answer,save:JSON.parse(localStorage.getItem('math-survival-3.saves.v1')).slots.guest};});
 assert.equal(before.save.detailVersion,2);assert(before.save.v2.response.elapsed>=300);await reload();assert(await p.locator('#continueBtn').isVisible());await p.locator('#continueBtn').tap();
 assert.equal(await p.evaluate(()=>__game.state.problem.instanceId),before.id);assert.equal(await p.evaluate(()=>__game.v3.runId),before.run);assert(await p.evaluate(()=>__game.state.problem.hintUsed));
 await p.waitForTimeout(200);await p.locator('#popupOptions button').filter({hasText:new RegExp('^'+before.answer.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')}).tap();
 await p.waitForFunction(()=>__game.v2.answers.length===1);assert(await p.evaluate(()=>__game.v2.answers[0].responseMs>=500));
 const reward=await p.evaluate(()=>({correct:__game.state.correct,energy:__game.state.mathEnergy,gold:__game.v3.content.runGold,mastery:JSON.stringify(__game.v2.mastery.units)}));
 await reload();await p.locator('#continueBtn').tap();assert(await p.locator('#popupContinue').isVisible());assert.equal(await p.locator('#popupOptions button:enabled').count(),0);
 assert.deepEqual(await p.evaluate(()=>({correct:__game.state.correct,energy:__game.state.mathEnergy,gold:__game.v3.content.runGold,mastery:JSON.stringify(__game.v2.mastery.units)})),reward);
 await p.locator('#popupContinue').tap();if(await p.locator('#levelUpPanel').isVisible())await p.locator('#upgradeChoices button').first().tap();
 // Pending cards survive without free rerolls; choosing them still works.
 await p.evaluate(()=>{__game.state.levelUpQueue=1;__game.openLevelUpPanel();__game.v2.saveRun();});
 const titles=await p.locator('#upgradeChoices .title').allTextContents();await reload();await p.locator('#continueBtn').tap();assert.deepEqual(await p.locator('#upgradeChoices .title').allTextContents(),titles);await p.locator('#upgradeChoices button').first().tap();
 // World discovery and inventory keep their original values.
 await p.evaluate(()=>{__game.items=[];__game.expDrops=[];__game.v3.weapons.gain('dice');__game.v3.world.visited.add(7);__game.v2.saveRun();});
 await reload();await p.locator('#continueBtn').tap();assert(await p.evaluate(()=>__game.v3.weapons.levels.dice>=1&&__game.v3.world.visited.has(7)));
 // Malformed snapshots must not crash boot or alter unrelated student slots.
 await p.evaluate(key=>{__game.v2.saveRun();const raw=JSON.parse(localStorage.getItem(key));raw.slots['12']=raw.slots.guest;raw.slots.guest.v3.weapons=null;localStorage.setItem(key,JSON.stringify(raw));__game.state.running=false;},KEY);await reload();assert.equal(await p.locator('#continueBox').isVisible(),false);
 assert(await p.evaluate(key=>!!JSON.parse(localStorage.getItem(key)).slots['12'],KEY));
 // A settled run is refused even if an old tab puts its snapshot back.
 await p.evaluate(({key,save})=>{const raw=JSON.parse(localStorage.getItem(key));raw.slots.guest=save;localStorage.setItem(key,JSON.stringify(raw));const g=__game.v3.progress.data;g.settled.push(save.v3.runId);__game.v2.refreshContinue();},{key:KEY,save:before.save});assert.equal(await p.locator('#continueBox').isVisible(),false);
 assert.deepEqual(errors,[]);await c.close();console.log('PASS resume safety '+engine+': popup timing, hint, answer/reward/mastery dedup, cards, gear, discovery, corrupt and settled saves');
 for(const mode of ['daily','defense','timed']){
  const cx=await b.newContext(),page=await cx.newPage();await page.goto(url+'?qa=1');await page.waitForFunction(()=>window.__game);await require('./home-settings.cjs')(page);await page.selectOption('#mode',mode);await page.locator('#startBtn').click();await page.waitForFunction(()=>__game.clock>200);
  const saved=await page.evaluate(()=>{__game.state.paused=true;__game.v2.saveRun();return JSON.parse(localStorage.getItem('math-survival-3.saves.v1')).slots.guest;});
  await page.reload();await page.waitForFunction(()=>window.__game);await page.locator('#continueBtn').click();
  const restored=await page.evaluate(()=>({mode:__game.v3.modes.variant,wave:__game.v3.modes.wave,day:__game.v3.modes.day,gate:__game.v3.modes.defenseHealth,limit:__game.state.winTime,run:__game.v3.runId}));
  assert.equal(restored.mode,mode);assert.equal(restored.run,saved.v3.runId);assert.equal(restored.wave,saved.v3.modes.wave);assert.equal(restored.gate,saved.v3.modes.defenseHealth);assert.deepEqual(restored.day,saved.v3.modes.day);assert.equal(restored.limit,saved.state.winTime==='Infinity'?Infinity:saved.state.winTime);
  console.log('PASS resume '+engine+' '+mode);await cx.close();
 }
 }finally{await b.close();}
}})().catch(e=>{console.error(e);process.exit(1);});
