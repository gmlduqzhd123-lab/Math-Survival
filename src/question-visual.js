// Only generator-owned numeric values are interpolated; records never supply markup.
export function renderQuestionVisual(problem,element){
 const [a,b]=problem.operands;let html='';
 if(problem.type==='tableCount')html=`<table><caption>분류한 자료</caption><tr><th>종류</th><th>사과</th><th>배</th></tr><tr><th>개수</th><td>${a}</td><td>${b}</td></tr></table>`;
 if(problem.type==='pictureGraph')html=`<table><caption>○ 한 개는 자료 1개</caption><tr><th>사과</th><td>${'○'.repeat(a)}</td></tr><tr><th>배</th><td>${'○'.repeat(b)}</td></tr></table>`;
 const svg=(content,cls='',vb='0 0 400 80')=>`<svg${cls?` class="${cls}"`:''} viewBox="${vb}" role="img" aria-label="문제에 제시된 그림 자료"><defs><pattern id="qvHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#dfb557"/><line x1="0" y1="0" x2="0" y2="8" stroke="#8a5a12" stroke-width="2.5"/></pattern></defs>${content}</svg>`;
 if(problem.type==='barGraph'){const max=Math.max(a,b),w=n=>n/max*260;html=svg(`<text x="0" y="24">월요일</text><rect x="65" y="8" width="${w(a)}" height="22" fill="#538d78" stroke="#2f4a2e" stroke-width="1.5"/><text x="${70+w(a)}" y="24">${a}명</text><text x="0" y="62">화요일</text><rect x="65" y="46" width="${w(b)}" height="22" fill="url(#qvHatch)" stroke="#8a5a12" stroke-width="1.5"/><text x="${70+w(b)}" y="62">${b}명</text>`);}
 if(problem.type==='lineGraph'){const y=65-a/(a+b)*50;html=svg(`<path d="M40 5 V65 H360" fill="none" stroke="#4e7460"/><path d="M100 ${y} L290 15" fill="none" stroke="#427d69" stroke-width="3"/><circle cx="100" cy="${y}" r="4" fill="#427d69"/><circle cx="290" cy="15" r="4" fill="#427d69"/><text x="110" y="${y}">${a}명</text><text x="300" y="18">${a+b}명</text><text x="80" y="79">오전</text><text x="270" y="79">오후</text>`);}
 if(problem.type==='percentGraph'){html=problem.grade===5?svg(`<rect x="0" y="10" width="400" height="36" fill="url(#qvHatch)" stroke="#8a5a12" stroke-width="1.5"/><rect x="0" y="10" width="${a*4}" height="36" fill="#538d78" stroke="#2f4a2e" stroke-width="1.5"/><text x="8" y="69">■ 축구 ${a}% / ▤ 농구 □% · 전체 100%</text>`):svg(`<circle cx="45" cy="40" r="30" fill="url(#qvHatch)" stroke="#8a5a12" stroke-width="1.5"/><circle cx="45" cy="40" r="15" fill="none" stroke="#538d78" stroke-width="30" stroke-dasharray="${a/100*2*Math.PI*15} ${2*Math.PI*15}" transform="rotate(-90 45 40)"/><circle cx="45" cy="40" r="30" fill="none" stroke="#2f4a2e" stroke-width="1.5"/><text x="95" y="35">■ 축구 ${a}%</text><text x="95" y="58">▤ 농구 □% · 전체 100%</text>`);}
 if(problem.type==='shapes'){
  const sides=Math.max(3,Math.min(6,Number(a)||3)),orient=Number(b)||0,rot=orient===0?-Math.PI/2:orient===1?-Math.PI/2+0.55:Math.PI/2;
  const pts=Array.from({length:sides},(_,i)=>{const ang=rot+(i*2*Math.PI)/sides;return [+(180+Math.cos(ang)*22).toFixed(1),+(32+Math.sin(ang)*22).toFixed(1)];});
  const poly=pts.map(p=>p.join(',')).join(' '),dots=pts.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.8" fill="#2f4a2e"/>`).join('');
  html=svg(`<polygon points="${poly}" fill="#e5f4d8" stroke="#2f4a2e" stroke-width="2.5"/>${dots}`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='angle'){
  html=svg(`<polygon points="95,54 265,54 170,10" fill="#fff0c8" stroke="#2f4a2e" stroke-width="2.2"/><text x="114" y="48" font-size="12" font-weight="700" fill="#2f4a2e">${a}°</text><text x="220" y="48" font-size="12" font-weight="700" fill="#2f4a2e">${b}°</text><text x="170" y="28" text-anchor="middle" font-size="12" font-weight="800" fill="#c6362b">□°</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='area'){
  html=svg(`<rect x="115" y="8" width="120" height="36" fill="#dcefff" stroke="#2666b0" stroke-width="2"/><text x="175" y="60" text-anchor="middle" font-size="12" font-weight="700" fill="#253e3b">가로 ${a} cm</text><text x="244" y="30" font-size="12" font-weight="700" fill="#253e3b">세로 ${b} cm</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='volume'){
  const c=problem.operands[2];
  html=svg(`<polygon points="145,10 215,10 235,22 165,22" fill="#fff0c8" stroke="#2f4a2e" stroke-width="1.8"/><polygon points="145,10 165,22 165,50 145,38" fill="#bfe3a6" stroke="#2f4a2e" stroke-width="1.8"/><polygon points="165,22 235,22 235,50 165,50" fill="#dcefff" stroke="#2f4a2e" stroke-width="1.8"/><text x="200" y="62" text-anchor="middle" font-size="11" font-weight="700" fill="#253e3b">가로 ${a} · 세로 ${b}</text><text x="243" y="40" font-size="11" font-weight="700" fill="#253e3b">높이 ${c}cm</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='fraction'){
  const d=Math.max(1,Number(problem.operands[2])||1),w=300,x0=30;
  let segs='';
  if(d<=24){
   const sw=w/d;
   for(let i=0;i<d;i++){
    const fill=i<a?'#538d78':i<a+b?'url(#qvHatch)':'#fffdf7';
    segs+=`<rect x="${x0+i*sw}" y="8" width="${sw}" height="24" fill="${fill}" stroke="#2f4a2e" stroke-width="1.2"/>`;
   }
  }else{
   const w1=Math.min(w,a/d*w),w2=Math.min(w-w1,b/d*w);
   segs=`<rect x="${x0}" y="8" width="${w}" height="24" fill="#fffdf7" stroke="#2f4a2e" stroke-width="1.5"/><rect x="${x0}" y="8" width="${w1}" height="24" fill="#538d78" stroke="#2f4a2e" stroke-width="1.2"/><rect x="${x0+w1}" y="8" width="${w2}" height="24" fill="url(#qvHatch)" stroke="#8a5a12" stroke-width="1.2"/>`;
  }
  html=svg(`${segs}<text x="180" y="54" text-anchor="middle" font-size="13" font-weight="700" fill="#253e3b">■ ${a}/${d}  +  ▤ ${b}/${d}  =  ?</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='fractionSubtract'){
  const d=Math.max(1,Number(problem.operands[2])||1),w=300,x0=30,rem=Math.max(0,a-b);
  let segs='';
  if(d<=24){
   const sw=w/d;
   for(let i=0;i<d;i++){
    const fill=i<rem?'#538d78':i<a?'url(#qvHatch)':'#fffdf7';
    segs+=`<rect x="${x0+i*sw}" y="8" width="${sw}" height="24" fill="${fill}" stroke="#2f4a2e" stroke-width="1.2"/>`;
   }
  }else{
   const w1=Math.min(w,rem/d*w),w2=Math.min(w-w1,b/d*w);
   segs=`<rect x="${x0}" y="8" width="${w}" height="24" fill="#fffdf7" stroke="#2f4a2e" stroke-width="1.5"/><rect x="${x0}" y="8" width="${w1}" height="24" fill="#538d78" stroke="#2f4a2e" stroke-width="1.2"/><rect x="${x0+w1}" y="8" width="${w2}" height="24" fill="url(#qvHatch)" stroke="#8a5a12" stroke-width="1.2"/>`;
  }
  html=svg(`${segs}<text x="180" y="54" text-anchor="middle" font-size="13" font-weight="700" fill="#253e3b">■+▤ ${a}/${d}  −  ▤ ${b}/${d}  =  ?</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='decimalPlace'){
  const n=Math.max(0,Math.min(10,Number(a)||0)),x0=50,sw=26;let segs='';
  for(let i=0;i<10;i++)segs+=`<rect x="${x0+i*sw}" y="8" width="${sw}" height="24" fill="${i<n?'#538d78':'#fffdf7'}" stroke="#2f4a2e" stroke-width="1.3"/>`;
  html=svg(`${segs}<text x="50" y="50" font-size="11" font-weight="700" fill="#425d53">0</text><text x="180" y="52" text-anchor="middle" font-size="12" font-weight="700" fill="#253e3b">1을 10등분(한 칸 0.1) · 색칠 ${n/10}</text><text x="305" y="50" font-size="11" font-weight="700" fill="#425d53">1</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='length'){
  html=svg(`<rect x="35" y="14" width="290" height="18" rx="4" fill="#fff0c8" stroke="#2f4a2e" stroke-width="1.8"/><path d="M35 32 V38 M107 26 V32 M180 24 V32 M252 26 V32 M325 32 V38" stroke="#2f4a2e" stroke-width="1.5"/><text x="180" y="54" text-anchor="middle" font-size="12" font-weight="700" fill="#253e3b">1 m = 100 cm  ·  ${a} m = □ cm</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='time'){
  html=svg(`<circle cx="72" cy="30" r="20" fill="#fff0c8" stroke="#2f4a2e" stroke-width="2"/><line x1="72" y1="30" x2="72" y2="16" stroke="#c6362b" stroke-width="2.2" stroke-linecap="round"/><line x1="72" y1="30" x2="82" y2="30" stroke="#2f4a2e" stroke-width="2" stroke-linecap="round"/><rect x="112" y="16" width="210" height="24" rx="8" fill="#dcefff" stroke="#2666b0" stroke-width="1.6"/><text x="217" y="33" text-anchor="middle" font-size="12" font-weight="700" fill="#253e3b">1분 = 60초  ·  ${a}분 = □초</text>`,'qvCompact','0 0 360 64');
 }
 if(problem.type==='probability'){
  const red=Math.max(0,Number(a)||0),total=Math.max(1,Number(b)||2),gap=Math.min(40,180/total),start=180-((total-1)*gap)/2;let balls='';
  for(let i=0;i<total;i++){const fill=i<red?'#d9483b':'#d6ebd9';balls+=`<circle cx="${start+i*gap}" cy="22" r="12" fill="${fill}" stroke="#2f4a2e" stroke-width="1.8"/>`;}
  html=svg(`<rect x="120" y="6" width="120" height="32" rx="10" fill="#fffaf0" stroke="#9fbcae" stroke-width="1.5"/>${balls}<text x="180" y="56" text-anchor="middle" font-size="12" font-weight="700" fill="#253e3b">● 빨강 ${red}개 / 전체 ${total}개 · 가능성 = ?</text>`,'qvCompact','0 0 360 64');
 }
 element.innerHTML=html;element.hidden=!html;
}
