import {identity} from './history.mjs';
export function backupRows(text){
 const b=JSON.parse(text); if(b?.version!==1||!Array.isArray(b.workouts)||b.workouts.length>50000)throw Error('Unsupported backup.');
 const fields=['distM','moving','elapsed','avgPower','maxPower','normalizedPower','avgCadence','avgSpeed','elevation','heartRate','poolLengthM','activeSwim','idleSwim','strokes','activeCount','idleCount','records','lengths','laps'];
 return b.workouts.map(r=>{if(!r||typeof r.name!=='string'||!identity(r.activity))throw Error('Invalid workout in backup. Nothing restored.');const a=r.activity;const activity={sport:a.sport,date:new Date(a.date).toISOString()};for(const k of fields)if(typeof a[k]==='number'&&Number.isFinite(a[k])&&a[k]>=0)activity[k]=a[k];for(const k of ['powerFromSamples','cadenceFromSamples'])activity[k]=a[k]===true; if(['yd','m'].includes(a.poolUnit))activity.poolUnit=a.poolUnit;return {name:r.name.slice(0,512),activity};});
}
