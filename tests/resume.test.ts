import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {Network, distance, type WorldData} from '../src/world.ts';
import {Simulation} from '../src/simulation.ts';
const data:WorldData=JSON.parse(fs.readFileSync('public/data/bsb.json','utf8'));
const net=new Network(data);

import {checkpoint,restore} from '../src/save.ts';
import {greetings} from '../src/customers.ts';
const prefs={lesson:3,muted:true,lang:'ms'};
function reload(s:Simulation){
  const next=new Simulation(net);
  assert.deepEqual(restore(next,JSON.parse(JSON.stringify(checkpoint(s,prefs)))),prefs);
  assert.deepEqual(next.p,s.p);assert.equal(next.heading,s.heading);assert.equal(next.speed,0);
  assert.equal(next.target,s.target);assert.deepEqual(next.active,s.active);
  if(next.target!==null)assert.equal(next.route.at(-1),next.target);
  return next;
}
test('save during pickup and delivery, restore timer, tip and damage then pay once',()=>{
  let s=new Simulation(net);
  s.weather='rain';s.weatherClock=72;s.heading=1.4;s.speed=1;
  assert.ok(s.choose(s.jobs[0].id));s=reload(s);
  for(let i=0;i<greetings[s.active!.person][0];i++){s.now++;s.honk()}
  const pay=s.active!.pay;
  assert.ok(s.interact());s.cleanJob=false;s.now+=4;
  const elapsed=s.now-s.lastJobTime;
  s=reload(s);
  assert.equal(s.phase,'drop');assert.equal(s.tipReady,true);assert.equal(s.cleanJob,false);
  assert.equal(s.now-s.lastJobTime,elapsed);assert.equal(s.weather,'rain');
  s.p=[...data.nodes[s.target!]];assert.ok(s.interact());
  s=reload(s);assert.equal(s.stats.cash,103+pay);assert.equal(s.stats.completed,1);
  assert.ok(!s.interact());
});
test('corrupt location or map stop keeps wallet without spawning an invalid job',()=>{
  const s=new Simulation(net);s.stats.cash=295;s.choose(s.jobs[0].id);
  const a=checkpoint(s,prefs),b=checkpoint(s,prefs);
  a.drive.p=[999,999];b.drive.mission!.job.to=-1;
  for(const v of [a,b]){
    const n=new Simulation(net);assert.equal(restore(n,v),null);
    assert.equal(n.stats.cash,295);assert.equal(n.active,null);
  }
});
test('daily reward paid once across continued sessions',()=>{
  let s=new Simulation(net);
  for(let i=0;i<5;i++){
    s.choose(s.jobs[0].id);s.p=[...data.nodes[s.target!]];s.interact();
    s.p=[...data.nodes[s.target!]];s.interact();s=reload(s);
  }
  assert.equal(s.stats.history.filter(h=>h.label==='Daily bonus').length,1);
});
