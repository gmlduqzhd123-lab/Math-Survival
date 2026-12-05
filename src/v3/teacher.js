import {validateConfig} from '../configuration.js';
import {validRecord} from '../storage.js';
import {qrSVG} from './qr-gen.js';
import {analyzeMisconceptions,renderMisconceptionRows} from '../diagnostics.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const taskFields=['grade','domain','unit','level','auto','target','limit','combat','questionMode'];
const taskIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
function checkedTask(config,curriculum){
 const task=Object.fromEntries(taskFields.map(key=>[key,config[key]]));
 task.combat??='normal';
 const errors=validateConfig({...task,mode:'explore',character:'explorer',weapon:'storm'},curriculum);if(errors.length)throw Error(errors.join(' '));
 if(typeof task.auto!=='boolean'||!['orbs','popup'].includes(task.questionMode))throw Error('과제 설정 형식 오류');
 return task;
}
export function assignmentURL(config,curriculum,base){
 const task=checkedTask({...config,auto:!!config.auto,questionMode:config.questionMode||'orbs'},curriculum);
 const url=new URL(base);
 url.search='';url.hash='';
 url.searchParams.set('task',JSON.stringify({version:2,id:crypto.randomUUID(),...task}));
 return url.href;
}
export function readAssignment(url,curriculum){
 const raw=new URL(url).searchParams.get('task');
 if(!raw)return null;
 if(raw.length>3000)throw Error('과제 링크가 너무 깁니다.');
 const task=JSON.parse(raw);
 if(![1,2].includes(task?.version))throw Error('지원하지 않는 과제 링크입니다.');
 const safe=checkedTask(task,curriculum);
 if(task.version===1)return {...safe,assignmentId:['v1',...Object.values(safe)].join('_')};
 if(typeof task.id!=='string'||!taskIdPattern.test(task.id))throw Error('과제 번호 형식 오류');
 return {...safe,assignmentId:task.id};
}
export function mergeResults(files){const ids=new Set(),records=[],rejected=[];let duplicates=0;
 for(const file of files){try{if(new TextEncoder().encode(file.text).length>10*1024*1024)throw Error('파일이 너무 큽니다. 10MB 이하로 선택해 주세요.');const data=JSON.parse(file.text),rows=Array.isArray(data.records)?data.records:[data];for(const row of rows){if(!validRecord(row))throw Error('이 게임에서 저장한 학습 기록 파일이 아닙니다.');}for(const row of rows){if(ids.has(row.sessionId)){duplicates++;continue;}ids.add(row.sessionId);records.push(row);}}catch(e){rejected.push({file:file.name,error:e instanceof SyntaxError?'파일을 읽을 수 없어요. 자세한 기록 또는 모든 학습 기록 파일을 선택해 주세요.':e.message});}}
 const concepts={},units={},students={},wrongByStudent={};let total=0,correct=0;
 for(const r of records){const key=r.studentNo?r.studentNo+'번':'번호 없음',item=students[key]??={games:0,total:0,correct:0};item.games++;item.total+=r.answers.length;for(const a of r.answers){if(a.correct)item.correct++;else (wrongByStudent[key]??=[]).push({unit:a.unit,text:a.text,selected:a.selected,answer:a.answer});}}
 for(const r of records)for(const a of r.answers){total++;correct+=Number(a.correct);for(const [table,key]of [[units,a.unit],[concepts,a.unit+' / '+(a.type||a.typeId||'유형 미기록')]]){const item=table[key]??={total:0,correct:0,wrong:0,hints:0,review:0};item.total++;item.correct+=Number(a.correct);item.wrong+=Number(!a.correct);item.hints+=Number(!!a.hintUsed);item.review+=Number(!!a.review);}}
 return {records,rejected,duplicates,total,correct,accuracy:total?Math.round(100*correct/total):null,units,concepts,students,wrongByStudent,misconceptions:analyzeMisconceptions(records.flatMap(r=>r.answers||[]),5)};
}
export function classCSV(report){const cell=x=>'"'+String(x).replaceAll('"','""')+'"';return '\uFEFF'+[['개념','응답','정답','오답','힌트','복습'],...Object.entries(report.concepts).map(([key,v])=>[/^[=+\-@]/.test(key)?"'"+key:key,v.total,v.correct,v.wrong,v.hints,v.review])].map(row=>row.map(cell).join(',')).join('\r\n');}
export function studentCSV(report){
 const cell=x=>'"'+String(x).replaceAll('"','""')+'"',safe=x=>/^[=+\-@]/.test(String(x))?"'"+x:x;
 const rows=Object.entries(report?.students||{}).sort(([a],[b])=>(parseInt(a)||999)-(parseInt(b)||999)).map(([key,v])=>[safe(key),v.games,v.total,v.correct,Math.max(0,v.total-v.correct),v.total?Math.round(100*v.correct/v.total):'']);
 return '\uFEFF'+[['번호','게임 수','응답 수','정답 수','오답 수','정답률(%)'],...rows].map(row=>row.map(cell).join(',')).join('\r\n');
}
export function mountTeacher(r,curriculum,configFromUI){const $=id=>document.getElementById(id),root=document.createElement('details');root.id='teacherTools';root.innerHTML='<summary>🏫 교사용 과제 공유·학급 결과 합치기</summary><p>수학 탐험의 학년·단원·난이도·목표·시간을 링크로 공유합니다. 실명을 입력하지 않습니다. 결과 파일은 이 브라우저에서만 처리하며 학생의 플레이 상황을 실시간으로 보거나 다른 기기의 기록을 자동으로 가져올 수는 없습니다.</p><button id="createTask">현재 수학 설정으로 과제 링크 만들기</button><label>공유할 링크<textarea id="taskURL" readonly rows="3"></textarea></label><div class="teacherTaskActions"><button type="button" id="copyTaskURL" disabled>📋 링크 복사</button><button type="button" id="qrTaskURL" disabled>📱 과제 QR 보기</button></div><p id="taskStatus" role="status"></p><label>학생들의 모든 학습 기록 파일<input id="classFiles" type="file" multiple accept=".json,application/json"></label><p>학생이 ‘모든 학습 기록 저장’으로 받은 파일을 선택하세요. ‘틀린 문제와 해설’ 파일은 여기서 합칠 수 없어요. 같은 게임 기록은 한 번만 계산해요. 학생이 첫 화면에 번호를 넣고 플레이하면 번호별로 나눠 보여요. 한 기기를 여럿이 써도 번호로 구분돼요.</p><div id="classReport" role="status"></div><div class="teacherTaskActions"><button id="classExport" disabled>학급 통계 엑셀용 저장</button><button type="button" id="studentExport" disabled>번호별 성적표 엑셀용 저장</button><button type="button" id="classPrint" disabled>🖨️ 리포트 인쇄</button></div><button id="classClear">불러온 학급 결과 비우기</button>';$('v2Setup').append(root);let report=null;
 $('createTask').onclick=()=>{try{$('taskURL').value=assignmentURL(configFromUI(),curriculum,location.href);$('copyTaskURL').disabled=false;$('qrTaskURL').disabled=false;$('taskStatus').textContent='링크를 복사하거나 QR 코드를 띄워 학생들에게 공유하세요. 접속한 학생은 시작 버튼을 눌러 플레이합니다.';}catch(e){$('taskStatus').textContent=e.message;}};
 $('copyTaskURL').onclick=async()=>{const url=$('taskURL').value;if(!url)return;try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(url);else{$('taskURL').select();document.execCommand('copy');}$('taskStatus').textContent='과제 링크를 복사했어요!';}catch{$('taskURL').select();$('taskStatus').textContent='링크를 선택했어요. Ctrl+C로 복사하세요.';}};
 $('qrTaskURL').onclick=()=>{const url=$('taskURL').value;if(!url)return;const opener=document.activeElement;const dlg=document.createElement('dialog');dlg.className='teacherQRDialog';dlg.setAttribute('aria-labelledby','tqrTitle');dlg.innerHTML='<h3 id="tqrTitle">📱 과제 QR 코드</h3><div class="tqrWrap"></div><p class="qrUrl"></p><button type="button" class="tqrClose">닫기</button>';dlg.querySelector('.tqrWrap').innerHTML=qrSVG(url,'공유 과제 QR 코드');dlg.querySelector('.qrUrl').textContent=url;const close=()=>{if(dlg.open)dlg.close();dlg.remove();opener?.focus?.();};dlg.querySelector('.tqrClose').onclick=close;dlg.addEventListener('click',e=>{if(e.target===dlg)close();});dlg.addEventListener('cancel',e=>{e.preventDefault();close();});document.body.append(dlg);dlg.showModal();dlg.querySelector('.tqrClose').focus();};
 $('classFiles').onchange=async e=>{if(e.target.files.length>50){$('classReport').textContent='한 번에 50개 이하 파일을 선택하세요.';return;}const files=[];for(const f of e.target.files)files.push({name:f.name,text:f.size>10*1024*1024?'':await f.text()});report=mergeResults(files);
  const grades=[...new Set(report.records.map(rec=>rec.config?.grade).filter(Boolean))].sort((a,b)=>a-b);
  const renderReport=(gradeFilter='all')=>{
   const activeRecords=gradeFilter==='all'?report.records:report.records.filter(rec=>String(rec.config?.grade)===String(gradeFilter));
   const concepts={},students={},wrongByStudent={};let total=0,correct=0;
   for(const rec of activeRecords){const key=rec.studentNo?rec.studentNo+'번':'번호 없음',item=students[key]??={games:0,total:0,correct:0};item.games++;item.total+=rec.answers.length;for(const a of rec.answers){total++;if(a.correct){correct++;item.correct++;}else (wrongByStudent[key]??=[]).push({unit:a.unit,text:a.text,selected:a.selected,answer:a.answer});const cKey=a.unit+' / '+(a.type||a.typeId||'유형 미기록'),cItem=concepts[cKey]??={total:0,correct:0,wrong:0,hints:0,review:0};cItem.total++;cItem.correct+=Number(a.correct);cItem.wrong+=Number(!a.correct);cItem.hints+=Number(!!a.hintUsed);cItem.review+=Number(!!a.review);}}
   const accuracy=total?Math.round(100*correct/total):null;
   $('classReport').replaceChildren();
   if(grades.length){const bar=document.createElement('div');bar.className='classFilterRow';bar.innerHTML='<label>학년 필터 <select id="classGradeFilter"><option value="all">전체 학년</option>'+grades.map(g=>`<option value="${g}" ${String(gradeFilter)===String(g)?'selected':''}>${g}학년</option>`).join('')+'</select></label>';$('classReport').append(bar);bar.querySelector('#classGradeFilter').onchange=ev=>renderReport(ev.target.value);}
   const summary=document.createElement('div');summary.className='classSummaryCard';summary.textContent=`기록 ${activeRecords.length}개 · 중복 ${report.duplicates}개 · 제외 파일 ${report.rejected.length}개 · 정답 ${correct}/${total} · ${accuracy??'응답 없음'}${accuracy===null?'':'%'}`;$('classReport').append(summary);
   const misList=analyzeMisconceptions(activeRecords.flatMap(rec=>rec.answers||[]),5);
   if(misList.length){const mBox=document.createElement('div');mBox.className='classMisconceptions';mBox.innerHTML='<h4 class="classSectionTitle">🔍 학급 자주 하는 실수 TOP '+misList.length+'</h4>'+renderMisconceptionRows(misList);$('classReport').append(mBox);}
   const weakEntries=Object.entries(concepts).sort(([,a],[,b])=>(b.wrong-a.wrong)||(b.wrong/Math.max(1,b.total)-a.wrong/Math.max(1,a.total))).slice(0,5);
   if(weakEntries.length){const h=document.createElement('h4');h.className='classSectionTitle';h.textContent='⚠️ 취약 개념 TOP '+weakEntries.length;$('classReport').append(h);for(const [key,item]of weakEntries){const row=document.createElement('div');row.className='weakConceptRow';const pct=item.total?Math.round(100*item.wrong/item.total):0;row.innerHTML=`<strong>${esc(key)}</strong><span>오답 ${item.wrong}/${item.total} (${pct}%) · 힌트 ${item.hints} · 복습 ${item.review}</span><div class="weakConceptBar"><span style="width:${pct}%"></span></div>`;$('classReport').append(row);}}
   const studentEntries=Object.entries(students).sort(([a],[b])=>(parseInt(a)||999)-(parseInt(b)||999));
   if(studentEntries.length){const h=document.createElement('h4');h.className='classSectionTitle';h.textContent='👤 번호별 학습 현황 (번호를 눌러 오답 상세 보기)';const tbl=document.createElement('table');tbl.className='classTable';tbl.innerHTML='<thead><tr><th>번호</th><th>게임</th><th>정답/전체</th><th>정답률</th></tr></thead><tbody>'+studentEntries.map(([key,item])=>{const pct=item.total?Math.round(100*item.correct/item.total):0;return `<tr><td><button type="button" class="studentDetailBtn" data-student-key="${esc(key)}">${esc(key)}</button></td><td>${item.games}회</td><td>${item.correct}/${item.total}</td><td>${item.total?pct+'%':'-'}</td></tr>`;}).join('')+'</tbody>';const detail=document.createElement('div');detail.id='studentDetail';detail.className='studentDetailCard';detail.hidden=true;tbl.addEventListener('click',ev=>{const btn=ev.target.closest('.studentDetailBtn');if(!btn)return;const key=btn.dataset.studentKey,list=wrongByStudent[key];if(!students[key])return;if(!detail.hidden&&detail.dataset.studentKey===key){detail.hidden=true;return;}detail.dataset.studentKey=key;detail.hidden=false;detail.innerHTML=`<strong>👤 ${esc(key)} 오답 상세</strong>`+(list?.length?`<ul>${list.slice(0,20).map(w=>`<li>${esc(w.text)} · 내 답 ${esc(w.selected)} → 정답 ${esc(w.answer)}</li>`).join('')}</ul>`:'<p>틀린 문제가 없어요!</p>');});$('classReport').append(h,tbl,detail);}
   for(const item of report.rejected){const line=document.createElement('p');line.textContent=item.file+': '+item.error;$('classReport').append(line);}
  };
  renderReport('all');$('classExport').disabled=!report.records.length;$('studentExport').disabled=!report.records.length;$('classPrint').disabled=!report.records.length;};
 $('classExport').onclick=()=>{if(!report)return;const url=URL.createObjectURL(new Blob([classCSV(report)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='math-survival-class-concepts.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};$('studentExport').onclick=()=>{if(!report)return;const url=URL.createObjectURL(new Blob([studentCSV(report)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='math-survival-class-students.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};$('classPrint').onclick=()=>window.print();$('classClear').onclick=()=>{report=null;$('classFiles').value='';$('classReport').replaceChildren();$('classExport').disabled=true;$('studentExport').disabled=true;$('classPrint').disabled=true;};
 try{
  const task=readAssignment(location.href,curriculum);
  if(!task)return null;
  $('mode').value='explore';
  for(const key of ['grade','domain','unit']){$(key).value=task[key];$(key).dispatchEvent(new Event('change',{bubbles:true}));}
  for(const [key,id]of Object.entries({level:'mathLevel',target:'target',limit:'limit',combat:'difficulty',questionMode:'questionMode'}))$(id).value=task[key];
  $('autoLevel').checked=task.auto;
  $('mode').dispatchEvent(new Event('change',{bubbles:true}));
  const unitName=task.unit==='all'?'선택 영역 전체':curriculum.grades.flatMap(g=>g.units).find(u=>u.id===task.unit)?.name||task.unit;
  $('taskStatus').textContent=`📌 선생님 과제 · ${task.grade}학년 ${unitName} · 목표 ${task.target}문항 · ${task.limit?'제한 '+task.limit+'초':'시간 무제한'} · ${task.questionMode==='popup'?'문제 팝업':'답안 버튼'}`;
  return task;
 }catch(e){$('taskStatus').textContent='과제 링크를 적용하지 않았습니다. '+e.message;return null;}
}
