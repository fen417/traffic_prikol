// Persistent private fleet and trip lifecycle. Times are simulation seconds.
export function fleetCapacity(b) {
  return (b.kind === 'home' ? 8 : b.kind === 'warehouse' ? 5 : b.kind === 'industry' ? 4 : 0) * (b.level || 1);
}
export function ensurePrivateFleet(s) {
  for (const b of s.buildings) {
    b.fleet ??= [];
    while (b.fleet.length < fleetCapacity(b)) {
      const slot = b.fleet.length;
      b.fleet.push({id:s.nextId++, owner:b.id, kind:b.kind==='home'?'car':'truck',
        slot, location:b.id, carAt:b.id, state:'parked',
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
  if(!viaTransit)a.carAt=q.destination;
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
  const slots=new Map(),out=[];
  for(const b of s.buildings)for(const a of b.fleet||[]){
    if(a.state==='driving')continue;
    if(a.state==='stranded'){
      if(a.stranded)out.push({...a.stranded,parked:true,blocked:true,state:'stranded'});
      continue;
    }
    const at=buildings.get(a.carAt);
    if(!at)continue;
    const n=slots.get(at.id)||0;
    slots.set(at.id,n+1);
    // Provisional parking rows. Dedicated driveway geometry is a separate pass.
    const node=nodes.get(at.node),angle=Math.atan2(at.y-(node?.y??at.y),at.x-(node?.x??at.x));
    const side=(n%5-2)*5,depth=15+Math.floor(n/5)*12;
    out.push({id:a.id,fleetId:a.id,owner:a.owner,kind:a.kind,parked:true,
      x:at.x+Math.cos(angle)*depth-Math.sin(angle)*side,
      y:at.y+Math.sin(angle)*depth+Math.cos(angle)*side,z:node?.z||0,
      angle:angle+Math.PI/2,speed:0,wait:0,travel:0,created:s.time,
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
