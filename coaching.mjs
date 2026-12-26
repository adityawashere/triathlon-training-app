// Prescriptions are derived on device; no personal benchmarks in source.
export function prescribe(s,p={}){
 const n=s.minutes, ftp=Number(p.ftp)||0, run=Number(p.run5k)||0, swim=Number(p.swim100)||0;
 const pace=v=>Math.floor(Math.round(v)/60)+':'+String(Math.round(v)%60).padStart(2,'0');
 const watts=(a,b)=>ftp?Math.round(ftp*a)+'–'+Math.round(ftp*b)+' W':'RPE 3–4/10';
 const easy=run?pace(run*60/3.10686*1.18)+'–'+pace(run*60/3.10686*1.35)+' /mi':'Conversational effort';
 const i=Number(s.id.split('-').at(-1)),w=Number(s.id.split('-').at(-2));
 const warm=Math.min(10,Math.floor(n/4)),cool=Math.min(5,Math.floor(n/4)),main=n-warm-cool;
 if(n<15)return {title:'Short recovery '+s.sport,objective:'Maintain consistency without forcing volume.',steps:[n+' min very easy; stop if uncomfortable.'],alternative:'Rest instead.'};
 if(s.sport==='cycling'){
 const steady=i===4, blocks=steady||main<12?1:(w===2&&main>=18?3:2), work=Math.floor((main-(blocks-1)*3)/blocks), remainder=main-work*blocks-(blocks-1)*3;
 return {title:steady?'Long aerobic ride':'Aerobic cadence intervals',objective:'Build sustainable aerobic power without excessive fatigue.',steps:[warm+' min warm-up '+watts(.45,.55),...Array.from({length:blocks},(_,j)=>[ (work+(j===0?remainder:0))+' min '+watts(.55,w===3?.65:.70)+' at '+(steady?'comfortable cadence':j%2?'85–95 rpm':'75–85 rpm'),...(j<blocks-1?['3 min easy spin']:[])]).flat(),cool+' min cool-down'],alternative:'Indoor trainer; shorten the main set if time or recovery is limited.'};
 }
 if(s.sport==='running')return {title:i===6?'Easy endurance run':w===2&&s.brick?'Easy brick transition run':'Easy aerobic run',objective:'Build durable running volume at conversational effort.',steps:[warm+' min walk/easy jog',main+' min at '+easy+'; '+(s.brick?'start immediately after bike, very easy; stop if form deteriorates':'walk breaks as needed'),cool+' min easy walk/jog'],alternative:'Treadmill or run/walk. If a bike session was completed immediately beforehand, use the first 10 minutes as an easy brick transition.'};
 if(s.sport==='swimming'){
 const yards=Math.max(100,Math.floor(n*60/(Math.max(90,swim||150)+50)*100/25)*25), unit=i===5&&w===2?75:50, reps=Math.max(1,Math.floor((yards-200)/unit));
 return {title:i===1?'Technique and breathing':'Aerobic freestyle repeats',objective:'Improve relaxed breathing, stroke consistency and endurance.',steps:['100 yd easy warm-up','2 × 25 yd drill (side kick or fingertip drag), 20 sec rest',reps+' × '+unit+' yd relaxed freestyle, 20–30 sec rest'+(swim?' · about '+pace(swim)+' /100 yd':''),'50 yd easy cool-down','Stop at planned time if the set takes longer.'],alternative:'Use 25 yd repeats with extra rest; prioritize technique over pace.'};
 }
 return {title:'Triathlon strength fundamentals',objective:'Develop durable hips, calves, trunk and upper back.',steps:['3 min mobility and warm-up',...(n>=25?['2 sets each']:['1–2 sets each']), 'Goblet squat 8 reps; Romanian deadlift 8 reps','Reverse lunge 6/side; calf raise 12 reps','Dumbbell row 10/side; dead bug 8/side','Rest 45–60 sec between sets; leave 2–3 reps in reserve. Stop at planned time.'],alternative:'Bodyweight squat, hip hinge, step-up, calf raise and dead bug.'};
}
export const assessments=[
 {sport:'cycling',title:'FTP assessment',instructions:'After several consistent weeks, use a familiar validated ramp or 20-minute protocol when rested. Do not combine with another hard session.'},
 {sport:'running',title:'5K benchmark',instructions:'Use a recent measured 5K or repeat when rested after building consistency.'},
 {sport:'swimming',title:'CSS assessment',instructions:'When comfortable swimming continuously, record rested 400 yd and 200 yd time trials; CSS seconds per 100 yd = (400 time − 200 time)/2.'}
];
