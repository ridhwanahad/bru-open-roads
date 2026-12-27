import {distance,inPolygon,nearestSegment,type Network,type Point} from './world.ts';

export interface Front {
  a:Point; b:Point; length:number; bays:number;
  normal:Point; street:boolean; depth:number;
}

// Order each face so tangent × up is the outward normal, independent of OSM winding.
export function frontages(poly:Point[],net:Network):Front[]{
  const area=poly.reduce((sum,[x,z],i)=>{
    const next=poly[(i+1)%poly.length];
    return sum+x*next[1]-z*next[0];
  },0);
  if(Math.abs(area)<.001)return [];
  const faces:Front[]=[];
  for(let i=0;i<poly.length;i++){
    let a=poly[i],b=poly[(i+1)%poly.length];
    if(area>0)[a,b]=[b,a];
    const length=distance(a,b);
    if(length<1.5)continue;
    const normal:Point=[(a[1]-b[1])/length,(b[0]-a[0])/length];
    const mid:Point=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    const road=net.nearestRoad(mid);
    const facing=(road.q[0]-mid[0])*normal[0]+(road.q[1]-mid[1])*normal[1];
    const street=facing>0&&road.d<24&&length>3;
    let depth=0;
    if(street){
      // Check all nearby carriageways, including the far ends of long corner shops.
      // Distance to the road can decrease by at most half a sample interval.
      const steps=Math.ceil(length/1.5);
      let free=2.1;
      for(let k=0;k<=steps&&free>.6;k++){
        const p:Point=[a[0]+(b[0]-a[0])*k/steps,a[1]+(b[1]-a[1])*k/steps];
        for(const id of net.nearby(net.grid,p)){
          const [u,v,width]=net.data.roads[id];
          free=Math.min(free,nearestSegment(p,u,v).d-width*.5-.5-length/(2*steps));
        }
      }
      if(free>.6){
        const outside:Point=[mid[0]+normal[0]*free,mid[1]+normal[1]*free];
        if(!inPolygon(outside,poly)&&!net.blocked(outside)&&!net.onWater(outside))depth=free;
      }
    }
    faces.push({a,b,length,normal,street,depth,bays:Math.min(32,Math.max(1,Math.round(length/3.6)))});
  }
  return faces;
}

// Use a short hip ridge only for ordinary convex four-sided houses.
// For complex footprints the renderer retains the existing roof form.
export function hip(poly:Point[]):Point[]|null{
  if(poly.length!==4)return null;
  let i=0;
  for(let j=1;j<4;j++)if(distance(poly[j],poly[(j+1)%4])<distance(poly[i],poly[(i+1)%4]))i=j;
  const [a,b,c,d]=[0,1,2,3].map(j=>poly[(j+i)%4]);
  const cross=([x,z]:Point,[u,v]:Point,[r,s]:Point)=>(u-x)*(s-z)-(v-z)*(r-x);
  const turns=[cross(a,b,c),cross(b,c,d),cross(c,d,a),cross(d,a,b)];
  if(!turns.every(t=>t*turns[0]>0))return null;
  const between=(p:Point,q:Point,t:number):Point=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  const left=between(a,b,.5),right=between(c,d,.5);
  const cut=Math.min(.39,distance(a,b)*.43/Math.max(.1,distance(left,right)));
  const l=between(left,right,cut),r=between(right,left,cut);
  return [a,b,l,b,c,r,b,r,l,c,d,r,d,a,l,d,l,r];
}
