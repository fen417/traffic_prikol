// Reject malformed imported state before it reaches a live simulation.
const integer=v=>Number.isSafeInteger(v)&&v>0;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const kinds=new Set(['home','office','shop','industry','warehouse']);
const roadRestrictions=new Set(['all','bus','noBus','noCar','truck','noTruck']);
const array=(v,max)=>Array.isArray(v)&&v.length<=max;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
export function validateSave(raw,C){
  if(!object(raw)||raw.version!==3)throw Error('Неподдерживаемая версия сохранения');
  let s=structuredClone(raw);
 const fail=(why)=>{
    throw Error('Некорректное сохранение: '+why)
  };
 for(let [k,max] of Object.entries({
    nodes:30000,roads:30000,buildings:5000,towns:200,vehicles:10000,lines:300,terrain:1000,history:10000
  }))if(!array(s[k],max))fail(k);
 if(!['campaign','sandbox','challenge','training'].includes(s.mode)||!finite(s.time)||s.time<0||!finite(s.cash)||!integer(s.nextId)||!object(s.stats))fail('параметры игры');
 s.world??={
    width:C.width,height:C.height
  };
  if(![C.width,18000].includes(s.world.width)||![C.height,18000].includes(s.world.height))fail('размер карты');
 let ids=new Set(),unique=(o)=>{
    if(!object(o)||!integer(o.id)||ids.has(o.id))fail('идентификатор');
    ids.add(o.id)
  },pos=o=>finite(o.x)&&finite(o.y)&&o.x>=-50&&o.y>=-50&&o.x<=s.world.width+50&&o.y<=s.world.height+50;
 for(let n of s.nodes){
    unique(n);
    if(!pos(n)||!Number.isInteger(n.z)||n.z< -3||n.z>5)fail('узел');
    for(let k of ['turns','priority','links','turnLanes','merge'])if(!object(n[k]))n[k]={
    };
    if(n.signal&&(!array(n.signal.phases,100)||n.signal.phases.some(p=>!finite(p.duration)||p.duration<1||p.duration>300||!array(p.roads,100)||p.movements&&!array(p.movements,500))))fail('светофор')
  }
 let ns=new Set(s.nodes.map(n=>n.id));
  for(let r of s.roads){
    unique(r);
    if(!ns.has(r.a)||!ns.has(r.b)||r.a===r.b||!C.roads[r.type-1]||!Number.isInteger(r.z)||r.control&&!pos(r.control))fail('дорога');
    if(!roadRestrictions.has(r.restriction))r.restriction='all';
    r.busLane=!!r.busLane
  }
 let ts=new Set();
  for(let t of s.towns){
    unique(t);
    if(!pos(t)||!ns.has(t.center))fail('поселение');
    ts.add(t.id);
    t.name=String(t.name||'Посёлок').slice(0,60);
    t.remaining=finite(t.remaining)?t.remaining:C.disconnectTime;
    t.growth=finite(t.growth)?t.growth:0
  }
 let bs=new Set(),fleetIds=new Set();
  for(let b of s.buildings){
    unique(b);
    bs.add(b.id);
    if(!pos(b)||!ns.has(b.node)||!ts.has(b.town)||!kinds.has(b.kind)||!array(b.queue,1000))fail('здание');
    b.fleet??=[];
    if(!array(b.fleet,100))fail('автопарк');
    for(const a of b.fleet){if(!integer(a.id)||fleetIds.has(a.id)||ids.has(a.id)||a.owner!==b.id||!['car','truck'].includes(a.kind)||!['parked','queued','driving','transit','stranded'].includes(a.state)||!finite(a.ready))fail('машина автопарка');fleetIds.add(a.id);if(a.recovery&&(!object(a.recovery)||!object(a.recovery.from)||!object(a.recovery.to)||!pos(a.recovery.from)||!pos(a.recovery.to)||!integer(a.recovery.building)||!finite(a.recovery.start)||!finite(a.recovery.end)||a.recovery.end<=a.recovery.start))fail('возврат пассажира');}
    b.generated=array(b.generated,3000)?b.generated:[];
    b.originCounts=object(b.originCounts)?b.originCounts:{
    };
    b.destinationCounts=object(b.destinationCounts)?b.destinationCounts:{
    };
    b.overload=finite(b.overload)?b.overload:0;
    b.level=Math.max(1,Math.min(5,b.level|0));
    b.queue=b.queue.filter(q=>object(q)&&ns.has(q.goal)&&['car','truck'].includes(q.kind)&&integer(q.id)).map(q=>({
      ...q,path:null,retry:0,created:finite(q.created)?q.created:s.time
    }))
  }
 for(let t of s.terrain)if(!object(t)||!['river','lake','mountain'].includes(t.kind)||!finite(t.x)||!finite(t.y)||!finite(t.w)||!finite(t.h)||t.w<=0||t.h<=0||t.w>18000||t.h>18000)fail('рельеф');
 s.transit??={
    stations:[],tracks:[],fleet:[],waiting:[],delivered:0,transfers:0,abandoned:0
  };
  for(let [k,max] of Object.entries({
    stations:3000,tracks:5000,fleet:5000,waiting:50000
  }))if(!array(s.transit[k],max))fail('транспорт '+k);
 let stations=new Set();
  for(let p of s.transit.stations){
    unique(p);
    stations.add(p.id);
    if(!pos(p)||!bs.has(p.building)||!ns.has(p.node)||!['rail','metro'].includes(p.kind)||!finite(p.angle))fail('станция')
  }
 let tracks=new Set();
  for(let t of s.transit.tracks){
    unique(t);
    tracks.add(t.id);
    if(!stations.has(t.a)||!stations.has(t.b)||t.a===t.b||!finite(t.len)||t.len<=0||!['rail','metro'].includes(t.kind)||![1,2].includes(t.tracks))fail('путь');
    if(t.points&&!array(t.points,100))fail('геометрия пути')
  }
 let ls=new Set();
  for(let l of s.lines){
    unique(l);
    ls.add(l.id);
    l.kind??='bus';
    let stops=l.kind==='bus'?ns:stations;
    if(!['bus','rail','metro','freight'].includes(l.kind)||!array(l.stops,300)||l.stops.length<2||l.stops.some(p=>!stops.has(p))||!integer(l.count)||l.count>40||!finite(l.capacity)||l.capacity<=0)fail('линия');
    l.name=String(l.name||'Линия').slice(0,80)
  }
 for(let f of s.transit.fleet){
    unique(f);
    if(!ls.has(f.line)||!array(f.onboard,200)||!Number.isInteger(f.stopIndex)||f.stopIndex<0||!finite(f.ready)||!finite(f.progress)||f.path&&!array(f.path,10000))fail('состав')
  }
 s.parkingManeuvers=s.mode==='sandbox'&&s.parkingManeuvers===true;
  for(const b of s.buildings)for(const a of b.fleet){delete a.reservedParking;if(a.tow){const t=a.tow;if(a.state!=='stranded'||!a.stranded||!object(t)||!object(t.from)||!object(t.to)||!pos(t.from)||!pos(t.to)||!bs.has(t.building)||(!Number.isSafeInteger(t.slot)||t.slot<0||t.slot>10000)||!finite(t.start)||!finite(t.end)||t.end<=t.start)fail('эвакуация машины');a.reservedParking={building:t.building,slot:t.slot};}}
  const parkingAgents=new Map(s.buildings.flatMap(b=>b.fleet.map(a=>[a.id,a]))),reserved=new Set();
 for(let v of s.vehicles){
    unique(v);
    if(!['car','truck','bus'].includes(v.kind)||typeof v.edge!=='string'||!array(v.path,30000)||!Number.isInteger(v.index)||!finite(v.pos)||!finite(v.speed)||!ns.has(v.goal))fail('машина');
    if(v.parking){
      const t=v.parking,agent=parkingAgents.get(v.fleetId);
      if(!s.parkingManeuvers||!agent||!object(t)||!['exit','arrival'].includes(t.phase)||!bs.has(t.building)||!Number.isInteger(t.slot)||t.slot<0||t.slot>10000||!finite(t.startAngle)||!finite(t.endAngle)||!finite(t.z)||!finite(t.zEnd)||!finite(t.len)||t.len<=0||!finite(t.progress)||t.progress<0||t.progress>t.len+.001||!array(t.pieces,12)||!t.pieces.length)fail('парковочный манёвр');
      let len=0;
      for(const part of t.pieces){
        if(!object(part)||!array(part.points,100)||part.points.length<2||part.points.some(p=>!object(p)||!pos(p))||!finite(part.len)||part.len<=0||typeof part.reverse!=='boolean')fail('траектория парковки');
        const actual=part.points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-part.points[i].x,p.y-part.points[i].y),0);
        if(Math.abs(actual-part.len)>.01)fail('длина парковки');len+=actual;
      }
      if(Math.abs(len-t.len)>.01)fail('длина манёвра');
      if(t.phase==='arrival'){const key=t.building+':'+t.slot;if(reserved.has(key)||t.building!==v.destination)fail('резервирование парковки');reserved.add(key);agent.reservedParking={building:t.building,slot:t.slot};}
      else if(t.building!==agent.carAt||t.slot!==agent.parkingSlot)fail('выезд с парковки');
    }
  }
 s.districts??=[];
  if(!array(s.districts,500))fail('районы');
  for(let d of s.districts){
    unique(d);
    if(!pos(d)||!finite(d.w)||!finite(d.h)||d.w<=0||d.h<=0||!roadRestrictions.has(d.restriction))fail('район')
  }
 for(let k of ['trips','crossTownTrips','goods','income','expense','lost','wait','distance','smooth','slow','detours','spawned','transit','gridlocks','peak','loanPaid','timedTrips','tripTime','measuredWait','measuredTransitTrips','transitTripTime','transitWaitTime','busJourneys','railJourneys','metroJourneys','freightJourneys','mixedJourneys','transitFreightTrips','transitPassengerTrips'])if(!finite(s.stats[k]))s.stats[k]=0;
 for(let k of ['spawnClock','growClock','townClock','historyClock','loan','loanDue'])if(!finite(s[k]))s[k]=0;
 s.seed=(s.seed>>>0)||417;
  s.rng=s.rng>>>0;
  s.stage=Math.max(1,Math.min(8,s.stage|0));
  s.speed=[1,2,4].includes(s.speed)?s.speed:1;
  s.nextTrip=integer(s.nextTrip)?s.nextTrip:1;
  s.nextId=Math.max(s.nextId,...ids,...fleetIds,0)+1;
  s.paused=true;
  s.version=3;
  // The previous v3 traffic model had no stop lines or continuous turn geometry.
  // Requeue road journeys once rather than clamping several bodies onto the same new lane position.
  if(s.trafficModel!==2){
    for(const a of parkingAgents.values())delete a.reservedParking;
    const byBuilding=new Map(s.buildings.map(b=>[b.id,b]));
    const byAgent=new Map(s.buildings.flatMap(b=>(b.fleet||[]).map(a=>[a.id,a])));
    const queued=new Set(s.buildings.flatMap(b=>b.queue.map(q=>q.fleetId)));
    for(const car of s.vehicles){
      const agent=byAgent.get(car.fleetId);
      if(!agent)continue;
      const from=byBuilding.get(agent.carAt)||byBuilding.get(car.origin)||byBuilding.get(agent.owner);
      const to=byBuilding.get(car.destination);
      agent.location=from.id;agent.carAt=from.id;
      if(to&&from.id!==to.id&&!queued.has(agent.id)){
        from.queue.push({id:s.nextTrip++,fleetId:agent.id,origin:from.id,destination:to.id,goal:to.node,
          kind:agent.kind,purpose:car.purpose||'return',path:null,retry:0,created:s.time});
        agent.state='queued';queued.add(agent.id);
      }else if(queued.has(agent.id))agent.state='queued';
      else{agent.state='parked';agent.ready=s.time+1;}
    }
    for(const f of s.transit.fleet){
      if(s.lines.find(l=>l.id===f.line)?.kind==='bus'){f.running=false;f.ready=s.time+1;}
    }
    s.vehicles=[];
    for(const a of byAgent.values())if(a.state==='driving'){
      a.state='parked';a.ready=s.time+1;
    }
  }
  s.trafficModel=2;
  // Optional evidence from completed journeys, introduced without changing v3.
  if(s.scenarioEvidence!==undefined)s.scenarioEvidence=(Array.isArray(s.scenarioEvidence)?s.scenarioEvidence:[]).filter(e=>object(e)&&integer(e.from)&&integer(e.to)&&array(e.roads,30000)&&e.roads.every(integer)).slice(-1000);
  for(const v of s.vehicles)if(v.usedRoads!==undefined)v.usedRoads=(Array.isArray(v.usedRoads)?v.usedRoads:[]).filter(integer).slice(0,30000);
  s.unlocks=s.unlocks==='all'?'all':'stage';
  s.difficulty=['easy','normal','hard'].includes(s.difficulty)?s.difficulty:'normal';
  return s
}
