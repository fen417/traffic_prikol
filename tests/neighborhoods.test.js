import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {Mesh} from '../src/render/world3d.js';
import {renderNeighborhoods} from '../src/render/city-details.js';
test('neighborhood details are deterministic and near their buildings',()=>{
 const s=E.initial(417,'sandbox'),v=E.snapshot(s,E.graph(s)),a=new Mesh(),b=new Mesh();
 const x=renderNeighborhoods(v,a),y=renderNeighborhoods(v,b);
 assert.ok(x.props.length>0);assert.ok(x.plots>0);assert.deepEqual(x,y);assert.deepEqual(a.a,b.a);assert.ok(a.a.every(Number.isFinite));
 for(const p of x.props)assert.ok(v.buildings.some(b=>Math.hypot(p.x-b.x,p.y-b.y)<35));
});
