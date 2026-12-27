import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {frontages,hip} from '../src/frontage.ts';
import {Architecture} from '../src/architecture.ts';
import {Network,nearestSegment,inPolygon,type Point,type WorldData} from '../src/world.ts';

const data:WorldData=JSON.parse(readFileSync('public/data/bsb.json','utf8'));
const net=new Network(data);

test('Facade normals point outside in either winding and hip vertices stay inside',()=>{
  const p:Point[]=[[0,0],[14,0],[14,8],[0,8]];
  for(const poly of [p,[...p].reverse()]){
    const faces=frontages(poly,net);
    assert.equal(faces.length,4);
    for(const {a,b,normal:n} of faces){
      assert.ok(!inPolygon([(a[0]+b[0])/2+n[0],(a[1]+b[1])/2+n[1]],poly));
    }
    const roof=hip(poly)!;
    assert.equal(roof.length,18);
    assert.ok(roof.filter(q=>!poly.includes(q)).every(q=>inPolygon(q,poly)));
  }
  assert.equal(hip([[0,0],[2,0],[1,.25],[0,2]]),null);
});

test('Canopy projections stay outside mapped traffic lanes',()=>{
  let count=0;
  for(const building of data.buildings){
    for(const f of frontages(building.p,net)){
      if(!f.depth)continue;
      count++;
      for(let i=0;i<=16;i++){
        const p:Point=[f.a[0]+(f.b[0]-f.a[0])*i/16+f.depth*f.normal[0],
                       f.a[1]+(f.b[1]-f.a[1])*i/16+f.depth*f.normal[1]];
        for(const id of net.nearby(net.grid,p)){
          const [a,b,w]=data.roads[id];
          assert.ok(nearestSegment(p,a,b).d>=w/2+.49);
        }
      }
    }
  }
  assert.ok(count>100);
});

test('All building tiles have valid texture coordinates and finite, nonzero triangles',()=>{
  const architecture=new Architecture(net);
  data.buildings.forEach((b,i)=>{
    const center:Point=[0,0];
    for(const [x,z] of b.p){center[0]+=x/b.p.length;center[1]+=z/b.p.length}
    architecture.add(b,i,!b.landmark&&net.onWater(center)?1.3:0);
  });
  assert.ok(architecture.tiles.size>0);
  for(const {positions:p,uv,nightUv,index} of architecture.tiles.values()){
    assert.equal(uv.length*3,p.length*2);
    assert.equal(nightUv.length,uv.length);
    assert.ok(nightUv.every(n=>n>=0&&n<=1));
    assert.ok(p.every(Number.isFinite));
    assert.ok(uv.every(n=>n>=0&&n<=1));
    for(let i=0;i<index.length;i+=3){
      const [a,b,c]=index.slice(i,i+3).map(n=>n*3);
      const [x,y,z]=[0,1,2].map(k=>p[b+k]-p[a+k]);
      const [u,v,w]=[0,1,2].map(k=>p[c+k]-p[a+k]);
      assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-8);
    }
  }
});
