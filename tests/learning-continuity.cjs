const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const openSettings=require('./home-settings.cjs');
const root=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';
const setStudent=async (page,number)=>{
 await page.locator('#studentNo').fill(String(number));
 await page.locator('#studentNo').dispatchEvent('change');
};

(async()=>{
 for(const engine of (process.env.ENGINES||'chromium,webkit').split(',')){
  const browser=await (engine==='webkit'?webkit:chromium).launch({headless:true});
  try{
   const context=await browser.newContext({viewport:{width:1280,height:820},serviceWorkers:'block'});
   const tabs=await Promise.all([context.newPage(),context.newPage()]),errors=[];
   await Promise.all(tabs.map(async page=>{
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(root+'?qa=1');await page.waitForFunction(()=>window.__game);
   }));
   // Both tabs read the same initial history before either student answers.
   for(const [index,page] of tabs.entries()){
    await setStudent(page,[7,12][index]);
    await openSettings(page);
    await page.selectOption('#mode','survival');
    await page.selectOption('#bgmStyle','world');
    await page.selectOption('#unit','g3-div');
    await page.click('#startBtn');
   }
   const problems=await Promise.all(tabs.map((page,i)=>page.evaluate(correct=>{
    const game=__game;game.state.paused=false;
    game.resolveAnswer(game.answerOrbs.find(orb=>orb.correct===correct));
    return game.v2.answers[0].conceptId;
   },i===1)));
   await Promise.all(tabs.map(page=>page.evaluate(()=>__game.endGame(false,true))));
   const [first,second]=tabs;
   await second.reload();await second.waitForFunction(()=>window.__game);
   const kept=await second.evaluate(()=>{
    const store=__game.v2.store;
    return {records:store.data.records.map(row=>[row.studentNo,row.answers.length,row.wrong]).sort((a,b)=>a[0]-b[0]),
     first:Object.keys(store.masteryFor(7)['g3-div'].reviews),second:Object.keys(store.masteryFor(12)['g3-div'].reviews),guest:store.masteryFor(null)};
   });
   assert.deepEqual(kept,{records:[[7,1,1],[12,1,0]],first:[problems[0]],second:[],guest:{}});
   await first.bringToFront();
   const retry=first.locator('#retryWrongBtn');assert.match(await retry.textContent(),/틀린 유형 5문제/);await retry.click();
   const variants=[];
   for(let index=0;index<5;index++){
    const problem=await first.evaluate(()=>__game.state.problem);
    assert.equal(problem.unit,'g3-div');assert.equal(problem.reviewKey,problems[0]);
    variants.push(problem.conceptId);
    await first.locator('#answerAccess button').nth(problem.options.indexOf(problem.answer)).click();
    await first.locator('#continueQuestion').click();
    if(index===1){
     const pending=await first.evaluate(()=>__game.state.problem.conceptId);
     await first.locator('#pauseBtn').click();await first.locator('#saveExitBtn').click();
     await first.reload();await first.waitForFunction(()=>window.__game);await first.locator('#continueReviewBtn').click();
     assert.equal(await first.evaluate(()=>__game.state.problem.conceptId),pending);
    }
   }
   assert.equal(new Set(variants).size,5);assert(!variants.includes(problems[0]));
   assert.match(await first.locator('#resultTitle').textContent(),/틀린 유형 연습 완료/);
   assert(await first.evaluate(id=>__game.v2.store.masteryFor(7)['g3-div'].reviews[id].resolved,problems[0]));
   assert.deepEqual(errors,[]);
   console.log(`PASS ${engine}: two real browser tabs, isolated student review and five distinct practice questions`);
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exit(1);});
