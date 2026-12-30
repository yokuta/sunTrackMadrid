// node tools/index-weeks.mjs <directorio de 01.parquet ... 52.parquet>
import {readWeek,decodeHour} from '../js/solar.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
await mkdir('solar',{recursive:true});
let total=0;
for(let n=1;n<=52;n++) {
  const week=String(n).padStart(2,'0');
  // The upstream snapshot returns 404 for W06. The UI labels W05 as an approximation.
  if(n===6) continue;
  const file=await readFile(`${process.argv[2]}/${week}.parquet`);
  const rows=await readWeek(file.buffer.slice(file.byteOffset,file.byteOffset+file.length));
  const out=Buffer.alloc(52+11*rows.length);
  let pos=out.write('SUN1');
  const hours=Array.from({length:24},()=>new Map());
  for(const {hour,terraza_id,shadow_pct} of rows) hours[hour].set(terraza_id,shadow_pct??null);
  for(const entries of hours) {
    pos=out.writeUInt16LE(entries.size,pos);
    for(const [id,pct] of entries) {
      assert(Number.isInteger(id));
      pos=out.writeUInt16LE(id,pos);
      const tag=pct===null?254:pct===0||pct===100?pct:255;
      pos=out.writeUInt8(tag,pos);
      if(tag===255) pos=out.writeDoubleLE(pct,pos);
    }
  }
  const data=out.buffer.slice(0,pos);
  hours.forEach((entries,h)=>assert.deepEqual(decodeHour(data,h),entries));
  await writeFile(`solar/${week}.bin`,new Uint8Array(data));
  total+=rows.length;
}
console.log('Verified rows',total);