// Mock Google's hosted script + REST responses. No real account or events used.
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {mkdtempSync,cpSync,readdirSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn,execFileSync} from 'node:child_process';
import {makePlan,localDay,dayAdd} from '../planner.mjs';
import {monday,emptyCalendar,wallTime,iso,publication} from '../calendar.mjs';
import {emptyNutrition} from '../nutrition.mjs';
import {emptyRecovery} from '../recovery.mjs';
const root=resolve('.'),temp=mkdtempSync(join(tmpdir(),'google-sync-'));
if(process.env.TRIATHLON_BASELINE_DIR){for(const f of readdirSync(process.env.TRIATHLON_BASELINE_DIR))cpSync(join(process.env.TRIATHLON_BASELINE_DIR,f),join(temp,f));}
else{execFileSync('git',['archive','--format=tar','--output',join(temp,'old.tar'),'cdd71b45c24cb48c3b5571714b45a00f905cfc45']);execFileSync('tar',['-xf',join(temp,'old.tar'),'-C',temp]);rmSync(join(temp,'old.tar'));}
const server=spawn('python3',['-m','http.server','8130','--bind','127.0.0.1'],{cwd:temp,stdio:'ignore'}),url='http://127.0.0.1:8130/';
let browser;
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await (process.env.BROWSER_ENGINE==='webkit'?webkit:chromium).launch(process.env.BROWSER_EXECUTABLE_PATH?{executablePath:process.env.BROWSER_EXECUTABLE_PATH,args:['--no-sandbox']}:{});const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/New_York',acceptDownloads:true});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e)});page.on('dialog',d=>d.accept());
 let requests=[],written=[],events=[],partial=false,gisLoads=0;const day=dayAdd(monday(localDay()),7),last=dayAdd(day,6);
 const mockGIS="window.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:()=>setTimeout(()=>c.callback({access_token:'synthetic-memory-token',expires_in:3600,scope:c.scope}),0)})}}};";
 const respond=({url,method,authorization,b})=>{
  const u=new URL(url),path=u.pathname.slice('/calendar/v3'.length);
  assert.equal(authorization,'Bearer synthetic-memory-token','Only mocked Google OAuth tokens may reach REST');
  requests.push({path,method,b});
  let data;
  if(path==='/users/me/calendarList')data={items:[{id:'primary-synthetic',summary:'Personal test',primary:true,accessRole:'owner'},{id:'work-synthetic',summary:'Work test',accessRole:'reader'},{id:'training-synthetic',summary:'70.3 Training',accessRole:'owner'},{id:'holiday-synthetic',summary:'US holidays',accessRole:'reader'}]};
  else if(path==='/freeBusy'){assert(!b.items.some(i=>['training-synthetic','holiday-synthetic'].includes(i.id)));data={calendars:Object.fromEntries(b.items.map(i=>[i.id,partial&&i.id==='work-synthetic'?{errors:[{reason:'forbidden'}]}:{busy:[]}]))};}
  else if(path==='/calendars/primary-synthetic/events')data={items:[{summary:'Work trip: synthetic private title',start:{date:dayAdd(day,4)},end:{date:dayAdd(day,6)}}]};
  else if(path==='/calendars/work-synthetic/events')data={items:[]};
  else if(path==='/calendars/training-synthetic/events'&&method==='GET')data={items:events};
  else if(path==='/calendars/training-synthetic/events'&&method==='POST'){written.push({method,b});const e={...b,status:'confirmed',etag:'test-etag',organizer:{self:true}};events.push(e);data=e;}
  else if(path.startsWith('/calendars/training-synthetic/events/')&&method==='GET')data=events.find(e=>path.endsWith('/'+e.id));
  else throw Error('unexpected network '+method+' '+path);
  return data;
 };
 // WebKit can bypass Playwright network routes for SW-controlled pages.
 // Install a narrowly scoped test double before app boot. Keep Chromium's
 // network interception to exercise the real CSP and HTTP request path.
 if(process.env.BROWSER_ENGINE==='webkit'){
  await ctx.exposeBinding('__testGISLoaded',()=>{gisLoads++;});
  await ctx.exposeBinding('__testCalendarAPI',(_source,request)=>respond(request));
  await ctx.addInitScript(()=>{
   const nativeAppend=HTMLHeadElement.prototype.append,nativeFetch=window.fetch.bind(window);
   HTMLHeadElement.prototype.append=function(...nodes){
    const keep=[];
    for(const node of nodes){
     if(node instanceof HTMLScriptElement&&node.src==='https://accounts.google.com/gsi/client'){
      window.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:()=>setTimeout(()=>c.callback({access_token:'synthetic-memory-token',expires_in:3600,scope:c.scope}),0)})}}};
      window.__testGISLoaded().then(()=>node.dispatchEvent(new Event('load')));
     }else keep.push(node);
    }
    if(keep.length)nativeAppend.apply(this,keep);
   };
   window.fetch=async(input,init)=>{
    const url=new URL(input instanceof Request?input.url:String(input),location.href);
    if(url.origin==='https://www.googleapis.com'&&url.pathname.startsWith('/calendar/v3/')){
     const h=new Headers(init?.headers),data=await window.__testCalendarAPI({url:url.href,method:init?.method||'GET',authorization:h.get('authorization'),b:init?.body?JSON.parse(init.body):null});
     return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
    }
    return nativeFetch(input,init);
   };
  });
 }else{
  await ctx.route('https://accounts.google.com/gsi/client',r=>{gisLoads++;return r.fulfill({contentType:'application/javascript',body:mockGIS});});
  await ctx.route('https://www.googleapis.com/calendar/v3/**',async r=>{
   const req=r.request(),method=req.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type,if-match','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(method==='OPTIONS')return r.fulfill({status:204,headers});
   const data=respond({url:req.url(),method,authorization:(await req.allHeaders()).authorization,b:req.postDataJSON()});
   return r.fulfill({json:data,headers});
  });
 }
 const nav=t=>page.locator('nav [data-tab='+t+']').click(),status=async t=>{try{await page.waitForFunction(t=>document.querySelector('#googleStatus')?.textContent.includes(t),t);}catch(e){console.error('Google status waiting for',t,await page.locator('#googleStatus').textContent(),'API',requests.map(x=>[x.path,x.method]),'GIS loaded',gisLoads);throw e;}};
 const plan=makePlan(day),s=plan[0],calendar=emptyCalendar(),profile={ftp:'150'},nutrition=emptyNutrition();calendar.assignments=[{id:s.id,date:s.date,start:iso(wallTime(s.date,390)),minutes:s.minutes}];
 const keys=['triathlon-plan-v04','triathlon-profile','triathlon-calendar-v06','triathlon-recovery-v05','triathlon-nutrition-v07'];
 await page.goto(url);await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.documentElement.dataset.release==='070');
 await page.evaluate(({plan,calendar,profile,nutrition,recovery})=>{for(const [k,v] of Object.entries({'triathlon-plan-v04':plan,'triathlon-profile':profile,'triathlon-calendar-v06':calendar,'triathlon-recovery-v05':recovery,'triathlon-nutrition-v07':nutrition}))localStorage.setItem(k,JSON.stringify(v));},{plan,calendar,profile,nutrition,recovery:emptyRecovery()});
 const saved=()=>page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),keys),old=await saved();
 for(const f of readdirSync(root))if(/\.(mjs|js|html|css|webmanifest|fit|zip)$/.test(f))cpSync(join(root,f),join(temp,f));
 await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration(),prior=navigator.serviceWorker.controller;const changed=new Promise(r=>navigator.serviceWorker.addEventListener('controllerchange',r,{once:true}));await reg.update();if(navigator.serviceWorker.controller===prior)await Promise.race([changed,new Promise((_,rej)=>setTimeout(()=>rej(Error('worker upgrade timeout')),15000))]);});
 await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.release==='080'&&document.querySelector('#todaySummary')?.textContent.includes('0 saved'));assert.deepEqual(await saved(),old);assert.equal(requests.length,0);assert.equal(gisLoads,0);
 await nav('calendar');await page.locator('#calDate').fill(day);await page.locator('#calDate').dispatchEvent('change');await page.locator('#calendarBusy > summary').click();await page.locator('#googleDirect > summary').click();
 await page.locator('#googleClientId').fill('12345-synthetic.apps.googleusercontent.com');await page.locator('#googleReadContext').check();await page.locator('#googleWrite').check();
 await page.locator('#googlePrepare').click();await status('Google sign-in ready');assert.equal(gisLoads,1);await page.locator('#googleConnect').click();await status('Choose your personal/work calendars');
 await page.locator('#googleCalendarList input[value=work-synthetic]').check();assert(await page.locator('#googleCalendarList input[value=training-synthetic]').isDisabled());assert(await page.locator('#googleCalendarList input[value=holiday-synthetic]').isDisabled());
 await page.locator('#googleConfirmSelection').click();await status('Calendar selection saved');await page.locator('#googleRefresh').click();await status('Google returned 2/2');
 await page.locator('#calImportReview').getByText(/complete coverage/).waitFor();assert.deepEqual(await saved(),old);await page.locator('#calImportReview').getByRole('button',{name:'Import reviewed availability & contexts'}).click();
 await page.waitForFunction(()=>document.querySelector('#calImportStatus')?.textContent.includes('Availability imported'));const after=JSON.parse((await saved())['triathlon-calendar-v06']);assert.equal(after.snapshot.coverage,'complete');assert.equal(after.contexts[0].kind,'travel');assert.equal(after.contexts[0].start,dayAdd(day,4));
 assert.equal(after.contexts[0].access.pool,false);
 await page.locator('#googleAuto').check();await page.locator('#googleConfirmSelection').click();await status('Calendar selection saved');await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await status('Availability refreshed automatically');assert.equal(JSON.parse((await saved())['triathlon-calendar-v06']).snapshot.coverage,'complete');assert(!JSON.stringify(after).includes('synthetic private title'));assert(!JSON.stringify(await page.evaluate(()=>({...localStorage}))).includes('synthetic-memory-token'));
 for(const width of [320,390,430]){await page.setViewportSize({width,height:844});assert(await page.locator('#googleDirect input:not([type=checkbox]),#googleDirect button').evaluateAll(xs=>xs.filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().right<=document.documentElement.clientWidth+1)));}await page.setViewportSize({width:390,height:844});
 // Fresh Google Free/Busy failure must not erase the saved snapshot.
 partial=true;await page.locator('#googleRefresh').click();await status('Google returned 1/2');assert.equal(JSON.parse((await saved())['triathlon-calendar-v06']).snapshot.coverage,'partial');await page.locator('#calImportReview').getByRole('button',{name:'Dismiss calendar import'}).click();partial=false;
 await page.locator('#googleRefresh').click();await status('Google returned 2/2');await page.locator('#calImportReview').getByRole('button',{name:'Import reviewed availability & contexts'}).click();await page.waitForFunction(()=>document.querySelector('#calImportStatus')?.textContent.includes('Availability imported'));
 // Direct publishing only if approved, and a second review does not duplicate.
 await page.locator('#calendarPublish > summary').click();const actual=JSON.parse((await saved())['triathlon-calendar-v06']);assert(publication(plan,actual,profile,day,last).events.length>0,'synthetic publish fixture must be eligible');
 await page.locator('#googlePublishPreview').click();await page.locator('#googlePublishReview').getByRole('button',{name:'Approve and publish these workouts'}).waitFor();assert.equal(written.length,0);await page.locator('#googlePublishReview').getByRole('button',{name:'Dismiss publishing review'}).click();assert.equal(written.length,0);
 await page.locator('#googlePublishPreview').click();await page.locator('#googlePublishReview').getByRole('button',{name:'Approve and publish these workouts'}).click();await page.waitForFunction(()=>document.querySelector('#googlePublishStatus')?.textContent.includes('Publishing complete'));assert.equal(written.length,1);assert.equal(JSON.parse((await saved())['triathlon-calendar-v06']).receipts.length,1);
 await page.locator('#googlePublishPreview').click();await page.waitForFunction(()=>document.querySelector('#googlePublishStatus')?.textContent.includes('No new or changed'));assert.equal(written.length,1);
 await nav('settings');const dl=page.waitForEvent('download');await page.locator('#backup').click();const b=JSON.parse(readFileSync(await (await dl).path(),'utf8'));assert.equal(b.version,5);assert(!JSON.stringify(b).includes('primary-synthetic'));assert(!JSON.stringify(b).includes('synthetic-memory-token'));assert.deepEqual(b.nutrition,nutrition);
 await ctx.setOffline(true);await page.reload();await page.waitForFunction(()=>document.querySelector('#todaySummary')?.textContent.includes('0 saved'));await nav('calendar');await page.locator('#calendarBusy > summary').click();await page.locator('#googleDirect > summary').click();assert(await page.locator('#googleRefresh').isDisabled());assert.equal(written.length,1);assert.deepEqual(errors,[]);
 console.log('PASS: v0.7 upgrade, mocked Google OAuth, list/exclusions, read review/partial, travel privacy, approval-only dedicated publish and dedup, responsive layout, token-free backup and offline reload.');
 await ctx.close();
}finally{await browser?.close();server.kill();rmSync(temp,{recursive:true,force:true});}
