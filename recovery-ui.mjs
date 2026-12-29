import {localDay} from './planner.mjs?v=0631';
import {readHistory} from './history.mjs?v=0631';
import {loadPlan,loadRecovery,saveRecovery,saveAdaptation} from './storage.mjs?v=0631';
import {METRICS,RATINGS,emptyRecovery,updateDay,parseRecoveryImport,mergeRecovery,assessReadiness,proposeAdaptation,applyAdaptation,undoAdaptation} from './recovery.mjs?v=0631';
import {extractAppleHealth,selectAppleHealth,XML_LIMIT} from './apple-health.mjs?v=0631';

const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function action(text,fn,cls){const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;}
const label=(text,input)=>{const l=el('label',text);l.append(input);return l;};
const select=(name,entries)=>{const s=el('select');s.name=name;for(const [v,t] of entries){const o=el('option',t);o.value=v;s.append(o);}return s;};
const fmt=(v,unit='')=>v===null?'—':Number(v.toFixed(1))+(unit?' '+unit:'');
let rerender=async()=>{}, sequence=0, initialized=false, pendingImport=null;
function status(id,msg){$(id).textContent=msg;}
const success=async()=>{await rerender();};
function formValues(){
 const date=$('recoveryDate').value, data=loadRecovery(),d=data.days.find(x=>x.date===date);
 const form=$('checkinForm'),c=d?.checkin||{};
 for(const e of form.elements){if(e.name)e.value=typeof c[e.name]==='boolean'?String(c[e.name]):c[e.name]??'';}
 for(const k of Object.keys(METRICS)){
  const m=d?.measurements[k];$('metric-'+k).value=m?.value??'';$('source-'+k).value=m?.source??'';
 }
 $('sleepGoalForm').elements.sleepGoal.value=data.sleepGoal??'';
}
function list(values,cls){const ul=el('ul',undefined,cls);for(const v of values)ul.append(el('li',v));return ul;}
function jump(id){document.querySelector('nav [data-tab=recovery]').click();const node=$(id);if(node.tagName==='DETAILS')node.open=true;node.scrollIntoView({block:'start'});}
function card(result,compact=false){
 const box=el('div',undefined,'readiness-card');box.dataset.state=result.state;
 box.append(el('h3',result.label),el('p','Confidence: '+result.confidence+' · '+result.today,'fine'));
 if(compact){
  box.append(el('p',result.reasons[0]||'Review today’s available data.','fine'));
  box.append(action('Daily check-in',()=>jump('checkinSection'),'primary'),action('Review readiness',()=>jump('readinessDetail')));
 }else{
  if(result.reasons.length)box.append(list(result.reasons));
  if(result.warnings.length)box.append(el('h4','Training context'),list(result.warnings));
  if(result.missing.length){const d=el('details');d.append(el('summary','Data gaps ('+result.missing.length+')'),list(result.missing));box.append(d);}
  box.append(el('p','Reassess before a demanding workout, after symptom or schedule changes, and tomorrow morning. Symptoms take precedence over this heuristic. No medical clearance is provided.','fine'));
 }
 return box;
}
function patchLabel(p){return p.status==='skipped'?'Skip / rest':p.minutes+' min'+(p.recovery?' · reduced effort':' · as planned');}
function revisionList(data,plan,today){
 const root=$('adaptationHistory');root.replaceChildren();
 if(!data.revisions.length){root.append(el('p','No approved adaptation yet.','fine'));return;}
 for(const r of [...data.revisions].reverse().slice(0,30)){
  const entry=el('div',undefined,'revision-entry');entry.append(el('h4',r.date+' · '+r.mode+' · '+r.state),el('p',r.reason,'fine'),list(r.changes.map(c=>c.sport+': '+patchLabel(c.before)+' → '+patchLabel(c.after)),'adaptation-list'));
  if(r.state==='applied'&&r.date===today)entry.append(action('Undo this change',async()=>{
   try{
    if(!confirm('Undo this adaptation? This restores the changed schedule fields only if they still match. Workout history and feedback are not deleted.'))return;
    const next=undoAdaptation(loadRecovery(),loadPlan(),r.id);saveAdaptation(next.plan,next.data);status('adaptationStatus','Adaptation undone.');await success();
   }catch(e){status('adaptationStatus',e.message);}
  }));
  root.append(entry);
 }
 if(data.revisions.length>30)root.append(el('p','Showing latest 30 revisions. Full backup retains all.','fine'));
}
async function computeFresh(){const plan=loadPlan(),data=loadRecovery();let rows=[],historyAvailable=true;try{rows=await readHistory();}catch{historyAvailable=false;}const result=assessReadiness(data,rows,plan,localDay(),{historyAvailable});return {plan,data,result,proposal:proposeAdaptation(result,plan)};}
export async function renderRecovery({plan,rows,historyAvailable=true,refreshForm=false}={}){
 if(!initialized)return;
 const stamp=++sequence;
 try{
  const data=loadRecovery();if(refreshForm)formValues();plan=plan??loadPlan();
  if(rows===undefined){try{rows=await readHistory();}catch{rows=[];historyAvailable=false;}}
  if(stamp!==sequence)return;
  const today=localDay(),result=assessReadiness(data,rows,plan,today,{historyAvailable});
  $('todayReadiness').replaceChildren(card(result,true));
  const detail=$('readinessDetail');detail.replaceChildren(card(result));
  const trends=$('recoveryTrends');trends.replaceChildren();
  for(const t of result.trends){
   const m=METRICS[t.key],item=el('article',undefined,'metric-trend');
   item.append(el('h4',m.label+' · '+fmt(t.latest,m.unit)),el('p',t.date?(t.date+(t.age>1?' · stale':'')+' · '+t.source):'Not recorded'));
   item.append(el('p','Baseline: '+fmt(t.baseline,m.unit)+' ('+t.baselineCount+' comparable days; at least 14 required)'));
   const grid=el('div',undefined,'week-stats');
   for(const n of [7,28,90]){const v=t.windows[n],d=el('div');d.append(el('strong',fmt(v.median)),el('span',n+'d median · '+v.count+' days'));grid.append(d);}item.append(grid);
   if(t.persistent)item.append(el('p','Persistent change detected; not a medical threshold.'));
   if(t.recent.length)item.append(el('p','Last 3 days: '+t.recent.map(x=>x.date.slice(5)+' '+fmt(x.value)).join(' · '),'fine'));
   trends.append(item);
  }
  const load=$('loadContext'),c=result.context;load.replaceChildren(el('h4','Logged training load'));
  const grid=el('div',undefined,'week-stats');
  for(const n of [7,28,90]){const e=el('div');e.append(el('strong',Math.round(c['actual'+n])+' min'),el('span','Last '+n+' days'));grid.append(e);}load.append(grid);
  load.append(el('p',historyAvailable?'Only imported or manually logged durations count. Unlogged workouts are not assumed absent.':'History could not be read. Load estimates are incomplete.','fine'),
   el('p','7-day session RPE: '+(c.rpeCount?Math.round(c.sessionRpe)+' AU ('+c.rpeCount+' linked, rated sessions)':'not available')+'. Actual linked duration × RPE; incomplete coverage is not a zero load.','fine'));
  const root=$('adaptationProposal');root.replaceChildren();
  const proposal=proposeAdaptation(result,plan,today);
  if(!proposal){
   root.append(el('p',result.activeRevision?'A change was already approved today. To avoid compounding reductions, undo it and reassess if circumstances change. New rest recommendations can still be reviewed.':result.state==='insufficient'?'No automatic progression or change. Complete your check-in and review the available data before demanding training.':'No new modification proposed for today’s remaining planned workouts. Review symptoms, availability and actual training before progressing.','fine'));
  }else{
   root.append(el('p',proposal.reason),list(proposal.changes.map(c=>c.sport+' · '+patchLabel(c.before)+' → '+patchLabel(c.after)),'adaptation-list'),el('p','Only today’s uncompleted sessions are affected. No catch-up, future progression, calendar edits or history deletion. Reduced effort uses easy workout instructions.','fine'));
   root.append(action('Approve changes',async()=>{
    try{
     const fresh=await computeFresh();
     if(JSON.stringify(fresh.proposal)!==JSON.stringify(proposal))throw Error('Readiness or plan changed. Review the updated proposal first.');
     if(!confirm('Apply these changes to today’s remaining planned sessions? You can undo unchanged sessions today.'))return;
     const latest=await computeFresh();if(JSON.stringify(latest.proposal)!==JSON.stringify(proposal))throw Error('The proposal changed; please review again.');
     const id=globalThis.crypto?.randomUUID?.()??(Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
     const next=applyAdaptation(latest.data,latest.plan,proposal,id);saveAdaptation(next.plan,next.data);status('adaptationStatus','Approved changes saved. Original schedule fields retained in undo history.');await success();
    }catch(e){status('adaptationStatus',e.message);await renderRecovery();}
   },'primary'));
  }
  revisionList(data,plan,today);
 }catch(e){
  if(stamp!==sequence)return;
  const msg='Recovery data unavailable: '+e.message+' Nothing was erased.';
  $('todayReadiness').replaceChildren(el('p',msg,'error'));
  $('readinessDetail').replaceChildren(el('p',msg,'error'));$('adaptationProposal').replaceChildren();
  $('adaptationHistory').replaceChildren();$('recoveryTrends').replaceChildren();$('loadContext').replaceChildren();
 }
}
function showPreview(rows){
 pendingImport=rows;const data=loadRecovery(),p=mergeRecovery(data,rows),root=$('healthPreview');root.replaceChildren();
 const box=el('div',undefined,'health-preview');
 const first=rows.map(x=>x.date).sort()[0],last=rows.map(x=>x.date).sort().at(-1);
 box.append(el('h4','Import review'),el('p',rows.length+' dates · '+first+' – '+last),el('p',p.added+' new measurements · '+p.duplicates+' exact duplicates · '+p.conflicts+' conflicting existing values.'));
 const sourceLabels=[...new Set(rows.flatMap(r=>Object.entries(r.measurements).map(([k,m])=>METRICS[k].label+' · '+m.source)))];
 box.append(list(sourceLabels));
 const detail=el('details');detail.append(el('summary','Review imported date values'));
 for(const row of rows.slice(-14).reverse())detail.append(el('p',row.date+' · '+Object.entries(row.measurements).map(([k,m])=>METRICS[k].label+': '+fmt(m.value,m.unit)).join(' · '),'fine'));
 if(rows.length>14)detail.append(el('p','Showing the 14 latest imported dates.','fine'));box.append(detail);
 if(p.conflicts)box.append(el('p','Conflicting existing values will be retained. Correct individual days manually after checking the source.','fine'));
 box.append(action('Import reviewed measurements',async()=>{
  try{
   if(pendingImport!==rows)throw Error('This review is no longer current.');
   const fresh=mergeRecovery(loadRecovery(),rows);if(fresh.added!==p.added||fresh.conflicts!==p.conflicts||fresh.duplicates!==p.duplicates)throw Error('Saved recovery data changed. Review the file again.');
   if(!confirm('Save '+fresh.added+' new recovery measurements locally? Existing conflicting values are retained.'))return;
   saveRecovery(fresh.data);pendingImport=null;root.replaceChildren();$('healthSourcePicker').replaceChildren();$('recoveryPaste').value='';
   status('healthStatus','Imported '+fresh.added+'; duplicates '+fresh.duplicates+'; conflicts retained '+fresh.conflicts+'.');formValues();await success();
  }catch(e){status('healthStatus',e.message);}
 },'primary'));root.append(box);
}
function showXML(parsed){
 pendingImport=null;$('healthPreview').replaceChildren();const root=$('healthSourcePicker');root.replaceChildren(el('h4','Choose consistent source per metric'),el('p',parsed.scanned+' supported samples read; '+parsed.ignored+' invalid or unsupported rows ignored. Sleep assigned to wake date using New York evening cutoff; review travel nights and duplicates.','fine'));
 const selectors=[];
 for(const [key,spec] of Object.entries(METRICS)){
  const options=parsed.options.filter(o=>o.metric===key);if(!options.length)continue;
  const s=select(key,[['','Do not import'],...options.map(o=>[o.key,o.source+' ('+o.values.length+' days)'])]);if(options.length===1)s.value=options[0].key;root.append(label(spec.label,s));selectors.push(s);
  s.onchange=()=>{pendingImport=null;$('healthPreview').replaceChildren();};
 }
 root.append(action('Review selected measurements',()=>{try{showPreview(selectAppleHealth(parsed,selectors.map(s=>s.value).filter(Boolean)));}catch(e){status('healthStatus',e.message);}}));
}
function clearImport(){pendingImport=null;$('healthSourcePicker').replaceChildren();$('healthPreview').replaceChildren();status('healthStatus','');}
export function initRecovery(refresh){
 rerender=refresh;initialized=true;
 const today=localDay();$('recoveryDate').value=today;$('recoveryDate').max=today;
 for(const [key,title] of Object.entries(RATINGS)){
  const good=['energy','sleepQuality','motivation'].includes(key);
  $('checkinRatings').append(label(title,select(key,[['','Not recorded'],['1',good?'1 · very low':'1 · very low'],['2','2 · low'],['3','3 · moderate'],['4','4 · high'],['5','5 · very high']])));
 }
 for(const [key,title] of Object.entries({illness:'Illness symptoms?',pain:'Pain or injury concern?',travel:'Travel/disruption?',urgent:'Concerning symptoms (chest pain, fainting, severe breathlessness)?'})){
  $('checkinFlags').append(label(title,select(key,[['','Not answered'],['false','No'],['true','Yes']])));
 }
 for(const [key,spec] of Object.entries(METRICS)){
  const n=el('input');n.type='number';n.id='metric-'+key;n.step='any';n.min=spec.min;n.max=spec.max;n.placeholder='Not recorded';
  const src=el('input');src.id='source-'+key;src.maxLength=160;src.placeholder='Device / method / conditions';
  const wrapper=el('div',undefined,'measurement-entry');wrapper.append(label(spec.label+' ('+spec.unit+')',n),label('Source for '+spec.label,src));$('measurementFields').append(wrapper);
 }
 const readForm=()=>{try{formValues();}catch(e){status('checkinStatus',e.message);}};
 readForm();$('recoveryDate').onchange=()=>{status('checkinStatus','');status('measureStatus','');readForm();};
 $('checkinForm').onsubmit=async e=>{
  e.preventDefault();
  try{
   const form=e.target.elements,c={};
   for(const k of Object.keys(RATINGS))if(form[k].value!=='')c[k]=Number(form[k].value);
   for(const k of ['illness','pain','travel','urgent'])if(form[k].value!=='')c[k]=form[k].value==='true';
   if(form.available.value!=='')c.available=Number(form.available.value);if(form.notes.value)c.notes=form.notes.value.trim();
   const date=$('recoveryDate').value;
   saveRecovery(updateDay(loadRecovery(),date,{checkin:Object.keys(c).length?c:null}));
   status('checkinStatus','Check-in saved for '+date+'.');await success();
  }catch(e){status('checkinStatus',e.message);}
 };
 $('measurementsForm').onsubmit=async e=>{
  e.preventDefault();
  try{
   const data=loadRecovery(),date=$('recoveryDate').value,old=data.days.find(d=>d.date===date)?.measurements||{},patch={};let changed=false;
   for(const [k,m] of Object.entries(METRICS)){
    const raw=$('metric-'+k).value,src=$('source-'+k).value.trim();
    if(raw===''){if(old[k]){patch[k]=null;changed=true;}continue;}
    if(!src)throw Error('Enter the measurement source for '+m.label+'.');
    patch[k]={value:Number(raw),unit:m.unit,source:src};
    if(old[k]&&JSON.stringify(old[k])!==JSON.stringify(patch[k]))changed=true;
   }
   const next=updateDay(data,date,{measurements:patch});
   if(changed&&!confirm('Correct or remove existing recovery measurements for '+date+'?'))return;
   saveRecovery(next);status('measureStatus','Measurements saved.');formValues();await success();
  }catch(e){status('measureStatus',e.message);}
 };
 $('sleepGoalForm').onsubmit=async e=>{
  e.preventDefault();try{const data=loadRecovery(),v=e.target.elements.sleepGoal.value;data.sleepGoal=v===''?null:Number(v);saveRecovery(data);status('measureStatus','Personal sleep target saved.');await success();}catch(err){status('measureStatus',err.message);}
 };
 $('chooseRecovery').onclick=()=>$('recoveryFile').click();
 $('recoveryFile').onchange=async()=>{
  const file=$('recoveryFile').files[0];$('recoveryFile').value='';if(!file)return;clearImport();
  try{
   const xml=/\.xml$/i.test(file.name);if(!file.size||file.size>(xml?XML_LIMIT:2_000_000))throw Error('File exceeds the local import limit. Use compact JSON or manual entry.');
   status('healthStatus','Reading locally…');const content=await file.text();
   if(xml){showXML(extractAppleHealth(content));status('healthStatus','Choose source(s), then review the import.');}
   else{showPreview(parseRecoveryImport(content));status('healthStatus','Review before importing.');}
  }catch(e){status('healthStatus','Import rejected: '+e.message);}
 };
 $('previewRecovery').onclick=()=>{clearImport();try{showPreview(parseRecoveryImport($('recoveryPaste').value));}catch(e){status('healthStatus','Import rejected: '+e.message);}};
 $('recoveryPaste').oninput=clearImport;
 $('copyRecoverySchema').onclick=async()=>{
  const format='Create a compact JSON object with type "triathlon-recovery", version 1, days: [{date:"YYYY-MM-DD",measurements:{hrv:{value:NUMBER,unit:"ms",source:"SDNN device and conditions"},rhr:{value:NUMBER,unit:"bpm",source:"device and conditions"},respiratory:{value:NUMBER,unit:"breaths/min",source:"device and conditions"},sleep:{value:NUMBER,unit:"hours",source:"device and conditions"}}}]. Include only verified daily values, one value/source per metric per date. Omit missing metrics and empty days. HRV must be SDNN (never convert RMSSD). Do not infer measurements or include medical details or GPS. Return valid JSON only; the placeholders above describe types, not actual data.';
  try{await navigator.clipboard.writeText(format);status('healthStatus','Format instructions copied. Use only confirmed measurements.');}catch{$('recoveryPaste').value=format;status('healthStatus','Copy these instructions manually, then replace with valid JSON.');}
 };
 $('deleteRecovery').onclick=async()=>{try{if(!confirm('Delete all recovery measurements, check-ins, sleep target and adaptation undo history on this device? Existing training schedule and workouts remain unchanged. Export a full backup first.'))return;saveRecovery(emptyRecovery());clearImport();formValues();status('adaptationStatus','Recovery records deleted. Training schedule unchanged.');await success();}catch(e){status('adaptationStatus',e.message);}};
}
