import {partitionTriangles} from './mesh-chunks.js';
import {applyLight,terrainMaterial,roadMaterial,contactTexture} from './art-direction.js';
import {parkingRequirements,renderParking,renderNeighborhoods} from './city-details.js';
import {signalColor} from './signal-visuals.js';
import {waterMaterial,makeWater} from './water.js';
import {renderRoads} from './road-surfaces.js';
import * as T from '../../vendor/three/three.module.min.js';
import {CONFIG as C} from '../core/config.js';
import {Mesh,terrainMesh,roadMesh,buildingMesh,railMesh,vehicleMesh,roadElevation} from './world3d.js';
import {loadModels,Instances,MODEL_NAMES} from './model-library.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const colors=['#ffffff','#ffd8c5','#c9e3ff','#fff2ba','#dbdfdd','#e1d4ff','#d3f3dd'].map(c=>new T.Color(c));
const HOUSES=['house-a','house-b','house-c','house-d','house-e','house-f'];
const OFFICES=['office','office-b'],SHOPS=['shop','shop-b'];
const variant=(names,id)=>names[((Math.imul(id,2654435761)>>>0)%names.length)];
const VEHICLE_NAMES=['car','suv','truck','bus','train','metro','freight'];
function meshGeometry(data){
  const n=data.length/6,positions=new Float32Array(n*3),colors=new Float32Array(n*3);
  const color=new T.Color();
  for(let i=0;i<n;i++){
    const k=i*6,j=i*3;positions[j]=data[k];positions[j+1]=data[k+2];positions[j+2]=data[k+1];
    color.setRGB(data[k+3],data[k+4],data[k+5],T.SRGBColorSpace);
    colors[j]=color.r;colors[j+1]=color.g;colors[j+2]=color.b;
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));
  g.setAttribute('color',new T.BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingSphere();return g;
}
const batch=(scene,material)=>{
  const m=new T.Mesh(new T.BufferGeometry(),material);m.receiveShadow=true;scene.add(m);return m;
};
function replace(mesh,m){mesh.geometry.dispose();mesh.geometry=meshGeometry(m.a);}
function replaceChunks(group,data,material,size=1200){
  for(const m of [...group.children]){group.remove(m);m.geometry.dispose();}
  for(const values of partitionTriangles(data,size).values()){
    const m=new T.Mesh(meshGeometry(values),material);m.receiveShadow=true;group.add(m);
  }
}
export class ThreeWorld{
  constructor(canvas){
    this.canvas=canvas;this.lost=false;this.ready=false;this.error=null;this.key='';this.kind='three';
    this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
    const gl=this.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
    this.software=/swiftshader|llvmpipe|software/i.test(rendererName||'');
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.renderer.setClearColor('#9aaf8c');
    this.scene=new T.Scene();this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,16000);
    this.ambient=new T.HemisphereLight(0xf2f7ff,0x819068,1.5);this.scene.add(this.ambient);
    this.sun=new T.DirectionalLight(0xffefd8,1.7);this.sun.castShadow=true;
    this.sun.shadow.mapSize.set(1024,1024);this.sun.shadow.bias=-.00025;this.sun.shadow.normalBias=.5;
    this.sun.shadow.radius=3;this.scene.add(this.sun,this.sun.target);
    this.mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    this.terrainDetail={value:0};this.terrainMat=terrainMaterial(this.terrainDetail);
    this.roadMat=roadMaterial(this.terrainDetail);this.terrain=new T.Group();this.infrastructure=new T.Group();this.roadSurfaces=new T.Group();this.scene.add(this.terrain,this.infrastructure,this.roadSurfaces);this.terrainKey='';
    this.contactMap=contactTexture();this.contactMesh=null;this.lightMode='day';
    this.legacyCars=batch(this.scene,this.mat);
    this.parking=batch(this.scene,this.mat);this.parkingKey='';this.parkingCounts=new Map();this.signalSpecs=[];this.signalMeshes=new Map();
    const lampShape=new T.SphereGeometry(.30,8,5);
    for(const [name,color] of Object.entries({red:0xff4545,yellow:0xffcf46,green:0x68f29b,off:0x313b39})){
      const lamp=new T.InstancedMesh(lampShape,new T.MeshBasicMaterial({color}),4096);lamp.count=0;lamp.frustumCulled=false;this.scene.add(lamp);this.signalMeshes.set(name,lamp);
    }
    this.waterMaterial=waterMaterial();this.water=null;
    this.transform=new T.Object3D();
    this.staticInstances=new Map();this.vehicles=new Map();
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();this.lost=true;});
    canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;this.key='';});
    loadModels().then(library=>{
      this.library=library;
      const c=document.createElement('canvas');c.width=32;c.height=64;const ctx=c.getContext('2d');
      ctx.fillStyle='#eeeeee';ctx.beginPath();ctx.roundRect(3,2,26,60,7);ctx.fill();ctx.fillStyle='#71818a';ctx.fillRect(7,13,18,9);ctx.fillRect(7,43,18,8);
      const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
      const shape=new T.PlaneGeometry(1,1);shape.rotateX(-Math.PI/2);
      library.set('vehicle-lod',[{geometry:shape,material:new T.MeshBasicMaterial({map:texture,alphaTest:.45,side:T.DoubleSide})}]);
      for(const name of [...VEHICLE_NAMES,'vehicle-lod'])this.vehicles.set(name,new Instances(this.scene,library,name,8192,name!=='vehicle-lod'));
      this.ready=true;this.key='';
    }).catch(error=>{this.error=String(error);console.error('Three.js local model loading failed:',error);});
  }
  instance(b,x,y,z,angle,w,h,l,tint=null){
    this.transform.position.set(x,z,y);this.transform.rotation.set(0,angle,0);this.transform.scale.set(w,h,l);
    this.transform.updateMatrix();b.add(this.transform.matrix,tint);
  }
  update(s,layer){
    const key=[s.revision,s.seed,s.world?.width,s.world?.height,layer,this.ready].join(':');
    if(this.key===key)return;
    this.key=key;
    for(const b of this.staticInstances.values())b.dispose();this.staticInstances.clear();
    if(this.contactMesh){this.scene.remove(this.contactMesh);this.contactMesh.geometry.dispose();this.contactMesh.material.dispose();this.contactMesh.dispose();this.contactMesh=null;}
    const trees=[],m=new Mesh(),visible=p=>layer==='all'||Number(layer)===p.z;
    const landKey=[s.seed,s.world?.width,s.world?.height,JSON.stringify(s.terrain),this.ready].join(':');
    if(this.terrainKey!==landKey||!this.ready){
      const terrain=new Mesh();
      terrainMesh(s,terrain,this.ready?()=>{}:null,{trees:!this.ready});
      replaceChunks(this.terrain,terrain.a,this.terrainMat);
      if(this.water){this.scene.remove(this.water);for(const m of this.water.children)m.geometry.dispose();}
      this.water=makeWater(s,this.waterMaterial);this.scene.add(this.water);
      this.terrainKey=landKey;
    }
    if(this.ready)terrainMesh(s,new Mesh(),t=>trees.push(t),{ground:false});
    const details={props:[],signals:[]},roadsMesh=new Mesh();renderRoads(s,roadsMesh,visible,details);replaceChunks(this.roadSurfaces,roadsMesh.a,this.roadMat);this.signalSpecs=details.signals;
    buildingMesh(s,m,this.ready);railMesh(s,m,visible);
    const neighborhoods=this.ready?renderNeighborhoods(s,m):{props:[],plots:0};
    this.neighborhoodPlots=neighborhoods.plots;this.neighborhoodProps=neighborhoods.props.length;
    this.parkingKey='';this.signalKey='';
    replaceChunks(this.infrastructure,m.a,this.mat);
    if(!this.ready)return;
    // Cheap ground contact for buildings, even when the hardware shadow pass is disabled.
    const shadowGeom=new T.PlaneGeometry(1,1);shadowGeom.rotateX(-Math.PI/2);
    const shadowMat=new T.MeshBasicMaterial({map:this.contactMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const contacts=new T.InstancedMesh(shadowGeom,shadowMat,Math.max(1,s.buildings.length));contacts.count=0;contacts.frustumCulled=false;
    for(const b of s.buildings){
      this.transform.position.set(b.x+2,.218,b.y+2);this.transform.rotation.set(0,0,0);
      const span=['industry','warehouse'].includes(b.kind)?53:40;this.transform.scale.set(span,1,span);this.transform.updateMatrix();contacts.setMatrixAt(contacts.count++,this.transform.matrix);
    }
    contacts.instanceMatrix.needsUpdate=true;this.scene.add(contacts);this.contactMesh=contacts;
    const nodes=new Map(s.nodes.map(n=>[n.id,n]));
    const groups=new Map();
    const add=(name,p)=>{const key=name+':'+Math.floor(p.x/1000)+':'+Math.floor(p.y/1000);if(!groups.has(key))groups.set(key,{name,items:[]});groups.get(key).items.push(p);};
    const foliage=['#e0e7b5','#b9c58d','#d7ce92','#a3b78e'].map(c=>new T.Color(c));
    for(const t of trees)add(t.variant,{x:t.x,y:t.y,z:t.z,angle:t.angle,w:t.r*2,h:t.h,l:t.r*2,tint:foliage[Math.min(3,Math.floor(t.tint*4))]});
    for(const b of s.buildings){
      const n=nodes.get(b.node);if(!n)continue;
      const name=b.kind==='home'?variant(HOUSES,b.id):b.kind==='office'?variant(OFFICES,b.id):b.kind==='shop'?variant(SHOPS,b.id):b.kind;
      if(!this.library.has(name))continue;
      const industrial=['industry','warehouse'].includes(b.kind),office=b.kind==='office',level=b.level||1;
      const w=industrial?34:office?26:23,l=industrial?24:office?21:18,h=office?12+level*5:industrial?7+level*2:8+level*2;
      const angle=Math.PI/2-Math.atan2(n.y-b.y,n.x-b.x);
      const tint=new T.Color(['#ffffff','#f5eee0','#e9f0e7','#f0e9e2','#e9edf2'][b.id%5]);
      add(name,{x:b.x,y:b.y,z:.2,angle,w,h,l,tint});
    }
    for(const p of [...details.props,...neighborhoods.props])add(p.name,p);
    for(const [key,{name,items}] of groups){
      const b=new Instances(this.scene,this.library,name,Math.max(1,items.length),true,true);this.staticInstances.set(key,b);
      for(const p of items)this.instance(b,p.x,p.y,p.z,p.angle,p.w,p.h,p.l,p.tint||null);
      b.end();
    }
  }
  updateParking(s){
    const mapId=[s.seed,s.mode,s.world?.width,s.world?.height].join(':');
    if(this.parkingMap!==mapId||s.time<(this.parkingTime??0)){this.parkingCounts=new Map();this.parkingKey='';}
    this.parkingMap=mapId;this.parkingTime=s.time;
    const counts=parkingRequirements(s,this.parkingCounts);
    const key=[s.revision,this.ready,...counts.entries()].join(':');
    if(key===this.parkingKey)return;
    this.parkingCounts=counts;this.parkingKey=key;
    const m=new Mesh();this.parkingBays=renderParking(s,m,counts);replace(this.parking,m);
  }
  updateSignals(s,zoom){
    const nodes=new Map(s.nodes.map(n=>[n.id,n]));
    const visible=zoom>.52;
    const states=this.signalSpecs.map(p=>signalColor(nodes.get(p.node)?.signal,p.road,s.time));
    const key=[this.key,visible,...states].join(':');
    if(key===this.signalKey)return;
    this.signalKey=key;
    const used=new Map([...this.signalMeshes.keys()].map(k=>[k,0]));
    if(visible)for(let i=0;i<this.signalSpecs.length;i++){
      const p=this.signalSpecs[i];
      for(const [j,color] of ['green','yellow','red'].entries()){
        const name=color===states[i]?color:'off',mesh=this.signalMeshes.get(name),index=used.get(name);
        if(index>=mesh.instanceMatrix.count)continue;
        // Spheres sit outside the housing in each of four directions; visible at every camera rotation.
        for(const [dx,dz] of [[.48,0],[-.48,0],[0,.48],[0,-.48]]){
          const k=used.get(name);if(k>=mesh.instanceMatrix.count)break;
          this.transform.position.set(p.x+dx,p.z+j*.55,p.y+dz);
          this.transform.rotation.set(0,0,0);this.transform.scale.set(1,1,1);this.transform.updateMatrix();
          mesh.setMatrixAt(k,this.transform.matrix);used.set(name,k+1);
        }
      }
    }
    for(const [name,m] of this.signalMeshes){m.count=used.get(name);m.instanceMatrix.needsUpdate=true;}
  }
  draw(s,R,now){
    if(this.lost)return false;
    const {w,h}=R,dpr=this.software?Math.min(.55,R.dpr):Math.min(R.graphicsQuality==='low'?.8:R.graphicsQuality==='high'?2:1.5,R.dpr),zoom=R.cam.zoom;
    // Software rasterizers are a fallback, not a hardware benchmark. Avoid flooding their compositor.
    if(this.software&&this.lastDraw!==undefined&&performance.now()-this.lastDraw<150&&this.ready)return true;
    this.lastDraw=performance.now();
    if(this.w!==w||this.h!==h||this.dpr!==dpr){this.w=w;this.h=h;this.dpr=dpr;this.renderer.setPixelRatio(dpr);this.renderer.setSize(w,h,false);}
    this.update(s,R.layer);
    this.updateParking(s);this.parking.visible=R.layer==='all'||Number(R.layer)===0;
    this.updateSignals(s,zoom);
    const a=R.cam.angle,tilt=R.tilt,si=Math.sin(tilt),co=Math.cos(tilt),sa=Math.sin(a),ca=Math.cos(a),camera=this.camera;
    camera.left=-w/(2*zoom);camera.right=-camera.left;camera.top=h/(2*zoom);camera.bottom=-camera.top;
    camera.position.set(R.cam.x+sa*si*6000,co*6000,R.cam.y+ca*si*6000);
    camera.up.set(-sa*co,si,-ca*co);camera.lookAt(R.cam.x,0,R.cam.y);camera.updateProjectionMatrix();
    // Local soft shadows only at useful detail distances. Far overview uses the ambient pass.
    const quality=R.graphicsQuality||'balanced';this.detailQuality=quality;
    const shadow=zoom>(quality==='high'?.56:.85)&&quality!=='low'&&!this.software;
    this.renderer.shadowMap.enabled=shadow;
    this.sun.castShadow=shadow;
    const shadowSize=quality==='high'?2048:1024;
    if(shadow&&this.sun.shadow.mapSize.x!==shadowSize){this.sun.shadow.map?.dispose();this.sun.shadow.map=null;this.sun.shadow.mapSize.set(shadowSize,shadowSize);}
    this.lightMode=R.lightMode||'day';
    this.currentLight=applyLight(this,this.lightMode,s.time,R.cam,zoom);
    if(this.contactMesh)this.contactMesh.visible=zoom>.17&&(R.layer==='all'||Number(R.layer)===0);
    const span=Math.min(1300,Math.max(120,Math.max(w,h)/zoom*.6));
    Object.assign(this.sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:1800});
    this.sun.shadow.camera.updateProjectionMatrix();
    const ratio=clamp((now-R.received)/100,0,1);
    this.legacyCars.visible=!this.ready;
    if(!this.ready){const m=new Mesh();vehicleMesh(s,m,R.oldPositions,ratio,p=>R.visible(p),R.cam,w,h);replace(this.legacyCars,m);}
    else{
      for(const b of this.vehicles.values())b.begin();
      const roads=new Map(s.roads.map(r=>[r.id,r]));
      const reach=Math.hypot(w/2,h/2/Math.max(.3,co))/zoom+90;
      for(const v of [...s.vehicles,...(s.parkedCars||[]),...(s.parkedBuses||[]),...(s.trains||[])]){
        if(!R.visible(v))continue;
        const o=R.oldPositions.get(v.id),close=o&&Math.hypot(v.x-o.x,v.y-o.y)<45;
        const x=close?lerp(o.x,v.x,ratio):v.x,y=close?lerp(o.y,v.y,ratio):v.y;
        if(Math.hypot(x-R.cam.x,y-R.cam.y)>reach)continue;
        let angle=v.angle||0;if(close&&Number.isFinite(o.angle))angle=o.angle+Math.atan2(Math.sin(angle-o.angle),Math.cos(angle-o.angle))*ratio;
        const train=['rail','metro','freight'].includes(v.kind),name=train?(v.kind==='rail'?'train':v.kind):v.kind==='car'?(v.id%4===0?'suv':'car'):v.kind;
        const low=zoom<(quality==='low'?.8:quality==='high'?.32:.48)&&!train&&R.follow!==v.id&&R.selected?.id!==v.id;
        const b=this.vehicles.get(low?'vehicle-lod':name);if(!b)continue;
        const r=roads.get(Number(v.edge?.split(':')[0])),t=r?(v.edge.split(':')[1]==='-1'?1-v.pos/r.len:v.pos/r.len):0;
        let z=r?roadElevation(r,s,clamp(t||0,0,1)):Math.max(.2,(v.z||0)*6+.2);
        if(r?.kind==='tunnel'||v.z<0)z=.2;
        if(v.parking){const k=Math.max(0,Math.min(1,v.parking.progress/v.parking.len));z=.2+(z-.2)*(v.parking.phase==='exit'?k:1-k);}
        const l=train?12:v.kind==='bus'?12:v.kind==='truck'?10:5.7,ww=train?3.6:v.kind==='car'?2.8:3.8,hh=train?3.8:v.kind==='car'?1.9:3.1;
        for(let j=0;j<(train?3:1);j++){
          const d=train?(j-1)*13:0;
          const tint=v.kind==='car'?colors[v.id%colors.length]:low?(v.kind==='truck'?new T.Color('#d7b079'):new T.Color('#69b3d1')):null;
          this.instance(b,x+d*Math.cos(angle),y+d*Math.sin(angle),z+(low?.25:0),Math.PI/2-angle,ww,hh,l,tint);
        }
      }
      for(const b of this.vehicles.values())b.end();
    }
    this.waterMaterial.uniforms.uTime.value=now*.001;this.waterMaterial.uniforms.uDetail.value=quality==='low'?0:1;
    this.renderer.render(this.scene,camera);if(this.software)this.lastDraw=performance.now();return true;
  }
}
