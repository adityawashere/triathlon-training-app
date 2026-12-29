import {googleForeground} from './google-calendar-ui.mjs?v=080';
import {initCalendar,renderCalendar} from './calendar-ui.mjs?v=080';
import {initRecovery,renderRecovery} from './recovery-ui.mjs?v=080';
import {initPlanner,renderPlanner,openWorkout} from './planner-ui.mjs?v=080';
import {fullBackup} from './restore.mjs?v=080';
import {loadPlan,loadProfile,saveProfile,replaceLocalState,loadRecovery,loadCalendar,loadNutrition} from './storage.mjs?v=080';
import {updateProfile} from './training-tools.mjs?v=080';
import {saveHistory,readHistory,weekly} from './history.mjs?v=080';
import { LIMIT, printable, clock } from './metrics.mjs?v=080';
import {initNutrition,renderNutrition,renderNutritionToday} from './nutrition-ui.mjs?v=080';
const $=id=>document.getElementById(id);
if(document.documentElement.dataset.release!=='080')throw Error('App shell and script release mismatch. Reopen the app online without clearing data.');
const appearance=$('appearance');function setAppearance(value){const theme=value==='light'?'light':'dark';document.documentElement.dataset.theme=theme;appearance.value=theme;const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=theme==='light'?'#f4f7f3':'#101211';}try{setAppearance(localStorage.getItem('triathlon-appearance'));}catch{setAppearance('dark');}appearance.onchange=()=>{setAppearance(appearance.value);try{localStorage.setItem('triathlon-appearance',appearance.value);}catch{ $('restoreStatus').textContent='Appearance could not be saved on this device.'; }};
const files=$('files'), status=$('status'), units=$('units');
let data=[], busy=false, worker, sequence=0;
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const isTime=t=>/^\d+:\d{2}:\d{2}$/.test(t);
function parse(t, time) {
  t=t.trim();
  if(!time) return /^\d+(?:[.,]\d+)?$/.test(t)?Number(t.replace(',','.')):NaN;
  if(!/^\d+(?::[0-5]\d){1,2}$/.test(t))return NaN;
  return t.split(':').reduce((a,b)=>a*60+Number(b),0);
}
function compare(entries) {
  const usable=entries.filter(([,v])=>v!=='—');
  if(!usable.length) return null;
  const d=el('details',null,'compare');d.append(el('summary','Compare with the original app'));
  const box=el('div',null,'flex');
  const select=el('select'), a=el('label','Metric'), b=el('label','Original app value'), input=el('input'), out=el('p',null,'delta');out.setAttribute('aria-live','polite');
  usable.forEach(([k,v],i)=>{const o=el('option',k);o.value=i;select.append(o);});
  a.append(select);b.append(input);box.append(a,b);d.append(box,out);
  const update=()=>{
    const [,v]=usable[Number(select.value)];const time=isTime(v), unit=time?'':v.split(' ').slice(1).join(' ');
    input.placeholder=time?'e.g. 42:15':unit?'Enter '+unit:'Enter number';
    input.inputMode=time?'text':'decimal';
    if(!input.value.trim()){out.textContent='Imported: '+v;return;}
    const mine=parse(v.split(' ')[0],time), original=parse(input.value,time);
    if(!Number.isFinite(mine)||!Number.isFinite(original)){out.textContent=time?'Use mm:ss or h:mm:ss.':'Enter only the number, in '+(unit||'the displayed units')+'.';return;}
    const diff=mine-original, abs=Math.abs(diff);
    out.textContent=abs<1e-8?'Matches at the displayed precision.':'Imported is '+(time?clock(abs):Number(abs.toFixed(2))+(unit?' '+unit:''))+(diff>0?' higher':' lower')+'.';
  };
  select.addEventListener('change',()=>{input.value='';update()});input.addEventListener('input',update);update();return d;
}
function render(){
  $('resultarea').hidden=!data.length;
  const root=$('results');root.replaceChildren();
  const us=units.value==='us';
  for(const row of data){
    const card=el('article',null,'activity'); const head=el('div',null,'activityhead');const title=el('h3',row.name);head.append(title);
    if(row.error){card.append(head,el('p',row.error,'error'));root.append(card);continue;}
    const a=row.activity;
    head.append(el('span',row.sample?'Sample':a.sport==='cycling'?'Cycling':'Swimming',row.sample?'badge demo':'badge'));
    card.append(head);
    if(a.date) card.append(el('p',new Date(a.date).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}),'date'));
    const nums=el('dl',null,'metrics');const entries=printable(a,us);
    for(const [k,v] of entries){const m=el('div',null,'measurement');m.append(el('dt',k),el('dd',v));nums.append(m);}
    card.append(nums,el('p',a.sport==='cycling'?a.records+' FIT samples read.':a.lengths+' length records · '+a.laps+' lap records.','fine'));
    const c=compare(entries); if(c) card.append(c);root.append(card);
  }
}
function setBusy(v){busy=v;$('choose').disabled=v;$('demo').disabled=v;}
function work(items,sample,stamp){
  if(!items.length){setBusy(false);render();return;}
  worker?.terminate();
  try {
    worker=new Worker('./worker.js?v=080');
    const finish=()=>{worker?.terminate();worker=undefined;setBusy(false);render();};
    worker.onmessage=async e=>{
      if(stamp!==sequence)return;
      const initial=data.length;
      data.push(...e.data.map(r=>({...r,sample})));
      const n=data.slice(initial).filter(r=>r.activity).length;
      status.textContent=n+' workout'+(n===1?'':'s')+' opened. '+(data.slice(initial).some(r=>r.error)?'See the file messages below.':'No files were uploaded.');
      if(!sample){try{const r=await saveHistory(data.slice(initial));status.textContent+=` Saved ${r.saved}; duplicates ${r.duplicates}; missing identity ${r.skipped}.`;await refreshHistory();}catch{status.textContent+=' Local storage failed; keep your original files.';}}
      if(stamp===sequence)finish();
    };
    worker.onerror=()=>{if(stamp!==sequence)return;status.textContent='The importer could not finish. Try one file at a time.';finish();};
    worker.postMessage({files:items},items.map(i=>i.buffer));
  } catch {setBusy(false);status.textContent='This browser could not start the importer. Try opening the page in Safari.';render();}
}
$('choose').addEventListener('click',()=>files.click());
files.addEventListener('change',async()=>{
  if(busy)return;
  const sel=[...files.files]; files.value=''; if(!sel.length)return;
  setBusy(true);status.textContent='Reading files on this device…';
  const stamp=++sequence;
  data=data.filter(r=>!r.sample);
  const arr=[];
  for(const f of sel.slice(0,4)){
    if(stamp!==sequence)return;
    try{
      if(f.size<1||f.size>LIMIT)throw Error('Choose a nonempty file up to 12 MB.');
      arr.push({name:f.name,buffer:await f.arrayBuffer()});
    }catch{data.push({name:f.name,error:'Could not read this file. Try a fresh export up to 12 MB.'});}
  }
  if(stamp!==sequence)return;
  if(sel.length>4)data.push({name:'More files selected',error:'Only the first four files were read. Import the rest separately.'});
  if(!arr.length)status.textContent='No workout could be opened.';
  work(arr,false,stamp);
});
$('demo').addEventListener('click',async()=>{
  if(busy)return;setBusy(true);status.textContent='Opening synthetic workouts…';
  const stamp=++sequence;
  data=data.filter(r=>!r.sample);
  try{
    const list=await Promise.all(['sample-wahoo.fit','sample-form.zip'].map(async name=>{const r=await fetch(name);if(!r.ok)throw Error();return {name,buffer:await r.arrayBuffer()};}));
    if(stamp===sequence)work(list,true,stamp);
  }catch{if(stamp===sequence){setBusy(false);status.textContent='Sample files could not be loaded. Your own files can still be selected.';}}
});
$('clear').onclick=()=>{++sequence;worker?.terminate();worker=undefined;data=[];files.value='';setBusy(false);status.textContent='Session cleared.';render();$('choose').focus();};
units.onchange=render;

async function refreshHistory(){
  const root=$('history');root.replaceChildren();
  try{const rows=await readHistory();root.append(el('p',`${rows.length} saved workouts. Weeks start Monday (New York).`));
  for(const w of weekly(rows)){const card=el('article',null,'activity');card.append(el('h3',w.week));for(const sport of ['cycling','swimming','running','strength']){const s=w[sport];card.append(el('p',`${sport}: ${s.count} workouts · ${clock(s.seconds)} timer time · ${units.value==='us'?(['cycling','running'].includes(sport)?(s.meters/1609.344).toFixed(2)+' mi':Math.round(s.meters/.9144)+' yd'):(s.meters/1000).toFixed(2)+' km'}`));}root.append(card);}
  $('todaySummary').textContent=`${rows.length} saved workouts · ${clock(rows.reduce((n,r)=>n+r.activity.moving,0))} total timer time.`;
  await renderPlanner(rows);renderNutritionToday();
  for(const row of rows.sort((a,b)=>b.activity.date.localeCompare(a.activity.date))){if($('filter').value!=='all'&&$('filter').value!==row.activity.sport)continue;const d=el('details',null,'activity');d.append(el('summary',`${row.activity.date.slice(0,10)} · ${row.activity.sport} · ${row.name}`));for(const [k,v] of printable(row.activity,units.value==='us'))d.append(el('p',`${k}: ${v}`));root.append(d);}
  }catch{root.append(el('p','Local history unavailable. Keep original files.'));}
}
units.addEventListener('change',refreshHistory);initPlanner(refreshHistory,syncProfile);initRecovery(renderPlanner);initCalendar(renderPlanner,openWorkout);initNutrition();refreshHistory();
$('backup').onclick=async()=>{try{const rows=await readHistory();const url=URL.createObjectURL(new Blob([JSON.stringify({version:5,workouts:rows,profile:loadProfile(),plan:loadPlan(),recovery:loadRecovery(),calendar:loadCalendar(),nutrition:loadNutrition(),appearance:appearance.value},null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='70.3-full-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){$('restoreStatus').textContent='Backup failed: '+e.message;}};

const tabs=[...document.querySelectorAll('nav [data-tab]')].map(b=>b.dataset.tab).filter(id=>$(id));
function showTab(t){if(!tabs.includes(t))return;for(const id of tabs)$(id).hidden=id!==t;for(const b of document.querySelectorAll('nav [data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===t));}
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{showTab(b.dataset.tab);if(b.dataset.tab==='recovery')renderRecovery();if(b.dataset.tab==='calendar'){renderCalendar();googleForeground();}if(b.dataset.tab==='nutrition')renderNutrition({refreshForm:true});if(b.dataset.tab==='today')renderNutritionToday();};showTab('today');
$('filter').onchange=refreshHistory;
$('restore').onclick=()=>$('restoreFile').click();
$('restoreFile').onchange=async()=>{
 const f=$('restoreFile').files[0];$('restoreFile').value='';if(!f)return;
 try{
  if(f.size>25*1024*1024)throw Error('Backup too large.');
  const b=fullBackup(await f.text());
  const replace=b.plan!==undefined&&confirm('Restore profile, training plan, recovery, calendar data, nutrition and appearance (when included) from backup? This replaces those current records. Older backups leave newer recovery/calendar/nutrition data intact. Cancel to restore workouts only.');
  const r=await saveHistory(b.workouts);let appearanceWarning='';
  if(replace){try{replaceLocalState(b.profile,b.plan,b.recovery,b.calendar,b.nutrition);}catch(e){$('restoreStatus').textContent='Workouts merged: '+r.saved+' new; profile/plan restore failed: '+e.message;await refreshHistory();return;}if(b.appearance){try{localStorage.setItem('triathlon-appearance',b.appearance);setAppearance(b.appearance);}catch{appearanceWarning=' Appearance could not be restored; use Settings to try again.';}}syncProfile();renderRecovery({refreshForm:true});renderCalendar({refreshForm:true});renderNutrition({refreshForm:true});}
  $('restoreStatus').textContent=`Restored ${r.saved}; duplicates ${r.duplicates}.`+appearanceWarning;await refreshHistory();
 }catch(e){$('restoreStatus').textContent='Restore failed: '+e.message;}
};
function syncProfile(){
 try{const p=loadProfile();for(const e of $('profile').elements)if(e.name)e.value=p[e.name]??'';}
 catch(e){$('profileStatus').textContent=e.message;}
}
syncProfile();
$('profile').onsubmit=async e=>{
 e.preventDefault();
 try{const p=updateProfile(loadProfile(),Object.fromEntries(new FormData(e.target)));saveProfile(p);$('profileStatus').textContent='Saved on this device.';await renderPlanner();}
 catch(err){$('profileStatus').textContent='Could not save profile: '+err.message;}
};
$('appBootStatus').hidden=true;
if('serviceWorker' in navigator){
 let current=navigator.serviceWorker.controller,lastCheck=0;
 navigator.serviceWorker.addEventListener('controllerchange',()=>{
  const next=navigator.serviceWorker.controller;
  if(current&&next&&current!==next)$('appUpdateStatus').hidden=false;
  current=next;
 });
 $('reloadApp').onclick=()=>location.reload();
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
  const check=()=>{if(!document.hidden&&navigator.onLine&&Date.now()-lastCheck>60000){lastCheck=Date.now();reg.update().catch(()=>{});}};
  check();document.addEventListener('visibilitychange',check);
 }).catch(()=>{});
}

