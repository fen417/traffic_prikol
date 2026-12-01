import {updateDelay,aggregateDelay} from './traffic-diagnostics.js';
import {approachState,reconcileApproaches,remapApproach,remapBaseline} from './approach-rules.js';
import {planParking,parkingPoint,parkingSpeed} from './parking-maneuvers.js';
import {BUILDING_KINDS,findPlot,roadHitsBuilding} from './plots.js';
import {prepareJunctions,connector,separation,vehicleLength,vehiclePoint,occupancyIndex,lanePoint,bodiesOverlap} from './junctions.js';
import {ensurePrivateFleet,fleetAgent,completePrivateTrip,parkedPrivateCars,fleetSummary,occupiedSlots,beginRecovery,stepRecoveries,recoveryPositions,recordJourney,stepParkingRecovery} from './fleet.js';
import {
  clamp,dist,lerp,length,at,projection,intersect,inside,minimumCurveRadius,curvePolyline,segmentHitsTerrain,structureLengths,mountainClearance
} from './geometry.js';
// Deterministic transport simulation; no DOM dependencies.
import {
  CONFIG
} from '../core/config.js';
import {
  validateSave
} from '../save/format.js';
import {
  setupScenario,scenarioSatisfied,scoreScenario,scenarioFeatureRoads,recordScenarioJourney,scenarioProgress
} from './scenarios.js';
import {
  ensureTransit,transitPlan,queueTransit,finishBus,stepTransit,trainPositions,crossings,crossingGap
} from './transit.js';
export function engineFactory(C){
 const type=id=>C.roads[id-1],key=(r,d,l)=>r+":"+d+":"+l;
 function random(s){
    s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;
    return s.rng/4294967296
  }
 function id(s){
    return s.nextId++
  }
 function node(s,x,y,z=0){
    const n={
      id:id(s),x,y,z,signal:null,turns:{
      },priority:{
      },links:{
      }
    };
    s.nodes.push(n);
    return n
  }
 function road(s,a,b,t=2,control=null,z=0){
    const r={
      id:id(s),a:a.id,b:b.id,type:t,control,z,restriction:"all",busLane:false
    };
    s.roads.push(r);
    return r
  }
 function point(s,n){
    return s.nodes.find(x=>x.id===n)
  }
 function shape(s,r,ns=null){
    let a=ns?ns.get(r.a):point(s,r.a),b=ns?ns.get(r.b):point(s,r.b);
    if(!a||!b)return [];
    if(!r.control)return [a,b];
    return Array.from({
      length:17
    },(_,i)=>{
      let t=i/16,u=1-t;
      return {
        x:u*u*a.x+2*u*t*r.control.x+t*t*b.x,y:u*u*a.y+2*u*t*r.control.y+t*t*b.y
      }
    })
  }
 function plotContext(s){
    return {nodes:new Map(s.nodes.map(n=>[n.id,n])),roads:s.roads.filter(r=>r.z===0&&r.kind!=='tunnel'&&r.kind!=='elevated'&&r.kind!=='bridge').map(r=>({points:shape(s,r),width:type(r.type).width}))};
  }
 function building(s,t,n,x,y,kind){
    const {nodes,roads}=plotContext(s),p=findPlot(s,n,kind,roads,nodes,{x,y});
    if(!p)return null;
    x=p.x;y=p.y;
    let b={
      id:id(s),town:t.id,node:n.id,x,y,kind,level:1,queue:[],overload:0,unreachable:0,originCounts:{
      },destinationCounts:{
      },lastSpawn:0,generated:[]
    };
    s.buildings.push(b);
    return b
  }
 function addTown(s,x,y,name){
    let t={
      id:id(s),x,y,name,age:0,remaining:C.disconnectTime,connected:false,growth:0
    };
    s.towns.push(t);
    let n=node(s,x,y),w=node(s,x-125,y),e=node(s,x+125,y),a=node(s,x,y-105),b=node(s,x,y+105);
    t.center=n.id;
    road(s,w,n);
    road(s,n,e);
    road(s,a,n);
    road(s,n,b);
    let kinds=["home","office","shop","industry","warehouse"];
    [w,e,a,b,n].forEach((p,i)=>building(s,t,p,p.x+(i===4?38:0),p.y+(i===1?48:i===0?-48:35),kinds[i]));
    return t
  }
 function initial(seed=417,mode="campaign",challenge=0,difficulty="normal",mapSize=3600){
    let s={
      version:3,trafficModel:2,world:{
        width:mapSize===18000&&!['challenge','training'].includes(mode)?18000:C.width,height:mapSize===18000&&!["challenge","training"].includes(mode)?18000:C.height
      },seed:seed>>>0,rng:seed>>>0,nextId:1,mode,difficulty,challenge,time:0,cash:mode==="challenge"?24000:C.startCash,stage:mode==="sandbox"?8:1,nodes:[],roads:[],buildings:[],towns:[],vehicles:[],lines:[],terrain:[],stats:{
        trips:0,crossTownTrips:0,goods:0,income:0,expense:0,lost:0,wait:0,distance:0,smooth:0,slow:0,detours:0,spawned:0,transit:0,gridlocks:0,peak:0,loanPaid:0
      },history:[],loan:0,loanDue:0,failed:null,won:false,spawnClock:0,growClock:0,townClock:0,historyClock:0,paused:true,speed:1,unlocks:mode==="sandbox"?"all":"stage",alerts:[],districts:[],nextTrip:1
    };
    if(mode==="challenge"||mode==="training"){
      setupScenario(s,{
        node,road,addTown
      },mode==="training");
    }else{
      addTown(s,800,1000,"Сосновка");
      addTown(s,1550,680,"Ясногорск");
      addTown(s,2220,1350,"Береговой");
      s.terrain=[{
        kind:"lake",x:2800,y:500,w:550,h:340
      },{
        kind:"mountain",x:580,y:1830,w:700,h:240
      },{
        kind:"river",x:1850,y:0,w:62,h:C.height
      }]
    }if(mode!=="challenge"&&mode!=="training"&&seed!==417){
      for(let t of s.towns){
        let dx=(random(s)-.5)*80,dy=(random(s)-.5)*80;
        t.x+=dx;
        t.y+=dy;
        let ids=new Set(s.buildings.filter(b=>b.town===t.id).map(b=>b.node));
        for(let n of s.nodes)if(ids.has(n.id)){
          n.x+=dx;
          n.y+=dy
        }for(let b of s.buildings)if(b.town===t.id){
          b.x+=dx;
          b.y+=dy
        }
      }
    }
 if(s.world.width>3600){
      for(let i=0;
      i<38;
      i++){
        let x=500+random(s)*(s.world.width-1000),y=500+random(s)*(s.world.height-1000);
        if(x<3800&&y<2700)continue;
        s.terrain.push({
          kind:i%3===0?"lake":"mountain",x,y,w:300+random(s)*950,h:240+random(s)*750
        })
      }
    }
 s.towns[0].connected=true;
    ensurePrivateFleet(s);
    return s
  }
 function bounds(s){
    let w=s.world||{
      width:C.width,height:C.height
    };
    if(s.mode!=="campaign")return w;
    return {
      width:Math.min(w.width,C.width+(s.stage-1)*2200),height:Math.min(w.height,C.height+(s.stage-1)*2200)
    }
  }
 function allowed(r,k){
    return r.restriction==="all"||r.restriction==="bus"&&k==="bus"||r.restriction==="noBus"&&k!=="bus"||r.restriction==="noCar"&&k!=="car"||r.restriction==="truck"&&k==="truck"||r.restriction==="noTruck"&&k!=="truck"
  }
 function graph(s){
    let ns=new Map(s.nodes.map(n=>[n.id,n])),rs=new Map(s.roads.map(r=>[r.id,r])),edges=new Map(),out=new Map(),incoming=new Map(),geometry=new Map();
    for(let r of s.roads){
      let p=shape(s,r,ns),len=length(p),t=type(r.type);
      geometry.set(r.id,{
        p,len
      });
      if(len<1||!t)continue;
      for(let d of [1,-1]){
        let lanes=d===1?t.forward:t.backward;
        if(!lanes)continue;
        let a=d===1?r.a:r.b,b=d===1?r.b:r.a;
        for(let l=0;
        l<lanes;
        l++){
          let e={
            key:key(r.id,d,l),road:r.id,d,l,lanes,a,b,len,speed:t.speed/3.6,p:d===1?p:p.slice().reverse(),z:r.z,za:ns.get(a).z,zb:ns.get(b).z,divided:t.divided
          };
          edges.set(e.key,e);
          if(!out.has(a))out.set(a,[]);
          out.get(a).push(e);
          if(!incoming.has(b))incoming.set(b,[]);
          incoming.get(b).push(e)
        }
      }
    }let g={
      ns,rs,edges,out,incoming,geometry,routeCache:new Map(),reservations:new Map(),districts:s.districts||[],epoch:Math.floor(s.time/5)
    };
    prepareJunctions(g,type);
    g.crossings=crossings(s,g,intersect);
    if(s.scenario?.require)g.scenarioRoads=scenarioFeatureRoads(s,g,type,route);
    return g
  }
 function districtAllows(d,k){
    return allowed({
      restriction:d.restriction
    },k)
  }
 function laneAllowed(g,e,k){
    let r=g.rs.get(e.road);
    return allowed(r,k)&&!(r.busLane&&e.lanes>1&&e.l===e.lanes-1&&k!=='bus')
  }
 function turnOK(g,a,b,k){
    if(!laneAllowed(g,b,k))return false;
    if(a){
      let n=g.ns.get(a.b);
      if(n.turns[a.road+":"+b.road]===false)return false;
      let turn=Math.atan2(Math.sin(at(b.p,0).angle-at(a.p,a.len).angle),Math.cos(at(b.p,0).angle-at(a.p,a.len).angle));
      if(n.turnLanes?.[a.road]&&a.lanes>1&&(a.l===0)!==(turn<-.5)&&a.road!==b.road)return false;
      let links=n.links[a.key];
      if(links&&links.length&&!links.includes(b.key))return false;
      if(a.road===b.road&&a.d!==b.d&&(g.out.get(a.b)||[]).some(e=>e.road!==a.road&&allowed(g.rs.get(e.road),k)))return false
    }return true
  }
 function route(g,start,goal,k="car",first=null,loads=new Map()){
    if(start===goal)return [];
    if(!g.ns.has(start)||!g.ns.has(goal))return null;
    let cacheKey=[start,goal,k,first?.key||"@",g.epoch].join("|"),cached=g.routeCache.get(cacheKey);
    if(cached!==undefined)return cached&&cached.slice();
    let forbidden=g.districts.filter(d=>!districtAllows(d,k)&&!inside(g.ns.get(start),d)&&!inside(g.ns.get(goal),d));
    let heap=[],best=new Map(),prev=new Map();
    let push=v=>{
      let i=heap.length;
      heap.push(v);
      while(i){
        let p=(i-1)>>1;
        if(heap[p].f<=v.f)break;
        heap[i]=heap[p];
        i=p;
        heap[i]=v
      }
    };
    let pop=()=>{
      let top=heap[0],v=heap.pop();
      if(heap.length){
        let i=0;
        heap[0]=v;
        while(true){
          let l=i*2+1,r=l+1,j=l;
          if(l>=heap.length)break;
          if(r<heap.length&&heap[r].f<heap[l].f)j=r;
          if(heap[j].f>=v.f)break;
          heap[i]=heap[j];
          i=j;
          heap[i]=v
        }
      }return top
    };
    let h=n=>dist(g.ns.get(n),g.ns.get(goal))/34;
    let startKey=first?.key||"@";
    best.set(startKey,0);
    push({
      key:startKey,node:start,g:0,f:h(start)
    });
    while(heap.length){
      let cur=pop();
      if(cur.g!==best.get(cur.key))continue;
      if(cur.node===goal){
        let a=[],x=cur.key;
        while(x!==startKey){
          a.push(x);
          x=prev.get(x)
        }a.reverse();
        if(g.routeCache.size>5000)g.routeCache.clear();
        g.routeCache.set(cacheKey,a.slice());
        return a
      }let old=g.edges.get(cur.key);
      for(let e of g.out.get(cur.node)||[]){
        if(!turnOK(g,old,e,k)||forbidden.some(d=>inside(g.ns.get(e.a),d)||inside(g.ns.get(e.b),d)||e.p.some(p=>inside(p,d))))continue;
        let cost=e.len/e.speed+(loads.get(e.key)||0)*.32+e.l*.07;
        if(old&&!old.divided&&old.road!==e.road){
          let a=at(old.p,old.len),b=at(e.p,0);
          let ang=Math.atan2(Math.sin(b.angle-a.angle),Math.cos(b.angle-a.angle));
          if(ang<-.5&&old.lanes===1&&g.incoming.get(old.b)?.length>1)cost+=3
        }let v=cur.g+cost;
        if(v<(best.get(e.key)??Infinity)){
          best.set(e.key,v);
          prev.set(e.key,cur.key);
          push({
            key:e.key,node:e.b,g:v,f:v+h(e.b)
          })
        }
      }
    }if(g.routeCache.size>5000)g.routeCache.clear();
    g.routeCache.set(cacheKey,null);
    return null
  }
 function locate(s,p,z){
    let near=null,d=24;
    for(let n of s.nodes){
      let q=dist(n,p);
      if(n.z===z&&q<d){
        d=q;
        near={
          node:n
        }
      }
    }if(near)return near;
    for(let r of s.roads){
      if(r.z!==z)continue;
      let ps=shape(s,r);
      for(let i=1;
      i<ps.length;
      i++){
        let q=projection(p,ps[i-1],ps[i]);
        if(q.d<d){
          d=q.d;
          near={
            road:r,x:q.x,y:q.y,t:(i-1+q.t)/(ps.length-1)
          }
        }
      }
    }return near||p
  }
 function split(s,r,p,t,before){
    let a=point(s,r.a),b=point(s,r.b);
    if(dist(p,a)<3)return a;
    if(dist(p,b)<3)return b;
    let n=node(s,p.x,p.y,r.z),control=r.control,ca=null,cb=null;
    if(control){
      ca=lerp(a,control,t);
      cb=lerp(control,b,t)
    }let oldB=r.b;
    r.b=n.id;
    r.control=ca;
    let rr={
      ...r,id:id(s),a:n.id,b:oldB,control:cb
    };
    s.roads.push(rr);
    remapApproach(b,r.id,rr.id);
    remapBaseline(before,b.id,r.id,rr.id);
    return n
  }
 function terrainCost(s,a,b,z,roadType,control=null,az=z){
    const samples=curvePolyline(a,b,control),len=length(samples),parts=structureLengths(samples,s.terrain);
    const ground=az===0&&z===0,kind=ground?(parts.tunnel>1e-6?'tunnel':parts.bridge>1e-6?'bridge':'ground'):Math.max(az,z)>0?'elevated':'tunnel';
    const weighted=ground?parts.ground+parts.bridge*3.2+parts.tunnel*4.5:len*(kind==='elevated'?2.7:4.2);
    const clearance=kind==='elevated'?mountainClearance(s,samples,az,z,roadType.width):Infinity;
    return {cost:Math.ceil(weighted*roadType.price),len,kind,mult:weighted/Math.max(.001,len),bridgeLength:ground?parts.bridge:0,tunnelLength:ground?parts.tunnel:0,weighted,clearance};
  }
 function endpoint(s,p,z,before){
    let n=locate(s,p,z);
    if(n.node)return n.node;
    if(n.road)return split(s,n.road,n,n.t,before);
    return node(s,p.x,p.y,z)
  }
 function roadBuildingConflict(s,a,b,width,control){
    const ps=control?Array.from({length:33},(_,i)=>{const t=i/32,u=1-t;return {x:u*u*a.x+2*u*t*control.x+t*t*b.x,y:u*u*a.y+2*u*t*control.y+t*t*b.y};}):[a,b];
    const ns=new Map(s.nodes.map(n=>[n.id,n]));
    return s.buildings.find(x=>roadHitsBuilding(ps,width,x,ns.get(x.node),0));
  }
 function radiusError(a,b,c,t){
    const radius=minimumCurveRadius(a,b,c);
    return radius+1e-6<t.radius?'Слишком малый радиус поворота: '+Math.floor(radius)+' м (нужно ≥ '+t.radius+' м)':null;
  }
 function preview(s,cmd){
    let t=type(cmd.type);
    if(!t)return {
      ok:false,error:"Тип дороги неизвестен"
    };
    let z=cmd.z||0,a=locate(s,cmd.a,cmd.az??z),b=locate(s,cmd.b,z);
    a=a.node||a;
    b=b.node||b;
    let v=terrainCost(s,a,b,z,t,cmd.control,cmd.az??z);
    if(v.clearance<.8)return {...v,ok:false,error:'Недостаточная высота над горой (поднимите дорогу или используйте тоннель)'};
    if(!Number.isFinite(v.len)||v.len<18)return {
      ...v,ok:false,error:"Слишком короткий участок"
    };
    if([a,b].some(p=>p.x<0||p.y<0||p.x>bounds(s).width||p.y>bounds(s).height))return {
      ...v,ok:false,error:"За границей карты"
    };
    if((s.unlocks==="stage"&&t.stage>s.stage))return {
      ...v,ok:false,error:"Дорога ещё не открыта"
    };
    const error=radiusError(a,b,cmd.control,t);
    if(error)return {...v,ok:false,error,a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}};
    if(Math.abs(z-(cmd.az??z))*6/v.len>t.grade)return {
      ...v,ok:false,error:"Слишком крутой подъём"
    };
    if(s.mode!=="sandbox"&&s.cash<v.cost)return {
      ...v,ok:false,error:"Недостаточно средств"
    };
    if(v.kind==='ground'&&z===0&&(cmd.az??z)===0){
      const hit=roadBuildingConflict(s,a,b,t.width,cmd.control);
      if(hit)return {...v,ok:false,error:'Дорога пересекает здание #'+hit.id};
    }
    if(a.id&&b.id&&s.roads.some(r=>r.z===z&&(r.a===a.id&&r.b===b.id||r.a===b.id&&r.b===a.id)))return {
      ...v,ok:false,error:"Дорога уже существует"
    };
    return {
      ...v,ok:true,a:{
        x:a.x,y:a.y
      },b:{
        x:b.x,y:b.y
      }
    }
  }
 function spend(s,c){
    if(s.mode!=="sandbox")s.cash-=c;
    s.stats.expense+=c
  }
 function build(s,cmd){
    let v=preview(s,cmd);
    if(!v.ok)return v;
    const before=approachState(s,type);
    let z=cmd.z||0,a=endpoint(s,cmd.a,cmd.az??z,before),b=endpoint(s,cmd.b,z,before);
    if(a.id===b.id)return {
      ok:false,error:"Совпадающие узлы"
    };
    let control=cmd.control||null,curve=(p,q,c,t)=>c?{
      x:(1-t)**2*p.x+2*(1-t)*t*c.x+t*t*q.x,y:(1-t)**2*p.y+2*(1-t)*t*c.y+t*t*q.y
    }:lerp(p,q,t),sample=(p,q,c)=>c?Array.from({
      length:33
    },(_,i)=>curve(p,q,c,i/32)):[p,q],samples=sample(a,b,control),points=[{
      n:a,t:0
    },{
      n:b,t:1
    }];
 const hitAny=(p,q,u,v)=>{
      let rx=q.x-p.x,ry=q.y-p.y,sx=v.x-u.x,sy=v.y-u.y,k=rx*sy-ry*sx;
      if(Math.abs(k)<.000001)return null;
      let x=u.x-p.x,y=u.y-p.y,t=(x*sy-y*sx)/k,w=(x*ry-y*rx)/k;
      return t>=-1e-7&&t<=1+1e-7&&w>=-1e-7&&w<=1+1e-7?{
        ...lerp(p,q,t),t,u:w
      }:null
    };
 if(a.z===b.z&&v.kind==="ground"){
      for(let r of s.roads.slice()){
        if(r.z!==z||r.kind==="bridge"||r.kind==="tunnel"||r.kind==="elevated")continue;
        let p=point(s,r.a),q=point(s,r.b),ps=sample(p,q,r.control),hits=[];
        for(let i=1;
        i<samples.length;
        i++)for(let j=1;
        j<ps.length;
        j++){
          let h=hitAny(samples[i-1],samples[i],ps[j-1],ps[j]);
          if(!h)continue;
          let t=(i-1+h.t)/(samples.length-1),u=(j-1+h.u)/(ps.length-1);
          if(t<=.001||t>=.999||u<=.001||u>=.999||hits.some(x=>Math.abs(x.u-u)<.003))continue;
          hits.push({
            ...h,t,u
          })
        }hits.sort((x,y)=>y.u-x.u);
        let upper=1;
        for(let h of hits){
          let existing=points.find(x=>dist(x.n,h)<2)?.n;
          let n=split(s,r,h,h.u/upper,before);
          upper=h.u;
          if(existing&&n.id!==existing.id){
            for(let rr of s.roads){
              if(rr.a===n.id)rr.a=existing.id;
              if(rr.b===n.id)rr.b=existing.id
            }s.nodes=s.nodes.filter(p=>p.id!==n.id);
            n=existing
          }points.push({
            n,t:h.t
          })
        }
      }
 for(let n of s.nodes){
        if(n.id===a.id||n.id===b.id||n.z!==z||points.some(p=>p.n.id===n.id))continue;
        for(let i=1;
        i<samples.length;
        i++){
          let p=projection(n,samples[i-1],samples[i]);
          let t=(i-1+p.t)/(samples.length-1);
          if(p.d<1.3&&t>.001&&t<.999){
            points.push({
              n,t
            });
            break
          }
        }
      }
    }
 points.sort((x,y)=>x.t-y.t);
    for(let i=1;
    i<points.length;
    i++){
      let p=points[i-1],q=points[i];
      if(p.n.id===q.n.id||dist(p.n,q.n)<2)continue;
      let ctrl=null;
      if(control){
        let t=p.t,u=q.t-t,der={
          x:2*((1-t)*(control.x-a.x)+t*(b.x-control.x)),y:2*((1-t)*(control.y-a.y)+t*(b.y-control.y))
        };
        ctrl={
          x:p.n.x+der.x*u/2,y:p.n.y+der.y*u/2
        }
      }let r=road(s,p.n,q.n,cmd.type,ctrl,z);
      r.kind=v.kind
    }reconcileApproaches(s,type,before);
    spend(s,v.cost);
    s.stats.built=(s.stats.built||0)+1;
    return {
      ok:true,cost:v.cost
    }
  }
 function modify(s,cmd){
    let r=s.roads.find(r=>r.id===cmd.id);
    if(!r)return {
      ok:false,error:"Участок не найден"
    };
    const before=approachState(s,type);
    let t=type(cmd.type),cost=0;
    if(cmd.op==="convert"){
      if(!t||s.unlocks==="stage"&&t.stage>s.stage)return {
        ok:false,error:"Тип не открыт"
      };
      let a=point(s,r.a),b=point(s,r.b),c=r.control;
      // Intermediate fractional elevation is not supported by legacy saves.
      if(cmd.partial&&a.z!==b.z)return {ok:false,error:'Наклонный участок можно менять только целиком'};
      // Validate the actual half being converted before mutating/splitting the road.
      if(cmd.partial&&!c){const mid=lerp(a,b,.5);if(cmd.end==='b')a=mid;else b=mid;}
      if(cmd.partial&&c){
        const ac=lerp(a,c,.5),cb=lerp(c,b,.5),mid=lerp(ac,cb,.5);
        if(cmd.end==='b'){a=mid;c=cb;}else{b=mid;c=ac;}
      }
      const error=radiusError(a,b,c,t);
      if(error)return {ok:false,error};
      const len=length(curvePolyline(a,b,c));
      if(Math.abs((a.z??r.z)-(b.z??r.z))*6/Math.max(.001,len)>t.grade)return {ok:false,error:'Слишком крутой подъём для выбранного типа'};
      if(r.z===0&&r.kind==='ground'&&t.width>type(r.type).width){
        const hit=roadBuildingConflict(s,a,b,t.width,c);
        if(hit)return {ok:false,error:'Расширение пересекает здание #'+hit.id};
      }
      const costProfile=terrainCost(s,a,b,b.z??r.z,t,c,a.z??r.z);
      if(costProfile.clearance<.8)return {ok:false,error:'Недостаточная высота над горой'};
      cost=Math.ceil(Math.max(0,t.price-type(r.type).price)*costProfile.weighted);
      if(s.mode!=="sandbox"&&s.cash<cost)return {
        ok:false,error:"Недостаточно средств"
      }
    }if(cmd.partial){
      let a=point(s,r.a),b=point(s,r.b),p=r.control?{
        x:.25*a.x+.5*r.control.x+.25*b.x,y:.25*a.y+.5*r.control.y+.25*b.y
      }:lerp(a,b,.5),n=split(s,r,p,.5,before);
      if(cmd.end==="b")r=s.roads.find(x=>x.a===n.id&&x.id!==r.id)||r
    }if(cmd.op==="convert"){
      r.type=cmd.type;
      spend(s,cost)
    }else if(cmd.op==="delete"){
      s.roads=s.roads.filter(x=>x.id!==r.id)
    }else if(cmd.op==="reverse"){
      remapApproach(point(s,r.a),r.id,r.id,true);
      remapApproach(point(s,r.b),r.id,r.id,true);
      [r.a,r.b]=[r.b,r.a]
    }else if(cmd.op==="restrict"){
      r.restriction=cmd.value
    }else if(cmd.op==="busLane"){
      r.busLane=!!cmd.value
    }reconcileApproaches(s,type,before);
    return {
      ok:true,cost
    }
  }
 function connected(g,s){
    let start=s.towns[0]?.center;
    if(!start)return new Set();
    let seen=new Set([start]),q=[start];
    for(let i=0;
    i<q.length;
    i++)for(let e of g.out.get(q[i])||[]){
      if(!seen.has(e.b)&&allowed(g.rs.get(e.road),"car")){
        seen.add(e.b);
        q.push(e.b)
      }
    }return seen
  }
 function recalc(s,g,old){
    ensurePrivateFleet(s);
    let lost=0;
    const active=[];
    const bs=new Map(s.buildings.map(b=>[b.id,b]));
    // Reattach a car to a split/rebuilt lane only if the old position and heading match.
    function relocate(v,p){
      if(!p)return null;
      let best=null;
      for(const e of g.edges.values()){
        if(e.z!==p.z||!laneAllowed(g,e,v.kind))continue;
        let along=0;
        for(let i=1;i<e.p.length;i++){
          const l=dist(e.p[i-1],e.p[i]);
          const x=lanePoint(e,along),y=lanePoint(e,along+l),q=projection(p,x,y);
          const angle=Math.atan2(y.y-x.y,y.x-x.x);
          if(q.d<2.1&&Math.cos(angle-p.angle)>.7&&(!best||q.d<best.d)){
            const pos=along+q.t*l;
            if(!active.some(w=>w.edge===e.key&&Math.abs(w.pos-pos)<15)&&
               !s.vehicles.some(w=>w.id!==v.id&&w.edge===e.key&&Math.abs(w.pos-pos)<15))
              best={edge:e,pos,d:q.d};
          }
          along+=l;
        }
      }
      return best;
    }
    const candidates=[...s.vehicles];
    for(const b of s.buildings)for(const a of b.fleet||[])if(a.state==='stranded'&&a.stranded&&!a.tow)candidates.push(a.stranded);
    for(const v of candidates){
      const a=fleetAgent(s,v.fleetId);
      if(v.fleetId&&!a){lost++;continue;}
      if(a&&!bs.has(v.destination)){
        v.destination=a.owner;v.goal=bs.get(a.owner).node;v.purpose='return';
      }
      let e=g.edges.get(v.edge),oldE=old?.edges.get(v.edge),p;
      if(v.parking){
        const t=v.parking;
        // A severed exit returns along its original curve. An arrival can finish
        // inside its existing parcel without a live lane. No coordinate jump.
        if(v.parkingRecovery&&bs.has(t.building)){active.push(v);continue;}
        const expected=t.phase==='exit'?parkingPoint(t,t.len):parkingPoint(t,0);
        const lane=e&&lanePoint(e,t.phase==='exit'?e.entry:e.exit),b=bs.get(t.building);
        if(e&&b&&lane&&dist(lane,expected)<.05&&Math.abs(lane.z-expected.z)<.01&&Math.cos(lane.angle-expected.angle)>.99&&laneAllowed(g,e,v.kind)){
          const rest=route(g,e.b,v.goal,v.kind,e);
          if(t.phase==='arrival'&&b.id===v.destination&&e.b===v.goal||t.phase==='exit'&&rest!==null){
            v.path=[e.key,...(t.phase==='exit'?rest:[])];v.index=0;v.pos=t.phase==='exit'?e.entry:e.exit;
            active.push(v);continue;
          }
        }
        if(a&&b){v.parkingRecovery=true;t.reversing=t.phase==='exit';v.speed=0;active.push(v);continue;}
        p=parkingPoint(t);delete v.parking;
        if(a){delete a.reservedParking;a.state='stranded';a.stranded={...v,...p,center:p,speed:0,blocked:true,strandedAt:s.time};continue;}
      }
      if(v.turn){
        const t=v.turn,next=g.edges.get(t.to);
        if(e&&next&&Math.abs(e.exit-v.pos)<.1&&Math.abs(next.entry-t.entry)<.1&&turnOK(g,e,next,v.kind)){
          const rest=route(g,next.b,v.goal,v.kind,next);
          v.path=[e.key,next.key,...(rest||[])];v.index=0;v.blockedAfterTurn=rest===null;active.push(v);continue;
        }
        p={...at(t.points,t.progress),z:t.z};delete v.turn;delete v.clearNode;delete v.laneChange;
        if(a){a.state='stranded';a.stranded={...v,...p,center:p,speed:0,blocked:true};continue;}
      }
      if(a?.state==='stranded')p=v.center||v;
      else if(oldE)p=vehiclePoint(old,v,s.time);
      const changed=oldE&&e&&(oldE.a!==e.a||oldE.b!==e.b||Math.abs(oldE.len-e.len)>1e-3);
      if(!e||changed||!laneAllowed(g,e,v.kind)||a?.state==='stranded'){
        const match=relocate(v,p);
        if(match){e=match.edge;v.edge=e.key;v.pos=Math.min(match.pos,e.len);}
        else if(a&&p){
          a.state='stranded';a.stranded={...v,...p,center:p,speed:0,blocked:true};
          continue;
        }else{lost++;continue;}
      }
      const path=route(g,e.b,v.goal,v.kind,e);
      // No route: stay on the road and wait at its end for construction.
      if(path===null&&!a){lost++;continue;}
      v.path=[v.edge,...(path||[])];v.index=0;v.blocked=path===null;
      v.pos=Math.max(e.entry,Math.min(v.pos,e.exit));
      if(v.laneChange&&!g.edges.has(v.laneChange.from))delete v.laneChange;
      if(a){a.state='driving';delete a.stranded;}
      active.push(v);
    }
    s.vehicles=active;
    s.stats.lost+=lost;
    let seen=connected(g,s),root=s.towns[0]?.center;
    for(let t of s.towns)t.connected=seen.has(t.center)&&route(g,root,t.center,'car')!==null&&route(g,t.center,root,'car')!==null;
    return lost;
  }
 function signalOK(s,g,e,next){
    let n=g.ns.get(e.b);
    if(!next)return true;
    if(!n.signal)return true;
    let phases=n.signal.phases||[];
    if(!phases.length)return true;
    let total=phases.reduce((a,p)=>a+Math.max(1,p.duration)+3,0),time=((s.time+(n.signal.offset||0))%total+total)%total;
    for(let p of phases){
      if(time<p.duration){
        let green=p.roads.includes(e.road)&&(!p.movements||!p.movements.length||p.movements.includes(e.road+":"+next.road));
        if(green)return true;
        return !!n.signal.rightRed&&Math.atan2(Math.sin(at(next.p,0).angle-at(e.p,e.len).angle),Math.cos(at(next.p,0).angle-at(e.p,e.len).angle))>.55
      }if(time<p.duration+3)return false;
      time-=p.duration+3
    }return false
  }
 function scheduleTrips(s,g,loads) {
    const byId=new Map(s.buildings.map(b=>[b.id,b]));
    const offices=s.buildings.filter(b=>b.kind==='office');
    const shops=s.buildings.filter(b=>b.kind==='shop');
    const clients=s.buildings.filter(b=>['shop','industry','warehouse'].includes(b.kind));
    const hour=(7+s.time/60)%24;
    for(const owner of s.buildings)for(const a of owner.fleet||[]){
      if(a.state!=='parked'||a.ready>s.time)continue;
      const b=byId.get(a.location);
      if(!b)continue;
      let goal,purpose;
      if(a.location!==a.owner){goal=owner;purpose='return';}
      else{
        purpose=a.kind==='truck'?'delivery':(hour>=6&&hour<16&&random(s)<.75?'work':'shop');
        let candidates=(purpose==='work'?offices:purpose==='shop'?shops:clients).filter(x=>x.id!==b.id);
        if(!candidates.length){a.ready=s.time+20;continue;}
        const cross=candidates.filter(x=>x.town!==b.town);
        if(cross.length&&random(s)<(s.mode==='challenge'||s.mode==='training'?.9:.6))candidates=cross;
        goal=candidates[Math.floor(random(s)*candidates.length)];
        a.purpose=purpose;
      }
      const p=route(g,b.node,goal.node,a.kind,null,loads);
      const q={id:s.nextTrip++,fleetId:a.id,kind:a.kind,goal:goal.node,destination:goal.id,
        origin:b.id,purpose,path:p,created:s.time};
      const plan=transitPlan(s,g,b,goal,a.kind,route,p);
      const mustTransit=a.carAt!==b.id;
      if(plan&&(mustTransit||random(s)<.65)){queueTransit(s,q,plan);a.state='transit';}
      else if(mustTransit){if(!beginRecovery(s,a,b))a.ready=s.time+10;continue;}
      else{b.queue.push(q);a.state='queued';}
      b.lastSpawn=s.time;
      b.generated??=[];
      b.generated.push({time:s.time,kind:a.kind});
      while(b.generated.length&&b.generated[0].time<s.time-60)b.generated.shift();
      b.destinationCounts[goal.id]=(b.destinationCounts[goal.id]||0)+1;
      goal.originCounts[b.id]=(goal.originCounts[b.id]||0)+1;
    }
  }
 function addVehicle(s,g,b,q,loads,physical){
    const agent=fleetAgent(s,q.fleetId);
    if(!agent||agent.state!=='queued')return true;
    if(agent.carAt!==b.id){agent.state='parked';agent.ready=s.time+10;return true;}
    if(q.retry&&q.retry>s.time)return false;
    let p=q.path;
    if(!p||!p.length){
      p=route(g,b.node,q.goal,q.kind,null,loads);
      q.path=p;
      if(p===null){
        b.unreachable=q.destination;
        q.retry=s.time+2;
        return false
      }if(!p.length){
        if(s.parkingManeuvers){
          // Shared access node: use a legal out-and-back route, never move between bays instantaneously.
          const paths=[];
          for(const edge of g.out.get(b.node)||[]){if(!laneAllowed(g,edge,q.kind))continue;const back=route(g,edge.b,q.goal,q.kind,edge,loads);if(back?.length)paths.push([edge.key,...back]);}
          paths.sort((a,b)=>a.reduce((x,k)=>x+g.edges.get(k).len,0)-b.reduce((x,k)=>x+g.edges.get(k).len,0));
          p=paths[0];if(!p){q.retry=s.time+4;return false;}q.path=p;
        }else{s.stats.trips++;recordJourney(s,q.created,s.time-q.created);completePrivateTrip(s,q);return true;}
      }
    }let e=g.edges.get(p[0]);
    if(!e){
      q.path=null;
      return false
    }if(s.vehicles.some(v=>!v.parking&&((v.edge===e.key||v.laneChange?.from===e.key)&&v.pos<e.entry+16||v.turn?.to===e.key||v.turn?.node===e.a)))return false;
    const lane=lanePoint(e,e.entry);
    if(!physical.free({id:agent.id,kind:q.kind},lane))return false;
    const park=s.parkingManeuvers?planParking(s,g,b,agent,lane,'exit',physical,occupiedSlots(s,b.id,agent.id)):null;
    if(s.parkingManeuvers&&!park){q.retry=s.time+2;return false;}
    let v={
      id:agent.id,fleetId:agent.id,owner:agent.owner,purpose:q.purpose,edge:e.key,path:p,index:0,pos:e.entry,speed:0,kind:q.kind,goal:q.goal,origin:b.id,destination:q.destination,created:s.time,tripCreated:q.created,queueWait:Math.max(0,s.time-q.created),wait:0,travel:0,direct:dist(g.ns.get(b.node),g.ns.get(q.goal)),line:q.line||null
    };
    agent.state='driving';
    if(park)v.parking=park;
    s.vehicles.push(v);
    physical.put(v,park?parkingPoint(park):lane);
    if(park)physical.reserve(v,park);
    loads.set(e.key,(loads.get(e.key)||0)+1);
    s.stats.spawned++;
    b.unreachable=0;
    return true
  }
 function finish(s,v,g){
    if(v.line){
      finishBus(s,v,C,g);
      return
    }completePrivateTrip(s,v);
    let reward=v.purpose==='return'?Math.round(C.tripReward*.5):v.kind==="truck"?C.truckReward:C.tripReward;
    s.cash+=reward;
    s.stats.income+=reward;
    s.stats.trips++;
    let origin=s.buildings.find(b=>b.id===v.origin),destination=s.buildings.find(b=>b.id===v.destination);
    if(origin&&destination&&origin.town!==destination.town)s.stats.crossTownTrips=(s.stats.crossTownTrips||0)+1;
    recordScenarioJourney(s,g,v,origin,destination);
    if(v.kind==="truck"&&v.purpose!=="return")s.stats.goods++;
    recordJourney(s,v.tripCreated??v.created,(v.queueWait||0)+v.wait);
    s.stats.distance+=v.travel;
    if(v.direct>0&&v.travel>v.direct*2)s.stats.detours++;
    else if(v.wait>15)s.stats.slow++;
    else s.stats.smooth++
  }
 function grow(s){
    let t=s.towns[Math.floor(random(s)*s.towns.length)];
    if(!t||s.buildings.length>1200)return;
    if(s.stage>=3&&random(s)<.3){
      let b=s.buildings.filter(b=>b.town===t.id&&b.level<Math.min(5,s.stage-1));
      if(b.length){
        b[Math.floor(random(s)*b.length)].level++;
        return
      }
    }const radius=220+Math.floor(t.growth/4)*70;
    const nodes=s.nodes.filter(n=>n.z===0&&dist(n,t)<radius&&s.roads.some(r=>r.z===0&&(r.a===n.id||r.b===n.id)));
    if(!nodes.length)return;
    const offset=Math.floor(random(s)*nodes.length),counts=new Map();
    for(const b of s.buildings)counts.set(b.node,(counts.get(b.node)||0)+1);
    const ordered=nodes.slice(offset).concat(nodes.slice(0,offset)).sort((a,b)=>(counts.get(a.id)||0)-(counts.get(b.id)||0)||dist(a,t)-dist(b,t));
    const kind=BUILDING_KINDS[Math.floor(random(s)*BUILDING_KINDS.length)];
    const {roads,nodes:byId}=plotContext(s);
    for(const n of ordered){
      if((counts.get(n.id)||0)>=3)continue;
      const p=findPlot(s,n,kind,roads,byId);
      if(p&&building(s,t,n,p.x,p.y,kind)){t.growth++;return;}
    }
    
  }
 function metrics(s,g){
    let base=s.history.filter(p=>p.time<=s.time-60).at(-1),rateTime=Math.min(60,Math.max(1,s.time-(base?.time||0))),q=s.buildings.reduce((a,b)=>a+b.queue.length,0),active=s.vehicles.length,avg=active?s.vehicles.reduce((a,v)=>a+v.speed,0)/active*3.6:0;
    return {
      ...fleetSummary(s),cash:Math.round(s.cash),income:Math.round(s.stats.income),expense:Math.round(s.stats.expense),profit:Math.round(s.stats.income-s.stats.expense),incomeRate:Math.round((s.stats.income-(base?.income||0))*60/rateTime),expenseRate:Math.round((s.stats.expense-(base?.expense||0))*60/rateTime),trips:s.stats.trips,crossTownTrips:s.stats.crossTownTrips||0,goods:s.stats.goods,passengers:s.stats.transit,transitJourneys:s.stats.transit||0,roadJourneys:Math.max(0,s.stats.trips-(s.stats.transit||0)),transitPassengerTrips:s.stats.transitPassengerTrips||0,transitFreightTrips:s.stats.transitFreightTrips||0,busJourneys:s.stats.busJourneys||0,railJourneys:s.stats.railJourneys||0,metroJourneys:s.stats.metroJourneys||0,freightJourneys:s.stats.freightJourneys||0,mixedJourneys:s.stats.mixedJourneys||0,avgTransitWait:+((s.stats.transitWaitTime||0)/Math.max(1,s.stats.measuredTransitTrips||0)).toFixed(1),avgTransitTripTime:+((s.stats.transitTripTime||0)/Math.max(1,s.stats.measuredTransitTrips||0)).toFixed(1),vehicles:active,cars:s.vehicles.filter(v=>v.kind==="car").length,trucks:s.vehicles.filter(v=>v.kind==="truck").length,buses:s.vehicles.filter(v=>v.kind==="bus").length,queue:q,avgSpeed:+avg.toFixed(1),avgWait:+((s.stats.measuredWait||0)/Math.max(1,s.stats.timedTrips||0)).toFixed(1),avgTripTime:+((s.stats.tripTime||0)/Math.max(1,s.stats.timedTrips||0)).toFixed(1),distance:Math.round(s.stats.distance/1000),smooth:s.stats.smooth,slow:s.stats.slow,detours:s.stats.detours,lost:s.stats.lost,roads:s.roads.length,roadKm:+(Array.from(g.edges.values()).filter(e=>e.l===0&&e.d===1).reduce((a,e)=>a+e.len,0)/1000).toFixed(2),nodes:s.nodes.length,buildings:s.buildings.length,towns:s.towns.length,connected:s.towns.filter(t=>t.connected).length,overload:s.buildings.filter(b=>b.overload>0).length,loan:Math.round(s.loan),stage:s.stage,throughput:+(s.stats.trips/Math.max(1,s.time)*60).toFixed(1),peak:s.stats.peak,lines:s.lines.length,gridlocks:s.stats.gridlocks,activeGridlocks:(s.gridlockKeys||[]).length,railVehicles:trainPositions(s).length,transfers:ensureTransit(s).transfers,transitWaiting:ensureTransit(s).waiting.length,railKm:+(ensureTransit(s).tracks.reduce((a,t)=>a+t.len,0)/1000).toFixed(2),freightRail:ensureTransit(s).delivered
    }
  }
 function mobil(s,g,groups){
    for(let v of s.vehicles){
      let e=g.edges.get(v.edge);
      if(!e||e.lanes<2||v.parking||v.turn||v.laneChange||v.blocked||s.time<(v.laneCooldown||0)||v.pos<e.entry+10||e.exit-v.pos<Math.max(45,v.speed*3))continue;
      let next=g.edges.get(v.path[v.index+1]),current=(groups.get(e.key)||[]),front=current.filter(x=>x.pos>v.pos).sort((a,b)=>a.pos-b.pos)[0],gap=front?front.pos-v.pos:Infinity;
      let best=null,benefit=0;
      for(let i of [e.l-1,e.l+1]){
        let a=g.edges.get(key(e.road,e.d,i));
        if(!a||!laneAllowed(g,a,v.kind)||next&&!turnOK(g,a,next,v.kind))continue;
        let lane=groups.get(a.key)||[],ahead=lane.filter(x=>x.pos>v.pos).sort((a,b)=>a.pos-b.pos)[0],behind=lane.filter(x=>x.pos<=v.pos).sort((a,b)=>b.pos-a.pos)[0],ag=ahead?ahead.pos-v.pos:Infinity,bg=behind?v.pos-behind.pos:Infinity;
        if(ag<Math.max(12,v.speed*1.25)||bg<Math.max(12,(behind?.speed||0)*1.45))continue;
        let gain=Math.min(70,ag)-Math.min(70,gap)-(behind?Math.max(0,behind.speed-v.speed)*1.4:0);
        if(gain>benefit+8){
          best=a;
          benefit=gain
        }
      }if(best){
        v.laneChange={from:e.key,start:s.time,end:s.time+2.5};
        if(!groups.has(best.key))groups.set(best.key,[]);
        groups.get(best.key).push(v);
        v.edge=best.key;
        v.path[v.index]=best.key;
        v.laneCooldown=s.time+3
      }
    }
  }
 function gridlock(s,g,groups){
    let links=new Map();
    for(let [k,vs] of groups){
      let v=vs[0],e=g.edges.get(k),next=v&&g.edges.get(v.path[v.index+1]);
      if(v&&e&&next&&v.speed<.5&&e.exit-v.pos<12&&(groups.get(next.key)||[]).some(x=>x.pos<next.entry+16&&x.speed<.5))links.set(k,next.key)
    }let cycles=new Set();
    for(let k of links.keys()){
      let p=k,seen=new Set();
      while(links.has(p)&&!seen.has(p)){
        seen.add(p);
        p=links.get(p)
      }if(seen.has(p)){
        let q=p;
        do{
          cycles.add(q);
          q=links.get(q)
        }while(q!==p&&q)
      }
    }let old=new Set(s.gridlockKeys||[]);
    if([...cycles].some(x=>!old.has(x)))s.stats.gridlocks++;
    s.gridlockKeys=[...cycles]
  }
 function tick(s,g,dt=C.step){
    if(s.failed&&s.mode!=="sandbox")return g;
    s.time+=dt;
    stepRecoveries(s);
    stepParkingRecovery(s);
    let epoch=Math.floor(s.time/5);
    if(epoch!==g.epoch){
      g.epoch=epoch;
      g.routeCache.clear()
    }let loads=new Map(),groups=new Map(),reserved=new Set(),done=new Set(),trains=trainPositions(s);
    const physical=occupancyIndex(g,s.parkingManeuvers?[...s.vehicles,...parkedPrivateCars(s).filter(v=>!v.towing)]:s.vehicles,s.time-dt);
    for(const v of s.vehicles){
      if(s.parkingManeuvers&&v.fleetId&&v.blocked&&!v.parking&&!v.turn){
        v.blockedSince??=s.time;
        if(s.time-v.blockedSince>=45){const a=fleetAgent(s,v.fleetId),p=vehiclePoint(g,v,s.time);if(a&&p){a.state='stranded';a.stranded={...v,...p,center:p,speed:0,blocked:true,strandedAt:s.time-30};done.add(v.id);physical.remove(v.id);continue;}}
      }else delete v.blockedSince;
      if(v.parking){
        const t=v.parking,before=t.progress;
        const delta=Math.min(parkingSpeed(t)*dt,t.reversing?t.progress:t.len-t.progress);
        t.progress+=t.reversing?-delta:delta;const p=parkingPoint(t);
        if(!physical.free(v,p)){t.progress=before;v.speed=0;v.wait+=dt;updateDelay(v,dt,'parking',null,g.edges.get(v.edge)?.road,g.edges.get(v.edge)?.road);}
        else{physical.put(v,p);v.speed=delta/dt;v.travel+=delta;updateDelay(v,dt,null,null,null,g.edges.get(v.edge)?.road);}
        if(v.parkingRecovery&&v.delayStreak>45){const a=fleetAgent(s,v.fleetId),pos=parkingPoint(t);if(a){delete a.reservedParking;delete v.parking;delete v.parkingRecovery;a.state='stranded';a.stranded={...v,...pos,center:pos,speed:0,blocked:true,strandedAt:s.time-30};done.add(v.id);physical.remove(v.id);continue;}}
        if(t.reversing&&t.progress<=1e-6){
          const a=fleetAgent(s,v.fleetId);if(a){a.state='parked';a.location=t.building;a.ready=s.time+5;delete a.reservedParking;}
          done.add(v.id);delete v.parking;delete v.parkingRecovery;
        }else if(!t.reversing&&t.progress>=t.len-1e-6){
          delete v.parking;delete v.parkingRecovery;
          if(t.phase==='arrival'){done.add(v.id);finish(s,v,g);}
          else{v.justTurned=true;v.speed=0;}
        }
        continue;
      }
      // Keep both lane reservations until a lateral movement is accepted.
      if(v.turn){
        const t=v.turn,next=g.edges.get(t.to);
        if(!next)continue;
        v.speed=Math.min(13,Math.max(2,v.speed+dt*2));
        const before=t.progress,delta=Math.min(v.speed*dt,Math.max(0,t.len-t.progress));
        t.progress+=delta;
        const p=vehiclePoint(g,v,s.time);
        if(!physical.free(v,p)){t.progress=before;v.speed=0;v.wait+=dt;updateDelay(v,dt,'exit',t.node,g.edges.get(t.to)?.road,g.edges.get(v.edge)?.road);}
        else{physical.put(v,p);v.travel+=delta;updateDelay(v,dt,null,null,null,g.edges.get(v.edge)?.road);}
        reserved.add(t.node);
        if(t.progress>=t.len-1e-6){
          v.edge=t.to;v.index++;v.pos=t.entry;v.stopWait=0;
          v.blocked=!!v.blockedAfterTurn;delete v.blockedAfterTurn;
          v.clearNode=t.node;delete v.turn;delete v.junctionWaitSince;v.justTurned=true;
        }
      }
      if(v.clearNode){
        const e=g.edges.get(v.edge);
        if(e&&v.pos<e.entry+Math.min(vehicleLength(v)/2+2,(e.exit-e.entry)*.65))reserved.add(v.clearNode);
        else delete v.clearNode;
      }
    }
    const index=(k,v)=>{if(!groups.has(k))groups.set(k,[]);groups.get(k).push(v);};
    for(const v of s.vehicles){
      if(v.parking||done.has(v.id))continue;
      loads.set(v.edge,(loads.get(v.edge)||0)+1);index(v.edge,v);
      if(v.laneChange&&g.edges.has(v.laneChange.from))index(v.laneChange.from,v);
    }
    for(const a of groups.values())a.sort((a,b)=>b.pos-a.pos);
    mobil(s,g,groups);
    for(const a of groups.values())a.sort((a,b)=>b.pos-a.pos);
    if(Math.floor((s.time-dt)/5)!==Math.floor(s.time/5))gridlock(s,g,groups);
    const grants=new Map(),requests=new Map(),denied=new Map();
    for(const [k,vs] of groups){
      const e=g.edges.get(k),v=vs[0];
      if(!e||!v||v.edge!==k||v.parking||v.turn||v.justTurned||v.blocked)continue;
      const next=g.edges.get(v.path[v.index+1]);
      if(!next||e.exit-v.pos>24)continue;
      const n=g.ns.get(e.b),prio=n.priority[e.road]||'main';
      v.junctionWaitSince??=s.time;
      if(prio==='stop'&&v.speed<.8)v.stopWait=(v.stopWait||0)+dt;
      const merge=n.merge?.[next.road]||0;
      const free=!(groups.get(next.key)||[]).some(w=>w.id!==v.id&&w.pos<next.entry+separation(v,w)+merge+1);
      if(!signalOK(s,g,e,next)){denied.set(v.id,'signal');continue;}
      if(!free){denied.set(v.id,'exit');continue;}
      if(prio==='stop'&&(v.stopWait||0)<1){denied.set(v.id,'yield');continue;}
      if(!physical.corridorFree(v,connector(g,e,next))){denied.set(v.id,'yield');continue;}
      if(!requests.has(e.b))requests.set(e.b,[]);
      requests.get(e.b).push({v,prio});
    }
    for(const [node,rs] of requests){
      rs.sort((a,b)=>(a.v.junctionWaitSince+(a.prio==='main'?0:8))-(b.v.junctionWaitSince+(b.prio==='main'?0:8))||a.v.id-b.v.id);
      grants.set(node,rs[0].v.id);
      for(const r of rs.slice(1))denied.set(r.v.id,'yield');
    }
    for(const [k,vs] of groups){
      const e=g.edges.get(k);
      if(!e){for(const v of vs){done.add(v.id);s.stats.lost++;physical.remove(v.id);}continue;}
      for(let i=0;i<vs.length;i++){
        const v=vs[i];if(v.edge!==k||v.parking||v.turn||v.justTurned||done.has(v.id))continue;
        const leaders=[vs[i-1]];
        if(v.laneChange){
          const source=groups.get(v.laneChange.from)||[],j=source.indexOf(v);
          if(j>0)leaders.push(source[j-1]);
        }
        const front=leaders.filter(Boolean).sort((a,b)=>a.pos-b.pos)[0];
        const next=g.edges.get(v.path[v.index+1]),remaining=Math.max(0,e.exit-v.pos);
        let limit=e.speed*(v.kind==='truck'?.82:1);
        let gap=front?Math.max(0,front.pos-v.pos-separation(v,front)):Infinity;
        const permitted=next&&grants.get(e.b)===v.id;
        const stop=v.blocked||(next&&!permitted);
        const hold=Math.min(8,(e.exit-e.entry)*.3),stopDist=Math.max(0,remaining-hold);
        if(next||v.blocked)limit=Math.min(limit,Math.sqrt((stop?0:169)+6*(stop?stopDist:remaining))+.01);
        if(stop)gap=Math.min(gap,stopDist);
        const railGap=crossingGap(g,e,v,trains);gap=Math.min(gap,railGap);
        const desired=1.2+v.speed*.85+Math.max(0,v.speed*(v.speed-(front?.speed||0))/(2*Math.sqrt(2*3)));
        const acc=2*(1-(v.speed/Math.max(.1,limit))**4-(Number.isFinite(gap)?(desired/Math.max(.1,gap))**2:0));
        v.speed=clamp(v.speed+clamp(acc,-7,2)*dt,0,limit);
        const delta=Math.min(v.speed*dt,remaining,Number.isFinite(gap)?Math.max(0,gap-.1):Infinity);
        const before=v.pos;v.pos+=delta;
        let p=vehiclePoint(g,v,s.time);
        if(!physical.free(v,p)){
          v.pos=before;v.speed=0;
          if(v.laneChange){v.laneChange.start+=dt;v.laneChange.end+=dt;}
          p=vehiclePoint(g,v,s.time);
        }else{v.travel+=delta;if(delta>0&&g.scenarioRoads?.has(e.road)){v.usedRoads??=[];if(!v.usedRoads.includes(e.road))v.usedRoads.push(e.road);}if(v.laneChange&&s.time>=v.laneChange.end)delete v.laneChange;}
        physical.put(v,p);
        if(v.speed<1){
          v.wait+=dt;
          let reason=null,node=null,road=e.road;
          if(v.blocked){reason='route';node=e.b;}
          else if(v.laneChange){reason='lane';}
          else if(railGap<12){reason='rail';}
          else if(front&&front.pos-v.pos<separation(v,front)+12){reason=front.delayReason||'traffic';node=front.delayNode??null;road=front.delayRoad??e.road;}
          else if(next&&!permitted&&remaining<25){reason=denied.get(v.id)||'yield';node=e.b;road=reason==='exit'?next.road:e.road;}
          else if(!next&&s.parkingManeuvers&&remaining<1){reason='parking';node=e.b;}
          else if(delta<.01){reason='traffic';}
          updateDelay(v,dt,reason,node,road,e.road);
        }else updateDelay(v,dt,null,null,null,e.road);
        if(v.pos>=e.exit-.05&&!v.blocked){
          if(next){
            if(!permitted)continue;
            const t=connector(g,e,next);
            if(!physical.corridorFree(v,t))continue;
            v.pos=e.exit;v.turn={...t,progress:0};v.speed=Math.min(13,v.speed);
            delete v.laneChange;reserved.add(e.b);physical.put(v,vehiclePoint(g,v,s.time));physical.reserve(v,v.turn);
          }else if(s.parkingManeuvers&&v.fleetId){
            const agent=fleetAgent(s,v.fleetId),b=s.buildings.find(b=>b.id===v.destination);
            if(!agent||!b){v.blocked=true;continue;}
            if(v.parkingRetry>s.time)continue;
            const t=planParking(s,g,b,agent,lanePoint(e,e.exit),'arrival',physical,occupiedSlots(s,b.id,agent.id));
            if(!t){v.parkingRetry=s.time+2;v.speed=0;continue;}
            agent.reservedParking={building:b.id,slot:t.slot};v.pos=e.exit;v.parking=t;v.speed=0;delete v.laneChange;physical.reserve(v,t);
          }else{done.add(v.id);finish(s,v,g);physical.remove(v.id);}
        }
      }
    }
    for(const v of s.vehicles)delete v.justTurned;
    s.vehicles=s.vehicles.filter(v=>!done.has(v.id));
    s.stats.peak=Math.max(s.stats.peak,s.vehicles.length);
    s.spawnClock+=dt;
    s.growClock+=dt;
    s.townClock+=dt;
    s.historyClock+=dt;
    if(s.spawnClock>=1){
      s.spawnClock%=1;
      ensurePrivateFleet(s);
      scheduleTrips(s,g,loads);
    }
    for(const b of s.buildings){
      for(let i=0;i<b.queue.length&&s.vehicles.length<C.maxVehicles;){
        if(addVehicle(s,g,b,b.queue[i],loads,physical))b.queue.splice(i,1);
        else i++;
      }
      if(overloadStatus(s,b).active)b.overload+=dt;
      else b.overload=Math.max(0,b.overload-dt*2);
      if(s.mode==="campaign"&&b.overload>C.overloadTime){s.failed="Перегрузка здания";s.paused=true;}
    }
    if(s.mode==="campaign"){
      for(let t of s.towns){
        if(t.connected)t.remaining=C.disconnectTime*(s.difficulty==="easy"?1.7:s.difficulty==="hard"?.7:1);
        else t.remaining-=dt;
        if(t.remaining<=0){
          s.failed="Поселение не подключено: "+t.name;
          s.paused=true
        }
      }let stage=1;
      for(let i=1;
      i<C.stageTrips.length;
      i++)if(s.stats.trips>=C.stageTrips[i])stage=i+1;
      s.stage=Math.min(8,Math.max(s.stage,stage));
      if(s.growClock>=C.growthInterval){
        s.growClock=0;
        const previous=g;grow(s);
        g=graph(s);
        recalc(s,g,previous)
      }if(s.townClock>=C.townInterval&&s.towns.length<12){
        s.townClock=0;
        for(let attempt=0;
        attempt<25;
        attempt++){
          let t=s.towns.filter(t=>t.connected)[0]||s.towns[0],angle=random(s)*Math.PI*2,r=500+random(s)*(180+s.stage*105),x=clamp(t.x+Math.cos(angle)*r,160,bounds(s).width-160),y=clamp(t.y+Math.sin(angle)*r,160,bounds(s).height-160);
          if(s.towns.every(t=>dist(t,{
            x,y
          })>350)&&!s.terrain.some(t=>inside({
            x,y
          },t))&&terrainCost(s,t,{
            x,y
          },0,type(1)).cost<Math.max(0,s.cash)*.7){
            const previous=g;addTown(s,x,y,"Посёлок "+(s.towns.length+1));
            g=graph(s);
            recalc(s,g,previous);
            break
          }
        }
      }
    }
 if(s.mode==="challenge"||s.mode==="training"){
      if((s.stats.crossTownTrips||0)>=s.target&&s.towns.every(t=>t.connected)&&scenarioSatisfied(s,{type},g)){
        s.won=true;
        s.rating=scoreScenario(s);
        s.paused=true
      }else if(s.time>s.limit){
        s.failed="Время испытания истекло";
        s.paused=true
      }
    }
 if(s.loan>0&&s.time>=s.loanDue){
      let p=Math.min(s.loan,500);
      s.cash-=p;
      s.loan-=p;
      s.stats.expense+=p;
      s.stats.loanPaid+=p;
      s.loanDue=s.time+20
    }if(s.cash< -10000&&s.mode==="campaign"){
      s.failed="Банкротство";
      s.paused=true
    }
 let maintenance=s.roads.reduce((a,r)=>a+type(r.type).maintenance*(g.geometry.get(r.id)?.len||0),0)*dt;
    if(s.mode!=="sandbox")s.cash-=maintenance;
    s.stats.expense+=maintenance;
 stepTransit(s,g,dt,C,route,loads);
 if(s.historyClock>=5){
      s.historyClock=0;
      s.history.push({
        time:s.time,...metrics(s,g)
      });
      if(s.history.length>7200)s.history=[...s.history.slice(0,3600).filter((_,i)=>i%2===0),...s.history.slice(3600)]
    }return g
  }
 function overloadStatus(s,b){
    const waiting=b.queue.filter(q=>fleetAgent(s,q.fleetId)?.owner===b.id).length;
    const threshold=Math.max(2,Math.max(1,(b.fleet||[]).length)*.7);
    return {waiting,threshold,active:waiting>threshold,remaining:Math.max(0,C.overloadTime-b.overload)};
  }
 function snapshot(s,g,includeHistory=true){
    let positions=s.vehicles.map(v=>{
      let e=g.edges.get(v.edge);
      if(!e&&!v.parking)return null;
      return {...v,...vehiclePoint(g,v,s.time)};
    }).filter(Boolean);
    let load={
    };
    for(let v of positions){
      let r=g.edges.get(v.edge)?.road;if(r==null)continue;
      let a=load[r]||(load[r]={
        n:0,slow:0,speed:0
      });
      a.n++;
      a.slow+=v.speed<3?1:0;
      a.speed+=v.speed;
      aggregateDelay(a,v)
    }let tr=ensureTransit(s),crossingList=[],seenCross=new Set(),trains=trainPositions(s);
    for(let c of g.crossings.values())for(let p of c){
      let k=Math.round(p.x)+':'+Math.round(p.y);
      if(!seenCross.has(k)){
        seenCross.add(k);
        crossingList.push({
          ...p,closed:trains.some(t=>t.track===p.track&&dist(t,p)<65)
        })
      }
    }let parkedBuses=tr.fleet.flatMap(f=>{
      let l=s.lines.find(l=>l.id===f.line);
      if(l?.kind!=='bus'||f.running)return [];
      let n=g.ns.get(l.stops[f.stopIndex]);
      return n?[{
        id:f.id,x:n.x+6,y:n.y+6,angle:0,z:n.z,kind:'bus',speed:0
      }]:[]
    });
    return {
      ...s,scenarioProgress:scenarioProgress(s,g),transit:{
        stations:tr.stations,tracks:tr.tracks
      },bounds:bounds(s),trains,parkedBuses,parkedCars:parkedPrivateCars(s),recoveries:recoveryPositions(s),crossingList,vehicles:positions,roads:s.roads.map(r=>({
        ...r,points:g.geometry.get(r.id)?.p||[],len:g.geometry.get(r.id)?.len||0,load:load[r.id]||{
          n:0,slow:0,speed:0,delay:0,waiting:0,reasons:{}
        }
      })),metrics:metrics(s,g),buildings:s.buildings.map(b=>({
        ...b,overloadStatus:overloadStatus(s,b),fleet:undefined,fleetSize:(b.fleet||[]).length,generated:undefined,rateCar:(b.generated||[]).filter(q=>q.time>=s.time-60&&q.kind==='car').length,rateTruck:(b.generated||[]).filter(q=>q.time>=s.time-60&&q.kind==='truck').length,queue:b.queue.length
      })),history:includeHistory?s.history:undefined
    }
  }
 function validate(s){
    return validateSave(s,C)
  }
 return {
    initial,graph,route,shape,length,at,preview,build,modify,recalc,tick,snapshot,metrics,validate,addTown,building,node,road,locate,dist,type,inside,intersect,bounds,turnOK
  };
}
export const E=engineFactory(CONFIG);
