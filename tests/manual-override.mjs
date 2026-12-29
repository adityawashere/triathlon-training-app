import assert from 'node:assert/strict';
import * as cal from '../calendar.mjs';
import {personalDefaults} from '../logistics.mjs';
import {makePlan,dayAdd} from '../planner.mjs';
import {fullBackup} from '../restore.mjs';
import {emptyRecovery} from '../recovery.mjs';
import {cleanProfile} from '../training-tools.mjs';
const mon='2027-01-04',fri=dayAdd(mon,4),thu=dayAdd(mon,3),now=cal.wallTime(mon,0)-cal.DAY,ctx={today:dayAdd(mon,-1),now,race:'2027-12-05'};
const base=makePlan(mon),swim={...base.find(s=>s.sport==='swimming'),date:dayAdd(mon,1)},plan=[swim];
const busy={start:cal.iso(cal.wallTime(dayAdd(mon,1),0)),end:cal.iso(cal.wallTime(dayAdd(mon,5),0))};
const snapshot={type:'triathlon-calendar-availability',version:1,start:cal.iso(cal.wallTime(mon,0)),end:cal.iso(cal.wallTime(dayAdd(mon,7),0)),generatedAt:cal.iso(now),coverage:'complete',busy:[busy]};
const c=cal.cleanCalendar({...cal.emptyCalendar(),logistics:{...personalDefaults(),enabled:true},snapshot,contexts:[{id:'travel',kind:'travel',start:dayAdd(mon,1),end:fri,access:cal.emptyAccess()}]});
const manual=(date,time,confirmed=true,calendar=c,p=plan,context=ctx)=>cal.manualPlacement(p,calendar,swim.id,date,time,context,false,false,['gym'],confirmed);
const untouched=JSON.stringify(c);
assert.throws(()=>cal.exactPlacement(plan,c,swim.id,fri,'18:00',ctx),/pool access.*Busy calendar interval|Busy calendar interval.*pool access/);
assert.throws(()=>manual(fri,'18:00',false),/Confirm the selected location/);
const option=manual(fri,'18:00');assert.equal(option.manualOverride,true);
assert.ok(option.warnings.some(x=>x.includes('pool access')));assert.ok(option.warnings.some(x=>x.includes('Busy calendar interval')));assert.ok(option.warnings.some(x=>x.includes('deadline')));
assert.equal(JSON.stringify(c),untouched);
assert.equal(cal.candidates(plan,c,swim.id,ctx).some(o=>o.date===fri),false);
const next=cal.recordPlacement({plan,calendar:c},cal.applyPlacement(plan,c,swim.id,option,ctx));
assert.equal(next.plan[0].date,fri);assert.deepEqual(next.calendar.snapshot,c.snapshot);assert.deepEqual(next.calendar.contexts,c.contexts);assert.deepEqual(next.calendar.logistics,c.logistics);
const a=next.calendar.assignments[0];assert.equal(a.manualOverride.facilitiesConfirmed,true);assert.equal(cal.localTime(a.start),'18:00');
const f=cal.conflictFor(next.plan,next.calendar,next.plan[0],now);assert.equal(f.manual,true);assert.equal(f.conflicts.length,0);assert.ok(f.overrides.length>=3);
assert.ok(cal.scheduleRoutine(next.plan,next.calendar,next.plan[0],now));
for(const mode of ['repair','optimize','validate']){const w=cal.weekProposal(next.plan,next.calendar,fri,{...ctx,mode});assert.deepEqual(w.plan,next.plan);assert.deepEqual(w.calendar,next.calendar);assert.equal(w.options.length,0);}
assert.equal(cal.candidates(next.plan,next.calendar,swim.id,ctx).length,0);
assert.throws(()=>cal.applyPlacement(next.plan,next.calendar,swim.id,{...option,manualOverride:false},ctx));
const changed=cal.cleanCalendar({...c,manual:[{id:'new-busy',start:cal.iso(cal.wallTime(mon,0)),end:cal.iso(cal.wallTime(dayAdd(mon,6),0))}]});
assert.throws(()=>cal.applyPlacement(plan,changed,swim.id,option,ctx),/changed/);
// A changed busy interval after approval is not silently acknowledged.
const revised=cal.cleanCalendar({...next.calendar,manual:changed.manual});
assert.ok(cal.conflictFor(next.plan,revised,next.plan[0],now).conflicts.some(x=>x.startsWith('Busy calendar interval')));
assert.equal(cal.weekProposal(next.plan,revised,fri,{...ctx,mode:'optimize'}).options.length,0);
assert.ok(cal.publication(next.plan,next.calendar,cleanProfile({}),mon,dayAdd(mon,6),{now}).blocked.includes(swim.id));
// Actual busy block still exists; local exception is not a calendar edit.
assert.deepEqual(cal.busyIntervals(next.calendar),[busy]);
const removed=cal.removeOverrideProtection(next.plan,next.calendar,swim.id);assert.equal(removed.assignments[0].manualOverride,undefined);assert.equal(removed.assignments[0].start,a.start);
assert.ok(cal.conflictFor(next.plan,removed,next.plan[0],now).conflicts.length);
const undo=cal.undoPlacement(next.plan,next.calendar,ctx);assert.deepEqual(undo.plan,plan);assert.deepEqual(undo.calendar,c);
const backup=fullBackup(JSON.stringify({version:4,workouts:[],profile:cleanProfile({}),plan:next.plan,recovery:emptyRecovery(),calendar:next.calendar}));assert.deepEqual(backup.calendar,next.calendar);
assert.throws(()=>cal.cleanCalendar({...next.calendar,assignments:[{...a,manualOverride:{version:1,facilitiesConfirmed:false,warnings:[]}}]}),/Invalid manual schedule override/);
// Protected recovery day is explicitly overridable, but the weekly rule stays.
const rest=manual(thu,'18:00');assert.ok(rest.warnings.some(x=>x.includes('Protected recovery')));
const locked=cal.cleanCalendar({...c,logistics:{...c.logistics,locks:[swim.id]}});assert.throws(()=>manual(fri,'18:00',true,locked),/Unlock/);
assert.throws(()=>manual(fri,'18:00',true,c,plan,{...ctx,today:fri,readiness:{state:'rest'}}),/Readiness recommends rest/);
assert.throws(()=>manual(fri,'18:00',true,c,plan,{...ctx,race:fri}),/before race day/);
assert.throws(()=>manual(fri,'23:55'),/selected date/);
// Scheduled other session overlaps the requested routine. Override cannot bypass it.
const bike={...base.find(s=>s.sport==='cycling'),date:fri};
const other={id:bike.id,date:fri,start:cal.iso(cal.wallTime(fri,1080)),minutes:bike.minutes,location:'home',routine:[bike.id]};
const oc=cal.cleanCalendar({...c,assignments:[other]});
assert.throws(()=>manual(fri,'18:00',true,oc,[...plan,bike]),/Overlaps another training routine/);
const past={...ctx,today:fri,now:cal.wallTime(fri,1200)};assert.throws(()=>manual(fri,'18:00',true,c,plan,past),/past/);
const legacy=cal.cleanCalendar({...cal.emptyCalendar(),snapshot,contexts:c.contexts});
const oldOption=manual(fri,'18:00',true,legacy);const oldApplied=cal.applyPlacement(plan,legacy,swim.id,oldOption,ctx);assert.ok(cal.conflictFor(oldApplied.plan,oldApplied.calendar,oldApplied.plan[0],now).manual);
// Confirming actual access for the one workout does not add a travel-wide permission.
assert.equal(next.calendar.contexts[0].access.pool,false);
const clearBusy=cal.cleanCalendar({...next.calendar,snapshot:{...snapshot,busy:[]}});
assert.equal(cal.publication(next.plan,clearBusy,cleanProfile({}),mon,dayAdd(mon,6),{now}).events.length,1);
const shorter=cal.manualPlacement(plan,c,swim.id,fri,'18:00',ctx,swim.minutes-5,false,['gym'],true);
assert.equal(cal.applyPlacement(plan,c,swim.id,shorter,ctx).plan[0].minutes,swim.minutes-5);
assert.throws(()=>cal.manualPlacement(plan,c,swim.id,fri,'18:00',ctx,swim.minutes+5,false,['gym'],true),/duration/);
// Linked brick is one explicit reviewed group, with both assignments protected.
const saturday=dayAdd(mon,5),ride={...bike,date:saturday,minutes:40,kind:'bike-aerobic'},run={...base.find(s=>s.sport==='running'),date:saturday,minutes:10,kind:'run-easy',brick:true};
const brick=[ride,run],blank=cal.cleanCalendar({...cal.emptyCalendar(),logistics:c.logistics});
const brickOption=cal.manualPlacement(brick,blank,ride.id,saturday,'18:00',ctx,false,false,['home','gym'],true);
const brickSaved=cal.applyPlacement(brick,blank,ride.id,brickOption,ctx);
assert.equal(brickSaved.calendar.assignments.length,2);assert.ok(brickSaved.calendar.assignments.every(a=>a.manualOverride));
assert.ok(brickSaved.calendar.assignments.every(a=>cal.conflictFor(brickSaved.plan,brickSaved.calendar,brickSaved.plan.find(s=>s.id===a.id),now).conflicts.length===0));
assert.equal(cal.weekProposal(brickSaved.plan,brickSaved.calendar,saturday,{...ctx,mode:'optimize'}).options.length,0);
assert.equal(cal.removeOverrideProtection(brickSaved.plan,brickSaved.calendar,run.id).assignments.filter(a=>a.manualOverride).length,0);
console.log('PASS: deliberate overrides, strict automation, revalidation, new conflicts, protected optimizer, overlap/readiness/lock/race guards, undo, legacy mode and backup.');
