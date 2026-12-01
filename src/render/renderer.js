import {signalColor} from './signal-visuals.js';
import {ThreeWorld} from './three-world.js';
import {
  CONFIG as C
} from '../core/config.js';
import {
  World3D
} from './world3d.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export class Renderer {
 constructor(canvas,mini){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{
      alpha:true
    });
    this.world3d=null;
    this.tilt=.82;
    this.lightMode='day';this.graphicsQuality='balanced';this.lastFrame=null;
    this.use3D=true;
    try{
      try{this.world3d=new ThreeWorld(document.getElementById('world3d'));}
      catch(error){console.warn('Three.js unavailable, switching to legacy WebGL:',error.message);const previous=document.getElementById('world3d'),fresh=previous.cloneNode(false);previous.replaceWith(fresh);this.world3d=new World3D(fresh);}
    }catch(e){
      this.use3D=false;
      this.tilt=0;
      console.warn('2D fallback:',e.message)
    }this.mini=mini;
    this.mc=mini.getContext('2d');
    this.cam={
      x:C.width/2,y:C.height/2,zoom:.32,angle:0
    };
    this.w=1;
    this.h=1;
    this.dpr=1;
    this.heat=false;
    this.layer='all';
    this.debug=false;
    this.selected=null;
    this.hover=null;
    this.anchor=null;
    this.control=null;
    this.preview=null;
    this.lineStops=[];
    this.railStops=[];
    this.ghost=[];
    this.follow=null;
    this.state=null;
    this.oldPositions=new Map();
    this.received=0;
    this.tiles=new Map();
    this.miniCache=document.createElement('canvas');
    this.miniCache.width=200;
    this.miniCache.height=125;
    this.staticKey='';
    this.treeSeed=0;
    this.resize();
    this.fit();
    new ResizeObserver(()=>this.resize()).observe(canvas)
  }
 resize(){
    let r=this.canvas.getBoundingClientRect();
    this.w=Math.max(1,r.width);
    this.h=Math.max(1,r.height);
    this.dpr=Math.min(2,devicePixelRatio||1);
    this.canvas.width=Math.round(this.w*this.dpr);
    this.canvas.height=Math.round(this.h*this.dpr)
  }
 fit(){
    let b=this.state?.bounds||{
      width:C.width,height:C.height
    };
    this.cam.x=b.width/2;
    this.cam.y=b.height/2;
    this.cam.zoom=Math.min(this.w/b.width,this.h/(b.height*Math.cos(this.tilt)))*.86;
    this.cam.angle=0
  }
 focusTowns(){
    let ts=this.state?.towns||[];
    if(!ts.length)return;
    let minX=Math.min(...ts.map(t=>t.x))-260,maxX=Math.max(...ts.map(t=>t.x))+260,minY=Math.min(...ts.map(t=>t.y))-250,maxY=Math.max(...ts.map(t=>t.y))+250;
    this.cam.x=(minX+maxX)/2;
    this.cam.y=(minY+maxY)/2;
    this.cam.zoom=clamp(Math.min((this.w-100)/(maxX-minX),Math.max(200,this.h-270)/((maxY-minY)*Math.cos(this.tilt))),.08,1.5)
  }
 screen(p){
    let x=p.x-this.cam.x,y=p.y-this.cam.y,a=this.cam.angle,z=this.cam.zoom;
    return {
      x:this.w/2+(x*Math.cos(a)-y*Math.sin(a))*z,y:this.h/2+((x*Math.sin(a)+y*Math.cos(a))*Math.cos(this.tilt)-(p.elevation||0)*Math.sin(this.tilt))*z
    }
  }
 world(x,y){
    let a=-this.cam.angle,z=this.cam.zoom,dx=(x-this.w/2)/z,dy=(y-this.h/2)/z/Math.cos(this.tilt);
    return {
      x:this.cam.x+dx*Math.cos(a)-dy*Math.sin(a),y:this.cam.y+dx*Math.sin(a)+dy*Math.cos(a)
    }
  }
 pan(dx,dy){
    let a=-this.cam.angle,z=this.cam.zoom;
    dy/=Math.cos(this.tilt);
    this.cam.x-=(dx*Math.cos(a)-dy*Math.sin(a))/z;
    this.cam.y-=(dx*Math.sin(a)+dy*Math.cos(a))/z;
    this.follow=null
  }
 zoom(k,x=this.w/2,y=this.h/2){
    let a=this.world(x,y);
    this.cam.zoom=clamp(this.cam.zoom*k,.025,5);
    let b=this.world(x,y);
    this.cam.x+=a.x-b.x;
    this.cam.y+=a.y-b.y
  }
 center(p,z){
    this.cam.x=p.x;
    this.cam.y=p.y;
    if(z)this.cam.zoom=z;
    this.follow=null
  }
 setState(s){
    this.oldPositions=new Map([...(this.state?.vehicles||[]),...(this.state?.parkedCars||[])].map(v=>[v.id,v]));
    this.state=s;
    this.received=performance.now();
    let k=[s.revision,s.seed,s.bounds?.width,s.bounds?.height,this.layer].join(':');
    if(k!==this.staticKey){
      this.staticKey=k;
      this.drawStatic()
    }
  }
 visible(r){
    return this.layer==='all'||Number(this.layer)===r.z
  }
 path(ctx,points){
    if(!points?.length)return;
    ctx.beginPath();
    ctx.moveTo(points[0].x,points[0].y);
    for(let p of points.slice(1))ctx.lineTo(p.x,p.y)
  }
 stroke(ctx,points,color,width,dash=[]){
    this.path(ctx,points);
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.lineCap='round';
    ctx.lineJoin='round';
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([])
  }
 drawStatic(){
    this.tiles.clear();
    this.drawMiniStatic()
  }
 drawTile(tx,ty,size,res){
    let key=[tx,ty,size,res].join(':'),old=this.tiles.get(key);
    if(old){
      this.tiles.delete(key);
      this.tiles.set(key,old);
      return old
    }let s=this.state,b=s.world||{
      width:C.width,height:C.height
    },ox=tx*size,oy=ty*size,canvas=document.createElement('canvas');
    canvas.width=res;
    canvas.height=res;
    let c=canvas.getContext('2d');
    c.setTransform(res/size,0,0,res/size,-ox*res/size,-oy*res/size);
    c.fillStyle='#a5b487';
    c.fillRect(ox,oy,size,size);
    let seed=(s.seed^Math.imul(tx+1,73856093)^Math.imul(ty+1,19349663))>>>0;
    let rnd=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296
    };
 // Low contrast fields and vegetation are deterministic.
 for(let i=0;
    i<Math.min(150,size*size/50000);
    i++){
      let x=ox+rnd()*size,y=oy+rnd()*size,w=70+rnd()*230,h=45+rnd()*150;
      c.fillStyle=['#a0af7f','#aeba8f','#9ead7f','#a9b78a'][Math.floor(rnd()*4)];
      c.fillRect(x,y,w,h);
      c.strokeStyle='#94a47955';
      c.lineWidth=1;
      c.strokeRect(x,y,w,h)
    }
 c.strokeStyle='#71865f35';
    c.lineWidth=1;
    for(let x=Math.floor(ox/100)*100;
    x<ox+size;
    x+=100){
      c.beginPath();
      c.moveTo(x,oy);
      c.lineTo(x,oy+size);
      c.stroke()
    }for(let y=Math.floor(oy/100)*100;
    y<oy+size;
    y+=100){
      c.beginPath();
      c.moveTo(ox,y);
      c.lineTo(ox+size,y);
      c.stroke()
    }
 for(let t of s.terrain){
      if(t.kind==='river'){
        c.fillStyle='#7aacae';
        c.fillRect(t.x,t.y,t.w,t.h);
        c.fillStyle='#bad0c0';
        c.fillRect(t.x-4,t.y,4,t.h);
        c.fillRect(t.x+t.w,t.y,4,t.h);
        c.strokeStyle='#add5d1';
        c.lineWidth=1;
        for(let y=0;
        y<t.h;
        y+=37){
          c.beginPath();
          c.moveTo(t.x+8,y);
          c.lineTo(t.x+t.w-8,y+7);
          c.stroke()
        }
      }else{
        let water=t.kind==='lake';
        for(let i=0;
        i<5;
        i++){
          c.beginPath();
          c.ellipse(t.x,t.y,t.w/2*(1-i*.105),t.h/2*(1-i*.105),0,0,Math.PI*2);
          c.fillStyle=water?['#c3d4bd','#98bfba','#85b5b4','#80aeb0','#75a4ab'][i]:['#b7b693','#a9a989','#95997c','#858d76','#727d6c'][i];
          c.fill();
          if(!water){
            c.strokeStyle='#cad0ad77';
            c.stroke()
          }
        }
      }
    }
 for(let i=0;
    i<Math.min(450,size*size/7500);
    i++){
      let x=ox+rnd()*size,y=oy+rnd()*size,r=4+rnd()*8;
      if(s.towns.some(t=>dist(t,{
        x,y
      })<260)||s.terrain.some(t=>t.kind==='river'?x>=t.x-8&&x<=t.x+t.w+8:((x-t.x)/(t.w/2+8))**2+((y-t.y)/(t.h/2+8))**2<1))continue;
      c.beginPath();
      c.ellipse(x+2,y+3,r*.95,r*.8,0,0,Math.PI*2);
      c.fillStyle='#5c75563d';
      c.fill();
      c.beginPath();
      c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=['#708e64','#7d9a6b','#65865e'][Math.floor(rnd()*3)];
      c.fill();
      c.beginPath();
      c.arc(x-r*.25,y-r*.3,r*.5,0,Math.PI*2);
      c.fillStyle='#91a977';
      c.fill()
    }
 let tileVisible=p=>p.x>=ox-100&&p.x<=ox+size+100&&p.y>=oy-100&&p.y<=oy+size+100;
    let roads=s.roads.filter(r=>this.visible(r)&&Math.min(...r.points.map(p=>p.x))<=ox+size+100&&Math.max(...r.points.map(p=>p.x))>=ox-100&&Math.min(...r.points.map(p=>p.y))<=oy+size+100&&Math.max(...r.points.map(p=>p.y))>=oy-100).sort((a,b)=>a.z-b.z);
    for(let r of roads){
      let t=C.roads[r.type-1],w=t.width;
      let p=r.points;
      if(r.z>0||r.kind==='bridge'||r.kind==='elevated')this.stroke(c,p.map(p=>({
        x:p.x+8+r.z*3,y:p.y+10+r.z*3
      })),'#364d3b40',w+9);
      this.stroke(c,p,r.kind==='tunnel'||r.z<0?'#665d50':'#576154',w+4);
      this.stroke(c,p,r.type===1?'#c6bb9d':r.kind==='tunnel'||r.z<0?'#7f8075':'#727b75',w);
      if(r.z<0||r.kind==='tunnel'){
        this.stroke(c,p,'#ddd5ac',1.8,[5,8]);
        for(let end of [p[0],p.at(-1)]){
          c.fillStyle='#4b5147';
          c.fillRect(end.x-w/2,end.y-w/2,w,w);
          c.fillStyle='#252f2b';
          c.fillRect(end.x-w*.32,end.y-w*.32,w*.64,w*.64)
        }
      }else if(t.backward){
        this.stroke(c,p,t.divided?'#9cab83':'#dcd8be',t.divided?3:1.1,t.divided?[]:[9,9])
      }else{
        let p0=p[Math.floor(p.length/2)],p1=p[Math.min(p.length-1,Math.floor(p.length/2)+1)]||p[1];
        let a=Math.atan2(p1.y-p0.y,p1.x-p0.x);
        if(p.length===2){
          p0={
            x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2
          };
          a=Math.atan2(p[1].y-p[0].y,p[1].x-p[0].x)
        }c.save();
        c.translate(p0.x,p0.y);
        c.rotate(a);
        c.strokeStyle='#e7e1c6';
        c.lineWidth=1.6;
        c.beginPath();
        c.moveTo(-5,-3);
        c.lineTo(4,0);
        c.lineTo(-5,3);
        c.stroke();
        c.restore()
      }if(t.forward>1){
        for(let i=1;
        i<t.forward;
        i++){
          let shifted=p.map((p0,j)=>{
            let a=p[Math.max(0,j-1)],b=p[Math.min(p.length-1,j+1)],ang=Math.atan2(b.y-a.y,b.x-a.x),off=i*w/(t.forward+t.backward);
            return {
              x:p0.x-Math.sin(ang)*off,y:p0.y+Math.cos(ang)*off
            }
          });
          this.stroke(c,shifted,'#d9d7c19c',.75,[6,8]);
          if(t.backward)this.stroke(c,shifted.map((x,j)=>({
            x:2*p[j].x-x.x,y:2*p[j].y-x.y
          })),'#d9d7c19c',.75,[6,8])
        }
      }if(r.busLane)this.stroke(c,p,'#70a7a0aa',2,[5,5])
    }
 for(let t of s.transit?.tracks||[]){
      let a=s.transit.stations.find(p=>p.id===t.a),b=s.transit.stations.find(p=>p.id===t.b);
      if(!a||!b||!this.visible({
        z:t.kind==='metro'?-1:0
      }))continue;
      let col=t.kind==='metro'?'#577a89':'#625f51';
      this.stroke(c,[a,b],col,t.tracks===2?12:7);
      this.stroke(c,[a,b],'#bfbba6',t.tracks===2?7:3);
      this.stroke(c,[a,b],col,1.5,[2,5])
    }for(let p of s.transit?.stations||[]){
      if(!this.visible({
        z:p.kind==='metro'?-1:0
      }))continue;
      c.save();
      c.translate(p.x,p.y);
      c.rotate(p.angle);
      c.fillStyle=p.kind==='metro'?'#39758b':'#575f53';
      c.fillRect(-22,-8,44,16);
      c.fillStyle='#d4d9c7';
      c.fillRect(-21,-4,42,8);
      c.restore()
    }
 const colors={
      home:['#f2dfba','#a48768'],office:['#bccdc7','#728d89'],shop:['#e4b99a','#a78068'],industry:['#b3b8ad','#707a6e'],warehouse:['#ccd0b4','#959b80']
    };
 for(let b of s.buildings){
      if(!tileVisible(b))continue;
      let p=s.nodes.find(n=>n.id===b.node);
      if(!p)continue;
      let x=b.x,y=b.y,w=b.kind==='industry'?35:b.kind==='warehouse'?31:22,h=b.kind==='office'?29:20;
      this.stroke(c,[p,{
        x,y
      }],'#c6c5a2',5);
      c.fillStyle='#526c4d';
      c.fillRect(x-w/2-5,y-h/2-5,w+10,h+10);
      c.fillStyle='#50614655';
      c.fillRect(x-w/2+4,y-h/2+5,w,h);
      if(b.level>1){
        w+=b.level*2;
        h+=b.level*2
      }let colors2=colors[b.kind]||colors.home;
      c.fillStyle=colors2[1];
      c.fillRect(x-w/2,y-h/2,w,h);
      c.fillStyle=colors2[0];
      c.fillRect(x-w/2+1,y-h/2+1,w-2,h-4);
      c.fillStyle='#ffffff50';
      c.fillRect(x-w/2+3,y-h/2+3,w-6,2);
      c.fillStyle='#5f66565c';
      c.fillRect(x-w/2+4,y+h/2-7,w-8,3);
      if(b.kind==='home'){
        c.strokeStyle='#9b805c';
        c.lineWidth=1;
        c.beginPath();
        c.moveTo(x-w/2,y);
        c.lineTo(x+w/2,y);
        c.stroke()
      }if(b.kind==='industry'){
        c.fillStyle='#6d776d';
        c.fillRect(x+w/2-8,y-h/2-4,5,13)
      }
    }
 c.strokeStyle='#526b4a';
    c.lineWidth=4;
    c.strokeRect(0,0,b.width,b.height);
 if(s.mode==='campaign'&&s.bounds&&(s.bounds.width<b.width||s.bounds.height<b.height)){
      c.fillStyle='#30433470';
      c.fillRect(s.bounds.width,0,b.width-s.bounds.width,b.height);
      c.fillRect(0,s.bounds.height,s.bounds.width,b.height-s.bounds.height);
      c.strokeStyle='#e4e5b5';
      c.lineWidth=4;
      c.setLineDash([20,12]);
      c.strokeRect(0,0,s.bounds.width,s.bounds.height);
      c.setLineDash([])
    }
 this.tiles.set(key,canvas);
    while(this.tiles.size>64)this.tiles.delete(this.tiles.keys().next().value);
    return canvas
  }
 drawTiles(c){
    let s=this.state,b=s.world||{
      width:C.width,height:C.height
    },z=this.cam.zoom,size=z<.08?3000:z<.2?1500:750,res=z<.08?256:z<.2?384:768,pts=[[0,0],[this.w,0],[this.w,this.h],[0,this.h]].map(([x,y])=>this.world(x,y)),minX=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.x))/size)),maxX=Math.min(Math.ceil(b.width/size)-1,Math.floor(Math.max(...pts.map(p=>p.x))/size)),minY=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.y))/size)),maxY=Math.min(Math.ceil(b.height/size)-1,Math.floor(Math.max(...pts.map(p=>p.y))/size));
    c.save();
    c.beginPath();
    c.rect(0,0,b.width,b.height);
    c.clip();
    for(let y=minY;
    y<=maxY;
    y++)for(let x=minX;
    x<=maxX;
    x++)c.drawImage(this.drawTile(x,y,size,res),x*size,y*size,size,size);
    c.restore()
  }
 drawMiniStatic(){
    let s=this.state;
    if(!s)return;
    let c=this.miniCache.getContext('2d'),b=s.bounds||{
      width:C.width,height:C.height
    },k=Math.min(200/b.width,125/b.height),ox=(200-b.width*k)/2,oy=(125-b.height*k)/2;
    c.setTransform(1,0,0,1,0,0);
    c.fillStyle='#60785b';
    c.fillRect(0,0,200,125);
    c.setTransform(k,0,0,k,ox,oy);
    c.fillStyle='#a5b487';
    c.fillRect(0,0,b.width,b.height);
    c.save();
    c.beginPath();
    c.rect(0,0,b.width,b.height);
    c.clip();
    for(let t of s.terrain){
      c.fillStyle=t.kind==='mountain'?'#858d76':'#7aacae';
      if(t.kind==='river')c.fillRect(t.x,t.y,t.w,t.h);
      else{
        c.beginPath();
        c.ellipse(t.x,t.y,t.w/2,t.h/2,0,0,Math.PI*2);
        c.fill()
      }
    }for(let r of s.roads)this.stroke(c,r.points,'#465e4e',Math.max(1/k,C.roads[r.type-1].width));
    for(let t of s.towns){
      c.fillStyle=t.connected?'#e5f0bc':'#e89e75';
      c.beginPath();
      c.arc(t.x,t.y,2/k,0,Math.PI*2);
      c.fill()
    }c.restore();
    c.setTransform(1,0,0,1,0,0)
  }
 hit(p,mode='info'){
    let s=this.state;
    if(!s)return null;
    let tolerance=Math.max(8,11/this.cam.zoom);
    if(mode==='station'||mode==='rail'){
      return (s.transit?.stations||[]).reduce((best,n)=>dist(n,p)<(best?.d??Math.max(22,tolerance))?{
        id:n.id,d:dist(n,p),kind:'station'
      }:best,null)
    }
 if(mode==='info'){
      let v=[...s.vehicles,...(s.parkedCars||[])].reduce((best,v)=>dist(v,p)<(best?.d??Math.min(17,tolerance))?{
        id:v.id,d:dist(v,p),kind:'vehicle'
      }:best,null);
      if(v)return v;
      let b=s.buildings.reduce((best,b)=>dist(b,p)<(best?.d??Math.max(22,tolerance))?{
        id:b.id,d:dist(b,p),kind:'building'
      }:best,null);
      if(b)return b
    }if(mode==='info'||mode==='node'||mode==='bus'){
      let n=s.nodes.reduce((best,n)=>this.visible(n)&&dist(n,p)<(best?.d??tolerance)?{
        id:n.id,d:dist(n,p),kind:'node'
      }:best,null);
      if(n)return n;
      if(mode!=='info')return null
    }let best=null;
    for(let r of s.roads){
      if(!this.visible(r))continue;
      for(let i=1;
      i<r.points.length;
      i++){
        let a=r.points[i-1],b=r.points[i],dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/Math.max(1,dx*dx+dy*dy),0,1),d=dist(p,{
          x:a.x+dx*t,y:a.y+dy*t
        });
        if(d<(best?.d??Math.max(tolerance,C.roads[r.type-1].width/2+3)))best={
          kind:'road',id:r.id,d,end:dist(p,r.points[0])<dist(p,r.points.at(-1))?'a':'b'
        }
      }
    }return best
  }
 draw(now){
    let c=this.ctx,s=this.state,z=this.cam.zoom;
    const dt=Math.min(.1,Math.max(0,(now-(this.lastFrame??now-16))/1000));this.lastFrame=now;
    if(s&&this.follow){
      let v=[...s.vehicles,...(s.parkedCars||[])].find(v=>v.id===this.follow);
      if(v){
        const k=1-Math.exp(-8*dt);
        this.cam.x+=(v.x-this.cam.x)*k;
        this.cam.y+=(v.y-this.cam.y)*k
      }else this.follow=null
    }c.setTransform(this.dpr,0,0,this.dpr,0,0);
    c.clearRect(0,0,this.w,this.h);
    if(!s)return;
    let active3D=this.use3D&&this.world3d&&!this.world3d.lost;
    if(active3D){
      try{
        active3D=this.world3d.draw(s,this,now)
      }catch(e){
        console.warn('3D render fallback',e);
        active3D=false;
        this.use3D=false;
        this.tilt=0
      }
    }if(!active3D){
      if(this.world3d?.lost)this.tilt=0;
      c.fillStyle='#788e6c';
      c.fillRect(0,0,this.w,this.h)
    }c.save();
    c.translate(this.w/2,this.h/2);
    c.scale(1,Math.cos(this.tilt));
    c.rotate(this.cam.angle);
    c.scale(z,z);
    c.translate(-this.cam.x,-this.cam.y);
    if(!active3D)this.drawTiles(c);
 if(this.heat){
      for(let r of s.roads){
        if(!this.visible(r))continue;
        let speed=r.load.n?r.load.speed/r.load.n/(C.roads[r.type-1].speed/3.6):1;
        let col=speed<.25?'#da5249ba':speed<.6?'#f0b454b0':'#6ca36faa';
        this.stroke(c,r.points,col,C.roads[r.type-1].width+4)
      }
    }
 for(let d of s.districts||[]){
      c.fillStyle='#ac86652b';
      c.strokeStyle='#99654d';
      c.lineWidth=1.5/z;
      c.setLineDash([5/z,4/z]);
      c.beginPath();
      c.ellipse(d.x,d.y,d.w/2,d.h/2,0,0,Math.PI*2);
      c.fill();
      c.stroke();
      c.setLineDash([]);
      for(let road of s.roads){
        for(let i=1;
        i<road.points.length;
        i++){
          let a=road.points[i-1],b=road.points[i],inside=p=>((p.x-d.x)/(d.w/2))**2+((p.y-d.y)/(d.h/2))**2<=1;
          if(inside(a)!==inside(b)){
            let lo=0,hi=1;
            for(let j=0;
            j<10;
            j++){
              let k=(lo+hi)/2,p={
                x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k
              };
              if(inside(p)===inside(a))lo=k;
              else hi=k
            }let p={
              x:a.x+(b.x-a.x)*lo,y:a.y+(b.y-a.y)*lo
            };
            c.fillStyle='#f0e8d0';
            c.beginPath();
            c.arc(p.x,p.y,5/z,0,Math.PI*2);
            c.fill();
            c.strokeStyle='#bf5346';
            c.lineWidth=2/z;
            c.stroke();
            c.beginPath();
            c.moveTo(p.x-3/z,p.y+3/z);
            c.lineTo(p.x+3/z,p.y-3/z);
            c.stroke()
          }
        }
      }
    }
 for(let l of s.lines){
      let stops=l.stops.map(id=>(l.kind==='bus'||!l.kind?s.nodes:s.transit?.stations||[]).find(n=>n.id===id)).filter(Boolean);
      if(stops.length){
        this.stroke(c,[...stops,stops[0]],'#339db6a5',2/z,[6/z,5/z]);
        for(let p of stops){
          c.fillStyle='#2186ab';
          c.beginPath();
          c.arc(p.x,p.y,5/z,0,Math.PI*2);
          c.fill()
        }
      }
    }
 // Route overlay uses the real ordered lane route; direction is respected.
    if(this.selected?.kind==='vehicle'){
      const v=s.vehicles.find(v=>v.id===this.selected.id);
      if(v?.parking){for(const piece of v.parking.pieces){this.stroke(c,piece.points,'#123c4dc0',5/z);this.stroke(c,piece.points,'#edcb78',2.5/z,[6/z,4/z]);}}
      if(v?.path){
        const roads=new Map(s.roads.map(r=>[r.id,r]));
        for(const k of v.path.slice(v.index||0)){
          const [id,d]=k.split(':').map(Number),r=roads.get(id);
          if(!r||!this.visible(r))continue;
          const ps=d===1?r.points:r.points.slice().reverse();
          this.stroke(c,ps,'#123c4dc0',7/z);
          this.stroke(c,ps,'#87f8ff',3/z,[9/z,4/z]);
        }
      }
    }
    let ratio=clamp((now-this.received)/100,0,1);
    for(let v of [...s.vehicles,...(s.parkedCars||[]),...(s.parkedBuses||[])]){
      if(active3D&&!(this.selected?.kind==='vehicle'&&v.id===this.selected.id))continue;
      if(!this.visible(v))continue;
      let old=this.oldPositions.get(v.id);
      let x=old&&Math.hypot(v.x-old.x,v.y-old.y)<45?old.x+(v.x-old.x)*ratio:v.x,y=old&&Math.hypot(v.x-old.x,v.y-old.y)<45?old.y+(v.y-old.y)*ratio:v.y;
      let sp=this.screen({
        x,y
      });
      if(sp.x<-30||sp.y<-30||sp.x>this.w+30||sp.y>this.h+30)continue;
      let w=v.kind==='truck'?11:v.kind==='bus'?13:6.4,h=v.kind==='car'?3.2:4.2;
      c.save();
      c.translate(x,y);
      c.rotate(v.angle);
      c.fillStyle='#263d2a88';
      c.fillRect(-w/2+.8,-h/2+.8,w,h);
      c.fillStyle=v.kind==='truck'?'#e6ca82':v.kind==='bus'?'#3c8cb0':['#e9ece1','#c36d56','#708fba','#d5d6bb','#4d666a'][v.id%5];
      c.fillRect(-w/2,-h/2,w,h);
      c.fillStyle='#2f434b';
      c.fillRect(w/2-2,-h/2+.5,1.3,h-1);
      if(v.id===this.selected?.id&&this.selected.kind==='vehicle'){
        c.strokeStyle='#fff8c5';
        c.lineWidth=1/z;
        c.strokeRect(-w/2-2,-h/2-2,w+4,h+4)
      }c.restore()
    }
 for(let t of s.trains||[]){
      if(active3D)continue;
      if(!this.visible(t))continue;
      c.save();
      c.translate(t.x,t.y);
      c.rotate(t.angle);
      c.fillStyle=t.kind==='freight'?'#ae8951':t.kind==='metro'?'#529fbc':'#e4e2cc';
      for(let i=0;
      i<3;
      i++){
        c.fillRect(-19+i*13,-3.8,12,7.6);
        c.fillStyle='#31483f';
        c.fillRect(-17+i*13,-2,2,4);
        c.fillStyle=t.kind==='freight'?'#ae8951':t.kind==='metro'?'#529fbc':'#e4e2cc'
      }c.restore()
    }for(let p of this.railStops){
      let a=s.transit?.stations.find(n=>n.id===p);
      if(a){
        c.fillStyle='#80e3e3';
        c.beginPath();
        c.arc(a.x,a.y,6/z,0,Math.PI*2);
        c.fill()
      }
    }for(let p of this.ghost||[])this.stroke(c,p.points,p.z?'#ecf5a0bb':'#d0e5e0bb',8);
 for(let p of s.crossingList||[]){
      if(!this.visible({
        z:0
      }))continue;
      c.strokeStyle=p.closed?'#c64d44':'#e3e6ca';
      c.lineWidth=2/z;
      c.beginPath();
      c.moveTo(p.x-5/z,p.y-5/z);
      c.lineTo(p.x+5/z,p.y+5/z);
      c.stroke();
      c.beginPath();
      c.moveTo(p.x-5/z,p.y+5/z);
      c.lineTo(p.x+5/z,p.y-5/z);
      c.stroke()
    }
 for(let n of s.nodes){
      if(!this.visible(n))continue;
      if(n.signal){
        for(let r of s.roads.filter(r=>r.a===n.id||r.b===n.id)){
          let p=r.a===n.id?r.points[1]:r.points.at(-2),a=Math.atan2(p.y-n.y,p.x-n.x),x=n.x+Math.cos(a)*12,y=n.y+Math.sin(a)*12;
          c.fillStyle='#263b34';
          c.beginPath();
          c.arc(x,y,4/z,0,Math.PI*2);
          c.fill();
          c.fillStyle={yellow:'#f1c24b',green:'#b7e57b',red:'#e36a55'}[signalColor(n.signal,r.id,s.time)];
          c.beginPath();
          c.arc(x,y,2/z,0,Math.PI*2);
          c.fill()
        }
      }if(this.debug||this.anchor||this.lineStops.length){
        c.fillStyle='#f5f3d5';
        c.beginPath();
        c.arc(n.x,n.y,2.2/z,0,Math.PI*2);
        c.fill()
      }
    }
 if(this.selected||this.hover){
      let h=this.selected||this.hover;
      if(h.kind==='road'){
        let r=s.roads.find(r=>r.id===h.id);
        if(r)this.stroke(c,r.points,'#f4f3b5aa',C.roads[r.type-1].width+3)
      }else if(h.kind==='node'||h.kind==='building'){
        let p=(h.kind==='node'?s.nodes:s.buildings).find(n=>n.id===h.id);
        if(p){
          c.strokeStyle='#f8f3bf';
          c.lineWidth=2/z;
          c.beginPath();
          c.arc(p.x,p.y,13/z,0,Math.PI*2);
          c.stroke()
        }
      }
    }
 for(let b of s.buildings){
      if(!b.queue&&!b.unreachable)continue;
      if(b.overloadStatus?.active||b.unreachable){
        c.fillStyle=b.overloadStatus?.active?'#bd5147':'#bf8b49';
        c.beginPath();
        c.arc(b.x,b.y-15,6/z,0,Math.PI*2);
        c.fill();
        c.fillStyle='#fff';
        c.font='bold '+9/z+'px system-ui';
        c.textAlign='center';
        c.fillText(b.overloadStatus?.active?'!':'?',b.x,b.y-15+3/z)
      }
    }
 for(let id of this.lineStops){
      let p=s.nodes.find(n=>n.id===id);
      if(p){
        c.fillStyle='#58d7f1';
        c.beginPath();
        c.arc(p.x,p.y,7/z,0,Math.PI*2);
        c.fill();
        c.fillStyle='#183c43';
        c.font='bold '+10/z+'px system-ui';
        c.textAlign='center';
        c.fillText(this.lineStops.indexOf(id)+1,p.x,p.y+3/z)
      }
    }
 if(this.anchor&&this.pointer){
      let a=this.preview?.a||this.anchor,b=this.preview?.b||this.pointer;
      let pts=[a,b];
      if(this.control){
        pts=Array.from({
          length:25
        },(_,i)=>{
          let t=i/24,u=1-t;
          return {
            x:u*u*a.x+2*u*t*this.control.x+t*t*b.x,y:u*u*a.y+2*u*t*this.control.y+t*t*b.y
          }
        })
      }this.stroke(c,pts,this.preview?.ok===false?'#c84b47cc':'#e9f6b0cc',Math.max(6,this.roadWidth||12));
      this.stroke(c,pts,'#334a42aa',1.1/z,[5/z,5/z]);
      for(let p of [a,b]){
        c.fillStyle='#f5f3c7';
        c.beginPath();
        c.arc(p.x,p.y,5/z,0,Math.PI*2);
        c.fill()
      }
    }
 c.restore();
 // Labels remain horizontal at all rotations.
 for(const p of s.recoveries||[]){const q=this.screen(p);c.fillStyle='#58d7f1';c.beginPath();c.arc(q.x,q.y,4,0,Math.PI*2);c.fill();c.font='10px system-ui';c.textAlign='center';c.fillText('Возврат',q.x,q.y-8);}
 for(let t of s.towns){
      let p=this.screen({
        x:t.x,y:t.y-160,elevation:8
      });
      if(p.x<-150||p.x>this.w+150||p.y<-60||p.y>this.h+60)continue;
      c.font='bold 13px system-ui';
      let name=t.name.toUpperCase(),w=c.measureText(name).width+25;
      c.fillStyle='#18242eec';
      c.beginPath();
      c.roundRect(p.x-w/2,p.y-12,w,23,5);
      c.fill();
      c.fillStyle=t.connected?'#d4e9a0':'#ffc499';
      c.textAlign='center';
      c.fillText(name,p.x,p.y+4);
      if(!t.connected&&s.mode==='campaign'){
        c.font='11px system-ui';
        c.fillStyle='#603e2de8';
        c.fillRect(p.x-25,p.y+12,50,17);
        c.fillStyle='#ffdda9';
        let n=Math.ceil(Math.max(0,t.remaining));
        c.fillText(Math.floor(n/60)+':'+String(n%60).padStart(2,'0'),p.x,p.y+24)
      }
    }
 if(this.anchor&&this.pointer&&this.preview){
      let p=this.screen(this.pointer),text=this.preview.ok?Math.round(this.preview.cost).toLocaleString('ru-RU')+' ¤ · '+Math.round(this.preview.len)+' м':this.preview.error;
      c.font='12px system-ui';
      let w=c.measureText(text).width+16;
      c.fillStyle='#21382de8';
      c.fillRect(clamp(p.x+12,0,this.w-w),clamp(p.y+12,0,this.h-23),w,23);
      c.fillStyle=this.preview.ok?'#e6f2bf':'#ffb499';
      c.textAlign='left';
      c.fillText(text,clamp(p.x+12,0,this.w-w)+8,clamp(p.y+12,0,this.h-23)+15)
    }
  }
 drawMini(){
    let c=this.mc,s=this.state;
    if(!s)return;
    let w=this.mini.width,h=this.mini.height,b=s.bounds||{
      width:C.width,height:C.height
    },k=Math.min(w/b.width,h/b.height),ox=(w-b.width*k)/2,oy=(h-b.height*k)/2;
    c.drawImage(this.miniCache,0,0,w,h);
    c.strokeStyle='#f6f4d0';
    c.lineWidth=1.2;
    c.beginPath();
    let pts=[[0,0],[this.w,0],[this.w,this.h],[0,this.h]].map(([x,y])=>this.world(x,y));
    pts.forEach((p,i)=>i?c.lineTo(ox+p.x*k,oy+p.y*k):c.moveTo(ox+p.x*k,oy+p.y*k));
    c.closePath();
    c.stroke()
  }
 miniClick(e){
    let r=this.mini.getBoundingClientRect(),w=this.mini.width,h=this.mini.height,b=this.state?.bounds||{
      width:C.width,height:C.height
    },k=Math.min(w/b.width,h/b.height),ox=(w-b.width*k)/2,oy=(h-b.height*k)/2;
    this.center({
      x:((e.clientX-r.left)*w/r.width-ox)/k,y:((e.clientY-r.top)*h/r.height-oy)/k
    })
  }
}
