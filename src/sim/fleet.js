import {bayPose} from './parking-layout.js';
// Persistent private fleet and trip lifecycle. Times are simulation seconds.
export function fleetCapacity(b) {
  return (b.kind === 'home' ? 8 : b.kind === 'warehouse' ? 5 : b.kind === 'industry' ? 4 : 0) * (b.level || 1);
}
export function occupiedSlots(s,building,except=null){
  const used=new Set();
  for(const b of s.buildings)for(const a of b.fleet||[])
    if(a.id!==except&&a.carAt===building&&!['driving','stranded'].includes(a.state)&&Number.isInteger(a.parkingSlot)&&a.parkingSlot>=0)used.add(a.parkingSlot);
  for(const b of s.buildings)for(const a of b.fleet||[])if(a.id!==except&&a.reservedParking?.building===building)used.add(a.reservedParking.slot);
  return used;
}
function freeSlot(used){
  let slot=0;while(used.has(slot))slot++;used.add(slot);return slot;
}
export function ensurePrivateFleet(s) {
  // Repair earlier v3 saves lacking stable parking slots, without moving valid ones.
  const occupied=new Map(),missing=[];
  for(const b of s.buildings)for(const a of b.fleet||[])if(a.reservedParking){const p=a.reservedParking;if(!occupied.has(p.building))occupied.set(p.building,new Set());occupied.get(p.building).add(p.slot);}
  for(const b of s.buildings)for(const a of b.fleet||[]){
    if(['driving','stranded'].includes(a.state))continue;
    if(!occupied.has(a.carAt))occupied.set(a.carAt,new Set());
    const used=occupied.get(a.carAt);
    if(!Number.isInteger(a.parkingSlot)||a.parkingSlot<0||used.has(a.parkingSlot))missing.push(a);
    else used.add(a.parkingSlot);
  }
  for(const a of missing)a.parkingSlot=freeSlot(occupied.get(a.carAt));
  for (const b of s.buildings) {
    b.fleet ??= [];
    while (b.fleet.length < fleetCapacity(b)) {
      const slot = b.fleet.length;
      if(!occupied.has(b.id))occupied.set(b.id,new Set());
      const parkingSlot=freeSlot(occupied.get(b.id));
      b.fleet.push({id:s.nextId++, owner:b.id, kind:b.kind==='home'?'car':'truck',
        slot, parkingSlot, location:b.id, carAt:b.id, state:'parked',
        ready:s.time+(b.id*17+slot*13)%55, purpose:null, trips:0});
    }
  }
}
export function fleetAgent(s,id) {
  for (const b of s.buildings) {
    const a=b.fleet?.find(a=>a.id===id);
    if(a)return a;
  }
  return null;
}
export function completePrivateTrip(s,q,viaTransit=false) {
  const a=fleetAgent(s,q.fleetId);
  if(!a)return;
  a.location=q.destination;
  if(!viaTransit){a.carAt=q.destination;a.parkingSlot=a.reservedParking?.slot??freeSlot(occupiedSlots(s,a.carAt,a.id));delete a.reservedParking;}
  a.state='parked';
  a.trips++;
  const home=a.location===a.owner;
  const dwell=home?80:a.purpose==='work'?100:a.purpose==='shop'?35:22;
  a.ready=s.time+dwell+(a.id%17);
  if(home)a.purpose=null;
}
export function parkedPrivateCars(s) {
  const buildings=new Map(s.buildings.map(b=>[b.id,b]));
  const nodes=new Map(s.nodes.map(n=>[n.id,n]));
  const out=[];
  for(const b of s.buildings)for(const a of b.fleet||[]){
    if(a.state==='driving')continue;
    if(a.state==='stranded'){
      if(a.stranded)out.push({...a.stranded,...(a.tow?towPose(a,s.time):{}),parked:true,blocked:!a.tow,towing:!!a.tow,state:'stranded'});
      continue;
    }
    const at=buildings.get(a.carAt);
    if(!at)continue;
    const n=a.parkingSlot??a.slot??0;
    const node=nodes.get(at.node)||at;
    out.push({id:a.id,fleetId:a.id,owner:a.owner,kind:a.kind,parked:true,
      parkingSlot:n,parkingBuilding:at.id,...bayPose(at,node,n),speed:0,wait:0,travel:0,created:s.time,
      origin:a.location,destination:a.owner,purpose:a.purpose,ready:a.ready,state:a.state,recovery:a.recovery});
  }
  return out;
}
export function fleetSummary(s) {
  let fleet=0,parked=0,queued=0,driving=0,transit=0,stranded=0;
  for(const b of s.buildings)for(const a of b.fleet||[]){
    fleet++;
    if(a.state==='parked')parked++;
    else if(a.state==='queued')queued++;
    else if(a.state==='driving')driving++;
    else if(a.state==='transit')transit++;
    else if(a.state==='stranded')stranded++;
  }
  return {fleet,parked,queued,driving,transit,stranded};
}

// Explicit passenger recovery: the car remains where it was parked. A timed
// service journey is visible on the map and survives saving/loading.
export function beginRecovery(s,a,from){
  const dest=s.buildings.find(b=>b.id===a.carAt);
  if(!dest)return false;
  const p=from||s.buildings.find(b=>b.id===a.location)||dest;
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
  a.recovery={from:{x:p.x,y:p.y},to:{x:dest.x,y:dest.y},building:dest.id,start:s.time,end:s.time+Math.max(8,Math.hypot(p.x-dest.x,p.y-dest.y)/2.6)};
  a.state='transit';a.ready=a.recovery.end;return true;
}
export function stepRecoveries(s){
  for(const b of s.buildings)for(const a of b.fleet||[]){
    if(!a.recovery||s.time<a.recovery.end)continue;
    a.location=a.recovery.building;delete a.recovery;a.state='parked';a.ready=s.time+2;
  }
}
export function recoveryPositions(s){
  return s.buildings.flatMap(b=>(b.fleet||[]).filter(a=>a.recovery).map(a=>{
    const r=a.recovery,t=Math.max(0,Math.min(1,(s.time-r.start)/Math.max(.001,r.end-r.start)));
    return {id:a.id,x:r.from.x+(r.to.x-r.from.x)*t,y:r.from.y+(r.to.y-r.from.y)*t,z:0,remaining:Math.max(0,r.end-s.time)};
  }));
}
// Legacy wait totals mixed elapsed transit time with stopped road time. New
// aggregates count only completed journeys measured under the new semantics.
export function recordJourney(s,created,waiting){
  const elapsed=Math.max(0,s.time-(Number.isFinite(created)?created:s.time));
  const wait=Math.min(elapsed,Math.max(0,Number.isFinite(waiting)?waiting:0));
  s.stats.timedTrips=(s.stats.timedTrips||0)+1;
  s.stats.tripTime=(s.stats.tripTime||0)+elapsed;
  s.stats.measuredWait=(s.stats.measuredWait||0)+wait;
  s.stats.wait=(s.stats.wait||0)+wait;
}

export function stepParkingRecovery(s){
  if(!s.parkingManeuvers)return;
  const byId=new Map(s.buildings.map(b=>[b.id,b])),nodes=new Map(s.nodes.map(n=>[n.id,n]));
  for(const owner of s.buildings)for(const a of owner.fleet||[]){
    if(a.state!=='stranded'||!a.stranded)continue;
    const v=a.stranded;v.strandedAt??=s.time;
    if(!a.tow&&s.time-v.strandedAt>=30){
      const b=byId.get(a.owner),n=b&&nodes.get(b.node);if(!b||!n)continue;
      const slot=freeSlot(occupiedSlots(s,b.id,a.id)),to=bayPose(b,n,slot),from=v.center||v;
      a.reservedParking={building:b.id,slot};
      a.tow={from:{x:from.x,y:from.y,z:from.z||0,angle:from.angle||0},to,building:b.id,slot,start:s.time,end:s.time+Math.max(15,Math.hypot(from.x-to.x,from.y-to.y)/8)};
    }
    if(a.tow&&s.time>=a.tow.end){
      const t=a.tow;a.carAt=t.building;a.location=t.building;a.parkingSlot=t.slot;a.state='parked';a.ready=s.time+10;
      delete a.stranded;delete a.tow;delete a.reservedParking;
    }
  }
}
export function towPose(a,time){
  const t=a.tow,u=Math.max(0,Math.min(1,(time-t.start)/Math.max(.001,t.end-t.start)));
  return {x:t.from.x+(t.to.x-t.from.x)*u,y:t.from.y+(t.to.y-t.from.y)*u,z:t.from.z+(t.to.z-t.from.z)*u+Math.sin(Math.PI*u)*1.5,angle:t.from.angle+(t.to.angle-t.from.angle)*u};
}
