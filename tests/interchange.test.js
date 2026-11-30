import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {planInterchange,buildInterchange} from '../src/sim/interchange.js';
for(const style of ['compact','wide','trumpet'])for(const type of [2,5,11])test('interchange '+style+' road '+type+' has unique corridors and routes',()=>{
 const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[];s.terrain=[];
 const n=E.node(s,1800,1200,0),ends=[[600,0],[-600,0],[0,600],[0,-600]].map(([x,y])=>E.node(s,n.x+x,n.y+y,0));
 for(const p of ends)E.road(s,n,p,type);
 const plan=planInterchange(s,E,n.id,style);assert.ok(plan.ok,plan.error);
 const keys=new Set();
 for(const l of plan.links){
  const key=[plan.points[l.a],plan.points[l.b]].map(p=>[p.x.toFixed(3),p.y.toFixed(3),p.z].join(',')).sort().join('|')+'|'+JSON.stringify(l.control);
  assert.ok(!keys.has(key),'coincident carriageways');keys.add(key);
  if(l.z>0)assert.ok(plan.points[l.a].z||plan.points[l.b].z,'flat elevated road');
 }
 assert.ok(buildInterchange(s,E,n.id,style).ok);const g=E.graph(s);
 for(const a of ends)for(const b of ends)if(a!==b)assert.ok(E.route(g,a.id,b.id),'missing route');
});
