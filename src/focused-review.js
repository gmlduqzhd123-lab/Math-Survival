import {generateProblem} from './math-engine.js';

const signature=problem=>problem.unit+':'+problem.operands.join(':');

export function makeReviewPlan(record,curriculum,seed=Math.floor(Math.random()*4294967296)){
 const grade=curriculum.grades.find(g=>g.grade===record.config.grade);
 const units=new Map(grade?.units.map(unit=>[unit.id,unit]));
 const wrong=record.reviewProblems.filter(row=>units.has(row.unit)&&Array.isArray(row.operands));
 const sources=[...new Map(wrong.map(row=>[row.unit+':'+row.level,row])).values()].slice(0,5);
 if(!sources.length)return [];
 const originals=new Set(wrong.map(signature));
 const pools=sources.map(source=>{
   const unit=units.get(source.unit),fresh=[],familiar=[],seen=new Set();
   const level=unit.supportedLevels.includes(source.level)?source.level:unit.supportedLevels[0];
   for(let tries=0;tries<140&&fresh.length<5;tries++){
    seed=(seed+0x9e3779b9)>>>0;
    const cfg={grade:grade.grade,unit:unit.id,level,seed,reviewVariant:true};
    const problem=generateProblem(cfg,curriculum),key=signature(problem);
    if(seen.has(key))continue;
    seen.add(key);
    const entry={unit:unit.id,level,seed,reviewKey:source.reviewKey||source.conceptId||source.id};
    (originals.has(key)?familiar:fresh).push({entry,key});
   }
   return {fresh,familiar};
 });
 const chosen=new Set(),plan=[];
 // Prefer unseen problems across all missed types. A small question pool may
 // reuse a previous problem to complete the set, while keeping each entry distinct.
 for(const phase of ['fresh','familiar']){
  while(plan.length<5){
   const count=plan.length;
   for(const pool of pools){
    while(pool[phase].length&&chosen.has(pool[phase][0].key))pool[phase].shift();
    const next=pool[phase].shift();
    if(next){chosen.add(next.key);plan.push(next.entry);}
    if(plan.length===5)break;
   }
   if(plan.length===count)break;
  }
 }
 return plan.length>=3?plan:[];
}

export function pickDueReview(units,mastery){
 let earliest;
 for(const unit of units){
  const review=mastery.due(unit.id);
  if(review&&(!earliest||review.nextDue<earliest.nextDue))earliest=review;
 }
 return earliest;
}
