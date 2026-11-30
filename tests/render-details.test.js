import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {Mesh} from '../src/render/world3d.js';
import {renderRoads} from '../src/render/road-surfaces.js';
import {parkingRequirements,renderParking,layoutFrame} from '../src/render/city-details.js';
import {signalColor} from '../src/render/signal-visuals.js';
import {bayPose} from '../src/sim/parking-layout.js';
test('signal phases match the three-second yellow transition',()=>{
  const n={offset:0,phases:[{duration:10,roads:[1]},{duration:20,roads:[2]}]};
  assert.equal(signalColor(n,1,0),'green');assert.equal(signalColor(n,1,10),'yellow');
  assert.equal(signalColor(n,2,12.99),'red');assert.equal(signalColor(n,2,13),'green');
  assert.equal(signalColor(n,2,33),'yellow');assert.equal(signalColor(n,1,36),'green');
});
test('parking surfaces follow stable simulation bay coordinates and remain finite',()=>{
  const s=E.initial(417,'sandbox'),g=E.graph(s),v=E.snapshot(s,g);
  const counts=parkingRequirements(v),m=new Mesh();
  assert.ok(renderParking(v,m,counts)>0);assert.ok(m.a.every(Number.isFinite));
  for(const b of v.buildings){const n=v.nodes.find(n=>n.id===b.node),f=layoutFrame(b,n);
    for(let slot=0;slot<8;slot++){const p=bayPose(b,n,slot),q=f.point(36+Math.floor(slot/2)*8,slot%2?15:-15);
      assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<1e-7);}}
  const later=parkingRequirements({...v,parkedCars:[]},counts);assert.deepEqual([...later],[...counts]);
});
test('all road types produce finite geometry and signal descriptors',()=>{
  const n={id:0,x:800,y:700,z:0,signal:{phases:[]}},nodes=[n],roads=[];
  for(let i=1;i<=11;i++){const a=i/11*Math.PI*2,p={id:i,x:800+Math.cos(a)*400,y:700+Math.sin(a)*400,z:0};nodes.push(p);
    roads.push({id:i,type:i,a:0,b:i,z:0,kind:'ground',points:[n,p],len:400});}
  const m=new Mesh(),details={props:[],signals:[]};renderRoads({nodes,roads,terrain:[],buildings:[],towns:[]},m,()=>true,details);
  assert.ok(m.a.length>0);assert.ok(m.a.every(Number.isFinite));assert.equal(details.signals.length,9);
});
