import {renderCalendar} from './calendar-ui.mjs?v=0632';
import {renderRecovery} from './recovery-ui.mjs?v=0632';
import {prescribe,assessments} from './coaching.mjs?v=0632';
import {raceRoadmap,makePlan,extendPlan,planAnchor,planWeeks,sessionWeek,localDay,dayAdd,adherence,summarize,sports} from './planner.mjs?v=0632';
import {readHistory,saveHistory,identity} from './history.mjs?v=0632';
import {clock,printable} from './metrics.mjs?v=0632';
import {loadPlan as load,savePlan as save,loadProfile,saveProfile} from './storage.mjs?v=0632';
import {assessmentResult,recordAssessment,trainingZones,benchmarkTypes,pace,movePlan,scheduleOptions,matchCandidates,linkWorkout,cleanFeedback,timeline} from './training-tools.mjs?v=0632';
const $=id=>document.getElementById(id);
const node=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
let selectedBlock=null,renderSequence=0;
const notices=new Map();
const sportNames={cycling:'Bike',swimming:'Swim',running:'Run',strength:'Strength'};
const labels={warmup:'Warm-up',work:'Work',recovery:'Recovery',cooldown:'Cool-down',drill:'Drill',strength:'Strength',buffer:'Time buffer'};
function button(t,fn,cls){const b=node('button',t,cls);b.type='button';b.onclick=async()=>{try{await fn();}catch(e){$('planStatus').textContent=e.message;}};return b;}
function labeled(text,input){const l=node('label',text);l.append(input);return l;}
function choice(text,max,value){const select=node('select');select.setAttribute('aria-label',text);const blank=node('option','Not recorded');blank.value='';select.append(blank);for(let i=1;i<=max;i++){const o=node('option',String(i));o.value=String(i);select.append(o);}select.value=value==null?'':String(value);return select;}
function appendPrescription(container,q,s){
 container.append(node('p',q.objective));
 const spans=timeline(q,s.minutes),visual=node('div',undefined,'interval-timeline');
 visual.setAttribute('role','img');visual.setAttribute('aria-label',spans.map(x=>labels[x.type]+' '+Math.round(x.seconds/60*10)/10+' minutes').join(', '));
 // The width represents the scheduled duration including swim rests and buffer.
 for(const x of spans){const segment=node('span');segment.className='interval '+x.type;segment.style.flexGrow=String(x.seconds);segment.title=labels[x.type]+' · '+clock(x.seconds);visual.append(segment);}
 container.append(visual);
 const legend=node('div',undefined,'interval-legend');for(const type of [...new Set(spans.map(x=>x.type))]){const l=node('span',labels[type]);const mark=node('i');mark.className='interval '+type;l.prepend(mark);legend.append(l);}container.append(legend);
 if(q.distanceYards)container.append(node('p',q.distanceYards+' yd estimated · '+Math.ceil(q.estimatedSeconds/60)+' min including rests','fine'));
 const steps=node('ol',undefined,'workout-steps');for(const t of q.steps)steps.append(node('li',t));container.append(steps);
 if(q.targetBasis)container.append(node('p',q.targetBasis,'fine'));if(q.fueling)container.append(node('p','Fueling: '+q.fueling,'fine'));container.append(node('p','Alternative: '+q.alternative,'fine'));
}
function renderAssessment(profile){
 const assessment=$('assessments');assessment.replaceChildren();for(const a of assessments)assessment.append(node('p',a.title+': '+a.instructions,'fine'));
 const zones=$('trainingZones');zones.replaceChildren();for(const z of trainingZones(profile)){
  const card=node('div',undefined,'zone-card');card.append(node('h4',z.sport),node('p',z.basis,'fine'));
  const dl=node('dl',undefined,'zone-list');for(const [label,t] of z.zones){dl.append(node('dt',label),node('dd',t));}card.append(dl);zones.append(card);
 }
 zones.append(node('p','Targets are estimates, not measured lactate thresholds. Follow effort and symptoms over pace/power. A benchmark older than 90 days is flagged for review, not automatically discarded.','fine'));
 const h=$('benchmarkHistory');h.replaceChildren();
 const entries=[...(profile.benchmarks||[])].sort((a,b)=>b.date.localeCompare(a.date));
 if(!entries.length)h.append(node('p','No dated assessment history yet. Your existing profile values remain available.','fine'));
 for(const r of entries){let v=r.type==='ftp'?r.value+' W':r.type==='run5k'?pace(r.value*60):pace(r.value)+' /100 yd';h.append(node('p',(r.date||'Date unknown')+' · '+benchmarkTypes[r.type].label+' · '+v+' · '+r.details,'fine'));}
}
function dailyWeek(p,rows,today){
 const utc=new Date(today+'T12:00:00Z'),monday=dayAdd(today,-(utc.getUTCDay()+6)%7),sunday=dayAdd(monday,6),week=p.filter(s=>s.date>=monday&&s.date<=sunday);
 const a=adherence(week),actual=rows.filter(r=>{const d=localDay(new Date(r.activity.date));return d>=monday&&d<=sunday;}).reduce((n,r)=>n+r.activity.moving/60,0),planned=week.reduce((n,s)=>n+s.minutes,0);
 const progress=$('weekProgress');progress.replaceChildren();const box=node('div',undefined,'weekly-progress');box.append(node('h3','This week'),node('p',monday+' – '+sunday,'fine'));
 const stats=node('div',undefined,'week-stats');for(const [v,l] of [[a.completed+'/'+a.planned,'completed'],[Math.round(actual)+' min','logged'],[planned+' min','planned']]){const stat=node('div');stat.append(node('strong',v),node('span',l));stats.append(stat);}box.append(stats);
 if(a.planned){const bar=node('progress');bar.max=a.planned;bar.value=a.completed;bar.setAttribute('aria-label','Weekly session completion');box.append(bar);}
 progress.append(box);
}
export function openWorkout(s){
 selectedBlock=Math.floor((sessionWeek(s)-1)/4);
 return renderPlanner().then(()=>{document.querySelector('nav [data-tab=training]').click();const article=[...$('planList').querySelectorAll('article')].find(x=>x.dataset.session===s.id);if(article){article.closest('details.week').open=true;article.querySelector('details').open=true;article.scrollIntoView({block:'start'});}});
}
function applyFeedback(x,f){const {rpe,fatigue,soreness,...rest}=x;return {...rest,...f};}
function renderSession(x,p,profile,today,rows,opened){
 const card=node('article',undefined,'activity workout-card');card.dataset.session=x.id;card.dataset.sport=x.sport;
 const detail=node('details');detail.open=opened;const notice=node('p',notices.get(x.id)||'','fine session-notice');notice.setAttribute('role','status');
 const action=(t,fn,cls)=>button(t,async()=>{try{if(await fn()===false)return;notices.set(x.id,t==='Save changes'?'Saved changes.':t==='Link and complete'?'Workout linked and completed.':t==='Mark complete'?'Marked complete.':t==='Skip'?'Marked skipped.':t==='Unlink'?'Workout unlinked.':'Status reset.');await renderPlanner();}catch(e){notice.textContent=e.message;notice.classList.add('error');}},cls);const summary=node('summary');summary.append(node('span',sportNames[x.sport]||x.sport,'sport-tag '+x.sport),node('span',x.date+' · '+x.minutes+' min · '+x.status));detail.append(summary);card.append(detail);
 const q=prescribe(x,profile);detail.append(node('h4',q.title));const originalWeekStart=dayAdd(x.id.slice(0,10),(sessionWeek(x)-1)*7);if(x.date<originalWeekStart||x.date>dayAdd(originalWeekStart,6))detail.append(node('p','Moved outside its original training week; weekly Today totals use the actual scheduled date.','fine'));if(x.priority)detail.append(node('p','Priority: '+x.priority,'fine'));appendPrescription(detail,q,x);
 const date=node('input');date.type='date';date.value=x.date;date.setAttribute('aria-label','Move workout date');
 const duration=node('input');duration.type='number';duration.required=true;duration.min=5;duration.max=300;duration.step=1;duration.value=x.minutes;duration.setAttribute('aria-label','Planned minutes');
 date.disabled=duration.disabled=x.status!=='planned';
 const schedule=node('div',undefined,'editor');schedule.append(node('h4','Schedule'),labeled('Date',date),labeled('Planned minutes',duration));
 const options=scheduleOptions(p,x,profile.race,today);
 if(options.length){const list=node('div',undefined,'schedule-options');list.append(node('p','Suggested dates (based on saved training only, not work calendar)','fine'));
 const reason=node('p','','fine');reason.setAttribute('role','status');for(const o of options){const b=button(o.date,()=>{date.value=o.date;reason.textContent=o.warnings.join(' ')||'No saved training conflicts detected. Review your actual availability.';});list.append(b);}list.append(reason);schedule.append(list);}
 if(x.status!=='planned')schedule.append(node('p','Reset to planned before moving or changing duration. Feedback can still be edited.','fine'));
 detail.append(schedule);
 const feedback=node('input');feedback.value=x.feedback||'';feedback.maxLength=300;feedback.placeholder='Effort, fatigue, soreness';
 const rpe=choice('Perceived effort (1–10)',10,x.rpe),fatigue=choice('Fatigue (1–5)',5,x.fatigue),soreness=choice('Soreness (1–5)',5,x.soreness);
 const feedbackBox=node('div',undefined,'editor');feedbackBox.append(node('h4','Workout feedback'),labeled('Perceived effort (1 easy · 10 maximal)',rpe),labeled('Fatigue (1 low · 5 high)',fatigue),labeled('Soreness (1 low · 5 high)',soreness),labeled('Notes',feedback));detail.append(feedbackBox);
 const getFeedback=()=>cleanFeedback({rpe:rpe.value,fatigue:fatigue.value,soreness:soreness.value,feedback:feedback.value});
 const change=(fn)=>{const current=load(),s=current.find(y=>y.id===x.id);if(!s)throw Error('Session no longer exists.');save(current.map(y=>y.id===x.id?fn(y):y));};
 const actions=node('div',undefined,'workout-actions');
 actions.append(action('Save changes',()=>{
  const old=load(),current=old.find(y=>y.id===x.id);if(!current)throw Error('Session no longer exists.');
  let next=old;
  if(date.value!==current.date||Number(duration.value)!==current.minutes){
   const m=movePlan(old,x.id,date.value,Number(duration.value),profile.race,{today});
   if(m.warnings.length&&!confirm(m.warnings.join('\n')+'\nSave this schedule change?'))return false;next=m.plan;
  }
  const f=getFeedback();save(next.map(y=>y.id===x.id?applyFeedback(y,f):y));
 },'primary'));
 if(x.status==='planned')actions.append(action('Mark complete',()=>{if(x.date>localDay())throw Error('Cannot complete a future workout');if(date.value!==x.date||Number(duration.value)!==x.minutes)throw Error('Save the schedule change first.');change(y=>applyFeedback({...y,status:'completed'},getFeedback()));}),action('Skip',()=>change(y=>applyFeedback({...y,status:'skipped'},getFeedback()))));
 else actions.append(action('Reset status',()=>{if(x.matchedWorkoutId&&!confirm('Unlink the saved workout and reset this session? Workout history is not deleted.'))return false;change(y=>{const {matchedWorkoutId,...rest}=y;return {...rest,status:'planned'};});}));
 detail.append(actions,notice);
 const matching=node('div',undefined,'editor');matching.append(node('h4','Match imported or logged workout'));
 if(x.matchedWorkoutId){
  const r=rows.find(r=>identity(r.activity)===x.matchedWorkoutId);matching.append(node('p',r?'Linked: '+r.name+' · '+Math.round(r.activity.moving/60)+' min':'Linked workout unavailable; restore its backup or unlink.','fine'));
  matching.append(action('Unlink',()=>change(y=>{const {matchedWorkoutId,...rest}=y;return rest;})));
 }else{
  const candidates=matchCandidates(p,x,rows,today);
  if(candidates.length){const sel=node('select');sel.setAttribute('aria-label','Workout match');for(const c of candidates){const o=node('option',c.name+' · '+Math.round(c.minutes)+' min · '+Math.round(c.difference)+' min difference');o.value=c.id;sel.append(o);}matching.append(labeled('Same sport and date — confirm the correct workout',sel),action('Link and complete',async()=>{if(!confirm('Link this saved workout to the planned session and mark it complete?'))return false;const fresh=await readHistory(),old=load(),next=linkWorkout(old,x.id,sel.value,fresh);const f=getFeedback();save(next.map(y=>y.id===x.id?applyFeedback(y,f):y));},'primary'));}
  else matching.append(node('p','No unmatched workout from this sport and date. Import or log the session first; you can still mark it complete manually.','fine'));
 }
 detail.append(matching);return card;
}
export async function renderPlanner(providedRows){
 const sequence=++renderSequence;
 let p,profile;try{p=load();profile=loadProfile();}catch(e){$('planStatus').textContent=e.message;$('extendPlan').hidden=true;$('generatePlan').disabled=true;$('dailyPlan').replaceChildren(node('p',e.message));return;}
 let rows=providedRows,historyAvailable=true;try{rows=rows||await readHistory();}catch{rows=[];historyAvailable=false;}
 if(sequence!==renderSequence)return;
 renderRecovery({plan:p,rows,historyAvailable});
 renderCalendar({plan:p,rows,historyAvailable});
 const today=localDay(),root=$('planList'),openSessions=new Set([...root.querySelectorAll('article > details[open]')].map(d=>d.parentElement.dataset.session)),openWeeks=new Set([...root.querySelectorAll('details.week[open]')].map(d=>d.dataset.week));root.replaceChildren();$('generatePlan').disabled=false;
 const a=adherence(p),weeks=planWeeks(p).filter(Number.isFinite),last=weeks.at(-1)||0,blockCount=Math.ceil(last/4);
 $('planStatus').textContent=p.length?a.completed+' / '+a.planned+' sessions marked complete; '+a.skipped+' skipped.':'Create your first four-week block.';
 $('planSetup').open=!p.length;renderAssessment(profile);dailyWeek(p,rows,today);
 const roadmap=$('raceRoadmap'),guidance=$('planGuidance'),extend=$('extendPlan');roadmap.replaceChildren();guidance.textContent='';extend.hidden=true;
 if(profile.race&&p.length){try{
  const r=raceRoadmap(planAnchor(p),profile.race);guidance.textContent='Weeks '+last+' of '+r.length+' planned. Review recent training, fatigue and availability before adding a provisional block.';
  if(r.length<8)guidance.textContent+=' Short race horizon: full preparation is not possible; seek a conservative plan.';
  if(p.some(x=>x.date>=profile.race||x.phase&&x.phase!==r[sessionWeek(x)-1]?.phase))guidance.textContent+=' Saved dates or phases conflict with this roadmap. Review them; nothing was changed.';
  extend.hidden=last>=r.length||!r.slice(last).some(w=>w.minutes>0);extend.textContent='Generate next '+Math.min(4,r.length-last)+' week'+(r.length-last===1?'':'s');
  for(const w of r){const items=p.filter(x=>sessionWeek(x)===w.week),actual=items.reduce((n,x)=>n+x.minutes,0);roadmap.append(node('p','Week '+w.week+' · '+w.start+' · '+w.phase+(w.recovery?' · recovery':'')+' · target '+w.minutes+' min'+(items.length?' · '+actual+' min scheduled':' · not generated')));}
  roadmap.append(node('p','Race day: '+profile.race+'. No extra training prescribed. After racing, prioritize recovery and reassess before another block.'));
 }catch(e){roadmap.append(node('p',e.message));guidance.textContent=e.message;}}else roadmap.append(node('p','Save a race date in Settings and generate a base plan to enable future blocks.'));
 const daily=$('dailyPlan');daily.replaceChildren();
 const upcoming=p.filter(x=>x.date===today).sort((a,b)=>Number(!!a.brick)-Number(!!b.brick));
 if(profile.race){const days=Math.round((Date.parse(profile.race)-Date.parse(today))/86400000);if(Number.isFinite(days))daily.append(node('p',days>=0?days+' days to race':'Race date has passed','fine'));}
 for(const x of upcoming){const q=prescribe(x,profile),card=node('article',undefined,'activity today-workout');card.dataset.sport=x.sport;card.append(node('span',sportNames[x.sport],'sport-tag '+x.sport),node('h3',q.title),node('p',x.minutes+' min · '+x.status));if(x.status==='skipped')card.append(node('p','Skipped — no training prescribed for this session.','fine'));else appendPrescription(card,q,x);card.append(button('Open workout and feedback',()=>openWorkout(x),'primary'));daily.append(card);}
 if(!upcoming.length){daily.append(node('p','No workout scheduled today.'));const next=p.filter(x=>x.date>today&&x.status==='planned').sort((a,b)=>a.date.localeCompare(b.date))[0];if(next)daily.append(node('p','Next: '+next.date+' · '+prescribe(next,profile).title+' · '+next.minutes+' min'));}
 const selector=$('planBlock');$('planBlockLabel').hidden=blockCount<2;
 if(selectedBlock===null){const current=p.find(s=>s.date===today)||p.filter(s=>s.date>today&&s.status==='planned').sort((a,b)=>a.date.localeCompare(b.date))[0];selectedBlock=current?Math.floor((sessionWeek(current)-1)/4):Math.max(0,blockCount-1);}
 selectedBlock=Math.max(0,Math.min(selectedBlock,blockCount-1));selector.replaceChildren();
 for(let b=0;b<blockCount;b++){const o=node('option','Weeks '+(b*4+1)+'–'+Math.min(last,b*4+4));o.value=String(b);selector.append(o);}selector.value=String(selectedBlock);
 for(const week of weeks.filter(w=>w>selectedBlock*4&&w<=selectedBlock*4+4)){
  const items=p.filter(x=>sessionWeek(x)===week).sort((a,b)=>a.date.localeCompare(b.date)||Number(!!a.brick)-Number(!!b.brick)),s=adherence(items),d=node('details',undefined,'week');d.dataset.week=String(week);
  d.open=openWeeks.has(String(week))||items.some(x=>x.date===today)||week===selectedBlock*4+1;
  d.append(node('summary','Week '+week+(items[0]?.phase?' · '+items[0].phase:'')+' · '+s.minutes+' min · '+s.completed+'/'+s.planned+' complete'));
  const volume=node('div',undefined,'week-stats');for(const sport of sports){const mins=items.filter(x=>x.sport===sport&&x.status!=='skipped').reduce((sum,x)=>sum+x.minutes,0);const stat=node('div');stat.append(node('strong',mins+' min'),node('span',sportNames[sport]));volume.append(stat);}d.append(volume);
  for(const x of items)d.append(renderSession(x,p,profile,today,rows,openSessions.has(x.id)));root.append(d);
 }
 if(p.length&&!weeks.length)root.append(node('p','This saved plan has unsupported IDs. Export a backup before replacing it.'));
 const perf=$('performanceSummary');perf.replaceChildren();
 for(const s of summarize(rows)){const card=node('article',undefined,'activity');card.append(node('h3',s.sport),node('p',s.count+' sessions · '+clock(s.seconds)));if(s.sport!=='strength')card.append(node('p',s.sport==='swimming'?Math.round(s.meters/.9144)+' yd':(s.meters/1609.344).toFixed(2)+' mi'));const latest=rows.filter(r=>r.activity.sport===s.sport).sort((a,b)=>b.activity.date.localeCompare(a.activity.date))[0];if(latest){card.append(node('h4','Latest session'));for(const [k,v] of printable(latest.activity))card.append(node('p',k+': '+v));}perf.append(card);}
}
export function initPlanner(refresh,syncProfile){
 $('planStart').value=localDay();try{const prior=load();if(prior.length)$('planStart').value=planAnchor(prior);}catch{}$('planSetup').open=true;
 $('generatePlan').onclick=async()=>{try{if(load().length&&!confirm('Replace the existing plan and its completion notes? Workout history is unaffected. Export a full backup first.'))return;save(makePlan($('planStart').value));selectedBlock=0;await renderPlanner();}catch(e){$('planStatus').textContent=e.message;}};
 $('planBlock').onchange=()=>{selectedBlock=Number($('planBlock').value);void renderPlanner().catch(e=>{$('planStatus').textContent=e.message;});};
 $('extendPlan').onclick=async()=>{try{
  const existing=load(),profile=loadProfile(),next=extendPlan(existing,profile.race),added=next.slice(existing.length),last=planWeeks(existing).at(-1);
  const past=existing.filter(x=>sessionWeek(x)>last-4&&x.date<localDay()),incomplete=past.filter(x=>x.status!=='completed').length;
  let message='Add '+added.length+' provisional sessions without changing saved workouts or existing plan? Progress only if recent training and recovery support it.';
  if(past.length&&incomplete/past.length>.3)message+=' Many recent planned sessions are not marked complete; consider repeating or shortening the prior block.';
  if(added.some(x=>x.date<localDay()))message+=' Some proposed sessions are already in the past.';
  if(added.some(x=>existing.some(y=>y.date===x.date)))message+=' New sessions overlap previously moved workouts.';
  if(!confirm(message))return;save(next);selectedBlock=Math.floor((sessionWeek(added[0])-1)/4);await renderPlanner();
 }catch(e){$('planStatus').textContent=e.message;}};
 const form=$('assessmentForm');form.elements.date.value=localDay();form.elements.date.max=localDay();
 const descriptions={'direct-ftp':'Enter FTP from an established completed test, not an arbitrary ride average. If you plan a test, use a familiar protocol when rested; do not stack it on a demanding session.','20-minute-estimate':'When ready for a familiar assessment, warm up progressively, use a controlled 20-minute test, and cool down easy. Enter the completed 20-minute mean power. FTP = 95% of mean power, a provisional estimate; skip testing if unwell or injured.','measured-5k':'Enter a recent measured 5K finish time. For a planned benchmark, start with an easy warm-up, use a familiar measured course and cool down. Do not test when ill, injured or unusually fatigued.','easy-swim':'Enter a comfortable, repeatable 100 yd pace (not an all-out sprint).','400-200-css':'When comfortable swimming continuously, warm up easy; record separate rested 400 yd and 200 yd efforts in the same pool with full recovery between, then cool down. CSS = (400 yd time − 200 yd time) ÷ 2. Do not test alone in open water or when unwell.'};
 function assessmentFields(){const method=form.elements.method.value;const kind=method==='400-200-css'?'css':method==='direct-ftp'||method==='20-minute-estimate'?'watts':'time';for(const label of form.querySelectorAll('[data-assessment]')){label.hidden=label.dataset.assessment!==kind;const i=label.querySelector('input');i.disabled=label.hidden;i.required=!label.hidden;}$('assessmentInstructions').textContent=descriptions[method];}
 form.elements.method.onchange=assessmentFields;assessmentFields();
 form.onsubmit=async e=>{e.preventDefault();try{const r=assessmentResult(Object.fromEntries(new FormData(form))),result=recordAssessment(loadProfile(),r);if(!confirm('Save '+benchmarkTypes[r.type].label+' = '+Number(r.value.toFixed(2))+' '+benchmarkTypes[r.type].unit+' measured '+r.date+'? '+(result.applied?'This updates applicable workout targets.':'A newer benchmark stays active; this is added to history.')))return;saveProfile(result.profile);syncProfile();$('assessmentStatus').textContent=result.applied?'Assessment saved; applicable targets updated.':'Historical result saved; newer target retained.';await renderPlanner();}catch(e){$('assessmentStatus').textContent=e.message;}};
 $('manualDate').value=localDay();$('manualDate').max=localDay();
 $('manualForm').onsubmit=async e=>{e.preventDefault();try{const f=Object.fromEntries(new FormData(e.target)),min=Number(f.minutes),dist=Number(f.distance||0);if(!sports.includes(f.sport)||!f.date||f.date>localDay()||dayAdd(f.date,0)!==f.date||!Number.isFinite(min)||min<=0||min>600||!Number.isFinite(dist)||dist<0)throw Error('Check workout fields');const activity={sport:f.sport,date:new Date(f.date+'T17:00:00Z').toISOString(),moving:min*60,elapsed:min*60,distM:f.sport==='strength'?0:dist*(f.sport==='swimming'?.9144:1609.344)};const existing=await readHistory();if(existing.some(r=>r.activity.sport===f.sport&&localDay(new Date(r.activity.date))===f.date)&&!confirm('A workout of this sport already exists on this date. Save a separate session?'))return;const r=await saveHistory([{name:'Manual '+f.sport,activity}]);$('manualStatus').textContent=r.saved?'Workout saved. Link it to a planned session in Training.':'Duplicate or invalid workout; nothing saved.';await refresh();}catch(e){$('manualStatus').textContent=e.message;}};
}
