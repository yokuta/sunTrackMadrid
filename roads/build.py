# Build: python roads.py madrid.pbf roads (requires osmium)
import math,sys,osmium,collections,json
from pathlib import Path
out=Path(sys.argv[2]);out.mkdir(exist_ok=True)
bins=collections.defaultdict(bytearray)
classes={'motorway':3,'trunk':3,'primary':2,'secondary':2,'tertiary':1,'residential':0,'unclassified':0,'living_street':0,'pedestrian':0}
unit=16384

def var(buf,n):
    n=n*2 if n>=0 else -2*n-1
    while n>=128:
        buf.append((n&127)|128);n>>=7
    buf.append(n)

def emit(key,line,level):
    buf=bins[key];var(buf,len(line)*4+level)
    x,y=2000*unit,1540*unit
    for a,b in line:
        var(buf,a-x);var(buf,b-y);x,y=a,b

def point(lon,lat):
    return round((lon+180)/360*4096*unit),round((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*2048*unit)

def cells(p,q):
    # Include adjacent cells for strokes on borders.
    x,y=p;u,v=q
    return {(i,j) for i in range((min(x,u)-96)//unit,(max(x,u)+96)//unit+1) for j in range((min(y,v)-96)//unit,(max(y,v)+96)//unit+1)}

class Roads(osmium.SimpleHandler):
    def way(self,w):
        kind=w.tags.get('highway','');base=kind.removesuffix('_link')
        if base not in classes or w.tags.get('area')=='yes':return
        level=max(0,classes[base]-int(kind!=base))
        if not w.nodes or not w.nodes[0].location.valid():return
        a=w.nodes[0]
        if not (-4.04<a.lon<-3.36 and 40.18<a.lat<40.78):return
        pts=[point(n.lon,n.lat) for n in w.nodes if n.location.valid()]
        if len(pts)<2:return
        if level>=2 and -3.985<a.lon<-3.42 and 40.225<a.lat<40.73:
            simple=[pts[0]]
            for p in pts[1:-1]:
                if math.dist(p,simple[-1])>210:simple.append(p)
            emit('overview',simple+[pts[-1]],level)
        blocks={}
        for p,q in zip(pts,pts[1:]):
            for i,j in cells(p,q):
                key=f'{i}-{j}'
                if key not in blocks or blocks[key][-1]!=p:
                    if key in blocks:emit(key,blocks[key],level)
                    blocks[key]=[p]
                blocks[key].append(q)
        for k,line in blocks.items():emit(k,line,level)
Roads().apply_file(sys.argv[1],locations=True,idx='sparse_mem_array')
for k,data in bins.items():(out/(k+'.bin')).write_bytes(data)
print(len(bins),len(bins['overview']),sum(map(len,bins.values())))
(out/'index.json').write_text(json.dumps(sorted(bins)))
