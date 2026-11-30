import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {vehiclePoint,bodiesOverlap} from '../src/sim/junctions.js';
function setup(){
  const s=E.initial(417,'sandbox');
  for(const t of s.towns.slice(1))assert.ok(E.build(s,{a:s.towns[0],b:t,type:2,z:0}).ok);
  const g=E.graph(s);E.recalc(s,g);return {s,g};
}
test('old v3 road journeys restart from their parking buildings, with stable fleet IDs',()=>{
  let {s,g}=setup();for(let i=0;i<500;i++)g=E.tick(s,g);
  assert.ok(s.vehicles.length);
  const ids=s.buildings.flatMap(b=>b.fleet.map(a=>a.id)).sort((a,b)=>a-b);
  const roads=s.roads.length,cash=s.cash;
  delete s.trafficModel;
  let restored=E.validate(s);
  assert.equal(restored.trafficModel,2);assert.equal(restored.vehicles.length,0);
  assert.equal(restored.roads.length,roads);assert.equal(restored.cash,cash);
  assert.deepEqual(restored.buildings.flatMap(b=>b.fleet.map(a=>a.id)).sort((a,b)=>a-b),ids);
  let h=E.graph(restored);E.recalc(restored,h);let trips=restored.stats.trips;
  for(let i=0;i<2500;i++)h=E.tick(restored,h);
  assert.ok(restored.stats.trips>trips);
});
test('new saves preserve active turns and resume without teleporting or overlapping',()=>{
  let {s,g}=setup();for(let i=0;i<1800&&!s.vehicles.some(v=>v.turn);i++)g=E.tick(s,g);
  assert.ok(s.vehicles.some(v=>v.turn));
  const before=new Map(s.vehicles.map(v=>[v.id,vehiclePoint(g,v,s.time)]));
  let restored=E.validate(s),h=E.graph(restored);E.recalc(restored,h);
  for(const v of restored.vehicles){
    const a=before.get(v.id),b=vehiclePoint(h,v,restored.time);
    assert.ok(a&&Math.hypot(a.x-b.x,a.y-b.y)<.1);
  }
  let previous=before;
  for(let i=0;i<500;i++){
    h=E.tick(restored,h);
    const ps=restored.vehicles.map(v=>({...v,...vehiclePoint(h,v,restored.time)}));
    for(const p of ps){const a=previous.get(p.id);if(a)assert.ok(Math.hypot(a.x-p.x,a.y-p.y)<5);}
    for(let a=0;a<ps.length;a++)for(let b=a+1;b<ps.length;b++)assert.ok(!bodiesOverlap(ps[a],ps[b]));
    previous=new Map(ps.map(p=>[p.id,p]));
  }
});
