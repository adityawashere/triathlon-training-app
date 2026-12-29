// Keep original localStorage keys. Never replace unreadable values with empty data.
import {cleanProfile,isDate} from './training-tools.mjs?v=080';
import {planAnchor,sports,sessionWeek} from './planner.mjs?v=080';
import {cleanRecovery,emptyRecovery} from './recovery.mjs?v=080';
import {cleanCalendar,emptyCalendar} from './calendar.mjs?v=080';
import {cleanNutrition,emptyNutrition} from './nutrition.mjs?v=080';
export const NUTRITION_KEY='triathlon-nutrition-v07';
export function loadNutrition(){return cleanNutrition(read(NUTRITION_KEY,emptyNutrition()));}
export function saveNutrition(n){localStorage.setItem(NUTRITION_KEY,JSON.stringify(cleanNutrition(n)));}
export const CALENDAR_KEY='triathlon-calendar-v06';
export const RECOVERY_KEY='triathlon-recovery-v05';
export const PLAN_KEY='triathlon-plan-v04',PROFILE_KEY='triathlon-profile';
function read(key,fallback){
 try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}
 catch{throw Error('Saved local data could not be read. Nothing was erased; keep your existing backups.');}
}
export function loadPlan(){
 const p=read(PLAN_KEY,[]);
 if(!Array.isArray(p)||p.some(x=>!x||typeof x.id!=='string'||!isDate(x.date)||!sports.includes(x.sport)||!Number.isFinite(x.minutes)||x.minutes<5||x.minutes>300||!['planned','completed','skipped'].includes(x.status)||!Number.isInteger(sessionWeek(x))||sessionWeek(x)<1||sessionWeek(x)>104)||new Set(p.map(x=>x.id)).size!==p.length)throw Error('Saved plan could not be read. Nothing was erased.');
 if(p.length)planAnchor(p);
 return p;
}
export function loadProfile(){return cleanProfile(read(PROFILE_KEY,{}));}
export function savePlan(p){localStorage.setItem(PLAN_KEY,JSON.stringify(p));}
export function saveProfile(p){localStorage.setItem(PROFILE_KEY,JSON.stringify(cleanProfile(p)));}
// localStorage has no cross-key transaction; restore previous values if a write fails.
export function loadRecovery(){return cleanRecovery(read(RECOVERY_KEY,emptyRecovery()));}
export function saveRecovery(data){localStorage.setItem(RECOVERY_KEY,JSON.stringify(cleanRecovery(data)));}
export function loadCalendar(){return cleanCalendar(read(CALENDAR_KEY,emptyCalendar()));}
export function saveCalendar(c){localStorage.setItem(CALENDAR_KEY,JSON.stringify(cleanCalendar(c)));}
export function replaceLocalState(profile,plan,recovery,calendar,nutrition){
 const previousProfile=localStorage.getItem(PROFILE_KEY),previousPlan=localStorage.getItem(PLAN_KEY),previousRecovery=localStorage.getItem(RECOVERY_KEY),previousCalendar=localStorage.getItem(CALENDAR_KEY),previousNutrition=localStorage.getItem(NUTRITION_KEY);
 try{saveProfile(profile);savePlan(plan);if(recovery!==undefined)saveRecovery(recovery);if(calendar!==undefined)saveCalendar(calendar);if(nutrition!==undefined)saveNutrition(nutrition);}
 catch(e){
  try{for(const [key,val] of [[PROFILE_KEY,previousProfile],[PLAN_KEY,previousPlan],...(recovery!==undefined?[[RECOVERY_KEY,previousRecovery]]:[]),...(calendar!==undefined?[[CALENDAR_KEY,previousCalendar]]:[]),...(nutrition!==undefined?[[NUTRITION_KEY,previousNutrition]]:[])]){if(val===null)localStorage.removeItem(key);else localStorage.setItem(key,val);}}
  catch{throw Error('Device storage could not roll back the profile/plan. Keep the backup and retry restore after freeing space.');}
  throw Error('Profile and plan were not replaced. Free device storage and retry.');
 }
}

// Commit plan and recovery revision together; roll back both if either write fails.
export function saveAdaptation(plan,recovery){
 const previous=[[PLAN_KEY,localStorage.getItem(PLAN_KEY)],[RECOVERY_KEY,localStorage.getItem(RECOVERY_KEY)]];
 const validated=cleanRecovery(recovery);
 try{savePlan(plan);saveRecovery(validated);}
 catch{
  try{for(const [key,value] of previous){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}}
  catch{throw Error('Device storage rollback failed. Keep your backup; do not regenerate the plan.');}
  throw Error('Adaptation was not saved. Device storage may be full.');
 }
}

// Plan date/duration changes and calendar placements are one reviewed operation.
export function savePlacement(plan,calendar){
 const previous=[[PLAN_KEY,localStorage.getItem(PLAN_KEY)],[CALENDAR_KEY,localStorage.getItem(CALENDAR_KEY)]];
 const validated=cleanCalendar(calendar);
 try{savePlan(plan);saveCalendar(validated);}
 catch{
  try{for(const [key,value] of previous){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}}
  catch{throw Error('Calendar/plan rollback failed. Keep your backup and do not regenerate the plan.');}
  throw Error('Schedule was not saved. Device storage may be full.');
 }
}
