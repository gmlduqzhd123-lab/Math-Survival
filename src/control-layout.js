const KEY='math-survival.controls.v1';
export function normalizeControls(value={}){
 return {hand:value?.hand==='right'?'right':'left',size:['small','normal','large'].includes(value?.size)?value.size:'normal',lift:Math.max(0,Math.min(48,Number(value?.lift)||0)),mode:value?.mode==='floating'?'floating':'fixed'};
}
export function controlGeometry(prefs,width,height,landscape=false){
 // Thumb-sized by default: phones (landscape) 76/96/120px, tablets 90/110/134px.
 const base=landscape?96:110,size=base+({small:-20,normal:0,large:24}[prefs.size]||0);
 const diameter=Math.max(44,Math.min(size,(width-32)/2,height-24));
 return {diameter,lift:Math.max(0,Math.min(prefs.lift,height-diameter-16))};
}
export function createControlLayout(r){
 let prefs=normalizeControls();try{prefs=normalizeControls(JSON.parse(localStorage.getItem(KEY)||'{}'));}catch{}
 const panels=[];
 function apply(){
  const field=document.getElementById('playfield'),box=field.getBoundingClientRect();
  const g=controlGeometry(prefs,box.width,box.height,matchMedia('(orientation:landscape) and (max-height:550px)').matches);
  document.body.dataset.moveHand=prefs.hand;document.body.dataset.joystickMode=prefs.mode;
  for(const target of [field,document.getElementById('wrap')]){target.style.setProperty('--control-size',g.diameter+'px');target.style.setProperty('--control-lift',g.lift+'px');}
 }
 function sync(){for(const panel of panels){for(const [key,value]of Object.entries(prefs))panel.querySelector('[data-control="'+key+'"]').value=value;panel.querySelector('output').textContent=prefs.lift+'px';}apply();}
 function mount(parent,prefix){
  const panel=document.createElement('fieldset');panel.className='controlSettings';
  panel.innerHTML=`<legend>터치 버튼 배치</legend><label for="${prefix}Hand">이동 버튼 위치</label><select id="${prefix}Hand" data-control="hand"><option value="left">왼쪽 이동 · 오른쪽 대시</option><option value="right">오른쪽 이동 · 왼쪽 대시</option></select><label for="${prefix}Size">버튼 크기</label><select id="${prefix}Size" data-control="size"><option value="small">작게</option><option value="normal">기본</option><option value="large">크게</option></select><label for="${prefix}Mode">조이스틱 방식</label><select id="${prefix}Mode" data-control="mode"><option value="fixed">제자리 고정</option><option value="floating">누른 곳에 나타나기</option></select><label for="${prefix}Lift">아래쪽 여백 <output></output></label><input id="${prefix}Lift" data-control="lift" type="range" min="0" max="48" step="8"><button type="button" data-reset>기본 배치로</button>`;
  panel.addEventListener('input',event=>{const key=event.target.dataset.control;if(!key)return;prefs=normalizeControls({...prefs,[key]:event.target.value});r.v2?.clearInput();sync();r.v2?.reposition();try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch{}});
  panel.querySelector('[data-reset]').onclick=()=>{prefs=normalizeControls();r.v2?.clearInput();sync();r.v2?.reposition();try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch{}};
  parent.append(panel);panels.push(panel);sync();
 }
 function observe(){new ResizeObserver(apply).observe(document.getElementById('playfield'));window.addEventListener('resize',apply);}
 return {mount,observe,apply,get preferences(){return {...prefs};}};
}
