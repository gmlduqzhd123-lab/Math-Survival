import {renderQuestionVisual} from '../question-visual.js';
export class RewardLedger {
 constructor(){this.ids=new Set();}
 claim(id){if(typeof id!=='string'||!id||this.ids.has(id))return false;this.ids.add(id);return true;}
 clear(){this.ids.clear();}
}
export function energyReward(correct,passiveLevel=0){return correct?12+Math.max(0,Math.min(5,passiveLevel))*2:0;}
// The math shield only softens hits; a boss whose health reaches 0 still falls.
export function bossDamage(hp,amount,shield){return shield>0?hp-amount*.2:hp-amount;}
const STRATEGY_HINTS={
 add:'일의 자리부터 차례로 더해 보세요. 합이 10이 넘으면 받아올림을 잊지 마세요.',
 subtract:'큰 수에서 작은 수를 빼고 받아내림이 필요한지 먼저 살펴보세요.',
 multiply:'몇 묶음이 몇 번 있는지 곱셈구구나 같은 수의 덧셈을 떠올려 보세요.',
 divide:'나누는 수에 어떤 수를 곱하면 나누어지는 수가 될지 거꾸로 생각해 보세요.',
 fraction:'분모는 그대로 두고 분자끼리만 더해 보세요.',
 unlikeFraction:'두 분모의 공통분모를 먼저 찾아 통분한 뒤 분자를 더해 보세요.',
 fractionMultiply:'분수는 분자끼리, 분모끼리 곱한 뒤 약분할 수 있는지 살펴보세요.',
 fractionDivide:'분수의 나눗셈은 나누는 분수의 분모와 분자를 뒤집어 곱해요.',
 decimal:'소수점 자리를 나란히 맞춘 뒤 같은 자리끼리 더해 보세요.',
 decimalSubtract:'소수점 자리를 나란히 맞춘 뒤 같은 자리끼리 빼 보세요.',
 decimalMultiply:'먼저 자연수처럼 곱한 뒤 전체 소수점 아래 자릿수를 세어 보세요.',
 decimalDivide:'두 수의 소수점을 같은 칸 수만큼 옮겨 자연수 나눗셈으로 바꿔 보세요.',
 length:'1미터와 센티미터 사이의 단위 관계를 먼저 떠올려 보세요.',
 time:'1분이 몇 초인지 떠올리고 분 수만큼 곱해 보세요.',
 area:'직사각형의 넓이는 가로와 세로의 길이를 곱해서 구해요.',
 volume:'직육면체의 부피는 가로, 세로, 높이를 모두 곱해서 구해요.',
 angle:'삼각형의 세 각을 모두 더하면 항상 같은 값이 된다는 성질을 떠올려 보세요.',
 shapes:'도형의 변이나 곧은 선을 한 꼭짓점부터 차례로 짚어 세어 보세요.',
 patterns:'앞의 수들이 일정하게 얼마씩 커지거나 작아지는지 규칙을 찾아보세요.',
 average:'주어진 수를 모두 더한 뒤 자료의 개수로 나누어 보세요.',
 percent:'전체 기준에 대한 비율만큼 곱하거나 100등분해서 생각해 보세요.',
 ratio:'비의 앞항이 몇 배 되었는지 찾고 뒤항에도 같은 배를 해 보세요.',
 decimalPlace:'소수 첫째 자리 숫자는 0.1 조각이 몇 개 모였는지 나타내요.',
 fractionSubtract:'분모는 그대로 두고 앞 분자에서 뒤 분자를 빼 보세요.',
 unlikeSubtract:'두 분모의 공통분모를 찾아 통분한 뒤 분자끼리 빼 보세요.',
 tableCount:'표에서 각 항목의 수를 확인한 뒤 묻는 조건에 맞게 계산해 보세요.',
 pictureGraph:'그림 하나가 나타내는 수와 각 줄의 그림 개수를 세어 보세요.',
 barGraph:'막대 끝에 적힌 값이나 눈금을 먼저 읽고 묻는 값을 계산해 보세요.',
 lineGraph:'꺾은선그래프에서 묻는 시각의 점 위치를 따라가 값을 읽어 보세요.',
 percentGraph:'전체 비율은 항상 100%입니다. 주어진 항목을 빼면 빈칸 비율이 나와요.',
 correspondence:'대응 관계 식의 빈칸 자리에 주어진 수를 넣어 계산해 보세요.',
 commonDivisor:'두 수의 약수를 각각 구한 뒤 공통된 약수 가운데 가장 큰 수를 찾아보세요.',
 commonMultiple:'두 수의 배수를 차례로 나열하거나 곱을 최대공약수로 나누어 가장 작은 공통 배수를 찾아보세요.',
 probability:'전체 경우의 수 분의 원하는 사건이 일어나는 경우의 수로 나타내 보세요. 가능성은 0부터 1 사이입니다.'
};
export function strategyHint(problem){
 return STRATEGY_HINTS[problem?.type]||'문제에서 구하려는 값과 주어진 수의 관계를 차례대로 정리해 보세요.';
}
export function createMathCombat(r){const ledger=new RewardLedger();let popup=false,returnPaused=false;
 function start(config){ledger.clear();popup=config.questionMode==='popup'&&config.gameMode!=='dungeon';r.state.mathEnergy=0;r.state.mathRewards=0;hide();}
 function hide(){const panel=document.getElementById('mathPopup');if(panel)panel.hidden=true;r.state.mathPopup=false;}
 function damage(e,amount){e.hp=bossDamage(e.hp,amount,e.mathShield||0);}
 function attachBoss(e){if(e.mathShield==null){e.mathShield=2+(e.midBoss?0:1);e.maxMathShield=e.mathShield;}}
 function award(problem,correct){if(!ledger.claim(problem.instanceId))return false;if(correct){const energy=energyReward(true,r.v3.weapons.passives.energy);r.state.mathEnergy=Math.min(100,r.state.mathEnergy+energy);r.state.mathRewards++;r.v3?.content?.addGold?.((r.state.combo||0)>=3?5:3);for(const boss of r.enemies)if(boss.boss&&boss.mathShield>0){boss.mathShield--;if(!boss.mathShield)r.showToast('수학 보호막 해제!');}}return true;}
 function present(problem){
  if(!popup)return;
  const s=r.state,study=s.mode==='explore';
  returnPaused=s.paused;s.mathPopup=true;s.paused=true;r.v2.clearInput();
  document.getElementById('mathPopup').hidden=false;
  document.getElementById('popupQuestion').textContent=problem.text;
  renderQuestionVisual(problem,document.getElementById('popupVisual'));
  document.getElementById('popupProgress').textContent=study?r.v2.exploreProgress():'수학 휴식 시간 · 전투와 타이머가 멈췄어요';
  document.getElementById('popupMenuBtn').hidden=!study;
  document.getElementById('popupHint').textContent='💡 힌트 보기';
  document.getElementById('popupContinue').hidden=true;
  const explain=document.getElementById('popupExplain'),options=document.getElementById('popupOptions');
  explain.textContent='';delete explain.dataset.result;
  options.replaceChildren(...problem.options.map(value=>{
   const button=document.createElement('button');button.textContent=value;
   button.addEventListener('click',()=>{
    if(!s.running||!s.mathPopup||!s.quizActive)return;
    const correct=r.v2.isCorrect(value,problem.answer);
    s.paused=false;
    r.resolveAnswer({value,correct,explain:problem.explain});
    if(s.quizActive){s.paused=true;return;}
    explain.textContent=(correct?'✅ 정답! ':'💡 오답 · ')+problem.explain;
    explain.dataset.result=correct?'correct':'wrong';
   });
   return button;
  }));
  options.firstElementChild?.focus();
 }
 function afterAnswer(){
  const s=r.state;if(!s.mathPopup)return false;
  const response=r.v2.answers.at(-1),problem=s.problem;
  for(const button of document.querySelectorAll('#popupOptions button')){
   button.disabled=true;
   if(problem&&r.v2.isCorrect(button.textContent,problem.answer))button.dataset.state='correct';
   else if(response?.instanceId===problem?.instanceId&&response?.selected===button.textContent)button.dataset.state='wrong';
  }
  s.explanationPending=true;s.paused=true;
  const next=document.getElementById('popupContinue');
  next.textContent=s.mode==='explore'
   ?r.v2.answers.length>=r.v2.config.target?'해설 확인 · 결과 보기':'해설 확인 · 다음 문제'
   :'해설 확인 · 전투 계속';
  next.hidden=false;next.focus();return true;
 }
 function hint(){if(!r.state.running||!r.state.quizActive||!r.state.problem)return;const p=r.state.problem,target=document.getElementById(r.state.mathPopup?'popupExplain':'explanation');if((p.hintStep||0)<1){p.hintStep=1;p.hintUsed=true;target.textContent='💡 힌트: '+strategyHint(p);const hintBtn=document.getElementById('popupHint');if(r.state.mathPopup&&hintBtn)hintBtn.textContent='💡 풀이 보기';}else{p.hintStep=2;p.hintUsed=true;r.state.hintUntil=r.gameNow()+6000;target.textContent='💡 풀이: '+p.explain;}}
 function continuePopup(){
  const s=r.state;if(!s.mathPopup||!s.explanationPending)return;
  hide();document.getElementById('popupContinue').hidden=true;
  if(s.mode==='explore'){r.v2.continueExplore();return;}
  s.explanationPending=false;s.paused=returnPaused||s.levelUpPending||s.merchantOpen||r.v2.playUI.isOpen;
  if(s.levelUpQueue>0&&!s.levelUpPending)r.openLevelUpPanel();
 }
 function mount(){
  const panel=document.createElement('section');panel.id='mathPopup';panel.className='panel hiddenPopup';panel.hidden=true;
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','popupQuestion');
  panel.innerHTML='<div class="card"><h2 id="popupQuestion"></h2><div id="popupVisual" hidden></div><p id="popupProgress"></p><p class="answerKeyHint">방향키로 답 고르기 · Enter로 선택</p><div id="popupOptions" class="grid"></div><div class="popupActions"><button id="popupHint">💡 힌트 보기</button><button id="popupMenuBtn" type="button" aria-haspopup="dialog" aria-controls="playMenu" hidden>☰ 게임 메뉴</button></div><p id="popupExplain" role="status"></p><button id="popupContinue" hidden>해설 확인 · 전투 계속</button></div>';
  document.body.append(panel);
  document.getElementById('popupHint').addEventListener('click',hint);
  document.getElementById('popupMenuBtn').addEventListener('click',()=>r.v2.pause());
  document.getElementById('popupContinue').addEventListener('click',continuePopup);
 const button=document.createElement('button');button.id='mathHintBtn';button.textContent='💡 수학 힌트·해설';button.addEventListener('click',hint);document.getElementById('gameDetails').append(button);
 }
 return {start,award,present,afterAnswer,mount,hide,hint,damage,attachBoss,ledger,get popup(){return popup;}};
}
