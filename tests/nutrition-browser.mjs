// Synthetic same-origin upgrade, nutrition workflow and fresh backup restore.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,cpSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {makePlan,localDay,dayAdd} from '../planner.mjs';
import {emptyCalendar} from '../calendar.mjs';
import {emptyRecovery} from '../recovery.mjs';
import {weekStart} from '../nutrition.mjs';
const root=resolve('.'),temp=mkdtempSync(join(tmpdir(),'nutrition-upgrade-'));
if(process.env.TRIATHLON_BASELINE_DIR){for(const file of readdirSync(process.env.TRIATHLON_BASELINE_DIR))if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(file))cpSync(join(process.env.TRIATHLON_BASELINE_DIR,file),join(temp,file));}
else{execFileSync('git',['archive','--format=tar','--output',join(temp,'old.tar'),'7bd47006250d8ee2f5cd4a8048fb947bec566600']);execFileSync('tar',['-xf',join(temp,'old.tar'),'-C',temp]);rmSync(join(temp,'old.tar'))}
const server=spawn('python3',['-m','http.server','8129','--bind','127.0.0.1'],{cwd:temp,stdio:'ignore'}),url='http://127.0.0.1:8129/';
let browser;
const engine=process.env.BROWSER_ENGINE||'chromium';
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await (engine==='webkit'?webkit:chromium).launch(process.env.BROWSER_EXECUTABLE_PATH?{executablePath:process.env.BROWSER_EXECUTABLE_PATH,args:['--no-sandbox']}:{});
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York',acceptDownloads:true});const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e)});page.on('dialog',d=>d.accept());
 const day=localDay(),week=weekStart(day),plan=makePlan(day),profile={ftp:'150'},recovery=emptyRecovery(),calendar=emptyCalendar();
 const saved=async p=>p.evaluate(()=>Object.fromEntries(['triathlon-profile','triathlon-plan-v04','triathlon-recovery-v05','triathlon-calendar-v06','triathlon-appearance'].map(k=>[k,localStorage.getItem(k)])));
 const state=async p=>p.evaluate(()=>JSON.parse(localStorage.getItem('triathlon-nutrition-v07')||'null'));
 const nav=async(p,t)=>p.locator('nav [data-tab='+t+']').click();
 const status=t=>page.waitForFunction(t=>document.querySelector('#nutritionStatus')?.textContent.includes(t),t);
 await page.goto(url);await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.documentElement.dataset.release==='0632');
 await page.evaluate(({plan,profile,recovery,calendar})=>{for(const [k,v] of Object.entries({'triathlon-plan-v04':plan,'triathlon-profile':profile,'triathlon-recovery-v05':recovery,'triathlon-calendar-v06':calendar}))localStorage.setItem(k,JSON.stringify(v));localStorage.setItem('triathlon-appearance','dark');},{plan,profile,recovery,calendar});
 await page.reload();await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));const old=await saved(page);
 for(const file of readdirSync(root))if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(file))cpSync(join(root,file),join(temp,file));
 await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration(),prior=navigator.serviceWorker.controller;const changed=new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));await reg.update();if(navigator.serviceWorker.controller===prior)await Promise.race([changed,new Promise((_,reject)=>setTimeout(()=>reject(Error('Update activation failed')),15000))]);});
 await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.release==='070'&&document.querySelector('#todaySummary')?.textContent.includes('0 saved'));assert.deepEqual(await saved(page),old);
 await nav(page,'nutrition');await page.locator('#nutritionTargets').getByText(/Enter a dated weight/).waitFor();await page.locator('summary').filter({hasText:'Weight and dietary preferences'}).click();await page.locator('#weightForm [name=date]').fill(day);await page.locator('#weightForm [name=lb]').fill('176');await page.locator('#weightForm button').click();await status('Dated weight saved');assert.equal((await state(page)).weights.length,1);
 await page.locator('#recipeEditor > summary').click();const f=page.locator('#recipeForm');
 for(const [k,v] of Object.entries({name:'Synthetic rice bowl',source:'https://example.com/recipe',servings:'4',ingredients:'2 onions\n1 1/2 cups rice\n1 lb chicken\n1 can beans',prep:'10',cook:'20'}))await f.locator('[name='+k+']').fill(v);
 await f.locator('[name=meal]').selectOption('Dinner');await f.locator('[name=suitable]').check();await f.locator('[name=batch]').check();await f.locator('#ingredientPreview').click();await page.locator('#ingredientReview').getByText(/1 require/).waitFor();await f.getByRole('button',{name:'Save recipe'}).click();await status('Recipe saved');const recipe=(await state(page)).recipes[0];
 // Add cooked batch, then leftover meal. Grocery quantities count only the batch.
 await page.locator('#mealEditor > summary').click();const mf=page.locator('#mealForm');
 await mf.locator('[name=date]').fill(week);await mf.locator('[name=recipeId]').selectOption(recipe.id);await mf.locator('[name=slot]').selectOption('Dinner');await mf.locator('[name=servings]').fill('2');await mf.locator('[name=batch]').fill('4');await mf.getByRole('button',{name:'Save meal'}).click();await status('Meal saved');let cooked=(await state(page)).meals[0];
 await mf.locator('[name=date]').fill(dayAdd(week,1));await mf.locator('[name=recipeId]').selectOption(recipe.id);await mf.locator('[name=slot]').selectOption('Lunch');await mf.locator('[name=servings]').fill('2');await mf.locator('[name=mode]').selectOption('leftover');await mf.locator('[name=from]').selectOption(cooked.id);await mf.getByRole('button',{name:'Save meal'}).click();await status('Meal saved');assert.equal((await state(page)).meals.length,2);
 const groceries=page.locator('#groceryItems');await groceries.getByText('2 onion',{exact:true}).waitFor();await groceries.getByText('1.5 cup rice',{exact:true}).waitFor();await groceries.getByText(/1 can beans.*review quantity/).waitFor();
 await groceries.getByLabel('Shopping status: 2 onion',{exact:true}).selectOption('pantry');await status('Shopping status saved');assert.equal((await page.locator('#groceryCopy').inputValue()).includes('2 onion'),false);
 await page.locator('#suggestDinners').click();await page.locator('#nutritionSuggestion').getByRole('button',{name:'Save suggested dinners'}).waitFor();assert.equal((await state(page)).meals.length,2);await page.locator('#nutritionSuggestion').getByRole('button',{name:'Dismiss suggestions'}).click();
 // Check visible form fields across iPhone widths, including WebKit native dates.
 for(const width of [320,390,430,768]){await page.setViewportSize({width,height:844});await page.locator('#recipeEditor').evaluate(e=>e.open=true);await page.locator('#mealEditor').evaluate(e=>e.open=true);const fits=await page.locator('#nutrition input:not([type=checkbox]),#nutrition textarea,#nutrition select').evaluateAll(xs=>xs.filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=document.documentElement.clientWidth+1}));assert.equal(fits,true,'fields fit '+width);}
 await page.setViewportSize({width:390,height:844});const current=await state(page);await ctx.setOffline(true);await page.reload();await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));await nav(page,'nutrition');assert.deepEqual(await state(page),current);assert.deepEqual(await saved(page),old);await page.locator('#recipeList').getByText('Synthetic rice bowl').waitFor();await ctx.setOffline(false);
 await nav(page,'settings');const downloadPromise=page.waitForEvent('download');await page.locator('#backup').click();const download=await downloadPromise;const file=await download.path();const backup=JSON.parse(readFileSync(file,'utf8'));assert.equal(backup.version,5);assert.deepEqual(backup.nutrition,current);assert.deepEqual(backup.plan,plan);
 const fresh=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,timezoneId:'America/New_York'});const p=await fresh.newPage();p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));await nav(p,'settings');await p.locator('#restoreFile').setInputFiles(file);await p.waitForFunction(()=>document.querySelector('#restoreStatus')?.textContent.includes('Restored'));assert.deepEqual(await state(p),current);await nav(p,'nutrition');await p.locator('#recipeList').getByText('Synthetic rice bowl').waitFor();assert.deepEqual(errors,[]);await fresh.close();await ctx.close();
 console.log('PASS: accepted v0.6.3.2 upgrade, weight range, recipe import, batch/leftovers, grocery pantry, suggestion preview/dismiss, phone layouts, offline persistence and v5 backup restore.');
}finally{await browser?.close();server.kill();rmSync(temp,{recursive:true,force:true})}
