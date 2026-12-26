import {prescribe,assessments} from './coaching.mjs';
import {raceRoadmap,makePlan,localDay,dayAdd,adherence,summarize,sports} from './planner.mjs';
import {readHistory,saveHistory} from './history.mjs';
import {clock,printable} from './metrics.mjs';
const $=id=>document.getElementById(id);
const node=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;return e;};
const key='triathlon-plan-v04';
function load(){return JSON.parse(localStorage.getItem(key)||'[]');}
function save(p){localStorage.setItem(key,JSON.stringify(p));}
function action(t,fn){const b=node('button',t);b.type='button';b.onclick=async()=>{try{await fn();await renderPlanner();}catch(e){$('planStatus').textContent=e.message;}};return b;}
export async function renderPlanner(){
 const p=load(), today=localDay(), root=$('planList');root.replaceChildren();
 const a=adherence(p);$('planStatus').textContent=p.length?a.completed+' / '+a.planned+' sessions marked complete; '+a.skipped+' skipped.':'Create your first four-week block.';
 const assessment=$('assessments');assessment.replaceChildren();for(const a of assessments)assessment.append(node('p',a.title+': '+a.instructions));const daily=$('dailyPlan');daily.replaceChildren();
 const profile=JSON.parse(localStorage.getItem('triathlon-profile')||'{}');
 const roadmap=$('raceRoadmap');roadmap.replaceChildren();if(profile.race&&p.length){try{for(const w of raceRoadmap(p[0].id.slice(0,10),profile.race))roadmap.append(node('p',w.start+' · Week '+w.week+' · '+w.phase+' · '+w.minutes+' min (provisional)'));}catch(e){roadmap.append(node('p',e.message));}}else roadmap.append(node('p','Save a race date and generate a base plan.'));if(profile.race){const days=Math.round((Date.parse(profile.race)-Date.parse(today))/86400000);daily.append(node('p',days>=0?days+' days to race':'Race date has passed'));}
 for(const x of p.filter(x=>x.date===today)){const q=prescribe(x,profile);daily.append(node('h3',q.title),node('p',x.minutes+' min · '+x.status),...q.steps.map(t=>node('p',t)));}
 if(!p.some(x=>x.date===today))daily.append(node('p','No workout scheduled today.'));
 for(let w=0;w<4&&p.length;w++){const items=p.slice(w*7,w*7+7), s=adherence(items), d=node('details','');d.open=items.some(x=>x.date===today)||w===0;d.append(node('summary','Block week '+(w+1)+' · '+s.minutes+' planned min · '+s.completed+'/'+s.planned+' complete'));
 for(const x of items){const card=node('article','');card.className='activity';const detail=node('details','');detail.append(node('summary',x.date+' · '+x.sport+' · '+x.minutes+' min · '+x.status));card.append(detail);
 const q=prescribe(x,profile);detail.append(node('h4',q.title),node('p',q.objective),...q.steps.map(t=>node('p',t)),node('p','Alternative: '+q.alternative));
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
 $('generatePlan').onclick=async()=>{try{if(load().length&&!confirm('Replace the existing plan and its completion notes? Workout history is unaffected.'))return;save(makePlan($('planStart').value));await renderPlanner();}catch(e){$('planStatus').textContent=e.message;}};
 $('manualDate').value=localDay();
 $('manualForm').onsubmit=async e=>{e.preventDefault();try{const f=Object.fromEntries(new FormData(e.target));const min=Number(f.minutes), dist=Number(f.distance||0);if(!sports.includes(f.sport)||!f.date||f.date>localDay()||dayAdd(f.date,0)!==f.date||!Number.isFinite(min)||min<=0||min>600||!Number.isFinite(dist)||dist<0)throw Error('Check workout fields');const activity={sport:f.sport,date:new Date(f.date+'T17:00:00Z').toISOString(),moving:min*60,elapsed:min*60,distM:f.sport==='strength'?0:dist*(f.sport==='swimming'?.9144:1609.344)};const existing=await readHistory();if(existing.some(r=>r.activity.sport===f.sport&&localDay(new Date(r.activity.date))===f.date)&&!confirm('A workout of this sport already exists on this date. Save a separate session?'))return;const r=await saveHistory([{name:'Manual '+f.sport,activity}]);$('manualStatus').textContent=r.saved?'Workout saved. Mark the corresponding planned session complete separately.':'Duplicate or invalid workout; nothing saved.';await refresh();}catch(e){$('manualStatus').textContent=e.message;}};
}
