import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nightLevel,streetLamps} from '../src/lighting.ts';
import {distance,nearestSegment,Network,type WorldData} from '../src/world.ts';

const data:WorldData=JSON.parse(readFileSync('public/data/bsb.json','utf8'));
const net=new Network(data);

test('lighting fades at both ends of the day and stays on through midnight',()=>{
  for(const t of [1080,1200,1439,0,60,360])assert.equal(nightLevel(t),1);
  for(const t of [405,480,720,1035])assert.equal(nightLevel(t),0);
  for(let i=0;i<45;i++){
    assert.ok(nightLevel(1035+i)<nightLevel(1036+i));
    assert.equal(nightLevel(1035+i),nightLevel(405-i));
  }
});

test('streetlights reach the start and every pole clears junctions, water and buildings',()=>{
  const lamps=streetLamps(net);
  assert.ok(lamps.some(l=>distance(l.head,data.nodes[data.stops[0].node])<18));
  assert.ok(lamps.length>100);
  for(const {base,head} of lamps){
    assert.ok(!net.onWater(base)&&!net.blocked(base));
    assert.ok(Math.abs(distance(head,base)-2.4)<1e-6);
    for(const [u,v,width] of data.roads){
      assert.ok(nearestSegment(base,u,v).d>=width/2+.75);
    }
  }
});
