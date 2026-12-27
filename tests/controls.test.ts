import assert from 'node:assert/strict';
import {test} from 'node:test';
import {analogAxis} from '../src/controls.ts';
test('Joystick dead zone, positive/negative direction, analog pressure and clamp',()=>{assert.equal(analogAxis(0,36),0);assert.equal(analogAxis(3,36),0);assert.equal(analogAxis(50,36),1);assert.equal(analogAxis(-50,36),-1);assert.ok(analogAxis(18,36)>0&&analogAxis(18,36)<1);assert.equal(analogAxis(-18,36),-analogAxis(18,36))});
