// Static map files deliberately exclude simulation time, trips and economy.
const clone=x=>structuredClone(x);
export function exportMap(s){
  return {
    kind:'interchange-map',version:1,seed:s.seed,world:clone(s.world||{
      width:3600,height:2400
    }),terrain:clone(s.terrain),nodes:s.nodes.map(n=>clone(n)),roads:s.roads.map(({
      points,len,load,...r
    })=>clone(r)),towns:s.towns.map(t=>({
      id:t.id,x:t.x,y:t.y,name:t.name,center:t.center
    })),buildings:s.buildings.map(b=>({
      id:b.id,town:b.town,node:b.node,x:b.x,y:b.y,kind:b.kind,level:b.level||1
    })),stations:clone(s.transit?.stations||[]),tracks:clone(s.transit?.tracks||[]),lines:s.lines.map(l=>({
      id:l.id,kind:l.kind||'bus',name:l.name,stops:clone(l.stops),count:l.count,capacity:l.capacity
    })),districts:clone(s.districts||[])
  }
}
export function importMap(data,E,mode='sandbox',difficulty='normal'){
  if(!data||data.kind!=='interchange-map'||data.version!==1||!['sandbox','campaign'].includes(mode)||!Array.isArray(data.nodes)||!Array.isArray(data.roads)||!Array.isArray(data.towns)||!Array.isArray(data.buildings)||!Array.isArray(data.terrain))throw Error('Некорректный файл карты');
  if(mode==='campaign'&&data.towns.length<2)throw Error('Для кампании нужны минимум два поселения');
  let s=E.initial(data.seed,mode,0,difficulty,data.world?.width);
  s.world=clone(data.world||s.world);
  s.terrain=clone(data.terrain);
  s.nodes=clone(data.nodes);
  s.roads=clone(data.roads);
  s.towns=data.towns.map(t=>({
    ...clone(t),age:0,remaining:240,connected:false,growth:0
  }));
  s.buildings=data.buildings.map(b=>({
    ...clone(b),queue:[],overload:0,unreachable:0,originCounts:{
    },destinationCounts:{
    },lastSpawn:0,generated:[]
  }));
  s.lines=(data.lines||[]).map(l=>({
    ...clone(l),active:0,revenue:0,cost:0,trips:0,waiting:0
  }));
  s.transit={
    stations:clone(data.stations||[]),tracks:clone(data.tracks||[]),fleet:[],waiting:[],delivered:0,transfers:0,abandoned:0
  };
  s.districts=clone(data.districts||[]);
  let ids=[...s.nodes,...s.roads,...s.towns,...s.buildings,...s.lines,...s.transit.stations,...s.transit.tracks,...s.districts].map(x=>x.id);
  s.nextId=Math.max(0,...ids)+1;
  const validated=E.validate(s);
  validated.restartMap={map:exportMap(validated),mode,difficulty};
  return validated
}
