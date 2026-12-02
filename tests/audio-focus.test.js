import test from 'node:test';
import assert from 'node:assert/strict';
import {focusMusic,createAudioFocus} from '../src/audio-focus.js';
test('only questions and explanations duck music, including paused popup thinking',()=>{
 assert(focusMusic({running:true,quizActive:true,paused:true},0,false));
 assert(focusMusic({running:true,explanationPending:true},90000,true));
 assert(focusMusic({running:true,lastQuiz:1000},6999,true));
 assert.equal(focusMusic({running:true,lastQuiz:1000},7000,true),false);
 assert.equal(focusMusic({running:false,quizActive:true},0,false),false);
 assert.equal(focusMusic({running:true,quizActive:true},0,false,false),false);
});
test('gain changes ramp once per transition and do not change stored audio settings',()=>{
 const calls=[],gain={value:1,cancelScheduledValues:t=>calls.push(['cancel',t]),setValueAtTime:(v,t)=>calls.push(['hold',v,t]),linearRampToValueAtTime:(v,t)=>calls.push(['ramp',v,t])};
 const r={state:{running:true,quizActive:true},clock:0,v2:{answers:[]},muted:true,musicGain:{gain:{value:0}},audio:{music:0}},focus=createAudioFocus(r);
 focus.attach({state:'running',currentTime:2},{gain});focus.update();focus.update();assert.equal(calls.filter(x=>x[0]==='ramp').length,1);assert.deepEqual(calls.at(-1),['ramp',.38,2.35]);
 r.state.running=false;focus.update();assert.deepEqual(calls.at(-1),['ramp',1,2.8]);assert.equal(r.musicGain.gain.value,0);assert(r.muted);
 focus.setEnabled(false);assert.equal(focus.enabled,false);
});
