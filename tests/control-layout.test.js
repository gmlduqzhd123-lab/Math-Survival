import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeControls,controlGeometry} from '../src/control-layout.js';

test('missing or corrupt control preferences recover to a usable default',()=>{
 for(const value of [undefined,null,{},[],42,'broken',{hand:'unknown',size:'huge',lift:'not-a-number'}])
  assert.deepEqual(normalizeControls(value),{hand:'left',size:'normal',lift:0});
});

test('control preferences preserve the chosen hand and size and bound the offset',()=>{
 for(const hand of ['left','right'])for(const size of ['small','normal','large']){
  const saved={hand,size,lift:'24',unrelated:'ignore'};
  assert.deepEqual(normalizeControls(saved),{hand,size,lift:24});
  assert.equal(saved.lift,'24','normalization must not mutate saved input');
 }
 assert.equal(normalizeControls({lift:-20}).lift,0);
 assert.equal(normalizeControls({lift:500}).lift,48);
 assert.equal(normalizeControls({lift:Infinity}).lift,48);
});

test('three distinct button sizes remain available in portrait and landscape',()=>{
 for(const landscape of [false,true]){
  const sizes=['small','normal','large'].map(size=>controlGeometry(normalizeControls({size}),390,400,landscape).diameter);
  assert.deepEqual(sizes,landscape?[44,60,76]:[52,68,84]);
  assert(sizes.every(size=>size>=44),'touch targets must remain usable');
 }
});

test('large raised controls stay inside a short or narrow game field',()=>{
 for(const [width,height] of [[160,80],[250,120],[312,180],[760,300]])for(const size of ['small','normal','large']){
  const geometry=controlGeometry(normalizeControls({hand:'right',size,lift:48}),width,height,true);
  assert(geometry.diameter>=44);
  assert(geometry.diameter*2+32<=width);
  assert(geometry.diameter+geometry.lift+16<=height);
  assert(geometry.lift>=0&&geometry.lift<=48);
 }
});
