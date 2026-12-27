"""Extract a privacy-minimised, compressed road graph & footprint data from OSM XML.
Usage: python scripts/import-osm.py input.osm public/data/bsb.json
Data license ODbL 1.0: https://www.openstreetmap.org/copyright
Only geometry and public road/category tags retained; no editor identity, addresses or private business labels.
"""
import xml.etree.ElementTree as ET, json,sys,math,collections,random
root=ET.parse(sys.argv[1]).getroot()
extra_roots=[ET.parse(f).getroot() for f in sys.argv[3:]]
original_way_ids={e.get('id') for e in root.findall('way')}
for extra in extra_roots:
 known={(e.tag,e.get('id')) for e in root if e.get('id')}
 for e in extra:
  if e.get('id') and (e.tag,e.get('id')) not in known:root.append(e)
SCALE=.70
LAT,LON=4.8905,114.9385
def project(lat,lon):return [round((float(lon)-LON)*111320*math.cos(math.radians(LAT))*SCALE,2),round((LAT-float(lat))*110574*SCALE,2)]
nodes={e.get('id'):project(e.get('lat'),e.get('lon')) for e in root.findall('node')}
def tags(e):return {v.get('k'):v.get('v') for v in e.findall('tag')}
def refs(e):return [v.get('ref') for v in e.findall('nd') if v.get('ref') in nodes]
def inside(p):return abs(p[0])<590 and abs(p[1])<740
def center(pts):return [sum(p[i] for p in pts)/len(pts) for i in range(2)]
def dist(a,b):return math.hypot(a[0]-b[0],a[1]-b[1])
ways={e.get('id'):e for e in root.findall('way')}
classes={'motorway':12,'motorway_link':8,'primary':10,'primary_link':8,'secondary':9,'secondary_link':8,'tertiary':8,'tertiary_link':7,'residential':7,'unclassified':7,'service':5.8,'living_street':5}
raw=[];adj=collections.defaultdict(set);buildings=[];green=[];river=[];water=[];landmarks={}
for id,e in ways.items():
 if id not in original_way_ids:continue
 t=tags(e); rr=refs(e); pts=[nodes[x] for x in rr]
 if len(pts)<2:continue
 typ=t.get('highway')
 if typ in classes:
  for i,(a,b) in enumerate(zip(rr,rr[1:])):
   if not (inside(nodes[a]) and inside(nodes[b])) or dist(nodes[a],nodes[b])<.2:continue
   raw.append((a,b,classes[typ],t.get('name',''),t.get('oneway')=='yes'));adj[a].add(b);adj[b].add(a)
 if t.get('building') and len(pts)>=4 and rr[0]==rr[-1] and inside(center(pts)):
  if max(dist(p,center(pts)) for p in pts)>150:continue
  building=t.get('building'); kind='house' if building in ('house','residential','stilt_house','hut') else 'commercial'
  try: levels=max(1,min(12,int(float(t.get('building:levels','1' if kind=='house' else '2')))))
  except:levels=2
  name=t.get('name','')
  label='mosque' if ('Omar' in name and 'Saifuddien' in name) else 'museum' if 'Muzium Alat Kebesaran' in name else ''
  if label:landmarks[label]=center(pts)
  buildings.append({'p':pts[:-1],'h':round(levels*3.2*SCALE+1.8,2),'kind':kind,'landmark':label})
 if t.get('natural') in ('wood','grassland','wetland') or t.get('landuse') in ('grass','recreation_ground'):
  if len(pts)>3 and rr[0]==rr[-1] and inside(center(pts)):green.append(pts[:-1])
 if t.get('waterway')=='river' and any(inside(p) for p in pts):
  river.append({'p':pts,'n':t.get('name','')})
 if t.get('natural')=='water' and rr[0]==rr[-1] and inside(center(pts)):water.append(pts[:-1])
def clip(poly):
 # Sutherland–Hodgman clipping to the scene boundary, preserves mapped shoreline within the crop.
 for axis,limit,sign in ((0,-600,1),(0,600,-1),(1,-750,1),(1,750,-1)):
  if not poly:return []
  result=[]
  for a,b in zip(poly,[*poly[1:],poly[0]]):
   ia=(a[axis]-limit)*sign>=0; ib=(b[axis]-limit)*sign>=0
   if ia:result.append(a)
   if ia!=ib:
    t=(limit-a[axis])/(b[axis]-a[axis]);result.append([round(a[i]+(b[i]-a[i])*t,2) for i in range(2)])
  poly=result
 return poly
# assemble available outer rings from OSM multipolygons, never fabricate missing geometry
for e in root.findall('relation'):
 t=tags(e)
 if t.get('natural')!='water':continue
 chains=[refs(ways[m.get('ref')]) for m in e.findall('member') if m.get('type')=='way' and m.get('role')=='outer' and m.get('ref') in ways]
 while chains:
  ring=chains.pop()
  if len(ring)<2:continue
  while ring[0]!=ring[-1]:
   found=False
   for i,c in enumerate(chains):
    if not c:continue
    if ring[-1]==c[0]:ring+=c[1:]
    elif ring[-1]==c[-1]:ring+=c[-2::-1]
    elif ring[0]==c[-1]:ring=c[:-1]+ring
    elif ring[0]==c[0]:ring=c[:0:-1]+ring
    else:continue
    chains.pop(i);found=True;break
   if not found:break
  if len(ring)>3 and ring[0]==ring[-1]:
   pp=[nodes[x] for x in ring[:-1]]
   clipped=clip(pp)
   if len(clipped)>=3:water.append(clipped)
# largest connected motor network; small private road pockets remain rendered but not routed.
seen=set();components=[]
for a in adj:
 if a in seen:continue
 q=[a];seen.add(a);comp=[]
 for b in q:
  comp.append(b)
  for c in adj[b]:
   if c not in seen:seen.add(c);q.append(c)
 components.append(comp)
big=set(max(components,key=len)); ids=sorted(big);lookup={x:i for i,x in enumerate(ids)}
roads=[[nodes[a],nodes[b],w,n] for a,b,w,n,o in raw]
edges=[[lookup[a],lookup[b],w,n,int(o)] for a,b,w,n,o in raw if a in big and b in big]
# public landmark positions from actual OSM coordinates, route targets snap to road.
for e in root.findall('node'):
 t=tags(e);name=t.get('name','')
 if name in ('Brunei Clock Tower','Bandar Seri Begawan','Kampong Ayer'):
  landmarks[name]=nodes[e.get('id')]
# Fictional service depots are routed to actual public street nodes close to reference points.
desired=[('Masjid SOAS / Taman',4.88843,114.93958),('Waterfront',4.88725,114.94340),('Kianggeh',4.88965,114.94480),('Tasek Lama',4.8964,114.9447),('Royal Regalia',4.8920,114.9421),('Sumbiling',4.8860,114.9359),('Batu Satu',4.8856,114.9320),('Kiarong approach',4.8984,114.9318)]
# Restrict service stops to the same strongly connected directed road component.
graph=collections.defaultdict(list); rev=collections.defaultdict(list)
for a,b,w,n,o in edges:
 graph[a].append(b);rev[b].append(a)
 if not o:graph[b].append(a);rev[a].append(b)
base=min(range(len(ids)),key=lambda i:dist(nodes[ids[i]],project(4.88843,114.93958)))
def reachable(g,start):
 seen={start}; queue=[start]
 for a in queue:
  for b in g[a]:
   if b not in seen:seen.add(b);queue.append(b)
 return seen
accessible=reachable(graph,base)&reachable(rev,base)
stops=[]
for n,lat,lon in desired:
 p=project(lat,lon);i=min(accessible,key=lambda i:dist(nodes[ids[i]],p))
 if dist(nodes[ids[i]],p)<140:stops.append({'name':n,'node':i})
data={'metadata':{'source':'OpenStreetMap API map bbox=114.931,4.881,114.946,4.900; full river relations 7441150 and 8755112','localOrigin':[LAT,LON],'scale':SCALE,'license':'ODbL 1.0','bounds':[-590,-740,590,740]},'nodes':[nodes[x] for x in ids],'edges':edges,'roads':roads,'buildings':buildings,'green':green,'water':water,'river':river,'landmarks':landmarks,'stops':stops}
json.dump(data,open(sys.argv[2],'w'),separators=(',',':'))
print({k:len(data[k]) for k in data if isinstance(data[k],list)},'stops:',stops,'landmarks',landmarks)
