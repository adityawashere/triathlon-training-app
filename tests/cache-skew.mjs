// Reproduce v0.6 iPhone report: fresh HTML but v0.5 application modules.
// Then keep stale unversioned scripts available while the v0.6.2 shell loads.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,readdirSync,readFileSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,basename} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {localDay,dayAdd} from '../planner.mjs';
const root=resolve('.'),tmp=mkdtempSync(join(tmpdir(),'triathlon-skew-')),live=join(tmp,'live'),old=join(tmp,'old');
mkdirSync(live);mkdirSync(old);
function archive(ref,dir){const file=join(tmp,'snapshot.tar');execFileSync('git',['archive','--format=tar','--output',file,ref]);execFileSync('tar',['-xf',file,'-C',dir]);rmSync(file);}
archive('b293063671e8287d9fcd0273cd58853e0cd0da33',live);archive('376461713f2a8bcf26bdb3867de6003b8264333a',old);
const server=spawn('python3',['-m','http.server','8124','--bind','127.0.0.1'],{cwd:live,stdio:'ignore'}),url='http://127.0.0.1:8124/';
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await (process.env.BROWSER_ENGINE==='webkit'?webkit:chromium).launch();
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York',serviceWorkers:'block'});
 let stale=0;
 await context.route('**/*',async route=>{
  const req=new URL(route.request().url()),name=basename(req.pathname);
  if(name==='sw.js')return route.abort(); // Isolate HTTP/module-cache skew.
  if(!req.search&&/\.(mjs|js)$/.test(name)&&existsSync(join(old,name))){stale++;return route.fulfill({body:readFileSync(join(old,name)),contentType:'application/javascript'});}
  return route.continue();
 });
 const page=await context.newPage();page.on('dialog',d=>d.accept());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));
 const nav=name=>page.locator('nav [data-tab='+name+']').click();
 assert.match(await page.locator('.private').textContent(),/v0\.6 ·/);
 await nav('settings');for(const [key,value] of Object.entries({ftp:'167',run5k:'29',swim100:'115',race:dayAdd(localDay(),339)}))await page.locator('#profile [name='+key+']').fill(value);
 await page.locator('#profile button').click();await page.waitForFunction(()=>document.querySelector('#profileStatus')?.textContent.includes('Saved on this device'));
 await nav('training');await page.locator('#planStart').fill(localDay());await page.locator('#generatePlan').click();
 await page.locator('#planList article').first().waitFor();
 await page.locator('#manualForm [name=minutes]').fill('30');await page.locator('#manualForm [name=distance]').fill('3');await page.locator('#manualForm button').click();
 await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('1 saved'));
 const saved=await page.evaluate(()=>({profile:localStorage.getItem('triathlon-profile'),plan:localStorage.getItem('triathlon-plan-v04')}));
 await nav('calendar');assert.equal(await page.locator('nav [data-tab=calendar]').getAttribute('aria-pressed'),'true');assert.ok(await page.locator('#calendar').isHidden());
 assert.ok(stale>0);console.log('REPRODUCED: v0.6 header, selected Calendar, blank calendar panel using stale v0.5 modules');
 for(const file of readdirSync(root)){if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(file))cpSync(join(root,file),join(live,file));}
 const before=stale;await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('1 saved'));
 assert.match(await page.locator('.private').textContent(),/v0\.6\.3\.1/);
 assert.ok(await page.locator('#appBootStatus').isHidden());
 assert.deepEqual(await page.evaluate(()=>({profile:localStorage.getItem('triathlon-profile'),plan:localStorage.getItem('triathlon-plan-v04')})),saved);
 await nav('calendar');assert.ok(await page.locator('#calendar').isVisible());assert.equal(await page.locator('#calGrid .cal-day').count(),7);
 await page.locator('[data-cal-view=month]').click();assert.ok(await page.locator('#calGrid .cal-day').count()>=28);
 await page.locator('[data-cal-view=day]').click();assert.ok(await page.locator('#calAgenda').isVisible());
 assert.equal(stale,before,'Hotfix must not request any unversioned executable modules');
 assert.deepEqual(errors,[]);console.log('PASS: v0.6.3.1 prevents stale-script skew, retains workout and plan data, and renders all three calendar views');
 await context.close();
}finally{await browser?.close();server.kill();rmSync(tmp,{recursive:true,force:true});}
