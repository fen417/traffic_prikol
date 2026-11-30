import test from 'node:test';
import assert from 'node:assert/strict';
import {lightProfile} from '../src/render/art-direction.js';
test('lighting profiles are finite, periodic and keep night readable',()=>{
 const day=lightProfile('day',0),eve=lightProfile('evening',0),night=lightProfile('cycle',17*60);
 assert.ok(day.direct>eve.direct);assert.ok(eve.warm>day.warm);
 assert.ok(night.ambient>=.7);assert.ok(night.direct<day.direct);
 for(let t=0;t<1440;t+=15){const p=lightProfile('cycle',t);assert.ok(Object.values(p).every(Number.isFinite));assert.deepEqual(p,lightProfile('cycle',t+1440));}
});
