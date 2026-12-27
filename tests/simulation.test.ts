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

test('Manual steering and reverse stay outside unbridged mapped water',()=>{const s=new Simulation(net);for(let i=0;i<480;i++){s.tick(1/60,{throttle:i<240?1:-.8,steer:i<240?-.75:.6,brake:false,assist:false});const r=net.nearestRoad(s.p);assert.ok(!net.onWater(s.p)||r.d<=r.w*.57+.7,'car left roadway into water')}});
