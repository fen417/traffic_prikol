import {recordScenarioJourney} from './scenarios.js';
import {lanePoint,vehiclePoint,bodiesOverlap,occupancyIndex} from './junctions.js';
import {completePrivateTrip,fleetAgent,parkedPrivateCars,beginRecovery,recordJourney} from './fleet.js';
// Multimodal passenger and freight transport. Save-compatible extension of v1.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const near=(a,b,r)=>distance(a,b)<=r;
const TRAIN_SPEED={
  rail:27,metro:30,freight:21
};
export function ensureTransit(s){
  s.transit??={
    stations:[],tracks:[],fleet:[],waiting:[],delivered:0,transfers:0,abandoned:0
  };
  for(let l of s.lines){
    l.kind??='bus';
    l.active??=0;
    l.revenue??=0;
    l.cost??=0;
    l.trips??=0
  }return s.transit
}
export function station(s,id){
  return ensureTransit(s).stations.find(x=>x.id===id)
}
export function stopPosition(s,l,id){
  return l.kind==='bus'?s.nodes.find(n=>n.id===id):station(s,id)
}
export function railRoute(s,start,end,kind){
  let tr=ensureTransit(s),adj=new Map(),dist=new Map([[start,0]]),prev=new Map(),open=new Set([start]);
  for(let t of tr.tracks){
    if(t.kind!==(kind==='metro'?'metro':'rail'))continue;
    for(let [a,b] of [[t.a,t.b],[t.b,t.a]]){
      if(!adj.has(a))adj.set(a,[]);
      adj.get(a).push({
        b,t
      })
    }
  }while(open.size){
    let a=[...open].sort((x,y)=>dist.get(x)-dist.get(y))[0];
    open.delete(a);
    if(a===end){
      let path=[];
      while(a!==start){
        let p=prev.get(a);
        path.push({
          id:p.t.id,a:p.a,b:a,len:p.t.len
        });
        a=p.a
      }return path.reverse()
    }for(let {
      b,t
    } of adj.get(a)||[]){
      let d=dist.get(a)+t.len;
      if(d<(dist.get(b)??Infinity)){
        dist.set(b,d);
        prev.set(b,{
          a,t
        });
        open.add(b)
      }
    }
  }return null
}
export function lineLeg(s,g,l,i,route){
  let a=l.stops[i],b=l.stops[(i+1)%l.stops.length];
  if(l.kind==='bus'){
    let p=route(g,a,b,'bus');
    if(!p?.length)return null;
    return {
      path:p,time:p.reduce((v,k)=>{
        let e=g.edges.get(k);
        return v+e.len/e.speed
      },0)+4
    }
  }let p=railRoute(s,a,b,l.kind);
  return p?.length?{
    path:p,time:p.reduce((v,k)=>v+k.len/TRAIN_SPEED[l.kind],0)+6
  }:null
}
export function transitPlan(s,g,origin,dest,kind,route,roadPath){
  let tr=ensureTransit(s),freight=kind==='truck',lines=s.lines.filter(l=>l.stops.length>=2&&(freight?l.kind==='freight':l.kind!=='freight'));
  if(!lines.length)return null;
  let vertices=new Map(),adj=new Map();
  const push=(a,e)=>{
    if(!adj.has(a))adj.set(a,[]);
    adj.get(a).push(e)
  };
  for(let l of lines){
    let legs=l.stops.map((_,i)=>lineLeg(s,g,l,i,route));
    if(legs.some(x=>!x))continue;
    let cycle=legs.reduce((a,b)=>a+b.time,0),wait=cycle/Math.max(1,l.count)/2;
    for(let i=0;
    i<l.stops.length;
    i++){
      let a=l.stops[i],b=l.stops[(i+1)%l.stops.length],ak=l.kind==='bus'?'n'+a:'s'+a,bk=l.kind==='bus'?'n'+b:'s'+b,pa=stopPosition(s,l,a),pb=stopPosition(s,l,b);
      if(!pa||!pb)continue;
      vertices.set(ak,pa);
      vertices.set(bk,pb);
      push(ak,{
        to:bk,line:l.id,from:a,stop:b,time:legs[i].time,wait
      })
    }
  }
 let start=g.ns.get(origin.node),end=g.ns.get(dest.node);
  if(!start||!end)return null;
  let walk=freight?4:2.6,radius=freight?120:240,entries=[...vertices];
  let best=new Map(),previous=new Map(),open=new Set();
  for(let [k,p] of entries)if(near(start,p,radius)){
    let key=k+'|0';
    best.set(key,distance(start,p)/walk);
    open.add(key)
  }let winner=null,score=Infinity;
  while(open.size){
    let key=[...open].sort((a,b)=>best.get(a)-best.get(b))[0];
    open.delete(key);
    let [v,last]=key.split('|'),d=best.get(key),p=vertices.get(v);
    if(d>=score)continue;
    if(last!=='0'&&near(p,end,radius)){
      let total=d+distance(p,end)/walk;
      if(total<score){
        score=total;
        winner=key
      }
    }let next=[...(adj.get(v)||[])];
    for(let [k,q] of entries)if(k!==v&&near(p,q,freight?55:140))next.push({
      to:k,line:0,time:distance(p,q)/walk+5
    });
    for(let e of next){
      let lk=e.line||+last,n=e.to+'|'+lk,cost=d+e.time+(e.line&&e.line!==+last?e.wait:0);
      if(cost<(best.get(n)??Infinity)){
        best.set(n,cost);
        previous.set(n,{
          key,edge:e
        });
        open.add(n)
      }
    }
  }if(!winner)return null;
  let roadTime=roadPath===null?Infinity:roadPath.reduce((a,k)=>{
    let e=g.edges.get(k);
    return a+(e?e.len/e.speed:0)
  },0);
  if(score>roadTime*1.45+30)return null;
  let itinerary=[];
  for(let k=winner;
  previous.has(k);
  ){
    let p=previous.get(k);
    if(p.edge.line)itinerary.push({
      line:p.edge.line,from:p.edge.from,to:p.edge.stop
    });
    k=p.key
  }itinerary.reverse();
  if(!itinerary.length)return null;
  let collapsed=[];
  for(let e of itinerary){
    let last=collapsed.at(-1);
    if(last&&last.line===e.line&&last.to===e.from)last.to=e.to;
    else collapsed.push(e)
  }return {
    legs:collapsed,time:score
  }
}
export function queueTransit(s,trip,plan){
  ensureTransit(s).waiting.push({
    ...trip,legs:plan.legs,index:0,queued:s.time,waitTime:0
  })
}
function expense(s,l,value){
  l.cost+=value;
  s.stats.expense+=value;
  if(s.mode!=='sandbox')s.cash-=value
}
function board(s,l,f,stop){
  let t=ensureTransit(s),cap=l.capacity||8;
  f.onboard??=[];
  let remain=[];
  for(let q of t.waiting){
    let leg=q.legs[q.index];
    if(f.onboard.length<cap&&leg?.line===l.id&&leg.from===stop){const wait=Math.max(0,s.time-q.queued);q.waitTime=(q.waitTime||0)+wait;q.boardedAt=s.time;l.boardings=(l.boardings||0)+1;l.passengerWait=(l.passengerWait||0)+wait;f.onboard.push(q);}
    else remain.push(q)
  }t.waiting=remain
}
export function arrive(s,l,f,stop,C,g=null){
  let t=ensureTransit(s),remain=[];
  for(let q of f.onboard||[]){
    let leg=q.legs[q.index];
    if(leg?.to!==stop){
      remain.push(q);
      continue
    }q.index++;
    l.completedLegs=(l.completedLegs||0)+1;
    l.passengerRide=(l.passengerRide||0)+Math.max(0,s.time-(q.boardedAt??s.time));delete q.boardedAt;
    q.modes??=[];if(!q.modes.includes(l.kind))q.modes.push(l.kind);
    if(q.index<q.legs.length){
      q.queued=s.time;
      t.waiting.push(q);
      t.transfers++
    }else{
      completePrivateTrip(s,q,true);
      let reward=q.purpose==='return'?C.tripReward*.25:q.kind==='truck'?C.truckReward-1:C.tripReward*.5;
      let split=reward/q.legs.length;
      for(let e of q.legs){
        let line=s.lines.find(l=>l.id===e.line);
        if(line)line.revenue+=split
      }if(s.mode!=='sandbox')s.cash+=reward;
      s.stats.income+=reward;
      s.stats.trips++;
      let ob=s.buildings.find(b=>b.id===q.origin),db=s.buildings.find(b=>b.id===q.destination);
      if(ob&&db&&ob.town!==db.town)s.stats.crossTownTrips=(s.stats.crossTownTrips||0)+1;
      s.stats.transit++;
      recordTransitStats(s,q);
      if(g)recordScenarioJourney(s,g,q,ob,db);
      if(q.kind==='truck'&&q.purpose!=='return'){
        s.stats.goods++;
        t.delivered++
      }recordJourney(s,q.created,q.waitTime||0);
      s.stats.smooth++
    }
  }f.onboard=remain;
  l.trips++
}
export function recordTransitStats(s,q){
 const m=s.stats,elapsed=Math.max(0,s.time-(q.created??s.time)),wait=Math.min(elapsed,Math.max(0,q.waitTime||0));
 m.measuredTransitTrips=(m.measuredTransitTrips||0)+1;m.transitTripTime=(m.transitTripTime||0)+elapsed;m.transitWaitTime=(m.transitWaitTime||0)+wait;
 const modes=new Set(q.modes||[]);for(const kind of ['bus','rail','metro','freight'])if(modes.has(kind)){const key=kind+'Journeys';m[key]=(m[key]||0)+1;}
 if(modes.size>1)m.mixedJourneys=(m.mixedJourneys||0)+1;
 if(q.kind==='truck')m.transitFreightTrips=(m.transitFreightTrips||0)+1;else m.transitPassengerTrips=(m.transitPassengerTrips||0)+1;
}
export function finishBus(s,v,C,g){
  let t=ensureTransit(s),l=s.lines.find(x=>x.id===v.line),f=t.fleet.find(x=>x.id===v.busId);
  if(!l||!f)return;
  f.running=false;
  f.stopIndex=(f.stopIndex+1)%l.stops.length;
  f.ready=s.time+4;
  if(v.usedRoads?.length)for(const q of f.onboard||[])q.usedRoads=[...new Set([...(q.usedRoads||[]),...v.usedRoads])];
  arrive(s,l,f,l.stops[f.stopIndex],C,g)
}
function passengerPoint(s,q,f=null,g=null){
  const l=s.lines.find(l=>l.id===(f?.line??q.legs?.[q.index]?.line));
  if(f?.running&&l?.kind==='bus'&&g){const v=s.vehicles.find(v=>v.busId===f.id);if(v)return vehiclePoint(g,v,s.time);}
  if(f?.running&&l?.kind!=='bus'){const seg=f.path?.[f.trackIndex],a=station(s,seg?.a),b=station(s,seg?.b);if(a&&b){const k=Math.max(0,Math.min(1,f.progress/seg.len));return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k};}}
  return l&&stopPosition(s,l,f?l.stops[f.stopIndex]:q.legs?.[q.index]?.from)||s.buildings.find(b=>b.id===q.origin);
}
function recover(s,q,from){
  const a=fleetAgent(s,q.fleetId);
  ensureTransit(s).abandoned++;
  if(a&&!beginRecovery(s,a,from)){a.state='parked';a.ready=s.time+10;}
}
export function removeLine(s,id,g=null){
  const t=ensureTransit(s),affected=q=>q.legs.slice(q.index).some(e=>e.line===id);
  for(const f of t.fleet){const remove=q=>f.line===id||affected(q);for(const q of f.onboard.filter(remove))recover(s,q,passengerPoint(s,q,f,g));f.onboard=f.onboard.filter(q=>!remove(q));}
  for(const q of t.waiting.filter(affected))recover(s,q,passengerPoint(s,q));
  t.waiting=t.waiting.filter(q=>!affected(q));
  t.fleet=t.fleet.filter(f=>f.line!==id);
  s.vehicles=s.vehicles.filter(v=>v.line!==id);
  s.lines=s.lines.filter(l=>l.id!==id);
}
// Demolition retires vehicles physically on the deleted parcel and the deleted
// owner's fleet; surviving road journeys are rerouted by E.recalc.
export function erasePrivateBuilding(s,id,g){
  const b=s.buildings.find(b=>b.id===id);if(!b)return false;
  const t=ensureTransit(s),retired=new Set(),active=new Map(s.vehicles.filter(v=>v.fleetId).map(v=>[v.fleetId,v]));
  for(const owner of s.buildings)for(const a of owner.fleet||[]){
    const v=active.get(a.id);
    if(owner.id===id||a.carAt===id&&(!v||v.parking?.building===id)||v?.parking?.building===id)retired.add(a.id);
  }
  const affected=q=>retired.has(q.fleetId)||q.origin===id||q.destination===id;
  for(const f of t.fleet){for(const q of f.onboard.filter(affected))if(!retired.has(q.fleetId))recover(s,q,passengerPoint(s,q,f,g));f.onboard=f.onboard.filter(q=>!affected(q));}
  for(const q of t.waiting.filter(affected))if(!retired.has(q.fleetId))recover(s,q,passengerPoint(s,q));
  t.waiting=t.waiting.filter(q=>!affected(q));
  for(const owner of s.buildings){
    for(const q of owner.queue.filter(affected)){const a=fleetAgent(s,q.fleetId);if(a&&!retired.has(a.id)&&a.state==='queued'){a.state='parked';a.ready=s.time+2;}}
    owner.queue=owner.queue.filter(q=>!affected(q));
    owner.fleet=(owner.fleet||[]).filter(a=>!retired.has(a.id));
    for(const a of owner.fleet){if(a.reservedParking?.building===id)delete a.reservedParking;if(a.location===id&&a.state==='parked')beginRecovery(s,a,b);}
    if(owner.unreachable===id)owner.unreachable=0;
    if(owner.originCounts)delete owner.originCounts[id];if(owner.destinationCounts)delete owner.destinationCounts[id];
  }
  s.vehicles=s.vehicles.filter(v=>!retired.has(v.fleetId));
  s.stats.lost=(s.stats.lost||0)+retired.size;
  s.buildings=s.buildings.filter(x=>x.id!==id);return true;
}
// Entry reservation covers progress zero, both when spawning and crossing track boundaries.
export function railEntryFree(t,seg,id){
  const track=t.tracks.find(x=>x.id===seg?.id);if(!track)return false;
  return !t.fleet.some(o=>o.id!==id&&o.running&&o.path?.[o.trackIndex]?.id===seg.id&&(o.path[o.trackIndex].a===seg.a?o.progress<38:track.tracks===1));
}
// Acquire the entire single-track leg before leaving a scheduled stop.
// Per-segment locks alone allow two trains to meet nose-to-nose at an
// intermediate station where neither is scheduled to stop.
export function railLegFree(t,path,id){
  const single=new Set(t.tracks.filter(x=>x.tracks===1).map(x=>x.id));
  const ownSingle=path.filter(x=>single.has(x.id));
  if(!ownSingle.length)return true;
  const nodes=new Set(ownSingle.flatMap(x=>[x.a,x.b]));
  return !t.fleet.some(f=>f.id!==id&&f.running&&(f.retreat?f.path:f.path?.slice(f.trackIndex||0))?.some(x=>single.has(x.id)&&(nodes.has(x.a)||nodes.has(x.b))));
}
export function stepTransit(s,g,dt,C,route,loads){
  let t=ensureTransit(s),physical=null;
  for(let l of s.lines){
    if(l.stops.length<2)continue;
    let fs=t.fleet.filter(f=>f.line===l.id);
    while(fs.length<l.count){
      let f={
        id:s.nextId++,line:l.id,stopIndex:0,ready:s.time+fs.length*8,running:false,onboard:[],trackIndex:0,progress:0
      };
      fs.push(f);
      t.fleet.push(f)
    }for(let f of fs.slice(l.count)){
      if(f.running||f.onboard.length)continue;
      t.fleet=t.fleet.filter(x=>x.id!==f.id)
    }fs=t.fleet.filter(f=>f.line===l.id);
    l.active=fs.filter(f=>f.running).length;
    l.waiting=t.waiting.filter(q=>q.legs[q.index]?.line===l.id).length;
    expense(s,l,fs.length*dt*(l.kind==='bus'?(l.capacity===12?.95:.65):l.kind==='metro'?3.3:2.4));
 for(let f of fs){
      if(l.kind==='bus'){
        if(f.running&&!s.vehicles.some(v=>v.busId===f.id)){
          f.running=false;
          f.ready=s.time+3
        }if(f.running||s.time<f.ready)continue;
        let p=lineLeg(s,g,l,f.stopIndex,route);
        if(!p)continue;
        let e=g.edges.get(p.path[0]);
        if(!e||s.vehicles.some(v=>(v.edge===e.key||v.laneChange?.from===e.key)&&v.pos<e.entry+17||v.turn?.to===e.key||v.turn?.node===e.a||bodiesOverlap({...lanePoint(e,e.entry),kind:'bus'},{...vehiclePoint(g,v,s.time),kind:v.kind})))continue;
        physical??=occupancyIndex(g,s.parkingManeuvers?[...s.vehicles,...parkedPrivateCars(s).filter(v=>!v.towing)]:s.vehicles,s.time);
        if(!physical.free({id:f.id,kind:'bus'},lanePoint(e,e.entry)))continue;
        board(s,l,f,l.stops[f.stopIndex]);
        s.vehicles.push({
          id:s.nextId++,edge:e.key,path:p.path,index:0,pos:e.entry,speed:0,kind:'bus',goal:l.stops[(f.stopIndex+1)%l.stops.length],origin:null,destination:null,created:s.time,wait:0,travel:0,direct:0,line:l.id,busId:f.id
        });
        physical.put(s.vehicles.at(-1),lanePoint(e,e.entry));
        f.running=true;
        continue
      }
 if(!f.running){
        if(s.time<f.ready)continue;
        let p=lineLeg(s,g,l,f.stopIndex,route);
        if(!p||!railLegFree(t,p.path,f.id)||!railEntryFree(t,p.path[0],f.id))continue;
        board(s,l,f,l.stops[f.stopIndex]);
        f.path=p.path;
        f.trackIndex=0;
        f.progress=0;
        f.running=true
      }
 let seg=f.path[f.trackIndex],track=t.tracks.find(x=>x.id===seg.id);
      if(!track){
        f.running=false;
        f.ready=s.time+5;
        continue
      }
      // Legacy saves may already contain two opposing trains on consecutive
      // single-track segments. One backs to its last scheduled station,
      // provided the entire retreat path is clear. Never reset its position.
      const next=f.path[f.trackIndex+1];
      if(!f.retreat&&next&&track.tracks===1){
        const blocker=t.fleet.find(o=>o.id!==f.id&&o.running&&o.path?.[o.trackIndex]?.id===next.id&&o.path[o.trackIndex].a!==next.a&&o.path[o.trackIndex+1]?.id===seg.id);
        const retreatIds=new Set(f.path.slice(0,f.trackIndex+1).map(x=>x.id));
        if(blocker&&f.id>blocker.id&&!t.fleet.some(o=>o.id!==f.id&&o.running&&retreatIds.has(o.path?.[o.trackIndex]?.id)))f.retreat=true;
      }
      if(f.retreat){
        const step=Math.min(f.progress,TRAIN_SPEED[l.kind]*dt*.5);f.progress-=step;
        if(f.progress<=1e-8){if(f.trackIndex>0){f.trackIndex--;f.progress=f.path[f.trackIndex].len;}else{f.running=false;f.ready=s.time+12;delete f.retreat;}}
        continue;
      }
      let occupied=t.fleet.some(o=>o.id!==f.id&&o.running&&o.path?.[o.trackIndex]?.id===track.id&&o.path[o.trackIndex].a!==seg.a&&track.tracks===1);
      let leader=t.fleet.filter(o=>o.id!==f.id&&o.running&&o.path?.[o.trackIndex]?.id===track.id&&o.path[o.trackIndex].a===seg.a&&o.progress>f.progress).sort((a,b)=>a.progress-b.progress)[0];
      if(!occupied){
        let advance=TRAIN_SPEED[l.kind]*dt;
        if(leader)advance=Math.max(0,Math.min(advance,leader.progress-f.progress-38));
        if(next&&!railEntryFree(t,next,f.id))advance=Math.max(0,Math.min(advance,seg.len-Math.min(38,seg.len*.4)-f.progress));
        f.progress+=advance
      }if(f.progress>=seg.len){
        f.progress=seg.len;
        const next=f.path[f.trackIndex+1];
        if(next&&!railEntryFree(t,next,f.id))continue;
        f.trackIndex++;
        f.progress=0;
        if(f.trackIndex>=f.path.length){
          f.running=false;
          f.stopIndex=(f.stopIndex+1)%l.stops.length;
          f.ready=s.time+6;
          arrive(s,l,f,l.stops[f.stopIndex],C,g)
        }
      }
    }
  }
 let expired=t.waiting.filter(q=>s.time-q.queued>180);
  for(let q of expired)recover(s,q,passengerPoint(s,q));
  t.waiting=t.waiting.filter(q=>s.time-q.queued<=180)
}
export function trainPositions(s){
  let t=ensureTransit(s);
  return t.fleet.flatMap(f=>{
    let l=s.lines.find(x=>x.id===f.line);
    if(!l||l.kind==='bus'||!f.running)return [];
    let seg=f.path?.[f.trackIndex],a=station(s,seg?.a),b=station(s,seg?.b);
    if(!a||!b)return [];
    let k=Math.max(0,Math.min(1,f.progress/seg.len));
    const angle=Math.atan2(b.y-a.y,b.x-a.x),offset=t.tracks.find(x=>x.id===seg.id)?.tracks===2?3:0;
    return [{
      id:f.id,line:l.id,kind:l.kind,x:a.x+(b.x-a.x)*k-Math.sin(angle)*offset,y:a.y+(b.y-a.y)*k+Math.cos(angle)*offset,angle,track:seg.id,z:l.kind==='metro'?-1:0,onboard:f.onboard.length
    }]
  })
}
export function crossings(s,g,intersect){
  let t=ensureTransit(s),out=new Map();
  for(let track of t.tracks.filter(x=>x.kind==='rail')){
    let a=station(s,track.a),b=station(s,track.b);
    if(!a||!b)continue;
    for(let e of g.edges.values()){
      if(e.z!==0||g.rs.get(e.road)?.kind==='bridge'||g.rs.get(e.road)?.kind==='tunnel')continue;
      let d=0;
      for(let i=1;
      i<e.p.length;
      i++){
        let p=e.p[i-1],q=e.p[i],hit=intersect(p,q,a,b),len=distance(p,q);
        if(hit){
          if(!out.has(e.key))out.set(e.key,[]);
          out.get(e.key).push({
            pos:d+len*hit.t,x:hit.x,y:hit.y,track:track.id
          })
        }d+=len
      }
    }
  }return out
}
export function crossingGap(g,e,v,trains){
  let gap=Infinity;
  for(let c of g.crossings?.get(e.key)||[]){
    let d=c.pos-v.pos;
    if(d>=-1&&d<100&&trains.some(t=>t.track===c.track&&distance(t,c)<65))gap=Math.min(gap,Math.max(.1,d-5))
  }return gap
}
export function buildStation(s,m,C){
  let t=ensureTransit(s),b=s.buildings.find(b=>b.id===m.building);
  if(!b)return {
    ok:false,error:'Выберите здание'
  };
  let kind=m.kind==='metro'?'metro':'rail',angle=Number(m.angle)||0;
  if(t.stations.some(x=>x.building===b.id&&x.kind===kind))return {
    ok:false,error:'Станция уже существует'
  };
  let cost=kind==='metro'?7000:3500;
  if(s.mode!=='sandbox'&&s.cash<cost)return {
    ok:false,error:'Недостаточно средств'
  };
  let p={
    id:s.nextId++,building:b.id,node:b.node,kind,x:b.x+Math.cos(angle)*35,y:b.y+Math.sin(angle)*35,angle,tracks:1
  };
  t.stations.push(p);
  if(s.mode!=='sandbox')s.cash-=cost;
  s.stats.expense+=cost;
  return {
    ok:true,id:p.id,cost
  }
}
export function buildTrack(s,m){
  let t=ensureTransit(s),a=station(s,m.a),b=station(s,m.b);
  if(!a||!b||a.id===b.id||a.kind!==b.kind)return {
    ok:false,error:'Нужны две станции одного вида'
  };
  let old=t.tracks.find(x=>x.a===a.id&&x.b===b.id||x.a===b.id&&x.b===a.id);
  let len=distance(a,b),tracks=m.tracks===2?2:1;
  if(old&&old.tracks>=tracks)return {
    ok:false,error:'Путь уже существует'
  };
  let cost=Math.ceil(len*(a.kind==='metro'?24:12)*(old?.tracks===1?.65:tracks===2?1.65:1));
  if(s.mode!=='sandbox'&&s.cash<cost)return {
    ok:false,error:'Недостаточно средств'
  };
  if(old)old.tracks=tracks;
  else t.tracks.push({
    id:s.nextId++,a:a.id,b:b.id,kind:a.kind,len,tracks
  });
  if(s.mode!=='sandbox')s.cash-=cost;
  s.stats.expense+=cost;
  return {
    ok:true,cost
  }
}
export function addRailLine(s,m){
  let kind=['rail','metro','freight'].includes(m.kind)?m.kind:'rail';
  if(!Array.isArray(m.stops)||m.stops.length<2||m.stops.some((id,i)=>id===m.stops[(i+1)%m.stops.length]||station(s,id)?.kind!==(kind==='metro'?'metro':'rail')))return {
    ok:false,error:'Выберите две или более подходящих станции'
  };
  for(let i=0;
  i<m.stops.length;
  i++)if(!railRoute(s,m.stops[i],m.stops[(i+1)%m.stops.length],kind)?.length)return {
    ok:false,error:'Нет непрерывного пути между станциями'
  };
  s.lines.push({
    id:s.nextId++,kind,name:String(m.name||'Линия '+(s.lines.length+1)).slice(0,50),stops:m.stops,count:Math.max(1,Math.min(12,m.count|0)),capacity:kind==='freight'?11:kind==='metro'?48:34,active:0,revenue:0,cost:0,trips:0,waiting:0
  });
  return {
    ok:true
  }
}
