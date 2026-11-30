import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
function setup(){const s=E.initial(417,'sandbox');for(const t of s.towns.slice(1))assert.ok(E.build(s,{a:s.towns[0],b:t,type:2,z:0}).ok);const g=E.graph(s);E.recalc(s,g);return {s,g};}
test('private fleet remains finite and completes return journeys',()=>{let {s,g}=setup();const ids=new Set(s.buildings.flatMap(b=>b.fleet.map(a=>a.id)));for(let i=0;i<12000;i++){g=E.tick(s,g);assert.ok(s.vehicles.length<=ids.size);assert.equal(new Set(s.vehicles.map(v=>v.id)).size,s.vehicles.length);assert.ok(s.vehicles.every(v=>ids.has(v.id)));}assert.ok(s.stats.trips>0);assert.ok(s.buildings.flatMap(b=>b.fleet).some(a=>a.trips>=2));assert.equal(E.validate(s).version,3);});
test('disconnected buildings do not generate unlimited queues',()=>{let s=E.initial(417,'sandbox'),g=E.graph(s);const fleet=s.buildings.flatMap(b=>b.fleet).length;for(let i=0;i<6000;i++)g=E.tick(s,g);assert.ok(s.buildings.reduce((n,b)=>n+b.queue.length,0)<=fleet);});
test('deleted road preserves private car identity',()=>{let {s,g}=setup();for(let i=0;i<500;i++)g=E.tick(s,g);const v=s.vehicles.find(v=>v.pos>8&&v.pos<g.edges.get(v.edge).len-8);assert.ok(v);const id=v.id,old=g;assert.ok(E.modify(s,{op:'delete',id:g.edges.get(v.edge).road}).ok);g=E.graph(s);E.recalc(s,g,old);assert.ok([...s.vehicles,...E.snapshot(s,g).parkedCars].some(v=>v.id===id));});
test('old dynamic saves are explicitly incompatible',()=>{const s=E.initial();assert.throws(()=>E.validate({...s,version:2}),/версия сохранения/);});
