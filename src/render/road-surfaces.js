import {CONFIG as C} from '../core/config.js';
import {terrainHeight} from './world3d.js';

const rgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const asphalt=rgb('#3a4147'),gravel=rgb('#b5a58c'),curb=rgb('#c5c9c0'),walk=rgb('#a9afa8'),paint=rgb('#f2f2df'),median=rgb('#879e6d'),concrete=rgb('#8d9698'),steel=rgb('#bfc9cd');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const unit=(x,y)=>{const d=Math.hypot(x,y)||1;return {x:x/d,y:y/d};};
function path(points){
  const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+distance(points[i-1],points[i]));
  const len=lengths.at(-1);
  function at(d){
    d=clamp(d,0,len);
    let lo=1,hi=lengths.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(lengths[mid]<d)lo=mid+1;else hi=mid;}const i=lo;
    const a=points[i-1],b=points[i],t=(d-lengths[i-1])/Math.max(.001,lengths[i]-lengths[i-1]);
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
  }
  const frames=new Map();
  function frame(d){
    if(frames.has(d))return frames.get(d);
    const p=at(d),a=at(Math.max(0,d-.5)),b=at(Math.min(len,d+.5));
    const u=unit(b.x-a.x,b.y-a.y),f={...p,dx:u.x,dy:u.y};frames.set(d,f);return f;
  }
  return {len,at,frame,lengths};
}
function section(road,d,offset,z){
  const p=road.path.frame(d);
  return [p.x-p.dy*offset,p.y+p.dx*offset,z];
}
function height(road,s,d){
  if(road.heights.has(d))return road.heights.get(d);
  const t=d/road.path.len;
  let z=(road.za+(road.zb-road.za)*t)*6;
  if(road.r.kind==='bridge'&&Math.abs(z)<.01)z=5*Math.min(1,t*8,(1-t)*8);
  z+=.17;
  if(road.tunnel)z=Math.max(.18,z);
  road.heights.set(d,z);return z;
}
// Use original curve vertices and long segments on flat ground. Only the bridge
// profile needs extra breakpoints: the deck and all details share its piecewise slope.
function samples(road,start,end){
  const ds=[start,...road.path.lengths.filter(d=>d>start+.001&&d<end-.001),end];
  if(road.r.kind==='bridge')for(const d of [road.path.len/8,road.path.len*7/8])if(d>start&&d<end)ds.push(d);
  return [...new Set(ds)].sort((a,b)=>a-b);
}
function ribbon(m,road,s,start,end,offset,width,raise,col){
  if(end-start<.01||width<=0)return;
  let prev=null;
  for(const d of samples(road,start,end)){
    const z=height(road,s,d)+raise,a=section(road,d,offset-width/2,z),b=section(road,d,offset+width/2,z);
    if(prev)m.quad(prev[0],prev[1],b,a,col);
    prev=[a,b];
  }
}
function wall(m,road,s,start,end,offset,base,top,col){
  if(end-start<.01)return;
  let prev=null;
  for(const d of samples(road,start,end)){
    const z=height(road,s,d),a=section(road,d,offset,z+base),b=section(road,d,offset,z+top);
    if(prev)m.quad(prev[0],a,b,prev[1],col);
    prev=[a,b];
  }
}
export function junctionRadius(arms){
  if(arms.length<2)return 0;
  const maxWidth=Math.max(...arms.map(a=>a.width));
  let radius=maxWidth*.62+1.8;
  // Acute branches need longer transitions so asphalt ribbons are not coplanar.
  for(let i=0;i<arms.length;i++)for(let j=i+1;j<arms.length;j++){
    const angle=Math.acos(clamp(Math.cos(arms[i].angle-arms[j].angle),-1,1));
    radius=Math.max(radius,Math.min(maxWidth*4,(arms[i].width+arms[j].width+5)/(4*Math.max(.12,Math.sin(angle/2)))));
  }
  return radius;
}
function pointSegmentDistance(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);
}
function supportClear(q,road,roads){
  return !roads.some(other=>other!==road&&!other.tunnel&&other.za===0&&other.zb===0&&!other.elevated&&
    other.r.points.slice(1).some((p,i)=>pointSegmentDistance(q,other.r.points[i],p)<other.t.width/2+2.5));
}
function hull(points){
  const ps=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const side=arr=>{const out=[];for(const p of arr){while(out.length>=2&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};
  return [...side(ps).slice(0,-1),...side(ps.reverse()).slice(0,-1)];
}
function polygon(m,points,col){const p=hull(points);for(let i=1;i<p.length-1;i++)m.tri(p[0],p[i],p[i+1],col);}
function lineMarks(m,r,s,start,end,offset,width=.22){
  for(let d=Math.ceil(start/12)*12;d<end;d+=12)ribbon(m,r,s,d,Math.min(end,d+6),offset,width,.05,paint);
}
export function renderRoads(s,m,visible,details=null){
  const nodes=new Map(s.nodes.map(n=>[n.id,n])),approaches=new Map(),roads=[];
  for(const r of s.roads){
    if(!visible(r)||!C.roads[r.type-1]||r.points.length<2)continue;
    const p=path(r.points);if(p.len<.01)continue;
    const road={r,path:p,t:C.roads[r.type-1],za:nodes.get(r.a)?.z??r.z,zb:nodes.get(r.b)?.z??r.z,heights:new Map(),elevated:r.z>0||r.kind==='bridge'||r.kind==='elevated',tunnel:r.z<0||r.kind==='tunnel'};
    roads.push(road);
    for(const [id,atStart] of [[r.a,true],[r.b,false]]){
      if(!approaches.has(id))approaches.set(id,[]);
      approaches.get(id).push({road,atStart});
    }
  }
  for(const [id,entries] of approaches){
    // Trim at a common joint; one polygon owns the intersection instead of overlapping road caps.
    const requested=junctionRadius(entries.map(({road,atStart})=>{const q=road.path.frame(atStart?0:road.path.len);return {width:road.t.width,angle:Math.atan2(q.dy,q.dx)+(atStart?0:Math.PI)};}));
    for(const e of entries){
      const radius=Math.min(e.road.path.len*.38,requested);
      if(e.atStart)e.road.start=radius;else e.road.end=e.road.path.len-radius;
    }
  }
  for(const road of roads){
    const {r,t,path:p,elevated,tunnel}=road,start=road.start||0,end=road.end??p.len,w=t.width;
    const color=r.type===1?gravel:tunnel?rgb('#51575a'):elevated?rgb('#414950'):r.type>=9?rgb('#333d43'):r.type<=3?rgb('#484e4d'):asphalt;
    const sidewalk=r.type<=5&&!elevated&&!tunnel?1.6:.6;
    // Raised sidewalks / hard shoulders surround a single continuous asphalt ribbon.
    ribbon(m,road,s,start,end,0,w+sidewalk*2,-.025,curb);
    ribbon(m,road,s,start,end,0,w,0,color);
    for(const side of [-1,1]){
      ribbon(m,road,s,start,end,side*(w/2+sidewalk*.5),sidewalk,.025,r.type>=9?rgb('#989b8e'):r.type===1?rgb('#b3a583'):walk);
      if(!elevated&&!tunnel&&r.type!==1){ribbon(m,road,s,start,end,side*(w/2+.10),.22,.045,curb);wall(m,road,s,start,end,side*(w/2+.2),.01,.12,rgb('#858e88'));}
      ribbon(m,road,s,start,end,side*(w*.5-.45),.16,.045,paint);
    }
    const lo=Math.min(end,start+1.2),hi=Math.max(lo,end-1.2);
    if(t.backward&&!t.divided&&r.type!==1)lineMarks(m,road,s,lo,hi,0,.25);
    if(t.divided&&t.backward){ribbon(m,road,s,lo,hi,0,2.1,.065,median);for(const side of [-1,1]){ribbon(m,road,s,lo,hi,side*.96,.16,.095,curb);if(r.type>=9)wall(m,road,s,lo,hi,side*.78,.065,.49,concrete);}}
    const half=t.backward?w/2:w,step=(half-(t.divided?1.1:0)-(t.backward?.55:1.1))/t.forward;
    for(const side of t.backward?[1,-1]:[1]){
      for(let i=1;i<t.forward;i++){
        const off=t.backward?side*((t.divided?1.1:0)+step*i):-w/2+.55+step*i;
        lineMarks(m,road,s,lo,hi,off,.18);
      }
    }
    if(r.busLane)ribbon(m,road,s,lo,hi,w*.36,.45,.055,rgb('#60b1a2'));
    // Stop lines at incoming approaches to multi-arm junctions.
    if((approaches.get(r.b)?.length||0)>2&&r.type!==1)ribbon(m,road,s,Math.max(start,end-1),end,t.backward?w*.25:0,t.backward?w*.46:w*.9,.06,paint);
    if(t.backward&&(approaches.get(r.a)?.length||0)>2&&r.type!==1)ribbon(m,road,s,start,Math.min(end,start+1),-w*.25,w*.46,.06,paint);
    if(elevated){
      // Solid deck with underside and vertical fascia, guard rails and piers.
      ribbon(m,road,s,start,end,0,w+1.2,-.72,concrete);
      for(const side of [-1,1]){
        const offset=side*(w*.5+.6);
        wall(m,road,s,start,end,offset,-.72,-.025,concrete);
        wall(m,road,s,start,end,side*(w*.5+.28),.10,.86,steel);
        ribbon(m,road,s,start,end,side*(w*.5+.28),.32,.86,steel);
        for(let d=start+3;d<end;d+=12){
          const q=p.frame(d),z=height(road,s,d),pt=section(road,d,side*(w*.5+.28),z);
          m.box(pt[0],pt[1],z,.25,.25,.87,steel);
        }
      }
      for(let d=start+18;d<end-8;d+=38){
        const q=p.frame(d),z=height(road,s,d),ground=terrainHeight(s,q.x,q.y);
        if(z-ground<2||!supportClear(q,road,roads))continue;
        const angle=Math.atan2(q.dy,q.dx),cross=Math.min(w*.23,6);
        for(const offset of w>19?[-cross,cross]:[0]){
          const pt=section(road,d,offset,ground);
          if(!supportClear({x:pt[0],y:pt[1]},road,roads))continue;
          m.box(pt[0],pt[1],ground,2.8,3.2,Math.max(.1,z-ground-.92),concrete,angle);
          m.box(pt[0],pt[1],ground,4.5,4.5,.35,concrete,angle);
        }
        m.box(q.x,q.y,z-1.05,3.4,w*.79,.36,concrete,angle);
      }
    }
    if(details&&!tunnel&&!elevated&&r.type>=2&&r.type<=8){
      for(let d=start+24;d<end-18;d+=85){
        const q=p.frame(d);
        if(!s.buildings.some(b=>Math.hypot(b.x-q.x,b.y-q.y)<115))continue;
        const side=Math.round(d/85)%2?1:-1,pt=section(road,d,side*(w/2+1.25),height(road,s,d));
        if(s.buildings.some(b=>Math.hypot(b.x-pt[0],b.y-pt[1])<23))continue;
        details.props.push({name:'street-lamp',x:pt[0],y:pt[1],z:pt[2],angle:Math.atan2(q.dy,q.dx)+(side>0?0:Math.PI),w:2.7,h:6.5,l:2.7});
      }
    }
    if(!tunnel&&!elevated&&r.type>=9){
      for(let d=start+18;d<end-18;d+=42)for(const side of [-1,1]){const q=section(road,d,side*(w/2+.32),height(road,s,d));m.box(q[0],q[1],q[2],.23,.23,.84,curb);m.box(q[0],q[1],q[2]+.69,.25,.25,.12,side===1?rgb('#b9503c'):paint);}
    }
    if(tunnel){
      // Portal only at the boundary of a tunnel chain, never between two tunnel sections.
      for(const [d,id] of [[start,r.a],[end,r.b]]){
        if((approaches.get(id)||[]).filter(e=>e.road.tunnel).length>1)continue;
        const q=p.frame(d),a=Math.atan2(q.dy,q.dx),z=height(road,s,d);
        for(const sign of [-1,1]){
          m.box(q.x-q.dy*sign*(w*.5+.65),q.y+q.dx*sign*(w*.5+.65),z,3.2,1.8,4.4,concrete,a);
          const inner=section(road,d,sign*(w*.5+.1),z);
          m.box(inner[0],inner[1],z,2.6,.3,4.3,rgb('#495456'),a);
        }
        // Arched concrete lintel above the opening.
        for(let k=0;k<12;k++){
          const v0=Math.PI*k/12,v1=Math.PI*(k+1)/12;
          const arch=(v,out,depth)=>[q.x-q.dy*Math.cos(v)*(w*.5+.15+out)+q.dx*depth,q.y+q.dx*Math.cos(v)*(w*.5+.15+out)+q.dy*depth,z+4.2+Math.sin(v)*(2.2+out)];
          for(const depth of [-1.6,1.6])m.quad(arch(v0,0,depth),arch(v1,0,depth),arch(v1,.85,depth),arch(v0,.85,depth),concrete);
          m.quad(arch(v0,0,-1.6),arch(v0,0,1.6),arch(v1,0,1.6),arch(v1,0,-1.6),rgb('#495456'));
          m.quad(arch(v0,.85,-1.6),arch(v0,.85,1.6),arch(v1,.85,1.6),arch(v1,.85,-1.6),concrete);
        }
      }
    }
  }
  for(const [id,entries] of approaches){
    if(entries.length<2)continue;
    const n=nodes.get(id);if(!n)continue;
    const surface=[],border=[];
    for(const {road,atStart} of entries){
      const d=atStart?road.start:road.end,z=height(road,s,d),w=road.t.width;
      surface.push(section(road,d,-w/2,z),section(road,d,w/2,z));
      border.push(section(road,d,-w/2-1.4,z-.03),section(road,d,w/2+1.4,z-.03));
    }
    polygon(m,border,curb);polygon(m,surface,asphalt);
    for(const {road,atStart} of entries){
      if(atStart&&!road.t.backward)continue;
      const d=atStart?road.start:road.end,p=section(road,d,(atStart?-1:1)*(road.t.width*.5+1.2),height(road,s,d));
      const q=road.path.frame(d),angle=Math.atan2(q.dy,q.dx)+(atStart?Math.PI:0);
      if(n.signal){
        m.box(p[0],p[1],p[2],.28,.28,4.2,steel);
        m.box(p[0],p[1],p[2]+3.9,.83,.83,1.8,rgb('#263136'),angle);
        if(details)details.signals.push({node:n.id,road:road.r.id,x:p[0],y:p[1],z:p[2]+4.18});
      }else if(details&&n.priority?.[road.r.id]==='stop'){
        details.props.push({name:'stop-sign',x:p[0],y:p[1],z:p[2],angle:Math.PI/2-angle,w:1.15,h:3.1,l:.5});
      }
    }
  }
}
