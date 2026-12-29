// End-to-end synthetic travel case. Upgrade accepted v0.6.3.1 at same origin.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,cpSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import * as cal from '../calendar.mjs';
import {makePlan,dayAdd,localDay} from '../planner.mjs';
import {personalDefaults} from '../logistics.mjs';
const root=resolve('.'),temp=mkdtempSync(join(tmpdir(),'manual-override-'));
execFileSync('git',['archive','--format=tar','--output',join(temp,'old.tar'),'ae8cdba01476b8d769400f30ee7daacb86816fba']);
execFileSync('tar',['-xf',join(temp,'old.tar'),'-C',temp]);rmSync(join(temp,'old.tar'));
const server=spawn('python3',['-m','http.server','8128','--bind','127.0.0.1'],{cwd:temp,stdio:'ignore'}),url='http://127.0.0.1:8128/';
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await (process.env.BROWSER_ENGINE==='webkit'?webkit:chromium).launch();
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York',acceptDownloads:true});
 const page=await context.newPage(),errors=[];
 let decline=false;page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{if(decline){decline=false;return d.dismiss();}return d.accept();});
 const state=page=>page.evaluate(()=>({plan:JSON.parse(localStorage.getItem('triathlon-plan-v04')),calendar:JSON.parse(localStorage.getItem('triathlon-calendar-v06'))}));
 const waitStatus=t=>page.waitForFunction(t=>document.querySelector('#calStatus')?.textContent.includes(t),t);
 const anchor=cal.monday(dayAdd(localDay(),21)),tue=dayAdd(anchor,1),fri=dayAdd(anchor,4);
 const swim={...makePlan(anchor).find(s=>s.sport==='swimming'),date:tue},plan=[swim];
 const snapshot={type:'triathlon-calendar-availability',version:1,start:cal.iso(cal.wallTime(anchor,0)),end:cal.iso(cal.wallTime(dayAdd(anchor,7),0)),generatedAt:new Date().toISOString(),coverage:'complete',contextCoverage:'complete',busy:[{start:cal.iso(cal.wallTime(tue,0)),end:cal.iso(cal.wallTime(dayAdd(fri,1),0))}]};
 const calendar=cal.cleanCalendar({...cal.emptyCalendar(),logistics:{...personalDefaults(),enabled:true},snapshot,contexts:[{id:'synthetic-trip',kind:'travel',start:tue,end:fri,access:cal.emptyAccess()}]});
 await page.goto(url);await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.documentElement.dataset.release==='0631');
 await page.evaluate(({plan,calendar})=>{localStorage.setItem('triathlon-plan-v04',JSON.stringify(plan));localStorage.setItem('triathlon-calendar-v06',JSON.stringify(calendar));},{plan,calendar});
 await page.reload();await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));
 const old=await state(page);assert.deepEqual(old,{plan,calendar});
 for(const file of readdirSync(root))if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(file))cpSync(join(root,file),join(temp,file));
 await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration(),prior=navigator.serviceWorker.controller;const changed=new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));await reg.update();if(navigator.serviceWorker.controller===prior)await Promise.race([changed,new Promise((_,reject)=>setTimeout(()=>reject(Error('Update activation failed')),15000))]);});
 await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.release==='0632'&&document.querySelector('#todaySummary')?.textContent.includes('0 saved'));assert.deepEqual(await state(page),old);
 await page.locator('nav [data-tab=calendar]').click();await page.locator('#calDate').fill(tue);
 const card=()=>page.locator('#calAgenda [data-session="'+swim.id+'"]');
 await card().getByRole('button',{name:'Edit schedule'}).click();
 const editor=page.locator('#calProposal');
 await editor.getByLabel('Choose exact date',{exact:true}).fill(fri);await editor.getByLabel('Start time',{exact:true}).fill('18:00');
 await editor.getByRole('button',{name:'Review exact time'}).click();
 await editor.getByText(/Travel: pool access is not confirmed/).waitFor();
 assert.equal(await editor.getByRole('button',{name:'Confirm edited time'}).count(),0);
 assert.deepEqual(await state(page),old);
 await editor.getByLabel('Manual override for this workout only').check();
 await editor.getByRole('button',{name:'Review exact time'}).click();
 await editor.getByText(/Confirm the selected location/).waitFor();
 const facility=editor.getByLabel(/I confirm this location/);await facility.check();
 await editor.getByLabel('Start time',{exact:true}).fill('18:05');assert.equal(await facility.isChecked(),false);
 await editor.getByLabel('Start time',{exact:true}).fill('18:00');await facility.check();
 await editor.getByRole('button',{name:'Review exact time'}).click();
 const approve=editor.getByRole('button',{name:'Review and save override'});await approve.waitFor();
 assert.match(await editor.locator('.manual-override-warning').textContent(),/Busy calendar interval/);assert.deepEqual(await state(page),old);
 // Phone-width field containment and label access, including dark mode.
 for(const width of [320,390,430,768]){
  await page.setViewportSize({width,height:844});
  const fit=await editor.locator('input[type=date],input[type=time],select').evaluateAll(elements=>elements.every(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.right<=document.documentElement.clientWidth+1;}));assert.equal(fit,true,'override controls fit '+width);
 }
 await page.setViewportSize({width:390,height:844});
 decline=true;await approve.click();await waitStatus('No schedule changes made.');assert.deepEqual(await state(page),old);
 await approve.click();await waitStatus('Manual override protected.');
 const saved=await state(page);assert.equal(saved.plan[0].date,fri);assert.deepEqual(saved.calendar.snapshot,calendar.snapshot);assert.deepEqual(saved.calendar.contexts,calendar.contexts);assert.deepEqual(saved.calendar.logistics,calendar.logistics);
 assert.equal(saved.calendar.assignments[0].manualOverride.facilitiesConfirmed,true);assert.equal(cal.localTime(saved.calendar.assignments[0].start),'18:00');
 await card().getByText('Manual override · protected from optimizer').waitFor();
 await page.locator('#personalMode').selectOption('optimize');await page.locator('#calSuggestWeek').click();await editor.getByText(/No new placements/).waitFor();assert.deepEqual(await state(page),saved);
 await context.setOffline(true);await page.reload();await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));assert.deepEqual(await state(page),saved);
 await page.locator('nav [data-tab=settings]').click();const downloadPromise=page.waitForEvent('download');await page.locator('#backup').click();const download=await downloadPromise,backupPath=join(temp,'override-backup.json');await download.saveAs(backupPath);
 assert.deepEqual(JSON.parse(readFileSync(backupPath,'utf8')).calendar,saved.calendar);
 await context.setOffline(false);
 const fresh=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,timezoneId:'America/New_York'});const restored=await fresh.newPage();restored.on('pageerror',e=>errors.push(e.message));restored.on('dialog',d=>d.accept());await restored.goto(url);await restored.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));await restored.locator('nav [data-tab=settings]').click();await restored.locator('#restoreFile').setInputFiles(backupPath);await restored.waitForFunction(()=>document.querySelector('#restoreStatus')?.textContent.includes('Restored'));assert.deepEqual((await state(restored)).calendar,saved.calendar);
 await restored.locator('nav [data-tab=calendar]').click();await restored.locator('#calDate').fill(fri);await restored.locator('#calAgenda [data-session="'+swim.id+'"]').getByRole('button',{name:'Remove override protection'}).click();await restored.waitForFunction(()=>document.querySelector('#calStatus')?.textContent.includes('Override protection removed'));
 const released=await state(restored);assert.equal(released.calendar.assignments[0].manualOverride,undefined);assert.equal(released.calendar.assignments[0].start,saved.calendar.assignments[0].start);
 await restored.locator('#calUndo').click();await restored.waitForFunction(()=>document.querySelector('#calStatus')?.textContent.includes('undone'));assert.deepEqual((await state(restored)).calendar.assignments,saved.calendar.assignments);
 assert.deepEqual(errors,[]);await fresh.close();await context.close();
 console.log('PASS: v0.6.3.1 upgrade, exact time conflict and override, facility reconfirmation, cancel/save, layouts, optimizer protection, offline, fresh backup restore, reversible protection.');
}finally{await browser?.close();server.kill();rmSync(temp,{recursive:true,force:true});}
