import {at,clamp,dist,length,inside} from './geometry.js';
import {bayPose} from './parking-layout.js';
import {roadHitsBuilding} from './plots.js';

function basis(b,n){
  const a=Math.atan2(b.y-n.y,b.x-n.x),c=Math.cos(a),s=Math.sin(a);
  const world=(u,v)=>({x:b.x+c*u-s*v,y:b.y+s*u+c*v,z:n.z||0});
  return {a,world};
}

function curve(a,b,c,d,reverse=false){
  const points=Array.from({length:25},(_,i)=>{
    const t=i/24,u=1-t;
    return {x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,
      y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y};
  });
  return {points,len:length(points),reverse};
}
function line(a,b,reverse=false){return {points:[a,b],len:dist(a,b),reverse};}
function along(p,d){return {x:p.x+Math.cos(p.angle)*d,y:p.y+Math.sin(p.angle)*d};}
export function parkingManeuver(b,n,slot,lane,phase,side,wide=30){
  const {a,world:W}=basis(b,n),u=36+Math.floor(slot/2)*8,v=slot%2?15:-15,sign=Math.sign(v);
  const bay=bayPose(b,n,slot),near=W(24,0),outer=W(10,side*wide),approach=W(-12,side*wide);
  const tangent={...approach,angle:a+Math.PI},reach=Math.max(5,Math.min(32,dist(approach,lane)*.35));
  const facing={...lane,angle:lane.angle+(phase==='arrival'?Math.PI:0)};
  const common=[curve(near,W(18,0),W(18,side*wide),outer),line(outer,approach),
    curve(approach,along(tangent,reach),along(facing,-reach),lane)];
  let pieces;
  if(phase==='exit'){
    const join=W(u+8,0);
    const pose={...join,angle:a+Math.PI},r=Math.max(8,Math.min(44,dist(join,lane)*.42));
    pieces=[curve(bay,W(u,v-sign*8),W(u+1,0),join,true),...(side===0?[curve(join,along(pose,r),along(lane,-r),lane)]:[line(join,near),...common])];
  }else{
    pieces=common.reverse().map(p=>({...p,points:p.points.slice().reverse()}));
    const join=W(u-8,0);
    if(side===0){const pose={...join,angle:a},r=Math.max(8,Math.min(44,dist(join,lane)*.42));pieces=[curve(lane,along(lane,r),along(pose,-r),join)];}
    else pieces.push(line(near,join));
    pieces.push(curve(join,W(u-1,0),W(u,v-sign*8),bay));
  }
  pieces=pieces.filter(p=>p.len>.01);
  return {phase,building:b.id,slot,startAngle:phase==='exit'?bay.angle:lane.angle,endAngle:phase==='exit'?lane.angle:bay.angle,pieces,len:pieces.reduce((sum,p)=>sum+p.len,0),progress:0,z:n.z||0,zEnd:lane.z||0};
}
export function parkingPoint(t,d=t.progress){
  let offset=clamp(d,0,t.len),piece=t.pieces.at(-1);
  for(const p of t.pieces){piece=p;if(offset<=p.len)break;offset-=p.len;}
  const q=at(piece.points,Math.min(piece.len,offset));
  return {...q,angle:d<1e-8?t.startAngle:d>=t.len-1e-8?t.endAngle:q.angle+(piece.reverse?Math.PI:0),z:t.z+(t.zEnd-t.z)*(t.phase==='exit'?d/t.len:1-d/t.len)};
}

const cachedSamples=new WeakMap();
export function parkingSamples(t){
  let list=cachedSamples.get(t.pieces);
  if(!list){list=[];for(let d=0;d<t.len+2;d+=2){const pos=Math.min(d,t.len);list.push({d:pos,p:parkingPoint(t,pos)});}cachedSamples.set(t.pieces,list);}
  return list;
}
export function parkingSpeed(t){let d=t.progress;for(const part of t.pieces){if(d<part.len)return part.reverse?5:10;d-=part.len;}return 5;}
export function planParking(s,g,b,agent,lane,phase,physical,slots){
  const n=g.ns.get(b.node);if(!n)return null;
  const candidates=phase==='exit'?[agent.parkingSlot??agent.slot??0]:Array.from({length:Math.min(36,slots.size+10)},(_,i)=>i).filter(i=>!slots.has(i));
  g.parkingPlans??=new Map();const plans=[];
  for(const slot of candidates)for(const [side,width] of [[0,30],[1,26],[-1,26],[1,30],[-1,30]]){
    const key=[b.id,slot,lane.x,lane.y,lane.angle,lane.z,agent.kind,phase,side,width].join(':');
    let t=g.parkingPlans.get(key);
    if(t===undefined){
      t=parkingManeuver(b,n,slot,lane,phase,side,width);
      if(s.buildings.some(q=>dist(q,b)<t.len+60&&t.pieces.some(p=>roadHitsBuilding(p.points,agent.kind==='truck'?6:5,q,g.ns.get(q.node),0)))||parkingSamples(t).some(({p})=>p.x<0||p.y<0||p.x>s.world.width||p.y>s.world.height||s.terrain.some(q=>inside(p,q))))t=null;
      if(g.parkingPlans.size>=12000)g.parkingPlans.clear();g.parkingPlans.set(key,t);
    }
    if(t)plans.push(t);
  }
  plans.sort((a,b)=>a.len-b.len||a.slot-b.slot);
  for(const t of plans)if(physical.corridorFree(agent,t))return {...t,progress:0};
  return null;
}
