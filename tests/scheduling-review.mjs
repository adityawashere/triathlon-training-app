// Focused v0.6.2.1 acceptance test: a previously configured v0.6.2
// personal calendar survives upgrade; selective review and manual edits are real UI actions.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,cpSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import * as cal from '../calendar.mjs';
import {makePlan,dayAdd,localDay} from '../planner.mjs';
import {personalDefaults} from '../logistics.mjs';
const temp=mkdtempSync(join(tmpdir(),'triathlon-review-')),root=resolve('.');
execFileSync('git',['archive','--format=tar','--output',join(temp,'baseline.tar'),'35846cde5466d98d5ddcf7aa45945ce049b4c5a7']);
execFileSync('tar',['-xf',join(temp,'baseline.tar'),'-C',temp]);rmSync(join(temp,'baseline.tar'));
const server=spawn('python3',['-m','http.server','8125','--bind','127.0.0.1'],{cwd:temp,stdio:'ignore'}),url='http://127.0.0.1:8125/';
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await (process.env.BROWSER_ENGINE==='webkit'?webkit:chromium).launch();
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York'});
 const page=await context.newPage(),errors=[];
 let declineNext=false;page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{if(declineNext){declineNext=false;return d.dismiss();}return d.accept();});
 const state=()=>page.evaluate(()=>({plan:JSON.parse(localStorage.getItem('triathlon-plan-v04')),calendar:JSON.parse(localStorage.getItem('triathlon-calendar-v06'))}));
 const waitStatus=t=>page.waitForFunction(t=>document.querySelector('#calStatus')?.textContent.includes(t),t);
 const anchor=cal.monday(dayAdd(localDay(),21)),all=makePlan(anchor),plan=[all[0],all[1],all[2],all[6]];
 const logistics={...personalDefaults(),enabled:true,locks:[all[6].id],recovery:[{date:dayAdd(anchor,3),activity:'rest',done:true}]};
 const original=cal.cleanCalendar({...cal.emptyCalendar(),logistics});
 const first=cal.candidates(plan,original,all[0].id,{today:localDay(),now:Date.now()},1)[0];assert.ok(first);
 const placed=cal.applyPlacement(plan,original,all[0].id,first,{today:localDay(),now:Date.now()});
 await page.goto(url);await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.querySelector('#todaySummary')?.textContent.includes('0 saved'));
 await page.evaluate(({plan,calendar})=>{localStorage.setItem('triathlon-plan-v04',JSON.stringify(plan));localStorage.setItem('triathlon-calendar-v06',JSON.stringify(calendar));},placed);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));
 assert.deepEqual(await state(),placed);
 for(const file of readdirSync(root))if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(file))cpSync(join(root,file),join(temp,file));
 await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration(),old=navigator.serviceWorker.controller;
  const changed=new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));await reg.update();
  if(navigator.serviceWorker.controller===old)await Promise.race([changed,new Promise((_,reject)=>setTimeout(()=>reject(Error('New worker did not take control')),15000))]);});
 await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.release==='0632'&&document.querySelector('#todaySummary')?.textContent.includes('0 saved'));
 assert.deepEqual(await state(),placed);
 await page.locator('nav [data-tab=calendar]').click();await page.locator('#calDate').fill(anchor);
 await page.locator('#personalMode').selectOption('repair');await page.locator('#calSuggestWeek').click();
 const options=page.locator('#calProposal .cal-option');await options.first().waitFor();
 assert.equal(await options.count(),2);
 assert.deepEqual(await state(),placed);
 // Review separately and dismiss; then decline the second weekly group.
 await options.first().getByRole('button',{name:'Review separately / edit'}).click();
 await page.getByRole('button',{name:'Review exact time'}).waitFor();
 await page.getByRole('button',{name:'Back to weekly review'}).click();assert.deepEqual(await state(),placed);
 assert.equal(await options.count(),2);
 await options.nth(0).locator('input[type=checkbox]').check();
 await options.nth(1).locator('input[type=checkbox]').uncheck();
 await page.getByRole('button',{name:'Approve weekly placements'}).click();await waitStatus('Weekly placements saved.');
 const partial=await state();assert.equal(partial.calendar.assignments.length,2);assert.equal(partial.calendar.assignments.some(x=>x.id===all[6].id),false);
 assert.deepEqual(partial.calendar.assignments.find(x=>x.id===all[0].id),placed.calendar.assignments[0]);
 const assignment=partial.calendar.assignments.find(x=>x.id!==all[0].id),session=partial.plan.find(x=>x.id===assignment.id);
 const reduced=session.minutes-5;assert.ok(reduced>=5);
 await page.locator('#calDate').fill(assignment.date);
 const card=page.locator('#calAgenda [data-session="'+session.id+'"]');
 await card.getByRole('button',{name:'Edit schedule'}).click();
 const mins=page.getByLabel('Workout duration (min)',{exact:true});
 await mins.waitFor();assert.equal(Number(await mins.inputValue()),session.minutes);
 await mins.fill(String(reduced));await page.getByRole('button',{name:'Review exact time'}).click();
 await page.getByRole('button',{name:'Confirm edited time'}).waitFor();assert.deepEqual(await state(),partial);
 declineNext=true;await page.getByRole('button',{name:'Confirm edited time'}).click();await waitStatus('No schedule changes made.');
 assert.deepEqual(await state(),partial);assert.ok(await mins.isVisible());
 await page.getByRole('button',{name:'Dismiss / keep current'}).click();assert.deepEqual(await state(),partial);
 await card.getByRole('button',{name:'Edit schedule'}).click();await mins.fill(String(reduced));
 await page.getByRole('button',{name:'Review exact time'}).click();await page.getByRole('button',{name:'Confirm edited time'}).click();await waitStatus('Schedule saved locally.');
 const final=await state();assert.equal(final.plan.find(x=>x.id===session.id).minutes,reduced);assert.equal(final.calendar.assignments.find(x=>x.id===session.id).minutes,reduced);
 assert.deepEqual(final.plan.filter(x=>x.id!==session.id),partial.plan.filter(x=>x.id!==session.id));
 assert.deepEqual(final.calendar.logistics,original.logistics);assert.ok(final.calendar.undo);
 // Reopen offline; neither original nor approved data nor dark default is lost.
 await context.setOffline(true);await page.reload();await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));
 assert.deepEqual(await state(),final);assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 assert.deepEqual(errors,[]);console.log('PASS: personalized v0.6.2 upgrade, selective weekly approval, separate review/dismiss, explicit shorter duration, rejected/locked sessions preserved, offline persistence.');
 await context.close();
}finally{await browser?.close();server.kill();rmSync(temp,{recursive:true,force:true});}
