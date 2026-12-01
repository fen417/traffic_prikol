import test from 'node:test';import assert from 'node:assert/strict';import {stepTransit,trainPositions,railLegFree} from '../src/sim/transit.js';
import {CONFIG as C} from '../src/core/config.js';
function setup(){return {time:0,mode:'sandbox',cash:0,nextId:100,stats:{expense:0},vehicles:[],buildings:[],lines:[{id:20,kind:'rail',stops:[1,3],count:3,capacity:34,active:0,revenue:0,cost:0,trips:0}],transit:{stations:[{id:1,x:0,y:0},{id:2,x:200,y:0},{id:3,x:400,y:0}],tracks:[{id:10,a:1,b:2,len:200,tracks:1,kind:'rail'},{id:11,a:2,b:3,len:200,tracks:1,kind:'rail'}],fleet:[],waiting:[],delivered:0,transfers:0,abandoned:0}};}
test('S1-S2-S3 without a scheduled S2 stop: opposing trains reserve entire leg',()=>{const s=setup(),dt=.1;let prev=new Map(),max=0;
 for(let i=0;i<3000;i++){s.time+=dt;stepTransit(s,{},dt,C,()=>null,new Map());const trains=trainPositions(s);max=Math.max(max,trains.length);for(const t of trains){const p=prev.get(t.id);if(p)assert.ok(Math.hypot(t.x-p.x,t.y-p.y)<=27*dt+.001,'train jumped');}for(let j=0;j<trains.length;j++)for(let k=j+1;k<trains.length;k++)assert.ok(Math.hypot(trains[j].x-trains[k].x,trains[j].y-trains[k].y)>=38,'overlap');prev=new Map(trains.map(t=>[t.id,t]));}
 assert.ok(s.lines[0].trips>=8,'traffic must continue');assert.equal(max,1);
});
test('an active train reserves the remaining single-track path even before entering it',()=>{const s=setup(),p=[{id:10,a:1,b:2},{id:11,a:2,b:3}];s.transit.fleet=[{id:42,running:true,path:p,trackIndex:0,progress:12}];assert.equal(railLegFree(s.transit,[{id:11,a:3,b:2},{id:10,a:2,b:1}],43),false);});
