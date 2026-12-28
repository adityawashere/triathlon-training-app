import {personalDefaults,cleanLogistics,isRecoveryDay,dayRules,retrieveForecast} from './logistics.mjs?v=0621';
import {loadCalendar,saveCalendar,loadPlan} from './storage.mjs?v=0621';
import {localTime,localDate,timeLabel,timeMinute,monday} from './calendar.mjs?v=0621';
import {dayAdd} from './planner.mjs?v=0621';
const $=id=>document.getElementById(id);
const el=(tag,t,cls)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cls)e.className=cls;return e;};
const btn=(t,f,cls)=>{const e=el('button',t,cls);e.type='button';e.onclick=f;return e;};
const lab=(t,e)=>{const l=el('label',t);l.append(e);return l;};
const inp=(name,type,value)=>{const n=el('input');n.name=name;n.type=type;n.value=value??'';return n;};
const select=(name,values,value)=>{const s=el('select');s.name=name;for(const [k,t] of values){const o=el('option',t);o.value=k;s.append(o);}s.value=value;return s;};
const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const time=v=>v===null?'':timeLabel(Math.min(v,1439));
const readTime=(f,k,optional=false)=>optional&&!f[k].value?null:timeMinute(f[k].value);
const pretty=t=>localTime(t);
function controls(r,prefix=''){
 const root=el('div',undefined,'personal-fields');
 for(const [k,t,optional] of [['wake','Earliest wake',false],['wakeLatest','Latest preferred wake (optional)',true],['preferred','Preferred showered/changed by',false],['deadline','Hard showered/changed deadline',false],['gymOpen','Gym opens',false],['gymClose','Gym closes (estimated; confirm)',false],['eveningStart','Evening fallback starts (optional)',true],['eveningEnd','Evening fallback ends (optional)',true]]){
  const n=inp(prefix+k,'time',time(r[k]));n.required=!optional;root.append(lab(t,n));
 }
 return root;
}
function readDay(f,prefix=''){const out={};for(const k of ['wake','wakeLatest','preferred','deadline','gymOpen','gymClose','eveningStart','eveningEnd'])out[k]=readTime(f,prefix+k,['wakeLatest','eveningStart','eveningEnd'].includes(k));return out;}
function save(p,after,message){const c=loadCalendar();saveCalendar({...c,logistics:cleanLogistics(p)});after();$('personalStatus').textContent=message;}
function submit(form,fn){const b=el('button','Save changes','primary');b.type='submit';form.append(b);form.onsubmit=e=>{e.preventDefault();try{fn(e.target.elements);}catch(err){$('personalStatus').textContent=err.message;}};}
function details(title){const d=el('details');d.append(el('summary',title));return d;}
export function routineText(r){
 if(!r)return '';
 const out=[];
 if(r.bedtime!==null)out.push('Sleep target: '+localDate(r.bedtime)+' '+pretty(r.bedtime)+' · wake '+pretty(r.wake));
 if(r.prep!==r.wake&&r.period==='morning')out.push('Prepare '+pretty(r.prep));
 out.push('Leave / set up '+pretty(r.depart));
 if(r.arriveGym!==null)out.push('Gym arrival '+pretty(r.arriveGym));
 for(const s of r.steps)out.push(pretty(s.start)+'–'+pretty(s.end)+' '+s.label+' (incl. cooldown)');
 out.push('Showered/changed + buffer '+pretty(r.ready));
 if(r.free>r.ready)out.push('Return travel ends '+pretty(r.free));
 return out.join(' · ');
}
export function showRoutine(r){const b=el('div',undefined,'personal-routine');b.append(el('p',routineText(r),'fine'));for(const w of r.warnings)b.append(el('p',w,'fine'));return b;}
export function recoveryCard(p,date,after,{today=false}={}){
 if(!isRecoveryDay(p,date))return null;
 const box=el('div',undefined,'weekly-progress');box.append(el('h3','Protected recovery day'),el('p','Rest or optional gentle yoga, mobility or stretching. This is not a missed workout.','fine'));
 const saved=p.recovery.find(x=>x.date===date),s=select('activity',[['rest','Full rest'],['yoga','Gentle yoga (10–20 min)'],['mobility','Easy mobility (10–15 min)'],['stretch','Light stretching (10–15 min)']],saved?.activity??'rest');
 box.append(lab('Recovery choice',s),btn(saved?.done?'Update recovery log':'Record recovery / rest',()=>{try{const c=loadCalendar(),l=c.logistics;if(!isRecoveryDay(l,date))throw Error('Recovery day changed.');save({...l,recovery:[...l.recovery.filter(x=>x.date!==date),{date,activity:s.value,done:true}]},after,'Recovery recorded locally.');}catch(e){alert(e.message);}}));
 if(saved?.done)box.append(el('p','Recorded: '+saved.activity,'fine'));return box;
}
export function renderPersonal(c,date,after){
 const root=$('personalPrefsBody');if(!root)return;root.replaceChildren();
 const p=c.logistics??personalDefaults();
 const message=el('p',p.enabled?'Personal logistics active. Legacy windows remain saved but are not used for personal scheduling.':'Personal logistics is optional. Enable to review existing plans using the defaults below.','fine');
 root.append(message);
 root.append(el('p','Weekdays: earliest 4:45; finish by 7:00 (Thu 6:50, Fri preferred 7:15 / hard 7:20). Weekend wake 7:00–7:30. Gym opens 5:30; 10 min travel each way. Thursday recovery day. Edit every value below.','fine'));
 const mode=btn(p.enabled?'Disable personal logistics':'Use personal defaults',()=>{
  try{if(!confirm(p.enabled?'Return to legacy training windows? Personal settings and saved workouts remain.':'Enable personal logistics? Current workouts and saved times remain intact. Review flagged conflicts before publishing.'))return;
  save({...p,enabled:!p.enabled},after,p.enabled?'Personal logistics disabled.':'Personal logistics enabled. Existing times preserved.');}catch(e){$('personalStatus').textContent=e.message;}
 },'primary');root.append(mode);
 const settings=details('Edit recurring rules and buffers'),form=el('form',undefined,'stacked');
 for(const d of [1,2,3,4,5,6,0]){const row=details(days[d]);row.append(controls(p.days.find(r=>r.day===d),'d'+d+'-'));form.append(row);}
 const nums=el('div',undefined,'personal-fields');
 for(const [k,t] of [['wakePrep','Wake / preparation (min)'],['homeSetup','Home/outdoor setup (min)'],['gymSetup','Gym setup/change (min)'],['travel','One-way gym travel (min)'],['shower','Shower/change (min)'],['buffer','Extra buffer (min)'],['gymTransition','Shared gym transition (min)'],['sleepMinutes','Sleep target (min)']]){
  const n=inp(k,'number',p[k]);n.min=k==='sleepMinutes'?360:0;n.max=k==='sleepMinutes'?720:90;n.required=true;nums.append(lab(t,n));
 }
 form.append(nums,lab('Protected weekly recovery day',select('restDay',days.map((t,i)=>[String(i),t]),String(p.restDay))));
 form.append(el('p','Gym closing and weekend finish are editable estimates. Deadline is showered and changed at workout location; gym return travel must also avoid calendar commitments. Evening windows are blank until you enter one.','fine'));
 submit(form,f=>{if(!confirm('Save recurring rules? Existing times are not moved.'))return;const next={...p,days:Array.from({length:7},(_,d)=>({day:d,...readDay(f,'d'+d+'-')})),restDay:Number(f.restDay.value)};for(const k of ['wakePrep','homeSetup','gymSetup','travel','shower','buffer','gymTransition','sleepMinutes'])next[k]=Number(f[k].value);save(next,after,'Personal rules saved.');});settings.append(form);root.append(settings);
 if(!p.enabled)return;
 const exception=details('Override '+date),f=el('form',undefined,'stacked');f.append(controls(dayRules(p,date)));
 submit(f,fields=>save({...p,overrides:[...p.overrides.filter(x=>x.date!==date),{date,...readDay(fields)}]},after,'Date-specific rules saved.'));exception.append(f);
 if(p.overrides.some(x=>x.date===date))exception.append(btn('Remove date override',()=>save({...p,overrides:p.overrides.filter(x=>x.date!==date)},after,'Default rules restored.')));
 const week=monday(date),move=select('restMove',Array.from({length:7},(_,i)=>{const d=dayAdd(week,i);return [d,days[new Date(d+'T12:00:00Z').getUTCDay()]+' '+d];}),p.restMoves.find(x=>x.week===week)?.date??dayAdd(week,(p.restDay+6)%7));
 exception.append(lab('Recovery day this week',move),btn('Move protected recovery day',()=>{try{if(!confirm('Protect '+move.value+' instead this week? Any workouts already on that date need review; none will be moved automatically.'))return;save({...p,restMoves:[...p.restMoves.filter(x=>x.week!==week),{week,date:move.value}]},after,'Recovery day updated.');}catch(e){$('personalStatus').textContent=e.message;}}));
 const locked=p.dayLocks.includes(date);
 exception.append(btn(locked?'Unlock selected date':'Lock selected date',()=>save({...p,dayLocks:locked?p.dayLocks.filter(x=>x!==date):[...p.dayLocks,date]},after,locked?'Date unlocked.':'Date locked: proposals cannot move workouts into or out of this date.')));
 root.append(exception);
 const weather=details('Outdoor running weather'),wf=el('form',undefined,'stacked');
 wf.append(el('p','Optional and off by default. Send coarse city coordinates only to Open-Meteo; no health, workout or calendar data. No GPS. Forecasts older than six hours are treated as unknown. Check paths and visibility yourself.','fine'));
 const enabled=inp('enabled','checkbox','');enabled.checked=p.weather.enabled;
 const lat=inp('lat','number',p.weather.lat),lon=inp('lon','number',p.weather.lon);lat.step=lon.step='0.01';lat.min=-90;lat.max=90;lon.min=-180;lon.max=180;
 wf.append(lab('Enable forecast requests',enabled),btn('Use generic New York City weather point',()=>{lat.value='40.71';lon.value='-74.01';}),lab('Coarse latitude',lat),lab('Coarse longitude',lon));
 submit(wf,f=>{const latitude=f.lat.value===''?null:Math.round(Number(f.lat.value)*100)/100,longitude=f.lon.value===''?null:Math.round(Number(f.lon.value)*100)/100,keep=f.enabled.checked&&latitude===p.weather.lat&&longitude===p.weather.lon;save({...p,weather:{enabled:f.enabled.checked,lat:latitude,lon:longitude,forecast:keep?p.weather.forecast:null}},after,'Weather preferences saved.');});
 const refreshButton=btn('Refresh weather forecast',async()=>{refreshButton.disabled=true;$('personalStatus').textContent='Refreshing forecast…';try{
  const latest=loadCalendar().logistics;if(!latest?.weather.enabled)throw Error('Enable weather first.');
  const forecast=await retrieveForecast(latest),fresh=loadCalendar().logistics;
  if(!fresh?.weather.enabled||fresh.weather.lat!==latest.weather.lat||fresh.weather.lon!==latest.weather.lon)throw Error('Weather settings changed; refresh again.');
  save({...fresh,weather:{...fresh.weather,forecast}},after,'Forecast refreshed. Review any affected outdoor workouts.');
 }catch(e){$('personalStatus').textContent=e.message;}finally{refreshButton.disabled=false;}});
 weather.append(wf,refreshButton,el('p',p.weather.forecast?'Last forecast: '+new Date(p.weather.forecast.fetchedAt).toLocaleString():'No cached forecast. Outdoor runs conditional; treadmill preferred if forecast unknown.','fine'));
 weather.append(el('p','Weather data: Open-Meteo.com (CC BY 4.0); noncommercial use.','fine'));root.append(weather);
}
export function lockWorkout(c,s,after){
 if(!c.logistics?.enabled)return null;
 const p=c.logistics,locked=p.locks.includes(s.id);
 return btn(locked?'Unlock workout':'Lock workout',()=>{try{const fresh=loadCalendar().logistics;if(!fresh?.enabled)throw Error('Personal logistics disabled.');save({...fresh,locks:locked?fresh.locks.filter(x=>x!==s.id):[...fresh.locks,s.id]},after,locked?'Workout unlocked.':'Workout locked.');}catch(err){alert(err.message);}});
}
