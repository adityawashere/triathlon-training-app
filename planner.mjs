// Dependency-free planner; all athlete settings and plans remain on device.
export const sports=['cycling','swimming','running','strength'];
export function dayAdd(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function localDay(date=new Date()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
const validDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&dayAdd(d,0)===d;
const template=[['cycling',35,'Easy spin, conversational effort'],['swimming',25,'Easy lengths with generous rests'],['running',25,'Easy run/walk'],['strength',20,'Light full-body strength, controlled technique'],['cycling',50,'Easy endurance ride'],['swimming',25,'Relaxed technique and easy lengths'],['running',30,'Easy run/walk']];
// Deliberately keep the v0.4.1 initial block and IDs byte-compatible.
export function makePlan(start){if(!validDay(start))throw Error('Choose a valid start date');return [1,1.1,1.2,.8].flatMap((scale,w)=>template.map(([sport,min,notes],i)=>({id:start+'-'+w+'-'+i,date:dayAdd(start,w*7+(w===2&&i===2?0:[0,1,2,2,3,5,6][i])),sport,minutes:Math.round(min*scale/5)*5,notes,status:'planned',...(w===2&&i===2?{brick:true}:{})})));}
export function adherence(plan){const active=plan.filter(p=>p.status!=='skipped');return {planned:plan.length,completed:plan.filter(p=>p.status==='completed').length,skipped:plan.length-active.length,minutes:active.reduce((s,p)=>s+p.minutes,0)};}
export function summarize(rows){return sports.map(sport=>{const a=rows.map(r=>r.activity).filter(a=>a.sport===sport);return {sport,count:a.length,seconds:a.reduce((s,x)=>s+x.moving,0),meters:a.reduce((s,x)=>s+x.distM,0)};});}

export const phases=['Base','Build','Race-specific','Peak','Taper'];
export const workoutKinds={
 'bike-aerobic':'cycling','bike-tempo':'cycling','bike-threshold':'cycling','bike-long':'cycling','bike-race':'cycling','bike-recovery':'cycling',
 'swim-technique':'swimming','swim-endurance':'swimming','swim-threshold':'swimming','swim-race':'swimming',
 'run-easy':'running','run-long':'running','run-tempo':'running','run-brick':'running',
 'strength-foundation':'strength','strength-maintenance':'strength'
};
const five=n=>Math.round(n/5)*5;
const firstMinutes=[210,240,250,170];
// Plans are provisional targets, not physiological readiness measurements.
// Progressive loading references the last loading peak, not the deload week.
export function raceRoadmap(start,race){
 if(!validDay(start)||!validDay(race))throw Error('Choose valid start and race dates');
 const days=(Date.parse(race)-Date.parse(start))/86400000;
 if(days<28||days>728)throw Error('Choose a race 4–104 weeks after the start');
 const weeks=Math.ceil(days/7);
 let peak=250;
 return Array.from({length:weeks},(_,w)=>{
   const remaining=weeks-w, availableDays=Math.min(7,days-w*7);
   const phase=w<4?'Base':remaining<=2?'Taper':remaining<=5?'Peak':remaining<=12?'Race-specific':remaining<=24?'Build':'Base';
   const recovery=w===3||(w>=4&&phase!=='Taper'&&phase!=='Peak'&&w%4===3);
   if(w>=4&&!recovery&&phase!=='Taper'&&phase!=='Peak')peak=Math.min(600,peak+15);
   const target=w<4?firstMinutes[w]:phase==='Taper'?five(peak*(remaining===1?.38:.62)):phase==='Peak'?five(peak*.95):recovery?five(peak*.72):peak;
   // Never prescribe race-day training or cram a full week's volume into a partial week.
   const minutes=w<4?target:Math.floor(target*availableDays/7/5)*5;
   const row={week:w+1,start:dayAdd(start,w*7),end:dayAdd(start,w*7+availableDays-1),availableDays,phase,minutes,recovery,loadingPeak:peak};
   // If session caps or the partial race week leave unused minutes, show the feasible target.
   if(w>=4)row.minutes=weekWorkouts(start,row).reduce((sum,s)=>sum+s.minutes,0);
   return row;
 });
}
export function planAnchor(plan){
 if(!Array.isArray(plan)||!plan.length)throw Error('Generate your first four-week block first.');
 const a=plan[0].id.slice(0,10);
 if(!validDay(a)||!plan.every(s=>typeof s.id==='string'&&s.id.startsWith(a+'-')&&/^\d+-\d+$/.test(s.id.slice(11))))throw Error('This plan uses an unsupported ID format; export a backup before replacing it.');
 return a;
}
export function sessionWeek(s){return Number(s.id.split('-').at(-2))+1;}
export function planWeeks(plan){return [...new Set(plan.map(sessionWeek))].sort((a,b)=>a-b);}
const slots=[
 // Relative positions are assigned to actual weekdays below when possible.
 {kind:'swim-technique',day:1,weight:1,priority:'essential'},
 {kind:'run-long',day:2,weight:1,priority:'essential'},
 {kind:'bike-aerobic',day:3,weight:1,priority:'essential'},
 {kind:'strength-foundation',day:3,weight:1,priority:'flexible'},
 {kind:'swim-endurance',day:5,weight:1,priority:'essential'},
 {kind:'bike-long',day:6,weight:1,priority:'essential'},
 {kind:'run-easy',day:0,weight:1,priority:'essential'},
 {kind:'run-brick',day:6,weight:1,priority:'flexible'}
];
// Apportion in five-minute units, respecting per-session limits, exact total,
// and stable slot order even when a short taper week omits some sessions.
function allocate(target,entries){
 const a=entries.map(e=>({...e,minutes:e.min}));
 let left=target-a.reduce((s,e)=>s+e.minutes,0);
 while(left>=5){
   const pick=a.filter(e=>e.minutes+5<=e.max).sort((x,y)=>((y.weight/(y.minutes+5))-(x.weight/(x.minutes+5)))||x.slot-y.slot)[0];
   if(!pick)break;
   pick.minutes+=5;left-=5;
 }
 return a;
}
function weekWorkouts(anchor,w){
 const taper=w.phase==='Taper', easy=w.recovery||taper, advanced=['Build','Race-specific','Peak'].includes(w.phase);
 const intense=advanced&&!easy&&w.minutes>=300;
 const longRunMax=Math.min(85,35+5*Math.floor((w.loadingPeak-250)/30));
 const longBikeMax=Math.min(180,60+5*Math.floor((w.loadingPeak-250)/15));
 const runQuality=intense&&w.phase==='Build'&&w.week%3===0;
 const brick=!easy&&w.availableDays===7&&w.minutes>=290;
 // Sunday is a short easy run after Saturday's bike; the longer run is Tuesday.
 // Keep Thursday free, avoid a hard run next to a hard ride, and cap run volume.
 const specs=[
  [15,65,17,'swim-technique'],
  [15,longRunMax,20,runQuality?'run-tempo':'run-long'],
  [20,100,20,intense&&!runQuality?(w.phase==='Build'?(w.week%2?'bike-tempo':'bike-threshold'):'bike-race'):'bike-aerobic'],
  [15,35,8,advanced||easy?'strength-maintenance':'strength-foundation'],
  [15,75,19,intense?(w.phase==='Build'?'swim-threshold':'swim-race'):'swim-endurance'],
  [20,longBikeMax,35,intense&&w.phase!=='Build'?'bike-race':'bike-long'],
  [15,Math.min(55,30+5*Math.floor((w.loadingPeak-250)/30)-(brick?10:0)),13,'run-easy'],
  [10,w.loadingPeak>=475?20:10,4,'run-brick']
 ];
 let entries=slots.map((s,i)=>{
  const offset=(s.day-new Date(w.start+'T12:00:00Z').getUTCDay()+7)%7;
  const [min,max,weight,kind]=specs[i];
  return {...s,slot:i,offset,min,max,weight,kind};
 }).filter(e=>e.offset<w.availableDays&&(e.slot!==7||brick)&&!(taper&&e.slot===3));
 // Very short partial taper: allow only light, short activation; never force minimums.
 if(w.availableDays<7){entries=entries.filter(e=>e.slot!==3&&e.slot!==7);entries=entries.map(e=>({...e,min:5,max:Math.min(e.max,20)}));}
 if(taper&&w.availableDays===7)entries=entries.map(e=>({...e,weight:e.slot===5?20:e.weight}));
 if(easy&&w.availableDays===7)entries=entries.map(e=>({...e,max:Math.max(e.min,Math.floor(e.max*(taper?.65:.8)/5)*5)}));
 // In the final days easy sessions and rest are worth more than hitting a quota.
 while(entries.length&&entries.reduce((s,e)=>s+e.min,0)>w.minutes)entries.pop();
 const distributed=allocate(w.minutes,entries);
 return distributed.map(e=>({id:anchor+'-'+(w.week-1)+'-'+e.slot,date:dayAdd(w.start,e.offset),sport:workoutKinds[e.kind],minutes:e.minutes,notes:(easy?'Reduced-load week. ':'')+w.phase+' phase; '+(e.slot===7?'Short transition immediately after the bike.':'Adjust effort to recovery and available time.'),status:'planned',kind:e.kind,phase:w.phase,priority:e.priority,...(easy?{recovery:true}:{}),...(e.slot===7?{brick:true}:{})})).sort((a,b)=>a.date.localeCompare(b.date)||Number(a.brick===true)-Number(b.brick===true)||a.id.localeCompare(b.id));
}
// Extension is append-only. Never mutate, regenerate or discard the saved block.
export function extendPlan(plan,race,count=4){
 const start=planAnchor(plan), last=Math.max(...planWeeks(plan));
 if(!Number.isInteger(count)||count<1||count>4)throw Error('Generate one to four weeks at a time.');
 const roadmap=raceRoadmap(start,race);
 if(last>=roadmap.length||!roadmap.slice(last).some(w=>w.minutes>0))throw Error('All available pre-race training weeks are already planned.');
 const next=roadmap.slice(last,last+count).flatMap(w=>weekWorkouts(start,w));
 if(!next.length)throw Error('No training sessions fit before the race. Prioritize rest.');
 const ids=new Set(plan.map(s=>s.id));
 if(next.some(s=>ids.has(s.id)))throw Error('Duplicate planned session; no changes saved.');
 return [...plan,...next];
}
