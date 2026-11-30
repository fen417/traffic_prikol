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
  name:'Труба',en:'Trumpet',goal:'Соедините три магистрали развязкой разных уровней',angles:[180,0,270],target:80,limit:470,budget:65000,stage:8,highway:true,require:'grade'
},
 {
  name:'Клевер',en:'Cloverleaf',goal:'Разделите пересекающиеся магистрали по высоте',angles:[0,90,180,270],target:85,limit:510,budget:80000,stage:8,highway:true,require:'grade'
},
 {
  name:'Ромб',en:'Diamond',goal:'Подключите местную дорогу к скоростной магистрали',angles:[0,90,180,270],target:90,limit:530,budget:75000,stage:8,highway:true,require:'grade',local:true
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
    let a=deg*Math.PI/180,r=d.offset?520+(i%2)*130:d.cascade?770:570;
    let x=center.x+Math.cos(a)*r,y=center.y+Math.sin(a)*r,t=addTown(s,x,y,['Северный','Восточный','Южный','Западный','Пригород'][i]),n=s.nodes.find(n=>n.id===t.center),p=node(s,center.x+Math.cos(a)*(d.cascade?250:200),center.y+Math.sin(a)*(d.cascade?250:200),0);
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
export function scenarioSatisfied(s,E){
  let require=s.scenario?.require;
  if(require==='bridge')return s.roads.some(r=>r.kind==='bridge');
  if(require==='grade')return s.roads.some(r=>r.z>0||r.kind==='elevated');
  if(require==='ring'){
    let rs=s.roads.filter(r=>E.type(r.type).backward===0),adj=new Map();
    for(let r of rs){
      if(!adj.has(r.a))adj.set(r.a,[]);
      adj.get(r.a).push(r.b)
    }for(let start of adj.keys()){
      let stack=[[start,[start]]];
      while(stack.length){
        let [a,path]=stack.pop();
        if(path.length>16)continue;
        for(let b of adj.get(a)||[]){
          if(b===start&&path.length>=3)return true;
          if(!path.includes(b))stack.push([b,[...path,b]])
        }
      }
    }return false
  }return true
}
export function scoreScenario(s){
  let speed=Math.min(1,s.target/Math.max(1,s.time)*3.2),budget=Math.max(0,Math.min(1,s.cash/Math.max(1,s.scenario?.budget||1))),flow=Math.min(1,(s.stats.crossTownTrips||0)/Math.max(1,s.target));
  let score=Math.round(100*(.65*flow+.20*budget+.15*speed));
  return {
    score,stars:score>=90?3:score>=75?2:1,budget:Math.round(s.cash),flow:s.stats.crossTownTrips||0
  }
}
