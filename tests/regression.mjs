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
