import {initGoogleCalendar,googleForeground} from './google-calendar-ui.mjs?v=080';
import {renderPersonal,showRoutine,routineText,recoveryCard,lockWorkout} from './logistics-ui.mjs?v=080';
import {isRecoveryDay} from './logistics.mjs?v=080';
import {dayAdd,localDay,sports} from './planner.mjs?v=080';
import {prescribe} from './coaching.mjs?v=080';
import {assessReadiness} from './recovery.mjs?v=080';
import {loadPlan,loadProfile,loadRecovery,loadCalendar,saveCalendar,savePlacement} from './storage.mjs?v=080';
import {readHistory} from './history.mjs?v=080';
import {ZONE,MIN,DAY,iso,wallTime,localDate,localTime,weekday,monday,timeLabel,timeMinute,emptyCalendar,cleanPreferences,cleanCalendar,parseCalendarImport,cleanContexts,parseContexts,contextKey,contextReviewRows,mergeReviewedContexts,dateContext,recordPlacement,undoPlacement,busyIntervals,coverageFor,assignmentStatus,conflictFor,candidates,combinedOptions,scheduleRoutine,shortOptions,exactPlacement,manualPlacement,manualModes,removeOverrideProtection,editableGroup,weekProposal,applyPlacement,publication,parseReceipts,makeICS} from './calendar.mjs?v=080';

const $=id=>document.getElementById(id);
const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n;};
const action=(t,fn,cls)=>{const b=el('button',t,cls);b.type='button';b.onclick=fn;return b;};
const label=(t,input)=>{const l=el('label',t);l.append(input);return l;};
const names={cycling:'Bike',swimming:'Swim',running:'Run',strength:'Strength'},abbr={cycling:'B',swimming:'S',running:'R',strength:'G'};
const dayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const shortFmt=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const monthFmt=new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
const pretty=d=>shortFmt.format(new Date(d+'T12:00:00Z'));
const list=a=>{const ul=el('ul');for(const t of a)ul.append(el('li',t));return ul;};
const duration=n=>Math.floor(n/60)+'h '+(n%60)+'m';
const uid=()=>globalThis.crypto?.randomUUID?.()??(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
const labels={complete:'Recent coverage: selected calendars',partial:'Partial calendar coverage',unknown:'Availability not imported for this period',stale:'Calendar availability is stale'};
let initialized=false,refresh=async()=>{},openSession=()=>{},selected=localDay(),view='week',weekAgenda=false,renderSeq=0,current=null,reviewRows=null,reviewSeq=0;
function status(t,id='calStatus'){$(id).textContent=t;}
function clearReview(){reviewSeq++;$('calProposal').hidden=true;$('calProposal').replaceChildren();$('calPublishReview').replaceChildren();}
function dateSpan(){const w=monday(selected);if(view==='day')return [selected,selected];if(view==='week')return [w,dayAdd(w,6)];return [selected.slice(0,7)+'-01',monthEnd(selected)];}
function monthEnd(d){const x=new Date(d.slice(0,7)+'-01T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+1);x.setUTCDate(0);return x.toISOString().slice(0,10);}
function monthMove(d,n){const x=new Date(d.slice(0,7)+'-01T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);return x.toISOString().slice(0,10);}
function movePeriod(n){selected=view==='month'?monthMove(selected,n):dayAdd(selected,n*(view==='week'?7:1));weekAgenda=false;clearReview();renderCalendar();}
function selectDay(d){selected=d;weekAgenda=false;clearReview();renderCalendar();}
function getBusyFor(c,date){
 const start=wallTime(date,0),end=wallTime(dayAdd(date,1),0);
 return busyIntervals(c).filter(b=>Date.parse(b.start)<end&&Date.parse(b.end)>start).map(b=>({start:Math.max(start,Date.parse(b.start)),end:Math.min(end,Date.parse(b.end))}));
}
function rangeTime(start,end,date){const midnight=wallTime(dayAdd(date,1),0);return localTime(start)+'–'+(end===midnight?'24:00':localTime(end));}
function grid(plan,c,profile){
 const root=$('calGrid');root.replaceChildren();if(view==='day')return;
 const start=view==='week'?monday(selected):monday(selected.slice(0,7)+'-01');
 const end=view==='week'?dayAdd(start,6):dayAdd(monday(monthEnd(selected)),6);
 const g=el('div',undefined,'cal-grid '+(view==='month'?'cal-month':''));
 for(const d of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])g.append(el('span',d,'cal-weekday'));
 for(let date=start;date<=end;date=dayAdd(date,1)){
  const d=date,items=plan.filter(s=>s.date===d),b=action('',()=>selectDay(d),'cal-day');
  b.dataset.date=d;b.dataset.other=String(view==='month'&&d.slice(0,7)!==selected.slice(0,7));b.setAttribute('aria-pressed',String(d===selected));b.setAttribute('aria-label',pretty(d)+', '+items.length+' planned sessions'+(profile.race===d?', race day':''));
  b.append(el('strong',String(+d.slice(8))));
  const chips=el('span',undefined,'cal-chip-row');for(const s of items.slice(0,4)){const ch=el('span',abbr[s.sport],'cal-chip');ch.dataset.sport=s.sport;ch.dataset.status=s.status;chips.append(ch);}b.append(chips);
  if(view==='week'&&items.length)b.append(el('small',items.filter(s=>s.status!=='skipped').reduce((n,s)=>n+s.minutes,0)+'m'));
  if(isRecoveryDay(c.logistics,d))b.append(el('small','Rest'));if(dateContext(c,d).travel)b.append(el('small','Travel'));if(getBusyFor(c,d).length)b.append(el('small','Busy'));if(profile.race===d)b.append(el('small','Race'));
  g.append(b);
 }
 root.append(g);const legend=el('div',undefined,'cal-legend');for(const k of sports){const span=el('span',abbr[k]+' · '+names[k],'sport-tag');span.dataset.sport=k;legend.append(span);}legend.append(el('span','Busy time · gray'));root.append(legend);
}
function coverageCard(c,start,end,now){
 const q=coverageFor(c,wallTime(start,0),wallTime(dayAdd(end,1),0),now);const node=el('div',undefined,'cal-coverage');node.dataset.coverage=q;node.append(el('strong',labels[q]));
 if(c.snapshot)node.append(el('p','Imported '+new Date(c.snapshot.generatedAt).toLocaleString('en-US',{timeZone:ZONE})+' · selected calendars only.','fine'));
 node.append(el('p',q==='complete'?'Busy/free is authoritative for time conflicts. Check saved travel dates and facility access separately; review last-minute commitments.':'Review or manually enter commitments before confirming a schedule. Unknown time is not guaranteed free.','fine'));
 if(c.snapshot?.contextCoverage&&['complete','partial'].includes(q))node.append(el('p','Event context retrieval: '+c.snapshot.contextCoverage+'. Only approved date contexts apply; review any missing or changed trips.','fine'));
 node.append(action('Availability settings',()=>{$('calendarBusy').open=true;$('calendarBusy').scrollIntoView({block:'start'});}),action('Travel & facilities',()=>{$('calendarContext').open=true;$('calendarContext').scrollIntoView({block:'start'});}));return node;
}
function renderToday(plan,c,today,now){
 const root=$('todayCalendar');root.replaceChildren();
 const sessions=plan.filter(s=>s.date===today&&s.status==='planned'),timed=sessions.filter(s=>assignmentStatus(s,c.assignments.find(a=>a.id===s.id))==='scheduled');
 const recovery=recoveryCard(c.logistics,today,()=>{clearReview();renderCalendar();},{today:true});if(recovery)root.append(recovery);
 if(!sessions.length)return;
 const box=el('div',undefined,'weekly-progress');box.append(el('h3','Today’s schedule'));
 if(timed.length)for(const s of timed){const a=c.assignments.find(x=>x.id===s.id),f=conflictFor(plan,c,s,now);box.append(el('p',localTime(a.start)+' · '+names[s.sport]+' · '+s.minutes+' min'+(a.manualOverride?' · manual override':'')+(f.conflicts.length?' · conflict':f.coverage!=='complete'?' · availability '+f.coverage:''),'fine'));}
 if(c.logistics?.enabled){const seen=new Set();for(const s of timed){const r=scheduleRoutine(plan,c,s,now);if(r&&!seen.has(r.slots[0].id)){seen.add(r.slots[0].id);box.append(showRoutine(r));}}}
 if(sessions.length!==timed.length)box.append(el('p',(sessions.length-timed.length)+' session(s) need a time or review.','fine'));
 box.append(action('Open calendar',()=>{selected=today;view='day';document.querySelector('nav [data-tab=calendar]').click();}));root.append(box);
}
function overview(plan,c,now){
 const root=$('calWeekSummary');root.replaceChildren();const start=monday(selected),end=dayAdd(start,6),items=plan.filter(s=>s.date>=start&&s.date<=end),planned=items.filter(s=>s.status!=='skipped');
 const stats=el('div',undefined,'week-stats');
 for(const [v,t] of [[duration(planned.reduce((n,s)=>n+s.minutes,0)),'Training this week'],[String(planned.filter(s=>s.status==='planned'&&assignmentStatus(s,c.assignments.find(a=>a.id===s.id))!=='scheduled').length),'Need time'],[String(planned.filter(s=>conflictFor(plan,c,s,now).conflicts.length).length),'Known conflicts']]){
  const x=el('div');x.append(el('strong',v),el('span',t));stats.append(x);
 }root.append(stats);
 if(!c.preferences.confirmed&&!c.logistics?.enabled)root.append(el('p','Training windows are provisional until saved.','fine'));
}
function agenda(plan,c,profile,now){
 const root=$('calAgenda');root.replaceChildren();let dates=[selected];
 if(view==='week'&&weekAgenda)dates=Array.from({length:7},(_,i)=>dayAdd(monday(selected),i));
 for(const date of dates){
  const day=el('section',undefined,'cal-agenda-day');day.append(el('h3',pretty(date)));
  const recovery=recoveryCard(c.logistics,date,()=>{clearReview();renderCalendar();});if(recovery)day.append(recovery);
  if(profile.race===date)day.append(el('p','Race day · no additional training scheduled.','fine'));
  const travel=dateContext(c,date);if(travel.travel)day.append(el('p','Travel day · only confirmed facilities are eligible. Unavailable planned workouts remain visible for review.','fine'));
  const entries=getBusyFor(c,date).map(b=>({start:b.start,busy:b}));
  for(const s of plan.filter(x=>x.date===date)){
   const a=c.assignments.find(x=>x.id===s.id),state=assignmentStatus(s,a);entries.push({start:state==='scheduled'||state==='completed'?Date.parse(a.start):Infinity,s,a,state});
  }
  entries.sort((a,b)=>a.start-b.start||String(a.s?.id).localeCompare(String(b.s?.id)));
  if(!entries.length)day.append(el('p','No training or known busy blocks. Unreported commitments may exist.','fine'));
  for(const e of entries){
   const card=el('article',undefined,'cal-event');const col=el('div',undefined,'cal-time'),body=el('div');
   if(e.busy){card.dataset.busy='true';col.textContent=rangeTime(e.busy.start,e.busy.end,date);body.append(el('h4','Busy'),el('p','Private commitment.'));card.append(col,body);day.append(card);continue;}
   const {s,a,state}=e;card.dataset.sport=s.sport;card.dataset.status=s.status;card.dataset.session=s.id;
   const f=conflictFor(plan,c,s,now),receipt=c.receipts.find(r=>r.id===s.id);
   col.textContent=state==='scheduled'||state==='completed'?rangeTime(Date.parse(a.start),Date.parse(a.start)+s.minutes*MIN,date):state==='needs review'?'Time changed':'Unscheduled';
   body.append(el('h4',prescribe(s,profile).title),el('p',names[s.sport]+' · '+s.minutes+' min · '+s.status+(s.priority?' · '+s.priority:'')));
   if(c.logistics?.enabled&&a?.location){body.append(el('p','Location: '+(a.location==='gym'&&s.sport==='running'?'Gym treadmill':a.location),'fine'));const r=scheduleRoutine(plan,c,s,now);if(r&&r.slots[0].id===s.id)body.append(showRoutine(r));}
   if(a?.manualOverride){body.append(el('strong','Manual override · protected from optimizer','manual-override-label'));if(f.overrides?.length)body.append(el('p','Acknowledged: '+f.overrides.join(' '),'fine'));}
   if(f.conflicts.length){card.dataset.conflict='true';body.append(el('p',f.conflicts.join(' '),'error'));}
   if(state==='needs review')body.append(el('p','Plan date, duration or status changed. Old calendar time is not used for publishing.','fine'));
   if(f.coverage&&f.coverage!=='complete')body.append(el('p','External availability: '+f.coverage,'fine'));
   if(receipt)body.append(el('p','Google event receipt saved'+(state!=='scheduled'&&s.status!=='completed'||a&&receipt.start!==a.start?' · review external update':''),'fine'));
   if(c.prepared.some(p=>p.id===s.id))body.append(el('p','ICS prepared; import not confirmed.','fine'));
   body.append(action('Workout details',()=>openSession(s)));
   if(s.status==='planned'){const lock=lockWorkout(c,s,()=>{clearReview();renderCalendar();});if(lock)body.append(lock);body.append(action('Edit schedule',()=>reviewSingle(s.id),'primary'),action(state==='scheduled'?'Find alternatives':'Find a time',()=>reviewSingle(s.id)));if(a?.manualOverride)body.append(action('Remove override protection',async()=>{
    try{const fresh=await contextNow();if(!confirm('Remove manual override protection? Keep the current time. Normal constraints and automatic proposals will apply again.'))return;
     const latest=await contextNow();if(JSON.stringify(fresh.plan)!==JSON.stringify(latest.plan)||JSON.stringify(fresh.calendar)!==JSON.stringify(latest.calendar))throw Error('Schedule changed. Review again.');
     const next=recordPlacement(latest,{plan:latest.plan,calendar:removeOverrideProtection(latest.plan,latest.calendar,s.id)});savePlacement(next.plan,next.calendar);clearReview();status('Override protection removed. Time retained; review any conflicts.');await refresh();renderCalendar();
    }catch(e){status(e.message);}
   }));if(a)body.append(action('Clear time',()=>{
    try{if(!confirm('Clear this local time? Any Google event is unchanged and needs separate review.'))return;const c=loadCalendar(),plan=loadPlan(),session=plan.find(x=>x.id===s.id);if(!session||session.status!=='planned')throw Error('Workout changed.');
    const partner=session.brick?plan.find(x=>x.date===session.date&&x.sport==='cycling'):session.sport==='cycling'?plan.find(x=>x.date===session.date&&x.brick):null;
    const ids=new Set([s.id,...(partner?[partner.id]:[]),...(c.assignments.find(a=>a.id===s.id)?.routine??[])]);
    if(c.logistics?.enabled&&(c.logistics.dayLocks.includes(s.date)||[...ids].some(id=>c.logistics.locks.includes(id))))throw Error('Unlock this workout/date before clearing its time.');
    saveCalendar({...c,assignments:c.assignments.filter(x=>!ids.has(x.id))});status('Local time cleared.');clearReview();renderCalendar();
    }catch(e){status(e.message);}
   }));}
   card.append(col,body);day.append(card);
  }
  root.append(day);
 }
}
async function contextNow(){
 const plan=loadPlan(),calendar=loadCalendar(),profile=loadProfile();let rows=[],historyAvailable=true;
 try{rows=await readHistory();}catch{historyAvailable=false;}
 const now=Date.now(),today=localDay(new Date(now));
 const readiness=assessReadiness(loadRecovery(),rows,plan,today,{historyAvailable});
 return {plan,calendar,profile,context:{now,today,race:profile.race,readiness}};
}
function originalSummary(ids,plan,c){
 return ids.map(id=>{const s=plan.find(x=>x.id===id),a=c.assignments.find(x=>x.id===id);
 return names[s.sport]+' · '+pretty(s.date)+' · '+(assignmentStatus(s,a)==='scheduled'?localTime(a.start)+' · '+(a.location??'location unassigned'):'no confirmed time')+' · '+s.minutes+' min';}).join(' + ');
}
function isDateMove(o,plan){return o.slots.some(a=>plan.find(s=>s.id===a.id)?.date!==a.date);}
function describeChange(o,plan,c){
 const box=el('div',undefined,'schedule-comparison');
 box.append(el('p','Current: '+originalSummary(o.ids,plan,c),'fine'),el('p','Proposed: '+changeSummary(o,plan)+(o.slots.some(a=>a.location)?' · '+o.slots.map(a=>a.location??'').join(' + '):'')));
 if(o.manualOverride)box.append(el('strong','Manual override — protected after approval','manual-override-label'));
 if(isDateMove(o,plan))box.append(el('strong','Date change — explicit approval required','schedule-date-move'));
 return box;
}
function changeSummary(o,plan){
 return o.slots.map(a=>{const s=plan.find(x=>x.id===a.id);return names[s?.sport]+' · '+pretty(a.date)+' '+localTime(a.start)+' · '+a.minutes+' min'+(s&&a.minutes!==s.minutes?' (was '+s.minutes+')':'');}).join(' + ');
}
function proposalBox(){const r=$('calProposal');r.replaceChildren();r.hidden=false;return r;}
// A deliberate manual mode, never preselected for an ordinary placement.
// Location confirmation is scoped to this exact draft, not to saved travel dates.
function manualControls(form,group,calendar,reset,fields,initial=null){
 const toggle=el('input');toggle.type='checkbox';toggle.checked=!!(initial?.manualOverride||group.some(s=>calendar.assignments.some(a=>a.id===s.id&&a.manualOverride)));
 const lab=label('Manual override for this workout only',toggle);lab.className='cal-check';
 const panel=el('div',undefined,'manual-override-panel'),locations=group.map(s=>{
  const select=el('select'),names={home:'Home bike',gym:s.sport==='swimming'?'Pool':s.sport==='cycling'?'Stationary bike':s.sport==='running'?'Treadmill':'Strength facility',outdoors:'Outdoor route'};
  for(const mode of manualModes(s)){const o=el('option',names[mode]);o.value=mode;select.append(o);}
  select.value=initial?.slots.find(a=>a.id===s.id)?.location??calendar.assignments.find(a=>a.id===s.id)?.location??(s.sport==='running'?'gym':s.sport==='cycling'?'home':'gym');
  if(!select.value)select.value=manualModes(s)[0];
  panel.append(label(group.length>1?'Location · '+s.sport:'Workout location',select));return select;
 });
 const confirmAccess=el('input');confirmAccess.type='checkbox';
 const confirmLabel=label('I confirm this location and actual facility access, opening hours and safe conditions for this workout.',confirmAccess);confirmLabel.className='cal-check';
 panel.prepend(el('p','Use only if you have checked actual commitments. Travel dates, busy blocks and recurring defaults will remain unchanged. Workout overlaps and training safety checks still apply.','fine'));
 panel.append(confirmLabel);panel.hidden=!toggle.checked;
 form.append(lab,panel);
 function sync(){panel.hidden=!toggle.checked;reset();}
 toggle.onchange=()=>{confirmAccess.checked=false;sync();};
 // Reconfirm facilities whenever the proposed date/time/location changes.
 for(const field of [...fields,...locations])field.addEventListener('input',()=>{confirmAccess.checked=false;});
 return {toggle,panel,clearConfirmation:()=>{confirmAccess.checked=false;},review:(plan,c,id,date,time,ctx,edit,combine)=>toggle.checked?manualPlacement(plan,c,id,date,time,ctx,edit,combine,locations.map(x=>x.value),confirmAccess.checked):exactPlacement(plan,c,id,date,time,ctx,edit,combine)};
}
function overrideWarnings(o){
 const box=el('div',undefined,'manual-override-warning');
 box.append(el('strong','Review exceptions before saving'),...(o.warnings.length?[list(o.warnings)]:[el('p','No hard scheduling exceptions at this time.','fine')]),el('p','This sets only the selected workout/group. Automatic scheduling will keep it in place. Google Calendar is unchanged.','fine'));
 return box;
}
async function reviewSingle(id,initial=null){
 const token=++reviewSeq;
 status('Checking current availability…');
 try{
  const snapshot=await contextNow();if(token!==reviewSeq)return;const {plan,calendar,context}=snapshot,s=plan.find(x=>x.id===id);if(!s)throw Error('Workout no longer exists.');
  const root=proposalBox();status('');root.append(el('h3','Schedule '+names[s.sport]),el('p','Current: '+s.date+' · '+s.minutes+' min. Changes are proposals only.','fine'));
  root.append(action('Dismiss / keep current',()=>{clearReview();status('No schedule changes made.');}));
  if(!calendar.preferences.confirmed&&!calendar.logistics?.enabled)root.append(el('p','Save training windows for automatic suggestions, or review an exact manual time.','fine'));
  const options=candidates(plan,calendar,id,context,5),combined=combinedOptions(plan,calendar,id,context),short=shortOptions(plan,calendar,id,context);
  const approve=async (o,valid=()=>true)=>{
   status('Checking placement…');
   try{let fresh=await contextNow();if(token!==reviewSeq||!valid())return;if(JSON.stringify(fresh.plan)!==JSON.stringify(snapshot.plan)||JSON.stringify(fresh.calendar)!==JSON.stringify(snapshot.calendar))throw Error('Schedule changed. Review new options.');
    if(!confirm((isDateMove(o,plan)?'Move workout date from '+originalSummary(o.ids,plan,calendar)+' to ':'Apply ')+changeSummary(o,plan)+'? '+(o.coverage==='complete'?'Review last-minute commitments.':'Calendar coverage is '+o.coverage+'. Confirm you checked actual availability.')+' '+(o.routine?routineText(o.routine)+' '+o.warnings.join(' '):'')+(o.manualOverride?' Manual override: '+o.warnings.join(' ')+' Confirm actual availability, facilities and recovery.':'')+' Google Calendar will not be changed.')){status('No schedule changes made. You can edit or dismiss the proposal.');return;}
    fresh=await contextNow();if(token!==reviewSeq||!valid())return;if(JSON.stringify(fresh.plan)!==JSON.stringify(snapshot.plan)||JSON.stringify(fresh.calendar)!==JSON.stringify(snapshot.calendar))throw Error('Schedule changed. Review again.');
    const next=recordPlacement(fresh,applyPlacement(fresh.plan,fresh.calendar,id,o,fresh.context));savePlacement(next.plan,next.calendar);selected=o.date;status(o.manualOverride?'Schedule saved locally. Manual override protected. Review publishing separately.':'Schedule saved locally. Review publishing separately.');clearReview();await refresh();renderCalendar();
   }catch(e){status(e.message);message.textContent=e.message+' No schedule changes were saved.';}
  };
  root.append(action('Refresh alternatives',()=>reviewSingle(id)));
  const group=editableGroup(plan,calendar,id),first=group[0],assigned=calendar.assignments.find(a=>a.id===first.id);
  const form=el('form',undefined,'stacked'),date=el('input'),time=el('input'),minutes=el('input');
  date.type='date';date.required=true;time.type='time';time.required=true;
  minutes.type='number';minutes.min=5;minutes.max=first.minutes;minutes.step=1;minutes.required=true;minutes.disabled=group.length>1;
  date.value=s.date;time.value=assigned?localTime(assigned.start):options[0]?localTime(options[0].slots[0].start):'06:00';minutes.value=first.minutes;
  form.append(label('Choose exact date',date),label(group.length>1?'First workout start time':'Start time',time),label(group.length>1?'First workout duration (min)':'Workout duration (min)',minutes));
  form.append(el('p','Time edits keep the current workout date. Change the date field yourself to move it.','fine'));
  form.append(el('p',group.length>1?'Linked sessions remain together. Change component durations in Training.':'You can keep or shorten the prescribed duration here. Review longer sessions in Training.','fine'));
  const b=el('button','Review exact time');b.type='submit';
  const preview=el('div');preview.setAttribute('aria-live','polite');
  const message=el('p','','error');message.setAttribute('role','status');
  let previewVersion=0;
  const reset=()=>{previewVersion++;preview.replaceChildren();message.textContent='';};
  const manual=manualControls(form,group,calendar,reset,[date,time,minutes],initial);
  form.append(b,message,preview);
  const fill=o=>{reset();manual.clearConfirmation();date.value=s.date;time.value=localTime(o.slots[0].start);minutes.value=o.slots[0].minutes;form.scrollIntoView({block:'center'});date.focus({preventScroll:true});};
  form.oninput=reset;
  form.onsubmit=e=>{e.preventDefault();reset();const version=previewVersion;
   try{const o=manual.review(plan,calendar,id,date.value,time.value,context,group.length===1?Number(minutes.value):false,false);
    preview.append(describeChange(o,plan,calendar),el('p','Availability: '+o.coverage+' · '+o.warnings.join(' '),'fine'));
    if(o.routine)preview.append(showRoutine(o.routine));if(o.manualOverride)preview.append(overrideWarnings(o));preview.append(action(o.manualOverride?'Review and save override':'Confirm edited time',()=>{if(version===previewVersion)approve(o,()=>version===previewVersion);},'primary'));
   }catch(err){message.textContent=err.message;}
  };
  root.append(el('h4','Edit date, time and duration'),form);
  if(initial&&initial.ids.join("|")===group.map(x=>x.id).join("|"))fill(initial);
  if(!options.length)root.append(el('p','No automatic full-duration alternatives under saved constraints. Keep the current workout, or deliberately review a manual override if actual availability permits.','fine'));
  for(const [i,o] of options.entries()){
   const a=el('div',undefined,'cal-option');a.append(el('p',i===0?'Preferred alternative':'Alternative','fine'),describeChange(o,plan,calendar),el('p','Availability: '+o.coverage+' · '+o.warnings.join(' '),'fine'),action('Approve '+pretty(o.date)+' '+localTime(o.slots[0].start),()=>approve(o)),action('Edit time on current date',()=>fill(o)));if(isDateMove(o,plan))a.append(action('Edit proposed date '+pretty(o.date),()=>{fill(o);date.value=o.date;}));if(o.routine)a.append(showRoutine(o.routine));root.append(a);
  }
  if(combined.length){const d=el('details');d.append(el('summary','Combine compatible gym workouts (one trip)'));for(const o of combined)d.append(describeChange(o,plan,calendar),showRoutine(o.routine),action('Approve shared gym routine',()=>approve(o)));root.append(d);}
  if(short.length){const d=el('details');d.append(el('summary','Shorter alternatives (optional)'));for(const o of short)d.append(describeChange(o,plan,calendar),el('p',o.warnings.join(' '),'fine'),action('Approve shorter option',()=>approve(o)),action('Edit shorter option on current date',()=>fill(o)),...(isDateMove(o,plan)?[action('Edit shorter option on '+pretty(o.date),()=>{fill(o);date.value=o.date;})]:[]));root.append(d);}
root.scrollIntoView({block:'start'});
 }catch(e){status(e.message);}
}
async function reviewWeek(){
 const token=++reviewSeq;
 status('Checking current availability…');
 try{
  const snapshot=await contextNow();if(token!==reviewSeq)return;const {plan,calendar,context}=snapshot;
  const root=proposalBox();status('');root.append(el('h3','Proposed weekly placements'),action('Dismiss / keep current',()=>{clearReview();status('No schedule changes made.');}));
  if(!calendar.preferences.confirmed&&!calendar.logistics?.enabled){root.append(el('p','Save your training windows first.'));$('calendarPrefs').open=true;return;}
  const chosen=monday(selected),mode=calendar.logistics?.enabled?$('personalMode').value:'repair',ctx={...context,mode};
  const batch=weekProposal(plan,calendar,chosen,ctx);
  if(mode==='validate'&&calendar.logistics?.enabled){
   root.append(el('p','Validation only — no workouts or times changed.'));
   const sessions=plan.filter(s=>s.date>=chosen&&s.date<=dayAdd(chosen,6)&&s.status==='planned');
   for(const s of sessions){const f=conflictFor(plan,calendar,s,context.now);root.append(el('p',pretty(s.date)+' · '+names[s.sport]+' · '+(f.state==='scheduled'&&!f.conflicts.length?(f.manual?'Manual override · protected':'Ready for review'):f.conflicts.join(' ')||f.state),'fine'));}
   root.append(el('p',batch.unplaced.length+' future sessions need placement or review. Choose Repair to propose minimal changes.','fine'));return;
  }
  if(!batch.options.length&&!batch.unplaced.length){root.append(el('p','No new placements. Existing times were not overwritten.'));return;}
  const choices=batch.options.map(({id,option})=>({id,option,included:!isDateMove(option,plan)}));
  let editing=null;
  const replay=(list,base=snapshot,activeContext=ctx)=>{
   let next={plan:base.plan,calendar:base.calendar};
   for(const x of list)if(x.included)next=applyPlacement(next.plan,next.calendar,x.id,x.option,activeContext);
   return next;
  };
  const renderDraft=()=>{
   // Preserve the draft, including edits and selection states. No local writes.
   root.replaceChildren(el('h3','Proposed weekly placements'),action('Dismiss / keep current',()=>{clearReview();status('No schedule changes made.');}));
   root.append(el('p','Draft only. Date moves start unchecked. Review each change, then approve the selected placements together.','fine'));
   const draftMessage=el('p','','fine');draftMessage.setAttribute('role','status');
   for(const [i,x] of choices.entries()){
    const card=el('div',undefined,'cal-option'),check=el('input');check.type='checkbox';check.checked=x.included;check.disabled=editing!==null;
    const moved=isDateMove(x.option,plan);
    const lab=label(moved?'Include this date move':'Include this placement',check);lab.className='cal-check';
    check.onchange=()=>{x.included=check.checked;};
    card.append(lab,describeChange(x.option,plan,calendar),el('p','Availability: '+x.option.coverage+' · '+x.option.warnings.join(' '),'fine'));
    if(x.option.routine)card.append(showRoutine(x.option.routine));
    const edit=action('Review separately / edit',()=>{editing=i;renderDraft();});edit.disabled=editing!==null;
    card.append(edit);
    if(editing===i){
     const group=x.option.ids.map(id=>plan.find(s=>s.id===id)),first=group[0],a=calendar.assignments.find(y=>y.id===first.id);
     const form=el('form',undefined,'stacked'),date=el('input'),time=el('input'),minutes=el('input');
     date.type='date';date.required=true;date.value=first.date;
     time.type='time';time.required=true;time.value=localTime(x.option.slots[0].start);
     minutes.type='number';minutes.required=true;minutes.min=5;minutes.max=first.minutes;minutes.step=1;minutes.value=x.option.slots[0].minutes;minutes.disabled=group.length>1;
     const msg=el('p','','fine'),preview=el('div');msg.setAttribute('role','status');preview.setAttribute('aria-live','polite');
     const clear=()=>{msg.textContent='';preview.replaceChildren();};
     form.append(el('h4','Edit this draft placement'),el('p','The original workout date is selected. To move the workout, deliberately change the date. No other draft choices will be lost.','fine'),
      label('Choose exact date',date),label(group.length>1?'First workout start time':'Start time',time),label(group.length>1?'First workout duration (min)':'Workout duration (min)',minutes));
     if(moved)form.append(action('Use proposed date '+pretty(x.option.date),()=>{date.value=x.option.date;manual.clearConfirmation();clear();}));
     const manual=manualControls(form,group,calendar,clear,[date,time,minutes],x.option);
     const submit=el('button','Review exact time');submit.type='submit';form.append(submit,action('Back to weekly review',()=>{editing=null;renderDraft();}),msg,preview);
     form.oninput=clear;
     form.onsubmit=e=>{e.preventDefault();clear();try{
      const prior=replay(choices.slice(0,i)),o=manual.review(prior.plan,prior.calendar,x.id,date.value,time.value,ctx,group.length===1?Number(minutes.value):false,group.length>1);
      // Check the rest of the selected draft without making any writes. If a
      // rest-of-week conflict appears, retain the edit and let the user adjust.
      const revised={...x,option:o,included:true};
      let issue='';try{replay([...choices.slice(0,i),revised,...choices.slice(i+1)]);}catch(err){issue='Other selected placements may now conflict. Review their times or uncheck them before approval. '+err.message;}
      preview.append(describeChange(o,plan,calendar),el('p','Availability: '+o.coverage+' · '+o.warnings.join(' '),'fine'));
      if(o.routine)preview.append(showRoutine(o.routine));if(o.manualOverride)preview.append(overrideWarnings(o));if(issue)preview.append(el('p',issue,'error'));
      preview.append(action('Keep edit in weekly draft',()=>{x.option=o;x.included=true;editing=null;renderDraft();status('Draft updated. Nothing saved yet.');},'primary'));
     }catch(err){msg.textContent=err.message;}};
     card.append(form);queueMicrotask(()=>form.scrollIntoView({block:'center'}));
    }
    root.append(card);
   }
   if(batch.unplaced.length){
    root.append(el('h4','Needs review · '+batch.unplaced.length+' session(s)'));
    for(const id of batch.unplaced){const s=plan.find(x=>x.id===id);if(s)root.append(el('p',pretty(s.date)+' · '+names[s.sport]+' · '+(conflictFor(plan,calendar,s,context.now).conflicts.join(' ')||'No suitable time found. Keep unscheduled or review alternatives.'),'fine'));}
   }
   root.append(el('p','Completed sessions and locked dates/workouts are preserved. No catch-up volume is added.','fine'),draftMessage);
   const approve=action('Approve weekly placements',async()=>{
    try{
     if(editing!==null)throw Error('Finish or cancel the draft edit first.');
     const approvedChoices=JSON.parse(JSON.stringify(choices)),chosenOptions=approvedChoices.filter(x=>x.included);if(!chosenOptions.length)throw Error('Select at least one placement or dismiss the proposal.');
     let fresh=await contextNow();if(token!==reviewSeq)return;
     if(JSON.stringify(fresh.plan)!==JSON.stringify(plan)||JSON.stringify(fresh.calendar)!==JSON.stringify(calendar))throw Error('Schedule changed. Review again.');
     if(editing!==null||JSON.stringify(choices)!==JSON.stringify(approvedChoices))throw Error('Draft changed. Review again.');
     replay(approvedChoices,fresh,{...fresh.context,mode});
     const moves=chosenOptions.filter(x=>isDateMove(x.option,plan)).flatMap(x=>[originalSummary(x.option.ids,plan,calendar)+' → '+changeSummary(x.option,plan)]);
     if(!confirm('Apply '+chosenOptions.length+' placement groups? '+(moves.length?'Date moves: '+moves.join('; ')+'. ':'No dates changed. ')+'Confirm actual availability. '+chosenOptions.filter(x=>x.option.manualOverride).map(x=>'Manual override '+changeSummary(x.option,plan)+': '+x.option.warnings.join(' ')).join('; ')+' No Google Calendar changes yet.')){status('No schedule changes made. You can edit or dismiss the proposal.');return;}
     fresh=await contextNow();if(token!==reviewSeq)return;
     if(JSON.stringify(fresh.plan)!==JSON.stringify(plan)||JSON.stringify(fresh.calendar)!==JSON.stringify(calendar))throw Error('Schedule changed. Review again.');
     if(editing!==null||JSON.stringify(choices)!==JSON.stringify(approvedChoices))throw Error('Draft changed. Review again.');
     const next=recordPlacement(fresh,replay(approvedChoices,fresh,{...fresh.context,mode}));
     savePlacement(next.plan,next.calendar);status('Weekly placements saved.');clearReview();await refresh();renderCalendar();
    }catch(e){draftMessage.textContent=e.message+' No placements were saved.';status(e.message);}
   },'primary');approve.disabled=editing!==null;root.append(approve);
  };
  renderDraft();root.scrollIntoView({block:'start'});
 }catch(e){status(e.message);}
}
function prefInput(name,type,value){const n=el('input');n.type=type;n.name=name;n.value=value??'';return n;}
function prefForm(c){
 const p=c.preferences,w=$('calendarWindows'),f=$('calendarFacilities'),b=$('calendarBuffers');w.replaceChildren();f.replaceChildren();b.replaceChildren();
 const timeRow=(prefix,win)=>{const r=el('div',undefined,'cal-pair');r.append(label('Start',prefInput(prefix+'-start','time',win?timeLabel(win.start):'')),label('End',prefInput(prefix+'-end','time',win?timeLabel(win.end===1440?1439:win.end):'')));return r;};
 for(const d of [1,2,3,4,5,6,0]){
  const div=el('section',undefined,'cal-pref-day');div.append(el('h4',dayNames[d]));const ws=p.windows.filter(x=>x.day===d);
  div.append(timeRow('w'+d+'-0',ws[0]),el('p','Optional second window','fine'),timeRow('w'+d+'-1',ws[1]));w.append(div);
 }
 for(const sport of ['swimming','strength']){
  const d=el('details');d.append(el('summary',sport==='swimming'?'Pool':'Gym'));for(const i of [1,2,3,4,5,6,0]){const v=el('div',undefined,'cal-pref-day');v.append(el('h4',dayNames[i]),timeRow(sport+i,p.facilities[sport].find(w=>w.day===i)));d.append(v);}f.append(d);
 }
 for(const k of sports){const div=el('div',undefined,'cal-pref-day');div.append(el('h4',names[k]));const r=el('div',undefined,'cal-pair');for(const t of ['before','after']){const n=prefInput(k+'-'+t,'number',p.buffers[k][t]);n.min=0;n.max=120;n.required=true;r.append(label(t==='before'?'Before (min)':'After (min)',n));}div.append(r);b.append(div);}
 $('calendarPrefsForm').elements.spacing.value=p.minSpacing;$('calendarPrefsForm').elements.transition.value=p.brickTransition;
}
function manualList(c){
 const root=$('calManualList');root.replaceChildren();
 if(!c.manual.length){root.append(el('p','No private manual blocks.','fine'));return;}
 for(const b of [...c.manual].sort((a,b)=>a.start.localeCompare(b.start)).slice(-30)){
  const div=el('div',undefined,'cal-review');div.append(el('p',localDate(b.start)+' · '+localTime(b.start)+' – '+localTime(b.end)),action('Remove block',()=>{try{if(!confirm('Remove this local busy block only?'))return;const latest=loadCalendar();saveCalendar({...latest,manual:latest.manual.filter(x=>x.id!==b.id)});clearReview();renderCalendar();}catch(e){status(e.message,'calImportStatus');}}));root.append(div);
 }
}
const contextLabels={travel:'Travel / away from home','morning-preferred':'Prefer mornings (soft preference)','informational':'Reminder only'};
const facilityLabels={pool:'Pool confirmed',gymBike:'Stationary bike confirmed',treadmill:'Treadmill confirmed',outdoorRun:'Outdoor run route confirmed',strength:'Strength equipment confirmed'};
let contextEditId=null;
function syncContextDates(advance=false){
 const f=$('calContextForm').elements,start=f.start.value;
 f.end.min=start;f.end.max=start?dayAdd(start,92):'';
 if(advance&&start&&(!f.end.value||f.end.value<start))f.end.value=start;
 const message=!start||!f.end.value?'Choose both dates.':f.end.value<start?'End date must be on or after the start date.':f.end.value>f.end.max?'Choose a range of up to 93 calendar days.':'';
 f.end.setAttribute('aria-invalid',String(!!message));$('calContextDateStatus').textContent=message;
 return !message;
}
function describeContext(r){
 const available=r.kind==='travel'?Object.keys(facilityLabels).filter(k=>r.access[k]).map(k=>facilityLabels[k]):[];
 return contextLabels[r.kind]+' · '+r.start+' to '+r.end+(r.kind==='travel'?' · '+(available.join(', ')||'No training facilities confirmed'):'');
}
function renderContexts(c){
 const root=$('calContextList');root.replaceChildren();
 for(const r of c.contexts??[]){
  const card=el('div',undefined,'cal-option');card.append(el('p',describeContext(r)),action('Edit date context',()=>{
   const f=$('calContextForm').elements;contextEditId=r.id;f.start.value=r.start;f.end.value=r.end;f.kind.value=r.kind;syncContextDates();
   for(const k of Object.keys(facilityLabels))f[k].checked=r.kind==='travel'&&r.access[k];$('calContextAccess').hidden=r.kind!=='travel';$('calContextForm').scrollIntoView({block:'start'});status('Editing saved date context.','calContextFormStatus');
  }),action('Remove date context',()=>{try{if(!confirm('Remove this context only? Workouts and Google events remain unchanged.'))return;const c=loadCalendar();saveCalendar({...c,contexts:(c.contexts??[]).filter(x=>x.id!==r.id)});clearReview();renderCalendar();status('Date context removed.','calContextStatus');}catch(e){status(e.message,'calContextStatus');}}));root.append(card);
 }
 if(!c.contexts?.length)root.append(el('p','No saved date contexts. Travel access is not inferred from busy time.','fine'));
}
function contextRequest(){
 const start=monday(selected),end=dayAdd(start,13);
 return 'Review my authorized Google Calendar events for '+start+' to '+end+' in America/New_York, excluding 70.3 Training. Do not create/edit/delete anything. Identify explicit travel periods (not busy/free status alone), soft preferences I confirm, and informational reminders. Do not infer facility access, travel dates or timezones from ambiguous entries; ask me to confirm ambiguity before returning JSON. Never include titles, locations, descriptions, attendees, calendar identifiers or other personal details in the result. Travel access defaults to false unless I confirm facilities, including outdoor route. Keep true busy intervals in the separate availability workflow. Report incomplete coverage to me before generating the context result; do not imply unknown dates are free. Return JSON only once reviewed: '+JSON.stringify({type:'triathlon-calendar-context',version:1,contexts:[{id:'travel-1',kind:'travel',start:'YYYY-MM-DD',end:'YYYY-MM-DD',access:{pool:false,gymBike:false,treadmill:false,outdoorRun:false,strength:false}},{id:'note-1',kind:'informational',start:'YYYY-MM-DD',end:'YYYY-MM-DD'}]})+'. Allowed kinds travel, morning-preferred, informational. Dates inclusive and expressed in New York dates; only include confirmed entries, use [] if none. No external event IDs.';
}
// Context review cards do not mutate local data until the surrounding review is approved.
function reviewContextCards(root,rows,existing){
 const choices=[];
 for(const r of contextReviewRows(existing,rows)){
  const card=el('div',undefined,'cal-option');card.append(el('p',contextLabels[r.kind]+' · '+r.start+' to '+r.end));
  if(r.alreadySaved){card.append(el('p','Already saved for these dates. Existing facility choices retained. Edit the saved date context if needed.','fine'));root.append(card);continue;}
  const include=el('input');include.type='checkbox';include.checked=!r.overlap;
  const check=label(r.overlap?'Include overlapping dates after checking existing context':'Include these dates',include);check.className='cal-check';card.append(check);
  if(r.overlap)card.append(el('p','Overlaps a saved context. Existing record stays; review its dates first to avoid unintended extra restrictions.','fine'));
  const access={};
  if(r.kind==='travel'){
   card.append(el('p','Confirm only facilities you can use. Unchecked means unavailable.','fine'));
   for(const [key,title] of Object.entries(facilityLabels)){const cb=el('input');cb.type='checkbox';cb.checked=r.access[key];access[key]=cb;const l=label(title,cb);l.className='cal-check';card.append(l);}
  }
  choices.push(()=>include.checked?{id:r.id,kind:r.kind,start:r.start,end:r.end,...(r.kind==='travel'?{access:Object.fromEntries(Object.entries(access).map(([k,v])=>[k,v.checked]))}:{})}:null);
  root.append(card);
 }
 return ()=>choices.map(read=>read()).filter(Boolean);
}
function previewContexts(){
 const root=$('calContextReview');
 try{const rows=parseContexts($('calContextPaste').value),c=loadCalendar(),original=JSON.stringify(c.contexts??[]);root.replaceChildren(el('p',rows.length+' reviewed context(s). No workouts are moved. Confirm facility access before saving.'));
  const selectedRows=reviewContextCards(root,rows,c.contexts??[]);
  if(rows.length)root.append(action('Save reviewed date contexts',()=>{try{
   if(!confirm('Add reviewed date contexts locally? Existing unrelated contexts, workouts and Google events stay unchanged.'))return;
   const fresh=loadCalendar();if(JSON.stringify(fresh.contexts??[])!==original)throw Error('Saved contexts changed. Review again before importing.');
   saveCalendar({...fresh,contexts:mergeReviewedContexts(fresh.contexts??[],selectedRows(),uid)});$('calContextPaste').value='';root.replaceChildren();clearReview();renderCalendar();status('Date contexts saved. Review the affected week.','calContextStatus');
  }catch(e){status(e.message,'calContextStatus');}},'primary'));
  status('Context review ready.','calContextStatus');
 }catch(e){root.replaceChildren();status('Context rejected: '+e.message,'calContextStatus');}
}
function formatBusyRequest(combined=false){
 const start=monday(selected),end=dayAdd(start,14);
 const base={type:combined?'triathlon-calendar-review':'triathlon-calendar-availability',version:1,start:iso(wallTime(start,0)),end:iso(wallTime(end,0)),generatedAt:'ACTUAL_CURRENT_ISO_TIMESTAMP',coverage:'complete_OR_partial',busy:[{start:'ISO_TIMESTAMP_WITH_OFFSET',end:'ISO_TIMESTAMP_WITH_OFFSET'}]};
 const request='Use my connected Google Calendar to retrieve busy intervals for '+start+' through '+dayAdd(end,-1)+' in America/New_York. Query my primary and selected personal/work calendars, excluding the dedicated "70.3 Training" calendar and informational holiday/sports subscriptions. Authoritative time conflicts are Google Calendar Free/Busy only: preserve all Busy intervals even for multi-day travel; Free events must not block time. Clip and merge returned busy intervals to the requested range. If a selected calendar is inaccessible, report partial coverage; do not assume free time. ';
 const context=combined?'Also read authorized events over the same range, including Free/all-day entries, and classify explicitly indicated travel/away-from-home periods, visitor periods (morning-preferred only if supported by my stated preferences), and informational reminders. Do not infer travel from Busy status, or infer facilities, permissions, timezones or dates from ambiguous events. Omit uncertain classifications and mark contextCoverage partial if event access or interpretation is incomplete. For all-day events, treat the Google exclusive end date as exclusive; convert to inclusive New York calendar dates for contexts, clipping to the requested range. For timed travel periods use New York dates intersected by the period, excluding an exact midnight end. Combine exact duplicate kind/date ranges. No facility access fields; I confirm those in the app. Use contextCoverage complete only if event retrieval and interpretation are complete. ': '';
 return request+context+'Return JSON only, in a fenced JSON code block for reliable copying, with no titles, locations, attendees, descriptions, event/calendar IDs or other personal details. Format: '+JSON.stringify(combined?{...base,contextCoverage:'complete_OR_partial',contexts:[{kind:'travel',start:'YYYY-MM-DD',end:'YYYY-MM-DD'}]}:base)+'. Allowed context kinds: travel, morning-preferred, informational. Replace placeholders with actual values. Use empty arrays only when no matching results were returned and distinguish partial coverage. Do not create, edit or delete any calendar events.';
}
async function copyOrShow(value,target,id){
 try{await navigator.clipboard.writeText(value);status('Copied. Paste into ChatGPT or Files as appropriate.',id);}
 catch{const ta=el('textarea');ta.value=value;ta.readOnly=true;ta.rows=5;target.append(ta);status('Copy this text manually.',id);}
}
function availabilityPreview(text){
 const root=$('calImportReview');
 try{const {snapshot:s,contexts,combined}=parseCalendarImport(text),c=loadCalendar(),original=JSON.stringify([c.snapshot,c.contexts??[]]);
  root.replaceChildren(el('div','Review: '+localDate(s.start)+' – '+localDate(Date.parse(s.end)-1)+' · '+s.coverage+' coverage · '+s.busy.length+' merged busy blocks. Prior imported availability will be replaced; private manual blocks stay.','cal-review'));
  status('Availability reviewed. Check the intervals below, then import to save.','calImportStatus');
  const d=el('details');d.open=true;d.append(el('summary','Review busy intervals'));for(const b of s.busy.slice(0,30))d.append(el('p',localDate(b.start)+' '+localTime(b.start)+' – '+localDate(b.end)+' '+localTime(b.end),'fine'));if(s.busy.length>30)d.append(el('p','First 30 shown.','fine'));root.append(d);
  let readRows=()=>[];
  if(combined){
   root.append(el('h3','Review detected travel & reminders'),el('p','Context retrieval: '+s.contextCoverage+'. Busy blocks apply independently. Confirm trip dates and facilities here; prior saved contexts are retained.','fine'));
   if(s.contextCoverage==='partial')root.append(el('p','Some event context could not be confirmed. Check for missing travel or changes before scheduling.','error'));
   if(!contexts.length)root.append(el('p','No definite date contexts returned. This does not prove you are at home.','fine'));
   readRows=reviewContextCards(root,contexts,c.contexts??[]);
  }
  root.append(action(combined?'Import reviewed availability & contexts':'Import reviewed availability',()=>{try{
   if(!confirm('Save reviewed busy blocks'+(combined?' and included date contexts':'')+' locally and replace the previous imported snapshot? Workouts and Google events stay unchanged.'))return;
   const fresh=loadCalendar();
   if(JSON.stringify([fresh.snapshot,fresh.contexts??[]])!==original)throw Error('Saved calendar information changed. Review again before importing.');
   if(fresh.snapshot&&Date.parse(s.generatedAt)<Date.parse(fresh.snapshot.generatedAt))throw Error('This snapshot is older than saved availability. Retrieve current calendar data.');
   const next=combined?{...fresh,snapshot:s,contexts:mergeReviewedContexts(fresh.contexts??[],readRows(),uid)}:{...fresh,snapshot:s};
   saveCalendar(next);root.replaceChildren();$('calBusyPaste').value='';clearReview();status(combined?'Availability imported with reviewed contexts. Review coverage and conflicts.':'Availability imported. Review coverage and conflicts.','calImportStatus');renderCalendar();
  }catch(e){status(e.message,'calImportStatus');}},'primary'),action('Dismiss calendar import',()=>{root.replaceChildren();status('Review dismissed. Nothing saved.','calImportStatus');}));
 }catch(e){root.replaceChildren();status('Import rejected: '+e.message,'calImportStatus');}
}
function publishRequest(payload){
 return 'Review the following proposed training events for my dedicated Google Calendar "70.3 Training" ONLY. Do not create, edit, or delete any event until you display the concrete proposed changes and I explicitly approve. Re-check busy availability on the relevant calendars excluding dedicated training events; disclose inaccessible calendars. On the target calendar, search by exact workout marker across both old and new times and read any prior event ID; if duplicate or unclear, stop. Update a verified existing matching event by ID only; never create a second copy of a matching workout. No guests, no Google Meet, private visibility. Do not touch unrelated events or delete anything. After approved changes, read back each event and provide a JSON receipt with type "triathlon-calendar-receipt", version 1, calendar "70.3 Training", items [{id,marker,eventId,start,end,fingerprint,verifiedAt,status:"verified"}]; exact id/marker/fingerprint must match request, return only events actually verified. Convert returned start/end to UTC ISO strings. Do not claim success for failed writes. Payload:\n'+JSON.stringify(payload,null,2);
}
function publishData(){
 const plan=loadPlan(),c=loadCalendar(),profile=loadProfile(),start=monday(selected);
 return publication(plan,c,profile,start,dayAdd(start,6),{details:$('calPublishDetails').checked});
}
function reviewPublish(){
 try{const payload=publishData(),root=$('calPublishReview');root.replaceChildren();const box=el('div',undefined,'cal-review');
  box.append(el('h4','Publishing review'),el('p',payload.events.length+' new or changed event(s); '+payload.blocked.length+' blocked or past; '+payload.review.length+' existing event(s) need separate review.'));
  if(payload.blocked.length)box.append(el('p','Manual overrides that still overlap imported busy time cannot be exported here. Review external availability separately; local decisions remain saved.','fine'));
  for(const e of payload.events)box.append(el('p',localDate(e.start)+' '+localTime(e.start)+'–'+localTime(e.end)+' · '+e.title+(e.priorEventId?' · update existing':' · search before creating')+' · coverage '+e.coverage+(e.preparedICS?' · ICS already prepared; check for existing event':''),'fine'));
  if(payload.review.length)box.append(el('p','Some previously linked events are no longer current. Inspect and authorize removal or update separately in ChatGPT. Nothing is deleted.','fine'));
  if(payload.events.length)box.append(action('Copy publishing request',async()=>{try{if(JSON.stringify(publishData())!==JSON.stringify(payload))throw Error('Schedule or publish settings changed. Review again.');if(!confirm('Copy these '+payload.events.length+' workout event proposals for review in ChatGPT? No events are written yet.'))return;await copyOrShow(publishRequest(payload),box,'calPublishStatus');}catch(e){status(e.message,'calPublishStatus');}},'primary'));
  root.append(box);
 }catch(e){status(e.message,'calPublishStatus');}
}
function receiptReview(){
 try{const text=$('calReceiptPaste').value,c=loadCalendar(),plan=loadPlan(),profile=loadProfile(),next=parseReceipts(text,plan,c,profile);const root=$('calReceiptPreview');root.replaceChildren(el('p','Receipt matches current workout schedule. This is a user-provided report, not a live API verification by the PWA.','fine'),action('Save reviewed receipt',()=>{try{if(!confirm('Save the verified event IDs from your ChatGPT receipt locally?'))return;const fresh=parseReceipts(text,loadPlan(),loadCalendar(),loadProfile());saveCalendar(fresh);root.replaceChildren();$('calReceiptPaste').value='';status('Calendar receipt saved. Unchanged linked workouts will not be proposed again.','calPublishStatus');clearReview();renderCalendar();}catch(e){status(e.message,'calPublishStatus');}},'primary'));}
 catch(e){$('calReceiptPreview').replaceChildren();status('Receipt rejected: '+e.message,'calPublishStatus');}
}
function downloadICS(){
 try{
  const p=publishData(),c=loadCalendar(),events=p.events.filter(e=>!e.priorEventId&&!c.prepared.some(v=>v.id===e.id));
  if(!events.length)throw Error('No new unlinked, previously unprepared events. Use ChatGPT to review existing events.');
  if(!confirm('Prepare '+events.length+' event(s) as a one-time ICS file? Confirm calendar availability. Import only once to 70.3 Training; file import is not live synchronization.'))return;
  const now=Date.now(),blob=new Blob([makeICS(events,now)],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='70.3-training-'+monday(selected)+'.ics';
  saveCalendar({...c,prepared:[...c.prepared,...events.map(e=>({id:e.id,at:iso(now)}))]});a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status('ICS prepared. Import is not confirmed; repeat export blocked.','calPublishStatus');renderCalendar();
 }catch(e){status(e.message,'calPublishStatus');}
}
export async function renderCalendar({plan,rows,historyAvailable=true,refreshForm=false}={}){
 if(!initialized)return;const stamp=++renderSeq;
 try{
  plan=plan??loadPlan();const c=loadCalendar(),profile=loadProfile(),now=Date.now(),today=localDay(new Date(now));
  if(refreshForm)prefForm(c);
  if(stamp!==renderSeq)return;
  renderToday(plan,c,today,now);
  if($('calendar').hidden)return;
  current={plan,c,profile};
  $('personalModes').hidden=!c.logistics?.enabled;$('calSuggestWeek').textContent=c.logistics?.enabled?($('personalMode').value==='validate'?'Validate week':'Review proposed week'):'Suggest week';
  renderPersonal(c,selected,()=>{clearReview();renderCalendar();});
  const [start,end]=dateSpan();$('calDate').value=selected;$('calManualForm').elements.date.value=selected;$('calPeriod').textContent=view==='day'?pretty(selected):view==='month'?monthFmt.format(new Date(selected+'T12:00:00Z')):pretty(start)+' – '+pretty(end)+' · '+end.slice(0,4);
  for(const b of document.querySelectorAll('[data-cal-view]'))b.setAttribute('aria-pressed',String(b.dataset.calView===view));
  $('calWeekAgenda').hidden=view!=='week';$('calWeekAgenda').textContent=weekAgenda?'Show selected day':'Show week agenda';
  $('calCoverage').replaceChildren(coverageCard(c,start,end,now));grid(plan,c,profile);overview(plan,c,now);agenda(plan,c,profile,now);manualList(c);renderContexts(c);$('calUndo').hidden=!c.undo;
 }catch(e){$('todayCalendar').replaceChildren(el('p','Calendar unavailable: '+e.message,'error'));status('Calendar unavailable: '+e.message+' Nothing was erased.');}
}
export function initCalendar(reload,open){
 initialized=true;refresh=reload;openSession=open;
 initGoogleCalendar({getDate:()=>selected,onPreview:availabilityPreview,onRefresh:()=>{clearReview();renderCalendar();}});
 try{prefForm(loadCalendar());}catch(e){status(e.message);}
 $('calToday').onclick=()=>selectDay(localDay());$('calPrev').onclick=()=>movePeriod(-1);$('calNext').onclick=()=>movePeriod(1);$('calDate').onchange=()=>{if($('calDate').value)selectDay($('calDate').value);};
 for(const b of document.querySelectorAll('[data-cal-view]'))b.onclick=()=>{view=b.dataset.calView;weekAgenda=false;clearReview();renderCalendar();};
 $('calUndo').onclick=async()=>{try{
  const fresh=await contextNow();if(!confirm('Undo the last local schedule approval? Prior dates, durations and times are restored, but may need review under current constraints. Google events are unchanged.'))return;
  const latest=await contextNow();if(JSON.stringify(latest.plan)!==JSON.stringify(fresh.plan)||JSON.stringify(latest.calendar)!==JSON.stringify(fresh.calendar))throw Error('Schedule changed. Review again.');
  const next=undoPlacement(latest.plan,latest.calendar,latest.context);savePlacement(next.plan,next.calendar);clearReview();status('Last local schedule approval undone. Review conflicts and external events separately.');await refresh();renderCalendar();
 }catch(e){status(e.message);}};
 const contextForm=$('calContextForm'),cf=contextForm.elements;
 const resetContext=()=>{contextEditId=null;contextForm.reset();cf.start.value=selected;cf.end.value=selected;syncContextDates();$('calContextAccess').hidden=false;};
 $('calendarContext').ontoggle=()=>{if($('calendarContext').open&&!cf.start.value)resetContext();};
 cf.start.oninput=cf.start.onchange=()=>syncContextDates(true);cf.end.oninput=cf.end.onchange=()=>syncContextDates();
 cf.kind.onchange=()=>{$('calContextAccess').hidden=cf.kind.value!=='travel';};
 $('calContextCancel').onclick=()=>{resetContext();status('Context draft cleared.','calContextFormStatus');};
 contextForm.onsubmit=e=>{e.preventDefault();try{
  if(!syncContextDates())throw Error('Check the date range above.');
  const c=loadCalendar(),r={id:contextEditId??uid(),kind:cf.kind.value,start:cf.start.value,end:cf.end.value,access:Object.fromEntries(Object.keys(facilityLabels).map(k=>[k,cf[k].checked]))};
  if((c.contexts??[]).some(x=>x.id!==r.id&&contextKey(x)===contextKey(r)))throw Error('These dates already have this context type. Edit the existing saved context instead.');
  const contexts=cleanContexts([...(c.contexts??[]).filter(x=>x.id!==r.id),r]);
  if(!confirm('Save date context? Existing workouts stay in the plan until you approve schedule changes.'))return;
  saveCalendar({...c,contexts});clearReview();resetContext();renderCalendar();status('Date context saved. Review the week for conflicts.','calContextStatus');status('Date context saved.','calContextFormStatus');
 }catch(e){status(e.message,'calContextFormStatus');}};
 $('calCopyContext').onclick=()=>copyOrShow(contextRequest(),$('calContextReview'),'calContextStatus');
 $('calContextPreview').onclick=previewContexts;$('calContextPaste').oninput=()=>{$('calContextReview').replaceChildren();status('Ready to review date contexts.','calContextStatus');};
 $('calWeekAgenda').onclick=()=>{weekAgenda=!weekAgenda;renderCalendar();};$('calSuggestWeek').onclick=reviewWeek;$('personalMode').onchange=()=>{clearReview();$('calSuggestWeek').textContent=$('personalMode').value==='validate'?'Validate week':'Review proposed week';};
 $('calendarPrefsForm').onsubmit=e=>{e.preventDefault();try{
  const f=e.target.elements,read=(prefix,day)=>{const a=f[prefix+'-start'].value,b=f[prefix+'-end'].value;if(!a&&!b)return null;if(!a||!b)throw Error('Fill both start and end or leave both blank.');return {day,start:timeMinute(a),end:timeMinute(b)};};
  const windows=[],facilities={swimming:[],strength:[]};for(let day=0;day<7;day++){
   for(let n=0;n<2;n++){const w=read('w'+day+'-'+n,day);if(w)windows.push(w);}
   for(const key of Object.keys(facilities)){const w=read(key+day,day);if(w)facilities[key].push(w);}
  }
  const buffers={};for(const k of sports)buffers[k]={before:Number(f[k+'-before'].value),after:Number(f[k+'-after'].value)};
  const p=cleanPreferences({confirmed:true,windows,facilities,buffers,brickTransition:Number(f.transition.value),minSpacing:Number(f.spacing.value)});
  const c=loadCalendar();saveCalendar({...c,preferences:p});status('Training preferences saved. Existing placements will be checked for conflicts.','calPrefsStatus');clearReview();renderCalendar({refreshForm:true});
 }catch(err){status(err.message,'calPrefsStatus');}};
 $('calCopyCombined').onclick=()=>copyOrShow(formatBusyRequest(true),$('calImportReview'),'calImportStatus');
 $('calCopyBusy').onclick=()=>copyOrShow(formatBusyRequest(),$('calImportReview'),'calImportStatus');
 $('calBusyFileButton').onclick=()=>$('calBusyFile').click();$('calBusyFile').onchange=async()=>{const f=$('calBusyFile').files[0];$('calBusyFile').value='';if(!f)return;try{if(f.size>1_000_000)throw Error('File too large.');availabilityPreview(await f.text());}catch(e){status(e.message,'calImportStatus');}};
 $('calBusyPreview').onclick=()=>availabilityPreview($('calBusyPaste').value);$('calBusyPaste').oninput=()=>{$('calImportReview').replaceChildren();status('Ready to review pasted availability.','calImportStatus');};
 $('calManualForm').onsubmit=e=>{e.preventDefault();try{const f=e.target.elements, date=f.date.value,start=wallTime(date,timeMinute(f.start.value)),end=wallTime(date,timeMinute(f.end.value));const c=loadCalendar();if(end<=start)throw Error('End must be after the start on the same day.');saveCalendar({...c,manual:[...c.manual,{id:uid(),start:iso(start),end:iso(end)}]});status('Busy block saved.','calImportStatus');clearReview();renderCalendar();}catch(err){status(err.message,'calImportStatus');}};
 $('calRemoveSnapshot').onclick=()=>{try{if(!confirm('Remove imported availability only? Manual blocks and workouts remain.'))return;saveCalendar({...loadCalendar(),snapshot:null});status('Imported availability cleared.','calImportStatus');clearReview();renderCalendar();}catch(e){status(e.message,'calImportStatus');}};
 $('calPublishDetails').onchange=()=>$('calPublishReview').replaceChildren();$('calReviewPublish').onclick=reviewPublish;$('calReceiptReview').onclick=receiptReview;$('calReceiptPaste').oninput=()=>$('calReceiptPreview').replaceChildren();$('calICS').onclick=downloadICS;
 $('calDelete').onclick=()=>{try{if(!confirm('Delete local calendar times, preferences, busy blocks, and event receipt journal? Google events and workouts are unaffected. Export a full backup first.'))return;saveCalendar(emptyCalendar());clearReview();status('Local calendar data deleted. Existing workouts and Google Calendar events unchanged.');renderCalendar({refreshForm:true});}catch(e){status(e.message);}};
}
