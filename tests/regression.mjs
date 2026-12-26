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
