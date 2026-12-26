// Real Chromium acceptance test: previous production release -> new service worker,
// stored workouts and edited plan survive, offline extension & full backup restore.
// Uses only synthetic repository fixtures and a temporary isolated browser profile.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {dayAdd,localDay} from '../planner.mjs';

const root=resolve('.');
const temp=mkdtempSync(join(tmpdir(),'triathlon-upgrade-'));
const baseline='5f8a2dbe08489e70721febe5d2bfa420bcf454e7';
execFileSync('git',['archive','--format=tar','--output',join(temp,'baseline.tar'),baseline]);
execFileSync('tar',['-xf',join(temp,'baseline.tar'),'-C',temp]);
rmSync(join(temp,'baseline.tar'));
const server=spawn('python3',['-m','http.server','8123','--bind','127.0.0.1'],{cwd:temp,stdio:'ignore'});
const url='http://127.0.0.1:8123/';
let browser;
const errors=[];
const plan=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('triathlon-plan-v04')||'[]'));
const profile=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('triathlon-profile')||'{}'));
const nav=(page,tab)=>page.locator('nav [data-tab='+tab+']').click();
const waitText=async(page,id,needle)=>{try{await page.waitForFunction(([id,t])=>document.getElementById(id)?.textContent.includes(t),[id,needle]);}catch(e){console.error('Wait failed:',id,needle,await page.evaluate(id=>({text:document.getElementById(id)?.textContent,hasExtension:!!document.getElementById('extendPlan'),controller:navigator.serviceWorker.controller?.state,planLength:JSON.parse(localStorage.getItem('triathlon-plan-v04')||'[]').length}),id),errors);throw e;}};
const cached=async page=>page.evaluate(async()=>await caches.keys());
const browserEvents=page=>{page.on('pageerror',e=>{errors.push(e.message);console.error('Page error:',e.message);});page.on('requestfailed',r=>console.error('Request failed:',r.url(),r.failure()));page.on('dialog',d=>d.accept());};
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch();
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,timezoneId:'America/New_York'});
 const page=await context.newPage();browserEvents(page);
 await page.goto(url);await waitText(page,'todaySummary','0 saved');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const oldCache=(await cached(page)).find(k=>k.startsWith('triathlon-shell-'));
 assert.ok(oldCache&&oldCache!=='triathlon-shell-v042-ab');
 const start=dayAdd(localDay(),-7),race=dayAdd(start,339);
 await nav(page,'settings');
 for(const [key,value] of Object.entries({ftp:'167',run5k:'29',swim100:'117',race,goal:'Synthetic browser fixture'}))await page.locator('#profile [name='+key+']').fill(value);
 await page.locator('#profile button').click();await waitText(page,'profileStatus','Saved on this device');
 await nav(page,'training');await page.locator('#planStart').fill(start);await page.locator('#generatePlan').click();
 await page.locator('#planList article').first().waitFor();
 assert.equal(await page.locator('#planList article').count(),28);
 const first=page.locator('#planList article').first();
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
 console.log('PASS: v0.4.1 seed, FIT/ZIP import, duplicate detection, edited plan and history');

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
 await page.waitForFunction(async()=>{const keys=await caches.keys();return navigator.serviceWorker.controller?.state==='activated'&&keys.includes('triathlon-shell-v042-ab')&&keys.filter(k=>k.startsWith('triathlon-shell-')).length===1;});
 console.log('Worker updated; cached index and script versions:',await page.evaluate(async()=>{
  const c=await caches.open('triathlon-shell-v042-ab');
  return {index:(await (await c.match('./')).text()).includes('id="extendPlan"'),planner:(await (await c.match('./planner-ui.mjs')).text()).includes('extendPlan')};
 }));
 await page.reload({waitUntil:'networkidle'});await waitText(page,'todaySummary','3 saved');
 assert.deepEqual(await plan(page),originalPlan);assert.deepEqual(await profile(page),originalProfile);
 assert.ok(!(await cached(page)).includes(oldCache));
 await nav(page,'training');await page.locator('#extendPlan').waitFor();
 assert.equal(await page.locator('#planList article').count(),28);
 await page.locator('#extendPlan').click();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('triathlon-plan-v04')).length>28);
 const extended=await plan(page);assert.deepEqual(extended.slice(0,28),originalPlan);
 assert.equal(new Set(extended.map(x=>x.id)).size,extended.length);
 await page.locator('#planBlock').selectOption('1');
 await page.locator('#planList article details summary').first().click();
 assert.ok(await page.locator('#planList article details[open] h4').first().isVisible());
 await page.locator('#planBlock').selectOption('0');
 await page.locator('#planList article details summary').first().click();
 assert.match(await page.locator('#planList article').first().textContent(),/completed/);
 await nav(page,'performance');assert.match(await page.locator('#performanceSummary').textContent(),/1 sessions/);
 console.log('PASS: real service-worker upgrade, original 28 records and profile retained, next block generated, detail and performance visible');

 // Offline persistence and extension; export a full backup without network.
 await context.setOffline(true);await page.reload();await waitText(page,'todaySummary','3 saved');
 assert.deepEqual(await plan(page),extended);
 await nav(page,'training');await page.locator('#extendPlan').click();
 await page.waitForFunction(n=>JSON.parse(localStorage.getItem('triathlon-plan-v04')).length>n,extended.length);
 const offlinePlan=await plan(page);
 assert.deepEqual(offlinePlan.slice(0,extended.length),extended);
 await nav(page,'settings');
 const downloadPromise=page.waitForEvent('download');await page.locator('#backup').click();const download=await downloadPromise;
 const backupPath=join(temp,'synthetic-export.json');await download.saveAs(backupPath);
 const backup=JSON.parse(readFileSync(backupPath,'utf8'));
 assert.equal(backup.version,2);assert.equal(backup.workouts.length,3);assert.deepEqual(backup.plan,offlinePlan);assert.deepEqual(backup.profile,originalProfile);
 console.log('PASS: offline reload, extension and full backup');

 // Restore into an independent empty browser profile; duplicates do not multiply.
 const fresh=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York'});
 const restored=await fresh.newPage();browserEvents(restored);await restored.goto(url);await waitText(restored,'todaySummary','0 saved');
 await nav(restored,'settings');await restored.locator('#restoreFile').setInputFiles(backupPath);
 await waitText(restored,'restoreStatus','Restored 3; duplicates 0');
 await waitText(restored,'todaySummary','3 saved');
 assert.deepEqual(await profile(restored),originalProfile);
 assert.deepEqual(await plan(restored),offlinePlan.map(x=>({...x,feedback:x.feedback??''})));
 await restored.locator('#restoreFile').setInputFiles(backupPath);
 await waitText(restored,'restoreStatus','Restored 0; duplicates 3');
 await nav(restored,'training');await restored.locator('#planBlock').selectOption('2');
 assert.ok(await restored.locator('#planList article').count()>0);
 assert.deepEqual(errors,[]);
 console.log('PASS: full backup restored in fresh profile, duplicate prevention, no page errors');
 await fresh.close();await context.close();
}finally{
 await browser?.close();server.kill();rmSync(temp,{recursive:true,force:true});
}
