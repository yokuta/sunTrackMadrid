// Madrid · © OpenStreetMap contributors (ODbL). See roads/README.md.
// Fetch only the relevant z12 cells. The overview contains arterial roads only.
window.addMadridStreets = function (map) {
  const cache = new Map();
  const index = fetch('roads/index.json').then(r=>r.json()).then(keys=>new Set(keys));
  function decode(buffer) {
    const bytes = new Uint8Array(buffer), lines = [];
    let i = 0;
    function read() {
      let value = 0, shift = 0, b;
      do {
        if (i >= bytes.length || shift > 28) throw Error('Callejero incompleto');
        b = bytes[i++]; value |= (b & 127) << shift; shift += 7;
      } while (b & 128);
      return (value >>> 1) ^ -(value & 1);
    }
    while (i < bytes.length) {
      const header = read(), count = header >> 2;
      if (count < 2 || count > 10000) throw Error('Tramo inválido');
      const points = new Int32Array(count*2);
      let x=0, y=0, left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
      for (let k=0;k<points.length;k+=2) {
        points[k]=x+=read(); points[k+1]=y+=read();
        left=Math.min(left,x); right=Math.max(right,x);
        top=Math.min(top,y); bottom=Math.max(bottom,y);
      }
      lines.push({points,left,right,top,bottom,level:header & 3});
    }
    return lines;
  }
  async function load(key) {
    if (!(await index).has(key)) return [];
    if (!cache.has(key)) {
      if (cache.size>=12) cache.delete(cache.keys().next().value);
      cache.set(key,fetch('roads/'+key+'.bin').then(r=>{
        if (!r.ok) throw Error('Callejero no disponible');
        return r.arrayBuffer();
      }).then(decode).catch(e=>{cache.delete(key);throw e;}));
    }
    return cache.get(key);
  }
  const Streets = L.GridLayer.extend({
    createTile({x,y,z},done) {
      const tile = document.createElement('canvas'), ratio = Math.min(2,window.devicePixelRatio || 1);
      tile.className='st-roads'; tile.width=tile.height=Math.round(256*ratio);
      const ctx=tile.getContext('2d'); ctx.scale(tile.width/256,tile.width/256);
      const factor=2**(z-12), scale=factor/64;
      const key=z<=12?'overview':`${Math.floor(x/factor)}-${Math.floor(y/factor)}`;
      const ox=(x-2000*factor)*256, oy=(y-1540*factor)*256;
      load(key).then(lines=>{
        const paths=[new Path2D(),new Path2D(),new Path2D(),new Path2D()];
        let count=0;
        for (const {points:p,left,right,top,bottom,level} of lines) {
          if (left*scale>ox+270 || right*scale<ox-14 || top*scale>oy+270 || bottom*scale<oy-14) continue;
          const path=paths[level];count++;
          path.moveTo(p[0]*scale-ox,p[1]*scale-oy);
          for (let k=2;k<p.length;k+=2) path.lineTo(p[k]*scale-ox,p[k+1]*scale-oy);
        }
        ctx.lineCap=ctx.lineJoin='round';
        const size=Math.max(0.75,Math.min(11,2**((z-13)*0.63)));
        for (let l=0;l<4;l++) {
          ctx.lineWidth=[0.85,1.15,1.5,1.9][l]*size;
          ctx.strokeStyle=['#dedede','#d5d5d5','#cccccc','#c5c5c5'][l];ctx.stroke(paths[l]);
        }
        if(z>=15) for(let l=0;l<4;l++) {
          ctx.lineWidth=[0.85,1.15,1.5,1.9][l]*size-1.3;
          ctx.strokeStyle='#ffffff';ctx.stroke(paths[l]);
        }
        if(count) tile.dataset.lines=String(count);
        done(null,tile);
      }).catch(e=>done(e,tile));
      return tile;
    }
  });
  map.getContainer().style.background='#f4f4f4';
  map.attributionControl.setPrefix(false).setPosition('bottomleft');
  const sheet = document.querySelector('#sheet');
  const corner = map.getContainer().querySelector('.leaflet-bottom.leaflet-left');
  const placeCredit = () => {
    corner.style.bottom = (innerWidth < 720 ? sheet.offsetHeight + 2 : 0) + 'px';
  };
  new ResizeObserver(placeCredit).observe(sheet);
  placeCredit();
  new Streets({noWrap:true,keepBuffer:1,updateWhenIdle:true,updateWhenZooming:false,
    attribution:'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'}).addTo(map);
};
