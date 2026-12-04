const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const root=process.env.BUILD_URL||'http://127.0.0.1:4174/Math-Survival/';
const track='./src/assets/music/math-survival-bgm.mp3';
const sprite='./src/v3/assets/enemy-frost.svg';
const ready=async page=>{
 await page.waitForFunction(()=>window.__game&&navigator.serviceWorker.controller);
};
const hasMedia=(page,asset)=>page.evaluate(async path=>{
 const key=(await caches.keys()).find(name=>name.startsWith('math-survival-media-'));
 return !!key&&!!(await (await caches.open(key)).match(new URL(path,location.href)));
},asset);

(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  // Hold the background art task so that its request cannot hide an eager download.
  await context.addInitScript(()=>{window.requestIdleCallback=callback=>{window.runGameIdle=callback;return 1;};});
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>requests.push(request.url()));
  await page.goto(root+'?qa=1');await ready(page);
  const coreMedia=await page.evaluate(async()=>{
   const key=(await caches.keys()).find(name=>name.startsWith('math-survival-v'));
   return (await (await caches.open(key)).keys()).map(request=>request.url).filter(url=>/\/(?:music|sprites|v3\/assets)\//.test(url));
  });
  assert.deepEqual(coreMedia,[]);
  assert(!requests.some(url=>url.endsWith('.mp3')||url.endsWith('enemy-frost.svg')));
  assert.equal(await hasMedia(page,sprite),false);
  await page.evaluate(()=>window.runGameIdle());
  await page.waitForFunction(async path=>{
   const key=(await caches.keys()).find(name=>name.startsWith('math-survival-media-'));
   return !!key&&!!(await (await caches.open(key)).match(new URL(path,location.href)));
  },sprite);
  assert.equal(await hasMedia(page,track),false);

  // An offline first play gets the built-in melody. Reconnecting switches to
  // the recording once, and the recording remains available on the next offline load.
  await context.setOffline(true);await page.reload();await ready(page);
  await page.locator('#startBtn').tap();assert(await page.evaluate(()=>__game.state.running));
  await page.waitForFunction(()=>__game.musicTimer?.status==='error'&&__game.worldSynth?.active);
  await context.setOffline(false);
  await page.waitForFunction(()=>__game.musicTimer?.status==='playing'&&!__game.worldSynth?.active);
  assert.equal(await hasMedia(page,track),true);
  assert.equal(await page.evaluate(()=>__game.musicTimer.starts),1);
  await context.setOffline(true);await page.reload();await ready(page);
  await page.locator('#continueBtn').tap();await page.waitForFunction(()=>__game.musicTimer?.status==='playing');
  assert.equal(await page.evaluate(()=>__game.musicTimer.starts),1);
  assert.deepEqual(errors,[]);
  console.log('PASS initial cache, idle art, cold offline fallback, online transition and cached offline music');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
