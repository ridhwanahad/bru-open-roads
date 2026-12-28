"""Append selected OSM road corridors to the downtown extract. See public/data/LICENSE.md.
python3 scripts/extend-pickups.py downtown.json public/data/bsb.json gadong.osm centre.osm mid.osm airport.osm
"""
import collections, heapq, itertools, json, math, sys
import xml.etree.ElementTree as ET

data=json.load(open(sys.argv[1]))
assert len(data['stops'])==5
coords=data['nodes']
lookup={tuple(p):i for i,p in enumerate(coords)}
lat,lon=data['metadata']['localOrigin']
scale=data['metadata']['scale']
nodes={}
ways={}
for path in sys.argv[3:]:
    root=ET.parse(path).getroot()
    for n in root.findall('node'):
        nodes[n.get('id')]=(round((float(n.get('lon'))-lon)*111320*math.cos(math.radians(lat))*scale,2),
                             round((lat-float(n.get('lat')))*110574*scale,2))
    for way in root.findall('way'):
        ways[way.get('id')]=([n.get('ref') for n in way.findall('nd')],
                             {t.get('k'):t.get('v') for t in way.findall('tag')})

# Start with the shipped directed graph. Never renumber old nodes or stops.
graph=collections.defaultdict(list)
def edge(a,b,width,name,one,weight):
    key=(a,b,width,name,one)
    cost=math.dist(a,b)*weight
    graph[a].append((b,cost,key))
    if not one:graph[b].append((a,cost,key))
for a,b,w,name,one in data['edges']:
    edge(tuple(coords[a]),tuple(coords[b]),w,name,one,1)
widths=dict(motorway=12,primary=10,secondary=9,tertiary=8,residential=7,unclassified=7,service=5.8,trunk=10)
for refs,t in ways.values():
    kind=t.get('highway','').removesuffix('_link')
    if kind not in widths or t.get('area')=='yes':continue
    if any(t.get(k) in ('private','no','military','customers') for k in ('access','vehicle','motor_vehicle','motorcar')):continue
    if t.get('service') in ('parking_aisle','driveway'):continue
    direction=t.get('oneway','yes' if t.get('junction')=='roundabout' or kind=='motorway' else 'no')
    seq=refs[::-1] if direction=='-1' else refs
    for i,j in zip(seq,seq[1:]):
        a,b=nodes[i],nodes[j]
        if a in lookup and b in lookup:continue
        if not all(-2680<x<585 and -4460<z<0 for x,z in (a,b)):continue
        if math.dist(a,b)<.01:continue
        edge(a,b,5.4 if '1695425223' in refs else min(8,widths[kind]) if t['highway'].endswith('_link') else widths[kind],
             t.get('name',''),int(direction in ('yes','true','1','-1')),1 if widths[kind]>=8 else 2)

def path(start,end):
    q=[(0,start)]
    costs={start:0}
    prev={}
    while q:
        cost,p=heapq.heappop(q)
        if p==end:break
        if cost>costs[p]:continue
        for other,weight,key in graph[p]:
            if cost+weight<costs.get(other,math.inf):
                costs[other]=cost+weight
                prev[other]=(p,key)
                heapq.heappush(q,(cost+weight,other))
    result=[]
    while end!=start:
        end,key=prev[end]
        result.append(key)
    return result[::-1]

airport=nodes['1695425223'] # terminal frontage, way 376623567
market=nodes['4971623317'] # market frontage, way 958724712
downtown=tuple(coords[data['stops'][0]['node']])
chosen={}
for a,b in itertools.permutations([downtown,airport,market],2):
    route=path(a,b)
    print(a,b,round(sum(math.dist(x,y) for x,y,*_ in route)/scale),list(dict.fromkeys(k[3] for k in route)))
    for k in route:
        if k[0] not in lookup or k[1] not in lookup:chosen[k]=True

# Preserve the real circulation loop around Pasar Gadong so the approach
# continues beyond the pickup and a manual driver can turn around the block.
for way in ['958724712','507705282','958724696','958724697','514018150']:
    refs,t=ways[way]
    assert t.get('access') not in ('private','no')
    for i,j in zip(refs,refs[1:]):
        chosen[(nodes[i],nodes[j],widths[t['highway']],t.get('name',''),int(t.get('oneway')=='yes'))]=True

def index(p):
    if p not in lookup:
        lookup[p]=len(coords)
        coords.append(p)
    return lookup[p]
cells=set()
for a,b,w,name,one in chosen:
    data['roads'].append([a,b,w,name])
    data['edges'].append([index(a),index(b),w,name,one])
    for x,z in (a,b):cells.add((x//45,z//45))
for name,p in [('Brunei International Airport',airport),('Pasar Gadong',market)]:
    data['stops'].append(dict(name=name,node=lookup[p]))

# Include nearby mapped buildings, using the outer outline of terminal relation 9391566.
for key,(refs,t) in ways.items():
    if not t.get('building') and key!='285223679':continue
    if len(refs)<4 or refs[0]!=refs[-1]:continue
    points=[nodes[i] for i in refs[:-1]]
    x,z=[sum(c)/len(points) for c in zip(*points)]
    if abs(x)<590 and abs(z)<740:continue
    if key not in ('87026845','285223679') and not any((x//45+dx,z//45+dz) in cells for dx in [-1,0,1] for dz in [-1,0,1]):continue
    if t.get('building') in ('roof','carport','garage','garages','shed','bridge'):continue
    kind='house' if t.get('building') in ('residential','house','detached') else 'commercial'
    landmark={'285223679':'terminal','87026845':'market'}.get(key,'')
    h={'terminal':13,'market':6}.get(landmark,5 if kind=='house' else 8.2)
    data['buildings'].append(dict(p=points,h=h,kind=kind,landmark=landmark))
data['metadata']['bounds']=[-1840,-4400,590,740]
data['metadata']['source']+='; OSM road corridors to terminal and Pasar Gadong (see LICENSE.md)'
json.dump(data,open(sys.argv[2],'w'),separators=(',',':'))
print(len(coords),len(chosen),len(data['buildings']))
