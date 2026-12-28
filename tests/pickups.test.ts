import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {Network,distance,type WorldData} from '../src/world.ts';
import {Simulation} from '../src/simulation.ts';
import {checkpoint,restore} from '../src/save.ts';
const data:WorldData=JSON.parse(readFileSync('public/data/bsb.json','utf8'));
const net=new Network(data);
const gps={throttle:0,steer:0,brake:false,assist:true};
for(const [i,name] of ['Brunei International Airport','Pasar Gadong'].entries()){
  test(name+' passenger pickup from Bandar, resume, deliver and pay once',()=>{
    let s=new Simulation(net);
    const j=s.jobs.find(j=>j.service==='Ride'&&data.stops[j.from].name===name)!;
    assert.ok(s.choose(j.id));assert.ok(!s.interact());
    for(const stop of [j.from,j.to]){
      const target=data.nodes[s.stopNode(stop)];
      assert.equal(s.route.at(-1),s.stopNode(stop));
      for(let n=0;n<30000&&distance(s.p,target)>1.6&&!s.stranded;n++)s.tick(.035,gps);
      s.tick(.035,gps);
      assert.ok(distance(s.p,target)<2,name+' at '+s.p);
      assert.ok(!net.blocked(s.p)&&!net.inOpenWater(s.p));
      if(stop===j.from){
        const save=checkpoint(s,{lesson:0,muted:false,lang:'bn'});
        s=new Simulation(net);assert.ok(restore(s,save));assert.ok(s.atPickup);
        const landmark=data.buildings.find(b=>b.landmark===(i?'market':'terminal'))!;
        assert.ok(landmark.p.some(p=>distance(p,s.p)<48));
      }
      assert.ok(s.interact());
    }
    assert.equal(s.stats.cash,100+j.pay);assert.equal(s.stats.completed,1);
    assert.equal(s.stats.condition,100);assert.ok(!s.interact());
  });
}
test('incoming passenger offers include the airport and market',()=>{
  const s=new Simulation(net);s.stats.guided=true;
  const seen=new Set<string>();
  for(let i=0;i<9;i++){
    s.bookings.advance(s,31);
    const job=s.bookings.pending!;
    if(job.service==='Ride')seen.add(data.stops[job.from].name);
    s.bookings.advance(s,16);
  }
  assert.ok(seen.has('Pasar Gadong')&&seen.has('Brunei International Airport'));
});
