import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
test('settlements connect and trips complete',()=>{let s=E.initial(),g=E.graph(s);let [a,b,c]=s.towns;assert.equal(E.route(g,a.center,b.center),null);for(let t of [b,c])assert.equal(E.build(s,{a:{x:a.x,y:a.y},b:{x:t.x,y:t.y},type:2,z:0}).ok,true);g=E.graph(s);E.recalc(s,g);assert.ok(E.route(g,a.center,c.center).length);for(let i=0;i<1800;i++)g=E.tick(s,g);assert.ok(s.stats.trips>0);assert.equal(s.failed,null);assert.equal(s.towns.filter(t=>t.connected).length,3)});
test('deterministic fixed steps',()=>{let a=E.initial(123),b=E.initial(123),ga=E.graph(a),gb=E.graph(b);for(let i=0;i<500;i++){ga=E.tick(a,ga);gb=E.tick(b,gb)}assert.deepEqual(a,b)});
test('restriction and direction',()=>{let s=E.initial(1,'sandbox');let [a,b]=s.towns;assert.ok(E.build(s,{a,b,type:4,z:0}).ok);let g=E.graph(s);assert.ok(E.route(g,a.center,b.center));assert.equal(E.route(g,b.center,a.center),null);let r=s.roads.at(-1);r.restriction='truck';g=E.graph(s);assert.equal(E.route(g,a.center,b.center,'car'),null);assert.ok(E.route(g,a.center,b.center,'truck'))});
test('invalid save rejected',()=>assert.throws(()=>E.validate({version:1})));
test('short and locked road rejected',()=>{let s=E.initial();assert.equal(E.preview(s,{a:{x:0,y:0},b:{x:2,y:2},type:2}).ok,false);assert.equal(E.preview(s,{a:{x:100,y:100},b:{x:300,y:100},type:11}).ok,false)});
