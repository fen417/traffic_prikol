import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from '../src/sim/engine.js';
import {planInterchange,buildInterchange,geometricConflict} from '../src/sim/interchange.js';
import {minimumCurveRadius} from '../src/sim/geometry.js';
function setup(count,type){const s=E.initial(417,'sandbox');s.nodes=[];s.roads=[];s.buildings=[];s.towns=[];s.terrain=[];
 const n=E.node(s,1800,1200),ends=[[600,0],[-600,0],[0,600],[0,-600]].slice(0,count).map(([x,y])=>E.node(s,n.x+x,n.y+y));
 for(const p of ends)E.road(s,n,p,type);return {s,n,ends};}
for(const [style,count] of [['compact',3],['compact',4],['wide',4],['trumpet',3]])for(const type of [2,5,11])test(style+' '+type+' has valid geometry and every direction',()=>{
 const {s,n,ends}=setup(count,type),p=planInterchange(s,E,n.id,style);assert.ok(p.ok,p.error);
 assert.equal(p.links.filter(l=>l.role==='loop').length,count===3?3:12);
 for(const [i,l] of p.links.entries()){const a=p.points[l.a],b=p.points[l.b],t=E.type(l.type),path=p.ghost[i].points;
 assert.ok(minimumCurveRadius(a,b,l.control)>=t.radius-1e-6);assert.ok(Math.abs(a.z-b.z)*6/E.length(path)<=t.grade+1e-8);
 for(let j=0;j<i;j++)assert.equal(geometricConflict({...l,path},{...p.links[j],path:p.ghost[j].points}),false);}
 const old=new Set(s.roads.map(r=>r.id));assert.ok(buildInterchange(s,E,n.id,style).ok);
 const g=E.graph(s);for(const a of ends)for(const b of ends)if(a!==b)assert.ok(E.route(g,a.id,b.id),'missing '+a.id+' → '+b.id);
 const built=s.roads.filter(r=>!old.has(r.id));assert.equal(built.length,p.links.length);
 for(let i=0;i<built.length;i++)assert.deepEqual(E.shape(s,built[i]).map(({x,y})=>({x,y})),p.ghost[i].points.map(({x,y})=>({x,y})));
});
test('template approach counts are enforced',()=>{let {s,n}=setup(4,2);assert.equal(planInterchange(s,E,n.id,'trumpet').ok,false);({s,n}=setup(3,2));assert.equal(planInterchange(s,E,n.id,'wide').ok,false);});

for(const [challenge,style,count] of [[7,'trumpet',3],[8,'wide',4],[9,'wide',4]])test('new challenge has enough room and budget for '+style+' #'+challenge,()=>{
 const s=E.initial(417,'challenge',challenge),center={x:1800,y:1200};
 const arms=s.nodes.filter(n=>Math.abs(Math.hypot(n.x-center.x,n.y-center.y)-400)<.001);
 assert.equal(arms.length,count);
 for(const a of arms)assert.ok(E.build(s,{a:center,b:a,type:9,z:0}).ok);
 const n=s.nodes.find(n=>Math.hypot(n.x-center.x,n.y-center.y)<.01);assert.ok(n);
 const p=planInterchange(s,E,n.id,style);assert.ok(p.ok,p.error);
 assert.ok(s.cash>=p.cost);assert.ok(buildInterchange(s,E,n.id,style).ok);
 assert.ok(s.cash>=0);
 const g=E.graph(s);if(challenge===7||challenge===8)assert.ok(g.scenarioRoads.size>0,'functional interchange must qualify');
});
