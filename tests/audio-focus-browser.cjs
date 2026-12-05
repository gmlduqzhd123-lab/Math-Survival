const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';

async function verifyRenderedFade(page) {
 const samples = await page.evaluate(async () => {
  const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineContext || !window.AudioContext && !window.webkitAudioContext) return null;
  const resource = performance.getEntriesByType('resource').find(entry => new URL(entry.name).pathname.endsWith('/src/audio-focus.js'));
  const {createAudioFocus} = await import(resource.name);
  const sampleRate = 48000;
  const context = new OfflineContext(1, sampleRate * 5, sampleRate);
  const gain = context.createGain();
  const input = context.createConstantSource();
  input.connect(gain);
  gain.connect(context.destination);
  input.start();
  const state = {running: true, quizActive: false};
  const focus = createAudioFocus({state, clock: 0, v2: {answers: []}});
  focus.attach(context, gain);

  // Start each fade well after the previous ramp ends to catch jumps from a stale anchor.
  const startQuestion = context.suspend(1.8);
  const finishQuestion = context.suspend(3.1);
  const rendering = context.startRendering();
  await startQuestion;
  const duckStart = context.currentTime;
  state.quizActive = true;
  focus.update();
  await context.resume();
  await finishQuestion;
  const recoverStart = context.currentTime;
  state.quizActive = false;
  focus.update();
  await context.resume();
  const signal = (await rendering).getChannelData(0);
  const valueAt = time => signal[Math.round(time * sampleRate)];
  return [valueAt(duckStart - .02), valueAt(duckStart + .02), valueAt(duckStart + .175), valueAt(duckStart + .37),
   valueAt(recoverStart - .02), valueAt(recoverStart + .02), valueAt(recoverStart + .4), valueAt(recoverStart + .82)];
 });
 if (!samples) return;
 const expected = [1, .965, .69, .38, .38, .396, .69, 1];
 for (const [index, value] of samples.entries()) {
  assert(Math.abs(value - expected[index]) < .025,
   'rendered audio fade at sample '+index+': '+value+' expected '+expected[index]);
 }
}

(async()=>{for(const engine of (process.env.ENGINES||'chromium').split(',')){
 const b=await({chromium,webkit}[engine]).launch({headless:true});try{for(const [width,height]of [[390,844],[844,390],[1440,900]]){
 const c=await b.newContext({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url+'?qa=1');await p.waitForFunction(()=>window.__game);assert(await p.locator('#homeMusicFocus').isChecked());
 if(width===390)await verifyRenderedFade(p);
 await p.locator('#startBtn').click();if(!await p.evaluate(()=>__game.audioReady)){assert(await p.evaluate(()=>__game.state.running));console.log(`PASS audio option ${engine} ${width}; Web Audio unavailable, playback not tested`);await c.close();continue;}
 await p.waitForFunction(()=>__game.musicTimer?.status==='playing');
 await p.evaluate(()=>{window.originalSource=__game.musicTimer.source;window.originalVolumes=JSON.stringify(__game.v3.progress.data.audio);__game.items=[];__game.expDrops=[];__game.enemies=[];});
 await p.waitForFunction(()=>Math.abs(__game.musicDuckGain.gain.value-.38)<.01);assert.equal(await p.evaluate(()=>__game.audioFocus.target),.38);
 await p.evaluate(()=>__game.resolveAnswer(__game.answerOrbs.find(o=>o.correct)));await p.evaluate(()=>{__game.clock+=6001;__game.audioFocus.update();});await p.waitForFunction(()=>Math.abs(__game.musicDuckGain.gain.value-1)<.01);
 assert(await p.evaluate(()=>originalSource===__game.musicTimer.source&&originalVolumes===JSON.stringify(__game.v3.progress.data.audio)));
 await p.evaluate(()=>{__game.setMuted(true);__game.spawnQuiz();});await p.waitForFunction(()=>__game.audioFocus.target===.38);assert.equal(await p.evaluate(()=>__game.masterGain.gain.value),0);
 await p.evaluate(()=>{const input=document.getElementById('musicVolume');input.value='0';input.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal(await p.evaluate(()=>__game.musicGain.gain.value),0);
 await p.locator('#pauseBtn').click();await p.locator('#playPreferences > summary').click();await p.locator('#menuMusicFocus').uncheck();await p.waitForFunction(()=>Math.abs(__game.musicDuckGain.gain.value-1)<.01);assert(await p.evaluate(()=>!__game.audioFocus.enabled&&__game.musicGain.gain.value===0&&__game.masterGain.gain.value===0));
 await p.locator('#menuMusicFocus').check();await p.locator('#resumePlay').click();await p.waitForFunction(()=>__game.audioFocus.target===.38);
 await p.evaluate(()=>{__game.setBGMStyle('world');__game.setMuted(false);});assert(await p.evaluate(()=>__game.audioFocus.target===.38&&__game.worldSynth));await p.evaluate(()=>__game.setBGMStyle('mp3'));assert(await p.evaluate(()=>originalSource===__game.musicTimer.source));
 await p.evaluate(()=>__game.audioCtx.close());await p.locator('#pauseBtn').click();await p.waitForFunction(()=>__game.audioCtx.state==='running'&&__game.audioFocus.target===.38);
 await require('./leave-adventure.cjs')(p);await p.waitForFunction(()=>__game.audioFocus.target===1);
 await p.locator('#homeSettings > summary').click();await p.locator('#homeMusicFocus').uncheck();await p.reload();await p.waitForFunction(()=>window.__game);assert.equal(await p.locator('#homeMusicFocus').isChecked(),false);
 assert.deepEqual(errors,[]);console.log(`PASS audio focus ${engine} ${width}: ramp, source continuity, recording/world music, mute, zero volume, option, device recovery`);await c.close();
 }}finally{await b.close();}
}})().catch(e=>{console.error(e);process.exit(1);});
