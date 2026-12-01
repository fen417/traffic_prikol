import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {segmentHitsTerrain,curvePolyline,length,structureLengths} from '../src/sim/geometry.js';
import {railEntryFree,addRailLine} from '../src/sim/transit.js';
test('terrain crossing detects obstacles between endpoints',()=>{
 const a={x:100,y:100},b={x:1000,y:100};assert.ok(segmentHitsTerrain(a,b,{kind:'river',x:433,y:0,w:1,h:200}));assert.ok(segmentHitsTerrain(a,b,{kind:'mountain',x:433,y:100,w:1,h:1}));assert.equal(segmentHitsTerrain(a,b,{kind:'lake',x:433,y:200,w:1,h:1}),false);
});
test('conversion respects grade and charges actual curve length and structure',()=>{
 const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[];s.terrain=[];
 const a=E.node(s,500,500,0),b=E.node(s,580,500,1),r=E.road(s,a,b,2,null,1);r.kind='elevated';assert.equal(E.modify(s,{op:'convert',id:r.id,type:11}).ok,false);
 const c=E.node(s,700,700),d=E.node(s,1000,700),control={x:750,y:850},q=E.road(s,c,d,2,control);q.kind='bridge';
 s.terrain=[{kind:'river',x:830,y:0,w:40,h:2400}];const parts=structureLengths(curvePolyline(c,d,control),s.terrain);assert.ok(parts.bridge>40&&parts.ground>100);assert.equal(E.modify(s,{op:'convert',id:q.id,type:5}).cost,Math.ceil((parts.ground+3.2*parts.bridge)*8));
});
test('rail entry blocks a train at zero and opposite single-track traffic',()=>{
 const t={tracks:[{id:1,tracks:1}],fleet:[{id:2,running:true,path:[{id:1,a:10,b:11}],trackIndex:0,progress:0}]};
 assert.equal(railEntryFree(t,{id:1,a:10,b:11},3),false);assert.equal(railEntryFree(t,{id:1,a:11,b:10},3),false);t.tracks[0].tracks=2;assert.equal(railEntryFree(t,{id:1,a:11,b:10},3),true);
});

test('bridge surcharge only covers water and overlapping water is counted once',()=>{const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[];s.terrain=[{kind:'river',x:1000,y:0,w:100,h:2400},{kind:'river',x:1050,y:0,w:100,h:2400}];const p=E.preview(s,{a:{x:500,y:1000},b:{x:1500,y:1000},type:2,z:0});assert.ok(p.ok);assert.equal(p.bridgeLength,150);assert.equal(p.cost,Math.ceil((850+150*3.2)*E.type(2).price));});
test('elevated roads clear low mountains and reject high mountains',()=>{const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[];s.terrain=[{kind:'mountain',x:1000,y:1000,w:100,h:100}];const cmd={a:{x:800,y:1000},b:{x:1200,y:1000},type:2,z:1};assert.match(E.preview(s,cmd).error,/высота/);assert.ok(E.preview(s,{...cmd,z:5}).ok);assert.equal(E.preview(s,{...cmd,z:0}).kind,'tunnel');});
