import {dist,inside} from './geometry.js';
export const BUILDING_KINDS=['home','office','shop','industry','warehouse'];
export function footprint(kind){
  return ['industry','warehouse'].includes(kind)?{w:34,l:24}:kind==='office'?{w:26,l:21}:{w:23,l:18};
}
export function plotRadius(kind){const {w,l}=footprint(kind);return Math.hypot(w/2,l/2);}
export function roadHitsBuilding(points,width,b,node,padding=1){
  const angle=Math.atan2((node?.y??b.y)-b.y,(node?.x??b.x)-b.x)+Math.PI/2;
  const c=Math.cos(angle),s=Math.sin(angle),{w,l}=footprint(b.kind),rx=w/2+width/2+padding,ry=l/2+width/2+padding;
  const local=p=>{const x=p.x-b.x,y=p.y-b.y;return {x:x*c+y*s,y:-x*s+y*c};};
  for(let i=1;i<points.length;i++){
    const a=local(points[i-1]),q=local(points[i]);let lo=0,hi=1;
    for(const [p,d,r] of [[a.x,q.x-a.x,rx],[a.y,q.y-a.y,ry]]){
      if(Math.abs(d)<1e-8){if(Math.abs(p)>r){lo=2;break;}continue;}
      const u=(-r-p)/d,v=(r-p)/d;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
      if(lo>hi)break;
    }
    if(lo<=hi)return true;
  }
  return false;
}
export function plotClear(s,b,roads,nodes){
  if(!BUILDING_KINDS.includes(b.kind))return false;
  const r=plotRadius(b.kind)+3,world=s.world;
  if(b.x<r||b.y<r||b.x>world.width-r||b.y>world.height-r)return false;
  const points=[b,...Array.from({length:16},(_,i)=>({x:b.x+r*Math.cos(i*Math.PI/8),y:b.y+r*Math.sin(i*Math.PI/8)}))];
  if(points.some(p=>s.terrain.some(t=>inside(p,t))))return false;
  if(s.buildings.some(q=>q.id!==b.id&&dist(q,b)<plotRadius(q.kind)+r+3))return false;
  return !roads.some(q=>roadHitsBuilding(q.points,q.width,b,nodes.get(b.node),3));
}
export function findPlot(s,node,kind,roads,nodes,preferred){
  if(!node||node.z!==0||!BUILDING_KINDS.includes(kind))return null;
  const candidate=p=>({...p,node:node.id,kind});
  if(preferred&&plotClear(s,candidate(preferred),roads,nodes))return preferred;
  const angle=preferred?Math.atan2(preferred.y-node.y,preferred.x-node.x):0;
  for(const radius of [34,43,54,68,84,102])for(let i=0;i<24;i++){
    const k=i===0?0:(i%2?1:-1)*Math.ceil(i/2),a=angle+k*Math.PI/12;
    const p={x:node.x+Math.cos(a)*radius,y:node.y+Math.sin(a)*radius};
    if(plotClear(s,candidate(p),roads,nodes))return p;
  }
  return null;
}
