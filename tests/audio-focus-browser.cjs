const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const url=process.env.GAME_URL||'http://127.0.0.1:4173/Math-Survival/';
(async()=>{for(const engine of (process.env.ENGINES||'chromium').split(',')){
 const b=await({chromium,webkit}[engine]).launch({headless:true});try{for(const [width,height]of [[390,844],[844,390],[1440,900]]){
 const c=await b.newContext({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url+'?qa=1');await p.waitForFunction(()=>window.__game);assert(await p.locator('#homeMusicFocus').isChecked());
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
 await p.locator('#mainMenuBtn').click();await p.waitForFunction(()=>__game.audioFocus.target===1);
 await p.locator('#homeSettings > summary').click();await p.locator('#homeMusicFocus').uncheck();await p.reload();await p.waitForFunction(()=>window.__game);assert.equal(await p.locator('#homeMusicFocus').isChecked(),false);
 assert.deepEqual(errors,[]);console.log(`PASS audio focus ${engine} ${width}: ramp, source continuity, recording/world music, mute, zero volume, option, device recovery`);await c.close();
 }}finally{await b.close();}
}})().catch(e=>{console.error(e);process.exit(1);});
