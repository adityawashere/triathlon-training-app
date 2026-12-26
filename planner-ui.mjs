import {prescribe,assessments} from './coaching.mjs';
import {raceRoadmap,makePlan,extendPlan,planAnchor,planWeeks,sessionWeek,localDay,dayAdd,adherence,summarize,sports} from './planner.mjs';
import {readHistory,saveHistory} from './history.mjs';
import {clock,printable} from './metrics.mjs';
const $=id=>document.getElementById(id);
const node=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;return e;};
const key='triathlon-plan-v04';
let selectedBlock=0;
function load(){return JSON.parse(localStorage.getItem(key)||'[]');}
function save(p){localStorage.setItem(key,JSON.stringify(p));}
function action(t,fn){const b=node('button',t);b.type='button';b.onclick=async()=>{try{await fn();await renderPlanner();}catch(e){$('planStatus').textContent=e.message;}};return b;}
export async function renderPlanner(){
 const p=load(), today=localDay(), root=$('planList');root.replaceChildren();
 const a=adherence(p),weeks=planWeeks(p),last=weeks.at(-1)||0,blockCount=Math.ceil(last/4);
 $('planStatus').textContent=p.length?a.completed+' / '+a.planned+' sessions marked complete; '+a.skipped+' skipped.':'Create your first four-week block.';
 const assessment=$('assessments');assessment.replaceChildren();for(const a of assessments)assessment.append(node('p',a.title+': '+a.instructions));const daily=$('dailyPlan');daily.replaceChildren();
 const profile=JSON.parse(localStorage.getItem('triathlon-profile')||'{}');
 const roadmap=$('raceRoadmap'),guidance=$('planGuidance'),extend=$('extendPlan');roadmap.replaceChildren();guidance.textContent='';extend.hidden=true;
 if(profile.race&&p.length){try{
   const r=raceRoadmap(planAnchor(p),profile.race);
   guidance.textContent='Weeks '+last+' of '+r.length+' planned. Future blocks are provisional; review recent training, fatigue and availability before adding more.';
   if(r.length<8)guidance.textContent+=' This short horizon does not allow a full build; existing base sessions are retained. Seek a conservative race plan.';
   if(p.some(x=>x.date>=profile.race||x.phase&&x.phase!==r[sessionWeek(x)-1]?.phase))guidance.textContent+=' Race date or workout dates conflict with the saved roadmap; review saved sessions. Nothing was changed.';
   extend.hidden=last>=r.length||!r.slice(last).some(w=>w.minutes>0);extend.textContent='Generate next '+Math.min(4,r.length-last)+' week'+(r.length-last===1?'':'s');
   for(const w of r){
     const items=p.filter(x=>sessionWeek(x)===w.week);
     const actual=items.reduce((sum,x)=>sum+x.minutes,0);
     roadmap.append(node('p',w.start+' · Week '+w.week+' · '+w.phase+(w.recovery?' · recovery week':'')+' · target '+w.minutes+' min'+(items.length?' · '+actual+' min scheduled':' · not generated')));
   }
   roadmap.append(node('p','Race day: '+profile.race+' · no extra training prescribed. After the race, prioritize rest and a gradual symptom-guided return; reassess before starting a new block.'));
 }catch(e){roadmap.append(node('p',e.message));guidance.textContent=e.message;}}else roadmap.append(node('p','Save a race date in Settings and generate a base plan to enable future blocks.'));
 if(profile.race){const days=Math.round((Date.parse(profile.race)-Date.parse(today))/86400000);if(Number.isFinite(days))daily.append(node('p',days>=0?days+' days to race':'Race date has passed'));}
 const appendPrescription=(container,q)=>{container.append(node('p',q.objective),...q.steps.map(t=>node('p',t)));if(q.targetBasis)container.append(node('p',q.targetBasis));if(q.fueling)container.append(node('p','Fueling: '+q.fueling));container.append(node('p','Alternative: '+q.alternative));};
 for(const x of p.filter(x=>x.date===today).sort((a,b)=>Number(!!a.brick)-Number(!!b.brick))){const q=prescribe(x,profile);daily.append(node('h3',q.title),node('p',x.minutes+' min · '+x.status));appendPrescription(daily,q);}
 if(!p.some(x=>x.date===today))daily.append(node('p','No workout scheduled today.'));
 const selector=$('planBlock');$('planBlockLabel').hidden=blockCount<2;
 selectedBlock=Math.max(0,Math.min(selectedBlock,blockCount-1));selector.replaceChildren();
 for(let block=0;block<blockCount;block++){const o=node('option','Weeks '+(block*4+1)+'–'+Math.min(last,block*4+4));o.value=String(block);selector.append(o);}selector.value=String(selectedBlock);
 for(const week of weeks.filter(w=>w>selectedBlock*4&&w<=selectedBlock*4+4)){
 const items=p.filter(x=>sessionWeek(x)===week),s=adherence(items),d=node('details','');
 d.open=items.some(x=>x.date===today)||week===selectedBlock*4+1;
 d.append(node('summary','Week '+week+(items[0]?.phase?' · '+items[0].phase:'')+' · '+s.minutes+' planned min · '+s.completed+'/'+s.planned+' complete'));
 for(const x of items){const card=node('article','');card.className='activity';const detail=node('details','');detail.append(node('summary',x.date+' · '+x.sport+' · '+x.minutes+' min · '+x.status));card.append(detail);
 const q=prescribe(x,profile);detail.append(node('h4',q.title));if(x.priority)detail.append(node('p','Priority: '+x.priority));appendPrescription(detail,q);
 const date=document.createElement('input');date.type='date';date.value=x.date;date.setAttribute('aria-label','Move workout date');
 const duration=document.createElement('input');duration.type='number';duration.required=true;duration.min=5;duration.max=300;duration.value=x.minutes;duration.setAttribute('aria-label','Planned minutes');
 const feedback=document.createElement('input');feedback.value=x.feedback||'';feedback.maxLength=300;feedback.placeholder='Effort, fatigue, soreness';
 const change=(patch)=>{const current=load();save(current.map(y=>y.id===x.id?{...y,...patch}:y));};
 detail.append(date,duration,feedback,action('Save changes',()=>{if(!date.value||!duration.checkValidity())throw Error('Check date and duration');change({date:date.value,minutes:Number(duration.value),feedback:feedback.value});}),action('Mark complete',()=>{if(x.date>today)throw Error('Cannot complete a future workout');change({status:'completed',feedback:feedback.value});}),action('Skip',()=>change({status:'skipped'})),action('Reset status',()=>change({status:'planned'})));d.append(card);}
 root.append(d);}
 const rows=await readHistory(), perf=$('performanceSummary');perf.replaceChildren();
 for(const s of summarize(rows)){const card=node('article','');card.className='activity';card.append(node('h3',s.sport),node('p',s.count+' sessions · '+clock(s.seconds)));if(s.sport!=='strength')card.append(node('p',s.sport==='swimming'?Math.round(s.meters/.9144)+' yd':(s.meters/1609.344).toFixed(2)+' mi'));const latest=rows.filter(r=>r.activity.sport===s.sport).sort((a,b)=>b.activity.date.localeCompare(a.activity.date))[0];if(latest){card.append(node('h4','Latest session'));for(const [k,v] of printable(latest.activity))card.append(node('p',k+': '+v));}perf.append(card);}
}
export function initPlanner(refresh){
 $('planStart').value=localDay();
 $('generatePlan').onclick=async()=>{try{if(load().length&&!confirm('Replace the existing plan and its completion notes? Workout history is unaffected.'))return;save(makePlan($('planStart').value));selectedBlock=0;await renderPlanner();}catch(e){$('planStatus').textContent=e.message;}};
 $('planBlock').onchange=()=>{selectedBlock=Number($('planBlock').value);void renderPlanner().catch(e=>{$('planStatus').textContent=e.message;});};
 $('extendPlan').onclick=async()=>{try{
  const existing=load(),profile=JSON.parse(localStorage.getItem('triathlon-profile')||'{}');
  const next=extendPlan(existing,profile.race);
  const added=next.slice(existing.length),last=planWeeks(existing).at(-1);
  const past=existing.filter(x=>sessionWeek(x)>last-4&&x.date<localDay());
  const incomplete=past.filter(x=>x.status!=='completed').length;
  let message='Add '+added.length+' provisional sessions without changing any saved workouts or existing plan? Only progress if recent training has been consistent and recovery is good.';
  if(past.length&&incomplete/past.length>.3)message+=' Many recent planned sessions are not marked complete. Consider repeating or shortening the previous block rather than increasing volume.';
  if(added.some(x=>x.date<localDay()))message+=' Some proposed sessions are already in the past; review dates before training.';
  if(added.some(x=>existing.some(y=>y.date===x.date)))message+=' Some new sessions overlap previously moved workouts; review and adjust them.';
  if(!confirm(message))return;
  save(next);selectedBlock=Math.floor((sessionWeek(added[0])-1)/4);await renderPlanner();
 }catch(e){$('planStatus').textContent=e.message;}};
 $('manualDate').value=localDay();
 $('manualForm').onsubmit=async e=>{e.preventDefault();try{const f=Object.fromEntries(new FormData(e.target));const min=Number(f.minutes), dist=Number(f.distance||0);if(!sports.includes(f.sport)||!f.date||f.date>localDay()||dayAdd(f.date,0)!==f.date||!Number.isFinite(min)||min<=0||min>600||!Number.isFinite(dist)||dist<0)throw Error('Check workout fields');const activity={sport:f.sport,date:new Date(f.date+'T17:00:00Z').toISOString(),moving:min*60,elapsed:min*60,distM:f.sport==='strength'?0:dist*(f.sport==='swimming'?.9144:1609.344)};const existing=await readHistory();if(existing.some(r=>r.activity.sport===f.sport&&localDay(new Date(r.activity.date))===f.date)&&!confirm('A workout of this sport already exists on this date. Save a separate session?'))return;const r=await saveHistory([{name:'Manual '+f.sport,activity}]);$('manualStatus').textContent=r.saved?'Workout saved. Mark the corresponding planned session complete separately.':'Duplicate or invalid workout; nothing saved.';await refresh();}catch(e){$('manualStatus').textContent=e.message;}};
}

