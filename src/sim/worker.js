import {
  E
} from './engine.js';
import {
  importMap
} from '../editor/map-format.js';
import {
  planInterchange,buildInterchange
} from './interchange.js';
import {
  CONFIG as C
} from '../core/config.js';
import {
  buildStation,buildTrack,addRailLine,removeLine,ensureTransit,erasePrivateBuilding
} from './transit.js';
let s=E.initial(),g=E.graph(s),undo=[],redo=[],last=performance.now(),acc=0,lastGraph=null,revision=0,lastHistory=null,editRevision=0;
const copy=x=>structuredClone(x),send=(type,data)=>postMessage({
  type,...data
});
function refresh(old){
  g=E.graph(s);
  const lost=E.recalc(s,g,old);
  for(const b of s.buildings)for(const q of b.queue){
    q.path=null;
    q.retry=0
  }return lost
}
function transact(fn){
  const backup=copy(s),old=g;
  let r;
  try{
    r=fn();
    if(!r?.ok){
      s=backup;
      g=E.graph(s);
      return r||{
        ok:false,error:'Действие не выполнено'
      }
    }const lost=refresh(old);
    if(s.paused){
      undo.push(backup);
      if(undo.length>60)undo.shift();
      redo=[]
    }return {
      ...r,lost
    }
  }catch(e){
    s=backup;
    g=E.graph(s);
    return {
      ok:false,error:e.message
    }
  }
}
function update(){
  if(g!==lastGraph){
    lastGraph=g;
    revision++
  }let h=s.history.at(-1),include=h!==lastHistory;
  lastHistory=h;
  send('state',{
    state:{
      ...E.snapshot(s,g,include),restartMap:undefined,imported:!!s.restartMap,revision
    },undo:undo.length,redo:redo.length,editRevision
  })
}
onmessage=({
  data:m
})=>{
  try{
    let r={
      ok:true
    };
    switch(m.op){
case 'new':lastHistory=null;
      s=E.initial(m.seed,m.mode,m.challenge,m.difficulty,m.mapSize);
      s.parkingManeuvers=m.mode==='sandbox'&&m.parkingManeuvers===true;
      g=E.graph(s);
      E.recalc(s,g);
      undo=[];
      redo=[];
      acc=0;
      break;
case 'pause':s.paused=m.value??!s.paused;
      if(!s.paused){
        undo=[];
        redo=[]
      }break;
case 'speed':s.speed=[1,2,4].includes(m.value)?m.value:1;
      s.paused=false;
      undo=[];
      redo=[];
      break;
case 'preview':send('preview',{
        seq:m.seq,result:E.preview(s,m)
      });
      return;
case 'build':r=transact(()=>E.build(s,m));
      break;
case 'convert':case 'delete':case 'reverse':case 'restrict':case 'busLane':r=transact(()=>{
        if(s.unlocks!=='all'&&(m.op==='restrict'&&s.stage<5||m.op==='busLane'&&s.stage<6))return {
          ok:false,error:'Инструмент ещё не открыт'
        };
        return E.modify(s,m)
      });
      break;
case 'undo':if(s.paused&&undo.length){
        redo.push(copy(s));
        s=undo.pop();
        g=E.graph(s)
      }else r={
        ok:false,error:'Отмена доступна только на той же паузе'
      };
      break;
case 'redo':if(s.paused&&redo.length){
        undo.push(copy(s));
        s=redo.pop();
        g=E.graph(s)
      }else r={
        ok:false,error:'Нет действия для повтора'
      };
      break;
case 'loan':if(s.loan||s.mode!=='campaign')r={
        ok:false,error:'Кредит недоступен'
      };
      else{
        s.cash+=20000;
        s.loan=24000;
        s.loanDue=s.time+20
      }break;
case 'creative':s.mode='sandbox';
      s.unlocks='all';
      s.stage=8;
      s.paused=true;
      break;
case 'unlocks':s.unlocks=m.value;
      s.stage=m.value==='all'?8:Math.min(8,1+C.stageTrips.slice(1).filter(x=>s.stats.trips>=x).length);
      break;
case 'junctionRules':r=transact(()=>{
        if(s.stage<3&&s.unlocks!=='all')return {
          ok:false,error:'Поворотные полосы открываются на этапе 3'
        };
        let n=g.ns.get(m.id);
        if(!n)return {
          ok:false,error:'Узел не найден'
        };
        n.turnLanes??={
        };
        n.merge??={
        };
        if(m.turnLane!==undefined)n.turnLanes[m.road]=!!m.turnLane;
        if(m.merge!==undefined)n.merge[m.road]=Math.max(0,Math.min(60,+m.merge||0));
        return {
          ok:true
        }
      });
      break;
case 'district':r=transact(()=>{
        s.districts??=[];
        if(m.remove){
          let before=s.districts.length;
          s.districts=s.districts.filter(d=>!E.inside(m,d));
          return before===s.districts.length?{
            ok:false,error:'Район не найден'
          }:{
            ok:true
          }
        }if(s.stage<5&&s.unlocks!=='all')return {
          ok:false,error:'Районы открываются на этапе 5'
        };
        if(!['bus','noBus','noCar','truck','noTruck'].includes(m.restriction))return {
          ok:false,error:'Выбери ограничение'
        };
        let size=Math.max(80,Math.min(1800,+m.size||400));
        s.districts.push({
          id:s.nextId++,kind:'district',x:m.x,y:m.y,w:size,h:size,restriction:m.restriction
        });
        return {
          ok:true
        }
      });
      break;
case 'turnBatch':r=transact(()=>{
        if(s.stage<4&&s.unlocks!=='all')return {
          ok:false,error:'Правила поворотов открываются на этапе 4'
        };
        let n=g.ns.get(m.id);
        if(!n)return {
          ok:false,error:'Узел не найден'
        };
        for(let [k,v] of Object.entries(m.turns||{
        }))n.turns[k]=!!v;
        return {
          ok:true
        }
      });
      break;
case 'signal':r=transact(()=>{
        if(s.stage<5&&s.unlocks!=='all')return {
          ok:false,error:'Светофоры открываются на этапе 5'
        };
        let n=g.ns.get(m.id);
        if(!n)return {
          ok:false,error:'Узел не найден'
        };
        let approaches=new Set((g.incoming.get(n.id)||[]).map(e=>e.road));
        if(m.value&&(m.value.phases.length<1||m.value.phases.some(p=>!Number.isFinite(p.duration)||p.duration<5||p.duration>180||!p.roads.length||p.roads.some(id=>!approaches.has(id)))))return {
          ok:false,error:'Неверные фазы'
        };
        if(m.value){
          let inc=g.incoming.get(n.id)||[],out=g.out.get(n.id)||[];
          for(let p of m.value.phases){
            let moves=[];
            for(let a of inc.filter(x=>x.l===0&&p.roads.includes(x.road)))for(let b of out.filter(x=>x.l===0&&x.road!==a.road)){
              let key=a.road+':'+b.road;
              if((!p.movements?.length||p.movements.includes(key))&&E.turnOK(g,a,b,'car'))moves.push({
                key,from:a.road,to:b.road,a:E.at(a.p,Math.max(0,a.len-18)),b:E.at(b.p,Math.min(18,b.len))
              })
            }if(!moves.length)return {
              ok:false,error:'Фаза без разрешённых движений'
            };
            for(let i=0;
            i<moves.length;
            i++)for(let j=i+1;
            j<moves.length;
            j++){
              let a=moves[i],b=moves[j];
              if(a.from===b.from)continue;
              if(a.to===b.to||E.intersect(a.a,a.b,b.a,b.b))return {
                ok:false,error:'Конфликт движений '+a.key+' и '+b.key
              }
            }
          }
        }n.signal=m.value;
        return {
          ok:true
        }
      });
      break;
case 'turn':r=transact(()=>{
        if(s.stage<4&&s.unlocks!=='all')return {
          ok:false,error:'Правила поворотов открываются на этапе 4'
        };
        let n=g.ns.get(m.id);
        if(!n)return {
          ok:false,error:'Узел не найден'
        };
        n.turns[m.in+':'+m.out]=m.allow;
        return {
          ok:true
        }
      });
      break;
case 'priority':r=transact(()=>{
        if(s.stage<3&&s.unlocks!=='all')return {
          ok:false,error:'Приоритеты открываются на этапе 3'
        };
        let n=g.ns.get(m.id);
        if(!n)return {
          ok:false,error:'Узел не найден'
        };
        n.priority[m.road]=m.value;
        return {
          ok:true
        }
      });
      break;
case 'links':r=transact(()=>{
        if(s.stage<4&&s.unlocks!=='all')return {
          ok:false,error:'Связи полос открываются на этапе 4'
        };
        let n=g.ns.get(m.id);
        if(!n)return {
          ok:false,error:'Узел не найден'
        };
        n.links[m.from]=m.to;
        return {
          ok:true
        }
      });
      break;
case 'line':r=transact(()=>{
        if(s.stage<6&&s.unlocks!=='all')return {
          ok:false,error:'Автобусы открываются на этапе 6'
        };
        if(!Array.isArray(m.stops)||m.stops.length<2||m.stops.some((n,i)=>!g.ns.has(n)||n===m.stops[(i+1)%m.stops.length]))return {
          ok:false,error:'Добавьте минимум две остановки'
        };
        for(let i=0;
        i<m.stops.length;
        i++)if(E.route(g,m.stops[i],m.stops[(i+1)%m.stops.length],'bus')===null)return {
          ok:false,error:'Нет автобусного маршрута'
        };
        s.lines.push({
          id:s.nextId++,kind:'bus',name:m.name||'Линия '+(s.lines.length+1),stops:m.stops,count:Math.max(1,Math.min(40,m.count|0)),capacity:m.capacity===12?12:8,active:0,nextStop:0,nextSpawn:s.time,revenue:0,cost:0,trips:0,waiting:0
        });
        return {
          ok:true
        }
      });
      break;
case 'lineUpdate':r=transact(()=>{
        const l=s.lines.find(x=>x.id===m.id);
        if(!l)return {ok:false,error:'Линия не найдена'};
        l.count=Math.max(1,Math.min(l.kind==='bus'?40:12,m.count|0));
        if(l.kind==='bus')l.capacity=m.capacity===12?12:8;
        return {ok:true};
      });break;
case 'lineDelete':r=transact(()=>{
        if(!s.lines.some(l=>l.id===m.id))return {ok:false,error:'Линия не найдена'};
        removeLine(s,m.id,g);return {ok:true};
      });break;
case 'interchangePreview':send('interchangePreview',{
        result:s.stage<8&&s.unlocks!=='all'?{ok:false,error:'Развязки открываются на этапе 8'}:planInterchange(s,E,m.id,m.style)
      });
      return;
case 'interchange':r=transact(()=>s.stage<8&&s.unlocks!=='all'?{
        ok:false,error:'Развязки открываются на этапе 8'
      }:buildInterchange(s,E,m.id,m.style));
      break;
case 'station':case 'track':case 'railLine':r=transact(()=>{
        if(s.stage<7&&s.unlocks!=='all')return {
          ok:false,error:'Рельсовый транспорт открывается на этапе 7'
        };
        return m.op==='station'?buildStation(s,m,C):m.op==='track'?buildTrack(s,m):addRailLine(s,m)
      });
      break;
case 'loadMap':s=importMap(m.data,E,m.mode,m.difficulty);
      g=E.graph(s);
      E.recalc(s,g);
      undo=[];
      redo=[];
      lastHistory=null;
      acc=0;
      break;
case 'blank':{
        let world=s.world?.width||3600,seed=s.seed;
        s=E.initial(seed,'sandbox',0,'normal',world);
        s.towns=[];
        s.buildings=[];
        s.nodes=[];
        s.roads=[];
        s.terrain=[];
        s.lines=[];
        s.transit=undefined;
        g=E.graph(s);
        undo=[];
        redo=[];
        lastHistory=null;
        acc=0;
        break
      }
case 'eraseBuilding':r=transact(()=>{
        if(s.mode!=='sandbox')return {
          ok:false,error:'Только творческий режим'
        };
        let b=s.buildings.find(b=>b.id===m.id);
        if(!b)return {
          ok:false,error:'Здание не найдено'
        };
        if(s.transit?.stations.some(p=>p.building===b.id))return {
          ok:false,error:'К зданию подключена станция'
        };
        erasePrivateBuilding(s,b.id,g);
        return {
          ok:true
        }
      });
      break;
case 'terrain':r=transact(()=>{
        if(s.mode!=='sandbox')return {
          ok:false,error:'Только творческий режим'
        };
        if(m.kind==='erase'){
          s.terrain=s.terrain.filter(t=>!E.inside(m,t))
        }else s.terrain.push({
          kind:m.kind,x:m.x,y:m.y,w:m.size,h:m.kind==='river'?(s.world?.height||C.height):m.size*.7
        });
        return {
          ok:true
        }
      });
      break;
case 'town':r=transact(()=>{
        if(s.mode!=='sandbox')return {
          ok:false,error:'Только творческий режим'
        };
        if(s.towns.some(t=>E.dist(t,m)<180)||s.terrain.some(t=>E.inside(m,t)))return {
          ok:false,error:'Занятая территория'
        };
        E.addTown(s,m.x,m.y,'Посёлок '+(s.towns.length+1));
        return {
          ok:true
        }
      });
      break;
case 'building':r=transact(()=>{
        if(s.mode!=='sandbox')return {
          ok:false,error:'Только творческий режим'
        };
        let n=E.locate(s,m,0).node;
        if(!n)return {
          ok:false,error:'Выберите узел дороги'
        };
        let t=s.towns.slice().sort((a,b)=>E.dist(a,n)-E.dist(b,n))[0];
        if(!t)return {
          ok:false,error:'Сначала создайте поселение'
        };
        const b=E.building(s,t,n,n.x+30,n.y+30,m.kind);
        if(!b)return {ok:false,error:'Нет свободного участка рядом с узлом'};
        return {
          ok:true
        }
      });
      break;
case 'serialize':send('save',{
        request:m.request,state:copy(s),editRevision
      });
      return;
case 'load':{
        lastHistory=null;
        let v=E.validate(m.state);
        s=copy(v);
        s.paused=true;
        g=E.graph(s);
        E.recalc(s,g);
        undo=[];
        redo=[];
        acc=0;
        break
      }
case 'restart':{
        const original=s.restartMap;
        const v=original?importMap(original.map,E,original.mode,original.difficulty):E.initial(s.seed,s.mode,s.challenge,s.difficulty,s.world?.width);
        if(!original)v.parkingManeuvers=s.mode==='sandbox'&&s.parkingManeuvers===true;
        s=v;g=E.graph(s);E.recalc(s,g);undo=[];redo=[];acc=0;lastHistory=null;break;
      }
case 'continueChallenge':s.mode='sandbox';
      s.stage=8;
      s.unlocks='all';
      s.paused=true;
      break;
default:r={
        ok:false,error:'Неизвестная команда'
      };
    }if(r.ok&&!['pause','speed','new','load','loadMap','restart'].includes(m.op))editRevision++;
    send('result',{
      op:m.op,result:r,time:s.time,editRevision
    });
    update()
  }catch(e){
    send('result',{
      op:m.op,result:{
        ok:false,error:e.message
      }
    })
  }
};
setInterval(()=>{
  let now=performance.now(),dt=Math.min(.25,(now-last)/1000);
  last=now;
  if(!s.paused){
    acc+=dt*s.speed;
    let start=performance.now();
    while(acc>=C.step){
      g=E.tick(s,g);
      acc-=C.step;
      if(s.paused){
        acc=0;
        break
      }
    }s.stepMs=performance.now()-start
  }update()
},100);
update();
