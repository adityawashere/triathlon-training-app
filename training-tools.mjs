// Local-only assessment, planning and matching helpers. No network or device APIs.
import {dayAdd,localDay,sessionWeek,sports} from './planner.mjs?v=0621';
import {identity} from './history.mjs?v=0621';
export const isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&dayAdd(s,0)===s;
export const benchmarkTypes={ftp:{label:'Cycling FTP',min:1,max:1000,unit:'W'},run5k:{label:'5K benchmark',min:12,max:120,unit:'min'},swim100:{label:'Easy swim pace',min:45,max:600,unit:'sec/100 yd'},css100:{label:'Estimated CSS',min:45,max:600,unit:'sec/100 yd'}};
const allowedMethods=['manual','legacy','direct-ftp','20-minute-estimate','measured-5k','easy-swim','400-200-css'];
const finite=(v,min,max)=>v!==''&&v!==null&&v!==undefined&&Number.isFinite(+v)&&+v>=min&&+v<=max;
export const pace=v=>Math.floor(Math.round(v)/60)+':'+String(Math.round(v)%60).padStart(2,'0');
export function durationSeconds(text){
 if(typeof text!=='string'||!/^\d{1,3}:[0-5]\d$/.test(text.trim()))throw Error('Enter a time as mm:ss (for example 8:30).');
 const [m,s]=text.trim().split(':').map(Number);return m*60+s;
}
function cleanRecord(r){
 const b=benchmarkTypes[r?.type];
 if(!b||!finite(r.value,b.min,b.max)||typeof r.date!=='string'||r.date&&!isDate(r.date)||!allowedMethods.includes(r.method)||typeof (r.details??'')!=='string'||(r.details??'').length>200)throw Error('Invalid benchmark history.');
 return {type:r.type,date:r.date,value:Number(r.value),method:r.method,details:r.details??''};
}
export function cleanProfile(p){
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid athlete profile');
 const profile={ftp:String(p.ftp??''),race:String(p.race??''),goal:String(p.goal??''),run5k:String(p.run5k??''),swim100:String(p.swim100??'')};
 if(profile.race&&!isDate(profile.race)||profile.goal.length>200)throw Error('Invalid athlete profile');
 if(p.css100!==undefined)profile.css100=String(p.css100??'');
 for(const [k,b] of Object.entries(benchmarkTypes)){
  if(profile[k]&&!finite(profile[k],b.min,b.max))throw Error('Invalid '+b.label);
  const dk=k+'Date';if(p[dk]!==undefined){if(p[dk]!==''&&!isDate(p[dk]))throw Error('Invalid benchmark date');profile[dk]=p[dk];}
 }
 if(p.benchmarks!==undefined){
  if(!Array.isArray(p.benchmarks)||p.benchmarks.length>1000)throw Error('Invalid benchmark history');
  profile.benchmarks=p.benchmarks.map(cleanRecord);
 }
 return profile;
}
export function assessmentResult(form,today=localDay()){
 const date=form.date;if(!isDate(date)||date>today)throw Error('Choose the actual assessment date, not a future date.');
 const method=form.method;let type,value,details;
 if(method==='direct-ftp'||method==='20-minute-estimate'){
  if(!finite(form.watts,1,1000))throw Error('Enter valid measured watts.');
  type='ftp';value=method==='20-minute-estimate'?Math.round(+form.watts*.95):Math.round(+form.watts);
  details=method==='20-minute-estimate'?'20-minute mean '+form.watts+' W × 0.95 (provisional)':'Entered tested FTP';
 }else if(method==='measured-5k'){type='run5k';value=durationSeconds(form.time)/60;details='Measured 5K '+form.time;}
 else if(method==='easy-swim'){type='swim100';value=durationSeconds(form.time);details='Comfortable 100 yd pace '+form.time;}
 else if(method==='400-200-css'){
  const a=durationSeconds(form.time400),b=durationSeconds(form.time200);
  if(b<90||a<=2*b||a>2400||b>1200)throw Error('Check the separate 400 yd and 200 yd results; the 400 yd time should exceed twice the 200 yd time.');
  type='css100';value=(a-b)/2;details='('+form.time400+' − '+form.time200+') ÷ 2, seconds/100 yd';
 }else throw Error('Select an assessment.');
 return cleanRecord({type,date,value,method,details});
}
function appendRecord(history,r){
 if(!history.some(x=>x.type===r.type&&x.date===r.date&&x.value===r.value&&x.method===r.method))history.push(r);
 if(history.length>1000)throw Error('Benchmark history limit reached; export a backup.');
}
function rememberCurrent(history,p,type){
 if(!finite(p[type],benchmarkTypes[type].min,benchmarkTypes[type].max))return;
 const date=p[type+'Date']||'';
 if(!history.some(r=>r.type===type&&r.date===date&&r.value===+p[type]))appendRecord(history,{type,date,value:+p[type],method:date?'manual':'legacy',details:date?'Previously saved benchmark':'Previously saved; date unknown'});
}
export function recordAssessment(p,record){
 const profile=cleanProfile(p),r=cleanRecord(record),history=[...(profile.benchmarks||[])];
 rememberCurrent(history,profile,r.type);appendRecord(history,r);
 const currentDate=profile[r.type+'Date']||'';
 const applied=!currentDate||r.date>=currentDate;
 if(applied){profile[r.type]=String(r.value);profile[r.type+'Date']=r.date;}
 profile.benchmarks=history;return {profile,applied};
}
export function updateProfile(p,edits,today=localDay()){
 const profile=cleanProfile({...p,...edits,benchmarks:p.benchmarks||[]}),history=[...(p.benchmarks||[])];
 for(const type of Object.keys(benchmarkTypes)){
  const dk=type+'Date';if(profile[dk]&&profile[dk]>today)throw Error('Benchmark dates cannot be in the future.');
  if(String(p[type]??'')!==String(profile[type]??'')||String(p[dk]??'')!==String(profile[dk]??'')){
   rememberCurrent(history,p,type);
   if(profile[type])rememberCurrent(history,profile,type);
  }
 }
 if(history.length)profile.benchmarks=history;else delete profile.benchmarks;
 return profile;
}
// For a dated session do not apply a benchmark measured after that day.
// Undated legacy references are kept explicitly undated, not invented as tests.
export function profileForDate(p,date){
 const out={...p};
 if(!isDate(date))return out;
 for(const type of Object.keys(benchmarkTypes)){
  const dk=type+'Date';
  if(p[dk]&&p[dk]>date){
   const candidates=(p.benchmarks||[]).filter(r=>r.type===type&&(!r.date||r.date<=date)).sort((a,b)=>b.date.localeCompare(a.date));
   out[type]=candidates[0]?String(candidates[0].value):'';out[dk]=candidates[0]?.date||'';
  }
 }
 return out;
}
export function benchmarkAge(p,type,today=localDay()){
 const b=benchmarkTypes[type];if(!finite(p[type],b.min,b.max))return 'Not set';
 const d=p[type+'Date'];if(!isDate(d))return 'Date unknown — provisional';
 const days=Math.round((Date.parse(today)-Date.parse(d))/86400000);
 if(days<0)return 'Future date — verify';
 return d+(days>90?' · older than 90 days; reassess when appropriate':'');
}
export function trainingZones(p,today=localDay()){
 const targets=[];
 const range=(v,a,b)=>Math.round(v*a)+'–'+Math.round(v*b)+' W';
 if(finite(p.ftp,1,1000)){const v=+p.ftp;targets.push({sport:'Cycling',basis:benchmarkAge(p,'ftp',today),zones:[['Recovery · RPE 1–2',range(v,.45,.55)],['Aerobic · RPE 2–4',range(v,.55,.72)],['Controlled tempo · RPE 5–6',range(v,.76,.85)],['Threshold preparation · RPE 6–7',range(v,.85,.92)],['Provisional race practice · RPE 4–5',range(v,.68,.77)]]});}
 else targets.push({sport:'Cycling',basis:'FTP not set',zones:[['Easy','Conversational RPE 2–4/10']]});
 if(finite(p.run5k,12,120)){const v=+p.run5k*60/3.10686;targets.push({sport:'Running',basis:benchmarkAge(p,'run5k',today),zones:[['Easy · RPE 2–3',pace(v*1.18)+'–'+pace(v*1.35)+' /mi'],['Controlled steady · RPE 5–6',pace(v*1.08)+'–'+pace(v*1.15)+' /mi']]});}
 else targets.push({sport:'Running',basis:'5K benchmark not set',zones:[['Easy','Conversational RPE 2–3/10']]});
 const swim=[];if(finite(p.swim100,45,600))swim.push(['Easy reference · RPE 3–4',pace(+p.swim100)+' /100 yd']);if(finite(p.css100,45,600))swim.push(['Estimated CSS (not easy pace)',pace(+p.css100)+' /100 yd'],['Controlled repeats · RPE 5–6',pace(+p.css100+5)+'–'+pace(+p.css100+10)+' /100 yd']);
 targets.push({sport:'Swimming',basis:'Easy: '+benchmarkAge(p,'swim100',today)+'; CSS: '+benchmarkAge(p,'css100',today),zones:swim.length?swim:[['Easy','Relaxed RPE 3–4/10, rest as needed']]});
 return targets;
}
const hard=s=>s&&!s.recovery&&['bike-tempo','bike-threshold','bike-race','run-tempo','swim-threshold','swim-race'].includes(s.kind);
function partnerFor(plan,s){
 if(s.brick)return plan.find(x=>x.sport==='cycling'&&x.date===s.date&&sessionWeek(x)===sessionWeek(s));
 if(s.sport==='cycling')return plan.find(x=>x.brick&&x.date===s.date&&sessionWeek(x)===sessionWeek(s));
}
export function movePlan(plan,id,date,minutes,race,opts={}){
 const s=plan.find(x=>x.id===id);
 if(!s||s.status!=='planned')throw Error('Reset the session to planned before changing its schedule.');
 if(!isDate(date)||!Number.isInteger(minutes)||minutes<5||minutes>300)throw Error('Choose a valid date and whole minutes (5–300).');
 if(race&&isDate(race)&&date>=race)throw Error('Choose a date before race day.');
 if(date!==s.date&&opts.today&&date<opts.today)throw Error('Choose today or a future date to move a workout.');
 // Only the selected session and its pre-existing brick partner are moved.
 const partner=date!==s.date?partnerFor(plan,s):null;
 if(partner&&partner.status!=='planned')throw Error('This brick has a completed or skipped partner. Reset that partner or keep the original date.');
 const changes=new Map([[id,{date,minutes}]]);
 if(partner)changes.set(partner.id,{date});
 const others=plan.filter(x=>!changes.has(x.id)&&x.status!=='skipped');
 const warnings=[];
 if(date!==s.date){
  if(s.brick&&!partner)warnings.push('No same-day bike partner found; treat this as an easy standalone run.');
  if(others.some(x=>x.date===date))warnings.push('Other training is already scheduled that day.');
  if(hard(s)&&others.some(x=>hard(x)&&Math.abs(Date.parse(x.date)-Date.parse(date))<=86400000))warnings.push('Demanding sessions are close together; prioritize recovery.');
  if(new Date(date+'T12:00:00Z').getUTCDay()===4)warnings.push('Thursday is normally a recovery day.');
  if(partner)warnings.push('The linked brick partner will move with this session.');
  if(date<s.id.slice(0,10))warnings.push('New date is before the original training start.');
 }
 if(minutes>s.minutes)warnings.push('This increases the prescribed duration; increase only if recent training and recovery support it.');
 if(others.filter(x=>x.date===date).reduce((n,x)=>n+x.minutes,0)+minutes+(partner?.minutes||0)>180)warnings.push('Combined planned time exceeds three hours that day.');
 return {plan:plan.map(x=>changes.has(x.id)?{...x,...changes.get(x.id)}:x),warnings,moved:[...changes.keys()]};
}
export function scheduleOptions(plan,s,race,today=localDay()){
 if(s.status!=='planned')return [];
 const candidates=[];
 for(const n of [-3,-2,-1,1,2,3]){
  const date=dayAdd(s.date,n);if(date<today)continue;
  try{const m=movePlan(plan,s.id,date,s.minutes,race,{today});let score=Math.abs(n)*2+m.warnings.length*4;if(m.warnings.some(w=>w.startsWith('Other training')))score+=6;candidates.push({date,score,warnings:m.warnings});}catch{}
 }
 return candidates.sort((a,b)=>a.score-b.score||a.date.localeCompare(b.date)).slice(0,3);
}
export function matchCandidates(plan,s,rows,today=localDay()){
 if(s.status==='skipped'||s.date>today)return [];
 const used=new Set(plan.filter(x=>x.id!==s.id&&x.matchedWorkoutId).map(x=>x.matchedWorkoutId));
 return rows.flatMap(r=>{const a=r.activity,id=identity(a);if(!id||used.has(id)||a.sport!==s.sport||localDay(new Date(a.date))!==s.date)return [];return [{id,name:r.name||a.sport,minutes:a.moving/60,difference:Math.abs(a.moving/60-s.minutes)}];}).sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));
}
export function linkWorkout(plan,sessionId,workoutId,rows,today=localDay()){
 const s=plan.find(x=>x.id===sessionId);
 if(!s||!matchCandidates(plan,s,rows,today).some(c=>c.id===workoutId))throw Error('Workout is no longer an eligible same-day match.');
 return plan.map(x=>x.id===sessionId?{...x,status:'completed',matchedWorkoutId:workoutId}:x);
}
export function linkedIdentity(id){
 if(typeof id!=='string'||id.length>300)throw Error('Invalid workout link.');
 let a;try{const v=JSON.parse(id);if(!Array.isArray(v)||v.length!==5)throw Error();a={sport:v[0],date:v[1],distM:v[2],moving:v[3],elapsed:v[4]};}catch{throw Error('Invalid workout link.');}
 if(identity(a)!==id)throw Error('Invalid workout link.');
 return a;
}
export function cleanFeedback(x){
 const out={};for(const [k,max] of [['rpe',10],['fatigue',5],['soreness',5]])if(x[k]!==undefined&&x[k]!==''&&x[k]!==null){if(!Number.isInteger(+x[k])||+x[k]<1||+x[k]>max)throw Error('Invalid '+k+' rating');out[k]=+x[k];}
 const feedback=String(x.feedback??'');if(feedback.length>300)throw Error('Feedback is too long.');return {...out,feedback};
}
export function timeline(q,minutes){
 const spans=[];
 for(const s of q.segments){
  if(Number.isFinite(s.minutes))spans.push({type:s.type,seconds:s.minutes*60});
  else if(Number.isFinite(s.estimatedSeconds)){
   const rest=s.repeats*s.restSeconds;
   const active=s.estimatedSeconds-rest,base=Math.floor(active/s.repeats),extra=active-base*s.repeats;
   for(let i=0;i<s.repeats;i++){spans.push({type:s.type,seconds:base+(i<extra?1:0)});if(s.restSeconds)spans.push({type:'recovery',seconds:s.restSeconds});}
  }
 }
 const actual=spans.reduce((a,x)=>a+x.seconds,0);
 if(actual<minutes*60)spans.push({type:'buffer',seconds:minutes*60-actual});
 return spans.filter(x=>x.seconds>0);
}
