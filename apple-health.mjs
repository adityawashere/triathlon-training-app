// A bounded, local Apple Health XML import; no ZIP extraction, external requests,
// or HealthKit credentials. Other health records/routes are never persisted.
import {dayAdd,localDay} from './planner.mjs?v=0621';
import {METRICS,parseRecoveryImport} from './recovery.mjs?v=0621';
const types={
 HKQuantityTypeIdentifierHeartRateVariabilitySDNN:'hrv',
 HKQuantityTypeIdentifierRestingHeartRate:'rhr',
 HKQuantityTypeIdentifierRespiratoryRate:'respiratory',
 HKCategoryTypeIdentifierSleepAnalysis:'sleep'
};
const asleep=new Set(['HKCategoryValueSleepAnalysisAsleep','HKCategoryValueSleepAnalysisAsleepUnspecified','HKCategoryValueSleepAnalysisAsleepCore','HKCategoryValueSleepAnalysisAsleepDeep','HKCategoryValueSleepAnalysisAsleepREM']);
const awake='HKCategoryValueSleepAnalysisAwake';
const hour=d=>Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'}).format(d));
function timestamp(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} [+-]\d{4}$/.test(s))return null;
 const d=new Date(s.replace(' ','T').replace(/ ([+-]\d{2})(\d{2})$/,'$1:$2'));
 return Number.isFinite(d.valueOf())?d:null;
}
function median(values){const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length%2?a[i]:(a[i-1]+a[i])/2;}
function union(intervals){
 const a=[...intervals].sort((x,y)=>x[0]-y[0]),out=[];
 for(const x of a){const last=out.at(-1);if(last&&x[0]<=last[1])last[1]=Math.max(last[1],x[1]);else out.push([...x]);}
 return out;
}
function sleepHours(sleep,awake){
 const a=union(awake),s=union(sleep);let total=0;
 for(const [start,end] of s){total+=end-start;for(const [as,ae] of a)total-=Math.max(0,Math.min(end,ae)-Math.max(start,as));}
 return total/3_600_000;
}
// Assign overnight intervals that end in the evening to the next wake date.
// Evening naps may be included; stages/awake are not a clinical sleep measure.
function sleepDay(d){const date=localDay(d);return hour(d)>=18?dayAdd(date,1):date;}
export const XML_LIMIT=20*1024*1024;
export function extractAppleHealth(xml,today=localDay(),days=90){
 if(typeof xml!=='string'||xml.length>XML_LIMIT||!Number.isInteger(days)||days<1||days>365)throw Error('Apple Health XML is too large or the date range is unsupported.');
 // Apple exports may have an internal DTD, but external definitions/entities
 // are unnecessary and refused. Never resolve external resources.
 if(/<!ENTITY\b|<!DOCTYPE[^>]*(?:SYSTEM|PUBLIC)\s+["']/i.test(xml))throw Error('Unsupported external XML declaration.');
 if(typeof DOMParser==='undefined')throw Error('Apple Health XML extraction requires a browser.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.documentElement?.localName!=='HealthData'||doc.getElementsByTagName('parsererror').length)throw Error('Invalid Apple Health XML. Unzip the official export and choose export.xml.');
 const start=dayAdd(today,1-days),groups=new Map();let ignored=0,scanned=0;
 for(const r of doc.getElementsByTagName('Record')){
  const k=types[r.getAttribute('type')];if(!k)continue;
  const begins=timestamp(r.getAttribute('startDate')),ends=timestamp(r.getAttribute('endDate'));
  if(!begins||!ends||ends<begins){ignored++;continue;}
  const d=k==='sleep'?sleepDay(ends):localDay(begins);
  if(d<start||d>today)continue;
  if(k==='hrv'&&(hour(begins)<4||hour(begins)>=10))continue;
  const name=r.getAttribute('sourceName')?.trim();if(!name){ignored++;continue;}
  const label=('Apple Health XML · '+name+' · '+(k==='hrv'?'04–10h NY median':k==='sleep'?'asleep union, wake day':'daily median')).slice(0,160);
  let value,kind;
  if(k==='sleep'){
   const v=r.getAttribute('value');if(!asleep.has(v)&&v!==awake)continue;
   if(ends-begins<=0||ends-begins>24*3600000){ignored++;continue;}
   kind=v===awake?'awake':'asleep';value=[begins.valueOf(),ends.valueOf()];
  }else{
   const expected=k==='hrv'?'ms':'count/min';
   const raw=r.getAttribute('value');
   value=raw?.trim()?Number(raw):NaN;
   if(r.getAttribute('unit')!==expected||!Number.isFinite(value)||value<METRICS[k].min||value>METRICS[k].max){ignored++;continue;}
  }
  const key=JSON.stringify([k,label]);
  if(!groups.has(key))groups.set(key,{key,metric:k,source:label,days:new Map()});
  const g=groups.get(key);
  if(!g.days.has(d))g.days.set(d,k==='sleep'?{asleep:[],awake:[]}:[]);
  if(k==='sleep')g.days.get(d)[kind].push(value);else g.days.get(d).push(value);
  scanned++;
 }
 const options=[];
 for(const g of groups.values()){
  const values=[];
  for(const [date,a] of g.days){
   if(g.metric==='sleep'&&!a.asleep.length)continue;
   const v=g.metric==='sleep'?sleepHours(a.asleep,a.awake):median(a);
   if(!Number.isFinite(v)||v<METRICS[g.metric].min||v>METRICS[g.metric].max){ignored++;continue;}
   values.push({date,value:Math.round(v*100)/100});
  }
  if(values.length)options.push({key:g.key,metric:g.metric,source:g.source,values:values.sort((a,b)=>a.date.localeCompare(b.date))});
 }
 if(!options.length)throw Error('No supported recovery measurements found in this date range.');
 return {options,scanned,ignored,start,end:today};
}
export function selectAppleHealth(parsed,keys,today=localDay()){
 const selected=parsed.options.filter(o=>keys.includes(o.key)),metrics=new Set(),byDate=new Map();
 for(const group of selected){
  if(metrics.has(group.metric))throw Error('Choose only one source per metric.');
  metrics.add(group.metric);
  for(const v of group.values){if(!byDate.has(v.date))byDate.set(v.date,{date:v.date,measurements:{}});
   byDate.get(v.date).measurements[group.metric]={value:v.value,unit:METRICS[group.metric].unit,source:group.source};
  }
 }
 return parseRecoveryImport(JSON.stringify({type:'triathlon-recovery',version:1,days:[...byDate.values()]}),today);
}
