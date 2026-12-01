import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
function blank(){const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[];s.terrain=[];return s;}
test('split migrates rules to the surviving approach and new inbound roads get phases',()=>{
 const s=blank(),a=E.node(s,500,1000),b=E.node(s,900,1000),c=E.node(s,1300,1000),r=E.road(s,a,b,5),q=E.road(s,b,c,5);
 b.priority[r.id]='yield';b.turns[r.id+':'+q.id]=true;b.turnLanes={[r.id]:true};b.merge={[r.id]:12};b.links[r.id+':1:0']=[q.id+':1:0'];b.signal={phases:[{roads:[r.id],movements:[r.id+':'+q.id],duration:20}]};
 assert.ok(E.modify(s,{op:'convert',id:r.id,type:2,partial:true,end:'a'}).ok);
 const rr=s.roads.find(x=>x.b===b.id&&x.id!==r.id);assert.equal(b.priority[rr.id],'yield');assert.equal(b.merge[rr.id],12);assert.equal(b.turnLanes[rr.id],true);assert.equal(b.turns[rr.id+':'+q.id],true);assert.deepEqual(b.links[rr.id+':1:0'],[q.id+':1:0']);assert.equal(b.signal.phases[0].movements[0],rr.id+':'+q.id);assert.equal(b.signal.phases.length,1,'split must not grant new movements');
 assert.ok(E.build(s,{a:{x:900,y:1400},b,type:2,z:0}).ok);const added=s.roads.at(-1);assert.ok(b.signal.phases.some(p=>p.roads.includes(added.id)));
});
