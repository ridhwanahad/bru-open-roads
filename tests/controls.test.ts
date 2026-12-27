import assert from 'node:assert/strict';
import {test} from 'node:test';
import {analogAxis} from '../src/controls.ts';
test('Joystick dead zone, positive/negative direction, analog pressure and clamp',()=>{assert.equal(analogAxis(0,36),0);assert.equal(analogAxis(3,36),0);assert.equal(analogAxis(50,36),1);assert.equal(analogAxis(-50,36),-1);assert.ok(analogAxis(18,36)>0&&analogAxis(18,36)<1);assert.equal(analogAxis(-18,36),-analogAxis(18,36))});

import {steeringYawDelta} from '../src/simulation.ts';
test('Screen-relative left/right steering is correct in +Z vehicle basis, and reverses correctly in reverse',()=>{
  assert.ok(steeringYawDelta(1,8,.1)<0,'screen right is negative yaw');
  assert.ok(steeringYawDelta(-1,8,.1)>0,'screen left is positive yaw');
  assert.ok(steeringYawDelta(1,-3,.1)>0,'right while reversing rotates rear correctly');
  assert.equal(steeringYawDelta(1,0,.1),0,'not rotating when stationary');
});
