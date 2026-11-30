import {E} from './engine.js';
import {planInterchange,buildInterchange} from './interchange.js';
import {CONFIG as C} from '../core/config.js';
import {buildStation,buildTrack,addRailLine,removeLine,ensureTransit} from './transit.js';
let s=E.initial(),g=E.graph(s),undo=[],redo=[],last=performance.now(),acc=0;
const copy=x=>structuredClone(x),send=(type,data)=>postMessage({type,...data});
function refresh(old){g=E.graph(s);const lost=E.recalc(s,g,old);for(const b of s.buildings)for(const q of b.queue)q.path=null;return lost}
function transact(fn){const backup=copy(s),old=g;let r;try{r=fn();if(!r?.ok){s=backup;g=E.graph(s);return r||{ok:false,error:'Действие не выполнено'}}const lost=refresh(old);if(s.paused){undo.push(backup);if(undo.length>60)undo.shift();redo=[]}return {...r,lost}}catch(e){s=backup;g=E.graph(s);return {ok:false,error:e.message}}}
function update(){send('state',{state:E.snapshot(s,g),undo:undo.length,redo:redo.length})}
onmessage=({data:m})=>{try{let r={ok:true};switch(m.op){
case 'new':s=E.initial(m.seed,m.mode,m.challenge,m.difficulty,m.mapSize);g=E.graph(s);E.recalc(s,g);undo=[];redo=[];acc=0;break;
case 'pause':s.paused=m.value??!s.paused;if(!s.paused){undo=[];redo=[]}break;
case 'speed':s.speed=[1,2,4].includes(m.value)?m.value:1;s.paused=false;undo=[];redo=[];break;
case 'preview':send('preview',{seq:m.seq,result:E.preview(s,m)});return;
case 'build':r=transact(()=>E.build(s,m));break;
case 'convert':case 'delete':case 'reverse':case 'restrict':case 'busLane':r=transact(()=>E.modify(s,m));break;
case 'undo':if(s.paused&&undo.length){redo.push(copy(s));s=undo.pop();g=E.graph(s)}else r={ok:false,error:'Отмена доступна только на той же паузе'};break;
case 'redo':if(s.paused&&redo.length){undo.push(copy(s));s=redo.pop();g=E.graph(s)}else r={ok:false,error:'Нет действия для повтора'};break;
case 'loan':if(s.loan||s.mode==='sandbox')r={ok:false,error:'Кредит недоступен'};else{s.cash+=20000;s.loan=24000;s.loanDue=s.time+20}break;
case 'creative':s.mode='sandbox';s.unlocks='all';s.stage=8;s.paused=true;break;
case 'unlocks':s.unlocks=m.value;s.stage=m.value==='all'?8:Math.min(8,1+C.stageTrips.slice(1).filter(x=>s.stats.trips>=x).length);break;
case 'signal':r=transact(()=>{let n=g.ns.get(m.id);if(!n)return {ok:false,error:'Узел не найден'};let approaches=new Set((g.incoming.get(n.id)||[]).map(e=>e.road));if(m.value&&(m.value.phases.length<1||m.value.phases.some(p=>!Number.isFinite(p.duration)||p.duration<5||p.duration>180||!p.roads.length||p.roads.some(id=>!approaches.has(id)))))return {ok:false,error:'Неверные фазы'};n.signal=m.value;return {ok:true}});break;
case 'turn':r=transact(()=>{let n=g.ns.get(m.id);if(!n)return {ok:false,error:'Узел не найден'};n.turns[m.in+':'+m.out]=m.allow;return {ok:true}});break;
case 'priority':r=transact(()=>{let n=g.ns.get(m.id);if(!n)return {ok:false,error:'Узел не найден'};n.priority[m.road]=m.value;return {ok:true}});break;
case 'links':r=transact(()=>{let n=g.ns.get(m.id);if(!n)return {ok:false,error:'Узел не найден'};n.links[m.from]=m.to;return {ok:true}});break;
case 'line':r=transact(()=>{if(s.stage<6&&s.unlocks!=='all')return {ok:false,error:'Автобусы открываются на этапе 6'};if(m.stops.length<2||m.stops.some(n=>!g.ns.has(n)))return {ok:false,error:'Добавьте минимум две остановки'};for(let i=0;i<m.stops.length;i++)if(E.route(g,m.stops[i],m.stops[(i+1)%m.stops.length],'bus')===null)return {ok:false,error:'Нет автобусного маршрута'};s.lines.push({id:s.nextId++,kind:'bus',name:m.name||'Линия '+(s.lines.length+1),stops:m.stops,count:Math.max(1,Math.min(40,m.count|0)),capacity:m.capacity===12?12:8,active:0,nextStop:0,nextSpawn:s.time,revenue:0,cost:0,trips:0,waiting:0});return {ok:true}});break;
case 'lineUpdate':{let l=s.lines.find(x=>x.id===m.id);if(!l)r={ok:false,error:'Линия не найдена'};else{l.count=Math.max(1,Math.min(40,m.count|0));if(l.kind==='bus')l.capacity=m.capacity===12?12:8}}break;
case 'lineDelete':removeLine(s,m.id);break;
case 'interchangePreview':send('interchangePreview',{result:planInterchange(s,E,m.id,m.style)});return;
case 'interchange':r=transact(()=>s.stage<8&&s.unlocks!=='all'?{ok:false,error:'Развязки открываются на этапе 8'}:buildInterchange(s,E,m.id,m.style));break;
case 'station':case 'track':case 'railLine':r=transact(()=>{if(s.stage<7&&s.unlocks!=='all')return {ok:false,error:'Рельсовый транспорт открывается на этапе 7'};return m.op==='station'?buildStation(s,m,C):m.op==='track'?buildTrack(s,m):addRailLine(s,m)});break;
case 'terrain':r=transact(()=>{if(s.mode!=='sandbox')return {ok:false,error:'Только творческий режим'};if(m.kind==='erase'){s.terrain=s.terrain.filter(t=>!E.inside(m,t))}else s.terrain.push({kind:m.kind,x:m.x,y:m.y,w:m.size,h:m.kind==='river'?(s.world?.height||C.height):m.size*.7});return {ok:true}});break;
case 'town':r=transact(()=>{if(s.mode!=='sandbox')return {ok:false,error:'Только творческий режим'};if(s.towns.some(t=>E.dist(t,m)<180)||s.terrain.some(t=>E.inside(m,t)))return {ok:false,error:'Занятая территория'};E.addTown(s,m.x,m.y,'Посёлок '+(s.towns.length+1));return {ok:true}});break;
case 'building':r=transact(()=>{if(s.mode!=='sandbox')return {ok:false,error:'Только творческий режим'};let n=E.locate(s,m,0).node;if(!n)return {ok:false,error:'Выберите узел дороги'};let t=s.towns.slice().sort((a,b)=>E.dist(a,n)-E.dist(b,n))[0];E.building(s,t,n,n.x+30,n.y+30,m.kind);return {ok:true}});break;
case 'serialize':send('save',{request:m.request,state:copy(s)});return;
case 'load':{let v=E.validate(m.state);s=copy(v);s.paused=true;g=E.graph(s);E.recalc(s,g);undo=[];redo=[];acc=0;break}
case 'continueChallenge':s.mode='sandbox';s.stage=8;s.unlocks='all';s.paused=true;break;
default:r={ok:false,error:'Неизвестная команда'};
}send('result',{op:m.op,result:r});update()}catch(e){send('result',{op:m.op,result:{ok:false,error:e.message}})}};
setInterval(()=>{let now=performance.now(),dt=Math.min(.25,(now-last)/1000);last=now;if(!s.paused){acc+=dt*s.speed;let start=performance.now();while(acc>=C.step){g=E.tick(s,g);acc-=C.step;if(s.paused){acc=0;break}}s.stepMs=performance.now()-start}update()},100);
update();
