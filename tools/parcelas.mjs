// node tools/parcelas.mjs /path/to/NN.parquet
import {readWeek} from '../js/solar.mjs';
import {bucket,unpack} from '../js/parcelas.mjs';
import {readFileSync,writeFileSync,mkdirSync,appendFileSync,mkdtempSync,rmSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
const tmp=mkdtempSync(tmpdir()+'/suntrack-');
mkdirSync('parcelas',{recursive:true});
let count=0, unique=0, total=0;
try {
  for(let week=1;week<=52;week++) {
    if(week===6) continue;
    const file=readFileSync(`${process.argv[2]}/${String(week).padStart(2,'0')}.parquet`);
    const groups=new Map();
    for(const {terraza_id:id,hour,geometry} of await readWeek(file.buffer.slice(file.byteOffset,file.byteOffset+file.length))) {
      const key=bucket(id);
      if(!groups.has(key)) groups.set(key,[]);
      const header=Buffer.alloc(8);
      header.writeUInt16LE(id);header[2]=week;header[3]=hour;
      header.writeInt32LE(-geometry.length,4);
      groups.get(key).push(header,geometry);count++;
    }
    for(const [key,data] of groups) appendFileSync(`${tmp}/${key}`,Buffer.concat(data));
  }
  for(let i=0;i<512;i++) {
    const key=bucket(i),raw=readFileSync(`${tmp}/${key}`);
    const seen=new Map(),parts=[Buffer.from('STP1')];
    for(let p=0;p<raw.length;) {
      const head=Buffer.from(raw.subarray(p,p+8)),len=-head.readInt32LE(4);p+=8;
      const shape=raw.subarray(p,p+len);p+=len;
      const hash=shape.toString('base64');
      if(seen.has(hash)) {head.writeInt32LE(seen.get(hash),4);parts.push(head);}
      else {seen.set(hash,seen.size);parts.push(head,shape);unique++;}
    }
    const packed=gzipSync(Buffer.concat(parts));
    let p=0;
    unpack(gunzipSync(packed),(id,week,hour,geometry)=>{
      assert.equal(raw.readUInt16LE(p),id);assert.equal(raw[p+2],week);assert.equal(raw[p+3],hour);
      const len=-raw.readInt32LE(p+4);p+=8;
      assert(raw.subarray(p,p+len).equals(geometry));p+=len;
    });
    assert.equal(p,raw.length);total+=packed.length;
    writeFileSync(`parcelas/${key}.bin`,packed);
  }
  console.log({count,unique,total});
} finally {rmSync(tmp,{recursive:true,force:true});}
