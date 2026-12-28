import {distance,nearestSegment,type Network,type Point} from './world.ts';
import type {Simulation} from './simulation.ts';

const bearing=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
export const turn=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

// Start from the actual segment, including one-way restrictions. Snapping
// only to a vertex used to send a driver back along a long road on reload.
export function routeFrom(net:Network,p:Point,target:number){
  const nodes=net.data.nodes;
  const nearest=net.nearestNode(p);
  if(distance(nodes[nearest],p)<.6)return net.route(nearest,target);
  let best=Infinity,from=-1,to=-1,oneWay=false;
  for(const [a,b,,,one] of net.data.edges){
    const d=nearestSegment(p,nodes[a],nodes[b]).d;
    if(d<best){best=d;from=a;to=b;oneWay=!!one}
  }
  if(from<0||best>9)return [];
  let route:number[]=[],shortest=Infinity;
  for(const start of oneWay?[to]:[to,from]){
    const path=net.route(start,target);
    if(!path.length)continue;
    let total=distance(p,nodes[start]);
    for(let i=1;i<path.length;i++)total+=distance(nodes[path[i-1]],nodes[path[i]]);
    if(total<shortest){route=path;shortest=total}
  }
  return route;
}

export function nextTurn(sim:Simulation){
  const {route,p,heading,net}=sim,{nodes,metadata}=net.data;
  if(!route.length)return null;
  let previous=p,angle=heading,travel=0;
  for(const id of route){
    const q=nodes[id],len=distance(previous,q);
    if(len<1.25)continue;
    const next=bearing(previous,q),delta=turn(angle,next);
    // Ignore tiny bends and short diagonal joins at intersections.
    if(Math.abs(delta)>.58&&len>=3){
      const direction=Math.abs(delta)>2.44?'uturn':delta>0?'left':'right';
      return {direction,metres:Math.round(travel/metadata.scale)};
    }
    if(len>=3)angle=next;
    travel+=len;previous=q;
  }
  return {direction:'straight',metres:Math.round(travel/metadata.scale)};
}

// Offset the route to the driving side. Keep the destination centred so
// pickup and delivery distances still reference the exact mapped stop.
export function lanePoints(net:Network,origin:Point,route:number[]):Point[]{
  const nodes=net.data.nodes;
  return route.map((id,i)=>{
    const q=nodes[id];
    if(i===route.length-1||i===0&&distance(origin,q)<.85)return q;
    const a=i===0?origin:nodes[route[i-1]],b=nodes[route[i+1]];
    const incoming=bearing(a,q);
    const yaw=incoming+turn(incoming,bearing(q,b))*.5;
    const lane:Point=[q[0]+1.38*Math.cos(yaw),q[1]-1.38*Math.sin(yaw)];
    return net.blocked(lane)||net.inOpenWater(lane)?q:lane;
  });
}
