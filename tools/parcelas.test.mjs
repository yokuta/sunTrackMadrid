import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {weekOf,isoWeek,decodeHour,reference} from '../js/solar.mjs';
import {bucket,unpack} from '../js/parcelas.mjs';
for(const [date,requested,actual] of [
  ['2026-01-01',1,1],['2026-02-04',6,5],['2026-12-30',53,52],['2027-01-01',53,52],
  ['2027-01-04',1,1],['2027-02-10',6,5],['2026-06-17',25,25],['2027-06-23',25,25]
]) {
  assert.equal(isoWeek(date),requested);
  assert.equal(weekOf(date),actual);
  assert.match(reference(date),/2025/);
  assert.equal(reference(date).includes('aprox.'),requested!==actual);
}
let total=0;
const keys=new Set();
for(let i=0;i<512;i++) {
  unpack(gunzipSync(readFileSync(`parcelas/${bucket(i)}.bin`)),(id,week,hour,shape)=>{
    assert.equal(id%512,i);
    assert(week>=1 && week<=52 && week!==6 && hour<24);
    assert(shape[0]===1 && [3,6].includes(shape[1]));
    total++;
    if(id===2650 && hour===13) keys.add(week);
  });
}
assert.equal(total,4077582);
for(const week of [5,25,52]) {
  assert(keys.has(week));
  const file=readFileSync(`solar/${String(week).padStart(2,'0')}.bin`);
  const pct=decodeHour(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),13).get(2650);
  assert.equal(pct,week===25 ? 20.716 : 100);
}
console.log('Verified',total,'shapes and ISO reference dates');
