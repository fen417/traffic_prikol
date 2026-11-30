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
      if(a.stranded)out.push({...a.stranded,parked:true,blocked:true,state:'stranded'});
      continue;
    }
    const at=buildings.get(a.carAt);
    if(!at)continue;
    const n=a.parkingSlot??a.slot??0;
    const node=nodes.get(at.node)||at;
    out.push({id:a.id,fleetId:a.id,owner:a.owner,kind:a.kind,parked:true,
      parkingSlot:n,parkingBuilding:at.id,...bayPose(at,node,n),speed:0,wait:0,travel:0,created:s.time,
      origin:a.location,destination:a.owner,purpose:a.purpose,ready:a.ready,state:a.state});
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
