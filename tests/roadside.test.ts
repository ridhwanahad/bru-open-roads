import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {Network,distance,type WorldData,type Point} from '../src/world.ts';
import {Simulation} from '../src/simulation.ts';
import {checkpoint,restore} from '../src/save.ts';
import {nextTurn,routeFrom} from '../src/navigation.ts';
import {overlapsCar} from '../src/traffic.ts';

const data:WorldData=JSON.parse(readFileSync('public/data/bsb.json','utf8'));
const net=new Network(data);
const pedal={throttle:1,steer:0,brake:false,assist:false};
const gps={...pedal,throttle:0,assist:true};
function reload(s:Simulation){
  const next=new Simulation(net);
  assert.ok(restore(next,JSON.parse(JSON.stringify(checkpoint(s,{lang:'bn',muted:false,lesson:0})))));
  return next;
}
test('grass tow retains an active job and cannot charge twice or heal damage',()=>{
  let s=new Simulation(net);
  s.choose(s.jobs[0].id);s.interact();s.stats.condition=72;
  s.p=[177.905,109.32];s.heading=1.58619;
  for(let i=0;i<160;i++)s.tick(.025,pedal);
  assert.equal(s.incident,'grass');assert.equal(s.speed,0);assert.equal(s.cleanJob,false);
  s=reload(s);const p=s.p.slice();
  s.tick(.03,gps);assert.deepEqual(s.p,p);assert.equal(s.recover(),false);
  assert.equal(s.interact(),false);assert.ok(s.callTow());assert.equal(s.callTow(),false);
  assert.equal(s.stats.cash,95);assert.equal(s.stats.condition,72);
  assert.equal(s.phase,'drop');assert.equal(s.route.at(-1),s.target);
  assert.ok(net.nearestRoad(s.p).d<1);
});
test('river incident survives a refresh, charges once and offers emergency repair',()=>{
  let s=new Simulation(net);s.p=[92.67,178.34];s.heading=-2.41744;s.stats.cash=2;s.stats.condition=50;
  for(let i=0;i<150;i++)s.tick(.025,pedal);
  assert.equal(s.incident,'water');assert.equal(s.stats.condition,15);
  s=reload(s);assert.equal(s.incident,'water');assert.equal(s.stats.condition,15);
  assert.ok(s.callTow());assert.equal(s.stats.cash,0);assert.ok(s.broken);
  assert.ok(!s.recover());assert.ok(s.roadsideRepair());assert.equal(s.stats.condition,35);
  s.tick(.03,pedal);assert.ok(s.speed>0);
});
test('a mapped road spanning water stays passable and short shoulder excursions recover',()=>{
  const local=new Network({...data,water:[[[-25,-25],[25,-25],[25,25],[-25,25]]],
    buildings:[],roads:[[[0,-25],[0,25],8,'Bridge']],river:[]});
  const s=new Simulation(local);s.p=[0,0];s.heading=0;s.traffic=[];
  for(let i=0;i<60;i++)s.tick(.02,pedal);
  assert.ok(!s.stranded&&s.speed>0);
  local.data.water=[];s.speed=0;s.p=[5.5,0];s.heading=-Math.PI/2;
  for(let i=0;i<40;i++)s.tick(.02,pedal);
  assert.ok(!s.stranded);assert.equal(s.offRoadTime,0);
});
test('traffic contact damages once, adjacent lanes clear, and a breakdown requires paid repair',()=>{
  const s=new Simulation(net);s.choose(s.jobs[0].id);s.heading=0;s.speed=10;s.stats.condition=28;
  const car=s.traffic[0];car.paused=3;car.speed=0;car.yaw=0;
  car.p=[s.p[0]+2.7,s.p[1]];assert.ok(!overlapsCar(s.p,0,3.72,car));
  car.p=[s.p[0],s.p[1]+3.8];s.traffic=[car];
  s.tick(.03,pedal);assert.ok(s.broken);assert.equal(s.speed,0);assert.ok(!s.cleanJob);
  const damaged=s.stats.condition,price=s.repairPrice;
  for(let i=0;i<80;i++)s.tick(.03,gps);
  assert.equal(s.stats.condition,damaged);assert.ok(!s.interact());assert.ok(!s.recover());
  assert.ok(s.roadsideRepair());assert.equal(s.stats.cash,100-price);assert.equal(s.stats.condition,100);
  assert.ok(!s.roadsideRepair());
});
test('correct left/right cues, route re-entry and free-roam destination restore',()=>{
  const s=new Simulation(net);
  s.heading=0;const x=s.p[0],z=s.p[1];
  for(const sign of [-1,1]){
    const p:Point=[x+20*sign,z];
    const world=new Network({...data,nodes:[...data.nodes,p]});
    const drive=new Simulation(world);drive.heading=0;drive.route=[data.nodes.length];
    assert.equal(nextTurn(drive)?.direction,sign>0?'left':'right');
  }
  const a=s.stopNode(0),b=s.stopNode(1);
  const path=net.route(a,b),start=data.nodes[a],next=data.nodes[path[1]];
  const mid:Point=[(start[0]+next[0])/2,(start[1]+next[1])/2];
  assert.equal(routeFrom(net,mid,b)[0],path[1]);
  s.navigate(1);const restored=reload(s);
  assert.equal(restored.target,b);assert.equal(restored.destination,1);
  restored.choose(restored.jobs[0].id);assert.equal(restored.destination,null);
  assert.ok(!restored.navigate(2));
});
test('assisted navigation reaches each ordered pair of service stops without stranding',()=>{
  const s=new Simulation(net);
  for(const from of data.stops)for(const [i,to] of data.stops.entries()){
    if(from===to)continue;
    s.p=[...data.nodes[from.node]];s.speed=0;s.stats.fuel=100;
    assert.ok(s.navigate(i));
    for(let n=0;n<30000&&s.target!==null&&!s.stranded;n++)s.tick(.035,gps);
    assert.ok(distance(s.p,data.nodes[to.node])<3,from.name+' to '+to.name);
    assert.equal(s.target,null);assert.equal(s.stats.condition,100);
  }
});
test('holding the accelerator against the same car cannot drain condition repeatedly',()=>{
  const s=new Simulation(net);
  const car=s.traffic[0];s.traffic=[car];s.heading=0;s.speed=6;
  car.p=[s.p[0],s.p[1]+3.8];car.speed=0;car.yaw=0;car.paused=10;
  s.tick(.03,pedal);
  const after=s.stats.condition;
  car.paused=10; // Keep the test vehicle parked after the impact pause.
  assert.ok(after<100&&after>20);
  for(let i=0;i<80;i++)s.tick(.03,pedal);
  assert.equal(s.stats.condition,after);
  for(let i=0;i<40;i++)s.tick(.03,{...pedal,throttle:-1});
  assert.ok(distance(s.p,car.p)>5);
  for(let i=0;i<80;i++)s.tick(.03,pedal);
  assert.ok(s.stats.condition<after);
});
