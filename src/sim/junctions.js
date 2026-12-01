import {parkingPoint,parkingSamples} from './parking-maneuvers.js';
import {at,clamp,dist,length} from './geometry.js';
export function lanePoint(e,pos){
  const p=at(e.p,pos);
  return {x:p.x-Math.sin(p.angle)*e.offset,y:p.y+Math.cos(p.angle)*e.offset,angle:p.angle,z:(e.za??e.z)+((e.zb??e.z)-(e.za??e.z))*clamp(pos/Math.max(.001,e.len),0,1)};
}
export function prepareJunctions(g,type){
  const approaches=new Map();
  for(const e of g.edges.values()){
    const t=type(g.rs.get(e.road).type),h=t.width/2,m=t.divided?1.1:0;
    e.offset=t.backward?m+(e.l+.5)*(h-m-.55)/e.lanes:-h+.55+(e.l+.5)*(t.width-1.1)/e.lanes;
    for(const [node,angle] of [[e.a,at(e.p,0).angle],[e.b,at(e.p,e.len).angle+Math.PI]]){
      if(!approaches.has(node))approaches.set(node,new Map());
      approaches.get(node).set(e.road,{angle,width:t.width});
    }
  }
  const radii=new Map();
  for(const [node,rs] of approaches){
    const a=[...rs.values()];let r=10;
    for(const x of a)r=Math.max(r,x.width*.6+7);
    for(let i=0;i<a.length;i++)for(let k=i+1;k<a.length;k++){
      const x=a[i],y=a[k],theta=Math.acos(clamp(Math.cos(x.angle-y.angle),-1,1));
      r=Math.max(r,((x.width+y.width)*.25+5)/Math.max(.12,Math.sin(theta/2))+8);
    }
    radii.set(node,r);
  }
  for(const e of g.edges.values()){
    let start=radii.get(e.a)||10,end=radii.get(e.b)||10;
    const scale=Math.min(1,Math.max(0,e.len-Math.min(24,e.len*.5))/(start+end));
    e.entry=start*scale;e.exit=e.len-end*scale;
  }
  g.connectors=new Map();
}
export function connector(g,a,b){
  const key=a.key+'>'+b.key;
  if(g.connectors.has(key))return g.connectors.get(key);
  const p=lanePoint(a,a.exit),q=lanePoint(b,b.entry);
  const reach=Math.max(3,Math.min(60,dist(p,q)*.48));
  const c={x:p.x+Math.cos(p.angle)*reach,y:p.y+Math.sin(p.angle)*reach};
  const d={x:q.x-Math.cos(q.angle)*reach,y:q.y-Math.sin(q.angle)*reach};
  const points=Array.from({length:33},(_,i)=>{
    const t=i/32,u=1-t;
    return {x:u*u*u*p.x+3*u*u*t*c.x+3*u*t*t*d.x+t*t*t*q.x,
      y:u*u*u*p.y+3*u*u*t*c.y+3*u*t*t*d.y+t*t*t*q.y};
  });
  const value={points,len:length(points),node:a.b,from:a.key,to:b.key,entry:b.entry,z:p.z,zEnd:q.z};
  g.connectors.set(key,value);return value;
}
export function vehicleLength(v){return v.kind==='bus'?13:v.kind==='truck'?11:6.4;}
export function separation(a,b){return (vehicleLength(a)+vehicleLength(b))/2+2.5;}
export function vehiclePoint(g,v,time){
  if(v.parked)return v;
  if(v.parking)return parkingPoint(v.parking);
  if(v.turn){
    const t=v.turn,p=at(t.points,t.progress);
    return {...p,z:t.z+(t.zEnd-t.z)*clamp(t.progress/Math.max(.001,t.len),0,1)};
  }
  const e=g.edges.get(v.edge);if(!e)return null;
  const p=lanePoint(e,v.pos),change=v.laneChange;
  if(!change)return p;
  const prev=g.edges.get(change.from);if(!prev)return p;
  const q=lanePoint(prev,v.pos),u=clamp((time-change.start)/(change.end-change.start),0,1),smooth=u*u*(3-2*u);
  return {...p,x:q.x+(p.x-q.x)*smooth,y:q.y+(p.y-q.y)*smooth};
}
export function bodiesOverlap(a,b){
  if(Math.abs(a.z-b.z)>.5)return false;
  const la=vehicleLength(a)/2,lb=vehicleLength(b)/2,wa=a.kind==='car'?1.6:2.1,wb=b.kind==='car'?1.6:2.1;
  const dx=b.x-a.x,dy=b.y-a.y;
  if(Math.abs(dx)>la+lb+wa+wb||Math.abs(dy)>la+lb+wa+wb)return false;
  const ax=Math.cos(a.angle),ay=Math.sin(a.angle),bx=Math.cos(b.angle),by=Math.sin(b.angle);
  for(const [x,y] of [[ax,ay],[-ay,ax],[bx,by],[-by,bx]]){
    const ra=la*Math.abs(x*ax+y*ay)+wa*Math.abs(-x*ay+y*ax);
    const rb=lb*Math.abs(x*bx+y*by)+wb*Math.abs(-x*by+y*bx);
    if(Math.abs(x*dx+y*dy)>=ra+rb-.01)return false;
  }
  return true;
}
// Local physical occupancy; refresh after each accepted movement.
export function occupancyIndex(g,vehicles,time){
  const cells=new Map(),positions=new Map(),corridors=new Map();
  const cell=p=>Math.floor(p.x/20)+':'+Math.floor(p.y/20);
  const nearby=(p,map=cells)=>{
    const out=[];let x=Math.floor(p.x/20),y=Math.floor(p.y/20);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
      for(const v of map.get((x+i)+':'+(y+j))||[])out.push(v);
    return out;
  };
  function remove(id){const old=positions.get(id);if(old){cells.get(cell(old)).delete(old);positions.delete(id);}}
  function put(v,p){if(!p)return;remove(v.id);const a={...p,id:v.id,kind:v.kind};const k=cell(a);if(!cells.has(k))cells.set(k,new Set());cells.get(k).add(a);positions.set(v.id,a);}
  function free(v,p){
    if(!p)return false;
    const body={...p,kind:v.kind};
    return !nearby(p).some(o=>o.id!==v.id&&bodiesOverlap(body,o))&&
      !nearby(p,corridors).some(o=>o.id!==v.id&&bodiesOverlap(body,o));
  }
  function reserve(v,t){
    if(t.pieces){const end=t.phase==='exit'&&!t.reversing&&t.len-t.progress>24?t.len-12:t.len;for(const {d,p} of parkingSamples(t))if(t.reversing?d<=t.progress+2:d>=t.progress-2&&d<=end)addReservation(v,p);return;}
    for(let d=t.progress||0;d<t.len+2;d+=2){
      const atD=Math.min(d,t.len),p=at(t.points,atD);
      p.z=t.z+(t.zEnd-t.z)*atD/Math.max(.01,t.len);
      addReservation(v,p);
    }
  }
  function addReservation(v,p){const a={...p,id:v.id,kind:v.kind},k=cell(a);if(!corridors.has(k))corridors.set(k,[]);corridors.get(k).push(a);}
  function corridorFree(v,t){
    if(t.pieces)return parkingSamples(t).every(({p})=>free(v,p));
    for(let d=0;d<t.len+2;d+=2){
      const p=at(t.points,Math.min(d,t.len));p.z=t.z+(t.zEnd-t.z)*Math.min(d,t.len)/Math.max(.01,t.len);
      if(!free(v,p))return false;
    }
    return true;
  }
  for(const v of vehicles){put(v,vehiclePoint(g,v,time));if(v.turn)reserve(v,v.turn);if(v.parking)reserve(v,v.parking);}
  return {put,remove,free,corridorFree,reserve};
}
