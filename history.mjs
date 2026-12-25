// Local-only workout history. Exact normalized session identity; no fuzzy merges.
export function identity(a) {
  if (!a || !['cycling','swimming','running','strength'].includes(a.sport) || !a.date || !Number.isFinite(Date.parse(a.date))) return null;
  if (![a.distM,a.moving,a.elapsed].every(v=>Number.isFinite(v)&&v>=0)) return null;
  return JSON.stringify([a.sport,new Date(a.date).toISOString(),a.distM,a.moving,a.elapsed]);
}
export function weekly(rows) {
  const weeks=new Map();
  for(const {activity:a} of rows){
    if(!identity(a))continue;
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date(a.date));
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    const d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    const key=d.toISOString().slice(0,10);
    if(!weeks.has(key))weeks.set(key,{week:key,cycling:{count:0,seconds:0,meters:0},swimming:{count:0,seconds:0,meters:0},running:{count:0,seconds:0,meters:0},strength:{count:0,seconds:0,meters:0}});
    const s=weeks.get(key)[a.sport];s.count++;s.seconds+=a.moving;s.meters+=a.distM;
  }
  return [...weeks.values()].sort((a,b)=>b.week.localeCompare(a.week));
}
export function openHistory(){return new Promise((resolve,reject)=>{
  const r=indexedDB.open('triathlon-training-history',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('workouts',{keyPath:'id'});
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Close other app tabs and retry.'));
});}
export async function saveHistory(rows){
  const db=await openHistory();
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('workouts','readwrite'), store=tx.objectStore('workouts');
    const result={saved:0,duplicates:0,skipped:0};
    for(const row of rows){
      if(row.sample||!row.activity)continue;
      const id=identity(row.activity);if(!id){result.skipped++;continue;}
      const r=store.add({id,name:row.name,activity:row.activity});
      r.onsuccess=()=>result.saved++;
      r.onerror=e=>{if(r.error.name==='ConstraintError'){e.preventDefault();e.stopPropagation();result.duplicates++;}};
    }
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('Save aborted'));
  });}finally{db.close();}
}
export async function readHistory(){const db=await openHistory();try{return await new Promise((resolve,reject)=>{const r=db.transaction('workouts').objectStore('workouts').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}}
