import { parquetReadObjects } from './vendor.js';

// The source timestamps are UTC. The UI always uses local civil time in Madrid.
export function isoWeek(day) {
  const d = new Date(day + 'T12:00:00Z');
  if (!Number.isFinite(+d)) throw new Error('Fecha incorrecta');
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d - Date.UTC(d.getUTCFullYear(),0,1))/86400000)/7);
}
// Use the last available reference when a week is absent (06 and 53).
export function weekOf(day) {
  const week=isoWeek(day);
  return week===6 ? 5 : Math.min(week,52);
}
export function reference(day) {
  const requested=isoWeek(day), actual=weekOf(day);
  const label=`2025 · sem. ${String(actual).padStart(2,'0')}`;
  return requested===actual ? `Estimación ${label}` : `Sem. ${requested} sin datos · aprox. ${label}`;
}
export function madridNow() {
  const parts = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',hourCycle:'h23',
    year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit'}).formatToParts(new Date());
  const value = k => parts.find(x=>x.type===k).value;
  return {ymd:`${value('year')}-${value('month')}-${value('day')}`,hour:Number(value('hour'))};
}
export async function readWeek(file) {
  const rows = await parquetReadObjects({file,utf8:false,
    columns:['terraza_id','datetime','shadow_pct','geometry','shadow_area_m2','terrace_area_m2']});
  const clock = new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',hourCycle:'h23',hour:'2-digit'});
  const hours = new Map();
  for (const row of rows) {
    const stamp = +row.datetime;
    if (!hours.has(stamp)) hours.set(stamp,Number(clock.format(row.datetime)));
    row.hour = hours.get(stamp);
    row.terraza_id = Number(row.terraza_id);
    // Values in this dataset are percentages, not fractions. Pixel rounding may exceed 100%.
    if (row.shadow_pct != null) row.shadow_pct = Math.min(100,Math.max(0,row.shadow_pct));
  }
  return rows;
}
export function rank(rows,start,end) {
  const groups = new Map();
  for (const {terraza_id:id,shadow_pct:p,hour} of rows) {
    if (hour < start || hour > end || p == null || !Number.isFinite(p)) continue;
    if (!groups.has(id)) groups.set(id,{terraza_id:id,n_registros:0,sum:0,min_shadow_pct:100,max_shadow_pct:0});
    const g=groups.get(id);
    g.sum+=p; g.n_registros++;
    g.min_shadow_pct=Math.min(g.min_shadow_pct,p); g.max_shadow_pct=Math.max(g.max_shadow_pct,p);
  }
  return [...groups.values()].map(g=>({...g,avg_shadow_pct:g.sum/g.n_registros}))
    .sort((a,b)=>a.avg_shadow_pct-b.avg_shadow_pct || b.n_registros-a.n_registros);
}
// Per hour: uint16 count, then uint16 id + byte (0/100, 254 null, 255 float64).
// Little endian; no rounding of intermediate shadow values.
export function decodeHour(buffer, hour, rows) {
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x53554e31) throw Error('Índice solar inválido');
  const result = new Map();
  let offset = 4;
  for (let h=0; h<24; h++) {
    const count = view.getUint16(offset,true); offset+=2;
    for (let i=0; i<count; i++) {
      const id = view.getUint16(offset,true), tag = view.getUint8(offset+2); offset+=3;
      if (![0,100,254,255].includes(tag)) throw Error('Dato solar inválido');
      const pct = tag===255 ? view.getFloat64(offset,true) : tag===254 ? null : tag;
      if (tag===255) offset+=8;
      if (rows) rows.push({terraza_id:id,hour:h,shadow_pct:pct});
      else if (hour===h) result.set(id,pct);
    }
  }
  if (offset!==buffer.byteLength) throw Error('Longitud solar inválida');
  return result;
}
let index;
async function loadIndex(day, hour, rows) {
  const week = weekOf(day);
  if (index?.week !== week) {
    const pending = fetch(`./solar/${String(week).padStart(2,'0')}.bin`)
      .then(res=>{ if (!res.ok) throw Error('Sin índice'); return res.arrayBuffer(); });
    index = {week,pending};
  }
  const entry = index;
  try { return decodeHour(await entry.pending,hour,rows); }
  catch (error) {
    if (index===entry) index=null;
    throw error;
  }
}
export const loadColors=(day,hour)=>loadIndex(day,hour);
export async function weeklyRanking(day,start,end) {
  const rows=[];
  await loadIndex(day,null,rows);
  return rank(rows,start,end);
}
