// Dependency-free planner; all athlete settings remain on device.
export const sports=['cycling','swimming','running','strength'];
export function dayAdd(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
export function localDay(date=new Date()){const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
const template=[['cycling',35,'Easy spin, conversational effort'],['swimming',25,'Easy lengths with generous rests'],['running',25,'Easy run/walk'],['strength',20,'Light full-body strength, controlled technique'],['cycling',50,'Easy endurance ride'],['swimming',25,'Relaxed technique and easy lengths'],['running',30,'Easy run/walk']];
export function makePlan(start){if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||dayAdd(start,0)!==start)throw Error('Choose a valid start date');return [1,1.1,1.2,.8].flatMap((scale,w)=>template.map(([sport,min,notes],i)=>({id:start+'-'+w+'-'+i,date:dayAdd(start,w*7+(w===2&&i===2?0:[0,1,2,2,3,5,6][i])),sport,minutes:Math.round(min*scale/5)*5,notes,status:'planned',...(w===2&&i===2?{brick:true}:{})})));}
export function adherence(plan){const active=plan.filter(p=>p.status!=='skipped');return {planned:plan.length,completed:plan.filter(p=>p.status==='completed').length,skipped:plan.length-active.length,minutes:active.reduce((s,p)=>s+p.minutes,0)};}
export function summarize(rows){return sports.map(sport=>{const a=rows.map(r=>r.activity).filter(a=>a.sport===sport);return {sport,count:a.length,seconds:a.reduce((s,x)=>s+x.moving,0),meters:a.reduce((s,x)=>s+x.distM,0)};});}

export function raceRoadmap(start,race){
 const days=(Date.parse(race)-Date.parse(start))/86400000;
 if(!Number.isFinite(days)||days<28||days>730)throw Error('Choose a race 4–104 weeks after the start');
 const weeks=Math.ceil(days/7);
 return Array.from({length:weeks},(_,w)=>{
 const remaining=weeks-w, phase=remaining<=2?'Taper':remaining<=10?'Race-specific':remaining<=22?'Build':'Base';
 const peak=Math.min(600,250+Math.max(0,w-3)*12);
 const minutes=w<4?[210,240,250,170][w]:Math.round(peak*(remaining<=2?(remaining===1?.35:.65):w%4===3?.72:1)/5)*5;
 return {week:w+1,start:dayAdd(start,w*7),phase,minutes,recovery:w%4===3};
 });
}
