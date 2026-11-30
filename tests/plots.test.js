import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {roadHitsBuilding,plotRadius} from '../src/sim/plots.js';
test('new buildings use free plots and roads reject occupied plots',()=>{
 let s=E.initial(417,'sandbox');
 const t=s.towns[0],n=s.nodes.find(n=>n.id===t.center),b=E.building(s,t,n,n.x+30,n.y+30,'home');
 assert.ok(b);
 for(const q of s.buildings)if(q.id!==b.id)assert.ok(E.dist(b,q)>=plotRadius(b.kind)+plotRadius(q.kind));
 const p={x:b.x-45,y:b.y},q={x:b.x+45,y:b.y};
 const r=E.preview(s,{a:p,b:q,type:2,z:0});
 assert.equal(r.ok,false);assert.match(r.error,/здание/);
});
test('campaign growth uses free sites beside existing roads',()=>{
 let s=E.initial(417,'campaign');for(const t of s.towns.slice(1))assert.ok(E.build(s,{a:s.towns[0],b:t,type:2,z:0}).ok);
 let g=E.graph(s);E.recalc(s,g);let count=s.buildings.length,roads=s.roads.length;
 for(let i=0;i<1600;i++)g=E.tick(s,g);
 assert.ok(s.buildings.length>count);assert.equal(s.roads.length,roads);
 for(const b of s.buildings.slice(count)){
   for(const r of s.roads.filter(r=>r.z===0&&r.kind==='ground'))assert.ok(!roadHitsBuilding(E.shape(s,r),E.type(r.type).width,b,g.ns.get(b.node),0));
   for(const q of s.buildings)if(q.id!==b.id)assert.ok(E.dist(b,q)>=plotRadius(b.kind)+plotRadius(q.kind));
 }
});
