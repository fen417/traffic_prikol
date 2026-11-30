import test from 'node:test';
import assert from 'node:assert/strict';
import {partitionTriangles,BoundsGrid} from '../src/render/mesh-chunks.js';
import {Mesh,terrainMesh} from '../src/render/world3d.js';
test('chunking preserves every triangle exactly once',()=>{
 const m=new Mesh();m.tri([0,0,0],[3,2,0],[1,6,0],[1,0,0]);m.tri([1600,0,0],[1601,1,0],[1600,3,0],[0,1,0]);
 const chunks=partitionTriangles(m.a);
 assert.equal(chunks.size,2);assert.deepEqual([...chunks.values()].flat(),m.a);
});
test('spatial obstacle index includes all covered cells',()=>{
 const g=new BoundsGrid(100);g.insert('a',-2,-2,205,105);g.insert('b',110,0,115,20);
 assert.deepEqual(g.at(112,12),['a','b']);assert.deepEqual(g.at(200,100),['a']);assert.deepEqual(g.at(400,0),[]);
});
test('separate terrain and tree passes preserve the generated geometry and positions',()=>{
 const s={world:{width:1200,height:900},seed:417,terrain:[],towns:[{x:600,y:450}],buildings:[],roads:[]};
 const all=new Mesh(),both=[],onlyLand=new Mesh(),onlyTrees=[];
 terrainMesh(s,all,t=>both.push(t));
 terrainMesh(s,onlyLand,()=>{throw Error('tree callback')},{trees:false});
 const noGround=new Mesh();terrainMesh(s,noGround,t=>onlyTrees.push(t),{ground:false});
 assert.deepEqual(onlyLand.a,all.a);assert.deepEqual(onlyTrees,both);assert.equal(noGround.a.length,0);assert.ok(both.length>0);
});
