import {segmentHitsTerrain,length,dist} from './geometry.js';
export const SCENARIOS=[
 {
  name:'Два берега',en:'Two towns',goal:'Соедините две независимые сети',angles:[180,0],target:30,limit:260,budget:18000,stage:2
},
 {
  name:'Три подхода',en:'Three approaches',goal:'Объедините три подхода в один узел',angles:[180,0,270],target:40,limit:300,budget:22000,stage:3
},
 {
  name:'Четыре направления',en:'Four directions',goal:'Обслужите четыре направления',angles:[0,90,180,270],target:50,limit:340,budget:26000,stage:5
},
 {
  name:'Связь пригородов',en:'Suburban links',goal:'Распределите трафик между смещёнными подходами',angles:[12,112,195,285],target:60,limit:380,budget:28000,stage:5,offset:true
},
 {
  name:'Мост через реку',en:'River crossing',goal:'Постройте мост и пропустите поток через реку',angles:[180,0],target:40,limit:320,budget:35000,stage:5,river:true,require:'bridge'
},
 {
  name:'Кольцевой узел',en:'Roundabout',goal:'Создайте кольцо из односторонних дорог',angles:[0,90,180,270],target:65,limit:420,budget:35000,stage:6,require:'ring'
},
 {
  name:'Слияние шоссе',en:'Highway merge',goal:'Организуйте безопасное слияние трёх магистралей',angles:[180,0,225],target:70,limit:420,budget:55000,stage:7,highway:true
},
 {
  name:'Труба',en:'Trumpet',goal:'Соедините три магистрали развязкой разных уровней',angles:[180,0,270],target:80,limit:470,budget:105000,stage:8,highway:true,require:'grade'
},
 {
  name:'Клевер',en:'Cloverleaf',goal:'Разделите пересекающиеся магистрали по высоте',angles:[0,90,180,270],target:85,limit:510,budget:140000,stage:8,highway:true,require:'grade'
},
 {
  name:'Ромб',en:'Diamond',goal:'Подключите местную дорогу к скоростной магистрали',angles:[0,90,180,270],target:90,limit:530,budget:110000,stage:8,highway:true,require:'grade',local:true
},
 {
  name:'Железнодорожный переезд',en:'Rail crossing',goal:'Разведите железную дорогу и автомобильные потоки',angles:[0,90,180,270],target:95,limit:560,budget:90000,stage:8,require:'grade',rail:true
},
 {
  name:'Транспортный каскад',en:'Interchange cascade',goal:'Свяжите пять поселений и два узла',angles:[0,65,145,215,290],target:120,limit:650,budget:120000,stage:8,highway:true,cascade:true
}
];
export const TRAINING=[{
  ...SCENARIOS[5],name:'Учебное кольцо',en:'Roundabout tutorial',target:8,limit:900,budget:60000
},{
  ...SCENARIOS[4],name:'Учебный мост',en:'Bridge tutorial',target:8,limit:900,budget:60000
},{
  ...SCENARIOS[8],name:'Учебная развязка',en:'Interchange tutorial',target:8,limit:1200,budget:160000
}];
export function setupScenario(s,api,training=false){
  let d=(training?TRAINING:SCENARIOS)[s.challenge]||SCENARIOS[0],{
    node,road,addTown
  }=api,center={
    x:1800,y:1200
  };
  s.scenario={
    name:d.name,en:d.en,goal:d.goal,require:d.require||null,budget:d.budget
  };
  s.target=d.target;
  s.limit=d.limit;
  s.cash=d.budget;
  s.stage=d.stage;
  s.unlocks='stage';
  let ends=[];
  for(let [i,deg] of d.angles.entries()){
    let a=deg*Math.PI/180,r=d.offset?520+(i%2)*130:d.cascade?770:d.require==='grade'&&!d.rail?730:570;
    let x=center.x+Math.cos(a)*r,y=center.y+Math.sin(a)*r,t=addTown(s,x,y,['Северный','Восточный','Южный','Западный','Пригород'][i]),n=s.nodes.find(n=>n.id===t.center),p=node(s,center.x+Math.cos(a)*(d.cascade?250:d.require==='grade'&&!d.rail?400:200),center.y+Math.sin(a)*(d.cascade?250:d.require==='grade'&&!d.rail?400:200),0);
    // Link the outer street node facing the regional road, not the centre.
    // Otherwise cardinal roads duplicate an existing local street for 105–125 m.
    const localIds=new Set(s.buildings.filter(b=>b.town===t.id&&b.node!==n.id).map(b=>b.node));
    const approach=s.nodes.filter(q=>localIds.has(q.id)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]||n;
    road(s,approach,p,d.highway&&(!d.local||i%2===0)?9:2);
    ends.push(p)
  }if(d.river)s.terrain.push({
    kind:'river',x:1760,y:0,w:80,h:2400
  });
  if(d.offset)s.terrain.push({
    kind:'mountain',x:1770,y:880,w:165,h:125
  });
  if(d.rail){
    let a=ends[1],b=ends[3],first=s.buildings.find(b=>b.town===s.towns[1].id),second=s.buildings.find(b=>b.town===s.towns[3].id);
    let p={
      id:s.nextId++,building:first.id,node:first.node,x:a.x,y:350,kind:'rail',angle:Math.PI/2,tracks:2
    },q={
      id:s.nextId++,building:second.id,node:second.node,x:b.x,y:2050,kind:'rail',angle:Math.PI/2,tracks:2
    };
    s.transit={
      stations:[p,q],tracks:[{
        id:s.nextId++,a:p.id,b:q.id,kind:'rail',tracks:2,len:1700
      }],fleet:[],waiting:[],delivered:0,transfers:0,abandoned:0
    };
    s.lines.push({
      id:s.nextId++,kind:'rail',name:'Сквозной поезд',stops:[p.id,q.id],count:2,capacity:32,active:0,revenue:0,cost:0,trips:0,waiting:0
    })
  }if(d.cascade){
    let a=node(s,1650,1200),b=node(s,1950,1200);
    road(s,a,b,9)
  }
}
// Detect structures on the actual graph, not merely road labels.
function segmentIntersection(a,b,c,d){
 const ux=b.x-a.x,uy=b.y-a.y,vx=d.x-c.x,vy=d.y-c.y,k=ux*vy-uy*vx;if(Math.abs(k)<1e-8)return null;
 const x=c.x-a.x,y=c.y-a.y,t=(x*vy-y*vx)/k,u=(x*uy-y*ux)/k;
 return t>=0&&t<=1&&u>=0&&u<=1?{t,u}:null;
}
function roadPath(s,g,r){const ps=g.geometry.get(r.id)?.p||[],a=g.ns.get(r.a),b=g.ns.get(r.b),len=length(ps);let d=0;return ps.map((p,i)=>{if(i)d+=dist(ps[i-1],p);return {...p,z:a.z+(b.z-a.z)*d/Math.max(.001,len)};});}
export function scenarioFeatureRoads(s,g,type){
 const require=s.scenario?.require,ids=new Set();
 if(!require)return ids;
 if(require==='bridge'){
   // A river-spanning connected component of actual bridge/elevated roads must reach both banks.
   for(const river of s.terrain.filter(t=>t.kind==='river')){
     const rs=s.roads.filter(r=>r.kind==='bridge'||r.kind==='elevated'||r.z>0).filter(r=>{const p=g.geometry.get(r.id)?.p||[];return p.slice(1).some((v,i)=>segmentHitsTerrain(p[i],v,river));});
     const remaining=new Set(rs);
     while(remaining.size){const first=remaining.values().next().value,group=[first],nodes=new Set([first.a,first.b]);remaining.delete(first);
       for(let changed=true;changed;){changed=false;for(const r of remaining)if(nodes.has(r.a)||nodes.has(r.b)){remaining.delete(r);group.push(r);nodes.add(r.a);nodes.add(r.b);changed=true;}}
       const points=group.flatMap(r=>g.geometry.get(r.id)?.p||[]);
       if(points.some(p=>p.x<=river.x)&&points.some(p=>p.x>=river.x+river.w))for(const r of group)ids.add(r.id);
     }
   }
 }else if(require==='ring'){
   const rs=s.roads.filter(r=>type(r.type).backward===0),out=new Map(),incoming=new Map();
   for(const r of rs){if(!out.has(r.a))out.set(r.a,[]);out.get(r.a).push(r);if(!incoming.has(r.b))incoming.set(r.b,[]);incoming.get(r.b).push(r);}
   // Strongly connected components; a roundabout has one circulating
   // carriageway and at least three distinct externally connected entries/exits.
   const unvisited=new Set([...out.keys(),...incoming.keys()]);
   function reachable(start,map,next){const seen=new Set([start]),q=[start];for(let i=0;i<q.length;i++)for(const r of map.get(q[i])||[]){const v=next(r);if(!seen.has(v)){seen.add(v);q.push(v);}}return seen;}
   while(unvisited.size){
     const root=unvisited.values().next().value,a=reachable(root,out,r=>r.b),b=reachable(root,incoming,r=>r.a);
     const component=new Set([...a].filter(n=>b.has(n)));for(const n of component)unvisited.delete(n);
     if(component.size<3)continue;
     const cycle=rs.filter(r=>component.has(r.a)&&component.has(r.b));
     if(cycle.length!==component.size||[...component].some(n=>cycle.filter(r=>r.a===n).length!==1||cycle.filter(r=>r.b===n).length!==1))continue;
     const approaches=new Set();for(const r of s.roads){if(component.has(r.a)!==component.has(r.b))approaches.add(component.has(r.a)?r.a:r.b);}
     if(approaches.size<3)continue;
     for(const r of cycle)ids.add(r.id);
   }
 }else if(require==='grade'){
   const paths=s.roads.map(r=>({r,p:roadPath(s,g,r)}));
   const crosses=(a,b)=>{for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++){
     const h=segmentIntersection(a[i-1],a[i],b[j-1],b[j]);if(!h)continue;
     const z=a[i-1].z+(a[i].z-a[i-1].z)*h.t,w=b[j-1].z+(b[j].z-b[j-1].z)*h.u;
     if(Math.abs(z-w)>=.8)return true;
   }return false;};
   const rail=s.scenario.name==='Железнодорожный переезд'||s.scenario.en==='Rail crossing';
   for(const a of paths){
     if(!a.p.some(p=>Math.abs(p.z)>.1))continue;
     if(rail){for(const track of s.transit?.tracks||[]){const p=s.transit.stations.find(x=>x.id===track.a),q=s.transit.stations.find(x=>x.id===track.b);if(p&&q&&track.kind==='rail'&&crosses(a.p,[{...p,z:0},{...q,z:0}]))ids.add(a.r.id);}}
     else if(paths.some(b=>a!==b&&crosses(a.p,b.p)))ids.add(a.r.id);
   }
 }
 return ids;
}
export function recordScenarioJourney(s,g,v,origin,destination){
 if(!s.scenario?.require||!origin||!destination||origin.town===destination.town)return;
 if(s.scenario.require==='bridge'){const a=s.towns.find(t=>t.id===origin.town),b=s.towns.find(t=>t.id===destination.town);if(!a||!b||!s.terrain.some(t=>t.kind==='river'&&(a.x<=t.x&&b.x>=t.x+t.w||b.x<=t.x&&a.x>=t.x+t.w)))return;}
 const used=(v.usedRoads||[]).filter(id=>g.scenarioRoads?.has(id));
 if(!used.length)return;
 s.scenarioEvidence??=[];
 s.scenarioEvidence.push({from:origin.town,to:destination.town,roads:[...new Set(used)]});
 if(s.scenarioEvidence.length>1000)s.scenarioEvidence.shift();
}
export function scenarioProgress(s,g){
 if(!s.scenario?.require)return {used:0,needed:0,od:0};
 const evidence=(s.scenarioEvidence||[]).filter(e=>e.roads.some(id=>g.scenarioRoads?.has(id)));
 return {used:evidence.length,needed:Math.max(2,Math.ceil(s.target*.1)),od:new Set(evidence.map(e=>e.from+':'+e.to)).size};
}
export function scenarioSatisfied(s,E,g){
 if(!s.scenario?.require)return true;
 g??=E.graph(s);
 const p=scenarioProgress(s,g);
 return p.used>=p.needed&&p.od>=Math.min(2,s.towns.length);
}
export function scoreScenario(s){
  let speed=Math.min(1,s.target/Math.max(1,s.time)*3.2),budget=Math.max(0,Math.min(1,s.cash/Math.max(1,s.scenario?.budget||1))),flow=Math.min(1,(s.stats.crossTownTrips||0)/Math.max(1,s.target));
  let score=Math.round(100*(.65*flow+.20*budget+.15*speed));
  return {
    score,stars:score>=90?3:score>=75?2:1,budget:Math.round(s.cash),flow:s.stats.crossTownTrips||0
  }
}
