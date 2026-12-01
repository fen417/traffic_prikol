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

const lawn=rgb('#8e9d68'),pavers=rgb('#c4c3b4'),yard=rgb('#9c9d94');
export function renderNeighborhoods(s,m){
  const nodes=new Map(s.nodes.map(n=>[n.id,n])),roads=s.roads.filter(r=>r.z===0&&(!r.kind||r.kind==='ground'));
  const props=[];let plots=0;
  for(const b of s.buildings){
    const n=nodes.get(b.node);if(!n||n.z!==0)continue;
    const f=layoutFrame(b,n),{w,l}=footprint(b.kind),front=-l/2,side=w/2;
    const add=(name,u,v,width,height,depth,angle=f.angle+Math.PI/2)=>{
      const p=f.point(u,v),r=Math.hypot(width,depth)/2;
      if(!clear(s,p,r,b.id,roads))return;
      props.push({name,x:p.x,y:p.y,z:.22,angle,w:width,h:height,l:depth});
    };
    for(const sign of [-1,1]){
      const v0=sign<0?-side-4:side,v1=sign<0?-side:side+4;
      if(clear(s,f.point(0,(v0+v1)/2),Math.hypot(l/2,2),b.id,roads)){
        rect(m,f,-l/2,l/2,v0,v1,.235,b.kind==='home'?lawn:yard);plots++;
      }
      const v=sign*(side-3),u=front-4.4;
      if(clear(s,f.point(u,v),4,b.id,roads)){
        rect(m,f,front-7,front-1,v-3,v+3,.235,pavers);plots++;
        if(b.kind==='home')add('planter',u,v,2.8,1.1,2.0);
        else if(b.kind==='shop')add('parasol',u,v,3.5,2.9,3.5);
        else if(b.kind==='office')add('planter',u,v,3.2,1.2,2.0);
        else add('fence-low',u,v,5.0,1.4,.38,f.angle);
      }
    }
    for(const sign of [-1,1]){
      const u=-l*.18,v=sign*(side+3.2),p=f.point(u,v);
      if(!clear(s,p,4.6,b.id,roads))continue;
      if(b.kind==='home'){
        rect(m,f,u-3.2,u+3.2,v-1.8,v+1.8,.24,rgb('#8f8067'));
        for(let k=-1;k<=1;k++){const q=f.point(u+k*2,v);m.disc(q.x,q.y,.25,.92,rgb('#617b48'),7);m.cone(q.x,q.y,.25,1.05,.85,rgb('#789454'),7);}
        add('fence-low',u,v+sign*2,5.8,1,.28,f.angle);
      }else if(b.kind==='industry'||b.kind==='warehouse'){
        const c=['#86725c','#758a85','#a18b64'][b.id%3];
        rect(m,f,u-3.5,u+3.5,v-2.2,v+2.2,.24,yard);
        for(let k=-1;k<=1;k++){const q=f.point(u+k*2.1,v);m.box(q.x,q.y,.25,1.7,2.6,1.7,rgb(c),f.angle);}
      }else{rect(m,f,u-3.2,u+3.2,v-2.1,v+2.1,.24,pavers);add('planter',u,v,3.4,1.3,2.3);}
      plots++;
    }
    if(b.kind==='shop'){
      const p=f.point(front-.65,0);
      if(clear(s,p,3,b.id,roads))props.push({name:'awning',x:p.x,y:p.y,z:3.5,angle:f.angle+Math.PI/2,w:8,h:1.5,l:2.7});
    }
  }
  return {props,plots};
}
