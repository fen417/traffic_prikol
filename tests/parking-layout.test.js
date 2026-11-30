import {test} from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {bodiesOverlap,vehiclePoint} from '../src/sim/junctions.js';
import {parkedPrivateCars} from '../src/sim/fleet.js';

for(const [seed,type] of [[417,2],[417,5],[123,2]])test('parking bay clearance, seed '+seed+', road '+type,()=>{
  let s=E.initial(seed,'sandbox');
  for(const t of s.towns.slice(1))assert.ok(E.build(s,{a:s.towns[0],b:t,type,z:0}).ok);
  let g=E.graph(s);E.recalc(s,g);
  for(let step=0;step<=3000;step++){
    if(step%10===0){
      const parked=parkedPrivateCars(s),moving=s.vehicles.map(v=>({...v,...vehiclePoint(g,v,s.time)}));
      for(let i=0;i<parked.length;i++){
        for(let j=i+1;j<parked.length;j++)assert.ok(!bodiesOverlap(parked[i],parked[j]),'parked cars overlap');
        for(const v of moving)assert.ok(!bodiesOverlap(parked[i],v),'parked car overlaps moving traffic');
      }
    }
    if(step<3000)g=E.tick(s,g);
  }
  assert.ok(s.stats.trips>0);
});
