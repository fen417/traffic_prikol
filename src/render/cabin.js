// Perspective projection of the actual simulation geometry, no external 3D library.
import {
  CONFIG as C
} from '../core/config.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const shades={
  home:'#e4d1ad',office:'#a4b8b6',shop:'#d0a589',industry:'#a5aaa0',warehouse:'#babca4'
};
export class CabinView {
 constructor(canvas){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{
      alpha:false
    });
    this.id=null;
    this.yaw=0;
    this.last=null;
    this.drag=null;
    this.canvas.addEventListener('pointerdown',e=>{
      this.drag=e.clientX;
      this.canvas.setPointerCapture(e.pointerId)
    });
    this.canvas.addEventListener('pointermove',e=>{
      if(this.drag===null)return;
      this.yaw=clamp(this.yaw+(e.clientX-this.drag)*.004,-1.4,1.4);
      this.drag=e.clientX
    });
    this.canvas.addEventListener('pointerup',()=>this.drag=null);
    this.canvas.addEventListener('pointercancel',()=>this.drag=null)
  }
 open(id){
    this.id=id;
    this.yaw=0;
    this.last=null;
    this.canvas.hidden=false
  }
 close(){
    this.id=null;
    this.canvas.hidden=true;
    this.last=null
  }
 draw(state,lang='ru'){
    if(this.id===null)return false;
    let v=state?.vehicles.find(x=>x.id===this.id);
    if(!v){
      this.close();
      return false
    }let c=this.ctx,rect=this.canvas.getBoundingClientRect(),dpr=Math.min(1.5,devicePixelRatio||1),w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
    if(this.canvas.width!==w||this.canvas.height!==h){
      this.canvas.width=w;
      this.canvas.height=h
    }
 let old=this.last;
    if(!old||Math.hypot(v.x-old.x,v.y-old.y)>90)old={
      x:v.x,y:v.y,angle:v.angle,z:v.z
    };
    let a=.19;
    old.x+=(v.x-old.x)*a;
    old.y+=(v.y-old.y)*a;
    old.angle+=Math.atan2(Math.sin(v.angle-old.angle),Math.cos(v.angle-old.angle))*a;
    old.z+=(v.z-old.z)*a;
    this.last=old;
    let angle=old.angle+this.yaw,fx=Math.cos(angle),fy=Math.sin(angle),rx=-fy,ry=fx,eye=1.65+old.z*6,focal=w*.69,horizon=h*.43;
 let sky=c.createLinearGradient(0,0,0,horizon);
    sky.addColorStop(0,'#739dad');
    sky.addColorStop(1,'#dce3ce');
    c.fillStyle=sky;
    c.fillRect(0,0,w,horizon);
    let ground=c.createLinearGradient(0,horizon,0,h);
    ground.addColorStop(0,'#a7b68a');
    ground.addColorStop(1,'#84966c');
    c.fillStyle=ground;
    c.fillRect(0,horizon,w,h-horizon);
 let polys=[];
    function transform(p){
      let x=p[0]-old.x,y=p[1]-old.y;
      return {
        x:x*rx+y*ry,y:p[2]-eye,z:x*fx+y*fy
      }
    }
 function poly(points,color,edge=null){
      let raw=points.map(transform),clipped=[];
      for(let i=0;
      i<raw.length;
      i++){
        let p=raw[i],q=raw[(i+1)%raw.length];
        if(p.z>=.5)clipped.push(p);
        if((p.z>=.5)!==(q.z>=.5)){
          let t=(.5-p.z)/(q.z-p.z);
          clipped.push({
            x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:.5
          })
        }
      }if(clipped.length<3||clipped.every(p=>p.z>450))return;
      let pts=clipped.map(p=>[w/2+p.x*focal/p.z,horizon-p.y*focal/p.z]);
      if(pts.every(p=>p[0]<0)||pts.every(p=>p[0]>w)||pts.every(p=>p[1]<0)||pts.every(p=>p[1]>h))return;
      polys.push({
        pts,color,edge,depth:clipped.reduce((n,p)=>n+p.z,0)/clipped.length
      })
    }
 function strip(a,b,width,z,color){
      let dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
      if(len<.01)return;
      let ox=-dy/len*width/2,oy=dx/len*width/2;
      poly([[a.x+ox,a.y+oy,z],[a.x-ox,a.y-oy,z],[b.x-ox,b.y-oy,z],[b.x+ox,b.y+oy,z]],color)
    }
 function box(x,y,ww,hh,z,height,color,rot=0){
      let co=Math.cos(rot),si=Math.sin(rot),base=[[-ww/2,-hh/2],[ww/2,-hh/2],[ww/2,hh/2],[-ww/2,hh/2]].map(([a,b])=>[x+a*co-b*si,y+a*si+b*co,z]),top=base.map(p=>[p[0],p[1],z+height]);
      for(let i=0;
      i<4;
      i++)poly([base[i],base[(i+1)%4],top[(i+1)%4],top[i]],color,'#273d3440');
      poly(top,color,'#e7e6ce50')
    }
 const near=p=>Math.hypot(p.x-old.x,p.y-old.y)<480;
 for(let road of state.roads){
      let z=road.z*6,t=C.roads[road.type-1],p=road.points;
      for(let i=1;
      i<p.length;
      i++){
        let a=p[i-1],b=p[i],len=Math.hypot(b.x-a.x,b.y-a.y);
        if(!len)continue;
        let dx=b.x-a.x,dy=b.y-a.y,proj=clamp(((old.x-a.x)*dx+(old.y-a.y)*dy)/(len*len),0,1);
        if(!near({
          x:a.x+dx*proj,y:a.y+dy*proj
        }))continue;
        let from=Math.max(0,Math.floor((proj*len-470)/10)*10),to=Math.min(len,proj*len+470);
        for(let j=from;
        j<to;
        j+=10){
          let k=Math.min(len,j+10),p1={
            x:a.x+dx*j/len,y:a.y+dy*j/len
          },p2={
            x:a.x+dx*k/len,y:a.y+dy*k/len
          };
          strip(p1,p2,t.width+1.6,z-.025,'#a9ab95');
          strip(p1,p2,t.width,z,road.type===1?'#b3a58a':'#626b66');
          if(t.backward&&Math.floor(j/10)%2===0)strip(p1,p2,.15,z+.02,'#e5e2c6');
          if(z>0){
            let off=t.width/2;
            for(let side of [-1,1]){
              let x1=p1.x-dy/len*off*side,y1=p1.y+dx/len*off*side,x2=p2.x-dy/len*off*side,y2=p2.y+dx/len*off*side;
              poly([[x1,y1,z],[x2,y2,z],[x2,y2,z+.8],[x1,y1,z+.8]],'#a9b2a4')
            }
          }
        }
      }
    }
 for(let b of state.buildings){
      if(!near(b))continue;
      let k=b.kind==='industry'?28:b.kind==='warehouse'?25:17;
      box(b.x,b.y,k,k*.83,0,4+(b.level||1)*3,shades[b.kind]||'#d4cfb0')
    }
 for(let a of state.vehicles){
      if(a.id===v.id||!near(a))continue;
      let l=a.kind==='bus'?11:a.kind==='truck'?9:4.7;
      box(a.x,a.y,l,a.kind==='car'?2:2.6,a.z*6+.15,a.kind==='car'?1.5:3.1,a.kind==='truck'?'#d8b778':a.kind==='bus'?'#3e8eac':['#e5e8da','#b16c57','#7793b2'][a.id%3],a.angle)
    }
 for(let a of state.trains||[]){
      if(near(a))box(a.x,a.y,38,3.2,a.z*6+.1,3.5,'#d8d7c0',a.angle)
    }
 for(let n of state.nodes){
      if(!near(n)||!n.signal)continue;
      box(n.x+4,n.y+4,.3,.3,n.z*6,4,'#35453b');
      box(n.x+4,n.y+4,.6,.5,n.z*6+3.5,.7,'#e5ba4e')
    }
 polys.sort((a,b)=>b.depth-a.depth);
    for(let p of polys){
      c.beginPath();
      p.pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
      c.closePath();
      c.fillStyle=p.color;
      c.fill();
      if(p.edge){
        c.strokeStyle=p.edge;
        c.stroke()
      }
    }
 // Dashboard and windshield frame are camera-space geometry.
 c.fillStyle='#1e2926';
    c.beginPath();
    c.moveTo(0,h);
    c.lineTo(0,h*.88);
    c.quadraticCurveTo(w*.5,h*.74,w,h*.88);
    c.lineTo(w,h);
    c.closePath();
    c.fill();
    c.strokeStyle='#17201f';
    c.lineWidth=Math.max(5,w*.022);
    c.beginPath();
    c.moveTo(0,0);
    c.lineTo(w*.08,h*.87);
    c.moveTo(w,0);
    c.lineTo(w*.92,h*.87);
    c.stroke();
    c.fillStyle='#e3e9ce';
    c.font='bold '+Math.max(18,h*.045)+'px system-ui';
    c.textAlign='center';
    c.fillText(Math.round(v.speed*3.6)+' '+(lang==='en'?'km/h':'км/ч'),w*.5,h*.94);
    c.font=Math.max(11,h*.024)+'px system-ui';
    c.fillText(lang==='en'?'LIVE VEHICLE · DRAG TO LOOK':'ВИД ИЗ МАШИНЫ · ПОТЯНИ ДЛЯ ОБЗОРА',w*.5,h*.98);
    return true
  }
}
