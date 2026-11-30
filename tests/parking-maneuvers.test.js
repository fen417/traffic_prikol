import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {vehiclePoint,bodiesOverlap} from '../src/sim/junctions.js';
import {parkedPrivateCars} from '../src/sim/fleet.js';
function setup(type=2,seed=417){
 const s=E.initial(seed,'sandbox');s.parkingManeuvers=true;
 for(const t of s.towns.slice(1))assert.ok(E.build(s,{a:s.towns[0],b:t,type,z:0}).ok);
 const g=E.graph(s);E.recalc(s,g);return {s,g};
}
for(const [type,steps] of [[2,3000],[5,2400]])test('parking: continuous complete journeys and no vehicle overlap on road type '+type,()=>{
 let {s,g}=setup(type);const ids=new Set(s.buildings.flatMap(b=>b.fleet.map(a=>a.id)));
 let previous=new Map(parkedPrivateCars(s).map(v=>[v.id,v])),departure=false,arrival=false,last=0;
 for(let i=0;i<steps;i++){
  const trips=s.stats.trips;g=E.tick(s,g);if(trips!==s.stats.trips)last=s.time;
  const ps=[...s.vehicles.map(v=>({...v,...vehiclePoint(g,v,s.time)})),...parkedPrivateCars(s)];
  assert.equal(ps.length,ids.size);assert.equal(new Set(ps.map(v=>v.id)).size,ids.size);
  for(const p of ps){
   assert.ok(ids.has(p.id));const q=previous.get(p.id);
   assert.ok(q&&Math.hypot(p.x-q.x,p.y-q.y)<5,'vehicle teleported between bay and road');
   departure||=p.parking?.phase==='exit';arrival||=p.parking?.phase==='arrival';
  }
  for(let a=0;a<ps.length;a++)for(let b=a+1;b<ps.length;b++)assert.ok(!bodiesOverlap(ps[a],ps[b]),'overlapping vehicles');
  previous=new Map(ps.map(p=>[p.id,p]));
 }
 assert.ok(departure&&arrival&&s.stats.trips>2);assert.ok(s.time-last<100);
});
test('save resumes active parking and restores bay reservation',()=>{
 let {s,g}=setup();let v;
 for(let i=0;i<2500;i++){g=E.tick(s,g);v=s.vehicles.find(v=>v.parking?.phase==='arrival'&&v.parking.progress>2);if(v)break;}
 assert.ok(v);let pos=vehiclePoint(g,v,s.time),id=v.id,slot=v.parking.slot,building=v.parking.building;
 const copy=E.validate(s),h=E.graph(copy);E.recalc(copy,h);
 const restored=copy.vehicles.find(v=>v.id===id);assert.ok(restored?.parking);
 assert.deepEqual(vehiclePoint(h,restored,copy.time),pos);
 assert.deepEqual(copy.buildings.flatMap(b=>b.fleet).find(a=>a.id===id).reservedParking,{building,slot});
 const bad=structuredClone(s);bad.vehicles.find(v=>v.id===id).parking.progress=-1;assert.throws(()=>E.validate(bad),/парковочный манёвр/);
});
