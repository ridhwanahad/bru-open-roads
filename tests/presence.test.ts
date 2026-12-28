import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Presence} from '../src/presence.ts';

test('session counts require consent and active play, with a 30 second interval',async()=>{
  const calls:number[]=[];
  const p=new Presence(async slot=>{calls.push(slot)});
  await p.tick(0,true);
  p.consent(true);
  await p.tick(30000,false);
  assert.equal(calls.length,0);
  await p.tick(30000,true);await p.tick(59999,true);
  assert.equal(calls.length,1);
  await p.tick(60000,true);
  p.consent(false);await p.tick(100000,true);
  assert.equal(calls.length,2);assert.equal(calls[0],calls[1]);
  assert.ok(calls[0]>=0&&calls[0]<=65535);
});
test('a dropped request backs off without breaking play or overlapping writes',async()=>{
  let requests=0;
  const p=new Presence(async()=>{requests++;throw Error('Offline')});
  p.consent(true);
  await Promise.all([p.tick(0,true),p.tick(31000,true)]);
  await p.tick(119999,true);assert.equal(requests,1);
  await p.tick(120000,true);assert.equal(requests,2);
});
