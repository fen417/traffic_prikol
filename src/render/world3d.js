import {landscapeTone,forestDensity} from './landscape.js';
import {terrainHeight} from '../sim/geometry.js';
import {BoundsGrid} from './mesh-chunks.js';
// Lightweight orthographic 3D renderer, independent from simulation. All meshes are original procedural geometry.
import {
  CONFIG as C
} from '../core/config.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const rgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const shade=(c,k)=>c.map(x=>clamp(x*k,0,1));
const palette={
  grass:rgb('#a8c77e'),asphalt:rgb('#414744'),gravel:rgb('#a79c7d'),shoulder:rgb('#c2c7a7'),paint:rgb('#f2f0d9'),water:rgb('#6faac6'),shadow:rgb('#839e63'),tree:rgb('#285d37'),trunk:rgb('#685444')
};
const hash=(x,y,seed)=>{
  let n=Math.imul(x+seed,374761393)^Math.imul(y+127,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967295
};
class Mesh {
 constructor(){
    this.a=[]
  }
 tri(a,b,c,col){
    for(let p of [a,b,c])this.a.push(p[0],p[1],p[2],...col)
  }
 triColors(a,b,c,ca,cb,cc){
    this.a.push(...a,...ca,...b,...cb,...c,...cc);
  }
 quad(a,b,c,d,col){
    this.tri(a,b,c,col);
    this.tri(a,c,d,col)
  }
 box(x,y,z,l,w,h,col,angle=0){
    let co=Math.cos(angle),si=Math.sin(angle),p=[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]].map(([a,b])=>[x+a*co-b*si,y+a*si+b*co,z]),q=p.map(v=>[v[0],v[1],v[2]+h]);
    for(let i=0;
    i<4;
    i++){
      let j=(i+1)%4;
      this.quad(p[i],p[j],q[j],q[i],shade(col,[.76,.88,.66,.95][i]))
    }this.quad(...q,shade(col,1.08))
  }
 cone(x,y,z,r,h,col,n=6){
    let top=[x,y,z+h];
    for(let i=0;
    i<n;
    i++){
      let a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;
      this.tri([x+r*Math.cos(a),y+r*Math.sin(a),z],[x+r*Math.cos(b),y+r*Math.sin(b),z],top,shade(col,.76+.28*(1+Math.cos(a+.8))/2))
    }
  }
 disc(x,y,z,r,col,n=12){
    for(let i=0;
    i<n;
    i++){
      let a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;
      this.tri([x,y,z],[x+r*Math.cos(a),y+r*Math.sin(a),z],[x+r*Math.cos(b),y+r*Math.sin(b),z],col)
    }
  }
 strip(a,b,w,za,zb,col,offset=0){
    let dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);
    if(l<.01)return;
    let nx=-dy/l,ny=dx/l;
    this.quad([a.x+nx*(offset-w/2),a.y+ny*(offset-w/2),za],[a.x+nx*(offset+w/2),a.y+ny*(offset+w/2),za],[b.x+nx*(offset+w/2),b.y+ny*(offset+w/2),zb],[b.x+nx*(offset-w/2),b.y+ny*(offset-w/2),zb],col)
  }
}
function inWater(s,x,y){
  return s.terrain.some(t=>t.kind==='river'?x>=t.x&&x<=t.x+t.w&&y>=t.y&&y<=t.y+t.h:t.kind==='lake'&&((x-t.x)/(t.w*.5))**2+((y-t.y)/(t.h*.5))**2<=1)
}
function roadNear(r,x,y,pad){
  for(let i=1;
  i<r.points.length;
  i++){
    let a=r.points[i-1],b=r.points[i],dx=b.x-a.x,dy=b.y-a.y,t=clamp(((x-a.x)*dx+(y-a.y)*dy)/Math.max(1,dx*dx+dy*dy),0,1);
    if(Math.hypot(x-a.x-dx*t,y-a.y-dy*t)<pad)return true
  }return false
}
function roadElevation(r,s,t){
  let a=s.nodes.find(n=>n.id===r.a),b=s.nodes.find(n=>n.id===r.b);
  let z=mix(a?.z??r.z,b?.z??r.z,t)*6;
  if(r.kind==='bridge'&&Math.abs(z)<.01)z=5*Math.min(1,t*8,(1-t)*8);
  return z+.17
}
function terrainMesh(s,m,treeInstance=null,options={}){
  let b=s.world||{
    width:C.width,height:C.height
  },size=b.width>5000?108:36,seed=s.seed;
 if(options.ground!==false){
 const axes=(limit,axis,span)=>{
   const base=[0,limit];for(let x=size;x<limit;x+=size)base.push(x);
   const extra=[];
   for(const m of s.terrain.filter(t=>t.kind==='mountain')){
     const lo=Math.max(0,m[axis]-m[span]/2),hi=Math.min(limit,m[axis]+m[span]/2);
     if(hi<=lo)continue;
     const count=Math.max(2,Math.min(12,Math.ceil((hi-lo)/24)));
     for(let i=0;i<=count;i++)extra.push(lo+(hi-lo)*i/count);
   }
   return [...new Set([...base,...extra.slice(0,96)])].sort((a,b)=>a-b);
 };
 const xs=axes(b.width,'x','w'),ys=axes(b.height,'y','h');
 const verts=ys.map(y=>xs.map(x=>{
   const h=terrainHeight(s,x,y),dx=(terrainHeight(s,x+4,y)-terrainHeight(s,x-4,y))/8,dy=(terrainHeight(s,x,y+4)-terrainHeight(s,x,y-4))/8;
   return {p:[x,y,h],c:landscapeTone(x,y,h,Math.hypot(dx,dy),seed)};
 }));
 for(let j=1;j<ys.length;j++)for(let i=1;i<xs.length;i++){
   const a=verts[j-1][i-1],b=verts[j-1][i],c=verts[j][i],d=verts[j][i-1];
   m.triColors(a.p,b.p,c.p,a.c,b.c,c.c);m.triColors(a.p,c.p,d.p,a.c,c.c,d.c);
 }
 for(let t of s.terrain){
    if(t.kind==='river'){
      for(const side of [-1,1]){const x=side<0?t.x:t.x+t.w,outer=clamp(x+side*7,0,b.width),inner=clamp(x+side*2,0,b.width);m.quad([x,t.y,.20],[inner,t.y,.20],[inner,t.y+t.h,.20],[x,t.y+t.h,.20],rgb('#9a9475'));m.quad([inner,t.y,.19],[outer,t.y,.19],[outer,t.y+t.h,.19],[inner,t.y+t.h,.19],rgb('#b7b18a'));}
      m.quad([t.x,t.y,.35],[t.x+t.w,t.y,.35],[t.x+t.w,t.y+t.h,.35],[t.x,t.y+t.h,.35],palette.water);
      for(let y=t.y+20;
      y<t.y+t.h;
      y+=45)m.strip({
        x:t.x+5,y
      },{
        x:t.x+t.w-5,y:y+3
      },.5,.39,.39,rgb('#8ebdd0'))
    }else if(t.kind==='lake'){
      for(let i=0;
      i<72;
      i++){
        let a=i*Math.PI/36,b=(i+1)*Math.PI/36;
        let p=(k,r,z)=>[t.x+Math.cos(k)*t.w/2*r,t.y+Math.sin(k)*t.h/2*r,z];
        m.quad(p(a,1.055,.19),p(b,1.055,.19),p(b,1.018,.19),p(a,1.018,.19),rgb('#b6b18a'));m.quad(p(a,1.018,.21),p(b,1.018,.21),p(b,.96,.21),p(a,.96,.21),rgb('#9b9577'));
        m.tri([t.x,t.y,.35],p(a,1,.35),p(b,1,.35),shade(palette.water,.97+.05*Math.sin(a)))
      }
    }
  }
 }
 if(options.trees===false)return;
 // Deterministic forest patches. Coarser distant maps use fewer instances.
 const obstacles=new BoundsGrid(180);
 const circle=(o,r)=>obstacles.insert({kind:'circle',o,r},o.x-r,o.y-r,o.x+r,o.y+r);
 for(const t of s.towns)circle(t,185);
 for(const b of s.buildings)circle(b,34);
 for(const r of s.roads){const pad=(C.roads[r.type-1]?.width||12)*.5+10;
   for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i];obstacles.insert({kind:'segment',points:[a,b],pad},Math.min(a.x,b.x)-pad,Math.min(a.y,b.y)-pad,Math.max(a.x,b.x)+pad,Math.max(a.y,b.y)+pad);}
 }
 let step=b.width>5000?90:24;
  for(let y=step/2;
  y<b.height;
  y+=step)for(let x=step/2;
  x<b.width;
  x+=step){
    let ix=x/step|0,iy=y/step|0,u=hash(ix,iy,seed),forest=forestDensity(x,y,seed);
    if(u>forest*(treeInstance?1:.76))continue;
    let px=x+(hash(ix,iy,seed+1)-.5)*step,py=y+(hash(ix,iy,seed+2)-.5)*step;
    if(px<8||py<8||px>b.width-8||py>b.height-8||inWater(s,px,py)||obstacles.at(px,py).some(o=>o.kind==='circle'?Math.hypot(o.o.x-px,o.o.y-py)<o.r:roadNear(o,px,py,o.pad)))continue;
    let h=terrainHeight(s,px,py),r=3+hash(ix,iy,seed+3)*5,th=r*2.9,col=shade(palette.tree,.8+u*.7);
    if(treeInstance){
      const v=hash(ix,iy,seed+11),pine=v<.43,shrub=v>.88;
      if(h>55&&v>.38)continue;
      treeInstance({x:px,y:py,z:h,r:r*(shrub?.56:pine?.83:1.12),h:th*(shrub?.24:pine?1.32:.95),variant:pine?'tree-simple':'tree-oak',angle:v*Math.PI*2,tint:hash(ix,iy,seed+13)});
      continue;
    }
    m.disc(px+3,py+4,h+.06,r*1.1,palette.shadow,6);
    m.box(px,py,h,.9,.9,th*.35,palette.trunk);
    m.cone(px,py,h+th*.12,r,th*.82,col,5);
    m.cone(px,py,h+th*.43,r*.67,th*.68,shade(col,1.08),5)
  }
}
function roadMesh(s,m,visible){
  let roads=s.roads.filter(visible).sort((a,b)=>a.z-b.z),nodes=new Map(s.nodes.map(n=>[n.id,n]));
  for(let r of roads){
    let t=C.roads[r.type-1],p=r.points;
    if(!t||p.length<2)continue;
    let total=r.len||1,done=0;
    let elevated=r.z>0||r.kind==='bridge'||r.kind==='elevated',tunnel=r.z<0||r.kind==='tunnel';
    for(let i=1;
    i<p.length;
    i++){
      let a=p[i-1],b=p[i],len=Math.hypot(b.x-a.x,b.y-a.y);
      if(!len)continue;
      let chunks=Math.max(1,Math.ceil(len/12));
      for(let j=0;
      j<chunks;
      j++){
        let u=j/chunks,v=(j+1)/chunks,q={
          x:mix(a.x,b.x,u),y:mix(a.y,b.y,u)
        },k={
          x:mix(a.x,b.x,v),y:mix(a.y,b.y,v)
        },f=(done+u*len)/total,g=(done+v*len)/total,za=roadElevation(r,s,f),zb=roadElevation(r,s,g);
        let col=tunnel?rgb('#666a62'):r.type===1?palette.gravel:palette.asphalt;
        if(elevated){
          m.strip({
            x:q.x+4,y:q.y+5
          },{
            x:k.x+4,y:k.y+5
          },t.width+3,.06,.06,palette.shadow);
          if((Math.floor((done+u*len)/36)!==Math.floor((done+v*len)/36))&&za>2&&!inWater(s,q.x,q.y))m.box(q.x,q.y,0,2,2,za-.25,rgb('#b5bbb0'))
        }
 // Tunnels displayed as cutaway roads, even when their terrain is occluded.
 if(tunnel){
          za=Math.max(.18,za);
          zb=Math.max(.18,zb)
        }
 m.strip(q,k,t.width+2.2,za-.045,zb-.045,palette.shoulder);
        m.strip(q,k,t.width,za,zb,col);
 if(t.divided&&t.backward)m.strip(q,k,2.1,za+.045,zb+.045,rgb('#8fa970'));
 if(t.backward&&!t.divided&&Math.floor((done+u*len)/12)%2===0)m.strip(q,k,.2,za+.04,zb+.04,palette.paint);
 let half=t.backward?t.width/2:t.width,lanew=(half-(t.divided?1.1:0)-(t.backward?.55:1.1))/Math.max(1,t.forward);
        for(let d of t.backward?[1,-1]:[1])for(let l=1;
        l<t.forward;
        l++){
          let off=t.backward?d*((t.divided?1.1:0)+l*lanew):-t.width/2+.55+l*lanew;
          if(Math.floor((done+u*len)/12)%2===0)m.strip(q,k,.15,za+.045,zb+.045,palette.paint,off)
        }
 for(let off of [-t.width*.46,t.width*.46])m.strip(q,k,.14,za+.045,zb+.045,palette.paint,off);
 if(elevated){
          for(let off of [-t.width*.49,t.width*.49])m.strip(q,k,.45,za+.35,zb+.35,rgb('#c7cfbe'),off)
        }
 if(r.busLane)m.strip(q,k,.6,za+.05,zb+.05,rgb('#70b8aa'),t.width*.36);
      }done+=len
    }
 if(tunnel)for(let p0 of [p[0],p.at(-1)])m.box(p0.x,p0.y,.15,t.width*.85,t.width*.4,2,rgb('#6d7367'));
  }
 for(let n of nodes.values()){
    if(!visible(n))continue;
    let rs=roads.filter(r=>r.a===n.id||r.b===n.id);
    if(rs.length<2)continue;
    let w=Math.max(...rs.map(r=>C.roads[r.type-1].width));
    m.disc(n.x,n.y,Math.max(.2,n.z*6+.2),w*.53,palette.asphalt,18);
    if(n.signal){
      for(let r of rs){
        let p=r.a===n.id?r.points[1]:r.points.at(-2),a=Math.atan2(p.y-n.y,p.x-n.x),x=n.x+Math.cos(a)*w*.8-Math.sin(a)*w*.4,y=n.y+Math.sin(a)*w*.8+Math.cos(a)*w*.4;
        m.box(x,y,Math.max(0,n.z*6),.3,.3,5,rgb('#555b56'));
        m.box(x,y,Math.max(0,n.z*6)+4.2,.65,.65,1.4,rgb('#242c2c'))
      }
    }
  }
}
const houseColors={
  home:['#e6d8b7','#c7bca3','#e6c9a0'],office:['#bdcbcd','#9ebac3','#d5d5c6'],shop:['#e3c3a3','#c69c8b','#e8d7bd'],industry:['#b0b8b1','#d1d4c9','#9da8a9'],warehouse:['#c6c8a8','#b3bdad','#c9c8bc']
};
function buildingMesh(s,m,plotsOnly=false){
  let nodes=new Map(s.nodes.map(n=>[n.id,n]));
  for(let b of s.buildings){
    let p=nodes.get(b.node);
    if(!p)continue;
    let x=b.x,y=b.y,kind=b.kind,level=b.level||1,a=Math.atan2(p.y-y,p.x-x)+Math.PI/2,industrial=kind==='industry'||kind==='warehouse',office=kind==='office',w=industrial?34:office?26:23,l=industrial?24:office?21:18,h=office?9+level*5:industrial?6+level*2:4+level*2,col=rgb((houseColors[kind]||houseColors.home)[b.id%3]);
    m.box(x+2,y+3,.06,w+11,l+11,.07,rgb('#858f6e'),a);
    const plotColor=kind==='home'?['#a5b486','#9fae79','#a8ad82'][b.id%3]:industrial?'#aaa79a':'#b7b9ab';
    m.box(x,y,.09,w+8,l+8,.12,rgb(plotColor),a);
    m.strip(p,{
      x,y
    },4,.13,.13,rgb('#949b8b'));
    if(plotsOnly)continue;
    m.box(x,y,.2,w,l,h,col,a);
 let roof=rgb(kind==='home'?['#a87051','#626e70','#a5a094'][b.id%3]:kind==='shop'?'#739ba0':industrial?'#788483':'#b9c9ca');
 if(kind==='home'){
      let co=Math.cos(a),si=Math.sin(a),pt=(u,v,z)=>[x+u*co-v*si,y+u*si+v*co,z],z=h+.2;
      let A=pt(-w*.53,-l*.54,z),B=pt(w*.53,-l*.54,z),D=pt(-w*.53,l*.54,z),E=pt(w*.53,l*.54,z),R=pt(-w*.53,0,z+4),S=pt(w*.53,0,z+4);
      m.quad(A,B,S,R,roof);
      m.quad(D,E,S,R,shade(roof,.83));
      m.tri(A,D,R,shade(col,.9));
      m.tri(B,E,S,shade(col,.95));
      m.box(x+3,y-2,z+1,1.8,1.8,4,rgb('#81796a'))
    }else{
      m.box(x,y,h+.2,w+1,l+1,.65,roof,a);
      m.box(x+3,y+3,h+.8,4,4,1.6,rgb('#a9b2af'),a)
    }
 if(office||kind==='shop'){
      let co=Math.cos(a),si=Math.sin(a);
      for(let k=0;
      k<Math.min(5,level+1);
      k++){
        let z=2+k*3;
        for(let j=-1;
        j<=1;
        j++){
          let u=j*w*.25,v=l/2+.08;
          m.box(x+u*co-v*si,y+u*si+v*co,z,3,.18,1.65,rgb('#55727b'),a)
        }
      }
    }
 // Additional tiny props decorate plots without adding simulation objects.
 if(industrial){
      for(let j=0;
      j<2;
      j++)m.box(x+w*.55+3,y+j*6-5,.2,4,5,3,rgb('#b89b73'));
      if(kind==='industry')m.box(x-w*.35,y-l*.25,h,2.6,2.6,9,rgb('#a1a6a0'))
    }else{
      m.box(x+w*.66,y-l*.32,.16,4,2,1.6,rgb('#8c9eaa'),a);
      m.box(x-w*.62,y+l*.4,.17,1,1,2,palette.trunk);
      m.cone(x-w*.62,y+l*.4,1.8,3.8,8,palette.tree,5)
    }
  }
}
function railMesh(s,m,visible){
  let st=s.transit?.stations||[];
  for(let t of s.transit?.tracks||[]){
    let a=st.find(x=>x.id===t.a),b=st.find(x=>x.id===t.b),z=t.kind==='metro'?-1:0;
    if(!a||!b||!visible({
      z
    }))continue;
    let len=Math.hypot(b.x-a.x,b.y-a.y);
    for(let off of t.tracks===2?[-2.2,2.2]:[0]){
      m.strip(a,b,4,.21,.21,rgb('#8c887b'),off);
      for(let x of [-.78,.78])m.strip(a,b,.24,.4,.4,rgb('#d0d3ce'),off+x);
      for(let i=0;
      i<len;
      i+=3){
        let p={
          x:mix(a.x,b.x,i/len),y:mix(a.y,b.y,i/len)
        },q={
          x:mix(a.x,b.x,Math.min(1,(i+.6)/len)),y:mix(a.y,b.y,Math.min(1,(i+.6)/len))
        };
        m.strip(p,q,3,.26,.26,rgb('#686b62'),off)
      }
    }
  }for(let p of st){
    if(!visible({
      z:p.kind==='metro'?-1:0
    }))continue;
    m.box(p.x,p.y,.18,44,15,1,rgb('#c2c4b7'),p.angle);
    m.box(p.x,p.y,1.18,30,7,4,rgb('#7d9c9d'),p.angle)
  }
}
const carColors=['#e8dfce','#b95b55','#629ab4','#d1b668','#657d80','#8b7da9','#69a58c'];
function vehicleMesh(s,m,old,ratio,visible,cam,w,h){
  let roads=new Map(s.roads.map(r=>[r.id,r]));
  for(let v of [...s.vehicles,...(s.parkedCars||[]),...(s.parkedBuses||[]),...(s.trains||[])]){
    if(!visible(v))continue;
    let o=old.get(v.id),x=o&&Math.hypot(v.x-o.x,v.y-o.y)<45?mix(o.x,v.x,ratio):v.x,y=o&&Math.hypot(v.x-o.x,v.y-o.y)<45?mix(o.y,v.y,ratio):v.y;
    if(Math.abs(x-cam.x)>w/cam.zoom+160||Math.abs(y-cam.y)>h/cam.zoom+160)continue;
    let r=roads.get(Number(v.edge?.split(':')[0])),t=r&&v.edge?.split(':')[1]==='-1'?1-v.pos/r.len:v.pos/(r?.len||1),z=r?roadElevation(r,s,clamp(t||0,0,1)):Math.max(.2,v.z*6+.2);
    if(r?.kind==='tunnel'||v.z<0)z=.2;
 let a=v.angle||0,train=['rail','freight','metro'].includes(v.kind),l=train?12:v.kind==='truck'?10:v.kind==='bus'?12:5.7,ww=train?3.6:v.kind==='car'?2.8:3.8,hh=train?3.8:v.kind==='car'?1.5:2.9,col=rgb(train?'#e1d6b6':v.kind==='bus'?'#4099bd':v.kind==='truck'?'#d6ad64':carColors[v.id%carColors.length]),co=Math.cos(a),si=Math.sin(a);
    for(let j=0;
    j<(train?3:1);
    j++){
      let px=x+(j-1)*(train?13:0)*co,py=y+(j-1)*(train?13:0)*si;
      m.box(px+1,py+1,z+.04,l+1,ww+.5,.07,rgb('#313a33'),a);
      m.box(px,py,z+.18,l,ww,hh,col,a);
      m.box(px+co*l*.27,py+si*l*.27,z+hh*.55,l*.22,ww*1.015,hh*.38,rgb('#405b68'),a);
      if(v.kind==='car')m.box(px-co*.25,py-si*.25,z+hh,2.5,ww*.9,.5,shade(col,1.1),a);
      for(let side of [-1,1]){
        let ex=px-co*l*.48-si*side*ww*.31,ey=py-si*l*.48+co*side*ww*.31;
        m.box(ex,ey,z+.35,.16,.45,.27,rgb('#c64e43'),a)
      }
    }
  }
}
const vs=`attribute vec3 aPos;attribute vec3 aColor;uniform vec2 uCenter;uniform vec2 uViewport;uniform vec2 uRot;uniform vec2 uTilt;uniform float uZoom;uniform float uDepth;varying vec3 vColor;void main(){vec2 p=aPos.xy-uCenter;float x=p.x*uRot.x-p.y*uRot.y;float y=p.x*uRot.y+p.y*uRot.x;float sy=y*uTilt.x-aPos.z*uTilt.y;float depth=-(y*uTilt.y+aPos.z*uTilt.x)/uDepth;gl_Position=vec4(x*uZoom*2.0/uViewport.x,-sy*uZoom*2.0/uViewport.y,clamp(depth,-.99,.99),1.0);vColor=aColor;}`;
const fs=`precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.0);}`;
export class World3D{
 constructor(canvas){
    this.canvas=canvas;
    this.gl=canvas.getContext('webgl',{
      alpha:false,antialias:true,depth:true
    });
    if(!this.gl)throw Error('WebGL unavailable');
    let g=this.gl,shader=(type,src)=>{
      let s=g.createShader(type);
      g.shaderSource(s,src);
      g.compileShader(s);
      if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
      return s
    };
    this.program=g.createProgram();
    g.attachShader(this.program,shader(g.VERTEX_SHADER,vs));
    g.attachShader(this.program,shader(g.FRAGMENT_SHADER,fs));
    g.linkProgram(this.program);
    if(!g.getProgramParameter(this.program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(this.program));
    this.pos=g.getAttribLocation(this.program,'aPos');
    this.color=g.getAttribLocation(this.program,'aColor');
    this.uniforms=Object.fromEntries(['uCenter','uViewport','uRot','uTilt','uZoom','uDepth'].map(n=>[n,g.getUniformLocation(this.program,n)]));
    this.static=g.createBuffer();
    this.dynamic=g.createBuffer();
    this.terrain=g.createBuffer();
    this.staticCount=0;
    this.terrainCount=0;
    this.key='';
    this.terrainKey='';
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    this.lost=false;
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();
      this.lost=true
    })
  }
 update(s,layer){
    let key=[s.revision,s.seed,layer].join(':');
    if(key===this.key)return;
    this.key=key;
    let g=this.gl,visible=p=>layer==='all'||Number(layer)===p.z,m=new Mesh();
    let tk=[s.seed,s.revision,s.world?.width].join(':');
    if(tk!==this.terrainKey){
      this.terrainKey=tk;
      let t=new Mesh();
      terrainMesh(s,t);
      g.bindBuffer(g.ARRAY_BUFFER,this.terrain);
      g.bufferData(g.ARRAY_BUFFER,new Float32Array(t.a),g.STATIC_DRAW);
      this.terrainCount=t.a.length/6
    }roadMesh(s,m,visible);
    buildingMesh(s,m);
    railMesh(s,m,visible);
    g.bindBuffer(g.ARRAY_BUFFER,this.static);
    g.bufferData(g.ARRAY_BUFFER,new Float32Array(m.a),g.STATIC_DRAW);
    this.staticCount=m.a.length/6
  }
 draw(s,R,now){
    if(this.lost)return false;
    let g=this.gl,w=R.w,h=R.h,dpr=Math.min(1.75,R.dpr),cw=Math.round(w*dpr),ch=Math.round(h*dpr);
    if(this.canvas.width!==cw||this.canvas.height!==ch){
      this.canvas.width=cw;
      this.canvas.height=ch
    }this.update(s,R.layer);
    g.viewport(0,0,cw,ch);
    g.clearColor(.46,.60,.46,1);
    g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
    g.useProgram(this.program);
    let u=this.uniforms,a=R.cam.angle;
    g.uniform2f(u.uCenter,R.cam.x,R.cam.y);
    g.uniform2f(u.uViewport,w,h);
    g.uniform2f(u.uRot,Math.cos(a),Math.sin(a));
    g.uniform2f(u.uTilt,Math.cos(R.tilt),Math.sin(R.tilt));
    g.uniform1f(u.uZoom,R.cam.zoom);
    g.uniform1f(u.uDepth,Math.max(700,2*Math.max(w,h)/R.cam.zoom));
    g.enableVertexAttribArray(this.pos);
    g.enableVertexAttribArray(this.color);
    let draw=(b,n)=>{
      g.bindBuffer(g.ARRAY_BUFFER,b);
      g.vertexAttribPointer(this.pos,3,g.FLOAT,false,24,0);
      g.vertexAttribPointer(this.color,3,g.FLOAT,false,24,12);
      g.drawArrays(g.TRIANGLES,0,n)
    };
    draw(this.terrain,this.terrainCount);
    draw(this.static,this.staticCount);
    let m=new Mesh();
    vehicleMesh(s,m,R.oldPositions,clamp((now-R.received)/100,0,1),p=>R.visible(p),R.cam,w,h);
    g.bindBuffer(g.ARRAY_BUFFER,this.dynamic);
    g.bufferData(g.ARRAY_BUFFER,new Float32Array(m.a),g.DYNAMIC_DRAW);
    draw(this.dynamic,m.a.length/6);
    return true
  }
}

export {Mesh,terrainMesh,roadMesh,buildingMesh,railMesh,vehicleMesh,roadElevation,terrainHeight,inWater,hash};
