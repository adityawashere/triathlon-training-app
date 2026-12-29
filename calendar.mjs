// Local, deterministic calendar/scheduling engine. No calendar titles or IDs
// from outside the dedicated training calendar are needed.
import {dayAdd,localDay,sessionWeek,sports} from './planner.mjs?v=0632';
import {isDate,movePlan} from './training-tools.mjs?v=0632';
import {cleanLogistics,cleanMode,isRecoveryDay,dayRules,modesFor,personalRoutine,weatherFor} from './logistics.mjs?v=0632';
import {prescribe} from './coaching.mjs?v=0632';
export const ZONE='America/New_York';
export const DAY=86400000,MIN=60000;
const HOUR=60*MIN;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const str=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n;
const own=(o,k)=>Object.hasOwn(o,k);
const dateFmt=new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const parts=t=>Object.fromEntries(dateFmt.formatToParts(new Date(t)).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
export const weekday=d=>new Date(d+'T12:00:00Z').getUTCDay();
export const monday=d=>dayAdd(d,-((weekday(d)+6)%7));
export const timeLabel=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
export function timeMinute(t){if(!/^\d{2}:\d{2}$/.test(t||''))throw Error('Use a valid time.');const [h,m]=t.split(':').map(Number);if(h>23||m>59)throw Error('Use a valid time.');return h*60+m;}
export function localTime(t){const p=parts(t);return p.hour+':'+p.minute;}
export function localDate(t){const p=parts(t);return p.year+'-'+p.month+'-'+p.day;}
export const iso=t=>new Date(t).toISOString();
const validTimestamp=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(t)&&isDate(t.slice(0,10))&&Number.isFinite(Date.parse(t));
// Convert a wall-clock time in the existing New York training timezone.
// Reject DST gaps and duplicated hours rather than silently choosing an offset.
export function wallTime(date,minute){
 if(!isDate(date)||!int(minute,0,1440))throw Error('Invalid calendar date/time.');
 if(minute===1440)return wallTime(dayAdd(date,1),0);
 const target=Date.parse(date+'T00:00:00Z')+minute*MIN;
 const offsets=new Set();
 for(const t of [target-12*HOUR,target,target+12*HOUR]){
  const p=parts(t),utc=Date.parse(p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'Z');offsets.add(utc-t);
 }
 const matches=[...offsets].map(o=>target-o).filter(t=>localDate(t)===date&&localTime(t)===timeLabel(minute));
 if(matches.length!==1)throw Error('This local time is ambiguous or unavailable during a daylight-saving transition.');
 return matches[0];
}
const interval=(start,end)=>{if(!validTimestamp(start)||!validTimestamp(end)||Date.parse(end)<=Date.parse(start))throw Error('Invalid busy interval. Use ISO timestamps with a timezone.');return {start:iso(Date.parse(start)),end:iso(Date.parse(end))};};
const bounds=i=>[Date.parse(i.start),Date.parse(i.end)];
export const overlaps=(a,b)=>a[0]<b[1]&&a[1]>b[0];
export function unionBusy(rows){
 const out=[];for(const [s,e] of rows.map(bounds).sort((a,b)=>a[0]-b[0])){
  const last=out.at(-1);if(last&&s<=last[1])last[1]=Math.max(last[1],e);else out.push([s,e]);
 }return out.map(([s,e])=>({start:iso(s),end:iso(e)}));
}
const windowRow=w=>{
 if(!obj(w)||!int(w.day,0,6)||!int(w.start,0,1439)||!int(w.end,1,1440)||w.end<=w.start)throw Error('Invalid recurring availability window.');
 return {day:w.day,start:w.start,end:w.end};
};
export function defaultPreferences(){
 return {confirmed:false,windows:Array.from({length:7},(_,day)=>({day,start:day===0||day===6?420:360,end:day===0||day===6?720:540})),facilities:{swimming:[],strength:[]},buffers:{cycling:{before:10,after:10},running:{before:5,after:10},swimming:{before:15,after:15},strength:{before:10,after:10}},brickTransition:5,minSpacing:120};
}
export function cleanPreferences(p){
 if(!obj(p)||typeof p.confirmed!=='boolean'||!Array.isArray(p.windows)||p.windows.length>28||!obj(p.facilities)||!obj(p.buffers)||!int(p.brickTransition,0,30)||!int(p.minSpacing,0,360))throw Error('Invalid calendar preferences.');
 const windows=p.windows.map(windowRow).sort((a,b)=>a.day-b.day||a.start-b.start);
 for(let i=1;i<windows.length;i++)if(windows[i].day===windows[i-1].day&&windows[i].start<windows[i-1].end)throw Error('Training windows overlap.');
 for(let day=0;day<7;day++)if(windows.filter(w=>w.day===day).length>2)throw Error('Use up to two training windows per day.');
 const facilities={};for(const k of ['swimming','strength']){
  const x=p.facilities[k];if(!Array.isArray(x)||x.length>28)throw Error('Invalid facility availability.');facilities[k]=x.map(windowRow);for(let day=0;day<7;day++)if(facilities[k].filter(w=>w.day===day).length>1)throw Error('Use one facility window per day.');
 }
 const buffers={};for(const k of sports){const b=p.buffers[k];if(!obj(b)||!int(b.before,0,120)||!int(b.after,0,120))throw Error('Invalid preparation/travel buffer.');buffers[k]={before:b.before,after:b.after};}
 return {confirmed:p.confirmed,windows,facilities,buffers,brickTransition:p.brickTransition,minSpacing:p.minSpacing};
}
export function emptyCalendar(){return {version:1,zone:ZONE,preferences:defaultPreferences(),snapshot:null,manual:[],assignments:[],receipts:[],prepared:[]};}
function validID(s){return str(s,100)&&/^\d{4}-\d{2}-\d{2}-\d+-\d+$/.test(s)&&isDate(s.slice(0,10));}
function cleanSnapshot(x){
 if(!obj(x)||x.type!=='triathlon-calendar-availability'||x.version!==1||!['complete','partial'].includes(x.coverage)||!validTimestamp(x.generatedAt)||!Array.isArray(x.busy)||x.busy.length>5000)throw Error('Unsupported calendar availability JSON.');
 const range=interval(x.start,x.end);if(Date.parse(range.end)-Date.parse(range.start)>93*DAY)throw Error('Import no more than 93 days of availability at a time.');
 const [start,end]=bounds(range);const busy=x.busy.map(b=>{const i=interval(b?.start,b?.end),[a,z]=bounds(i);if(a<start||z>end)throw Error('Busy interval outside the stated coverage.');return i;});
 if(x.contextCoverage!==undefined&&!['complete','partial'].includes(x.contextCoverage))throw Error('Invalid calendar context coverage.');
 return {type:x.type,version:1,...range,generatedAt:iso(Date.parse(x.generatedAt)),coverage:x.coverage,busy:unionBusy(busy),...(x.contextCoverage!==undefined?{contextCoverage:x.contextCoverage}:{})};
}
// Accept exact JSON, a single fenced JSON block and iOS smart double quotes.
// Do not replace apostrophes, remove arbitrary prose or mutate valid string content.
export function parseCalendarJSON(text,limit=1_000_000){
 if(typeof text!=='string'||text.length>limit)throw Error('Choose a compact calendar JSON file.');
 const input=text.trim().replace(/^\uFEFF/,'').trim();
 const fenced=input.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i),raw=fenced?fenced[1]:input;
 try{return JSON.parse(raw);}catch{}
 let out='',quote=null,escaped=false;
 for(const ch of raw){
  if(quote!==null){
   if(escaped){out+=ch;escaped=false;continue;}
   if(ch==='\\'){out+=ch;escaped=true;continue;}
   if(ch===quote){out+='"';quote=null;continue;}
   // Preserve curly characters inside ordinary strings. For smart-delimited
   // strings, an unescaped ASCII quote is literal, not structural.
   out+=quote==='”'&&ch==='"'?'\\"':ch;
  }else if(ch==='"'||ch==='“'){quote=ch==='“'?'”':'"';out+='"';}
  else out+=ch;
 }
 try{return JSON.parse(out);}catch{throw Error('Invalid JSON. Copy the complete JSON object from ChatGPT; use straight or paired smart double quotes.');}
}
function checkSnapshotTime(s,now){if(Date.parse(s.generatedAt)>now+5*MIN)throw Error('Availability timestamp is in the future. Check the source.');return s;}
export function parseAvailability(text,now=Date.now()){
 return checkSnapshotTime(cleanSnapshot(parseCalendarJSON(text)),now);
}
function cleanOverride(x){
 if(!obj(x)||x.version!==1||x.facilitiesConfirmed!==true||!Array.isArray(x.warnings)||x.warnings.length>48||x.warnings.some(w=>!str(w,600))||new Set(x.warnings).size!==x.warnings.length)throw Error('Invalid manual schedule override.');
 return {version:1,facilitiesConfirmed:true,warnings:x.warnings};
}
function cleanAssignment(a){
 if(!obj(a)||!validID(a.id)||!isDate(a.date)||!int(a.minutes,5,300)||!validTimestamp(a.start)||localDate(Date.parse(a.start))!==a.date||Date.parse(a.start)%MIN!==0)throw Error('Invalid scheduled workout.');
 if(a.manualOverride!==undefined&&(a.location===undefined||a.routine===undefined))throw Error('Manual override requires a workout location and routine.');
 const end=Date.parse(a.start)+a.minutes*MIN;if(localDate(end-1)!==a.date)throw Error('Workout must end on its scheduled date.');
 return {id:a.id,date:a.date,start:iso(Date.parse(a.start)),minutes:a.minutes,...(a.location!==undefined||a.routine!==undefined?cleanMode(a):{}),...(a.manualOverride!==undefined?{manualOverride:cleanOverride(a.manualOverride)}:{})};
}
function cleanReceipt(r){
 if(!obj(r)||!validID(r.id)||!str(r.eventId,512)||!str(r.fingerprint,12000)||!validTimestamp(r.start)||!validTimestamp(r.end)||Date.parse(r.end)<=Date.parse(r.start)||!validTimestamp(r.verifiedAt))throw Error('Invalid Google Calendar receipt.');
 return {id:r.id,eventId:r.eventId,fingerprint:r.fingerprint,start:iso(Date.parse(r.start)),end:iso(Date.parse(r.end)),verifiedAt:iso(Date.parse(r.verifiedAt))};
}
function cleanPrepared(p){if(!obj(p)||!validID(p.id)||!validTimestamp(p.at))throw Error('Invalid export journal.');return {id:p.id,at:iso(Date.parse(p.at))};}
// Explicitly approved, minimal context. All dates are in the training timezone.
const contextKinds=['travel','morning-preferred','informational'];
const facilities=['pool','gymBike','treadmill','outdoorRun','strength'];
export function cleanContexts(rows){
 if(!Array.isArray(rows)||rows.length>200)throw Error('Invalid date context list.');
 const result=rows.map(x=>{
  if(!obj(x)||!str(x.id,100)||!contextKinds.includes(x.kind)||!isDate(x.start)||!isDate(x.end)||x.end<x.start||Date.parse(x.end)-Date.parse(x.start)>92*DAY)throw Error('Invalid context dates (up to 93 days).');
  if(x.kind!=='travel')return {id:x.id,kind:x.kind,start:x.start,end:x.end};
  if(!obj(x.access)||facilities.some(k=>typeof x.access[k]!=='boolean'))throw Error('Confirm each travel facility; unknown access must be false.');
  return {id:x.id,kind:x.kind,start:x.start,end:x.end,access:Object.fromEntries(facilities.map(k=>[k,x.access[k]]))};
 });
 if(new Set(result.map(x=>x.id)).size!==result.length)throw Error('Duplicate date context.');
 return result;
}
export function dateContext(c,date){
 const rows=(c.contexts||[]).filter(x=>x.start<=date&&x.end>=date),travel=rows.filter(x=>x.kind==='travel');
 return {travel:travel.length>0,access:Object.fromEntries(facilities.map(k=>[k,travel.length>0&&travel.every(x=>x.access[k])])),morningPreferred:rows.some(x=>x.kind==='morning-preferred'),informational:rows.some(x=>x.kind==='informational')};
}
export function parseContexts(text){
 const x=parseCalendarJSON(text,100000);
 if(!obj(x)||x.type!=='triathlon-calendar-context'||x.version!==1||!Array.isArray(x.contexts))throw Error('Invalid date context JSON.');
 return cleanContexts(x.contexts);
}
// Calendar event interpretation happens in the authorized ChatGPT conversation.
// Only derived dates/kinds cross into this app. Never trust inferred facility access.
export const contextKey=x=>x.kind+'|'+x.start+'|'+x.end;
export const emptyAccess=()=>Object.fromEntries(facilities.map(k=>[k,false]));
export function parseCalendarImport(text,now=Date.now()){
 const x=parseCalendarJSON(text);
 if(x?.type!=='triathlon-calendar-review')return {snapshot:checkSnapshotTime(cleanSnapshot(x),now),contexts:[],combined:false};
 if(x.version!==1||!['complete','partial'].includes(x.contextCoverage)||!Array.isArray(x.contexts)||x.contexts.length>200)throw Error('Invalid combined calendar review JSON.');
 const snapshot=checkSnapshotTime(cleanSnapshot({...x,type:'triathlon-calendar-availability'}),now);
 const first=localDate(snapshot.start),last=localDate(Date.parse(snapshot.end)-1);
 if(wallTime(first,0)!==Date.parse(snapshot.start)||wallTime(dayAdd(last,1),0)!==Date.parse(snapshot.end))throw Error('Combined review must cover whole New York dates.');
 const rows=cleanContexts(x.contexts.map((r,i)=>({id:'review-'+i,kind:r?.kind,start:r?.start,end:r?.end,...(r?.kind==='travel'?{access:emptyAccess()}:{})})));
 if(rows.some(r=>r.start<first||r.end>last))throw Error('Context dates outside the requested calendar range.');
 return {snapshot,contexts:uniqueContextRows(rows),combined:true};
}
export function uniqueContextRows(rows){
 const byKey=new Map();
 for(const r of rows){const key=contextKey(r),prior=byKey.get(key);
  if(prior&&JSON.stringify(prior.access)!==JSON.stringify(r.access))throw Error('Conflicting facility access for duplicate dates. Review separately.');
  if(!prior)byKey.set(key,r);
 }
 return [...byKey.values()];
}
export function contextReviewRows(existing,rows){
 return uniqueContextRows(rows).map(r=>({...r,alreadySaved:existing.some(x=>contextKey(x)===contextKey(r)),overlap:existing.some(x=>x.kind===r.kind&&x.start<=r.end&&x.end>=r.start&&contextKey(x)!==contextKey(r))}));
}
export function mergeReviewedContexts(existing,rows,newId){
 const merged=[...existing];
 for(const r of uniqueContextRows(cleanContexts(rows)))if(!merged.some(x=>contextKey(x)===contextKey(r)))merged.push({...r,id:newId()});
 return cleanContexts(merged);
}
function availableModes(c,s,date){
 const t=dateContext(c,date);
 if(!t.travel)return modesFor(s);
 if(s.sport==='swimming')return t.access.pool?['gym']:[];
 if(s.sport==='cycling')return t.access.gymBike?['gym']:[];
 if(s.sport==='running')return [...(t.access.outdoorRun?['outdoors']:[]),...(t.access.treadmill?['gym']:[])];
 return t.access.strength?['gym']:[];
}
function facilityConflict(c,s,date,location){
 const t=dateContext(c,date);if(!t.travel)return '';
 const modes=availableModes(c,s,date);
 if(!modes.length)return 'Travel: '+({swimming:'pool',cycling:'bike',running:'run route or treadmill',strength:'strength equipment'}[s.sport])+' access is not confirmed.';
 if(location&&!modes.includes(location))return 'Travel: the saved workout location is unavailable.';
 if(!personalOn(c))return 'Travel: enable personal logistics before scheduling confirmed travel facilities.';
 return '';
}
function undoRow(x){
 if(!obj(x)||!validID(x.id)||!isDate(x.date)||!int(x.minutes,5,300))throw Error('Invalid schedule undo.');
 const assignment=x.assignment===null?null:cleanAssignment(x.assignment);
 if(assignment&&assignment.id!==x.id)throw Error('Invalid schedule undo identity.');
 return {id:x.id,date:x.date,minutes:x.minutes,assignment};
}
function cleanUndo(x){
 if(!obj(x)||!Array.isArray(x.before)||!Array.isArray(x.after)||!x.before.length||x.before.length>60||x.before.length!==x.after.length)throw Error('Invalid schedule undo.');
 const before=x.before.map(undoRow),after=x.after.map(undoRow);
 if(new Set(before.map(y=>y.id)).size!==before.length||before.some((y,i)=>y.id!==after[i].id))throw Error('Invalid schedule undo identities.');
 return {before,after};
}
function placementRow(plan,c,id){
 const s=plan.find(x=>x.id===id);if(!s||s.status!=='planned')throw Error('Workout no longer planned.');
 return {id,date:s.date,minutes:s.minutes,assignment:c.assignments.find(x=>x.id===id)??null};
}
export function recordPlacement(before,next){
 const changed=before.plan.filter(s=>s.status==='planned'&&next.plan.some(n=>n.id===s.id&&n.status==='planned')&&!same(placementRow(before.plan,before.calendar,s.id),placementRow(next.plan,next.calendar,s.id))).map(s=>s.id);
 if(!changed.length)return next;
 return {...next,calendar:cleanCalendar({...next.calendar,undo:{before:changed.map(id=>placementRow(before.plan,before.calendar,id)),after:changed.map(id=>placementRow(next.plan,next.calendar,id))}})};
}
export function undoPlacement(plan,c,context={}){
 if(!c.undo)throw Error('No local schedule change to undo.');
 const {before,after}=c.undo;
 for(const x of after){
  if(!same(x,placementRow(plan,c,x.id)))throw Error('A workout changed after approval; undo is unavailable. Review the workout manually.');
  const s=plan.find(y=>y.id===x.id),old=before.find(y=>y.id===x.id);
  if(locked(c,[s],old.date)||old.date<(context.today??localDay())||context.race&&old.date>=context.race)throw Error('Undo would affect a locked, past or race-day workout.');
 }
 const rows=new Map(before.map(x=>[x.id,x]));
 const next=plan.map(s=>rows.has(s.id)?{...s,date:rows.get(s.id).date,minutes:rows.get(s.id).minutes}:s);
 const {undo,...cal}=c;
 // Restore only the affected rows; preserve later unrelated calendar data and receipts.
 return {plan:next,calendar:cleanCalendar({...cal,assignments:[...c.assignments.filter(a=>!rows.has(a.id)),...before.flatMap(x=>x.assignment?[x.assignment]:[])]})};
}
export function cleanCalendar(c){
 if(!obj(c)||c.version!==1||c.zone!==ZONE||!Array.isArray(c.manual)||!Array.isArray(c.assignments)||!Array.isArray(c.receipts)||!Array.isArray(c.prepared)||c.manual.length>3000||c.assignments.length>1200||c.receipts.length>1200||c.prepared.length>1200)throw Error('Unsupported calendar data.');
 const unique=(a,key)=>{if(new Set(a.map(x=>x[key])).size!==a.length)throw Error('Duplicate calendar identity.');return a;};
 const manual=unique(c.manual.map(x=>{if(!obj(x)||!str(x.id,100))throw Error('Invalid manual block.');return {id:x.id,...interval(x.start,x.end)};}),'id');
 const assignments=unique(c.assignments.map(cleanAssignment),'id');
 const receipts=unique(unique(c.receipts.map(cleanReceipt),'id'),'eventId');
 const prepared=unique(c.prepared.map(cleanPrepared),'id');
 return {version:1,zone:ZONE,preferences:cleanPreferences(c.preferences),snapshot:c.snapshot===null?null:cleanSnapshot(c.snapshot),manual,assignments,receipts,prepared,...(c.contexts!==undefined?{contexts:cleanContexts(c.contexts)}:{}),...(c.undo!==undefined?{undo:cleanUndo(c.undo)}:{}),...(c.logistics!==undefined?{logistics:cleanLogistics(c.logistics)}:{})};
}
export function coverageFor(c,start,end,now=Date.now()){
 const s=c.snapshot;
 if(!s||Date.parse(s.start)>start||Date.parse(s.end)<end)return 'unknown';
 if(Date.parse(s.generatedAt)>now+5*MIN||now-Date.parse(s.generatedAt)>48*HOUR)return 'stale';
 return s.coverage==='complete'?'complete':'partial';
}
export const busyIntervals=c=>unionBusy([...(c.snapshot?.busy||[]),...c.manual]);
export function assignmentStatus(s,a){
 if(!a)return 'unscheduled';if(!s||s.date!==a.date||s.minutes!==a.minutes||s.status==='skipped')return 'needs review';return s.status==='completed'?'completed':'scheduled';
}
function assignmentInterval(s,a,p){
 const b=p.buffers[s.sport],start=Date.parse(a.start);
 return [start-b.before*MIN,start+(a.minutes+b.after)*MIN];
}
function isDemanding(s){return !s.recovery&&(['bike-tempo','bike-threshold','bike-race','run-tempo','swim-threshold','swim-race'].includes(s.kind)||(s.sport==='cycling'&&s.minutes>=90)||(s.sport==='running'&&s.minutes>=60));}
function priority(s){return s.priority==='optional'?2:s.priority==='flexible'||s.sport==='strength'?1:0;}
function linkedGroup(plan,s){
 if(s.brick&&s.sport==='running'){
  const p=plan.find(x=>x.sport==='cycling'&&x.date===s.date&&sessionWeek(x)===sessionWeek(s));if(!p)throw Error('Brick ride is missing. Review in Training first.');return [p,s];
 }
 if(s.sport==='cycling'){const p=plan.find(x=>x.brick&&x.date===s.date&&sessionWeek(x)===sessionWeek(s));if(p)return [s,p];}
 return [s];
}
const personalOn=c=>!!c.logistics?.enabled;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const stripOverride=({manualOverride,...a})=>a;
const overrideGroup=(c,group)=>group.some(s=>c.assignments.some(a=>a.id===s.id&&a.manualOverride));
function groupFor(plan,c,s,combine=false){
 const linked=linkedGroup(plan,s);
 if(linked.length>1||!personalOn(c))return linked;
 const a=c.assignments.find(x=>x.id===s.id);
 if(a?.routine?.length===2){
  const g=a.routine.map(id=>plan.find(x=>x.id===id));
  if(g.every(x=>x&&x.date===s.date&&(!x.brick)&&['swimming','strength','running'].includes(x.sport))&&g.some(x=>x.sport==='strength'))return g;
 }
 if(combine&&['swimming','strength','running'].includes(s.sport)&&!a){
  const pair=plan.find(x=>x.id!==s.id&&x.date===s.date&&x.status==='planned'&&!x.brick&&['swimming','strength','running'].includes(x.sport)&&x.sport!==s.sport&&(s.sport==='strength'||x.sport==='strength')&&!c.assignments.some(a=>a.id===x.id));
  if(pair)return [s,pair].sort((a,b)=>Number(a.sport==='strength')-Number(b.sport==='strength'));
 }
 return linked;
}
const locked=(c,group,date)=>personalOn(c)&&(group.some(s=>c.logistics.locks.includes(s.id)||c.logistics.dayLocks.includes(s.date))||c.logistics.dayLocks.includes(date));
function routineFor(plan,c,s,now){
 if(!personalOn(c))return null;
 const a=c.assignments.find(x=>x.id===s.id);if(!a?.location)return null;
 let g;try{g=groupFor(plan,c,s);}catch{return null;}
 const slots=g.map(x=>c.assignments.find(a=>a.id===x.id));
 const manual=slots.every(x=>x?.manualOverride);
 if(slots.some((a,i)=>!a||!a.location||(!manual&&facilityConflict(c,g[i],a.date,a.location))||a.date!==g[0].date||a.minutes!==g[i].minutes||!same(a.routine,g.map(x=>x.id))))return null;
 try{const r=personalRoutine(c.logistics,g,a.date,Date.parse(slots[0].start),slots.map(x=>x.location),wallTime,now,c.preferences.brickTransition,dateContext(c,a.date),manual);return r&&same(r.slots,slots.map(stripOverride))?r:null;}catch{return null;}
}
export const scheduleRoutine=routineFor;
const preferredDays=s=>{
 if(s.recovery||s.phase==='Taper')return s.sport==='swimming'?[1,5]:s.sport==='cycling'?[2,6]:s.sport==='running'?[3,0]:[3,5];
 if(s.kind==='bike-long'||s.brick)return [6];
 if(s.kind==='run-long')return [0];
 return s.sport==='swimming'?[1,5]:s.sport==='cycling'?[2,6]:s.sport==='running'?[3,0]:[3,5];
};
const within=(ranges,date,a,b)=>ranges.some(w=>w.day===weekday(date)&&(()=>{try{return a>=wallTime(date,w.start)&&b<=wallTime(date,w.end);}catch{return false;}})());
function slotFor(group,date,start,p){
 let t=start;
 return group.map((s,i)=>{if(i)t+=p.brickTransition*MIN;const a={id:s.id,date,start:iso(t),minutes:s.minutes};t+=s.minutes*MIN;return a;});
}
function groupReserve(group,slots,p){return [Date.parse(slots[0].start)-p.buffers[group[0].sport].before*MIN,Date.parse(slots.at(-1).start)+(slots.at(-1).minutes+p.buffers[group.at(-1).sport].after)*MIN];}
function assignedGroups(plan,c,exclude,now=Date.now()){
 const used=new Set(),out=[];
 for(const s of plan){
  if(used.has(s.id)||exclude.has(s.id)||s.status==='skipped')continue;
  if(personalOn(c)){
   const r=routineFor(plan,c,s,now);
   if(r&&r.slots.every(a=>!exclude.has(a.id))){const members=r.slots.map(a=>plan.find(x=>x.id===a.id));members.forEach(x=>used.add(x.id));out.push({members,interval:r.reserve});continue;}
   const a=c.assignments.find(a=>a.id===s.id);if(a&&assignmentStatus(s,a)!=='needs review'){
    const l=c.logistics,first=Date.parse(a.start),gym=a.location==='gym'||(!a.location&&['swimming','strength','running'].includes(s.sport));
    const before=l.wakePrep+(gym?l.travel+l.gymSetup:l.homeSetup),after=l.shower+l.buffer+(gym?l.travel:0);
    used.add(s.id);out.push({members:[s],interval:[first-before*MIN,first+(a.minutes+after)*MIN]});continue;
   }
  }
  let g;try{g=linkedGroup(plan,s);}catch{g=[s];}
  const pairs=g.filter(x=>!exclude.has(x.id)&&x.status!=='skipped').map(x=>({s:x,a:c.assignments.find(a=>a.id===x.id)})).filter(({s,a})=>a&&assignmentStatus(s,a)!=='needs review');
  if(!pairs.length)continue;
  for(const {s} of pairs)used.add(s.id);
  if(pairs.length===2&&Date.parse(pairs[1].a.start)===Date.parse(pairs[0].a.start)+(pairs[0].a.minutes+c.preferences.brickTransition)*MIN){
   out.push({members:pairs.map(x=>x.s),interval:groupReserve(pairs.map(x=>x.s),pairs.map(x=>x.a),c.preferences)});
  }else for(const {s,a} of pairs)out.push({members:[s],interval:assignmentInterval(s,a,c.preferences)});
 }return out;
}
function validateCandidate(plan,c,group,slots,context,prepared,routine=null){
 const date=slots[0].date,today=context.today??localDay(),now=context.now??Date.now(),p=c.preferences;
 if(overrideGroup(c,group)||group.some(s=>s.status!=='planned')||(!p.confirmed&&!personalOn(c))||date<today||date<group[0].id.slice(0,10)||context.race&&date>=context.race)return null;
 const personal=personalOn(c);
 const travel=dateContext(c,date);
 if(group.some((s,i)=>facilityConflict(c,s,date,slots[i].location)))return null;
 if(personal&&(!routine||locked(c,group,date)||isRecoveryDay(c.logistics,date)))return null;
 const reserve=personal?routine.reserve:groupReserve(group,slots,p);
 if(reserve[0]<now||(!personal&&!within(p.windows,date,...reserve)))return null;
 // Grouping independent gym sessions is a same-date convenience, not a plan rewrite.
 if(personal&&group.length>1&&!group.some(x=>x.brick)&&date!==group[0].date)return null;
 const checkin=context.readiness;
 if(date===today&&checkin){
  if(checkin.state==='rest')return null;
  if(['easy','modify','insufficient'].includes(checkin.state)&&group.some(isDemanding))return null;
  const already=plan.filter(s=>s.date===today&&s.status==='completed').reduce((a,s)=>a+s.minutes,0);
  const other=plan.filter(s=>s.date===today&&s.status==='planned'&&!group.some(g=>g.id===s.id)).reduce((a,s)=>a+s.minutes,0);
  if(checkin.available!==null&&checkin.available!==undefined&&already+other+group.reduce((a,s)=>a+s.minutes,0)>checkin.available)return null;
 }
 for(let i=0;i<group.length;i++){
  const s=group[i],a=slots[i],f=p.facilities[s.sport];if(f?.length&&!within(f,date,Date.parse(a.start),Date.parse(a.start)+a.minutes*MIN))return null;
 }
 const busy=prepared?.busy||busyIntervals(c);
 if(busy.some(b=>overlaps(reserve,bounds(b))))return null;
 // Known commitments overlapping the target sleep opportunity make this morning infeasible.
 if(personal&&routine.bedtime!==null&&busy.some(b=>overlaps([routine.bedtime,routine.wake],bounds(b))))return null;
 const exclude=new Set(group.map(s=>s.id)),others=prepared?.others||assignedGroups(plan,c,exclude,now);
 for(const o of others){
  if(overlaps(reserve,o.interval))return null;
  if(personal&&routine.bedtime!==null&&overlaps([routine.bedtime,routine.wake],o.interval))return null;
  if(personal&&routine.period==='evening'&&o.members.some(x=>x.date===dayAdd(date,1))){
   const next=routineFor(plan,c,o.members[0],now);
   if(next?.bedtime!==null&&next&&overlaps(reserve,[next.bedtime,next.wake]))return null;
  }
  const gap=Math.max(o.interval[0]-reserve[1],reserve[0]-o.interval[1]);
  if(gap<p.minSpacing*MIN)return null;
 }
 // Protect daily demanding-session spacing even for workouts without set times.
 if(group.some(isDemanding)&&plan.some(s=>!exclude.has(s.id)&&s.status!=='skipped'&&isDemanding(s)&&Math.abs(Date.parse(s.date)-Date.parse(date))<=DAY))return null;
 // No automatic volume increase or piling multiple endurance sessions onto one day.
 const remaining=plan.filter(s=>!exclude.has(s.id)&&s.date===date&&s.status!=='skipped');
 if(personal&&date!==group[0].date&&(group.some(s=>s.sport==='cycling')&&remaining.some(s=>s.brick)||group.some(s=>s.brick)&&remaining.some(s=>s.sport==='cycling')))return null;
 if(personal&&date!==group[0].date&&remaining.length+group.length>2)return null;
 if(remaining.reduce((n,s)=>n+s.minutes,0)+group.reduce((n,s)=>n+s.minutes,0)>180)return null;
 const warnings=[];
 if(date!==group[0].date)warnings.push('Moves '+(group.length===2?'both linked sessions':'the workout')+' within the same training week.');
 if(remaining.length)warnings.push('Other training on this date: '+remaining.length+' session(s).');
 if(!personal&&group.some(s=>['swimming','strength'].includes(s.sport)&&!p.facilities[s.sport].length))warnings.push('Facility opening hours not confirmed.');
 const coverage=coverageFor(c,...reserve,now);
 if(coverage!=='complete')warnings.push('Calendar availability '+coverage+'; check commitments manually.');
 if(date===today&&checkin?.state!=='ready')warnings.push('Review today’s readiness and effort guidance.');
 const distance=Math.abs(Date.parse(date)-Date.parse(group[0].date))/DAY;
 let score=distance*100+remaining.length*12+(coverage==='complete'?0:40)+(Date.parse(slots[0].start)-wallTime(date,0))/MIN/20;
 if(personal){
  warnings.push(...routine.warnings);
  if(travel.morningPreferred&&routine.period==='evening')warnings.push('Evening during a morning-preferred period; review personal commitments.');
  if(routine.period==='evening')warnings.push('Evening fallback; check sleep and tomorrow’s routine.');
  else if(!routine.preferred)warnings.push('Uses flexibility beyond preferred finish, within hard deadline.');
  if(group.length>1&&!group.some(x=>x.brick))warnings.push('Shared gym trip and shower; both existing sessions stay on this date.');
  const conditional=routine.warnings.some(x=>x.includes('stale')||x.includes('does not cover')||x.includes('destination weather'));
  score=(travel.morningPreferred&&routine.period==='evening'?200:0)+(context.mode==='optimize'?distance*35:distance*300)+remaining.length*12+(coverage==='complete'?0:40)+(routine.period==='evening'?240:0)+(!routine.preferred?35:0)+(conditional?180:0)+slots.filter(a=>a.location==='gym'&&group.find(s=>s.id===a.id).sport==='running').length*30+(context.mode==='optimize'?group.filter(s=>!preferredDays(s).includes(weekday(date))).length*55:0)-(routine.wake===null?0:((routine.wake-wallTime(date,0))/MIN)/20)+(Date.parse(slots[0].start)-wallTime(date,0))/MIN/200;
 }
 return {date,slots,reserve:reserve.map(iso),coverage,warnings,score,ids:group.map(s=>s.id),...(routine?{routine}: {})};
}
function personalCandidates(plan,c,s,context,combine=false,exact=null){
 const group=groupFor(plan,c,s,combine);if(group.some(x=>x.status!=='planned')||overrideGroup(c,group))return [];
 const l=c.logistics,p=c.preferences,base=group[0].date,week=monday(base),now=context.now??Date.now(),out=[],memo=new Map();
 const wall=(d,m)=>{const k=d+':'+m;if(!memo.has(k))memo.set(k,wallTime(d,m));return memo.get(k);};
 const prepared={busy:busyIntervals(c),others:assignedGroups(plan,c,new Set(group.map(x=>x.id)),now)};
  for(let offset=-3;offset<=3;offset++){
  const date=dayAdd(base,offset);if(date<week||date>dayAdd(week,6)||date<(context.today??localDay())||isRecoveryDay(l,date)||locked(c,group,date)||exact&&date!==exact.date)continue;
  if(group.length>1&&!group.some(x=>x.brick)&&date!==base)continue;
  const r=dayRules(l,date),travel=dateContext(c,date);
  const combinations=group.reduce((a,g)=>a.flatMap(x=>availableModes(c,g,date).map(m=>[...x,m])),[[]]).filter(m=>group.length===1||group.some(x=>x.brick)||m.every(x=>x==='gym'));
  const windows=exact?[[exact.minute,exact.minute+1]]:[[r.wake,r.deadline],...(r.eveningStart===null?[]:[[r.eveningStart,r.eveningEnd]])];
  for(const [a,b] of windows)for(let t=exact?a:Math.ceil(a/5)*5;t<b;t+=5){
   let start;try{start=wall(date,t);}catch{continue;}
   for(const modes of combinations){
    let routine;try{routine=personalRoutine(l,group,date,start,modes,wall,now,p.brickTransition,travel);}catch{continue;}
    if(!routine)continue;
    const opt=validateCandidate(plan,c,group,routine.slots,context,prepared,routine);if(opt)out.push(opt);
   }
  }
 }
 return out.sort((a,b)=>a.score-b.score||a.slots[0].start.localeCompare(b.slots[0].start));
}
export function combinedOptions(plan,c,id,context={}){
 if(!personalOn(c))return [];const s=plan.find(x=>x.id===id);if(!s)return [];
 try{const g=groupFor(plan,c,s,true);if(g.length!==2||g.some(x=>x.brick)||g.every(x=>x.id===id))return [];
 return personalCandidates(plan,c,s,context,true).slice(0,2);}catch{return [];}
}
export function candidates(plan,c,id,context={},limit=6){
 const s=plan.find(x=>x.id===id);if(!s||s.status!=='planned'||(!c.preferences.confirmed&&!personalOn(c)))return [];
 if(personalOn(c)){let out;try{out=personalCandidates(plan,c,s,context);}catch{return [];}if(limit===1)return out.slice(0,1);const seen=new Set(),first=out.filter(o=>{const key=o.date+'|'+o.slots.map(a=>a.location).join('|');if(seen.has(key))return false;seen.add(key);return true;});return [...first,...out.filter(x=>!first.includes(x))].slice(0,limit);}
 let group;try{group=linkedGroup(plan,s);}catch{return [];}if(group.some(x=>x.status!=='planned')||overrideGroup(c,group))return [];
 const base=group[0].date,week=monday(base),p=c.preferences,out=[],prepared={busy:busyIntervals(c),others:assignedGroups(plan,c,new Set(group.map(s=>s.id)))};
 for(let offset=-3;offset<=3;offset++){
  const date=dayAdd(base,offset);if(date<week||date>dayAdd(week,6)||date<(context.today??localDay()))continue;
  for(const w of p.windows.filter(w=>w.day===weekday(date))){
   const first=Math.ceil((w.start+p.buffers[group[0].sport].before)/15)*15;
   for(let t=first;t<w.end;t+=15){let start;try{start=wallTime(date,t);}catch{continue;}
    const slots=slotFor(group,date,start,p),option=validateCandidate(plan,c,group,slots,context,prepared);
    if(option)out.push(option);
   }
  }
 }
 // Prefer preserving the current date, then the lowest-cost alternative.
 out.sort((a,b)=>a.score-b.score||a.slots[0].start.localeCompare(b.slots[0].start));
 if(limit===1)return out.slice(0,1);const dates=new Set(),distinct=out.filter(x=>{if(dates.has(x.date))return false;dates.add(x.date);return true;});return [...distinct,...out.filter(x=>!distinct.includes(x))].slice(0,limit);
}
// Explicit Calendar edits can reduce duration, never silently add training load.
export function editableGroup(plan,c,id,combine=false){const s=plan.find(x=>x.id===id);if(!s)throw Error('Workout no longer exists.');return groupFor(plan,c,s,combine);}
function editedGroup(group,edit){
 const minutes=typeof edit==='number'?edit:edit===true?Math.max(5,Math.floor(group[0].minutes*.65/5)*5):group[0].minutes;
 if(!Number.isInteger(minutes)||minutes<5||minutes>group[0].minutes)throw Error('Choose whole minutes from 5 to the currently prescribed duration. Use Training to review increases.');
 if(minutes!==group[0].minutes&&group.length!==1)throw Error('Edit linked workout durations in Training first.');
 return minutes===group[0].minutes?group:group.map(x=>({...x,minutes}));
}
// Deliberate user-selected placement only. No automatic candidate calls this path.
export const manualModes=s=>s.sport==='cycling'?['home','gym']:modesFor(s);
function manualAssessment(plan,c,group,proposed,date,start,modes,context={},saved=false){
 const blockers=[],exceptions=[],p=c.preferences,now=context.now??Date.now(),today=context.today??localDay(),travel=dateContext(c,date);
 const add=(condition,message)=>{if(condition)exceptions.push(message);};
 const block=(condition,message)=>{if(condition)blockers.push(message);};
 const ids=new Set(group.map(g=>g.id));
 if(!saved){
  block(group.some(g=>g.status!=='planned'),'Only planned workouts can be moved.');
  block(locked(c,group,date),'Unlock this workout or date before editing.');
  block(date<today||date<group[0].id.slice(0,10)||context.race&&date>=context.race,'Choose a future training date before race day.');
  block(monday(date)!==monday(group[0].date)||Math.abs(Date.parse(date)-Date.parse(group[0].date))>3*DAY,'Choose a date within three days and the same calendar week.');
  block(group.length>1&&!group.some(g=>g.brick)&&date!==group[0].date,'Shared gym sessions must stay on the same date; review separately first.');
 }
 block(modes.length!==group.length||modes.some((m,i)=>!manualModes(group[i]).includes(m)),'Choose a valid workout location.');
 if(blockers.length)return {blockers,exceptions};
 let routine=null;
 if(personalOn(c)){
  try{routine=personalRoutine(c.logistics,proposed,date,start,modes,wallTime,now,p.brickTransition,travel,true);}catch(e){blockers.push(e.message);}
  if(!routine){blockers.push('Workout routine is infeasible (linked locations or unsafe outdoor forecast). Choose a safe compatible location.');return {blockers,exceptions};}
  exceptions.push(...routine.exceptions);
  add(isRecoveryDay(c.logistics,date),'Protected recovery day. Training here reduces planned recovery.');
 }
 const slots=routine?.slots??slotFor(proposed,date,start,p).map((a,i)=>({...a,location:modes[i],routine:[...ids]}));
 const reserve=routine?.reserve??groupReserve(proposed,slots,p);
 block(slots.some(a=>localDate(Date.parse(a.start))!==date||localDate(Date.parse(a.start)+a.minutes*MIN-1)!==date),'Workout must finish on its selected date.');
 if(!saved)block(reserve[0]<now,'Preparation or workout time is already in the past.');
 if(!personalOn(c))add(!p.confirmed||!within(p.windows,date,...reserve),'Outside confirmed training windows. Verify your availability.');
 for(const [i,g] of proposed.entries()){
  const a=slots[i],issue=facilityConflict(c,g,date,a.location),f=p.facilities[g.sport];
  add(!!issue,issue);
  if(travel.travel&&a.location==='outdoors'&&!travel.access.outdoorRun)add(true,'Travel: outdoor route not confirmed. Verify actual route and weather.');
  if(travel.travel&&a.location==='gym'&&g.sport==='running'&&!travel.access.treadmill)add(true,'Travel: treadmill access not confirmed. Verify actual facility.');
  add(!!f?.length&&!within(f,date,Date.parse(a.start),Date.parse(a.start)+a.minutes*MIN),'Outside saved facility hours for '+g.sport+'. Confirm actual hours.');
 }
 const busy=busyIntervals(c);
 for(const b of busy){
  const span=bounds(b),label=b.start+' – '+b.end;
  add(overlaps(reserve,span),'Busy calendar interval overlaps routine: '+label+'. Confirm you are actually free.');
  if(routine?.bedtime!=null)add(overlaps([routine.bedtime,routine.wake],span),'Busy calendar interval overlaps target sleep: '+label+'. Protect sleep.');
 }
 const others=assignedGroups(plan,c,ids,now);
 for(const o of others){
  block(overlaps(reserve,o.interval),'Overlaps another training routine. Move or clear that workout first.');
  block(Math.max(o.interval[0]-reserve[1],reserve[0]-o.interval[1])<p.minSpacing*MIN,'Training spacing below saved preference. Choose a different time.');
  if(routine?.bedtime!=null)block(overlaps([routine.bedtime,routine.wake],o.interval),'Another workout overlaps target sleep. Choose a different time.');
  if(routine&&routine.period!=='morning'&&o.members.some(x=>x.date===dayAdd(date,1))){
   const next=routineFor(plan,c,o.members[0],now);if(next?.bedtime!=null)block(overlaps(reserve,[next.bedtime,next.wake]),'Routine overlaps tomorrow’s target sleep.');
  }
 }
 const remaining=plan.filter(s=>!ids.has(s.id)&&s.date===date&&s.status!=='skipped');
 block(remaining.reduce((n,s)=>n+s.minutes,0)+proposed.reduce((n,s)=>n+s.minutes,0)>180,'Daily planned volume exceeds the three-hour scheduling guard.');
 block(proposed.some(isDemanding)&&plan.some(s=>!ids.has(s.id)&&s.status!=='skipped'&&isDemanding(s)&&Math.abs(Date.parse(s.date)-Date.parse(date))<=DAY),'Demanding sessions are too close together; review recovery.');
 if(!saved&&date!==group[0].date){
  block(personalOn(c)&&remaining.length+group.length>2,'Moving would pile more than two sessions on one day.');
  block(personalOn(c)&&(group.some(s=>s.sport==='cycling')&&remaining.some(s=>s.brick)||group.some(s=>s.brick)&&remaining.some(s=>s.sport==='cycling')),'Moving would interfere with another linked brick.');
 }
 if(!saved&&date===today&&context.readiness){
  const r=context.readiness;
  block(r.state==='rest','Readiness recommends rest. Reassess before scheduling.');
  block(['easy','modify','insufficient'].includes(r.state)&&proposed.some(isDemanding),'Readiness does not support demanding training today.');
  block(r.available!=null&&remaining.reduce((n,s)=>n+s.minutes,0)+proposed.reduce((n,s)=>n+s.minutes,0)>r.available,'Exceeds today’s reported available training time.');
 }
 const warnings=[...new Set(exceptions)];
 if(warnings.length>48)blockers.push('Too many conflicts to review safely. Update availability before scheduling.');
 return {blockers:[...new Set(blockers)],exceptions:warnings,slots,reserve,routine,coverage:coverageFor(c,...reserve,now)};
}
// Manual location & actual usable facilities must be confirmed in the editor.
// The override is bound to these exact slots and reviewed warning list.
export function manualPlacement(plan,c,id,date,time,context={},edit=false,combine=false,modes=[],facilitiesConfirmed=false){
 const s=plan.find(x=>x.id===id);if(!s||!isDate(date))throw Error('Choose a valid workout date.');
 const group=groupFor(plan,c,s,combine),proposed=editedGroup(group,edit);
 const result=manualAssessment(plan,c,group,proposed,date,wallTime(date,timeMinute(time)),modes,context);
 if(result.blockers.length)throw Error(result.blockers.join(' '));
 if(!facilitiesConfirmed)throw Error('Confirm the selected location, actual facility access/hours and safe conditions before reviewing a manual override.');
 const manualOverride={version:1,facilitiesConfirmed:true,warnings:result.exceptions};
 const slots=result.slots.map(a=>({...a,manualOverride}));
 return {date,slots,ids:group.map(g=>g.id),reserve:result.reserve.map(iso),coverage:result.coverage,warnings:[...result.exceptions,...(result.routine?.warnings??[]),...(result.coverage==='complete'?[]:['Calendar availability '+result.coverage+'; check commitments manually.'])],manualOverride:true,...(result.routine?{routine:result.routine}:{}),...(proposed[0].minutes!==group[0].minutes?{manualMinutes:proposed[0].minutes}:{})};
}
export function removeOverrideProtection(plan,c,id){
 const s=plan.find(x=>x.id===id);if(!s||s.status!=='planned')throw Error('Workout no longer planned.');
 const g=groupFor(plan,c,s),ids=new Set(g.map(x=>x.id));
 if(locked(c,g,s.date))throw Error('Unlock this workout or date before editing.');
 return cleanCalendar({...c,assignments:c.assignments.map(a=>ids.has(a.id)?stripOverride(a):a)});
}
export function exactPlacement(plan,c,id,date,time,context={},edit=false,combine=false){
 const s=plan.find(x=>x.id===id);if(!s||!isDate(date)||monday(date)!==monday(s.date)||Math.abs(Date.parse(date)-Date.parse(s.date))>3*DAY)throw Error('Choose a date within three days and the same calendar week.');
 const group=groupFor(plan,c,s,combine);if(locked(c,group,date))throw Error('Unlock this workout or date before editing.');if(overrideGroup(c,group))throw Error('Manual override is protected. Review a manual edit or remove override protection first.');const proposed=editedGroup(group,edit);
 const changed=proposed[0].minutes!==group[0].minutes;
 const revised=changed?plan.map(x=>x.id===s.id?proposed[0]:x):plan;
 const option=personalOn(c)?personalCandidates(revised,c,revised.find(x=>x.id===id),context,combine,{date,minute:timeMinute(time)})[0]:validateCandidate(plan,c,proposed,slotFor(proposed,date,wallTime(date,timeMinute(time)),c.preferences),context);
 if(!option){
  const diagnosticModes=group.map(g=>availableModes(c,g,date)[0]??manualModes(g)[0]);
  const rejected=manualAssessment(plan,c,group,proposed,date,wallTime(date,timeMinute(time)),diagnosticModes,context);
  throw Error([...rejected.blockers,...rejected.exceptions].join(' ')||'Time does not satisfy saved scheduling constraints. Review an exact manual placement.');
 }
 if(edit===true&&changed)option.shorter=true;else if(changed)option.manualMinutes=proposed[0].minutes;
 if(changed)option.warnings.unshift('Reduces prescribed volume from '+group[0].minutes+' to '+proposed[0].minutes+' minutes.');return option;
}
export function shortOptions(plan,c,id,context={}){
 const s=plan.find(x=>x.id===id);if(!s||s.minutes<15)return [];let group;try{group=groupFor(plan,c,s);}catch{return [];}if(group.length!==1)return [];
 const shortened=plan.map(x=>x.id===id?{...x,minutes:Math.max(5,Math.floor(x.minutes*.65/5)*5)}:x);return candidates(shortened,c,id,context,2).map(o=>({...o,shorter:true,warnings:['Shortened alternative; reduces training volume.',...o.warnings]}));
}
export function applyPlacement(plan,c,id,option,context={}){
 const s=plan.find(x=>x.id===id);if(!s)throw Error('Workout no longer exists.');
 const group=groupFor(plan,c,s,personalOn(c)&&option?.ids?.length===2);if(!option||option.ids.join('|')!==group.map(x=>x.id).join('|'))throw Error('Workout group changed. Review again.');
 if(monday(option.date)!==monday(group[0].date)||Math.abs(Date.parse(option.date)-Date.parse(group[0].date))>3*DAY)throw Error('Placement must remain in the original calendar week.');
 const start=Date.parse(option.slots[0].start);
 if(option.manualMinutes!==undefined&&(typeof option.manualMinutes!=='number'||option.shorter))throw Error('Invalid duration edit.');
 const proposed=editedGroup(group,option.manualMinutes??!!option.shorter);
 if(option.manualOverride===true){
  if(!option.slots.every(a=>a.manualOverride?.facilitiesConfirmed===true)||!Number.isFinite(start))throw Error('Manual override was not reviewed.');
  const fresh=manualPlacement(plan,c,id,option.date,localTime(start),context,option.manualMinutes??false,personalOn(c)&&option.ids.length===2,option.slots.map(a=>a.location),true);
  if(!same(option.slots,fresh.slots)||!same(option.reserve,fresh.reserve)||option.coverage!==fresh.coverage||!same(option.warnings,fresh.warnings))throw Error('Availability, facilities or training changed. Review the manual override again.');
  const next=option.date===s.date&&proposed[0].minutes===group[0].minutes?plan:movePlan(plan,group[0].id,option.date,proposed[0].minutes,context.race,{today:context.today??localDay()}).plan;
  const ids=new Set(fresh.ids);return {plan:next,calendar:cleanCalendar({...c,assignments:[...c.assignments.filter(a=>!ids.has(a.id)),...fresh.slots]})};
 }
 if(overrideGroup(c,group))throw Error('Manual override is protected. Review it explicitly first.');
 const routine=personalOn(c)?personalRoutine(c.logistics,proposed,option.date,start,option.slots.map(x=>x.location),wallTime,context.now??Date.now(),c.preferences.brickTransition,dateContext(c,option.date)):null;
 const slots=routine?.slots??slotFor(proposed,option.date,start,c.preferences);
 if(JSON.stringify(slots)!==JSON.stringify(option.slots)||!validateCandidate(plan,c,proposed,slots,context,undefined,routine))throw Error('Availability or training changed. Review a new placement.');
 const next=option.date===s.date&&proposed[0].minutes===group[0].minutes?plan:movePlan(plan,group[0].id,option.date,proposed[0].minutes,context.race,{today:context.today??localDay()}).plan;
 const ids=new Set(slots.map(a=>a.id));return {plan:next,calendar:cleanCalendar({...c,assignments:[...c.assignments.filter(a=>!ids.has(a.id)),...slots]})};
}
export function weekProposal(plan,c,date,context={}){
 const start=monday(date),end=dayAdd(start,6);const ordered=plan.filter(s=>s.status==='planned'&&s.date>=start&&s.date<=end&&s.date>=(context.today??localDay())).sort((a,b)=>priority(a)-priority(b)||Number(isDemanding(b))-Number(isDemanding(a))||a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 let next=plan,cal=c;const options=[],unplaced=[],visited=new Set();
 for(const s of ordered){
  if(visited.has(s.id))continue;
  const current=next.find(x=>x.id===s.id);let group;try{group=groupFor(next,cal,current);}catch{unplaced.push(s.id);continue;}
  group.forEach(g=>visited.add(g.id));
  if(group.some(g=>g.status!=='planned')){unplaced.push(...group.filter(g=>g.status==='planned').map(g=>g.id));continue;}
  const valid=group.every(g=>assignmentStatus(g,cal.assignments.find(a=>a.id===g.id))==='scheduled'&&!conflictFor(next,cal,g,context.now??Date.now()).conflicts.length);
  if(overrideGroup(cal,group)){if(!valid)unplaced.push(...group.map(g=>g.id));continue;}
  if(valid&&(context.mode!=='optimize'||!personalOn(cal)))continue;
  if(personalOn(cal)&&context.mode==='validate'){if(!valid)unplaced.push(...group.map(g=>g.id));continue;}
  if(personalOn(cal)&&locked(cal,group,current.date)){if(!valid)unplaced.push(...group.map(g=>g.id));continue;}
  const shared=personalOn(cal)&&!valid?combinedOptions(next,cal,current.id,context)[0]:null;
  const option=shared||candidates(next,cal,current.id,context,1)[0];
  if(!option){if(!valid)unplaced.push(...group.map(g=>g.id));continue;}
  if(valid&&option.slots.every(a=>same(a,cal.assignments.find(x=>x.id===a.id))))continue;
  option.ids.forEach(id=>visited.add(id));
  const applied=applyPlacement(next,cal,current.id,option,context);next=applied.plan;cal=applied.calendar;options.push({id:current.id,option});
 }
 return {plan:next,calendar:cal,options,unplaced};
}
export function conflictFor(plan,c,s,now=Date.now()){
 const a=c.assignments.find(x=>x.id===s.id),state=assignmentStatus(s,a);
 const travelIssue=s?.status==='planned'?facilityConflict(c,s,s.date,a?.location):'';
 if(state!=='scheduled')return {state,conflicts:[...(personalOn(c)&&s?.status==='planned'&&isRecoveryDay(c.logistics,s.date)?['Protected recovery day. Review a different date.']:[]),...(travelIssue?[travelIssue]:[])],coverage:null};
 if(a.manualOverride){
  try{
   const group=groupFor(plan,c,s),slots=group.map(g=>c.assignments.find(x=>x.id===g.id));
   if(slots.some(x=>!x?.manualOverride)||slots.some((x,i)=>x.date!==s.date||x.minutes!==group[i].minutes))throw Error('Linked manual placement needs review.');
   const review=manualAssessment(plan,c,group,group,s.date,Date.parse(slots[0].start),slots.map(x=>x.location),{now},true);
   if(!review.slots||!same(review.slots,slots.map(stripOverride)))throw Error('Manual routine changed. Review its exact time again.');
   const accepted=a.manualOverride.warnings,overrides=review.exceptions.filter(w=>accepted.includes(w)),conflicts=[...review.blockers,...review.exceptions.filter(w=>!accepted.includes(w))];
   return {state,conflicts,coverage:review.coverage,overrides,manual:true,warnings:review.routine?.warnings??[]};
  }catch(e){return {state,conflicts:[e.message],coverage:null,manual:true,overrides:[]};}
 }
 if(travelIssue)return {state,conflicts:[travelIssue],coverage:null};
 if(personalOn(c)){
  const r=routineFor(plan,c,s,now),conflicts=[];
  if(isRecoveryDay(c.logistics,s.date))conflicts.push('Protected recovery day.');
  if(!r)return {state,conflicts:[...conflicts,'Routine needs review under personal logistics or weather constraints.'],coverage:null};
  const busy=busyIntervals(c);
  if(busy.some(b=>overlaps(r.reserve,bounds(b))))conflicts.push('Busy time overlaps the full routine (including travel).');
  if(r.bedtime!==null&&busy.some(b=>overlaps([r.bedtime,r.wake],bounds(b))))conflicts.push('Known commitment overlaps target sleep opportunity.');
  const ids=new Set(r.slots.map(a=>a.id));
  const sameDay=plan.filter(x=>x.date===s.date&&x.status!=='skipped');
  if(sameDay.reduce((n,x)=>n+x.minutes,0)>180)conflicts.push('Daily planned volume exceeds the three-hour scheduling guard.');
  if(r.slots.some(a=>isDemanding(plan.find(x=>x.id===a.id)))&&plan.some(x=>!ids.has(x.id)&&x.status!=='skipped'&&isDemanding(x)&&Math.abs(Date.parse(x.date)-Date.parse(s.date))<=DAY))conflicts.push('Demanding sessions are too close together; review recovery.');
  for(const a of r.slots){const session=plan.find(x=>x.id===a.id),f=c.preferences.facilities[session.sport];if(f?.length&&!within(f,a.date,Date.parse(a.start),Date.parse(a.start)+a.minutes*MIN))conflicts.push('Outside saved facility hours.');}
  for(const o of assignedGroups(plan,c,ids,now)){
   if(overlaps(r.reserve,o.interval)){conflicts.push('Overlaps another training routine.');break;}
   if(Math.max(o.interval[0]-r.reserve[1],r.reserve[0]-o.interval[1])<c.preferences.minSpacing*MIN){conflicts.push('Training spacing below saved preference.');break;}
   if(r.bedtime!==null&&overlaps([r.bedtime,r.wake],o.interval)){conflicts.push('Previous workout overlaps target sleep.');break;}
  }
  return {state,conflicts,coverage:coverageFor(c,...r.reserve,now),warnings:r.warnings};
 }
 let g;try{g=linkedGroup(plan,s);}catch{g=[s];}
 const partners=g.map(x=>c.assignments.find(a=>a.id===x.id&&assignmentStatus(x,a)==='scheduled'));
 const paired=g.length===2&&partners.every(Boolean)&&Date.parse(partners[1].start)===Date.parse(partners[0].start)+(partners[0].minutes+c.preferences.brickTransition)*MIN;
 const reserve=paired?groupReserve(g,partners,c.preferences):assignmentInterval(s,a,c.preferences);
 const conflicts=[];
 if(g.length===2&&!paired)conflicts.push('Brick time or partner needs review.');
 if(busyIntervals(c).some(b=>overlaps(reserve,bounds(b))))conflicts.push('Overlaps a busy block including preparation/travel.');
 if(c.preferences.confirmed&&!within(c.preferences.windows,s.date,...reserve))conflicts.push('Outside saved training windows.');
 if(c.preferences.facilities[s.sport]?.length&&!within(c.preferences.facilities[s.sport],s.date,Date.parse(a.start),Date.parse(a.start)+a.minutes*MIN))conflicts.push('Outside facility hours.');
 for(const o of assignedGroups(plan,c,new Set(paired?g.map(x=>x.id):[s.id]))){
  if(overlaps(reserve,o.interval)){conflicts.push('Overlaps another training session.');break;}
  if(Math.max(o.interval[0]-reserve[1],reserve[0]-o.interval[1])<c.preferences.minSpacing*MIN){conflicts.push('Training spacing below saved preference.');break;}
 }
 return {state,conflicts,coverage:coverageFor(c,...reserve,now)};
}
export const marker=id=>'70.3 workout ID: '+id;
function eventDescription(s,profile,details,routine=null){
 const q=prescribe(s,profile);
 const prep=routine?[('Location: '+routine.slots.find(a=>a.id===s.id)?.location+(s.sport==='running'&&routine.slots.find(a=>a.id===s.id)?.location==='gym'?' treadmill':'')),('Preparation / travel: '+localTime(routine.reserve[0])+'; showered/changed + buffer: '+localTime(routine.ready)+'; return travel ends: '+localTime(routine.free))]:[];
 return details?[marker(s.id),...prep,q.objective,...q.steps,'Alternative: '+q.alternative,...(q.fueling?['Fueling: '+q.fueling]:[])].join('\n').slice(0,10000):marker(s.id);
}
export function publication(plan,c,profile,start,end,{details=false,now=Date.now()}={}){
 const events=[],blocked=[],review=[];
 for(const s of plan.filter(s=>s.date>=start&&s.date<=end)){
  const receipt=c.receipts.find(x=>x.id===s.id),a=c.assignments.find(x=>x.id===s.id);
  if(s.status==='completed')continue;
  if(s.status!=='planned'||!a||assignmentStatus(s,a)!=='scheduled'){if(receipt)review.push(s.id);continue;}
  const f=conflictFor(plan,c,s,now);
  if(f.conflicts.length||f.overrides?.some(w=>w.startsWith('Busy calendar interval overlaps routine'))||Date.parse(a.start)<now){blocked.push(s.id);if(receipt)review.push(s.id);continue;}
  const title=prescribe(s,profile).title+' · '+s.minutes+' min',description=eventDescription(s,profile,details,routineFor(plan,c,s,now)),start=a.start,end=iso(Date.parse(start)+s.minutes*MIN);
  const fingerprint=JSON.stringify([start,end,title,description]);
  if(receipt?.fingerprint===fingerprint)continue;
  events.push({id:s.id,marker:marker(s.id),title,description,start,end,fingerprint,priorEventId:receipt?.eventId??null,priorStart:receipt?.start??null,coverage:f.coverage,preparedICS:c.prepared.some(p=>p.id===s.id)});
 }
 for(const r of c.receipts){const s=plan.find(x=>x.id===r.id);if(!s&&localDate(r.start)>=start&&localDate(r.start)<=end)review.push(r.id);}
 return {type:'triathlon-calendar-publish-review',version:1,calendar:'70.3 Training',zone:ZONE,events,blocked,review:[...new Set(review)]};
}
export function parseReceipts(text,plan,c,profile,now=Date.now()){
 if(typeof text!=='string'||text.length>2_000_000)throw Error('Choose a compact publishing receipt.');
 const x=parseCalendarJSON(text,2_000_000);
 if(!obj(x)||x.type!=='triathlon-calendar-receipt'||x.version!==1||x.calendar!=='70.3 Training'||!Array.isArray(x.items)||x.items.length<1||x.items.length>100)throw Error('Invalid dedicated-calendar receipt.');
 const seen=new Set(),ids=new Set(),items=x.items.map(raw=>{
  const r=cleanReceipt(raw);if(raw.status!=='verified'||raw.marker!==marker(r.id)||seen.has(r.id)||ids.has(r.eventId)||Date.parse(r.verifiedAt)>now+5*MIN)throw Error('Invalid, duplicate or unverified receipt.');
  seen.add(r.id);ids.add(r.eventId);
  const s=plan.find(x=>x.id===r.id),a=c.assignments.find(x=>x.id===r.id);
  if(!s||assignmentStatus(s,a)!=='scheduled'||a.start!==r.start||iso(Date.parse(a.start)+a.minutes*MIN)!==r.end)throw Error('Receipt does not match the current schedule.');
  const expected=[false,true].map(details=>JSON.stringify([r.start,r.end,prescribe(s,profile).title+' · '+s.minutes+' min',eventDescription(s,profile,details,routineFor(plan,c,s,now))]));
  if(!expected.includes(r.fingerprint))throw Error('Receipt content does not match a current publish request.');
  const old=c.receipts.find(v=>v.id===r.id);if(old&&old.eventId!==r.eventId)throw Error('Different event ID for an existing workout. Review duplicate manually.');
  return r;
 });
 return cleanCalendar({...c,receipts:[...c.receipts.filter(r=>!seen.has(r.id)),...items]});
}
const escapeICS=s=>String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const dateICS=t=>iso(Date.parse(t)).replace(/[-:]/g,'').replace(/\.\d{3}/,'');
function fold(s){
 // RFC 5545 line limit: UTF-8 octets, with folding whitespace.
 const enc=new TextEncoder();let out='',line='',n=0;
 for(const ch of s){const size=enc.encode(ch).length;if(n+size>75){out+=line+'\r\n';line=' ';n=1;}line+=ch;n+=size;}return out+line;
}
export function makeICS(events,now=Date.now()){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//70.3 Training Lab//Local Calendar//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
 for(const e of events){lines.push('BEGIN:VEVENT','UID:'+e.id+'@triathlon-training-app.invalid','DTSTAMP:'+dateICS(iso(now)),'DTSTART:'+dateICS(e.start),'DTEND:'+dateICS(e.end),'SUMMARY:'+escapeICS(e.title),'DESCRIPTION:'+escapeICS(e.description),'TRANSP:OPAQUE','CLASS:PRIVATE','END:VEVENT');}
 return lines.concat('END:VCALENDAR').map(fold).join('\r\n')+'\r\n';
}
