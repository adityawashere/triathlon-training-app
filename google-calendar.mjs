// Pure on-device Google API adapter. No credentials, response bodies, or event titles
// are persisted by this module. Free/Busy is the sole authority for time conflicts.
import {ZONE,wallTime,localDate,iso,unionBusy,parseCalendarImport,marker} from './calendar.mjs?v=080';
import {dayAdd} from './planner.mjs?v=080';
export const SCOPES={list:'https://www.googleapis.com/auth/calendar.calendarlist.readonly',busy:'https://www.googleapis.com/auth/calendar.events.freebusy',context:'https://www.googleapis.com/auth/calendar.events.readonly',write:'https://www.googleapis.com/auth/calendar.events.owned'};
export const clientIdValid=s=>typeof s==='string'&&/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(s)&&s.length<300;
export const trainingName='70.3 Training';
const validID=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const title=x=>String(x.summaryOverride??x.summary??'').trim();
export const excluded=x=>[title(x),String(x.summary??'').trim()].some(t=>t.toLowerCase()===trainingName.toLowerCase()||/\b(holidays?|sports scores|sports schedule|birthdays)\b/i.test(t))||/#(?:holiday|sports|contacts)@group\.v\.calendar\.google\.com$/i.test(x.id??'');
export function rangeFor(first,last){const start=iso(wallTime(first,0)),end=iso(wallTime(dayAdd(last,1),0));if(Date.parse(end)<=Date.parse(start)||Date.parse(end)-Date.parse(start)>93*86400000)throw Error('Choose a range of at most 92 days.');return {start,end};}
export class GoogleError extends Error{constructor(status){super(status===401?'Google authorization expired. Reconnect to Google.':status===403?'Google denied access or the API is not enabled. Check permissions and project setup.':status===429?'Google rate limit reached. Try again later.':status===404?'Google calendar or event could not be found.':status===409||status===412?'A Google event changed or already exists. Review again; nothing was retried.':'Google request failed. Retain your existing calendar data.');this.status=status;}}
export function createAPI(getToken,fetcher=globalThis.fetch){
 return async(path,{method='GET',query={},body,etag}={})=>{
  if(!/^\/(users\/me\/calendarList|freeBusy|calendars\/[^/]+\/events)(?:\/[^/]+)?$/.test(path))throw Error('Unsupported Google API request.');
  const token=getToken();if(!token)throw new GoogleError(401);
  const url=new URL('https://www.googleapis.com/calendar/v3'+path);for(const [k,v] of Object.entries(query))if(v!==undefined)url.searchParams.set(k,String(v));
  const headers={Authorization:'Bearer '+token,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{}),...(etag?{'If-Match':etag}:{})};
  let res;try{res=await fetcher(url.toString(),{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout?AbortSignal.timeout(20000):undefined});}catch{throw Error('Google request unavailable. Check your connection and try again.');}
  if(!res.ok)throw new GoogleError(res.status);return res.json();
 };
}
async function pages(api,path,query,maxPages=10){
 const rows=[],seen=new Set();let pageToken;
 for(let i=0;i<maxPages;i++){const r=await api(path,{query:{...query,pageToken}});if(!r||!Array.isArray(r.items??[])||r.nextPageToken&&typeof r.nextPageToken!=='string')throw Error('Incomplete Google results.');
  rows.push(...(r.items??[]));if(!r.nextPageToken)return rows;
  if(seen.has(r.nextPageToken))throw Error('Google returned repeated pages.');seen.add(r.nextPageToken);pageToken=r.nextPageToken;
 }throw Error('Google listing exceeded the safe page limit. Narrow your selection.');
}
export async function listCalendars(api){
 const rows=await pages(api,'/users/me/calendarList',{maxResults:250,showHidden:true,fields:'nextPageToken,items(id,summary,summaryOverride,primary,accessRole,hidden,deleted)'});
 const clean=rows.filter(x=>validID(x.id)&&!x.deleted).map(x=>({id:x.id,name:title(x)||'Unnamed calendar',primary:x.primary===true,role:x.accessRole??'',excluded:excluded(x),training:title(x)===trainingName&&String(x.summary??'').trim()===trainingName}));
 if(new Set(clean.map(x=>x.id)).size!==clean.length)throw Error('Google calendar list contains duplicate IDs.');
 return clean;
}
export function calendarSelection(rows,selected){
 if(!Array.isArray(selected)||!selected.length||selected.length>50||selected.some(x=>!validID(x))||new Set(selected).size!==selected.length)throw Error('Select between 1 and 50 personal/work calendars.');
 const primary=rows.find(x=>x.primary);if(primary&&!selected.includes(primary.id))throw Error('Include your primary calendar in availability.');
 if(selected.some(id=>rows.find(x=>x.id===id)?.excluded))throw Error('Training and informational calendars cannot be used for availability.');
 return selected;
}
function clip(row,range){
 const stamp=s=>typeof s==='string'&&/T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;
 const s=stamp(row?.start),e=stamp(row?.end);if(!Number.isFinite(s)||!Number.isFinite(e)||e<=s)throw Error('Invalid Google Busy interval.');
 const a=Math.max(s,Date.parse(range.start)),b=Math.min(e,Date.parse(range.end));return a<b?{start:iso(a),end:iso(b)}:null;
}
// Context labels are deliberately conservative and only suggestions. An event that
// cannot be definitively interpreted lowers coverage. No facility inference.
export function classifyContext(event,first,last){
 if(event?.status==='cancelled'||event?.eventType==='birthday')return {row:null,uncertain:false};
 const label=String(event?.summary??'').trim();
 let kind;
 if(/^(?:work trip|business trip|travel|away from home|vacation|out of town)(?:$|\s*[:–—-]\s*|\s+to\s+)/i.test(label))kind='travel';
 else if(/^(?:informational|reminder|fyi)(?:$|\s*[:–—-]\s*)/i.test(label))kind='informational';
 else if(/^morning[- ]preferred(?:$|\s*[:–—-]\s*)/i.test(label))kind='morning-preferred';
 else return {row:null,uncertain:true};
 let start,end;
 try{
  if(event.start?.date&&event.end?.date){start=event.start.date;wallTime(start,0);wallTime(event.end.date,0);end=dayAdd(event.end.date,-1);wallTime(end,0);if(end<start)throw Error();}
  else{
   const i=clip({start:event.start?.dateTime,end:event.end?.dateTime},rangeFor(first,last));if(!i)return {row:null,uncertain:false};
   start=localDate(i.start);end=localDate(Date.parse(i.end)-1);
  }
  start=start<first?first:start;end=end>last?last:end;
  return {row:start<=end?{kind,start,end}:null,uncertain:false};
 }catch{return {row:null,uncertain:true};}
}
export async function retrieveReview(api,rows,selected,first,last,{contexts=false,now=()=>Date.now()}={}){
 calendarSelection(rows,selected);const range=rangeFor(first,last);
 let partial=false,contextPartial=!contexts,success=0,contextSuccess=0;const busy=[],derived=[];
 const accessible=selected.filter(id=>rows.some(x=>x.id===id&&!x.excluded));
 if(accessible.length!==selected.length)partial=contextPartial=true;
 if(accessible.length){
  const response=await api('/freeBusy',{method:'POST',body:{timeMin:range.start,timeMax:range.end,timeZone:ZONE,items:accessible.map(id=>({id})),calendarExpansionMax:50}});
  for(const id of accessible){
   const value=Object.hasOwn(response.calendars??{},id)?response.calendars[id]:null;
   if(!value||value.errors?.length||!Array.isArray(value.busy)){partial=true;continue;}
   let valid=true;for(const b of value.busy)try{const x=clip(b,range);if(x)busy.push(x);}catch{valid=false;partial=true;}if(valid)success++;
  }
 }
 if(contexts){for(const id of accessible){
  try{
   const events=await pages(api,'/calendars/'+encodeURIComponent(id)+'/events',{timeMin:range.start,timeMax:range.end,timeZone:ZONE,singleEvents:true,showDeleted:false,maxResults:250,fields:'nextPageToken,items(summary,status,eventType,start(date,dateTime,timeZone),end(date,dateTime,timeZone))'});
   contextSuccess++;for(const item of events){const r=classifyContext(item,first,last);if(r.uncertain)contextPartial=true;if(r.row)derived.push(r.row);}
  }catch(e){if(e.status===401||e.status===429)throw e;contextPartial=true;}
 }}
 const result={type:'triathlon-calendar-review',version:1,...range,generatedAt:iso(now()),coverage:partial?'partial':'complete',busy:unionBusy(busy),contextCoverage:contextPartial?'partial':'complete',contexts:[...new Map(derived.map(r=>[[r.kind,r.start,r.end].join('|'),r])).values()]};
 parseCalendarImport(JSON.stringify(result),now());return {review:result,success,contextSuccess,selected:selected.length};
}
// No automatic loss of busy information on incomplete retrieval. Use only for
// the same previous range; manual / previously accepted context data stays separate.
export function conservativePartial(review,previous){
 if(review.coverage==='complete'||!previous)return review;
 const busy=unionBusy([...review.busy,...previous.busy.map(b=>clip(b,review)).filter(Boolean)]);
 return {...review,busy};
}

// Dedicated-calendar publishing is never part of synchronization. It needs the
// separate owned-events scope, a fresh complete Free/Busy check and explicit review.
export function dedicatedTarget(rows){
 const matches=rows.filter(r=>r.training);
 if(matches.length!==1||matches[0].role!=='owner'||matches[0].primary)throw Error('Exactly one owned, secondary calendar named 70.3 Training is required. Review Google Calendar setup.');
 return matches[0];
}
const eventPath=id=>'/calendars/'+encodeURIComponent(id)+'/events';
const managedId=id=>{
 if(!/^\d{4}-\d{2}-\d{2}-\d+-\d+$/.test(id))throw Error('Invalid workout identity.');
 return 'tri'+id.replaceAll('-','a');
};
function exactMarker(raw,e){return String(raw.description??'').split(/\r?\n/).some(x=>x.trim()===e.marker);}
function matching(raw,e){return raw.id===managedId(e.id)||raw.id===e.priorEventId||raw.iCalUID===e.id+'@triathlon-training-app.invalid'||exactMarker(raw,e);}
function safeExisting(raw,e){
 if(raw.status==='cancelled'||!exactMarker(raw,e)||!raw.id||!raw.etag||raw.recurringEventId||raw.recurrence?.length||raw.attendees?.length||raw.attendeesOmitted||raw.organizer?.self===false||raw.eventType&&raw.eventType!=='default'||raw.locked||raw.start?.date||raw.end?.date)throw Error('Existing event is ambiguous, changed, recurring, shared or not app-managed. Review it manually; no write.');
 return raw;
}
const eventFields='id,etag,status,summary,description,start(date,dateTime),end(date,dateTime),iCalUID,recurrence,recurringEventId,attendees,attendeesOmitted,organizer(self),eventType,locked,visibility,transparency';
const equivalent=(raw,e)=>raw.summary===e.title&&raw.description===e.description&&Date.parse(raw.start?.dateTime)===Date.parse(e.start)&&Date.parse(raw.end?.dateTime)===Date.parse(e.end)&&raw.visibility==='private'&&raw.transparency==='opaque';
export async function preparePublishing(api,rows,events){
 const target=dedicatedTarget(rows);
 if(!Array.isArray(events)||!events.length||events.length>50||new Set(events.map(e=>e.id)).size!==events.length)throw Error('Choose up to 50 distinct proposed workouts.');
 const old=await pages(api,eventPath(target.id),{showDeleted:false,singleEvents:false,maxResults:250,fields:'nextPageToken,items('+eventFields+')'});
 const operations=events.map(e=>{
  if(e.marker!==marker(e.id)||!e.description?.split('\n').includes(e.marker)||!e.title||!Number.isFinite(Date.parse(e.start))||Date.parse(e.end)<=Date.parse(e.start))throw Error('Invalid workout proposal.');
  const matches=old.filter(r=>matching(r,e));
  if(matches.length>1)throw Error('Multiple events match a workout. Resolve duplicates in Google Calendar first.');
  if(!matches.length&&e.preparedICS)throw Error('An ICS was previously prepared for this workout. Verify the existing Google event manually before creating anything.');
  if(!matches.length&&e.priorEventId)throw Error('Previously linked Google event is missing. Review it manually before publishing.');
  if(matches.length){const r=safeExisting(matches[0],e);if(e.priorEventId&&e.priorEventId!==r.id)throw Error('Existing event ID changed. Review manually.');
   return {event:e,operation:equivalent(r,e)?'verify':'update',eventId:r.id,etag:r.etag};}
  return {event:e,operation:'create',eventId:managedId(e.id)};
 });
 return {targetId:target.id,operations};
}
export async function executePublishing(api,prepared,{check=()=>{},onVerified=()=>{},now=()=>Date.now()}={}){
 // Stop at first failure, preserve previously verified receipts. Never retry an
 // uncertain write and never delete any event.
 const verified=[];
 for(const op of prepared.operations){
  try{
   await check(op.event,prepared.targetId);
   const e=op.event,path=eventPath(prepared.targetId),item=path+'/'+encodeURIComponent(op.eventId);
   const body={summary:e.title,description:e.description,start:{dateTime:e.start,timeZone:ZONE},end:{dateTime:e.end,timeZone:ZONE},visibility:'private',transparency:'opaque'};
   if(op.operation==='create')await api(path,{method:'POST',query:{sendUpdates:'none'},body:{...body,id:op.eventId}});
   else if(op.operation==='update')await api(item,{method:'PATCH',query:{sendUpdates:'none'},body,etag:op.etag});
   const raw=await api(item,{query:{fields:eventFields}});safeExisting(raw,e);
   if(raw.id!==op.eventId||!equivalent(raw,e))throw Error('Google read-back differed. Review the event manually.');
   const receipt={id:e.id,marker:e.marker,eventId:raw.id,start:e.start,end:e.end,fingerprint:e.fingerprint,verifiedAt:iso(now()),status:'verified'};
   await onVerified(receipt);verified.push(receipt);
  }catch(e){return {verified,error:e.message||'Publishing interrupted. Review Google Calendar before retrying.'};}
 }
 return {verified,error:null};
}
