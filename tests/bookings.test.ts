import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {Network} from '../src/world.ts';
import {Simulation} from '../src/simulation.ts';
import {checkpoint,restore} from '../src/save.ts';
import {premium,services,tripEstimate} from '../src/bookings.ts';

const net=new Network(JSON.parse(readFileSync('public/data/bsb.json','utf8')));
function driver(){
  const sim=new Simulation(net);
  sim.stats.guided=true;
  return sim;
}
test('15-second offers rotate through all services without penalising declines or timeouts',()=>{
  const s=driver(),b=s.bookings;
  const before=structuredClone(s.stats);
  b.advance(s,7);assert.equal(b.pending,null);
  b.advance(s,1);
  for(const [i,service] of services.entries()){
    if(i)b.advance(s,30);
    const job=b.pending!;
    assert.equal(job.service,service);
    assert.match(tripEstimate(net,job),/^\d+\.\d km · ~[1-9]\d* min$/);
    assert.equal(b.remaining,15);
    b.advance(s,14);assert.equal(b.remaining,1);
    if(i%2===0)s.decline(job.id);
    else b.advance(s,1);
    assert.equal(b.pending,null);
    assert.equal(s.active,null);
    assert.deepEqual(s.stats,before);
  }
});
test('peak and rain bonuses stack, hold through refresh and pay only once',()=>{
  assert.equal(premium(419,false),0);assert.equal(premium(420,false),20);
  assert.equal(premium(540,true),15);assert.equal(premium(1020,true),35);
  assert.equal(premium(1140,false),0);
  const s=driver(),base=s.jobs[0].pay;
  s.weather='rain';s.stats.time=480;
  s.bookings.advance(s,8);
  const j=s.bookings.pending!;
  assert.equal(j.pay,Math.round(base*1.35));
  s.stats.time=620;s.weather='clear';s.now=41;
  s.tick(.02,{steer:0,throttle:0,assist:false,brake:true});
  s.quote(j);assert.equal(j.bonus,35);
  assert.ok(s.choose(j.id));assert.equal(s.bookings.pending,null);
  assert.equal(s.target,s.stopNode(j.from));
  assert.ok(s.interact());
  const next=driver();
  restore(next,checkpoint(s,{lesson:0,lang:'bn',muted:false}));
  next.p=net.data.nodes[next.target!];
  assert.ok(next.interact());assert.ok(!next.interact());
  assert.equal(next.stats.cash,100+Math.round(base*1.35));
  assert.equal(next.stats.completed,1);
  next.bookings.advance(next,29);assert.equal(next.bookings.pending,null);
  next.bookings.advance(next,1);assert.ok(next.bookings.pending);
});
test('no interruptions during guide, active trips, recovery or offline free roam',()=>{
  const s=new Simulation(net),b=s.bookings;
  const quiet=()=>{b.advance(s,90);assert.equal(b.pending,null)};
  quiet();s.stats.guided=true;s.incident='grass';quiet();
  s.incident=null;s.stats.condition=15;quiet();s.stats.condition=100;
  b.setOnline(false);quiet();
  const next=driver();
  restore(next,checkpoint(s,{lesson:4,muted:false,lang:'bn'}));
  assert.equal(next.bookings.online,false);
  assert.ok(s.choose(s.jobs[0].id));b.setOnline(true);quiet();
  assert.ok(s.interact());quiet();
});
test('manual acceptance supersedes a different incoming request and replaces free-roam GPS',()=>{
  const s=driver();
  s.navigate(3);s.bookings.advance(s,10);
  assert.equal(s.bookings.pending?.service,'Ride');
  const food=s.jobs[1];assert.ok(s.choose(food.id));
  assert.equal(s.bookings.pending,null);assert.equal(s.destination,null);
  assert.equal(s.route.at(-1),s.stopNode(food.from));
  assert.ok(!s.choose(s.jobs[0].id));
});
