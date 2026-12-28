import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {Network, distance, type WorldData} from '../src/world.ts';
import {Simulation} from '../src/simulation.ts';
const data:WorldData=JSON.parse(fs.readFileSync('public/data/bsb.json','utf8'));
const net=new Network(data);
test('Actual OSM dataset, all selected service stops mutually routable',()=>{assert.ok(data.roads.length>2000);assert.ok(data.buildings.length>500);for(const a of data.stops)for(const b of data.stops)assert.ok(net.route(a.node,b.node).length,`${a.name} to ${b.name}`)});
test('All four job types accept, pickup, deliver, pay only once, update rating',()=>{for(const j of new Simulation(net).jobs){const s=new Simulation(net);const job=s.jobs.find(x=>x.service===j.service)!;assert.ok(s.choose(job.id));s.p=[999,999];assert.equal(s.interact(),false);s.p=[...data.nodes[data.stops[job.from].node]];assert.ok(s.interact());assert.equal(s.phase,'drop');assert.ok(!s.interact());s.p=[...data.nodes[data.stops[job.to].node]];assert.ok(s.interact());assert.equal(s.stats.cash,100+job.pay);assert.equal(s.stats.completed,1);assert.ok(!s.interact())}});
test('manual driving updates position, fuel and time',()=>{const s=new Simulation(net),p=[...s.p] as [number,number];for(let i=0;i<90;i++)s.tick(1/60,{throttle:1,steer:0,brake:false,assist:false});assert.ok(distance(p,s.p)>1);assert.ok(s.stats.fuel<100);assert.ok(s.stats.time>600)});
test('economy rejects unaffordable car; refuel and repair deduct cost',()=>{const s=new Simulation(net);assert.equal(s.buy(2),false);s.stats.fuel=50;assert.ok(s.service('fuel'));assert.equal(s.stats.fuel,100);assert.equal(s.stats.cash,89);s.stats.condition=50;assert.ok(s.service('repair'));assert.equal(s.stats.condition,100);assert.equal(s.stats.cash,69)});
test('GPS assisted pickup and delivery can traverse both routes',()=>{const s=new Simulation(net);assert.ok(s.choose(s.jobs[0].id));let elapsed=0;for(let phase=0;phase<2;phase++){let done=false;for(let i=0;i<60*220;i++){s.tick(1/60,{throttle:0,steer:0,brake:false,assist:true});if(s.interact()){done=true;break}elapsed+=1/60;}assert.ok(done,`phase ${phase}: at ${s.p}, target ${data.nodes[s.target!]}; ${elapsed}s`)}assert.equal(s.stats.completed,1)});

test('Leaving the bank triggers a water rescue and prevents driving underwater',()=>{
  const s=new Simulation(net);
  for(let i=0;i<480;i++){
    s.tick(1/60,{throttle:i<240?1:-.8,steer:i<240?-.75:.6,brake:false,assist:false});
    if(net.inOpenWater(s.p)){
      assert.equal(s.incident,'water');
      assert.equal(s.speed,0);
    }
  }
  assert.equal(s.incident,'water');
  assert.ok(s.callTow());
  assert.equal(net.inOpenWater(s.p),false);
});

import {career,reward,tierIndex,profile} from '../src/career.ts';
import {migrate} from '../src/save.ts';
test('Legacy driver retains wallet, history and mission credit',()=>{
  const {career:old,guided,...legacy}=new Simulation(net).stats;
  legacy.completed=7;
  legacy.cash=280;
  legacy.history.push({label:'BRU Food',delta:12});
  const migrated=migrate(legacy as typeof Simulation.prototype.stats);
  assert.equal(migrated.cash,280);
  assert.deepEqual(migrated.history,legacy.history);
  assert.equal(migrate(migrated).career.xp,700);
  assert.equal(migrated.career.perfect,0);
});
test('Tier boundaries, streak reset, badges and best fare',()=>{
  [0,150,500,1200,2500,5000,10000].forEach((xp,i)=>{
    assert.equal(tierIndex(xp),i);
    if(i)assert.equal(tierIndex(xp-1),i-1);
  });
  const c=career();
  for(const type of ['Ride','Food','Logistics','Express','Ride'] as const)reward(c,type,36,true,5);
  assert.equal(reward(c,'Ride',10,false,4),100);
  assert.equal(c.bestClean,5);
  assert.equal(c.clean,0);
  assert.equal(c.bestPay,36);
  const html=profile({...new Simulation(net).stats,career:c});
  for(const badge of ['Safe hands','All services','Customer favourite'])assert.ok(html.includes('🏅 '+badge));
});
test('A clipped front corner blocks the car and removes clean bonus',()=>{
  const world=new Network(data),s=new Simulation(world);
  s.choose(s.jobs[0].id);
  const [x,z]=s.p;
  world.blocked=([a,b])=>a>x+.7&&b>z+1.6;
  s.heading=0;s.speed=6;
  s.tick(.03,{throttle:1,steer:0,assist:false,brake:false});
  assert.deepEqual(s.p,[x,z]);
  assert.equal(s.cleanJob,false);
  s.p=data.nodes[s.target!];s.interact();
  s.p=data.nodes[s.target!];s.interact();s.interact();
  assert.equal(s.stats.career.xp,150);
});
test('Repeated mission payouts reach all seven tiers without duplicate credit',()=>{
  const s=new Simulation(net),seen=new Set([tierIndex(s.stats.career.xp)]);
  for(let i=0;i<70;i++){
    assert.ok(s.choose(s.jobs[i%4].id));
    for(let stop=0;stop<2;stop++){
      s.p=[...data.nodes[s.target!]];
      assert.ok(s.interact());
    }
    const xp=s.stats.career.xp;
    assert.equal(s.interact(),false);
    assert.equal(s.stats.career.xp,xp);
    seen.add(tierIndex(xp));
  }
  assert.equal(s.stats.completed,70);
  assert.deepEqual([...seen],[0,1,2,3,4,5,6]);
});

import {routeMetres} from '../src/map.ts';
test('Waterfront distance uses the routed graph and geographic scale',()=>{
  const s=new Simulation(net);
  s.choose(s.jobs[0].id);
  assert.equal(routeMetres(s),0);
  s.interact();
  assert.ok(routeMetres(s)>distance(s.p,data.nodes[s.target!])/data.metadata.scale);
});

import {customers,feedback} from '../src/customers.ts';
test('Each customer has a distinct voice and responds to service quality',()=>{
  assert.equal(new Set(Object.values(customers).map(c=>c.request)).size,12);
  assert.equal(feedback('Amin',220,false,100).stars,5);
  assert.equal(feedback('Farah',220,false,100).stars,4);
  assert.equal(feedback('Hadi',220,true,100).stars,4.5);
  assert.equal(feedback('Suri',220,true,100).stars,5);
  const s=new Simulation(net);
  s.choose(s.jobs[1].id);
  s.cleanJob=false;
  for(let i=0;i<2;i++){s.p=data.nodes[s.target!];assert.ok(s.interact())}
  assert.equal(s.stats.rating,4);
  assert.equal(s.stats.career.perfect,0);
  assert.ok(s.events.at(-1)?.includes(customers.Farah.impact));
});

import {promenadeClear} from '../src/landmarks.ts';
test('Lagoon promenade leaves the starting junction and north entrance open',()=>{
  const clear=(i:number)=>promenadeClear(data,102+Math.sin(i*.22)*3,20+i*10.8);
  for(const i of [0,11,12,13])assert.equal(clear(i),false);
  for(const i of [1,5,9])assert.equal(clear(i),true);
});

import {cars,type Stats} from '../src/simulation.ts';
import {greetings,smallTalk} from '../src/customers.ts';
test('Garage migration preserves old upgrade access and allows buying out of order',()=>{
  const s=new Simulation(net);
  const {owned,paint,tips,duck,...legacy}=s.stats;
  s.stats=migrate({...legacy,car:2,cash:500} as Stats);
  assert.deepEqual(s.stats.owned,[0,1,2]);
  assert.equal(s.stats.car,2);
  assert.equal(s.stats.duck,false);
  assert.ok(s.selectCar(0));
  assert.ok(s.buy(3));
  assert.equal(s.stats.cash,110);
  assert.ok(!s.buy(3));
  assert.ok(s.selectCar(2));
  assert.deepEqual(migrate(s.stats).owned,[0,1,2,3]);
  const fresh=new Simulation(net);
  fresh.stats.cash=500;
  assert.equal(fresh.selectCar(3),false);
  assert.ok(fresh.buy(3));
  assert.deepEqual(migrate(fresh.stats).owned,[0,3]);
  assert.ok(fresh.buy(0)===false);
  assert.ok(!fresh.buy(6));
  assert.equal(fresh.stats.cash,110);
});
test('Every car has a distinct launch and steers in both directions',()=>{
  const speeds=new Set<number>();
  cars.forEach((_,index)=>{
    for(const steer of [-1,1]){
      const s=new Simulation(net);
      s.stats.car=index;
      const start=s.heading;
      for(let n=0;n<30;n++)s.tick(1/60,{throttle:1,brake:false,assist:false,steer});
      assert.ok((s.heading-start)*steer<0);
      speeds.add(s.speed);
    }
  });
  assert.equal(speeds.size,cars.length);
});
test('Only stopped pickup honks count and delivery credits a single optional tip',()=>{
  const s=new Simulation(net),j=s.jobs[0];
  s.choose(j.id);
  s.speed=3;
  s.honk();
  assert.equal(s.beeps,0);
  s.p=[999,999];s.speed=0;s.now++;s.honk();
  assert.equal(s.beeps,0);
  s.p=data.nodes[s.target!];
  for(let i=0;i<4;i++){s.now++;assert.ok(s.honk());assert.equal(s.honk(),false)}
  assert.equal(s.beeps,greetings[j.person][0]);
  assert.equal(s.stats.cash,100);
  assert.ok(s.interact());
  s.now+=13;
  for(let i=0;i<3;i++)s.tick(.02,{assist:false,steer:0,brake:true,throttle:0});
  assert.equal(s.events.filter(e=>e.includes(smallTalk[j.person])).length,1);
  s.p=data.nodes[s.target!];
  assert.ok(s.interact());
  assert.ok(!s.interact());
  assert.equal(s.stats.tips,3);
  assert.equal(s.stats.cash,103+j.pay);
  assert.equal(s.stats.history[0].delta,j.pay+3);
  s.choose(s.jobs[0].id);
  assert.equal(s.beeps,0);
});
