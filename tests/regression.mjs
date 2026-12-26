import assert from 'node:assert/strict';
import {makePlan,adherence,summarize} from '../planner.mjs';
import {identity,weekly} from '../history.mjs';
import {fullBackup} from '../restore.mjs';
import {printable} from '../metrics.mjs';
const p=makePlan('2026-12-31');
assert.equal(p.length,28);
assert.deepEqual([0,1,2,3].map(w=>adherence(p.slice(w*7,w*7+7)).minutes),[210,240,250,170]);
assert.throws(()=>makePlan('2027-02-30'));
const a={sport:'cycling',date:'2027-01-01T17:00:00Z',distM:10000,moving:1800,elapsed:1900};
assert.equal(identity(a),JSON.stringify(['cycling','2027-01-01T17:00:00.000Z',10000,1800,1900]));
const r={name:'synthetic',activity:a};
assert.equal(weekly([r])[0].cycling.count,1);
assert.equal(summarize([r])[0].seconds,1800);
assert.equal(fullBackup(JSON.stringify({version:1,workouts:[r]})).workouts.length,1);
const b={version:2,workouts:[r],profile:{ftp:'150'},plan:p};
assert.equal(fullBackup(JSON.stringify(b)).plan.length,28);
assert.throws(()=>fullBackup(JSON.stringify({...b,plan:[{...p[0],minutes:0}]})));
assert.throws(()=>fullBackup(JSON.stringify({...b,plan:[p[0],p[0]]})));
assert.equal(printable({...a,sport:'running',distM:4828.032}).at(-1)[1],'0:10:00');
console.log('Regression assertions passed');

import {prescribe,assessments} from '../coaching.mjs';
for(const s of p){const q=prescribe(s,{ftp:150,run5k:27,swim100:150});assert.ok(q.steps.length>=3);assert.ok(q.objective&&q.alternative);assert.ok(!JSON.stringify(q).includes('NaN'));if(s.sport==='cycling')assert.equal(q.steps.reduce((a,t)=>a+Number(t.match(/^\d+/)[0]),0),s.minutes);}
assert.equal(p.filter(s=>s.brick).length,1);
assert.equal(fullBackup(JSON.stringify(b)).plan.filter(s=>s.brick).length,1);
assert.equal(assessments.length,3);

import {raceRoadmap} from '../planner.mjs';
const roadmap=raceRoadmap('2026-12-31','2027-12-05');
assert.equal(roadmap.length,49);
assert.equal(roadmap[0].minutes,210);
assert.equal(roadmap[3].minutes,170);
assert.equal(roadmap.at(-1).phase,'Taper');
assert.ok(roadmap.every(w=>w.minutes<=600&&w.minutes>0));
assert.throws(()=>raceRoadmap('2026-12-31','2026-12-01'));


// v0.4.2-A/B: synthetic profiles/dates, deterministic end-to-end engine tests.
import {extendPlan,planWeeks,sessionWeek,dayAdd,workoutKinds} from '../planner.mjs';
const start='2028-01-06', race='2028-12-10';
const initial=makePlan(start);
initial[0]={...initial[0],status:'completed',feedback:'Synthetic completion note'};
initial[1]={...initial[1],date:dayAdd(initial[1].date,1),minutes:35};
initial[2]={...initial[2],status:'skipped'};
const snapshot=JSON.stringify(initial);
const syntheticProfile={ftp:'167',run5k:'29',swim100:'117',race,goal:'Synthetic test'};
const road=raceRoadmap(start,race);
assert.deepEqual([...new Set(road.map(w=>w.phase))],['Base','Build','Race-specific','Peak','Taper']);
assert.equal(road.length,49);
assert.equal(road.at(-1).end,dayAdd(race,-1));
assert.ok(road.every((w,i)=>i<4||w.loadingPeak-road[i-1].loadingPeak<=15));
assert.ok(road.filter(w=>w.recovery&&w.week>4).every(w=>w.minutes<w.loadingPeak));
assert.ok(road.at(-2).minutes<road.at(-3).minutes);
assert.ok(road.at(-1).minutes<road.at(-2).minutes);
assert.throws(()=>raceRoadmap('2028-02-30',race));
assert.throws(()=>extendPlan(initial,race,5));
assert.throws(()=>extendPlan([],race));
let extended=extendPlan(initial,race);
assert.equal(JSON.stringify(initial),snapshot);
assert.equal(JSON.stringify(extended.slice(0,28)),snapshot);
assert.deepEqual(planWeeks(extended),[1,2,3,4,5,6,7,8]);
assert.deepEqual(extendPlan(initial,race),extended);
while(planWeeks(extended).at(-1)<road.length)extended=extendPlan(extended,race);
assert.equal(JSON.stringify(extended.slice(0,28)),snapshot);
assert.equal(new Set(extended.map(s=>s.id)).size,extended.length);
assert.ok(extended.every(s=>s.date<race));
assert.throws(()=>extendPlan(extended,race));
assert.ok(extended.slice(28).every(s=>workoutKinds[s.kind]===s.sport&&s.minutes>=5&&s.minutes<=180&&s.status==='planned'));
for(const w of road.slice(4)){
 const block=extended.filter(s=>sessionWeek(s)===w.week);
 assert.equal(block.reduce((a,s)=>a+s.minutes,0),w.minutes);
 assert.ok(block.every(s=>s.date>=w.start&&s.date<=w.end&&s.phase===w.phase));
 assert.ok(block.every(s=>s.sport!=='running'||s.minutes<=85));
 assert.ok(block.filter(s=>s.brick).every(s=>block.some(x=>x.sport==='cycling'&&x.date===s.date)));
 if(w.recovery||w.phase==='Taper')assert.ok(block.every(s=>!s.brick&&s.recovery&& !['bike-threshold','bike-tempo','bike-race','run-tempo','swim-threshold','swim-race'].includes(s.kind)));
}
assert.ok(extended.some(s=>s.kind==='bike-threshold'));
assert.ok(extended.some(s=>s.kind==='run-tempo'));
assert.ok(extended.some(s=>s.kind==='swim-race'));
assert.ok(extended.some(s=>s.kind==='run-brick'));
let checked=0;
for(const s of extended){
 for(const profile of [syntheticProfile,{}, {ftp:'invalid',run5k:'invalid',swim100:'invalid'}, {ftp:1,run5k:120,swim100:600}]){
  const q=prescribe(s,profile);
  assert.ok(q.steps.every(t=>typeof t==='string'&&t.length));
  assert.ok(q.title&&q.objective&&q.alternative&&q.segments.length);
  assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(q)));
  if(q.segments.every(x=>Number.isFinite(x.minutes))){
   assert.equal(q.segments.reduce((a,x)=>a+x.minutes,0),s.minutes);
   assert.ok(q.segments.every(x=>x.minutes>0));
  }else{
   assert.equal(s.sport,'swimming');
   assert.equal(q.distanceYards,q.segments.reduce((a,x)=>a+x.yards*x.repeats,0));
   assert.equal(q.estimatedSeconds,q.segments.reduce((a,x)=>a+x.estimatedSeconds,0));
   assert.ok(q.estimatedSeconds<=s.minutes*60);
   assert.ok(q.segments.every(x=>x.yards%25===0&&x.repeats>=1&&x.restSeconds>=0));
  }
  checked++;
 }
}
const swimPrescription=prescribe(initial[1],syntheticProfile);
assert.ok(swimPrescription.targetBasis.includes('1:57 /100 yd'));
const longBike=extended.find(s=>s.kind==='bike-race');
const bikePrescription=prescribe(longBike,syntheticProfile);
assert.ok(bikePrescription.steps.some(t=>t.includes('114–129 W')));
assert.ok(!prescribe(longBike,{}).steps.some(t=>t.includes(' W')));
const extendedBackup=fullBackup(JSON.stringify({version:2,workouts:[r],profile:syntheticProfile,plan:extended}));
assert.deepEqual(extendedBackup.plan,extended.map(s=>({...s,feedback:s.feedback??''})));
assert.equal(extendedBackup.workouts.length,1);
assert.equal(extendedBackup.plan[0].feedback,'Synthetic completion note');
assert.throws(()=>fullBackup(JSON.stringify({version:2,workouts:[],profile:syntheticProfile,plan:[{...extended.at(-1),kind:'nonexistent'}]})));
const farRace='2029-12-30',farRoad=raceRoadmap(start,farRace);
let far=makePlan(start);
while(farRoad.slice(planWeeks(far).at(-1)).some(w=>w.minutes>0))far=extendPlan(far,farRace);
assert.ok(far.length>500&&far.length<=1200);
assert.equal(fullBackup(JSON.stringify({version:2,workouts:[],profile:{race:farRace},plan:far})).plan.length,far.length);
// Short horizons and arbitrary starts: no workouts on/after race; no partial-week compression.
for(const offset of [28,29,35,36,42,43,44,55,83,100,150,200,300,728]){
 const finish=dayAdd(start,offset), rr=raceRoadmap(start,finish);
 let plan=makePlan(start);
 while(rr.slice(planWeeks(plan).at(-1)).some(w=>w.minutes>0))plan=extendPlan(plan,finish);
 assert.ok(plan.every(s=>s.date<finish));
 assert.ok(rr.slice(4).every(w=>w.minutes===plan.filter(s=>sessionWeek(s)===w.week).reduce((acc,s)=>acc+s.minutes,0)));
}
console.log('v0.4.2-A/B regression passed: '+road.length+' weeks, '+extended.length+' sessions, '+checked+' prescription cases, full backup and short/long calendar boundaries.');


// v0.4.2 C–F — synthetic assessment, date/zone, scheduling, explicit matching,
// feedback, duration visualization and backwards-compatible backup cases.
import {assessmentResult,recordAssessment,profileForDate,benchmarkAge,trainingZones,updateProfile,movePlan,scheduleOptions,matchCandidates,linkWorkout,timeline,cleanFeedback,linkedIdentity} from '../training-tools.mjs';
import {loadPlan,loadProfile,replaceLocalState,PLAN_KEY,PROFILE_KEY} from '../storage.mjs';
const now='2028-03-01';
const ftpResult=assessmentResult({method:'20-minute-estimate',date:'2028-02-20',watts:'210'},now);
assert.equal(ftpResult.value,200);
const cssResult=assessmentResult({method:'400-200-css',date:'2028-02-20',time400:'8:30',time200:'4:00'},now);
assert.equal(cssResult.value,135);
assert.equal(assessmentResult({method:'measured-5k',date:'2028-02-20',time:'28:30'},now).value,28.5);
assert.throws(()=>assessmentResult({method:'direct-ftp',date:'2028-03-02',watts:'200'},now));
assert.throws(()=>assessmentResult({method:'400-200-css',date:now,time400:'7:30',time200:'4:00'},now));
assert.throws(()=>assessmentResult({method:'measured-5k',date:now,time:'28:99'},now));
let prof=recordAssessment(syntheticProfile,ftpResult).profile;
assert.equal(prof.ftp,'200');assert.equal(prof.ftpDate,'2028-02-20');
assert.equal(prof.benchmarks[0].date,'');assert.equal(prof.benchmarks[0].value,167);
assert.equal(profileForDate(prof,'2028-02-19').ftp,'167');
assert.equal(profileForDate(prof,'2028-02-20').ftp,'200');
assert.equal(recordAssessment(prof,assessmentResult({method:'direct-ftp',date:'2028-02-05',watts:'190'},now)).applied,false);
prof=recordAssessment(prof,cssResult).profile;
assert.equal(prof.swim100,syntheticProfile.swim100);assert.equal(prof.css100,'135');
assert.ok(trainingZones(prof,now).some(z=>z.zones.some(q=>q[1]==='110–144 W')));
assert.match(benchmarkAge(prof,'ftp','2028-09-01'),/older than 90/);
assert.equal(benchmarkAge(syntheticProfile,'ftp',now),'Date unknown — provisional');
const cssSession={...extended.find(x=>x.kind==='swim-threshold'),date:'2028-03-01'};
assert.match(prescribe(cssSession,prof).targetBasis,/estimated CSS 2:15/);
assert.throws(()=>updateProfile(prof,{ftpDate:'2028-03-02'},now));
const edited=updateProfile(prof,{run5k:'28.5',run5kDate:'2028-02-21'},now);
assert.equal(edited.run5k,'28.5');assert.ok(edited.benchmarks.some(r=>r.type==='run5k'&&r.value===28.5));
assert.equal(profileForDate(edited,'2028-02-01').run5k,'29');
const oldPlan=makePlan(start),oldSnapshot=JSON.stringify(oldPlan);
const brick=oldPlan.find(x=>x.brick),partner=oldPlan.find(x=>x.sport==='cycling'&&x.date===brick.date);
const moved=movePlan(oldPlan,brick.id,dayAdd(brick.date,1),brick.minutes,race,{today:start});
assert.equal(JSON.stringify(oldPlan),oldSnapshot);
assert.ok(moved.moved.includes(partner.id));assert.equal(moved.plan.find(x=>x.id===partner.id).date,dayAdd(brick.date,1));assert.equal(moved.plan.length,oldPlan.length);
assert.throws(()=>movePlan(oldPlan,brick.id,race,brick.minutes,race,{today:start}));
assert.throws(()=>movePlan(oldPlan,brick.id,dayAdd(start,-1),brick.minutes,race,{today:start}));
assert.throws(()=>movePlan([{...oldPlan[0],status:'completed'}],oldPlan[0].id,oldPlan[0].date,40,race));
assert.ok(movePlan(oldPlan,oldPlan[0].id,oldPlan[0].date,60,race).warnings.some(w=>w.includes('increases')));
assert.ok(scheduleOptions(oldPlan,oldPlan[3],race,start).length<=3);
const matchSession=oldPlan[0],activity={sport:matchSession.sport,date:matchSession.date+'T17:00:00Z',moving:2100,elapsed:2200,distM:12500};
const matchRows=[{name:'Synthetic match',activity},{name:'Wrong sport',activity:{...activity,sport:'running'}},{name:'Wrong date',activity:{...activity,date:dayAdd(matchSession.date,1)+'T17:00:00Z'}}];
assert.equal(matchCandidates(oldPlan,matchSession,matchRows,now).length,1);
assert.equal(matchCandidates(oldPlan,matchSession,matchRows,dayAdd(matchSession.date,-1)).length,0);
const linked=linkWorkout(oldPlan,matchSession.id,identity(activity),matchRows,now);
assert.equal(linked[0].status,'completed');assert.equal(linked[0].matchedWorkoutId,identity(activity));
assert.throws(()=>linkWorkout([...linked,{...matchSession,id:start+'-0-99'}],start+'-0-99',identity(activity),matchRows,now));
assert.deepEqual(linkedIdentity(identity(activity)),{...activity,date:new Date(activity.date).toISOString()});
const feedback=cleanFeedback({rpe:'5',fatigue:'2',soreness:'3',feedback:'Synthetic feedback'});
assert.deepEqual(feedback,{rpe:5,fatigue:2,soreness:3,feedback:'Synthetic feedback'});
assert.throws(()=>cleanFeedback({rpe:'11'}));
const linkedFeedback=linked.map((x,i)=>i?x:{...x,...feedback});
const newBackup={version:2,workouts:matchRows,profile:edited,plan:linkedFeedback};
const restored=fullBackup(JSON.stringify(newBackup));
assert.equal(restored.plan[0].matchedWorkoutId,identity(activity));assert.equal(restored.plan[0].rpe,5);assert.equal(restored.profile.css100,'135');
assert.deepEqual(restored.profile.benchmarks,edited.benchmarks);
assert.equal(fullBackup(JSON.stringify({...newBackup,workouts:[]})).plan[0].matchedWorkoutId,identity(activity)); // orphan link remains explicit
assert.throws(()=>fullBackup(JSON.stringify({...newBackup,plan:[{...linkedFeedback[0],matchedWorkoutId:'bad'}]})));
assert.throws(()=>fullBackup(JSON.stringify({...newBackup,plan:[{...linkedFeedback[0],rpe:11}]})));
assert.throws(()=>fullBackup(JSON.stringify({...newBackup,plan:[linkedFeedback[0],{...linkedFeedback[0],id:start+'-0-99'}]})));
for(const s of extended){const q=prescribe(s,edited),spans=timeline(q,s.minutes);assert.equal(spans.reduce((n,x)=>n+x.seconds,0),s.minutes*60);assert.ok(spans.every(x=>x.seconds>0));}
// Simulated local storage failure: preserve existing values rather than silently reset.
const mem=new Map([[PROFILE_KEY,JSON.stringify(syntheticProfile)],[PLAN_KEY,oldSnapshot]]);
let failNext=false;
globalThis.localStorage={getItem:k=>mem.get(k)??null,setItem(k,v){if(k===PLAN_KEY&&failNext){failNext=false;throw Error('quota');}mem.set(k,v);},removeItem:k=>mem.delete(k)};
assert.equal(loadPlan().length,28);assert.equal(loadProfile().ftp,'167');
failNext=true;assert.throws(()=>replaceLocalState(edited,linkedFeedback));
assert.equal(mem.get(PLAN_KEY),oldSnapshot);assert.equal(mem.get(PROFILE_KEY),JSON.stringify(syntheticProfile));
mem.set(PLAN_KEY,'not-json');assert.throws(()=>loadPlan());assert.equal(mem.get(PLAN_KEY),'not-json');
delete globalThis.localStorage;
console.log('v0.4.2 C–F regression passed: assessment/history, date-aware zones, scheduling and brick protection, matching, feedback, duration visualization, backup and quota rollback.');
