import assert from 'node:assert/strict';
import {SCOPES,clientIdValid,listCalendars,retrieveReview,classifyContext,rangeFor,conservativePartial,preparePublishing,executePublishing,createAPI,dedicatedTarget,GoogleError} from '../google-calendar.mjs';
const first='2027-01-04',last='2027-01-17',range=rangeFor(first,last);
assert.deepEqual(range,{start:'2027-01-04T05:00:00.000Z',end:'2027-01-18T05:00:00.000Z'});
assert.equal(rangeFor('2027-03-14','2027-03-14').end,'2027-03-15T04:00:00.000Z');
assert(clientIdValid('12345-abcd.apps.googleusercontent.com'));assert(!clientIdValid('secret'));
const list=[{id:'p',summary:'Personal',primary:true,accessRole:'owner'},{id:'w',summary:'Work',accessRole:'reader'},{id:'t',summary:'70.3 Training',accessRole:'owner'},{id:'h',summary:'US Holidays',accessRole:'reader'}];
let calls=[],busyResponse={calendars:{p:{busy:[{start:'2027-01-03T12:00:00Z',end:'2027-01-04T06:00:00Z'},{start:'2027-01-05T05:00:00Z',end:'2027-01-08T05:00:00Z'}]},w:{busy:[{start:'2027-01-04T05:30:00Z',end:'2027-01-04T07:00:00Z'}]}}};
const eventList=[{summary:'Work trip: synthetic',start:{date:'2027-01-05'},end:{date:'2027-01-08'},status:'confirmed'},{summary:'Reminder: example',start:{dateTime:'2027-01-10T22:00:00-05:00'},end:{dateTime:'2027-01-11T00:00:00-05:00'}},{summary:'Unclear',start:{date:'2027-01-01'},end:{date:'2027-01-02'}}];
const api=async(path,opts={})=>{calls.push({path,opts});if(path==='/users/me/calendarList')return opts.query.pageToken?{items:list.slice(2)}:{items:list.slice(0,2),nextPageToken:'page2'};if(path==='/freeBusy')return busyResponse;if(path.endsWith('/events'))return {items:path.includes('/p/')?eventList:[]};throw Error('unexpected');};
const rows=await listCalendars(api);assert.equal(rows.length,4);assert(rows.find(x=>x.id==='t').excluded);assert(rows.find(x=>x.id==='h').excluded);
assert.equal(dedicatedTarget(rows).id,'t');assert.throws(()=>dedicatedTarget([...rows,{...rows[2],id:'another'}]));
const review=(await retrieveReview(api,rows,['p','w'],first,last,{contexts:true,now:()=>Date.parse('2027-01-01T00:00:00Z')})).review;
assert.equal(review.coverage,'complete');assert.equal(review.contextCoverage,'partial');assert.deepEqual(review.busy,[{start:range.start,end:'2027-01-04T07:00:00.000Z'},{start:'2027-01-05T05:00:00.000Z',end:'2027-01-08T05:00:00.000Z'}]);assert.deepEqual(review.contexts,[{kind:'travel',start:'2027-01-05',end:'2027-01-07'},{kind:'informational',start:'2027-01-10',end:'2027-01-10'}]);
assert(!JSON.stringify(review).includes('synthetic'));assert(!JSON.stringify(review).includes('summary'));assert.deepEqual(calls.find(c=>c.path==='/freeBusy').opts.body.items,[{id:'p'},{id:'w'}]);
await assert.rejects(retrieveReview(api,rows,['p','t'],first,last),/excluded|cannot/i);await assert.rejects(retrieveReview(api,rows,['w'],first,last),/primary/);
assert.equal(classifyContext({summary:'Flight of fancy',start:{date:'2027-01-04'},end:{date:'2027-01-05'}},first,last).uncertain,true);
assert.equal(classifyContext({summary:'Work trip: test',start:{date:'2027-01-04'},end:{date:'2027-02-30'}},first,last).uncertain,true);
busyResponse={calendars:{p:{busy:[]},w:{errors:[{reason:'notFound'}]}}};const partial=(await retrieveReview(api,rows,['p','w','missing'],first,last)).review;assert.equal(partial.coverage,'partial');assert.deepEqual(conservativePartial(partial,review).busy,review.busy);
const seen=[];const request=createAPI(()=> 'fake-test-token',async(url,o)=>{seen.push([url,o]);return {ok:true,json:async()=>({items:[]})};});
await request('/users/me/calendarList',{query:{maxResults:250}});assert.equal(new URL(seen[0][0]).pathname,'/calendar/v3/users/me/calendarList');assert(!seen[0][0].includes('fake-test-token'));assert.equal(seen[0][1].headers.Authorization,'Bearer fake-test-token');assert.equal(seen[0][1].cache,'no-store');await assert.rejects(request('/unrelated'));
const e={id:'2027-01-04-0-1',marker:'70.3 workout ID: 2027-01-04-0-1',title:'Test bike',description:'70.3 workout ID: 2027-01-04-0-1',start:'2027-01-06T11:00:00.000Z',end:'2027-01-06T11:30:00.000Z',fingerprint:'test',priorEventId:null};
let external=[],writes=[],checkCalls=0;
const writeAPI=async(path,opts={})=>{
 if(opts.method==='POST'){assert.equal(path,'/calendars/t/events');writes.push(opts);const b=opts.body;external.push({...b,etag:'v1',status:'confirmed',organizer:{self:true}});return external.at(-1);}
 if(opts.method==='PATCH'){assert.equal(opts.etag,'v1');writes.push(opts);const r=external.find(x=>path.endsWith('/'+x.id));Object.assign(r,opts.body,{etag:'v2'});return r;}
 if(path.endsWith('/events'))return {items:external};
 return external.find(x=>path.endsWith('/'+x.id));
};
let prepared=await preparePublishing(writeAPI,rows,[e]);assert.equal(prepared.operations[0].operation,'create');
let result=await executePublishing(writeAPI,prepared,{check:()=>{checkCalls++}});assert.equal(checkCalls,1);assert.equal(result.verified.length,1);assert.equal(writes.length,1);
prepared=await preparePublishing(writeAPI,rows,[e]);assert.equal(prepared.operations[0].operation,'verify');result=await executePublishing(writeAPI,prepared);assert.equal(result.verified.length,1);assert.equal(writes.length,1);
const changed={...e,title:'Updated bike',priorEventId:external[0].id};prepared=await preparePublishing(writeAPI,rows,[changed]);assert.equal(prepared.operations[0].operation,'update');result=await executePublishing(writeAPI,prepared);assert.equal(result.verified.length,1);assert.equal(writes.length,2);
external.push({...external[0],id:'duplicate'});await assert.rejects(preparePublishing(writeAPI,rows,[changed]),/Multiple/);external.pop();external[0].attendees=[{email:'synthetic@example.invalid'}];await assert.rejects(preparePublishing(writeAPI,rows,[changed]),/ambiguous/);external=[];await assert.rejects(preparePublishing(writeAPI,rows,[changed]),/missing/);await assert.rejects(preparePublishing(writeAPI,rows,[{...e,preparedICS:true}]),/ICS/);
prepared=await preparePublishing(writeAPI,rows,[e]);const n=writes.length;result=await executePublishing(writeAPI,prepared,{check:()=>{throw Error('fresh conflict')}});assert.equal(result.verified.length,0);assert.equal(writes.length,n);
console.log('PASS: Google calendar inventory/exclusions, pagination, primary, timezone/DST, authoritative busy union, partial preservation, conservative context suggestions, no credential in URL, dedicated target, deterministic create/verify/update, etag, duplicate/receipt/ICS/guest refusal and pre-write conflict guard.');
