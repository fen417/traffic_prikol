import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {vehiclePoint,bodiesOverlap} from '../src/sim/junctions.js';
for(const type of [2,5])test('junction movement: continuity and no overlapping bodies, road '+type,()=>{
 let s=E.initial(417,'sandbox');
 for(const t of s.towns.slice(1))assert.ok(E.build(s,{a:s.towns[0],b:t,type,z:0}).ok);
 let g=E.graph(s);E.recalc(s,g);let prev=new Map(),turns=0,lastTrip=0,lastTime=0;
 for(let i=0;i<6000;i++){
  g=E.tick(s,g);const now=new Map(),ps=[];
  if(s.stats.trips!==lastTrip){lastTrip=s.stats.trips;lastTime=s.time;}
  for(const v of s.vehicles){
   const p=vehiclePoint(g,v,s.time),old=prev.get(v.id);
   if(old)assert.ok(Math.hypot(p.x-old.x,p.y-old.y)<5,'vehicle teleported');
   if(v.turn)turns++;
   now.set(v.id,p);ps.push({...v,...p});
  }
  for(let a=0;a<ps.length;a++)for(let b=a+1;b<ps.length;b++)assert.ok(!bodiesOverlap(ps[a],ps[b]),'moving bodies overlap');
  prev=now;
 }
 assert.ok(turns>0);assert.ok(s.stats.trips>10);assert.ok(s.time-lastTime<180,'traffic stopped permanently');
});
