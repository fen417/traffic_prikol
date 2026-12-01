import test from 'node:test';
import assert from 'node:assert/strict';
import {minimumCurveRadius} from '../src/sim/geometry.js';
import {E} from '../src/sim/engine.js';
const p=(x,y)=>({x,y});
function blank(){const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[];s.terrain=[];return s;}
test('quadratic radius is exact at the interior minimum and rejects cusps',()=>{
 assert.ok(Math.abs(minimumCurveRadius(p(0,0),p(100,0),p(50,50))-50)<1e-9);
 assert.equal(minimumCurveRadius(p(0,0),p(100,0),p(50,0)),Infinity);
 assert.equal(minimumCurveRadius(p(0,0),p(100,0),p(150,0)),0);
 assert.equal(minimumCurveRadius(p(0,0),p(100,0),p(0,0)),0);
});
test('preview/build reject tight curves according to road type without mutation',()=>{
 const s=blank(),cmd={a:p(1000,1000),b:p(1100,1000),control:p(1050,1050),type:11,z:0};
 const before=JSON.stringify(s);assert.match(E.preview(s,cmd).error,/радиус/);assert.equal(E.build(s,cmd).ok,false);assert.equal(JSON.stringify(s),before);
 assert.ok(E.preview(s,{...cmd,type:2}).ok);assert.ok(E.build(s,{...cmd,type:2}).ok);
 const r=s.roads[0],old=JSON.stringify(s);assert.match(E.modify(s,{op:'convert',id:r.id,type:11}).error,/радиус/);assert.equal(JSON.stringify(s),old);
 assert.match(E.modify(s,{op:'convert',id:r.id,type:11,partial:true,end:'b'}).error,/радиус/);assert.equal(JSON.stringify(s),old);
 assert.ok(E.modify(s,{op:'convert',id:r.id,type:5}).ok);
});
test('old tight curves remain routable, only conversion is restricted',()=>{
 const s=blank(),a=E.node(s,1000,1000),b=E.node(s,1040,1000),r=E.road(s,a,b,11,p(1020,1040));
 assert.ok(E.route(E.graph(s),a.id,b.id));assert.equal(r.type,11);
});
