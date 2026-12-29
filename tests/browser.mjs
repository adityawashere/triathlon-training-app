// Real Chromium acceptance test: previous production release -> new service worker,
// stored workouts and edited plan survive, offline extension & full backup restore.
// Uses only synthetic repository fixtures and a temporary isolated browser profile.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {dayAdd,localDay} from '../planner.mjs';
import * as cal from '../calendar.mjs';

const root=resolve('.');
const temp=mkdtempSync(join(tmpdir(),'triathlon-upgrade-'));
const from063=process.env.UPGRADE_FROM_063==='1';
const from0621=process.env.UPGRADE_FROM_0621==='1';
const from062=process.env.UPGRADE_FROM_062==='1';
const from061=process.env.UPGRADE_FROM_061==='1';
const from060=process.env.UPGRADE_FROM_060==='1';
const baseline=from063?'3b8e99e0990dfb640686203796382b95bfc922d2':from0621?'31f4701f20c33883e16563ad83159c0bd085c880':from062?'35846cde5466d98d5ddcf7aa45945ce049b4c5a7':from061?'e2ee755066ae1e16d65504f66a3b76c526d63d8d':from060?'b293063671e8287d9fcd0273cd58853e0cd0da33':'376461713f2a8bcf26bdb3867de6003b8264333a';
if(process.env.TRIATHLON_BASELINE_DIR){for(const file of readdirSync(process.env.TRIATHLON_BASELINE_DIR))if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(file))cpSync(join(process.env.TRIATHLON_BASELINE_DIR,file),join(temp,file));}
else{execFileSync('git',['archive','--format=tar','--output',join(temp,'baseline.tar'),baseline]);execFileSync('tar',['-xf',join(temp,'baseline.tar'),'-C',temp]);rmSync(join(temp,'baseline.tar'));}
const server=spawn('python3',['-m','http.server','8123','--bind','127.0.0.1'],{cwd:temp,stdio:'ignore'});
const url='http://127.0.0.1:8123/';
let browser;
const engine=process.env.BROWSER_ENGINE||'chromium';
const errors=[];
const plan=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('triathlon-plan-v04')||'[]'));
const recovery=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('triathlon-recovery-v05')||'null'));
const calendar=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('triathlon-calendar-v06')||'null'));
const profile=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('triathlon-profile')||'{}'));
const nav=(page,tab)=>page.locator('nav [data-tab='+tab+']').click();
const waitText=async(page,id,needle)=>{try{await page.waitForFunction(([id,t])=>document.getElementById(id)?.textContent.includes(t),[id,needle]);}catch(e){console.error('Wait failed:',id,needle,await page.evaluate(id=>({text:document.getElementById(id)?.textContent,hasExtension:!!document.getElementById('extendPlan'),controller:navigator.serviceWorker.controller?.state,planLength:JSON.parse(localStorage.getItem('triathlon-plan-v04')||'[]').length}),id),errors);throw e;}};
const cached=async page=>page.evaluate(async()=>await caches.keys());
const browserEvents=page=>{page.on('pageerror',e=>{errors.push(e.message);console.error('Page error:',e.message);});page.on('requestfailed',r=>console.error('Request failed:',r.url(),r.failure()));page.on('dialog',d=>d.accept());};
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await (engine==='webkit'?webkit:chromium).launch(process.env.BROWSER_EXECUTABLE_PATH?{executablePath:process.env.BROWSER_EXECUTABLE_PATH,args:['--no-sandbox']}:{});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,timezoneId:'America/New_York'});
 const page=await context.newPage();browserEvents(page);
 await page.goto(url);await waitText(page,'todaySummary','0 saved');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const oldCache=(await cached(page)).find(k=>k.startsWith('triathlon-shell-'));
 assert.ok(oldCache&&oldCache===(from063?'triathlon-shell-v063':from0621?'triathlon-shell-v0621':from062?'triathlon-shell-v062':from061?'triathlon-shell-v061':from060?'triathlon-shell-v060-rc1':'triathlon-shell-v050-rc1'));
 const start=dayAdd(localDay(),-7),race=dayAdd(start,339);
 await nav(page,'settings');
 for(const [key,value] of Object.entries({ftp:'167',run5k:'29',swim100:'117',race,goal:'Synthetic browser fixture'}))await page.locator('#profile [name='+key+']').fill(value);
 await page.locator('#profile button').click();await waitText(page,'profileStatus','Saved on this device');
 await nav(page,'training');await page.locator('#planStart').fill(start);await page.locator('#generatePlan').click();
 await page.locator('#planList article').first().waitFor();
 assert.equal(await page.locator('#planList article').count(),28);
 const first=page.locator('#planList article').first();
 if(!(await first.locator(':scope > details').evaluate(e=>e.open)))await first.locator(':scope > details > summary').click();
 await first.locator('input[placeholder="Effort, fatigue, soreness"]').fill('Synthetic completion note');
 await first.getByRole('button',{name:'Mark complete',exact:true}).click();
 await waitText(page,'planStatus','1 / 28');
 const originalPlan=await plan(page),originalProfile=await profile(page);
 assert.equal(originalPlan[0].status,'completed');
 assert.equal(originalPlan[0].feedback,'Synthetic completion note');

 // Seed history through the real app, including the FIT/ZIP worker and deduplication.
 await page.locator('#manualForm [name=minutes]').fill('30');await page.locator('#manualForm [name=distance]').fill('3');
 await page.locator('#manualForm button').click();await waitText(page,'manualStatus','Workout saved');
 const fixtures=[join(root,'sample-wahoo.fit'),join(root,'sample-form.zip')];
 await page.locator('#files').setInputFiles(fixtures);await waitText(page,'status','Saved 2; duplicates 0');
 await waitText(page,'todaySummary','3 saved');
 await page.locator('#files').setInputFiles(fixtures);await waitText(page,'status','Saved 0; duplicates 2');
 assert.match(await page.locator('#todaySummary').textContent(),/3 saved/);
 await nav(page,'recovery');
 await page.locator('#recoveryDate').fill(dayAdd(localDay(),-1));
 await page.locator('#checkinForm [name=energy]').selectOption('3');
 await page.locator('#checkinForm [name=notes]').fill('Synthetic prior check-in');
 await page.locator('#checkinForm button[type=submit]').click();await waitText(page,'checkinStatus','Check-in saved');
 const originalRecovery=await recovery(page);assert.ok(originalRecovery.days.length);
 let savedPriorCal=null;
 if(from060||from061||from062||from0621||from063){await nav(page,'calendar');await page.locator('#calendarPrefs > summary').click();await page.locator('#calendarPrefsForm button[type=submit]').click();await waitText(page,'calPrefsStatus','Training preferences saved');savedPriorCal=await calendar(page);assert.ok(savedPriorCal.preferences.confirmed);
  if(from063){
   const historical=dayAdd(localDay(),-20);
   await page.evaluate(({historical})=>{const key='triathlon-calendar-v06',c=JSON.parse(localStorage.getItem(key));c.contexts=[{id:'old-travel',kind:'travel',start:historical,end:historical,access:{pool:true,gymBike:false,treadmill:true,outdoorRun:false,strength:false}}];localStorage.setItem(key,JSON.stringify(c));},{historical});
   savedPriorCal=await calendar(page);
  }
 }
 console.log('PASS: '+(from063?'v0.6.3':from0621?'v0.6.2.1':from062?'v0.6.2':from061?'v0.6.1':from060?'v0.6':'v0.5')+' seed, FIT/ZIP import, duplicate detection, edited plan, recovery and history');

 // Replace the server's assets in-place at the same origin. The prior IndexedDB,
 // localStorage and service-worker caches must survive a real version change.
 for(const file of readdirSync(root)){
  if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(file))cpSync(join(root,file),join(temp,file));
 }
 await page.evaluate(async()=>{
  const reg=await navigator.serviceWorker.getRegistration(),old=navigator.serviceWorker.controller;
  const changed=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  await reg.update();
  if(navigator.serviceWorker.controller===old)await Promise.race([changed,new Promise((_,reject)=>setTimeout(()=>reject(Error('New worker did not take control')),15000))]);
 });
 await page.waitForFunction(async()=>{const keys=await caches.keys();return navigator.serviceWorker.controller?.state==='activated'&&keys.includes('triathlon-shell-v0631')&&keys.filter(k=>k.startsWith('triathlon-shell-')).length===1;});
 console.log('Worker updated; cached index and script versions:',await page.evaluate(async()=>{
  const c=await caches.open('triathlon-shell-v0631');
  return {index:(await (await c.match('./')).text()).includes('id="extendPlan"'),planner:(await (await c.match('./planner-ui.mjs?v=0631')).text()).includes('extendPlan')};
 }));
 await page.reload({waitUntil:'networkidle'});await waitText(page,'todaySummary','3 saved');
 assert.deepEqual(await plan(page),originalPlan);assert.deepEqual(await profile(page),originalProfile);assert.deepEqual(await recovery(page),originalRecovery);
 assert.ok(!(await cached(page)).includes(oldCache));
 assert.equal(await page.locator('html').getAttribute('data-release'),'0631');
 assert.ok(await page.locator('#appBootStatus').isHidden());
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 await nav(page,'settings');
 assert.equal(await page.locator('#appearance').inputValue(),'dark');
 await page.locator('#appearance').selectOption('light');
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 await page.reload();await waitText(page,'todaySummary','3 saved');
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 await nav(page,'settings');await page.locator('#appearance').selectOption('dark');
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 if(from060||from061||from062||from0621||from063)assert.deepEqual(await calendar(page),savedPriorCal);
 await nav(page,'calendar');assert.ok(await page.locator('#calendar').isVisible());assert.equal(await page.locator('#calGrid .cal-day').count(),7);
 await nav(page,'training');await page.locator('#extendPlan').waitFor();
 assert.equal(await page.locator('#planList article').count(),28);
 await page.locator('#extendPlan').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('triathlon-plan-v04')).length>28);
 const extended=await plan(page);assert.deepEqual(extended.slice(0,28),originalPlan);
 assert.equal(new Set(extended.map(x=>x.id)).size,extended.length);
 await page.locator('#planBlock').selectOption('1');
 await page.waitForFunction(()=>document.querySelector('#planList details.week')?.dataset.week==='5');
 await page.locator('#planList article details summary').first().click();
 assert.ok(await page.locator('#planList article details[open] h4').first().isVisible());
 await page.locator('#planBlock').selectOption('0');
 await page.waitForFunction(()=>document.querySelector('#planList details.week')?.dataset.week==='1');
 await page.locator('#planList article details summary').first().click();
 assert.match(await page.locator('#planList article').first().textContent(),/completed/);
 await nav(page,'performance');assert.match(await page.locator('#performanceSummary').textContent(),/1 sessions/);
 console.log('PASS: real service-worker upgrade, original 28 records and profile retained, next block generated, detail and performance visible');

 // Guided assessments, historic date handling, interval UI, schedule moves and explicit matching.
 await nav(page,'training');
 await page.locator('#assessmentPanel > summary').click();
 await page.locator('#assessmentForm [name=method]').selectOption('20-minute-estimate');
 await page.locator('#assessmentForm [name=watts]').fill('210');
 await page.locator('#assessmentForm button').click();await waitText(page,'assessmentStatus','Assessment saved');
 assert.equal((await profile(page)).ftp,'200');
 await page.locator('#assessmentForm [name=method]').selectOption('400-200-css');
 await page.locator('#assessmentForm [name=time400]').fill('8:30');await page.locator('#assessmentForm [name=time200]').fill('4:00');
 await page.locator('#assessmentForm button').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('triathlon-profile')).css100==='135');
 assert.equal((await profile(page)).swim100,originalProfile.swim100);
 await waitText(page,'trainingZones','110–144 W');
 await waitText(page,'trainingZones','2:15 /100 yd');
 const target=(await plan(page)).find(s=>s.sport==='running'&&s.status==='planned'&&s.date>=localDay()&&s.id.startsWith(start+'-1-'));
 assert.ok(target);
 const targetCard=page.locator('#planList article[data-session="'+target.id+'"]');
 const week=page.locator('#planList details.week[data-week="2"]');
 if(!(await week.evaluate(e=>e.open)))await week.locator(':scope > summary').click();
 if(!(await targetCard.locator(':scope > details').evaluate(e=>e.open)))await targetCard.locator(':scope > details > summary').click();
 assert.ok(await targetCard.locator('.interval-timeline').isVisible());
 assert.ok(await targetCard.locator('.interval-timeline span').count()>2);
 const widths=await targetCard.locator('.interval-timeline span').evaluateAll(nodes=>nodes.map(n=>({width:n.getBoundingClientRect().width,flex:parseFloat(getComputedStyle(n).flexGrow)})));assert.ok(widths.every(x=>x.flex>0));assert.ok(widths.filter(x=>x.width>1).length>2);
 await targetCard.getByLabel('Move workout date').fill(localDay());
 await targetCard.getByLabel('Perceived effort (1–10)',{exact:true}).selectOption('4');
 await targetCard.getByLabel('Fatigue (1–5)',{exact:true}).selectOption('2');
 await targetCard.getByLabel('Soreness (1–5)',{exact:true}).selectOption('1');
 await targetCard.locator('input[placeholder="Effort, fatigue, soreness"]').fill('Synthetic linked feedback');
 await targetCard.getByRole('button',{name:'Save changes',exact:true}).click();
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('triathlon-plan-v04')).find(s=>s.id===id)?.rpe===4,target.id);
 await targetCard.getByRole('button',{name:'Link and complete',exact:true}).click();
 await page.waitForFunction(id=>!!JSON.parse(localStorage.getItem('triathlon-plan-v04')).find(s=>s.id===id)?.matchedWorkoutId,target.id);
 const editedPlan=await plan(page),linked=editedPlan.find(x=>x.id===target.id);
 assert.equal(linked.status,'completed');assert.equal(linked.feedback,'Synthetic linked feedback');assert.equal(linked.fatigue,2);
 assert.equal(editedPlan[0].feedback,originalPlan[0].feedback);
 await nav(page,'settings');
 await page.locator('#profile [name=goal]').fill('Synthetic revised goal');
 await page.locator('#profile button').click();
 await waitText(page,'profileStatus','Saved on this device');
 const editedProfile=await profile(page);
 assert.ok(editedProfile.benchmarks.length>=3);
 assert.equal(editedProfile.css100,'135');
 await page.setViewportSize({width:320,height:680});
 await nav(page,'training');await page.waitForFunction(()=>document.documentElement.scrollWidth<=window.innerWidth);
 await page.setViewportSize({width:390,height:844});
 console.log('PASS: guided FTP and CSS, target zones, timeline, schedule move, ratings, explicit workout link, benchmark retention, 320 px layout');

 // Real recovery UI: XML with overlapping sleep stages and an awake interval,
 // provenance, explicit source choice, duplicate import, and invalid JSON handling.
 await nav(page,'recovery');
 await waitText(page,'readinessDetail','Insufficient data');
 await page.locator('#healthImportPanel > summary').click();
 const date=localDay(),yesterday=dayAdd(date,-1);
 const record=(type,sourceName,value,unit,startDate,endDate)=>'<Record type="'+type+'" sourceName="'+sourceName+'" value="'+value+'" unit="'+unit+'" startDate="'+startDate+'" endDate="'+endDate+'"/>';
 const dt=(d,t)=>d+' '+t+':00 -0500';
 const xml='<?xml version="1.0"?><HealthData>'+
  record('HKQuantityTypeIdentifierHeartRateVariabilitySDNN','Synthetic Watch','40','ms',dt(date,'08:00'),dt(date,'08:01'))+
  record('HKQuantityTypeIdentifierHeartRateVariabilitySDNN','Synthetic Watch','60','ms',dt(date,'09:00'),dt(date,'09:01'))+
  record('HKQuantityTypeIdentifierHeartRateVariabilitySDNN','Other Watch','100','ms',dt(date,'08:00'),dt(date,'08:01'))+
  record('HKQuantityTypeIdentifierRestingHeartRate','Synthetic Watch','61','count/min',dt(date,'08:00'),dt(date,'08:01'))+
  record('HKCategoryTypeIdentifierSleepAnalysis','Synthetic Watch','HKCategoryValueSleepAnalysisAsleep','',dt(yesterday,'23:00'),dt(date,'06:00'))+
  record('HKCategoryTypeIdentifierSleepAnalysis','Synthetic Watch','HKCategoryValueSleepAnalysisAsleepCore','',dt(date,'00:00'),dt(date,'03:00'))+
  record('HKCategoryTypeIdentifierSleepAnalysis','Synthetic Watch','HKCategoryValueSleepAnalysisAwake','',dt(date,'03:00'),dt(date,'03:30'))+
  record('HKCategoryTypeIdentifierSleepAnalysis','Synthetic Watch','HKCategoryValueSleepAnalysisInBed','',dt(yesterday,'22:00'),dt(date,'07:00'))+'</HealthData>';
 const xmlFile={name:'synthetic-health.xml',mimeType:'application/xml',buffer:Buffer.from(xml)};
 const reviewXML=async()=>{
  await page.locator('#recoveryFile').setInputFiles(xmlFile);
  await page.locator('#healthSourcePicker select[name=hrv]').waitFor();
  const hrv=page.locator('#healthSourcePicker select[name=hrv]');
  assert.equal(await hrv.inputValue(),'');
  const chosen=await hrv.locator('option').evaluateAll(opts=>opts.find(o=>o.textContent.includes('Synthetic Watch')).value);
  await hrv.selectOption(chosen);
  await page.getByRole('button',{name:'Review selected measurements'}).click();
  await page.getByRole('button',{name:'Import reviewed measurements'}).click();
 };
 await reviewXML();await waitText(page,'healthStatus','Imported 3; duplicates 0');
 const xmlSaved=await recovery(page),day=xmlSaved.days.find(d=>d.date===date);
 assert.equal(day.measurements.hrv.value,50);assert.equal(day.measurements.rhr.value,61);assert.equal(day.measurements.sleep.value,6.5);
 assert.match(day.measurements.hrv.source,/Synthetic Watch/);
 await reviewXML();await waitText(page,'healthStatus','Imported 0; duplicates 3');
 assert.deepEqual(await recovery(page),xmlSaved);
 await page.locator('#recoveryPaste').fill('{"version":1,"days":[]}');await page.locator('#previewRecovery').click();await waitText(page,'healthStatus','Import rejected');
 const dataRows=Array.from({length:15},(_,i)=>({date:dayAdd(date,-3-i),measurements:{
 hrv:{value:50,unit:'ms',source:day.measurements.hrv.source},
 rhr:{value:61,unit:'bpm',source:day.measurements.rhr.source}
 }}));
 dataRows.push({date,measurements:{rhr:{value:80,unit:'bpm',source:day.measurements.rhr.source}}});
 await page.locator('#recoveryPaste').fill(JSON.stringify({type:'triathlon-recovery',version:1,days:dataRows}));
 await page.locator('#previewRecovery').click();await waitText(page,'healthPreview','1 conflicting');
 await page.getByRole('button',{name:'Import reviewed measurements'}).click();await waitText(page,'healthStatus','Imported 30; duplicates 0; conflicts retained 1');
 assert.equal((await recovery(page)).days.find(d=>d.date===date).measurements.rhr.value,61);
 // Subjective check-in and review must not change workouts until explicitly approved.
 for(const [k,v] of Object.entries({energy:'2',fatigue:'5',soreness:'2',stress:'2',sleepQuality:'3',motivation:'4',illness:'false',pain:'false',travel:'false',urgent:'false'}))await page.locator('#checkinForm [name='+k+']').selectOption(v);
 await page.locator('#checkinForm [name=available]').fill('20');
 await page.locator('#checkinForm button[type=submit]').click();await waitText(page,'checkinStatus','Check-in saved');
 await waitText(page,'readinessDetail','Easy training recommended');
 assert.deepEqual(await plan(page),editedPlan);
 await page.getByRole('button',{name:'Approve changes'}).click();await waitText(page,'adaptationStatus','Approved changes saved');
 const adapted=await plan(page), adaptedData=await recovery(page);
 assert.ok(adaptedData.revisions.at(-1).state==='applied');
 assert.ok(adapted.some((s,i)=>s.minutes<editedPlan[i].minutes));
 assert.deepEqual(adapted.filter(s=>s.date!==date),editedPlan.filter(s=>s.date!==date));
 await waitText(page,'adaptationProposal','already approved today');
 await page.locator('#adaptationHistory').locator('..').locator(':scope > summary').click();
 await page.getByRole('button',{name:'Undo this change'}).click();await waitText(page,'adaptationStatus','Adaptation undone');
 assert.deepEqual(await plan(page),editedPlan);assert.equal((await recovery(page)).revisions.at(-1).state,'undone');
 await page.setViewportSize({width:320,height:680});await page.waitForFunction(()=>document.documentElement.scrollWidth<=window.innerWidth);
 await page.setViewportSize({width:390,height:844});
 console.log('PASS: Apple Health XML sleep union/awake, source selection, JSON conflict and dedupe, check-in, explicit adaptation, repeat guard, undo, mobile layout');
 const savedRecovery=await recovery(page);


 // Calendar: UI views, preferences, private busy transfer, reviewed local placement,
 // conflict detection and receipt dedup. All values are synthetic; no Google writes.
 const sample=(await plan(page)).find(s=>s.status==='planned'&&s.sport==='swimming'&&s.date>date);
 assert.ok(sample);await nav(page,'calendar');
 await page.locator('#calDate').fill(sample.date);
 assert.equal(await page.locator('#calGrid .cal-day').count(),7);
 await page.locator('[data-cal-view=month]').click();
 assert.ok((await page.locator('#calGrid .cal-day').count())>=28);
 await page.locator('[data-cal-view=day]').click();assert.equal(await page.locator('#calGrid .cal-day').count(),0);
 await page.locator('[data-cal-view=week]').click();
 await page.locator('#calendarPrefs > summary').click();
 await page.locator('#calendarPrefsForm button[type=submit]').click();await waitText(page,'calPrefsStatus','Training preferences saved');
 assert.ok((await calendar(page)).preferences.confirmed);
 await page.locator('#calendarBusy > summary').click();
 const sw=cal.monday(sample.date),stamp=Date.now(),range={type:'triathlon-calendar-availability',version:1,start:cal.iso(cal.wallTime(sw,0)),end:cal.iso(cal.wallTime(dayAdd(sw,7),0)),generatedAt:cal.iso(stamp),coverage:'complete',busy:[{start:cal.iso(cal.wallTime(sample.date,12*60)),end:cal.iso(cal.wallTime(sample.date,13*60))}]};
 await page.locator('#calBusyPaste').fill(JSON.stringify({...range,coverage:'wrong'}));await page.locator('#calBusyPreview').click();await waitText(page,'calImportStatus','Import rejected');
 await page.locator('#calBusyPaste').fill(JSON.stringify(range));await page.locator('#calBusyPreview').click();
 await waitText(page,'calImportStatus','Availability reviewed');assert.ok(await page.locator('#calImportReview details').evaluate(e=>e.open));
 await page.getByRole('button',{name:'Import reviewed availability'}).click();await waitText(page,'calImportStatus','Availability imported');
 await waitText(page,'calCoverage','Recent coverage');
 const scard=page.locator('#calAgenda [data-session="'+sample.id+'"]');
 await scard.getByRole('button',{name:'Find a time'}).click();
 await page.locator('#calProposal form').waitFor();
 await page.locator('#calProposal form input[type=time]').fill('07:30');
 const beforePreview=await calendar(page);
 await page.locator('#calProposal form button').click();
 await page.getByRole('button',{name:'Confirm edited time'}).waitFor();
 assert.deepEqual(await calendar(page),beforePreview);assert.deepEqual(await plan(page),editedPlan);
 await page.getByRole('button',{name:'Dismiss / keep current'}).click();
 assert.deepEqual(await calendar(page),beforePreview);assert.deepEqual(await plan(page),editedPlan);
 await scard.getByRole('button',{name:'Edit schedule'}).click();
 await page.locator('#calProposal form input[type=time]').fill('07:30');
 await page.locator('#calProposal form button').click();
 await page.getByRole('button',{name:'Confirm edited time'}).waitFor();
 await page.locator('#calProposal form input[type=time]').fill('07:35');
 assert.equal(await page.getByRole('button',{name:'Confirm edited time'}).count(),0);
 await page.locator('#calProposal form input[type=time]').fill('07:30');
 await page.locator('#calProposal form button').click();
 await page.getByRole('button',{name:'Confirm edited time'}).click();
 await waitText(page,'calStatus','Schedule saved locally');
 let calendarPlan=await plan(page);assert.deepEqual(calendarPlan,editedPlan);
 const assigned=(await calendar(page)).assignments.find(a=>a.id===sample.id);assert.ok(assigned);
 await page.locator('#calManualForm [name=start]').fill('07:30');
 await page.locator('#calManualForm [name=end]').fill('08:00');
 await page.locator('#calManualForm button').click();await waitText(page,'calImportStatus','Busy block saved');
 await page.waitForFunction(id=>document.querySelector('#calAgenda [data-session="'+id+'"]')?.dataset.conflict==='true',sample.id);
 await page.getByRole('button',{name:'Remove block'}).click();
 await page.waitForFunction(id=>!document.querySelector('#calAgenda [data-session="'+id+'"]')?.dataset.conflict,sample.id);
 await page.locator('#calendarPublish > summary').click();
 await page.locator('#calReviewPublish').click();await waitText(page,'calPublishReview','1 new or changed');
 const event=cal.publication(calendarPlan,await calendar(page),editedProfile,sw,dayAdd(sw,6),{now:Date.now()}).events[0];assert.ok(event);
 const receipt={type:'triathlon-calendar-receipt',version:1,calendar:'70.3 Training',items:[{...event,eventId:'synthetic-browser-id',verifiedAt:cal.iso(Date.now()),status:'verified'}]};
 await page.locator('#calReceiptPaste').fill(JSON.stringify(receipt));await page.locator('#calReceiptReview').click();
 await page.getByRole('button',{name:'Save reviewed receipt'}).click();await waitText(page,'calPublishStatus','Calendar receipt saved');
 await page.locator('#calReviewPublish').click();await waitText(page,'calPublishReview','0 new or changed');
 // Enable new defaults only after verifying legacy workflows. No plan changes until approval.
 const legacyCalendar=await calendar(page);
 await page.locator('#personalPrefs > summary').click();
 await page.getByRole('button',{name:'Use personal defaults'}).click();
 await waitText(page,'personalStatus','Personal logistics enabled');
 const pc=await calendar(page);assert.equal(pc.logistics.days[6].wake,420);assert.equal(pc.logistics.days[6].wakeLatest,450);
 assert.deepEqual(pc.assignments,legacyCalendar.assignments);assert.deepEqual(pc.receipts,legacyCalendar.receipts);assert.deepEqual(await plan(page),calendarPlan);
 assert.equal(await page.locator('#personalMode').inputValue(),'validate');
 await page.locator('#calSuggestWeek').click();await waitText(page,'calProposal','Validation only');
 assert.deepEqual(await calendar(page),pc);assert.deepEqual(await plan(page),calendarPlan);
 const weekThu=dayAdd(cal.monday(sample.date),3);
 await page.locator('#calDate').fill(weekThu);await waitText(page,'calAgenda','Protected recovery day');
 await page.locator('#calAgenda').getByRole('button',{name:'Record recovery / rest'}).click();
 await waitText(page,'calAgenda','Recorded: rest');assert.ok((await calendar(page)).logistics.recovery.some(x=>x.date===weekThu));
 await page.locator('#calDate').fill(sample.date);
 await waitText(page,'calAgenda','Routine needs review');
 await page.locator('#calAgenda [data-session="'+sample.id+'"]').getByRole('button',{name:'Find alternatives'}).click();
 await page.locator('#calProposal .cal-option').first().waitFor();
 await page.locator('#calProposal .cal-option').first().getByRole('button',{name:/^Approve /}).click();
 await waitText(page,'calStatus','Schedule saved locally');
 await page.waitForFunction(id=>JSON.parse(localStorage.getItem('triathlon-calendar-v06')).assignments.find(x=>x.id===id)?.location,sample.id);
 calendarPlan=await plan(page);
 // A proposed edit from a suggested slot must remain uncommitted when dismissed.
 const savedCalendar=await calendar(page);
 await page.locator('#calAgenda [data-session="'+sample.id+'"]').getByRole('button',{name:'Edit schedule'}).click();
 await page.locator('#calProposal .cal-option').first().getByRole('button',{name:'Edit time on current date'}).click();
 assert.ok(await page.locator('#calProposal input[type=number]').inputValue());
 await page.getByRole('button',{name:'Dismiss / keep current'}).click();
 assert.deepEqual(await calendar(page),savedCalendar);assert.deepEqual(await plan(page),calendarPlan);
 assert.ok(savedCalendar.assignments.find(x=>x.id===sample.id)?.location);
 assert.equal(savedCalendar.receipts[0].eventId,legacyCalendar.receipts[0].eventId);
 console.log('PASS: personal defaults, validate without mutation, protected recovery, approved personal placement and preservation of legacy receipt');
 await page.setViewportSize({width:320,height:680});try{await page.waitForFunction(()=>document.documentElement.scrollWidth<=window.innerWidth);}catch(e){console.error('Horizontal overflow:',await page.evaluate(()=>Array.from(document.querySelectorAll('*')).filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,15).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right])));throw e;}
 for(const tab of ['today','training','performance','recovery','nutrition','settings','calendar']){
  await nav(page,tab);
  assert.ok(await page.locator('#'+tab).isVisible());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow in '+tab);
 }
 const contrasts=await page.evaluate(()=>{
  const rgb=x=>x.match(/[\d.]+/g).slice(0,3).map(Number),lum=c=>rgb(c).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0),
   ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  return ['.nav button[aria-pressed=true]','.cal-day[aria-pressed=true]','.cal-coverage','.cal-event'].map(sel=>{const e=document.querySelector(sel);if(!e)return 21;const c=getComputedStyle(e);return ratio(c.color,c.backgroundColor);});
 });
 assert.ok(contrasts.every(n=>n>=4.5),JSON.stringify(contrasts));
 await page.setViewportSize({width:390,height:844});
 console.log('PASS: all mobile tabs and representative dark text contrast');
 console.log('PASS: calendar day/week/month, private availability import, exact placement, busy conflict, verified receipt and deduplication, mobile layout');

 // Offline persistence and extension; export a full backup without network.
 await nav(page,'settings');await page.locator('#appearance').selectOption('light');
 await context.setOffline(true);await page.reload();await waitText(page,'todaySummary','3 saved');
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 assert.deepEqual(await plan(page),calendarPlan);assert.deepEqual(await recovery(page),savedRecovery);assert.deepEqual(await calendar(page),savedCalendar);
 await nav(page,'calendar');await page.locator('#calDate').fill(calendarPlan.find(x=>x.id===sample.id).date);await waitText(page,'calAgenda','Google event receipt saved');
 await nav(page,'recovery');await waitText(page,'readinessDetail','Easy training recommended');
 await nav(page,'training');await page.locator('#extendPlan').click();
 await page.waitForFunction(n=>JSON.parse(localStorage.getItem('triathlon-plan-v04')).length>n,extended.length);
 const offlinePlan=await plan(page);
 assert.deepEqual(offlinePlan.slice(0,calendarPlan.length),calendarPlan);
 await nav(page,'settings');
 const downloadPromise=page.waitForEvent('download');await page.locator('#backup').click();const download=await downloadPromise;
 const backupPath=join(temp,'synthetic-export.json');await download.saveAs(backupPath);
 const backup=JSON.parse(readFileSync(backupPath,'utf8'));
 assert.equal(backup.version,4);assert.equal(backup.appearance,'light');assert.deepEqual(backup.calendar,savedCalendar);assert.deepEqual(backup.recovery,savedRecovery);assert.equal(backup.workouts.length,3);assert.deepEqual(backup.plan,offlinePlan);assert.deepEqual(backup.profile,editedProfile);
 console.log('PASS: offline reload, extension and full backup');

 // Restore into an independent empty browser profile; duplicates do not multiply.
 const fresh=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York'});
 const restored=await fresh.newPage();browserEvents(restored);await restored.goto(url);await waitText(restored,'todaySummary','0 saved');
 await nav(restored,'settings');await restored.locator('#restoreFile').setInputFiles(backupPath);
 await waitText(restored,'restoreStatus','Restored 3; duplicates 0');
 await waitText(restored,'todaySummary','3 saved');
 assert.equal(await restored.locator('html').getAttribute('data-theme'),'light');
 assert.deepEqual(await profile(restored),editedProfile);assert.deepEqual(await recovery(restored),savedRecovery);assert.deepEqual(await calendar(restored),savedCalendar);
 assert.deepEqual(await plan(restored),offlinePlan.map(x=>({...x,feedback:x.feedback??''})));
 await restored.locator('#restoreFile').setInputFiles(backupPath);
 await waitText(restored,'restoreStatus','Restored 0; duplicates 3');
 await nav(restored,'recovery');await waitText(restored,'readinessDetail','Easy training recommended');
 await nav(restored,'training');await restored.locator('#planBlock').selectOption('2');
 await restored.waitForFunction(()=>document.querySelector('#planList details.week')?.dataset.week==='9');
 assert.ok(await restored.locator('#planList article').count()>0);
 assert.deepEqual(errors,[]);
 console.log('PASS: '+engine+' full backup restored in fresh profile, duplicate prevention, no page errors');
 await fresh.close();await context.close();
}finally{
 await browser?.close();server.kill();rmSync(temp,{recursive:true,force:true});
}

