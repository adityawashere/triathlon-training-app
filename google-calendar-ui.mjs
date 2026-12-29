// Google Identity Services (GIS) loads ONLY after the user's explicit action.
// Access tokens stay in this module's memory and are never written to disk.
import {SCOPES,clientIdValid,listCalendars,calendarSelection,retrieveReview,createAPI,conservativePartial,preparePublishing,executePublishing,dedicatedTarget} from './google-calendar.mjs?v=080';
import {parseCalendarImport,monday,publication,parseReceipts} from './calendar.mjs?v=080';
import {dayAdd} from './planner.mjs?v=080';
import {loadCalendar,saveCalendar,loadPlan,loadProfile} from './storage.mjs?v=080';
const KEY='triathlon-google-settings-v08', $=id=>document.getElementById(id);
const status=t=>$('googleStatus').textContent=t;
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null')||{}}catch{return {}}};
let token='',expires=0,scopeSet=new Set(),client=null,settings={},rows=[],pending=false,ready=false,seq=0,lastAttempt=0,preview,refresh,getSelected,authTimer;
const access=()=>Date.now()<expires-60000?token:'';
const api=createAPI(access);
const selected=()=>settings.ids??[];
function setControls(){
 const live=!!access();
 $('googleConnected').textContent=live?'Connected for this session':'Not connected. Saved availability remains available offline.';
 $('googleConnect').disabled=!ready||pending;
 $('googleRefresh').disabled=!live||pending||!selected().length;
 $('googleConfirmSelection').disabled=!live||pending;
 $('googleDisconnect').disabled=pending;$('googlePublishPreview').disabled=!live||pending||!scopeSet.has(SCOPES.write)||!selected().length;
}
function forgetSession(){seq++;clearTimeout(authTimer);token='';expires=0;scopeSet=new Set();rows=[];pending=false;client=null;$('googlePublishReview').replaceChildren();$('googleCalendarList').replaceChildren();setControls();}
function readSelection(){
 return [...$('googleCalendarList').querySelectorAll('input:checked:not(:disabled)')].map(x=>x.value);
}
function renderList(){
 const box=$('googleCalendarList');box.replaceChildren();
 const account=rows.find(x=>x.primary)?.id;
 const same=!!account&&account===settings.account;
 for(const r of rows){
  const lab=document.createElement('label');lab.className='cal-check';
  const cb=document.createElement('input');cb.type='checkbox';cb.value=r.id;cb.disabled=r.excluded;cb.checked=!r.excluded&&(same?selected().includes(r.id):r.primary);
  lab.append(cb,document.createTextNode(' '+r.name+(r.excluded?' (excluded)':r.primary?' (primary)':'')));box.append(lab);
 }
 if(same)for(const id of selected().filter(id=>!rows.some(r=>r.id===id))){
  const l=document.createElement('label');l.className='cal-check';const cb=document.createElement('input');cb.type='checkbox';cb.checked=true;cb.value=id;l.append(cb,document.createTextNode(' Previously selected calendar (not accessible)'));box.append(l);
 }
 if(!same){status('Choose your personal/work calendars and save selection. The training calendar is excluded.');}
 else if(rows.some(r=>r.excluded&&selected().includes(r.id)))status('A previously selected calendar is now excluded. Review and save selection.');
 else status('Connected. Review sources or refresh selected 14 days.');
}
function saveSettings(next){localStorage.setItem(KEY,JSON.stringify(next));settings=next;}
function markPartial(previous){
 // Only downgrade the existing snapshot if it still matches the one we checked.
 const fresh=loadCalendar();if(previous&&JSON.stringify(fresh.snapshot)===JSON.stringify(previous)&&fresh.snapshot.coverage==='complete'){saveCalendar({...fresh,snapshot:{...previous,coverage:'partial'}});refresh();}
}
function currentRange(){const start=monday(getSelected());return [start,dayAdd(start,13)];}
async function sync({automatic=false}={}){
 if(pending||!selected().length)return;if(!access()){setControls();if(!automatic)status('Google authorization expired or unavailable. Connect again.');return;}
 if(settings.account!==rows.find(x=>x.primary)?.id){status('Confirm the account and calendar selection before syncing.');return;}
 if(automatic&&(!settings.auto||document.hidden||Date.now()-lastAttempt<5*60*1000||$('calImportReview').children.length||$('calProposal').children.length||$('calPublishReview').children.length||$('googlePublishReview').children.length))return;
 let before;try{before=loadCalendar().snapshot;}catch(e){status(e.message);return;}
 const [first,last]=currentRange(),ids=[...selected()],generation=seq,stamp=Date.now();lastAttempt=stamp;pending=true;setControls();status('Retrieving Google Free/Busy…');
 try{
  // Refresh inventory to detect renamed/excluded and inaccessible calendars.
  const fresh=await listCalendars(api);if(fresh.find(x=>x.primary)?.id!==settings.account)throw Error('Google account changed; reconnect and choose calendars.');
  if(generation!==seq)return;
  const result=await retrieveReview(api,fresh,ids,first,last,{contexts:scopeSet.has(SCOPES.context)});
  if(generation!==seq)return;
  const review=conservativePartial(result.review,before);
  const current=loadCalendar();
  if(JSON.stringify(current.snapshot)!==JSON.stringify(before)||JSON.stringify(currentRange())!==JSON.stringify([first,last]))throw Error('Calendar or selected dates changed while syncing. Refresh again.');
  if(automatic&&result.success===ids.length&&review.coverage==='complete'){
   // Store authoritative busy times only. Travel suggestions always require review.
   const {snapshot,contexts}=parseCalendarImport(JSON.stringify(review));
   if(current.snapshot&&Date.parse(snapshot.generatedAt)<Date.parse(current.snapshot.generatedAt))throw Error('A newer snapshot is already saved.');
   saveCalendar({...current,snapshot});
   refresh();status('Availability refreshed automatically. Review travel suggestions separately.');
   // Avoid interrupting someone elsewhere in the app; leave review in Calendar.
   if(contexts.some(r=>!current.contexts?.some(c=>c.kind===r.kind&&c.start===r.start&&c.end===r.end))||review.contextCoverage==='partial'&&scopeSet.has(SCOPES.context)){
    preview(JSON.stringify(review));status('Availability refreshed. Travel/reminder suggestions require review; no workouts moved.');
   }
  }else{
   if(review.coverage==='partial')markPartial(before);
   if(!result.success&&!review.busy.length){status('No selected calendars returned valid Busy data. Kept previous blocks; coverage is incomplete.');return;}
   preview(JSON.stringify(review));$('calendarBusy').open=true;status('Google returned '+result.success+'/'+result.selected+' calendars. Review and import below. No workouts or Google events changed.');
  }
 }catch(e){if(generation===seq){markPartial(before);status(e.message||'Could not refresh. Prior data retained.');if(e.status===401){forgetSession();status('Google authorization expired. Connect again; saved availability remains.');}}}
 finally{if(generation===seq){pending=false;setControls();}}
}
function loadGIS(){
 if(globalThis.google?.accounts?.oauth2){ready=true;status('Google sign-in ready. Tap Connect to Google.');setControls();return;}
 const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
 script.onload=()=>{ready=!!globalThis.google?.accounts?.oauth2;status(ready?'Google sign-in ready. Tap Connect to Google.':'Google sign-in unavailable. Use manual import.');setControls();};
 script.onerror=()=>{status('Google sign-in could not load. Keep manual import; retry Prepare connection when online.');script.remove();};
 document.head.append(script);
}
function connect(){
 const id=$('googleClientId').value.trim();if(!clientIdValid(id)){status('Enter the Web application OAuth client ID, not a secret.');return;}
 if(!ready){status('Tap Prepare connection first.');return;}
 if(pending)return;
 forgetSession();const generation=seq;pending=true;setControls();
 const wantsContext=$('googleReadContext').checked,wantsWrite=$('googleWrite').checked;
 const required=[SCOPES.list,SCOPES.busy,...(wantsContext?[SCOPES.context]:[]),...(wantsWrite?[SCOPES.write]:[])];
 try{
  client=google.accounts.oauth2.initTokenClient({client_id:id,scope:required.join(' '),include_granted_scopes:false,
   callback:async response=>{
    if(generation!==seq)return;
    clearTimeout(authTimer);
    try{
     if(response.error||!response.access_token||!Number.isFinite(Number(response.expires_in)))throw Error('Google authorization not completed. Retry or use manual import.');
     const scopes=new Set((response.scope??'').split(/\s+/));if(![SCOPES.list,SCOPES.busy].every(s=>scopes.has(s)))throw Error('Calendar list and Free/Busy permissions are required. No data retrieved.');
     token=response.access_token;expires=Date.now()+Number(response.expires_in)*1000;scopeSet=scopes;
     const fetched=await listCalendars(api);if(generation!==seq)return;rows=fetched;
     if(!rows.some(x=>x.primary))throw Error('Primary calendar could not be identified. Review access.');
     const old=settings.clientId===id?settings:{};
     saveSettings({...old,clientId:id,readContext:wantsContext,write:wantsWrite});renderList();
     pending=false;setControls();
     if(settings.auto&&settings.account===rows.find(r=>r.primary)?.id)await sync({automatic:true});
    }catch(e){if(generation===seq){forgetSession();status(e.message||'Google connection failed.');}}
   },error_callback:()=>{if(generation===seq){forgetSession();status('Sign-in popup closed or blocked. Try Safari or use manual import.');}}});
  authTimer=setTimeout(()=>{if(generation===seq&&pending){forgetSession();status('Google sign-in timed out. Retry when ready.');}},120000);
  client.requestAccessToken({prompt:'select_account'});
 }catch{forgetSession();status('Google sign-in could not start. Use Safari or the manual workflow.');}
}
export function initGoogleCalendar({getDate,onPreview,onRefresh}){
 getSelected=getDate;preview=onPreview;refresh=onRefresh;
 settings=load();$('googleClientId').value=clientIdValid(settings.clientId)?settings.clientId:'';$('googleAuto').checked=settings.auto===true;$('googleReadContext').checked=settings.readContext===true;$('googleWrite').checked=false;
 $('googlePrepare').onclick=()=>{const id=$('googleClientId').value.trim();if(!clientIdValid(id)){status('Enter the Web application OAuth client ID from Google Cloud.');return;}if(!confirm('Load Google’s official sign-in library in this app? No calendar is read until you authorize access. Continue?'))return;loadGIS();};
 $('googleConnect').onclick=connect;
 $('googleConfirmSelection').onclick=()=>{try{
  const ids=calendarSelection(rows,readSelection()),account=rows.find(r=>r.primary)?.id;if(!account)throw Error('Reconnect to Google first.');
  const previous=loadCalendar().snapshot;
  if(settings.account!==account||JSON.stringify(settings.ids)!==JSON.stringify(ids))markPartial(previous);
  saveSettings({...settings,account,ids,auto:$('googleAuto').checked});lastAttempt=0;
  setControls();status('Calendar selection saved on this device. Refresh to review availability.');
 }catch(e){status(e.message);}};
 $('googleRefresh').onclick=()=>sync();$('googlePublishPreview').onclick=reviewDirectPublishing;
 $('googleDisconnect').onclick=()=>{if(!confirm('Disconnect Google on this device? Saved workouts, busy intervals and date contexts remain.'))return;
  // Local disconnect first; Google's account permissions can also be revoked in
  // Google Account > Third-party connections.
  forgetSession();$('googlePublishReview').replaceChildren();try{localStorage.removeItem(KEY);settings={};$('googleClientId').value='';$('googleAuto').checked=false;$('googleReadContext').checked=false;$('googleWrite').checked=false;}catch{}
  status('Disconnected locally. To revoke consent, use Google Account third-party connections.');};
 document.addEventListener('visibilitychange',()=>{setControls();if(!document.hidden)sync({automatic:true});});
 window.addEventListener('online',()=>sync({automatic:true}));
 setControls();
}
export function googleForeground(){if(ready){setControls();sync({automatic:true});}}

const pubStatus=t=>$('googlePublishStatus').textContent=t;
function plannedEvents(c,first,last){return publication(loadPlan(),c,loadProfile(),first,last,{details:$('calPublishDetails').checked});}
const signature=events=>JSON.stringify(events.map(e=>[e.id,e.fingerprint,e.priorEventId]));
async function currentCheck(first,last,ids){
 if(!access()||!scopeSet.has(SCOPES.write))throw Error('Connect with optional publishing permission first.');
 const inventory=await listCalendars(api);
 if(inventory.find(r=>r.primary)?.id!==settings.account)throw Error('Google account changed. Reconnect.');
 const target=dedicatedTarget(inventory);
 if(ids.includes(target.id))throw Error('Dedicated calendar cannot be a Busy source.');
 const result=await retrieveReview(api,inventory,ids,dayAdd(first,-1),dayAdd(last,1));
 if(result.review.coverage!=='complete'||result.success!==ids.length)throw Error('Complete fresh availability is required for direct publishing. No write.');
 const calendar=loadCalendar(),snapshot=parseCalendarImport(JSON.stringify(result.review)).snapshot;
 // Retain previously imported busy blocks conservatively when publishing.
 const before=calendar.snapshot;
 const merged=before?conservativePartial({...snapshot,coverage:'partial'},before).busy:snapshot.busy;
 return {inventory,target,payload:plannedEvents({...calendar,snapshot:{...snapshot,busy:merged}},first,last)};
}
async function reviewDirectPublishing(){
 if(pending)return;if(!access()||!scopeSet.has(SCOPES.write)){setControls();pubStatus('Reconnect with the optional publishing permission.');return;}
 const root=$('googlePublishReview');root.replaceChildren();const generation=seq,first=monday(getSelected()),last=dayAdd(first,6),ids=[...selected()];pending=true;setControls();pubStatus('Checking Google calendar and exact existing workout markers…');
 try{
  const original=plannedEvents(loadCalendar(),first,last),fresh=await currentCheck(first,last,ids);
  if(seq!==generation)return;
  if(signature(original.events)!==signature(fresh.payload.events))throw Error('Fresh Google availability differs from the saved schedule. Refresh availability and review conflicts first.');
  if(!fresh.payload.events.length)throw Error('No new or changed eligible workout events. Nothing written.');
  const prepared=await preparePublishing(api,fresh.inventory,fresh.payload.events);
  if(seq!==generation)return;
  const p=document.createElement('p');p.textContent='Review '+prepared.operations.length+' event(s) on the dedicated 70.3 Training calendar. No edits have been made.';root.append(p);
  for(const op of prepared.operations){const line=document.createElement('p');line.className='fine';line.textContent=op.operation.toUpperCase()+' · '+op.event.title+' · '+new Date(op.event.start).toLocaleString('en-US',{timeZone:'America/New_York'})+' New York';root.append(line);}
  const button=document.createElement('button');button.type='button';button.className='primary';button.textContent='Approve and publish these workouts';
  const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Dismiss publishing review';dismiss.onclick=()=>{root.replaceChildren();pubStatus('Dismissed. Nothing written.');};
  button.onclick=async()=>{
   if(pending||seq!==generation)return;
   if(!confirm('Publish the reviewed '+prepared.operations.length+' workout event(s) to your 70.3 Training calendar only? No deletions or guests.'))return;
   pending=true;button.disabled=true;dismiss.disabled=true;setControls();
   try{
    const latest=await currentCheck(first,last,ids);
    if(latest.target.id!==prepared.targetId||signature(latest.payload.events)!==signature(fresh.payload.events))throw Error('Schedules, availability or target changed. Review again; no write.');
    const again=await preparePublishing(api,latest.inventory,latest.payload.events);
    if(JSON.stringify(again)!==JSON.stringify(prepared))throw Error('Google events changed since preview. Review again; no write.');
    const result=await executePublishing(api,again,{check:async(e,target)=>{
     if(seq!==generation||JSON.stringify(ids)!==JSON.stringify(selected())||monday(getSelected())!==first)throw Error('Connection, calendar selection or selected week changed.');
     const v=await currentCheck(first,last,ids);if(v.target.id!==target||!v.payload.events.some(x=>x.id===e.id&&x.fingerprint===e.fingerprint))throw Error('This workout or external availability changed. Review before publishing.');
    },onVerified:r=>{
     const c=loadCalendar();saveCalendar(parseReceipts(JSON.stringify({type:'triathlon-calendar-receipt',version:1,calendar:'70.3 Training',items:[r]}),loadPlan(),c,loadProfile()));
    }});
    root.replaceChildren();refresh();pubStatus(result.verified.length+' verified and linked. '+(result.error?'Stopped: '+result.error+' Inspect Google Calendar before retrying.':'Publishing complete.'));
   }catch(e){root.replaceChildren();pubStatus(e.message||'Publishing stopped. Review before retrying.');}
   finally{pending=false;setControls();}
  };
  root.append(button,dismiss);pubStatus('Publishing review ready. Nothing written.');
 }catch(e){pubStatus(e.message||'Publishing review unavailable.');}
 finally{if(seq===generation){pending=false;setControls();}}
}
