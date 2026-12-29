// Personal scheduling defaults. No GPS, credentials, or personal calendar details.
const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const id=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}-\d+-\d+$/.test(x)&&date(x.slice(0,10));
const day=d=>new Date(d+'T12:00:00Z').getUTCDay();
const add=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
const monday=d=>add(d,-((day(d)+6)%7));
export const personalDefaults=()=>({version:1,enabled:false,wakePrep:15,homeSetup:5,gymSetup:10,travel:10,shower:15,buffer:5,gymTransition:5,sleepMinutes:480,restDay:4,days:Array.from({length:7},(_,d)=>({day:d,wake:d===0||d===6?420:285,wakeLatest:d===0||d===6?450:null,preferred:d===0||d===6?1080:d===4?410:d===5?435:420,deadline:d===0||d===6?1080:d===4?410:d===5?440:420,gymOpen:330,gymClose:1260,eveningStart:null,eveningEnd:null})),overrides:[],restMoves:[],locks:[],dayLocks:[],recovery:[],weather:{enabled:false,lat:null,lon:null,forecast:null}});
const range=(n,min,max,label)=>{if(!int(n,min,max))throw Error('Invalid '+label+'.');return n;};
function cleanDay(x,override=false){
 if(!obj(x))throw Error('Invalid scheduling day.');
 const r={...(override?{date:x.date}:{day:range(x.day,0,6,'weekday')}),wake:range(x.wake,0,1439,'earliest wake'),wakeLatest:x.wakeLatest==null?null:range(x.wakeLatest,0,1439,'latest preferred wake'),preferred:range(x.preferred,1,1440,'preferred finish'),deadline:range(x.deadline,1,1440,'deadline'),gymOpen:range(x.gymOpen,0,1439,'gym opening'),gymClose:range(x.gymClose,1,1440,'gym closing'),eveningStart:x.eveningStart===null?null:range(x.eveningStart,0,1439,'evening start'),eveningEnd:x.eveningEnd===null?null:range(x.eveningEnd,1,1440,'evening end')};
 if(override&&!date(r.date)||r.wake>=r.preferred||r.wakeLatest!==null&&(r.wakeLatest<r.wake||r.wakeLatest>=r.preferred)||r.preferred>r.deadline||r.gymOpen>=r.gymClose||(r.eveningStart===null)!==(r.eveningEnd===null)||r.eveningStart!==null&&(r.eveningStart<r.deadline||r.eveningEnd<=r.eveningStart))throw Error('Check the order of wake, finish, gym and fallback times.');
 return r;
}
function unique(a,key,max,fn){if(!Array.isArray(a)||a.length>max)throw Error('Invalid scheduling list.');const rows=a.map(fn);if(new Set(rows.map(key)).size!==rows.length)throw Error('Duplicate scheduling entry.');return rows;}
function cleanForecast(x){
 if(x===null)return null;
 if(!obj(x)||!Number.isFinite(x.fetchedAt)||!Array.isArray(x.hours)||!x.hours.length||x.hours.length>384)throw Error('Invalid forecast.');
 const hours=unique(x.hours,a=>a.time,384,a=>{
  if(!obj(a)||!Number.isSafeInteger(a.time)||a.time%3600000||!Number.isFinite(a.temp)||a.temp< -150||a.temp>160||!int(a.code,0,99)||!Number.isFinite(a.gust)||a.gust<0||a.gust>300)throw Error('Incomplete forecast hour.');
  return {time:a.time,temp:a.temp,code:a.code,gust:a.gust};
 }).sort((a,b)=>a.time-b.time);
 return {fetchedAt:x.fetchedAt,hours};
}
export function cleanLogistics(p){
 if(!obj(p)||p.version!==1||typeof p.enabled!=='boolean'||!obj(p.weather)||typeof p.weather.enabled!=='boolean')throw Error('Invalid personal logistics.');
 const days=unique(p.days,x=>x.day,7,x=>cleanDay(x));if(days.length!==7)throw Error('Set all seven days.');
 const coord=(n,max)=>n===null?null:typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=max?Math.round(n*100)/100:(()=>{throw Error('Invalid coarse weather coordinates.');})();
 const lat=coord(p.weather.lat,90),lon=coord(p.weather.lon,180);
 if(p.weather.enabled&&(lat===null||lon===null))throw Error('Set coarse city coordinates before enabling weather.');
 return {version:1,enabled:p.enabled,...Object.fromEntries(['wakePrep','homeSetup','gymSetup','travel','shower','buffer','gymTransition'].map(k=>[k,range(p[k],0,90,k)])),sleepMinutes:range(p.sleepMinutes,360,720,'sleep goal'),restDay:range(p.restDay,0,6,'recovery weekday'),days,
 overrides:unique(p.overrides,x=>x.date,366,x=>cleanDay(x,true)),
 restMoves:unique(p.restMoves,x=>x.week,100,x=>{if(!date(x.week)||day(x.week)!==1||!date(x.date)||monday(x.date)!==x.week)throw Error('Recovery day must stay in the same week.');return {week:x.week,date:x.date};}),
 locks:unique(p.locks,x=>x,1200,x=>{if(!id(x))throw Error('Invalid locked workout.');return x;}),
 dayLocks:unique(p.dayLocks,x=>x,366,x=>{if(!date(x))throw Error('Invalid locked date.');return x;}),
 recovery:unique(p.recovery,x=>x.date,366,x=>{if(!date(x.date)||!['rest','yoga','mobility','stretch'].includes(x.activity)||typeof x.done!=='boolean')throw Error('Invalid recovery activity.');return {date:x.date,activity:x.activity,done:x.done};}),
 weather:{enabled:p.weather.enabled,lat,lon,forecast:cleanForecast(p.weather.forecast)}};
}
export const isRecoveryDay=(p,d)=>!!p?.enabled&&(p.restMoves.find(x=>x.week===monday(d))?.date??add(monday(d),(p.restDay+6)%7))===d;
export const dayRules=(p,d)=>p.overrides.find(x=>x.date===d)||p.days.find(x=>x.day===day(d));
export const modesFor=s=>s.sport==='cycling'?['home']:s.sport==='running'?['outdoors','gym']:['gym'];
export function cleanMode(a){if(!['home','gym','outdoors'].includes(a.location)||!Array.isArray(a.routine)||a.routine.length<1||a.routine.length>2||!a.routine.every(id)||new Set(a.routine).size!==a.routine.length||!a.routine.includes(a.id))throw Error('Invalid personal workout routine.');return {location:a.location,routine:a.routine};}
export function weatherFor(p,start,end,now){
 const f=p.weather.forecast;
 if(!p.weather.enabled||!f||f.fetchedAt>now+300000||now-f.fetchedAt>6*3600000)return {state:'unknown',reason:'Outdoor forecast missing or stale; treadmill is the dependable fallback.'};
 const hours=[];for(let t=Math.floor(start/3600000)*3600000;t<end;t+=3600000){const row=f.hours.find(x=>x.time===t);if(!row)return {state:'unknown',reason:'Forecast does not cover the whole run.'};hours.push(row);}
 // WMO codes: clear/cloudy, light drizzle/rain/snow and slight showers only.
 const safe=new Set([0,1,2,3,51,61,71,80,85]);
 if(hours.some(x=>x.temp<=40||!safe.has(x.code)||x.gust>=30))return {state:'unsafe',reason:'Forecast outside outdoor preference (above 40°F, light precipitation only, gusts below 30 mph).'};
 return {state:'ok',reason:'Forecast meets preferences; confirm actual surfaces, visibility and conditions before running.'};
}
export async function retrieveForecast(p,fetcher=fetch,now=Date.now()){
 if(!p.weather.enabled)throw Error('Enable weather and save coarse city coordinates first.');
 const q=new URLSearchParams({latitude:String(p.weather.lat),longitude:String(p.weather.lon),hourly:'temperature_2m,weather_code,wind_gusts_10m',temperature_unit:'fahrenheit',wind_speed_unit:'mph',timeformat:'unixtime',timezone:'UTC',forecast_days:'10'});
 const res=await fetcher('https://api.open-meteo.com/v1/forecast?'+q,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});if(!res.ok)throw Error('Weather request failed; previous forecast retained.');
 const h=(await res.json()).hourly;if(!h||!Array.isArray(h.time)||h.time.length>384||!['temperature_2m','weather_code','wind_gusts_10m'].every(k=>Array.isArray(h[k])&&h[k].length===h.time.length))throw Error('Invalid forecast response.');
 return cleanForecast({fetchedAt:now,hours:h.time.map((t,i)=>({time:t*1000,temp:h.temperature_2m[i],code:h.weather_code[i],gust:h.wind_gusts_10m[i]}))});
}
// The deadline is showered/changed at workout location; return travel is
// reserved against commitments separately. Time calculations use actual instants.
export function personalRoutine(p,group,d,start,modes,wall,now,brickTransition=5,context=null,manual=false){
 if(!p.enabled||!group.length||group.length!==modes.length||!manual&&isRecoveryDay(p,d))return null;
 const r=dayRules(p,d),M=60000;
 const firstGym=modes[0]==='gym',lastGym=modes.at(-1)==='gym',ids=group.map(x=>x.id),slots=[];
 let t=start,arriveGym=null;const steps=[],warnings=[];
 const exceptions=[];
 const allow=(condition,message)=>{if(condition)return true;if(manual){exceptions.push(message);return true;}return false;};
 const setup=firstGym?p.gymSetup:p.homeSetup,arrival=start-setup*M,depart=arrival-(firstGym?p.travel*M:0),prep=depart-p.wakePrep*M,wake=r.wakeLatest===null?prep:Math.min(prep,wall(d,r.wakeLatest));
 const open=wall(d,r.gymOpen),close=wall(d,r.gymClose);
 if(firstGym){arriveGym=arrival;if(!allow(arrival>=open,'Gym arrival is before saved opening time. Confirm actual opening hours.'))return null;}
 for(let i=0;i<group.length;i++){
  const s=group[i],mode=modes[i];if(!modesFor(s).includes(mode)&&!((manual||context?.travel&&context.access.gymBike)&&s.sport==='cycling'&&mode==='gym'))return null;
  if(i){const prev=modes[i-1];if(prev==='gym'&&mode!=='gym')return null;
   const gap=prev===mode&&mode==='gym'?p.gymTransition:mode==='gym'?p.travel+p.gymSetup+brickTransition:brickTransition;
   if(mode==='gym'&&prev!=='gym'){arriveGym=t+(brickTransition+p.travel)*M;if(!allow(arriveGym>=open,'Gym arrival is before saved opening time. Confirm actual opening hours.'))return null;}
   t+=gap*M;
  }
  const end=t+s.minutes*M;if(mode==='gym'&&!allow(t>=open&&end<=close,'Workout is outside saved gym hours. Confirm actual opening hours.'))return null;
  if(mode==='outdoors'&&context?.travel){warnings.push('Travel outdoor route approved; confirm destination weather and safe conditions yourself. Home forecast is not used.');}
  else if(mode==='outdoors'){const w=weatherFor(p,t,end,now);if(w.state==='unsafe')return null;warnings.push(w.reason);}
  slots.push({id:s.id,date:d,start:new Date(t).toISOString(),minutes:s.minutes,location:mode,routine:ids});steps.push({label:s.sport==='cycling'?(mode==='gym'?'Gym bike':'Bike'):s.sport==='running'?(mode==='gym'?'Treadmill run':'Outdoor run'):s.sport==='swimming'?'Swim':'Strength',start:t,end});
  t=end;
 }
 const ready=t+(p.shower+p.buffer)*M,free=ready+(lastGym?p.travel*M:0);
 if(lastGym&&!allow(ready<=close,'Shower/change finishes after saved gym closing time. Confirm actual opening hours.'))return null;
 const morning=wake>=wall(d,r.wake)&&ready<=wall(d,r.deadline);
 const evening=r.eveningStart!==null&&depart>=wall(d,r.eveningStart)&&ready<=wall(d,r.eveningEnd);
 if(!allow(morning||evening,'Outside saved morning deadline or evening fallback window. Confirm preparation, return travel and sleep.'))return null;
 if(context?.travel&&!manual)warnings.push('Travel facility access approved. Times use New York time and saved setup, travel and gym hours; confirm destination hours and adjust date overrides.');
 return {slots,reserve:[morning?prep:depart,free],wake:morning?wake:null,depart,arriveGym,ready,free,bedtime:morning?wake-p.sleepMinutes*M:null,prep,period:morning?'morning':evening?'evening':'manual',preferred:morning&&ready<=wall(d,r.preferred),steps,warnings,...(manual?{exceptions:[...new Set(exceptions)]}:{})};
}
