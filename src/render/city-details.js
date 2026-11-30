import {bayPose} from '../sim/parking-layout.js';
import {CONFIG as C} from '../core/config.js';
import {terrainHeight,inWater} from './world3d.js';
import {footprint} from '../sim/plots.js';

const rgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const pavement=rgb('#6d7472'),marking=rgb('#dce2cd'),edge=rgb('#a7ada3');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function segmentDistance(p,a,b){
  const x=b.x-a.x,y=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));
  return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y);
}
export function layoutFrame(b,n){
  const a=Math.atan2(b.y-n.y,b.x-n.x),c=Math.cos(a),s=Math.sin(a);
  return {angle:a,point:(u,v)=>({x:b.x+c*u-s*v,y:b.y+s*u+c*v})};
}
export function parkingRequirements(s,previous=new Map()){
  const result=new Map(),valid=new Set(s.buildings.map(b=>b.id));
  for(const b of s.buildings){
    const size=Math.max(b.fleetSize||0,b.kind==='office'||b.kind==='shop'?4:0,previous.get(b.id)||0);
    if(size)result.set(b.id,size);
  }
  for(const v of s.parkedCars||[])if(valid.has(v.parkingBuilding)&&Number.isInteger(v.parkingSlot)&&v.parkingSlot>=0){
    const id=v.parkingBuilding;
    result.set(id,Math.max(result.get(id)||0,v.parkingSlot+1));
  }
  return result;
}
// Conservative footprint checks prevent decorative parking pavement from painting over roads.
function clear(s,p,r,owner,roads){
  const world=s.world||C;
  if(p.x-r<0||p.y-r<0||p.x+r>world.width||p.y+r>world.height)return false;
  if(inWater(s,p.x,p.y)||terrainHeight(s,p.x,p.y)>2)return false;
  for(const b of s.buildings){
    if(b.id===owner)continue;
    const {w,l}=footprint(b.kind);
    if(distance(p,b)<r+Math.hypot(w,l)/2+1)return false;
  }
  for(const road of roads){
    const width=C.roads[road.type-1]?.width||12;
    for(let i=1;i<road.points.length;i++)
      if(segmentDistance(p,road.points[i-1],road.points[i])<width/2+r+1.7)return false;
  }
  return true;
}
function rect(m,f,u0,u1,v0,v1,z,col){
  const p=(u,v)=>{const q=f.point(u,v);return [q.x,q.y,z];};
  m.quad(p(u0,v0),p(u1,v0),p(u1,v1),p(u0,v1),col);
}
export function renderParking(s,m,counts){
  const nodes=new Map(s.nodes.map(n=>[n.id,n])),roads=s.roads.filter(r=>r.z===0&&r.kind==='ground');
  let bays=0;
  for(const b of s.buildings){
    const n=nodes.get(b.node),count=counts.get(b.id)||0;
    if(!n||n.z!==0||!count)continue;
    const f=layoutFrame(b,n),rows=Math.ceil(count/2);
    for(let k=0;k<rows;k++){
      const u=36+k*8;
      if(clear(s,f.point(u,0),Math.hypot(4,8),b.id,roads))
        rect(m,f,u-4,u+4,-8,8,.13,pavement);
      for(const sign of [-1,1]){
        const slot=k*2+(sign===1?1:0);if(slot>=count)continue;
        const p=bayPose(b,n,slot);
        if(!clear(s,p,Math.hypot(4,7),b.id,roads))continue;
        const lo=sign<0?-22:8,hi=sign<0?-8:22;
        rect(m,f,u-4,u+4,lo,hi,.13,pavement);
        // Mark the edge of each bay and a wheel-stop line. Centres use the simulation's bayPose.
        rect(m,f,u-3.9,u-3.68,lo+.25,hi-.25,.16,marking);
        rect(m,f,u+3.68,u+3.9,lo+.25,hi-.25,.16,marking);
        const end=sign<0?lo+.55:hi-.55;
        rect(m,f,u-3.6,u+3.6,end-.12,end+.12,.16,marking);
        rect(m,f,u-3.6,u+3.6,sign<0?lo:hi-.22,sign<0?lo+.22:hi,.15,edge);
        bays++;
      }
    }
  }
  return bays;
}
