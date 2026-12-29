import {profileForDate,benchmarkAge} from './training-tools.mjs?v=0631';
// Structured prescriptions use only the benchmarks entered locally by the athlete.
// All intensity ranges are estimates, not measured thresholds or a race-power test.
const pace=v=>Math.floor(Math.round(v)/60)+':'+String(Math.round(v)%60).padStart(2,'0');
const benchmark=(v,min,max)=>Number.isFinite(+v)&&+v>=min&&+v<=max?+v:0;
const alternate=(n,kind)=>'Short option: '+Math.max(5,Math.floor(n*.65/5)*5)+' min '+kind+'; keep the warm-up and cool-down, omit the last repetitions. Rest if unwell.';
const minutesStep=(minutes,type,text)=>({minutes,type,text});
const intervalSet=(main,reps,recovery,workText,restText)=>{
 reps=Math.max(1,Math.min(reps,Math.floor((main+recovery)/(3+recovery))));
 const work=Math.floor((main-(reps-1)*recovery)/reps);
 const extra=main-work*reps-(reps-1)*recovery;
 return Array.from({length:reps},(_,i)=>[minutesStep(work+(i<extra?1:0),'work',workText(i)),...(i<reps-1?[minutesStep(recovery,'recovery',restText)]:[])]).flat();
};
function timed(title,objective,segments,alternative,extra={}){
 return {title,objective,segments,steps:segments.map(s=>s.minutes+' min '+s.text),alternative,...extra};
}
function kindOf(s){
 if(s.kind)return s.kind;
 const i=Number(s.id.split('-').at(-1));
 if(s.sport==='cycling')return i===4?'bike-long':'bike-aerobic';
 if(s.sport==='swimming')return i===1?'swim-technique':'swim-endurance';
 if(s.sport==='running')return s.brick?'run-brick':i===6?'run-long':'run-easy';
 return 'strength-foundation';
}
function bike(s,ftp,easy){
 const n=s.minutes,k=kindOf(s),warm=Math.min(15,Math.floor(n/4)),cool=Math.min(10,Math.floor(n/5)),main=n-warm-cool;
 const watts=(a,b,rpe)=>(ftp?Math.round(ftp*a)+'–'+Math.round(ftp*b)+' W · ':'')+'RPE '+rpe+'/10';
 const aerobic=watts(.55,easy?.65:.72,'2–4'),recovery=watts(.45,.55,'1–2');
 let title='Aerobic cadence intervals',objective='Build sustainable aerobic power and comfortable cadence.',set;
 if(k==='bike-long'||k==='bike-recovery'||easy){
  title=easy?'Easy endurance ride':'Long aerobic ride';objective='Build endurance; keep breathing conversational and avoid power surges.';
  set=[minutesStep(main,'work',aerobic+' · comfortable cadence; drink and practice fueling on longer rides')];
 }else if(['bike-tempo','bike-threshold','bike-race'].includes(k)&&main>=20){
  const race=k==='bike-race',threshold=k==='bike-threshold';
  title=race?'70.3 pacing practice':threshold?'Threshold preparation':'Controlled tempo intervals';
  objective=race?'Practice even power, race position and familiar fueling. This is not a validated race-power target.':threshold?'Introduce controlled sustained efforts without a maximal test.':'Improve sustained aerobic output without exhausting the legs.';
  const r= race?5:4, reps=threshold?3:race?3:2;
  const work=Math.min(main,threshold?24:race?45:35);
  const workWithRest=Math.min(main,work+(reps-1)*r);
  const workRange=race?watts(.68,.77,'4–5'):threshold?watts(.85,.92,'6–7'):watts(.76,.85,'5–6');
  set=intervalSet(workWithRest,reps,r,()=>workRange+' · smooth power, no maximal effort',recovery+' easy spin');
  if(main>workWithRest)set.push(minutesStep(main-workWithRest,'work',aerobic+' steady endurance'));
 }else{
  set=intervalSet(main,main>=30?3:main>=12?2:1,3,i=>aerobic+' · '+(i%2?'85–95':'75–85')+' rpm if comfortable',recovery+' easy spin');
 }
 return timed(title,objective,[minutesStep(warm,'warmup',recovery+' warm-up'),...set,minutesStep(cool,'cooldown','easy cool-down')],alternate(n,'easy spin indoors or outdoors'),{fueling:n>=75?'Bring familiar fluids and carbohydrates; practice your established long-ride fueling.':'Water as needed; arrive fueled.',targetBasis:ftp?'Locally entered FTP; verify if stale.':'No FTP saved; use effort and breathing.'});
}
function run(s,run5k,easy){
 const n=s.minutes,k=kindOf(s),brick=k==='run-brick',warm=Math.min(10,Math.floor(n/4)),cool=Math.min(5,Math.floor(n/4)),main=n-warm-cool;
 const easyPace=run5k?pace(run5k*60/3.10686*1.18)+'–'+pace(run5k*60/3.10686*1.35)+' /mi · ':'';
 const comfortable=easyPace+'RPE 2–3/10, conversational; slow down or walk as needed';
 let title=brick?'Easy brick transition run':k==='run-long'?'Easy endurance run':'Easy aerobic run',objective=brick?'Practice the bike-to-run transition, not speed.':'Build durable running volume without forcing pace.',set;
 if(k==='run-tempo'&&!easy&&main>=20){
  title='Controlled steady run';objective='Introduce modest sustained efforts while keeping total running load manageable.';
  const work=run5k?pace(run5k*60/3.10686*1.08)+'–'+pace(run5k*60/3.10686*1.15)+' /mi · ':'';
  const block=Math.min(main,22);
  set=intervalSet(block,2,3,()=>work+'RPE 5–6/10, relaxed and controlled','very easy jog or walk');
  if(main>block)set.push(minutesStep(main-block,'work',comfortable));
 }else set=[minutesStep(main,'work',brick?'RPE 2–3/10; start gently after the bike, use run/walk and ignore pace if legs feel heavy':comfortable)];
 return timed(title,objective,[minutesStep(warm,'warmup',brick?'walk and ease into jogging after transition':'walk/easy jog'),...set,minutesStep(cool,'cooldown','easy walk/jog')],alternate(n,brick?'walk/jog transition':'treadmill or run/walk'),{targetBasis:run5k?'Locally entered recent 5K; pace only a guide on flat terrain.':'No 5K benchmark; use effort.',fueling:n>=60?'Plan familiar hydration and fuel for longer sessions.':'Start comfortably fueled.'});
}
function swimSet(type,repeats,yards,secPer100,restSeconds,text){
 return {type,repeats,yards,restSeconds,paceSeconds:secPer100,estimatedSeconds:Math.ceil(repeats*(yards*secPer100/100+restSeconds)),text};
}
function swim(s,reference,easy,css=0){
 const n=s.minutes,k=kindOf(s);
 const technique=k==='swim-technique',threshold=k==='swim-threshold'&&!easy,race=k==='swim-race'&&!easy;
 const title=technique?'Technique and breathing':threshold?'Controlled swim intervals':race?'Race-specific aerobic swim':'Aerobic freestyle repeats';
 const objective=technique?'Improve relaxed exhalation, body alignment and stroke consistency.':threshold?'Practice repeatable moderately strong lengths; do not infer CSS from easy pace.':race?'Build continuous endurance and practice sighting where safe.':'Increase sustainable continuous swimming and repeat consistency.';
 const alt=alternate(n,'relaxed 25 yd repeats with extra rest');
 if(!reference){
  const warm=Math.min(5,Math.floor(n/3)),cool=Math.min(5,Math.floor(n/3)),drill=technique?Math.min(5,n-warm-cool-1):0;
  return timed(title,objective,[minutesStep(warm,'warmup','easy lengths, rest as needed'),...(drill?[minutesStep(drill,'drill','alternate 25 yd side-kick and relaxed freestyle; breathe normally')]:[]),minutesStep(n-warm-cool-drill,'work','repeat 25–100 yd at RPE 3–4/10, 20–30 sec rest; stop at the time limit'),minutesStep(cool,'cooldown','easy swimming')],alt,{targetBasis:'No swim benchmark; time-based plan, no invented distance.'});
 }
 const limit=n*60, budget=Math.floor(limit*.92), ref=reference;
 // The easy pace is not CSS. Use it for duration budgeting, with a margin for drills/rest.
 const drillPace=ref+45, workPace=threshold&&css?Math.max(css+8,45):ref+(easy?10:threshold?-5:0);
 let warm=swimSet('warmup',1,ref>300?25:50,ref+10,20,'easy warm-up');
 let drill=technique?swimSet('drill',2,25,drillPace,20,'side-kick with fins if helpful or fingertip drag; normal breathing'):swimSet('drill',1,25,drillPace,20,race?'relaxed sighting practice in a clear lane':'relaxed stroke and breathing drill');
 let cool=swimSet('cooldown',1,ref>300?25:50,ref+15,0,'easy cool-down');
 const minimum=swimSet('work',1,25,workPace,20,'relaxed freestyle');
 if(warm.estimatedSeconds+drill.estimatedSeconds+cool.estimatedSeconds+minimum.estimatedSeconds>budget){
  warm=swimSet('warmup',1,25,ref+10,15,'easy warm-up');drill=null;cool=swimSet('cooldown',1,25,ref+15,0,'easy cool-down');
 }
 const base=warm.estimatedSeconds+(drill?.estimatedSeconds||0)+cool.estimatedSeconds;
 const unit=ref>250?25:technique?50:race&&n>=60?400:race&&n>=40?200:n>=45?100:n>=30?75:50;
 const rest=threshold?25:technique?25:unit>=100?30:20;
 let size=unit, reps=Math.floor((budget-base)/(Math.ceil(size*workPace/100)+rest));
 if(reps<1){size=25;reps=Math.floor((budget-base)/(Math.ceil(size*workPace/100)+rest));}
 if(reps<1)return timed(title,objective,[minutesStep(n,'work','easy lengths and rest as needed; stop at the time limit')],alt,{targetBasis:'Time budget too short for a reliable distance set.'});
 const main=swimSet('work',reps,size,workPace,rest,threshold?'controlled freestyle RPE 5–6/10; even splits':race?'steady race-practice RPE 3–4/10; no breath holding':'relaxed freestyle RPE 3–4/10');
 const segments=[warm,...(drill?[drill]:[]),main,cool],estimatedSeconds=segments.reduce((a,x)=>a+x.estimatedSeconds,0);
 const distanceYards=segments.reduce((a,x)=>a+x.repeats*x.yards,0);
 return {title,objective,segments,distanceYards,estimatedSeconds,steps:segments.map(x=>x.repeats+' × '+x.yards+' yd '+x.text+(x.restSeconds?' · '+x.restSeconds+' sec rest after each':'')+(x.type==='work'?' · approx. '+pace(x.paceSeconds)+' /100 yd (effort first)':'')),alternative:alt,targetBasis:'Easy swim benchmark '+pace(reference)+' /100 yd; not CSS. '+(threshold&&css?'Controlled repeats based on estimated CSS '+pace(css)+' /100 yd + 8 seconds; effort first. ':'')+distanceYards+' yd estimated in '+Math.ceil(estimatedSeconds/60)+' min including rests; remaining time is a buffer. Stop at '+n+' min.'};
}
function strength(s,easy){
 const n=s.minutes,warm=Math.min(5,Math.floor(n/4)),cool=Math.min(3,Math.floor(n/5)),main=n-warm-cool,maintenance=kindOf(s)==='strength-maintenance';
 const sets=easy||n<25?1:2;
 const a=Math.ceil(main/2),b=main-a;
 return timed(maintenance?'Strength maintenance':'Triathlon strength fundamentals','Build durable hips, calves, trunk and upper back; avoid fatigue that disrupts key endurance workouts.',[
  minutesStep(warm,'warmup','mobility and unloaded movement rehearsal'),
  minutesStep(a,'strength',sets+' sets each: goblet squat 6–8 reps, Romanian deadlift 6–8 reps, calf raise 10–12 reps. Rest 45–60 sec as needed.'),
  minutesStep(b,'strength',sets+' sets each: reverse lunge 6/side, dumbbell row 8–10/side, dead bug 6–8/side. Rest 45–60 sec.'),
  minutesStep(cool,'cooldown','easy mobility; finish with 2–3 reps in reserve. Stop at the block time instead of rushing sets.')
 ],alternate(n,'bodyweight squat, hip hinge, calf raise and dead bug'),{targetBasis:'Choose a controlled load that leaves 2–3 repetitions in reserve. If all sets were controlled and recovery was good, consider a small load increase next time, not extra sets.'});
}
export function prescribe(s,p={}){
 p=profileForDate(p,s.date);
 const n=s.minutes,ftp=benchmark(p.ftp,1,1000),run5k=benchmark(p.run5k,12,120),reference=benchmark(p.swim100,45,600),css=benchmark(p.css100,45,600);
 const easy=s.recovery===true||s.phase==='Taper'||(!s.kind&&Number(s.id.split('-').at(-2))===3);
 if(n<15&&!(s.brick&&s.sport==='running'))return timed('Short recovery '+s.sport,'Maintain consistency without forcing volume.',[minutesStep(n,'recovery','very easy; stop if uncomfortable.')],'Rest instead.');
 let q,type;
 if(s.sport==='cycling'){q=bike(s,ftp,easy);type='ftp';}
 else if(s.sport==='running'){q=run(s,run5k,easy);type='run5k';}
 else if(s.sport==='swimming'){q=swim(s,reference,easy,css);type='swim100';}
 else return strength(s,easy);
 q.targetBasis+=(p[type]?' Benchmark: '+benchmarkAge(p,type,s.date)+'.':'');return q;
}
export const assessments=[
 {sport:'cycling',title:'FTP assessment',instructions:'After several consistent weeks, use a familiar validated ramp or 20-minute protocol when rested. Do not combine with another hard session.'},
 {sport:'running',title:'5K benchmark',instructions:'Use a recent measured 5K or repeat when rested after building consistency.'},
 {sport:'swimming',title:'CSS assessment',instructions:'When comfortable swimming continuously, record rested 400 yd and 200 yd time trials; CSS seconds per 100 yd = (400 time − 200 time)/2.'}
];

