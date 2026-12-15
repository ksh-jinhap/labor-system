import {todaySeoul,monthNow,monthShift,monthName,monthOf,addDays,daysBetween,dateLong,displayDate,dueLabel,dueBucket,offsetLabel,calendarDays} from './lib/dates.js';
import {isCloud,sessionAvailable,signIn,recoverSession,signOut,getSnapshot,saveSnapshotCache,syncRevision,saveTask,removeTask,saveTemplate,removeTemplate,startProcess,updateRun,deleteRun,getTraffic,getCloudHost,downloadJson} from './lib/store.js';
import {monthlyFocus} from './data/monthly-focus.js';

const app=document.getElementById('app');
const ui={view:(location.hash.replace('#/','')||'dashboard'),month:monthNow(),day:todaySeoul(),search:'',taskStatus:'all',taskCategory:'all',alert:'seven',templateId:null,modal:null,stepDraft:[],busy:false,drawer:false,toast:'',lastSync:null,snapshot:null,user:null,boot:true};
const TABS={dashboard:'이번 달 대시보드',calendar:'업무 달력',tasks:'전체 업무',processes:'프로세스 관리',settings:'설정 · 백업'};
const STATUS={todo:'예정',doing:'진행 중',done:'완료'};
const PRIORITY={low:'낮음',normal:'보통',high:'높음'};
const CATEGORIES=['노사협의회','금속노조','교섭','협약','근로조건','현장','인사','분쟁','쟁의','노사관리','운영','법규','관리','노무관리','조합활동'];
const ALERTS=[['late','기한 초과'],['one','1일 이내'],['three','3일 이내'],['seven','7일 이내'],['month','1개월 이내']];
const icon={dashboard:'◫',calendar:'▦',tasks:'☷',processes:'◇',settings:'⚙'};
const esc=(s='')=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(s)=>esc(s);
const k=(x)=>encodeURIComponent(String(x));
const clone=(o)=>JSON.parse(JSON.stringify(o));
const get=(type,id)=>ui.snapshot?.[type]?.find(x=>x.id===id);
const sorted=(items)=>[...(items||[])].sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date)));
const pending=(task)=>task.status!=='done';
const confirmed=(task)=>!task.is_sample;
const upcoming=()=>sorted((ui.snapshot?.tasks||[]).filter(t=>pending(t)&&confirmed(t)));
const monthTasks=()=>sorted((ui.snapshot?.tasks||[]).filter(t=>monthOf(t.due_date)===ui.month));
const nextActiveMonth=()=>sorted((ui.snapshot?.tasks||[]).filter(t=>t.due_date>=todaySeoul()))[0]?.due_date?.slice(0,7)||'2027-01';
const tooltip=(content)=>`<span class="info-tip"><button type="button" class="info-button" title="자세한 설명" aria-label="자세한 설명">!</button><span class="info-pop">${esc(content)}</span></span>`;
const button=(text,action,extra='',cls='btn btn-primary')=>`<button type="button" class="${cls}" data-action="${action}" ${extra}>${text}</button>`;
const tag=(text,tone='muted')=>`<span class="tag tag-${tone}">${esc(text)}</span>`;
const dateChip=(t)=>{const n=daysBetween(todaySeoul(),t.due_date);return `<span class="date-chip ${n<0?'late':n<=3?'soon':''}">${esc(dueLabel(t.due_date))}</span>`;};
const ownerName=(id)=>id?ui.snapshot?.members?.find(m=>m.user_id===id)?.display_name||'지정 사용자':'미지정';
const taskStatusBadge=(t)=>tag(STATUS[t.status]||t.status,t.status==='done'?'green':t.status==='doing'?'blue':'muted');
const alertCount=(n)=>upcoming().filter(t=>n==='late'?daysBetween(todaySeoul(),t.due_date)<0:daysBetween(todaySeoul(),t.due_date)>=0&&daysBetween(todaySeoul(),t.due_date)<=({one:1,three:3,seven:7,month:30}[n])).length;
function toast(message){ui.toast=String(message);const old=document.querySelector('.toast');old?.remove();const el=document.createElement('div');el.className='toast';el.textContent=ui.toast;document.body.append(el);setTimeout(()=>el.remove(),4300);}
function monthFocus(){const m=ui.month.slice(5);return ui.month.startsWith('2027')?monthlyFocus[m]:null;}
function saveLocal(){if(ui.snapshot)saveSnapshotCache(ui.snapshot);}
function loading(toggle){ui.busy=toggle;document.body.classList.toggle('is-busy',toggle);}
function refreshUI(){render();}
function currentUserName(){return ui.user?.display_name||'사용자';}
function statusBanner(){return isCloud?`<span class="cloud-state"><i class="dot online"></i> Supabase 연결</span>`:`<span class="cloud-state demo-state"><i class="dot"></i> 체험 모드 · 현재 기기에만 저장</span>`;}

function renderLogin(){
 app.innerHTML=`<main class="login-layout"><section class="login-aside"><div class="login-graphic">◇</div><div class="eyebrow light">LABOR DESK / MEMBERS ONLY</div><h1>노사관계 업무를<br><em>놓치지 않도록.</em></h1><p>금속노조 대응부터 노사협의회, 교섭, 협약 관리까지. 기한과 절차를 한 화면에서 관리합니다.</p><div class="login-points"><span>✓ 최대 3명 접근</span><span>✓ 승인 사용자만 열람</span><span>✓ 저전송 설계</span></div></section><section class="login-form-outer"><div class="login-card"><span class="mini-label">PRIVATE WORKSPACE</span><h2>계정 로그인</h2><p>등록된 사용자만 시스템에 접근할 수 있습니다.</p><form id="login-form" class="stacked-form"><label>로그인 ID<input name="email" type="email" autocomplete="username" required placeholder="계정 ID 입력" /></label><label>비밀번호<input name="password" type="password" autocomplete="current-password" required placeholder="비밀번호 입력" /></label><button type="submit" class="btn btn-primary large">안전하게 로그인 →</button></form><div class="small-note">새 사용자 등록은 Supabase 관리 화면에서만 할 수 있습니다.</div></div></section></main>`;
}
function sidebar(){
 const links=Object.entries(TABS).map(([id,label])=>`<button class="side-link ${ui.view===id?'selected':''}" data-action="nav" data-page="${id}"><span class="nav-symbol">${icon[id]}</span><span>${label}</span>${id==='tasks'?`<span class="small-counter">${ui.snapshot?.tasks.filter(t=>pending(t)&&confirmed(t)).length||0}</span>`:''}</button>`).join('');
 return `<aside class="sidebar ${ui.drawer?'open':''}"><div class="brand"><div class="brand-symbol">L<span>.</span></div><div><strong>LABOR DESK</strong><small>노사·노무 운영 시스템</small></div></div><div class="side-caption">WORKSPACE</div><nav>${links}</nav><div class="sidebar-bottom"><div class="sidebar-tip"><div class="tip-icon">ⓘ</div><strong>전송량 절감 모드</strong><p>자동 반복 조회 없이 변경 사항만 저장합니다. 다른 사용자의 수정은 동기화 버튼으로 확인하세요.</p></div><div class="sidebar-user"><span class="avatar">${esc(currentUserName().slice(0,1))}</span><div class="grow"><b>${esc(currentUserName())}</b><small>${ui.user?.role==='owner'?'관리자':'등록 사용자'}</small></div><button data-action="logout" class="logout" title="로그아웃">⎋</button></div></div></aside>`;
}
function shell(content){
 return `${sidebar()}${ui.drawer?'<div class="drawer-backdrop" data-action="drawer"></div>':''}<div class="mainarea"><header class="topbar"><button class="mobile-menu" data-action="drawer" aria-label="메뉴">☰</button><div class="crumb">WORKSPACE <span>/</span> ${esc(TABS[ui.view]||TABS.dashboard)}</div><div class="top-actions">${statusBanner()}<span class="sync-time">${ui.lastSync?'동기화 '+ui.lastSync:'동기화 전'}</span><button class="btn btn-outline btn-sm" data-action="sync" title="다른 사용자의 수정 내용 확인">↻ <span class="hide-mobile">새로고침</span></button></div></header><div class="content">${content}</div></div>${ui.modal?renderModal():''}`;
}
function pageTitle(title,description,actions=''){
 return `<div class="page-heading"><div><p class="eyebrow">LABOR RELATIONS / 2027 OPERATIONS</p><h1>${title}</h1><p class="page-sub">${description}</p></div><div class="page-buttons">${actions}</div></div>`;
}
function summaryCard(label,value,note,accent=''){return `<div class="metric-card ${accent}"><div class="metric-label">${label}</div><strong class="metric-value">${value}</strong><div class="metric-note">${note}</div></div>`;}
function taskRow(t,{short=false,clickRun=false}={}){
 const info=t.description||'추가 설명이 등록되지 않았습니다.';
 const flag=t.is_sample?tag('권장 예시','amber'):'';
 const run=t.run_id?`<button class="inline-link" data-action="open-run" data-id="${k(t.run_id)}">프로세스</button>`:'';
 return `<div class="task-row ${t.status==='done'?'task-done':''}"><button class="check-tap ${t.status==='done'?'checked':''}" title="${t.status==='done'?'다시 예정으로':'완료 처리'}" data-action="toggle-task" data-id="${k(t.id)}">${t.status==='done'?'✓':''}</button><div class="task-body" data-action="edit-task" data-id="${k(t.id)}"><div class="task-line"><strong>${esc(t.title)}</strong>${tooltip(info)}</div><div class="task-meta"><span>${esc(dateLong(t.due_date))}</span><span>·</span><span>${esc(t.category)}</span>${flag}${!short&&t.priority==='high'?tag('중요','rose'):''}</div></div><div class="task-end">${taskStatusBadge(t)}${dateChip(t)}${run}<button type="button" class="chevron" aria-label="수정하기" data-action="edit-task" data-id="${k(t.id)}">›</button></div></div>`;
}
function renderDashboard(){
 const mTasks=monthTasks();const active=mTasks.filter(pending);const done=mTasks.filter(t=>t.status==='done');
 const alerts=ALERTS.map(([id,label])=>`<button class="alert-pill ${ui.alert===id?'active':''}" data-action="alert-filter" data-filter="${id}"><span>${label}</span><b>${alertCount(id)}</b></button>`).join('');
 const alertTasks=upcoming().filter(t=>{const n=daysBetween(todaySeoul(),t.due_date);return ui.alert==='late'?n<0:n>=0&&n<=({one:1,three:3,seven:7,month:30}[ui.alert]);});
 const period=`<div class="month-control"><button data-action="month-prev" aria-label="이전 달">‹</button><strong>${monthName(ui.month)}</strong><button data-action="month-next" aria-label="다음 달">›</button></div>`;
 const hero=`<div class="hero"><div class="hero-left"><p class="hero-eyebrow">MONTHLY PRIORITIES</p><h2>${monthName(ui.month)}<br><span>노사·노무 업무 현황</span></h2><p>오늘 ${dateLong(todaySeoul())} · 이번 달 해야 할 업무와 진행 상황을 확인하세요.</p><div class="hero-actions">${button('＋ 새 업무 등록','new-task','','btn btn-white')}${button('◇ 프로세스 시작','new-run','','btn btn-glass')}</div></div><div class="hero-chart"><div class="hero-circle" style="--p:${mTasks.length?Math.round(done.length/mTasks.length*100):0}%"><div><b>${mTasks.length?Math.round(done.length/mTasks.length*100):0}%</b><small>이번 달 완료율</small></div></div></div></div>`;
 const metrics=`<section class="metrics">${summaryCard('이번 달 업무',mTasks.length+'건','등록된 전체 일정')}${summaryCard('진행해야 할 일',active.length+'건','예정 및 진행 중')}${summaryCard('완료된 업무',done.length+'건','이달에 완료 처리')}${summaryCard('기한이 지난 확정 업무',alertCount('late')+'건','미완료 확정 일정만 집계','metric-danger')}</section>`;
 const monthContent=mTasks.length?mTasks.slice(0,40).map(t=>taskRow(t,{short:true})).join(''):`<div class="empty-state"><div class="empty-mark">▤</div><strong>이번 달에 등록된 업무가 없습니다.</strong><p>직접 일정을 등록하거나 2027년 권장 업무를 미리 확인할 수 있습니다.</p><div class="empty-actions">${button('＋ 업무 등록','new-task','','btn btn-primary')}${button('2027년 1월 보기','see-2027','','btn btn-outline')}</div></div>`;
 return `${pageTitle('이번 달 대시보드','이번 달 일정이 가장 먼저 보이도록 구성했습니다.',period)}${hero}${metrics}<div class="dash-grid"><section class="panel main-tasks"><div class="panel-top"><div><h3>이번 달 할 일 ${tooltip('원본 2027년 달력에서 가져온 일정은 권장 예시로 표시됩니다. 실제 일정으로 확정하면 긴급 알림에 반영됩니다.')}</h3><p>${monthFocus()?esc(monthFocus()):'등록된 업무를 우선순위와 마감일 기준으로 확인하세요.'}</p></div><button class="text-link" data-action="nav" data-page="tasks">모두 보기 →</button></div><div class="task-list">${monthContent}</div></section><section class="side-panels"><div class="panel alerts-panel"><div class="panel-top"><div><h3>마감 일정 알림 ${tooltip('기한이 확정된 미완료 업무만 카운트합니다. 예시 일정과 완료된 업무는 제외합니다. 1·3·7·30일은 오늘을 포함한 누적 범위입니다.')}</h3><p>업무 마감일까지 남은 기간별 확인</p></div></div><div class="alert-filters">${alerts}</div><div class="alert-results">${alertTasks.length?alertTasks.slice(0,7).map(t=>`<button class="alert-task" data-action="edit-task" data-id="${k(t.id)}"><span><b>${esc(t.title)}</b><small>${esc(dateLong(t.due_date))} · ${esc(t.category)}</small></span>${dateChip(t)}</button>`).join(''):`<div class="calm-state">해당 기간에 마감되는 확정 업무가 없습니다.</div>`}</div></div><div class="panel next-panel"><div class="panel-top"><div><h3>업무 진행 가이드</h3><p>예: 노사협의회 개최 역산 일정</p></div></div>${renderDashboardProcessPreview()}</div></section></div>`;
}
function renderDashboardProcessPreview(){
 const t=ui.snapshot?.templates.find(t=>t.title.includes('노사협의회'))||ui.snapshot?.templates[0];
 if(!t)return `<p class="muted">프로세스가 없습니다.</p>`;
 const steps=ui.snapshot.steps.filter(s=>s.template_id===t.id).sort((a,b)=>a.offset_days-b.offset_days);
 return `<div class="preview-steps">${steps.slice(0,5).map(s=>`<div class="preview-step"><b>${offsetLabel(s.offset_days)}</b><span>${esc(s.title)}</span>${tooltip(s.description)}</div>`).join('')}</div><button class="full-link" data-action="view-template" data-id="${k(t.id)}">전체 절차 확인하기 <span>→</span></button>`;
}
function renderCalendar(){
 const days=calendarDays(ui.month),mt=monthTasks(),byDate=new Map();
 mt.forEach(t=>byDate.set(t.due_date,[...(byDate.get(t.due_date)||[]),t]));
 const control=`<div class="month-control"><button data-action="month-prev">‹</button><strong>${monthName(ui.month)}</strong><button data-action="month-next">›</button></div>`;
 const cells=days.map((date,i)=>{
  if(!date)return `<div class="calendar-cell outside"></div>`;
  const ts=byDate.get(date)||[];
  return `<button class="calendar-cell ${date===todaySeoul()?'today':''} ${date===ui.day?'picked':''}" data-action="pick-day" data-day="${date}"><span class="day-number">${Number(date.slice(-2))}</span>${ts.slice(0,2).map(t=>`<span class="cal-task ${t.status==='done'?'is-done':''} ${t.is_sample?'is-sample':''}"><i></i>${esc(t.title)}</span>`).join('')}${ts.length>2?`<span class="more-tasks">+${ts.length-2}건 더보기</span>`:''}</button>`;
 }).join('');
 const picked=byDate.get(ui.day)||[];
 return `${pageTitle('월간 업무 달력','월별 업무를 확인하고 날짜를 눌러 세부 내용을 수정할 수 있습니다.',`${button('＋ 일정 등록','new-task','','btn btn-outline')}${control}`)}<div class="calendar-layout"><section class="panel calendar-panel"><div class="calendar-days">${['일','월','화','수','목','금','토'].map(x=>`<div>${x}</div>`).join('')}</div><div class="calendar-grid">${cells}</div><div class="calendar-legend"><span><i class="leg green"></i> 확정 일정</span><span><i class="leg amber"></i> 권장 예시</span><span><i class="leg grey"></i> 완료</span></div></section><aside class="panel day-panel"><div class="panel-top"><div><h3>${dateLong(ui.day)}</h3><p>선택한 날짜의 업무 ${picked.length}건</p></div></div>${picked.length?picked.map(t=>`<button class="day-task" data-action="edit-task" data-id="${k(t.id)}"><strong>${esc(t.title)}</strong><span>${tag(STATUS[t.status],t.status==='done'?'green':'muted')}${t.is_sample?tag('예시','amber'):''}</span></button>`).join(''):`<div class="calm-state">선택한 날짜에 업무가 없습니다.</div>`}<div class="new-day">${button('＋ 이 날짜에 업무 추가','new-task',`data-day="${ui.day}"`,'btn btn-primary full')}</div></aside></div>`;
}
function renderTaskPage(){
 const cats=Array.from(new Set(ui.snapshot.tasks.map(x=>x.category))).sort();
 const all=sorted(ui.snapshot.tasks).filter(t=>(ui.taskStatus==='all'||ui.taskStatus==='confirmed'&&!t.is_sample||ui.taskStatus==='sample'&&t.is_sample||t.status===ui.taskStatus)&&(ui.taskCategory==='all'||t.category===ui.taskCategory)&&(!ui.search||`${t.title} ${t.description} ${t.category}`.toLowerCase().includes(ui.search.toLowerCase())));
 return `${pageTitle('전체 업무 관리','기한, 진행상태, 중요도, 담당자를 직접 변경할 수 있습니다.',button('＋ 새 업무 등록','new-task'))}<section class="panel task-management"><div class="toolbar"><label class="search-field"><span>⌕</span><input id="task-search" type="search" placeholder="업무명·내용 검색" value="${esc(ui.search)}" /></label><select id="task-status"><option value="all">모든 상태</option><option value="todo" ${ui.taskStatus==='todo'?'selected':''}>예정</option><option value="doing" ${ui.taskStatus==='doing'?'selected':''}>진행 중</option><option value="done" ${ui.taskStatus==='done'?'selected':''}>완료</option><option value="confirmed" ${ui.taskStatus==='confirmed'?'selected':''}>확정 일정</option><option value="sample" ${ui.taskStatus==='sample'?'selected':''}>권장 예시</option></select><select id="task-category"><option value="all">전체 분류</option>${cats.map(x=>`<option ${ui.taskCategory===x?'selected':''} value="${esc(x)}">${esc(x)}</option>`).join('')}</select></div><div class="list-count">검색 결과 ${all.length}건 <span>· 업무를 누르면 수정할 수 있습니다.</span></div><div class="task-list">${all.length?all.map(x=>taskRow(x)).join(''):`<div class="empty-state small"><strong>조건에 맞는 업무가 없습니다.</strong></div>`}</div></section>`;
}
function renderProcesses(){
 const list=[...ui.snapshot.templates].sort((a,b)=>a.title.localeCompare(b.title,'ko'));
 const selected=list.find(x=>x.id===ui.templateId)||list.find(x=>x.title.includes('노사협의회'))||list[0];
 if(selected)ui.templateId=selected.id;
 const steps=(ui.snapshot.steps||[]).filter(s=>s.template_id===selected?.id).sort((a,b)=>a.offset_days-b.offset_days);
 const runs=[...ui.snapshot.runs].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,8);
 return `${pageTitle('프로세스 관리','업무별 사전 준비부터 완료 이후까지 D-day 기준으로 자동 역산합니다.',button('＋ 새 프로세스 만들기','new-template'))}<div class="process-layout"><section class="panel template-sidebar"><div class="panel-top"><div><h3>기본 업무 프로세스</h3><p>총 ${list.length}개 · 모두 수정 가능</p></div></div><div class="template-scroll">${list.map(t=>`<button class="template-choice ${selected?.id===t.id?'active':''}" data-action="view-template" data-id="${k(t.id)}"><span>${esc(t.title)}</span><small>${esc(t.category)}</small></button>`).join('')}</div></section><section class="panel template-detail">${selected?`<div class="template-title-top"><div>${tag(selected.category,'blue')}<h2>${esc(selected.title)} ${tooltip(selected.description)}</h2><p>${esc(selected.description)}</p></div><div class="template-buttons">${button('✎ 편집','edit-template',`data-id="${k(selected.id)}"`,'btn btn-outline btn-sm')}${button('이 프로세스 시작 →','new-run',`data-id="${k(selected.id)}"`,'btn btn-primary btn-sm')}</div></div><div class="offset-note">기준일(D-day)을 정하면 아래 단계의 마감일이 자동으로 계산됩니다. 각 단계는 이후에도 개별 수정할 수 있습니다.</div><div class="timeline">${steps.map((s,i)=>`<div class="timeline-item"><div class="timeline-date">${offsetLabel(s.offset_days)}</div><div class="timeline-dot"></div><div class="timeline-content"><b>${esc(s.title)}</b>${tooltip(s.description)}<p>${esc(s.description)}</p></div></div>`).join('')}</div>`:`<div class="empty-state"><strong>프로세스가 없습니다.</strong></div>`}</section></div><section class="panel runs-panel"><div class="panel-top"><div><h3>진행 중인 프로세스</h3><p>기준일을 지정해 실제 실행한 업무 묶음</p></div></div><div class="runs-list">${runs.length?runs.map(r=>{const ts=ui.snapshot.tasks.filter(t=>t.run_id===r.id);const done=ts.filter(t=>t.status==='done').length;return `<button class="run-card" data-action="open-run" data-id="${k(r.id)}"><div><strong>${esc(r.title)}</strong><small>기준일 ${dateLong(r.target_date)} · ${ts.length}단계 중 ${done}단계 완료</small></div><div class="run-meter"><span style="width:${ts.length?Math.round(done/ts.length*100):0}%"></span></div><span class="run-arrow">→</span></button>`}).join(''):`<div class="calm-state">시작한 프로세스가 없습니다. 위에서 프로세스를 선택한 후 시작하세요.</div>`}</div></section>`;
}
function renderSettings(){const tr=getTraffic();const kb=(n)=>(n/1024).toFixed(1)+' KB';return `${pageTitle('설정 · 백업','접근 권한, 동기화 방식과 데이터 관리 상태를 확인하세요.')}<div class="settings-grid"><section class="panel"><div class="panel-top"><h3>승인된 사용자</h3></div><div class="members-list">${ui.snapshot.members.map(m=>`<div class="member-row"><span class="avatar small">${esc(m.display_name.slice(0,1))}</span><span><b>${esc(m.display_name)}</b><small>${m.role==='owner'?'관리자':'협업 사용자'}</small></span>${tag(m.is_active?'승인':'중지',m.is_active?'green':'rose')}</div>`).join('')}</div><p class="setting-note">사용자 추가·비활성화는 Supabase 관리자 화면에서만 가능합니다. 최대 3명 제한은 데이터베이스에서 강제합니다.</p></section><section class="panel"><div class="panel-top"><h3>전송량 절약 현황 ${tooltip('표시되는 수치는 현재 브라우저에서 측정한 JSON 데이터의 근사치입니다. Supabase 청구서의 실제 Egress와 일치하지 않습니다.')}</h3></div><div class="traffic-grid"><div><b>${tr.calls}회</b><span>이번 실행의 API 호출</span></div><div><b>${kb(tr.received)}</b><span>응답 데이터 근사치</span></div><div><b>${kb(tr.sent)}</b><span>보낸 데이터 근사치</span></div></div><div class="optimization"><span>✓ 무한 자동 새로고침 사용 안 함</span><span>✓ 사용자 승인 여부 서버 확인</span><span>✓ 읽기 데이터 임시 캐시</span><span>✓ 변경된 행만 저장</span></div></section><section class="panel"><div class="panel-top"><h3>데이터 관리</h3></div><p class="setting-note">업무와 프로세스 데이터를 파일로 보관할 수 있습니다. 내려받은 파일은 별도 보관에 주의하세요.</p><div class="settings-actions">${button('↓ JSON 백업 내보내기','export-json','','btn btn-outline full')}${button('↻ 지금 서버와 동기화','sync','','btn btn-outline full')}${!isCloud?button('체험 데이터 초기화','reset-demo','','btn btn-danger-outline full'):''}</div></section><section class="panel"><div class="panel-top"><h3>연동 상태</h3></div><dl class="status-table"><dt>저장 방식</dt><dd>${isCloud?'Supabase 공동 저장':'이 브라우저 로컬 저장'}</dd><dt>대상 프로젝트</dt><dd>${esc(getCloudHost())}</dd><dt>마지막 동기화</dt><dd>${ui.lastSync||'-'}</dd><dt>업무 건수</dt><dd>${ui.snapshot.tasks.length}건</dd><dt>프로세스 종류</dt><dd>${ui.snapshot.templates.length}개</dd></dl></section></div>`;}
function render(){
 if(ui.boot){app.innerHTML='<div class="boot">LABOR DESK를 준비하고 있습니다…</div>';return;}
 if(isCloud&&!ui.user){renderLogin();return;}
 if(!ui.snapshot){app.innerHTML='<div class="boot">업무 데이터를 불러오는 중입니다…</div>';return;}
 if(!TABS[ui.view])ui.view='dashboard';
 const v={dashboard:renderDashboard,calendar:renderCalendar,tasks:renderTaskPage,processes:renderProcesses,settings:renderSettings}[ui.view]();
 app.innerHTML=shell(v);
 document.body.classList.toggle('modal-open',!!ui.modal);
}

function renderModal(){
 let content='';let title='';let subtitle='';
 const type=ui.modal.type;
 if(type==='task'){
  const t=ui.modal.id?get('tasks',ui.modal.id):null;
  const current=ui.modal.day||t?.due_date||todaySeoul();
  title=t?'업무 수정':'새 업무 등록';subtitle='수정사항은 저장 즉시 공유됩니다. (체험 모드 제외)';
  const category=t?.category||'노사관리';
  content=`<form id="task-form" class="modal-form"><div class="form-field span-all"><label>업무명 <span class="req">*</span></label><input name="title" required maxlength="160" value="${esc(t?.title||'')}" placeholder="예: 2분기 노사협의회 개최" /></div><div class="form-grid"><div class="form-field"><label>마감일 <span class="req">*</span></label><input type="date" name="due_date" value="${esc(current)}" required/></div><div class="form-field"><label>업무 분류 ${tooltip('금속노조/교섭/노사협의회 등 원하는 분류를 선택하거나 새 분류를 입력할 수 있습니다.')}</label><input name="category" list="category-options" value="${esc(category)}" required/><datalist id="category-options">${CATEGORIES.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist></div><div class="form-field"><label>진행 상태</label><select name="status">${Object.entries(STATUS).map(([id,label])=>`<option value="${id}" ${t?.status===id?'selected':''}>${label}</option>`).join('')}</select></div><div class="form-field"><label>우선순위</label><select name="priority">${Object.entries(PRIORITY).map(([id,label])=>`<option value="${id}" ${(t?.priority||'normal')===id?'selected':''}>${label}</option>`).join('')}</select></div><div class="form-field span-all"><label>담당자</label><select name="owner_id"><option value="">담당자 미지정</option>${ui.snapshot.members.map(m=>`<option value="${esc(m.user_id)}" ${t?.owner_id===m.user_id?'selected':''}>${esc(m.display_name)}</option>`).join('')}</select></div></div><div class="form-field"><label>설명 / 준비내용 ${tooltip('이 내용은 업무 오른쪽 동그라미 느낌표에 마우스를 올리거나 눌렀을 때 표시됩니다.')}</label><textarea name="description" rows="4" placeholder="업무의 목적, 필요한 자료, 진행 방법, 법정 기한 등을 기재하세요.">${esc(t?.description||'')}</textarea></div><label class="confirm-check"><input type="checkbox" name="confirmed" ${!t?.is_sample?'checked':''} /><span><b>확정 일정으로 등록</b><small>선택하면 1·3·7·30일 마감 알림에 포함됩니다.</small></span></label><div class="modal-footer">${t?button('삭제','delete-task',`data-id="${k(t.id)}"`,'btn btn-danger-outline'):''}<span class="fill-space"></span><button class="btn btn-outline" data-action="close-modal" type="button">취소</button><button class="btn btn-primary" type="submit">${t?'변경 저장':'업무 등록'} →</button></div></form>`;
 }else if(type==='start'){
  const t=get('templates',ui.modal.templateId)||ui.snapshot.templates[0];title='프로세스 실행';subtitle='기준일을 선택하면 모든 세부업무가 자동 생성됩니다.';
  content=`<form id="start-form" class="modal-form"><div class="form-field"><label>업무 프로세스</label><select name="template_id" required>${ui.snapshot.templates.map(x=>`<option value="${esc(x.id)}" ${x.id===t?.id?'selected':''}>${esc(x.title)}</option>`).join('')}</select></div><div class="form-field"><label>실행명</label><input name="title" value="${esc(t?.title||'')}" maxlength="150" required /></div><div class="form-field"><label>기준일 (D-day) ${tooltip('예: 2027년 6월 18일에 노사협의회를 개최하면 D-7은 6월 11일로 자동 설정됩니다.')}</label><input type="date" name="target_date" value="${esc(ui.modal.target||todaySeoul())}" required/></div><div class="explain-card"><strong>생성되는 업무 안내</strong><p>프로세스 단계별 마감일을 자동 계산해 업무 목록에 등록합니다. 생성한 업무는 모두 확정 일정으로 처리되며 개별 수정할 수 있습니다.</p></div><div class="modal-footer"><span class="fill-space"></span><button type="button" class="btn btn-outline" data-action="close-modal">취소</button><button class="btn btn-primary" type="submit">프로세스 시작 →</button></div></form>`;
 }else if(type==='template'){
  const t=ui.modal.id?get('templates',ui.modal.id):null;
  title=t?'프로세스 편집':'새 프로세스 만들기';subtitle='단계를 추가·삭제하고, D-day 기준 날짜 차이를 직접 입력할 수 있습니다.';
  const draft=ui.modal.draft||{title:t?.title||'',category:t?.category||'노사관리',description:t?.description||'',steps:ui.snapshot.steps.filter(x=>x.template_id===t?.id).sort((a,b)=>a.sort_order-b.sort_order).map(s=>({title:s.title,description:s.description,offset_days:s.offset_days}))};
  content=`<form id="template-form" class="modal-form template-form"><div class="form-field"><label>프로세스명</label><input name="title" maxlength="120" required value="${esc(draft.title)}" placeholder="예: 노사협의회 개최"/></div><div class="form-grid"><div class="form-field"><label>분류</label><input name="category" value="${esc(draft.category)}" required/></div><div class="form-field"><label>단계 수</label><div class="read-only">${draft.steps.length}단계</div></div></div><div class="form-field"><label>진행 목적·설명</label><textarea name="description" rows="2">${esc(draft.description)}</textarea></div><div class="edit-step-title"><h3>업무 단계 (D-day 기준)</h3>${button('＋ 단계 추가','add-step','','btn btn-outline btn-sm')}</div><div class="edit-steps">${draft.steps.map((s,i)=>`<div class="edit-step"><div class="edit-step-head"><b>${i+1}단계</b><button type="button" data-action="remove-step" data-index="${i}" class="btn btn-danger-outline btn-sm">삭제</button></div><div class="edit-step-grid"><div class="form-field"><label>D-day 기준 일수 ${tooltip('음수는 사전업무, 0은 당일, 양수는 사후업무입니다. 예: -7 = 7일 전.')}</label><input type="number" name="step_offset_${i}" min="-3650" max="3650" value="${Number(s.offset_days)||0}"/></div><div class="form-field"><label>단계명</label><input required maxlength="150" name="step_title_${i}" value="${esc(s.title)}"/></div></div><div class="form-field"><label>단계 설명</label><textarea name="step_desc_${i}" rows="2">${esc(s.description||'')}</textarea></div></div>`).join('')}</div><div class="modal-footer">${t?button('프로세스 삭제','delete-template',`data-id="${k(t.id)}"`,'btn btn-danger-outline'):''}<span class="fill-space"></span><button type="button" class="btn btn-outline" data-action="close-modal">취소</button><button class="btn btn-primary" type="submit">${t?'변경 저장':'프로세스 생성'}</button></div></form>`;
 }else if(type==='editrun'){
  const run=get('runs',ui.modal.id);if(!run)return '';
  title='실행 정보 수정';subtitle='기준일 변경 시 기존 업무의 일정 이동 여부를 선택할 수 있습니다.';
  content=`<form id="editrun-form" class="modal-form"><div class="form-field"><label>실행명</label><input name="title" value="${esc(run.title)}" required maxlength="150" /></div><div class="form-grid"><div class="form-field"><label>기준일</label><input type="date" name="target_date" value="${esc(run.target_date)}" required /></div><div class="form-field"><label>진행 상태</label><select name="status"><option value="open" ${run.status==='open'?'selected':''}>진행 중</option><option value="closed" ${run.status==='closed'?'selected':''}>종료</option></select></div></div><label class="confirm-check"><input type="checkbox" name="shift_tasks" /><span><b>기존 미완료 업무의 날짜도 함께 이동</b><small>기준일이 변경된 일수만큼 각 마감일을 이동합니다. 완료한 업무는 유지됩니다.</small></span></label><div class="modal-footer"><span class="fill-space"></span><button class="btn btn-outline" data-action="close-modal" type="button">취소</button><button class="btn btn-primary" type="submit">변경 저장</button></div></form>`;
 }else if(type==='run'){
  const run=get('runs',ui.modal.id);if(!run)return '';
  const ts=sorted(ui.snapshot.tasks.filter(t=>t.run_id===run.id));const done=ts.filter(x=>x.status==='done').length;
  title=run.title;subtitle=`기준일 ${dateLong(run.target_date)} · ${done}/${ts.length}단계 완료`;
  content=`<div class="run-task-list">${ts.length?ts.map(t=>taskRow(t,{short:true})).join(''):`<p class="muted">등록된 단계가 없습니다.</p>`}</div><div class="modal-footer">${button('실행명·기준일 수정','edit-run',`data-id="${k(run.id)}"`,'btn btn-outline')}${button('실행 전체 삭제','delete-run',`data-id="${k(run.id)}"`,'btn btn-danger-outline')}<span class="fill-space"></span>${button('닫기','close-modal','','btn btn-primary')}</div>`;
 }
 return `<div class="modal-backdrop" data-action="close-modal"><div class="modal-window ${type==='template'?'modal-wide':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-header"><div><p class="eyebrow">LABOR DESK / EDITOR</p><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="modal-close" aria-label="닫기" data-action="close-modal">×</button></div><div class="modal-body">${content}</div></div></div>`;
}
function readTemplateDraft(){
 const form=document.getElementById('template-form');if(!form)return;
 const f=new FormData(form);const count=form.querySelectorAll('.edit-step').length;const steps=[];
 for(let i=0;i<count;i++)steps.push({offset_days:Number(f.get(`step_offset_${i}`)||0),title:String(f.get(`step_title_${i}`)||''),description:String(f.get(`step_desc_${i}`)||'')});
 return {title:String(f.get('title')||''),category:String(f.get('category')||''),description:String(f.get('description')||''),steps};
}
async function doMutation(fn,apply,success){
 if(ui.busy)return;loading(true);
 try{
  const result=await fn();apply?.(result);saveLocal();ui.lastSync=new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit'}).format(new Date());render();toast(success||'저장했습니다.');
  if(isCloud){syncRevision().then(rev=>{if(ui.snapshot){ui.snapshot.revision=rev;saveLocal();}}).catch(()=>{});}
 }catch(e){toast(`저장 실패: ${e.message}`);}finally{loading(false);}
}
async function loadSnapshot(force=true){
 if(ui.busy)return;loading(true);
 try{ui.snapshot=await getSnapshot({force});ui.lastSync=new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit'}).format(new Date());render();}
 catch(e){toast(e.message);if(!ui.snapshot)app.innerHTML=`<div class="load-failed"><h2>자료를 불러오지 못했습니다.</h2><p>${esc(e.message)}</p><button class="btn btn-primary" data-action="sync">재시도</button></div>`;}
 finally{loading(false);}
}
function openTask(id,day){ui.modal={type:'task',id:id||null,day};render();}
function toTaskPayload(form){const f=new FormData(form);return {
 title:String(f.get('title')||'').trim(),due_date:String(f.get('due_date')||''),category:String(f.get('category')||'').trim(),description:String(f.get('description')||'').trim(),
 status:String(f.get('status')||'todo'),priority:String(f.get('priority')||'normal'),owner_id:f.get('owner_id')||null,is_sample:!f.has('confirmed')};}
function navigate(view){ui.view=view;ui.drawer=false;history.replaceState(null,'',`#/${view}`);render();}

app.addEventListener('click',async event=>{
 const target=event.target.closest('[data-action]');if(!target)return;
 if(event.target.closest('.info-tip')){event.stopPropagation();return;}
 const action=target.dataset.action;const id=target.dataset.id?decodeURIComponent(target.dataset.id):null;
 if(action==='close-modal'&&event.target.closest('.modal-window')&&target.classList.contains('modal-backdrop'))return;
 if(action==='nav'){navigate(target.dataset.page);return;}
 if(action==='drawer'){ui.drawer=!ui.drawer;render();return;}
 if(action==='logout'){signOut();ui.user=null;ui.snapshot=null;ui.modal=null;render();return;}
 if(action==='sync'){await loadSnapshot(true);toast('최신 데이터로 동기화했습니다.');return;}
 if(action==='month-prev'||action==='month-next'){ui.month=monthShift(ui.month,action==='month-prev'?-1:1);ui.day=`${ui.month}-01`;render();return;}
 if(action==='see-2027'){ui.month='2027-01';render();return;}
 if(action==='alert-filter'){ui.alert=target.dataset.filter;render();return;}
 if(action==='pick-day'){ui.day=target.dataset.day;render();return;}
 if(action==='new-task'){openTask(null,target.dataset.day||null);return;}
 if(action==='edit-task'){openTask(id,null);return;}
 if(action==='toggle-task'){
  const task=get('tasks',id);if(!task)return;
  await doMutation(()=>saveTask({status:task.status==='done'?'todo':'done'},task),r=>{ui.snapshot.tasks=ui.snapshot.tasks.map(t=>t.id===r.id?r:t);},'업무 상태가 변경되었습니다.');return;
 }
 if(action==='close-modal'){ui.modal=null;render();return;}
 if(action==='new-run'){ui.modal={type:'start',templateId:id||ui.templateId};render();return;}
 if(action==='view-template'){ui.templateId=id;ui.view='processes';navigate('processes');return;}
 if(action==='new-template'||action==='edit-template'){ui.modal={type:'template',id:action==='edit-template'?id:null};render();return;}
 if(action==='add-step'){const draft=readTemplateDraft();draft.steps.push({title:'새 단계',description:'',offset_days:0});ui.modal.draft=draft;render();return;}
 if(action==='remove-step'){const draft=readTemplateDraft();draft.steps.splice(Number(target.dataset.index),1);ui.modal.draft=draft;render();return;}
 if(action==='open-run'){ui.modal={type:'run',id};render();return;}
 if(action==='edit-run'){ui.modal={type:'editrun',id};render();return;}
 if(action==='delete-task'){
  const task=get('tasks',id);if(task&&!confirm(`'${task.title}' 업무를 삭제하시겠습니까?`))return;
  await doMutation(()=>removeTask(task),()=>{ui.snapshot.tasks=ui.snapshot.tasks.filter(t=>t.id!==id);ui.modal=null;},'업무가 삭제되었습니다.');return;
 }
 if(action==='delete-template'){
  const tpl=get('templates',id);if(!tpl||!confirm('이 프로세스의 기본 단계가 모두 삭제됩니다. 기존에 실행한 업무는 유지됩니다. 계속할까요?'))return;
  await doMutation(()=>removeTemplate(tpl),()=>{ui.snapshot.templates=ui.snapshot.templates.filter(t=>t.id!==id);ui.snapshot.steps=ui.snapshot.steps.filter(s=>s.template_id!==id);ui.snapshot.runs=ui.snapshot.runs.map(r=>r.template_id===id?{...r,template_id:null}:r);ui.templateId=null;ui.modal=null;},'프로세스를 삭제했습니다.');return;
 }
 if(action==='delete-run'){
  const run=get('runs',id);if(!run||!confirm('실행에 포함된 모든 단계와 업무가 삭제됩니다. 계속할까요?'))return;
  await doMutation(()=>deleteRun(run),()=>{ui.snapshot.runs=ui.snapshot.runs.filter(r=>r.id!==id);ui.snapshot.tasks=ui.snapshot.tasks.filter(t=>t.run_id!==id);ui.modal=null;},'실행을 삭제했습니다.');return;
 }
 if(action==='export-json'){downloadJson(`labordesk-backup-${todaySeoul()}.json`,{exported_at:new Date().toISOString(),templates:ui.snapshot.templates,steps:ui.snapshot.steps,runs:ui.snapshot.runs,tasks:ui.snapshot.tasks});toast('백업 파일을 저장했습니다.');return;}
 if(action==='reset-demo'){
  if(!confirm('체험 모드에서 수정한 모든 내용을 초기화할까요?'))return;
  localStorage.removeItem('labordesk.demo.v1');ui.snapshot=await getSnapshot({force:true});render();toast('초기화했습니다.');return;
 }
});
app.addEventListener('submit',async event=>{
 const form=event.target;if(!form.id)return;event.preventDefault();
 if(form.id==='login-form'){
  if(ui.busy)return;loading(true);
  try{ui.user=await signIn(form.elements.email.value,form.elements.password.value);ui.snapshot=await getSnapshot({force:true});ui.lastSync='방금';render();}
  catch(e){toast(`로그인 실패: ${e.message}`);}finally{loading(false);}return;
 }
 if(form.id==='task-form'){
  const old=ui.modal.id?get('tasks',ui.modal.id):null;
  const fields=toTaskPayload(form);
  if(!fields.title||!fields.due_date){toast('업무명과 날짜를 입력하세요.');return;}
  await doMutation(()=>saveTask(fields,old),r=>{ui.snapshot.tasks=old?ui.snapshot.tasks.map(t=>t.id===r.id?r:t):[...ui.snapshot.tasks,r];ui.modal=null;},'업무를 저장했습니다.');return;
 }
 if(form.id==='template-form'){
  const old=ui.modal.id?get('templates',ui.modal.id):null,draft=readTemplateDraft();
  if(!draft.title){toast('프로세스명을 입력하세요.');return;}
  if(draft.steps.some(s=>!s.title.trim())){toast('단계명을 모두 입력하세요.');return;}
  await doMutation(()=>saveTemplate({title:draft.title,category:draft.category,description:draft.description},draft.steps,old),r=>{
   ui.snapshot.templates=old?ui.snapshot.templates.map(t=>t.id===r.template.id?r.template:t):[...ui.snapshot.templates,r.template];
   ui.snapshot.steps=[...ui.snapshot.steps.filter(s=>s.template_id!==r.template.id),...r.steps];
   ui.templateId=r.template.id;ui.modal=null;
  },'프로세스를 저장했습니다.');return;
 }
 if(form.id==='editrun-form'){
  const old=get('runs',ui.modal.id),f=new FormData(form);
  const fields={title:String(f.get('title')||'').trim(),target_date:String(f.get('target_date')||''),status:String(f.get('status')||'open')};
  await doMutation(()=>updateRun(old,fields,f.has('shift_tasks')),r=>{
   ui.snapshot.runs=ui.snapshot.runs.map(v=>v.id===r.run.id?r.run:v);
   ui.snapshot.tasks=[...ui.snapshot.tasks.filter(v=>v.run_id!==r.run.id),...r.tasks];ui.modal={type:'run',id:r.run.id};
  },'실행 정보가 수정되었습니다.');return;
 }
 if(form.id==='start-form'){
  const f=new FormData(form),t=get('templates',String(f.get('template_id')));if(!t)return;
  const title=String(f.get('title')||t.title),target=String(f.get('target_date'));
  await doMutation(()=>startProcess(t,title,target,ui.snapshot.steps.filter(s=>s.template_id===t.id)),r=>{
   ui.snapshot.runs=[...ui.snapshot.runs,r.run];ui.snapshot.tasks=[...ui.snapshot.tasks,...r.tasks];ui.modal={type:'run',id:r.run.id};
  },'프로세스 단계가 자동 등록되었습니다.');return;
 }
});
app.addEventListener('input',event=>{
 if(event.target.id==='task-search'){
  const el=event.target,start=el.selectionStart;ui.search=el.value;render();
  const input=document.getElementById('task-search');input?.focus();try{input?.setSelectionRange(start,start);}catch{}return;
 }
});
app.addEventListener('change',event=>{
 if(event.target.id==='task-status'){ui.taskStatus=event.target.value;render();}
 if(event.target.id==='task-category'){ui.taskCategory=event.target.value;render();}
 if(event.target.matches('#start-form select[name="template_id"]')){
   const t=get('templates',event.target.value);const input=document.querySelector('#start-form input[name="title"]');if(t&&input)input.value=t.title;
 }
});
window.addEventListener('hashchange',()=>{const page=location.hash.replace('#/','');if(TABS[page]){ui.view=page;render();}});
let lastFocusCheck=0;
window.addEventListener('focus',async()=>{
 if(!isCloud||!ui.user||!ui.snapshot||Date.now()-lastFocusCheck<300000)return;
 lastFocusCheck=Date.now();
 try{const rev=await syncRevision();if(String(rev)!==String(ui.snapshot.revision)){await loadSnapshot(true);toast('다른 사용자의 변경사항을 동기화했습니다.');}}catch(e){/* 다음 수동 동기화 때 확인 */}
});
(async()=>{
 try{
  if(isCloud&&sessionAvailable()){ui.user=await recoverSession();}
  if(!isCloud){ui.user={user_id:'demo-owner',display_name:'체험 관리자',role:'owner'};ui.snapshot=await getSnapshot();}
  else if(ui.user)ui.snapshot=await getSnapshot();
  if(ui.snapshot)ui.lastSync='방금';
 }catch(e){toast(e.message);ui.user=null;}
 finally{ui.boot=false;render();}
})();
