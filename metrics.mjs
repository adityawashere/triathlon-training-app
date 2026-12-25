export const LIMIT=12*1024*1024;
const isNum = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export const clock = n => {
  if(!isNum(n)) return '—';
  n=Math.round(n);
  return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map((v,i)=>i?String(v).padStart(2,'0'):String(v)).join(':');
};
export function printable(x, us=true) {
  const n=(v, digits=0)=>isNum(v)?Number(v).toFixed(digits):null;
  const val=(v,u,d=0)=>isNum(v)?n(v,d)+' '+u:'—';
  const fmt=(v,m,imp,scale,d=0)=>us?val(v*scale,imp,d):val(v,m,d);
  const basic=[
    ['Distance',['cycling','running'].includes(x.sport)?fmt(x.distM/1000,'km','mi',1/1.609344,2):fmt(x.distM,'m','yd',1/.9144)],
    ['Timer time',clock(x.moving)],['Elapsed time',clock(x.elapsed)]
  ];
  if(x.sport==='cycling') return [...basic, ['Avg power'+(x.powerFromSamples?' (sample mean)':''),val(x.avgPower,'W')],['Max power',val(x.maxPower,'W')],['Normalized power',val(x.normalizedPower,'W')],['Avg cadence'+(x.cadenceFromSamples?' (sample mean)':''),val(x.avgCadence,'rpm')],['Avg speed',fmt(x.avgSpeed*3.6,'km/h','mph',1/1.609344,1)],['Elevation gain',fmt(x.elevation,'m','ft',1/.3048)],['Avg heart rate',val(x.heartRate,'bpm')]];
  if(x.sport==='strength')return basic.slice(1);
  if(x.sport==='running')return [...basic,['Pace / '+(us?'mi':'km'),clock(x.distM>0?x.moving/(x.distM/(us?1609.344:1000)):undefined)]];
  const pool=x.poolUnit==='yd' ? val(x.poolLengthM/.9144,'yd',x.poolLengthM===undefined?0:Math.abs(x.poolLengthM/.9144-Math.round(x.poolLengthM/.9144))<.03?0:1) : val(x.poolLengthM,'m',0);
  const pace=x.distM>0&&isNum(x.activeSwim)?x.activeSwim/(x.distM/(us?91.44:100)):undefined;
  return [...basic,['Pool length (file units)',pool],['Active swim time (lengths)',clock(x.activeSwim)],['Rest time (lengths)',clock(x.idleSwim)],['Active pace / 100 '+(us?'yd':'m'),clock(pace)],['Active pool lengths',n(x.activeCount)??'—'],['Strokes',n(x.strokes)??'—']];
}
