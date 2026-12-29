// Local athlete data only. Readiness rules are conservative coaching heuristics,
// not medical tests. All date boundaries use the existing training timezone.
import {dayAdd,localDay} from './planner.mjs?v=0631';
import {isDate} from './training-tools.mjs?v=0631';
import {identity} from './history.mjs?v=0631';

export const METRICS={
 hrv:{label:'HRV (SDNN)',unit:'ms',min:1,max:500},
 rhr:{label:'Resting heart rate',unit:'bpm',min:20,max:250},
 respiratory:{label:'Respiratory rate',unit:'breaths/min',min:3,max:80},
 sleep:{label:'Sleep duration',unit:'hours',min:0,max:24}
};
export const RATINGS={energy:'Energy',fatigue:'Fatigue',soreness:'Muscle soreness',stress:'Stress',sleepQuality:'Sleep quality',motivation:'Motivation'};
const own=(o,k)=>Object.hasOwn(o,k);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const str=(x,max)=>typeof x==='string'&&x.length<=max;
const source=x=>str(x,160)&&x.trim()===x&&x.length>0;
const day=(x,today)=>isDate(x)&&x<=today;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const emptyRecovery=()=>({version:1,days:[],sleepGoal:null,revisions:[]});

function cleanMeasurement(key,m){
 const spec=METRICS[key];
 if(!spec||!obj(m)||!finite(m.value,spec.min,spec.max)||!source(m.source))throw Error('Invalid '+(spec?.label||'recovery metric')+' value or source.');
 if(m.unit!==spec.unit)throw Error('Incorrect or missing unit for '+spec.label+'.');
 return {value:m.value,unit:spec.unit,source:m.source};
}
function cleanMeasures(m){
 if(!obj(m))throw Error('Expected recovery measurements.');
 const out={};
 for(const k of Object.keys(m)){if(!own(METRICS,k))throw Error('Unknown recovery metric: '+k);out[k]=cleanMeasurement(k,m[k]);}
 return out;
}
export function cleanCheckin(x){
 if(!obj(x))throw Error('Invalid check-in.');
 const out={};
 for(const k of Object.keys(RATINGS))if(x[k]!==undefined&&x[k]!==null){if(!Number.isInteger(x[k])||!finite(x[k],1,5))throw Error('Ratings must be 1–5.');out[k]=x[k];}
 for(const k of ['illness','pain','travel','urgent'])if(x[k]!==undefined){if(typeof x[k]!=='boolean')throw Error('Invalid symptom response.');out[k]=x[k];}
 if(x.available!==undefined&&x.available!==null){if(!Number.isInteger(x.available)||!finite(x.available,0,720))throw Error('Available training minutes must be 0–720.');out.available=x.available;}
 if(x.notes!==undefined){if(!str(x.notes,500))throw Error('Check-in notes are too long.');out.notes=x.notes;}
 return out;
}
// A revision stores only the fields it changes. Exact context and patch guards
// prevent undo from overwriting subsequent rescheduling, completion or edits.
function cleanPatch(x){
 if(!obj(x)||!finite(x.minutes,5,300)||!['planned','skipped'].includes(x.status)||![true,false,null].includes(x.recovery))throw Error('Invalid revision patch.');
 return {minutes:x.minutes,status:x.status,recovery:x.recovery};
}
function cleanRevision(r,today){
 if(!obj(r)||!str(r.id,100)||!r.id||!day(r.date,today)||!['modify','easy','rest','availability'].includes(r.mode)||!['applied','undone'].includes(r.state)||!str(r.reason,1000)||!Array.isArray(r.changes)||r.changes.length<1||r.changes.length>24)throw Error('Invalid adaptation history.');
 const ids=new Set();
 const changes=r.changes.map(c=>{
  if(!obj(c)||!str(c.id,100)||!c.id||ids.has(c.id)||c.date!==r.date||!['cycling','running','swimming','strength'].includes(c.sport))throw Error('Invalid revision session.');
  ids.add(c.id);const before=cleanPatch(c.before),after=cleanPatch(c.after);
  if(before.status!=='planned'||after.minutes>before.minutes||same(before,after)||after.status==='planned'&&after.recovery!==true)throw Error('Invalid non-conservative adaptation.');
  return {id:c.id,date:c.date,sport:c.sport,before,after};
 });
 return {id:r.id,date:r.date,mode:r.mode,state:r.state,reason:r.reason,changes};
}
export function cleanRecovery(x,today=localDay()){
 if(!obj(x)||x.version!==1||!Array.isArray(x.days)||x.days.length>2000||!Array.isArray(x.revisions)||x.revisions.length>2000)throw Error('Unsupported recovery data.');
 if(x.sleepGoal!==null&&!finite(x.sleepGoal,6,12))throw Error('Sleep target must be 6–12 hours or blank.');
 const dates=new Set(), ids=new Set();
 const days=x.days.map(d=>{
  if(!obj(d)||!day(d.date,today)||dates.has(d.date))throw Error('Invalid or duplicate recovery date.');
  dates.add(d.date);const measurements=cleanMeasures(d.measurements);
  const checkin=d.checkin==null?null:cleanCheckin(d.checkin);
  return {date:d.date,measurements,checkin};
 }).sort((a,b)=>a.date.localeCompare(b.date));
 const revisions=x.revisions.map(r=>{const c=cleanRevision(r,today);if(ids.has(c.id))throw Error('Duplicate revision identifier.');ids.add(c.id);return c;});
 return {version:1,days,sleepGoal:x.sleepGoal,revisions};
}
export function updateDay(data,date,patch,today=localDay()){
 if(!day(date,today))throw Error('Choose today or a past date.');
 const copy=cleanRecovery(data,today), old=copy.days.find(d=>d.date===date)||{date,measurements:{},checkin:null};
 const next={...old,measurements:{...old.measurements},checkin:old.checkin};
 if(patch.measurements){for(const [k,v] of Object.entries(patch.measurements)){if(!own(METRICS,k))throw Error('Unknown metric.');if(v===null)delete next.measurements[k];else next.measurements[k]=cleanMeasurement(k,v);}}
 if(own(patch,'checkin'))next.checkin=patch.checkin==null?null:cleanCheckin(patch.checkin);
 copy.days=copy.days.filter(d=>d.date!==date);
 if(Object.keys(next.measurements).length||next.checkin)copy.days.push(next);
 return cleanRecovery(copy,today);
}
// Explicit small JSON envelope. All names and units are verified; no inference
// of SDNN vs RMSSD, zero defaults, or conversions of unknown measurements.
export function parseRecoveryImport(text,today=localDay()){
 if(typeof text!=='string'||text.length>2_000_000)throw Error('Choose a compact recovery JSON file (up to 2 MB).');
 const x=JSON.parse(text);
 if(!obj(x)||x.type!=='triathlon-recovery'||x.version!==1||!Array.isArray(x.days)||x.days.length<1||x.days.length>2000)throw Error('Not a supported recovery JSON file.');
 const dates=new Set();
 return x.days.map(d=>{
  if(!obj(d)||!day(d.date,today)||dates.has(d.date))throw Error('Invalid, future or duplicate date in import.');
  dates.add(d.date);const measurements=cleanMeasures(d.measurements);
  if(!Object.keys(measurements).length)throw Error('A recovery date has no measurements.');
  return {date:d.date,measurements};
 });
}
export function mergeRecovery(data,rows,{replace=false,today=localDay()}={}){
 const next=cleanRecovery(data,today),byDate=new Map(next.days.map(d=>[d.date,d]));let added=0,duplicates=0,conflicts=0,replaced=0;
 const dates=new Set();
 for(const r of rows){
  if(!day(r.date,today)||dates.has(r.date))throw Error('Invalid or duplicate import date.');
  dates.add(r.date);const patch={};
  const record=byDate.get(r.date)||{date:r.date,measurements:{},checkin:null},old=record.measurements;
  for(const [k,m] of Object.entries(cleanMeasures(r.measurements))){
   if(!own(old,k)){patch[k]=m;added++;}
   else if(same(old[k],m))duplicates++;
   else{conflicts++;if(replace){patch[k]=m;replaced++;}}
  }
  if(Object.keys(patch).length)byDate.set(r.date,{...record,measurements:{...old,...patch}});
 }
 next.days=[...byDate.values()];return {data:cleanRecovery(next,today),added,duplicates,conflicts,replaced};
}
const median=values=>{if(!values.length)return null;const x=[...values].sort((a,b)=>a-b),m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2;};
const average=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const window=(days,start,end)=>days.filter(d=>d.date>=start&&d.date<=end);
export function metricTrends(data,key,today){
 const all=window(data.days,'1900-01-01',today).filter(d=>d.measurements[key]);
 const latest=all.at(-1), m=latest?.measurements[key];
 const age=latest?Math.round((Date.parse(today)-Date.parse(latest.date))/86400000):null;
 const comparable=m?all.filter(d=>d.measurements[key].source===m.source):[];
 const series=(n,end=today)=>window(comparable,dayAdd(end,1-n),end).map(d=>({date:d.date,value:d.measurements[key].value}));
 const prior=series(28,dayAdd(today,-3)), recent=series(3), baseline=prior.length>=14?median(prior.map(d=>d.value)):null;
 const windows=Object.fromEntries([7,28,90].map(n=>{const s=series(n);return [n,{count:s.length,median:median(s.map(d=>d.value)),mean:average(s.map(d=>d.value))}];}));
 const persistent=baseline!==null&&baseline>0&&age<=1&&recent.filter(d=>key==='hrv'?d.value<=baseline*.8:key==='rhr'?d.value>=baseline+5:key==='respiratory'?d.value>=baseline+1.5:false).length>=2;
 return {key,latest:m?.value??null,date:latest?.date??null,source:m?.source??null,age,baseline,baselineCount:prior.length,persistent,windows,recent};
}
export function trainingContext(rows,plan,today){
 const valid=rows.filter(r=>identity(r.activity)&&localDay(new Date(r.activity.date))<=today);
 const minutes=(n,end=today)=>valid.filter(r=>{const d=localDay(new Date(r.activity.date));return d>=dayAdd(end,1-n)&&d<=end;}).reduce((a,r)=>a+r.activity.moving/60,0);
 const actual7=minutes(7),actual28=minutes(28),actual90=minutes(90);
 const previous=[7,14,21].map(offset=>minutes(7,dayAdd(today,-offset))), typical=previous.every(n=>n>0)?average(previous):null;
 const completed=plan.filter(s=>s.status==='completed'&&s.date>=dayAdd(today,-6)&&s.date<=today);
 const missed=plan.filter(s=>s.date>=dayAdd(today,-7)&&s.date<today&&s.status!=='completed').length;
 const match=new Map(valid.map(r=>[identity(r.activity),r.activity]));
 const rpe=completed.filter(s=>Number.isInteger(s.rpe)&&s.rpe>=1&&s.rpe<=10&&match.has(s.matchedWorkoutId));
 const sessionRpe=rpe.reduce((sum,s)=>sum+s.rpe*match.get(s.matchedWorkoutId).moving/60,0);
 const feedback=completed.filter(s=>s.date>=dayAdd(today,-2)&&((s.fatigue??0)>=4||(s.soreness??0)>=4)).length;
 return {actual7,actual28,actual90,typical,highVolume:typical!==null&&actual7>typical*1.25,missed,completed:completed.length,sessionRpe,rpeCount:rpe.length,feedback};
}
export const readinessLabels={ready:'Ready for planned training',modify:'Ready with modifications',easy:'Easy training recommended',rest:'Recovery or rest recommended',insufficient:'Insufficient data'};
export function assessReadiness(data,rows,plan,today=localDay(),{historyAvailable=true}={}){
 const d=data.days.find(x=>x.date===today),c=d?.checkin;
 const trends=Object.keys(METRICS).map(k=>metricTrends(data,k,today));
 const context=trainingContext(rows,plan,today);
 const warnings=[],reasons=[],missing=[];
 const subjectiveComplete=!!c&&['energy','fatigue','soreness','stress','sleepQuality','motivation'].every(k=>Number.isInteger(c[k]))&&['illness','pain','travel','urgent'].every(k=>typeof c[k]==='boolean');
 if(!subjectiveComplete)missing.push('Complete today’s check-in; unanswered symptoms are not assumed absent.');
 const comparable=trends.filter(t=>t.age!==null&&t.age<=1&&t.baseline!==null);
 for(const t of trends){if(t.age===null||t.age>1)missing.push(METRICS[t.key].label+': missing or stale.');else if(t.baseline===null)missing.push(METRICS[t.key].label+': fewer than 14 comparable baseline days.');}
 const physiologic=trends.filter(t=>t.persistent);
 for(const t of physiologic)reasons.push(METRICS[t.key].label+' moved away from your same-source median on at least two of the past three days.');
 const sleep=trends.find(t=>t.key==='sleep');
 const sleepDeficit=data.sleepGoal!==null&&sleep.age!==null&&sleep.age<=1&&sleep.recent.filter(r=>r.value<=data.sleepGoal-1).length>=2;
 if(sleepDeficit)reasons.push('Sleep was at least one hour below your personal target on two of the past three days.');
 const subjective=['fatigue','soreness','stress'].filter(k=>(c?.[k]??0)>=4).concat(['energy','sleepQuality','motivation'].filter(k=>c?.[k]!=null&&c[k]<=2));
 if(subjective.length)reasons.push('Check-in: '+subjective.map(k=>RATINGS[k].toLowerCase()).join(', ')+' warrants attention.');
 if(c?.travel)reasons.push('Travel or schedule disruption reported.');
 if(context.feedback)reasons.push('Recent completed sessions report high fatigue or soreness.');
 if(context.highVolume)warnings.push('Logged 7-day minutes exceed the mean of the previous three recorded weeks by more than 25%. This is context, not an injury threshold.');
 if(context.missed)warnings.push(context.missed+' past-week sessions were not marked completed. Do not automatically make them up.');
 if(!historyAvailable)missing.push('Workout history unavailable; load context is incomplete.');
 let state='insufficient';
 if(c?.urgent){state='rest';reasons.unshift('Concerning symptoms reported. Stop exercise and seek urgent medical care; call emergency services for chest pain, fainting, severe breathing difficulty or other emergency symptoms.');}
 else if(c?.illness||c?.pain){state='rest';reasons.unshift('Illness symptoms or pain/injury concern reported. Avoid strenuous exercise; rest and seek medical advice if symptoms are concerning, persistent or worsening.');}
 else if((c?.fatigue===5||c?.soreness===5||c?.energy===1)||physiologic.length>=2||subjective.length>=3||(physiologic.length>=1&&(subjective.length||sleepDeficit))){state='easy';}
 else if(subjective.length||physiologic.length||sleepDeficit||c?.travel||context.feedback){state='modify';}
 else if(subjectiveComplete&&comparable.length>=2&&historyAvailable){state='ready';reasons.push('No persistent warning flags were detected in the available comparable measurements and check-in.');}
 else reasons.push('Not enough comparable data to clear the original intensity. Use your check-in, symptoms and effort; reassess before a demanding session.');
 const activeRevision=data.revisions.filter(r=>r.date===today&&r.state==='applied').at(-1)||null;
 const confidence=subjectiveComplete&&comparable.length>=2&&historyAvailable?'moderate':'limited';
 return {state,label:readinessLabels[state],confidence,reasons,warnings,missing,trends,context,available:c?.available??null,urgent:!!c?.urgent,today,activeRevision:activeRevision?.mode??null};
}

const patch=s=>({minutes:s.minutes,status:s.status,recovery:s.recovery??null});
function setPatch(s,p){const {recovery,...rest}=s;return {...rest,minutes:p.minutes,status:p.status,...(p.recovery===null?{}:{recovery:p.recovery})};}
export function proposeAdaptation(result,plan,today=localDay()){
 if(result.today!==today)throw Error('Reassess today before changing the plan.');
 const sessions=plan.filter(s=>s.date===today&&s.status==='planned');
 if(!sessions.length)return null;
 const total=sessions.reduce((n,s)=>n+s.minutes,0);
 const availability=result.available!==null&&result.available<total;
 const mode=result.state==='rest'?'rest':result.state==='easy'?'easy':result.state==='modify'?'modify':availability?'availability':null;
 if(!mode)return null;
 // Prevent repeated approval from progressively shrinking the same sessions.
 // Rest escalation is still available for a new symptom concern.
 if(result.activeRevision&&!(mode==='rest'&&result.activeRevision!=='rest'))return null;
 if(sessions.length>24)throw Error('Too many sessions today; review manually.');
 // No changes to past/future sessions, actual history, or completed sessions.
 // Allocation favors essential and endurance sessions; no catch-up or increases.
 let remaining=availability?result.available:Infinity;
 const rank=s=>s.priority==='essential'?0:s.priority==='optional'?2:1;
 const sorted=[...sessions].sort((a,b)=>rank(a)-rank(b)||Number(a.sport==='strength')-Number(b.sport==='strength')||Number(!!a.brick)-Number(!!b.brick)||a.id.localeCompare(b.id));
 const proposed=new Map();
 for(const s of sorted){
  const scale=mode==='easy'?.5:mode==='modify'?.75:1;
  const limit=Math.min(s.minutes,Math.floor(s.minutes*scale/5)*5,Math.floor(remaining/5)*5);
  const skip=mode==='rest'||limit<5||(mode==='easy'&&s.sport==='strength');
  const after=skip?{...patch(s),status:'skipped'}:{minutes:limit,status:'planned',recovery:true};
  proposed.set(s.id,after);if(!skip)remaining-=limit;
 }
 // A brick without a retained/completed same-day ride is omitted, not converted to a hard standalone run.
 for(const s of sessions.filter(s=>s.brick&&s.sport==='running')){
  if(!plan.some(b=>b.date===today&&b.sport==='cycling'&&(b.status==='completed'||proposed.get(b.id)?.status==='planned')))proposed.set(s.id,{...patch(s),status:'skipped'});
 }
 const changes=sessions.map(s=>({id:s.id,date:s.date,sport:s.sport,before:patch(s),after:proposed.get(s.id)})).filter(c=>!same(c.before,c.after));
 if(!changes.length)return null;
 const reason=[...result.reasons,...(availability?['Available training time: '+result.available+' minutes.']:[])].join(' ').slice(0,1000)||'Reduce today’s session demands.';
 return {date:today,mode,reason,changes};
}
function checkPatch(s,c,side){
 if(!s||s.date!==c.date||s.sport!==c.sport||s.matchedWorkoutId||!same(patch(s),c[side]))throw Error('The session changed after this review. Reassess; your newer edits were not overwritten.');
}
export function applyAdaptation(data,plan,proposal,id,today=localDay()){
 if(proposal.date!==today)throw Error('Only today’s proposed changes can be applied.');
 const next=cleanRecovery(data,today),r=cleanRevision({...proposal,id,state:'applied'},today);
 if(next.revisions.some(x=>x.id===id))throw Error('Revision already recorded.');
 for(const c of r.changes)checkPatch(plan.find(s=>s.id===c.id),c,'before');
 const revised=plan.map(s=>{const c=r.changes.find(x=>x.id===s.id);return c?setPatch(s,c.after):s;});
 next.revisions.push(r);
 return {data:cleanRecovery(next,today),plan:revised};
}
export function undoAdaptation(data,plan,id,today=localDay()){
 const copy=cleanRecovery(data,today),r=copy.revisions.find(x=>x.id===id);
 if(!r||r.state!=='applied')throw Error('This revision is no longer active.');
 if(r.date!==today)throw Error('Past-day changes are retained as history; adjust an individual workout manually if needed.');
 if(copy.revisions.slice(copy.revisions.indexOf(r)+1).some(later=>later.state==='applied'&&later.changes.some(c=>r.changes.some(old=>old.id===c.id))))throw Error('Undo the newer overlapping revision first.');
 for(const c of r.changes)checkPatch(plan.find(s=>s.id===c.id),c,'after');
 const revised=plan.map(s=>{const c=r.changes.find(x=>x.id===s.id);return c?setPatch(s,c.before):s;});
 r.state='undone';
 return {data:cleanRecovery(copy,today),plan:revised};
}
