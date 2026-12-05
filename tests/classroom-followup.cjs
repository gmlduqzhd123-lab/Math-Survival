const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const root=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';
const ordinaryKey='math-survival-3.saves.v1';
const storage=(page,key)=>page.evaluate(key=>localStorage.getItem(key),key);
const current=page=>page.evaluate(()=>({
 id:__game.v3.runId,time:__game.state.time,answers:__game.v2.answers.length,grade:__game.v2.config.grade,assignment:__game.v2.config.assignmentId
}));
async function ready(page,address=root){
 const url=new URL(address);url.searchParams.set('qa','1');
 await page.goto(url.href);await page.waitForFunction(()=>window.__game);
}
async function answer(page,act,correct){
 const index=await page.evaluate(correct=>__game.state.problem.options.findIndex(option=>__game.v2.isCorrect(option,__game.state.problem.answer)===correct),correct);
 assert(index>=0);
 await act(page.locator('#answerAccess button').nth(index));await act(page.locator('#continueQuestion'));
}
async function makeTask(page,act,{count=2,limit=0,presentation='orbs'}={}){
 await act(page.locator('#gradeCards button[data-grade="5"]'));
 await act(page.locator('#homeSettings > summary'));
 for(const [field,value] of Object.entries({mode:'explore',domain:'number',unit:'g5-frac',questionMode:presentation}))await page.selectOption('#'+field,value);
 await page.fill('#target',String(count));await page.fill('#limit',String(limit));
 await act(page.locator('#homeExtras > summary'));await act(page.locator('#teacherTools > summary'));await act(page.locator('#createTask'));
 return page.inputValue('#taskURL');
}
async function reviewIsolation(browser,mobile){
 const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 const act=target=>mobile?target.tap():target.click();
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await ready(page);
  await page.fill('#studentNo','12');await page.locator('#studentNo').press('Tab');
  await act(page.locator('#startBtn'));
  await page.waitForFunction(()=>__game.clock>500);
  await act(page.locator('#pauseBtn'));
  const adventure=await current(page);
  const beforeConfirmation=await storage(page,ordinaryKey);
  await act(page.locator('#mainMenuBtn'));
  assert.match(await page.locator('#newAdventureTitle').innerText(),/저장 없이 나갈까요/);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'cancelNewAdventure');
  assert.equal(await storage(page,ordinaryKey),beforeConfirmation);
  if(mobile)await act(page.locator('#cancelNewAdventure'));else await page.keyboard.press('Escape');
  await page.locator('#newAdventureDialog').waitFor({state:'hidden'});
  assert(await page.locator('#playMenu').isVisible());
  assert.equal((await current(page)).id,adventure.id);
  await act(page.locator('#saveExitBtn'));assert(await page.locator('#continueBtn').isVisible());
  const adventureBytes=await storage(page,ordinaryKey);assert(adventureBytes);

  const task=await makeTask(page,act,{limit:30});await ready(page,task);
  assert(await page.locator('#continueBtn').isHidden());
  await act(page.locator('#startBtn'));await answer(page,act,false);await answer(page,act,true);
  await act(page.locator('#retryWrongBtn'));
  assert(await page.locator('#newAdventureDialog').isHidden());
  const review=await current(page);assert(review.assignment);assert.notEqual(review.id,adventure.id);
  await answer(page,act,true);await act(page.locator('#pauseBtn'));await act(page.locator('#saveExitBtn'));
  await page.reload();await page.waitForFunction(()=>window.__game);
  assert.match(await page.locator('#startBtn').innerText(),/과제 시작/);
  assert(await page.locator('#continueReviewBtn').isVisible());
  assert.equal(await storage(page,ordinaryKey),adventureBytes);

  // Save an unfinished copy of this lesson alongside its review.
  await act(page.locator('#startBtn'));await answer(page,act,true);await act(page.locator('#pauseBtn'));
  const lesson=await current(page);
  if(!await page.locator('#gameDetails').evaluate(details=>details.open))await act(page.locator('#gameDetails > summary'));
  assert.match(await page.locator('#missionInfo').innerText(),/1\/2문항 · 남은 시간 \d+초/);
  await act(page.locator('#saveExitBtn'));assert(await page.locator('#continueBtn').isVisible());
  const lessonKey=ordinaryKey+'.task.12:'+lesson.assignment,lessonBytes=await storage(page,lessonKey);
  assert(lessonBytes);
  await act(page.locator('#continueReviewBtn'));
  const resumed=await current(page);
  assert.equal(resumed.id,review.id);assert.equal(resumed.answers,1);
  for(let index=1;index<5;index++)await answer(page,act,true);
  assert.match(await page.locator('#resultTitle').innerText(),/틀린 유형 연습 완료/);
  assert.equal(await storage(page,ordinaryKey),adventureBytes);
  assert.equal(await storage(page,lessonKey),lessonBytes);
  await act(page.locator('#toStartBtn'));assert(await page.locator('#continueReviewBtn').isHidden());
  await act(page.locator('#continueBtn'));const resumedLesson=await current(page);
  assert.equal(resumedLesson.id,lesson.id);assert.equal(resumedLesson.answers,1);

  await ready(page);
  await act(page.locator('#continueBtn'));const resumedAdventure=await current(page);
  assert.equal(resumedAdventure.id,adventure.id);assert.equal(resumedAdventure.grade,adventure.grade);
  assert(resumedAdventure.time>=adventure.time);
  await act(page.locator('#pauseBtn'));
  await require('./leave-adventure.cjs')(page,mobile?'tap':'click');
  assert(await page.locator('#startBtn').isVisible());
  assert(await page.locator('#continueBtn').isHidden());
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}

async function homeworkPopup(browser,mobile){
 const context=await browser.newContext({viewport:mobile?{width:844,height:390}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
 const page=await context.newPage(),act=target=>mobile?target.tap():target.click(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  await ready(page);
  const link=await makeTask(page,act,{limit:30,presentation:'popup'});
  await ready(page,link);assert.match(await page.locator('.assignmentSummary').innerText(),/제한 30초 · 문제 팝업/);
  await act(page.locator('#startBtn'));await page.locator('#mathPopup').waitFor();
  assert(await page.locator('#answerBar').isHidden());
  assert.match(await page.locator('#popupProgress').innerText(),/0\/2문항 · 남은 시간 \d+초/);
  const first=await current(page);
  await page.waitForFunction(time=>__game.state.time>time+.5,first.time);
  assert(await page.evaluate(()=>__game.state.paused));
  if(mobile)await act(page.locator('#popupMenuBtn'));else await page.keyboard.press('p');
  await page.locator('#playMenu').waitFor();
  const paused=await current(page);
  await page.waitForTimeout(300);assert.equal((await current(page)).time,paused.time);
  if(mobile)await act(page.locator('#resumePlay'));else await page.keyboard.press('Escape');
  await page.waitForFunction(time=>__game.state.time>time+.2,paused.time);
  const wrongIndex=await page.evaluate(()=>__game.state.problem.options.findIndex(value=>!__game.v2.isCorrect(value,__game.state.problem.answer)));
  if(mobile)await act(page.locator('#popupOptions button').nth(wrongIndex));else await page.keyboard.press(String(wrongIndex+1));
  await page.locator('#popupContinue').waitFor();
  const explained=await current(page);
  await page.waitForTimeout(300);assert.equal((await current(page)).time,explained.time);
  assert.match(await page.locator('#popupProgress').innerText(),/1\/2문항/);
  assert.equal(await page.locator('#popupOptions [data-state="wrong"]').count(),1);
  await page.reload();await page.waitForFunction(()=>window.__game);await act(page.locator('#continueBtn'));
  const resumed=await current(page);
  assert.equal(resumed.id,first.id);assert.equal(resumed.answers,1);assert.equal(resumed.time,explained.time);
  assert.equal(await page.locator('#popupOptions [data-state="wrong"]').count(),1);
  assert.equal(await page.locator('#popupExplain').getAttribute('data-result'),'wrong');
  await act(page.locator('#popupContinue'));assert(await page.locator('#mathPopup').isVisible());
  assert(await page.locator('#popupContinue').isHidden());
  const rightIndex=await page.evaluate(()=>__game.state.problem.options.findIndex(value=>__game.v2.isCorrect(value,__game.state.problem.answer)));
  await act(page.locator('#popupOptions button').nth(rightIndex));await act(page.locator('#popupContinue'));
  assert.match(await page.locator('#resultTitle').innerText(),/목표 문항 완료/);
  assert.equal(await page.evaluate(()=>__game.v2.result.answers.length),2);
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
}

async function homeworkExpires(browser){
 const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 const page=await context.newPage();const tap=locator=>locator.tap();
 try{
  await ready(page);
  const link=await makeTask(page,tap,{limit:30,presentation:'popup'});
  await ready(page,link);await tap(page.locator('#startBtn'));
  await page.waitForFunction(()=>__game.state.time>=1&&__game.state.mathPopup);
  assert.match(await page.locator('#missionInfo').textContent(),/남은 시간 29초/);
  if(process.env.REAL_STUDY_SECONDS!=='1')await page.evaluate(()=>{__game.state.time=29.7;__game.clock=29700;});
  await page.locator('#resultTitle').waitFor({timeout:45000});
  assert.equal(await page.locator('#resultTitle').innerText(),'제한 시간 종료');
  assert.equal(await page.evaluate(()=>__game.v2.result.survivalSeconds),30);
  assert.equal(await page.evaluate(()=>__game.v2.result.answers.length),0);
  assert(await page.locator('#mathPopup').isHidden());
 }finally{await context.close();}
}

async function compactCards(browser){
 const context=await browser.newContext({viewport:{width:700,height:288},hasTouch:true,isMobile:true,serviceWorkers:'block'});
 const page=await context.newPage();
 try{
  await ready(page);await page.locator('#startBtn').tap();
  await page.evaluate(()=>document.fonts.ready);
  const layouts=await page.evaluate(()=>{
   const titles=__game.upgradeOptions(true).map(option=>option.title);
   const groups=[];
   for(let index=0;index<titles.length;index+=3)groups.push(titles.slice(index,index+3));
   groups.push(['캐릭터 성장','숫자 폭풍 2단계','구슬 주판 1단계']);
   return groups.map(group=>{
    __game.state.levelUpQueue=2;
    __game.openLevelUpPanel(group);
    const card=document.querySelector('#levelUpPanel .levelCard'),rect=card.getBoundingClientRect();
    const cards=[...document.querySelectorAll('#upgradeChoices .upgradeBtn')].map(button=>{
     const {y,bottom,width,height}=button.getBoundingClientRect();
     return {y,bottom,width,height,title:button.querySelector('.title').textContent,stats:button.querySelector('.upgradeChange')?.textContent||''};
    });
    return {bounds:{top:rect.top,bottom:rect.bottom},scroll:card.scrollTop,cards,height:innerHeight,count:group.length};
   });
  });
  for(const layout of layouts){
   assert.equal(layout.scroll,0);assert.equal(layout.cards.length,layout.count);assert.equal(new Set(layout.cards.map(card=>Math.round(card.y))).size,1);
   assert(layout.cards.every(card=>card.width>=100&&card.height>=44&&card.y>=layout.bounds.top&&card.bottom<=layout.bounds.bottom&&card.bottom<=layout.height),JSON.stringify(layout));
  }
  assert.match(layouts.at(-1).cards[1].stats,/8개 → 10개/);
  await page.locator('#upgradeChoices .upgradeBtn').nth(2).tap();
  assert.equal(await page.evaluate(()=>__game.state.newWeapons.abacus),1);
 }finally{await context.close();}
}

(async()=>{
 for(const engine of (process.env.ENGINES||'chromium').split(',')){
  const browser=await ({chromium,webkit}[engine]).launch();
  try{
   for(const mobile of [false,true]){
    await reviewIsolation(browser,mobile);
    await homeworkPopup(browser,mobile);
    console.log(`PASS ${engine} ${mobile?'touch':'desktop'}: isolated review, safe leave, homework popup/clock and resume`);
   }
   await homeworkExpires(browser);
   await compactCards(browser);
   console.log(`PASS ${engine}: homework ends at 30 seconds and all three choices fit the 700×288 view`);
  }finally{await browser.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
