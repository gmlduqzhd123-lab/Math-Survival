const KEY='math-survival.audio-focus.v1';
export function focusMusic(state,clock,hasAnswers,enabled=true){
 return enabled&&!!state.running&&!!(state.quizActive||state.explanationPending||(hasAnswers&&clock>=state.lastQuiz&&clock-state.lastQuiz<6000));
}
// Separate from saved volume and mute; works with both the recording and world music.
export function createAudioFocus(r){
 let enabled=true,context=null,node=null,target=null;const controls=[];
 try{enabled=localStorage.getItem(KEY)!=='off';}catch{}
 function update(){
  if(!context||context.state==='closed'||!node)return;
  const next=focusMusic(r.state,r.clock,r.v2.answers.length>0,enabled)?.38:1;
  if(target===next)return;
  target=next;
  const now=context.currentTime,gain=node.gain,current=gain.value;
  gain.cancelScheduledValues(now);
  // Start from the current level. A ramp otherwise starts at the last scheduled event.
  gain.setValueAtTime(current,now);
  gain.linearRampToValueAtTime(next,now+(next<1?.35:.8));
 }
 function setEnabled(value){enabled=!!value;for(const input of controls)input.checked=enabled;try{localStorage.setItem(KEY,enabled?'on':'off');}catch{}update();}
 function mount(){for(const [parent,id]of [[document.getElementById('homeSettings'),'homeMusicFocus'],[document.getElementById('playPreferences'),'menuMusicFocus']]){
  const label=document.createElement('label');label.className='check';label.innerHTML='<input type="checkbox" id="'+id+'">문제를 풀 때 배경음악 작게';const input=label.querySelector('input');input.checked=enabled;input.onchange=()=>setEnabled(input.checked);controls.push(input);parent.append(label);
 }}
 return {mount,update,setEnabled,attach(ctx,gain){context=ctx;node=gain;target=null;update();},get enabled(){return enabled;},get target(){return target;}};
}
