// One shard per id modulo 512, containing all available weeks for those terraces.
export const bucket = id => String(id % 512).padStart(3,'0');
export function unpack(bytes,visit) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0)!==0x53545031) throw Error('Formato de parcelas desconocido');
  const shapes=[];
  let pos=4;
  while(pos<bytes.length) {
    const id=view.getUint16(pos,true),week=bytes[pos+2],hour=bytes[pos+3];
    const ref=view.getInt32(pos+4,true); pos+=8;
    if(ref<0) {
      if(pos-ref>bytes.length) throw Error('Geometría incompleta');
      shapes.push(bytes.subarray(pos,pos-ref)); pos-=ref;
    }
    const geometry=shapes[ref<0?shapes.length-1:ref];
    if(!geometry) throw Error('Referencia inválida');
    visit(id,week,hour,geometry);
  }
}
// Download only after a selection. Retain one shard across date/hour changes.
let active;
export async function loadShapes(id,week,hour) {
  const key=bucket(id);
  if(active?.key!==key) {
    const pending=fetch(`./parcelas/${key}.bin`).then(async res=>{
      if(!res.ok) throw Error(`Parcelas: HTTP ${res.status}`);
      const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    });
    active={key,pending};
  }
  const entry=active, shapes=[];
  try {
    unpack(await entry.pending,(tid,w,h,geometry)=>{
      if(tid===id && w===week && h===hour) shapes.push(geometry);
    });
    return shapes;
  } catch(error) {
    if(active===entry) active=null;
    throw error;
  }
}
