import {cleanCalendar} from './calendar.mjs?v=070';
import {cleanRecovery} from './recovery.mjs?v=070';
import {identity} from './history.mjs?v=070';
import {phases,workoutKinds,localDay,planAnchor,sessionWeek} from './planner.mjs?v=070';
import {cleanProfile,cleanFeedback,linkedIdentity} from './training-tools.mjs?v=070';
import {cleanNutrition} from './nutrition.mjs?v=070';
export function backupRows(text){
 const b=JSON.parse(text); if(![1,2,3,4,5].includes(b?.version)||!Array.isArray(b.workouts)||b.workouts.length>50000)throw Error('Unsupported backup.');
 const fields=['distM','moving','elapsed','avgPower','maxPower','normalizedPower','avgCadence','avgSpeed','elevation','heartRate','poolLengthM','activeSwim','idleSwim','strokes','activeCount','idleCount','records','lengths','laps'];
 return b.workouts.map(r=>{if(!r||typeof r.name!=='string'||!identity(r.activity))throw Error('Invalid workout in backup. Nothing restored.');const a=r.activity;const activity={sport:a.sport,date:new Date(a.date).toISOString()};for(const k of fields)if(typeof a[k]==='number'&&Number.isFinite(a[k])&&a[k]>=0)activity[k]=a[k];for(const k of ['powerFromSamples','cadenceFromSamples'])activity[k]=a[k]===true; if(['yd','m'].includes(a.poolUnit))activity.poolUnit=a.poolUnit;return {name:r.name.slice(0,512),activity};});
}

export function fullBackup(text){
 const b=JSON.parse(text),workouts=backupRows(text);
 if(b.version===1)return {workouts};
 const p=b.profile, plan=b.plan;
 if(!p||typeof p!=='object'||Array.isArray(p)||!Array.isArray(plan)||plan.length>1200)throw Error('Invalid profile or plan');
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 if(plan.length){planAnchor(plan);if(plan.some(s=>!Number.isInteger(sessionWeek(s))||sessionWeek(s)<1||sessionWeek(s)>104))throw Error('Unsupported plan week.');}
 const profile=cleanProfile(p);
 const workoutIds=new Map(workouts.map(r=>[identity(r.activity),r.activity]));
 const matches=new Set();
 const ids=new Set();
 const clean=plan.map(x=>{if(!x||typeof x.id!=='string'||x.id.length>100||ids.has(x.id)||!date(x.date)||!['cycling','swimming','running','strength'].includes(x.sport)||!Number.isFinite(x.minutes)||x.minutes<5||x.minutes>300||!['planned','completed','skipped'].includes(x.status)||typeof x.notes!=='string'||x.notes.length>1000||typeof (x.feedback??'')!=='string'||(x.feedback??'').length>300)throw Error('Invalid planned session');if(x.kind!==undefined&&(!Object.hasOwn(workoutKinds,x.kind)||workoutKinds[x.kind]!==x.sport)||x.phase!==undefined&&!phases.includes(x.phase)||x.priority!==undefined&&!['essential','flexible','optional'].includes(x.priority)||x.recovery!==undefined&&typeof x.recovery!=='boolean')throw Error('Invalid structured session');for(const k of ['rpe','fatigue','soreness'])if(x[k]!==undefined&&typeof x[k]!=='number')throw Error('Invalid stored rating');const ratings=cleanFeedback(x);
 if(x.matchedWorkoutId!==undefined){
  const a=workoutIds.get(x.matchedWorkoutId)||linkedIdentity(x.matchedWorkoutId);
  if(matches.has(x.matchedWorkoutId)||x.status!=='completed'||a.sport!==x.sport||localDay(new Date(a.date))!==x.date)throw Error('Invalid or duplicate workout link.');matches.add(x.matchedWorkoutId);
 }
 ids.add(x.id);return {id:x.id,date:x.date,sport:x.sport,minutes:x.minutes,status:x.status,notes:x.notes,...ratings,...(x.matchedWorkoutId?{matchedWorkoutId:x.matchedWorkoutId}:{}),...(x.brick===true?{brick:true}:{}),...(x.kind?{kind:x.kind}:{}),...(x.phase?{phase:x.phase}:{}),...(x.priority?{priority:x.priority}:{}),...(x.recovery===true?{recovery:true}:{})};});
 if(b.appearance!==undefined&&!['light','dark'].includes(b.appearance))throw Error('Invalid appearance preference.');
 return {workouts,profile,plan:clean,...(b.appearance?{appearance:b.appearance}:{}),...(b.version>=3?{recovery:cleanRecovery(b.recovery)}:{}),...(b.version>=4?{calendar:cleanCalendar(b.calendar)}:{}),...(b.version===5?{nutrition:cleanNutrition(b.nutrition)}:{})};
}


