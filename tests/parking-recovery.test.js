import test from 'node:test';import assert from 'node:assert/strict';import {E} from '../src/sim/engine.js';import {stepParkingRecovery,parkedPrivateCars} from '../src/sim/fleet.js';
test('stranded parking-mode vehicle is visibly recovered without losing its id',()=>{
 const s=E.initial(417,'sandbox');s.parkingManeuvers=true;const b=s.buildings.find(b=>b.fleet.length),a=b.fleet[0],id=a.id;
 a.state='stranded';a.stranded={id,fleetId:id,kind:a.kind,x:b.x+200,y:b.y+30,z:0,angle:0,strandedAt:0};
 s.time=31;stepParkingRecovery(s);assert.ok(a.tow);const start=parkedPrivateCars(s).find(v=>v.id===id);assert.equal(start.x,b.x+200);assert.ok(start.towing);
 const saved=E.validate(s),restored=saved.buildings.flatMap(b=>b.fleet).find(a=>a.id===id);assert.ok(restored.tow);
 s.time=a.tow.end;stepParkingRecovery(s);assert.equal(a.state,'parked');assert.equal(a.id,id);assert.ok(!a.tow);
});
test('comparison: experimental physical parking versus normal traffic',()=>{
 for(const type of [2,5]){const results=[];for(const parking of [false,true]){
 const s=E.initial(417,'sandbox');s.parkingManeuvers=parking;for(const t of s.towns.slice(1))assert.ok(E.build(s,{a:s.towns[0],b:t,type,z:0}).ok);
 let g=E.graph(s);E.recalc(s,g);for(let i=0;i<3000;i++)g=E.tick(s,g);results.push(s.stats.trips);}
 console.log('PARKING_COMPARISON',JSON.stringify({type,normal:results[0],physical:results[1],ratio:results[1]/Math.max(1,results[0])}));assert.ok(results[0]>0&&results[1]>0);
 }
});
