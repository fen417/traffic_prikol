import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh} from '../src/render/world3d.js';
import {renderRoads,junctionRadius} from '../src/render/road-surfaces.js';
test('straight roads do not tessellate every seven metres',()=>{
 const a={id:1,x:200,y:200,z:0},b={id:2,x:3200,y:200,z:0};
 const s={nodes:[a,b],roads:[{id:1,a:1,b:2,type:5,z:0,kind:'ground',points:[a,b]}],buildings:[],terrain:[]};
 const m=new Mesh();renderRoads(s,m,()=>true);assert.ok(m.a.every(Number.isFinite));assert.ok(m.a.length/18<1600);
});
test('acute intersections get longer geometry transitions than perpendicular ones',()=>{
 const radius=a=>junctionRadius([{width:19,angle:0},{width:19,angle:a}]);
 assert.ok(radius(.17)>radius(Math.PI/2));
 assert.ok(Number.isFinite(radius(0)));
});
test('bridge decks, guards and tunnel portals have finite geometry',()=>{
 const nodes=[{id:1,x:200,y:200,z:0},{id:2,x:3200,y:200,z:0},{id:3,x:3200,y:500,z:1},{id:4,x:3200,y:800,z:0},{id:5,x:2800,y:800,z:-1}];
 const kinds=['bridge','elevated','elevated','tunnel'];
 const roads=kinds.map((kind,i)=>({id:i+1,a:i+1,b:i+2,type:i===3?2:5,z:[0,1,1,-1][i],kind,points:nodes.slice(i,i+2)}));
 const m=new Mesh();renderRoads({nodes,roads,buildings:[],terrain:[]},m,()=>true);
 assert.ok(m.a.length>0);assert.ok(m.a.every(Number.isFinite));
});
