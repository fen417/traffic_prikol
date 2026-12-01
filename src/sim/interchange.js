// Original parametric cloverleaf and trumpet templates. All preview geometry
// is emitted from the same links consumed by construction.
import {minimumCurveRadius,curvePolyline,segmentHitsTerrain,dist,length} from './geometry.js';
import {roadHitsBuilding} from './plots.js';
const fail=error=>({ok:false,error});
const angle=(a,b)=>Math.atan2(a.y-b.y,a.x-b.x);
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
function sample(a,b,c){
  const ps=c?Array.from({length:17},(_,i)=>{const t=i/16,u=1-t;return {x:u*u*a.x+2*u*t*c.x+t*t*b.x,y:u*u*a.y+2*u*t*c.y+t*t*b.y};}):[a,b];
  const len=length(ps);let d=0;
  return ps.map((p,i)=>{if(i)d+=dist(ps[i-1],p);return {...p,z:a.z+(b.z-a.z)*d/Math.max(.001,len)};});
}
export function geometricConflict(A,B){
  const pa=A.path,pb=B.path;
  for(let i=1;i<pa.length;i++)for(let j=1;j<pb.length;j++){
    const a=pa[i-1],b=pa[i],c=pb[j-1],d=pb[j],u=sub(b,a),v=sub(d,c),w=sub(c,a),k=cross(u,v);
    const check=(t,s)=>{
      const za=a.z+(b.z-a.z)*t,zb=c.z+(d.z-c.z)*s;
      if(Math.abs(za-zb)>=.8)return false;
      const ea=i===1&&t<1e-6?A.a:i===pa.length-1&&t>1-1e-6?A.b:null;
      const eb=j===1&&s<1e-6?B.a:j===pb.length-1&&s>1-1e-6?B.b:null;
      return ea===null||eb===null||ea!==eb;
    };
    if(Math.abs(k)>1e-8){
      const t=cross(w,v)/k,s=cross(w,u)/k;
      if(t>=-1e-8&&t<=1+1e-8&&s>=-1e-8&&s<=1+1e-8&&check(t,s))return true;
    }else if(Math.abs(cross(w,u))<1e-6){
      const axis=Math.abs(u.x)>Math.abs(u.y)?'x':'y';if(Math.abs(u[axis])<1e-8||Math.abs(v[axis])<1e-8)continue;
      const t0=(c[axis]-a[axis])/u[axis],t1=(d[axis]-a[axis])/u[axis],lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(1,Math.max(t0,t1));
      if(lo<=hi){for(const t of [lo,(lo+hi)/2,hi]){const s=(a[axis]+t*u[axis]-c[axis])/v[axis];if(check(t,s))return true;}}
    }
  }return false;
}
export function planInterchange(s,E,nodeId,style='compact'){
  const n=s.nodes.find(n=>n.id===nodeId);if(!n)return fail('Перекрёсток не найден');
  const rs=s.roads.filter(r=>r.a===n.id||r.b===n.id);
  if(rs.length!==3&&rs.length!==4)return fail('Нужно три или четыре подхода');
  if(style==='wide'&&rs.length!==4)return fail('Клевер требует четыре подхода');
  if(style==='trumpet'&&rs.length!==3)return fail('Труба требует три подхода');
  if(!['compact','wide','trumpet'].includes(style))return fail('Неизвестный шаблон');
  if(n.z!==0||rs.some(r=>r.z!==0||r.control||r.kind&&r.kind!=='ground'))return fail('Нужны прямые наземные подходы');
  if(s.buildings.some(b=>b.node===n.id)||s.lines.some(l=>l.kind==='bus'&&l.stops.includes(n.id))||s.transit?.stations.some(p=>p.node===n.id))return fail('Узел используется зданием или транспортной линией');
  const arms=rs.map(r=>{
    const other=s.nodes.find(p=>p.id===(r.a===n.id?r.b:r.a)),t=E.type(r.type),len=dist(other,n);
    return {road:r.id,other,angle:angle(other,n),len,type:r.type,in:r.b===n.id?t.forward>0:t.backward>0,out:r.a===n.id?t.forward>0:t.backward>0};
  });
  if(arms.some(a=>a.other.z!==0||!a.in||!a.out))return fail('Шаблону нужны двусторонние подходы на земле');
  let pair=[0,1],score=0;
  for(let i=0;i<arms.length;i++)for(let j=i+1;j<arms.length;j++){const v=Math.abs(delta(arms[i].angle,arms[j].angle));if(v>score){score=v;pair=[i,j];}}
  if(Math.PI-score>.13)return fail('Основная магистраль должна быть почти прямой');
  // Use actual approach directions, but require a near-orthogonal crossing.
  let lower=arms.map((_,i)=>i).filter(i=>!pair.includes(i));
  if(lower.some(i=>Math.abs(Math.abs(delta(arms[i].angle,arms[pair[0]].angle))-Math.PI/2)>.13)||lower.length===2&&Math.PI-Math.abs(delta(arms[lower[0]].angle,arms[lower[1]].angle))>.13)return fail('Подходы должны быть почти перпендикулярны');
  const near=40,outer=style==='wide'?340:320;
  if(arms.some(a=>a.len<outer+35))return fail('Недостаточная длина подходов: нужно не менее '+(outer+35)+' м');
  const unit=arms.map(a=>({x:Math.cos(a.angle),y:Math.sin(a.angle)}));
  const trumpet=arms.length===3;
  if(trumpet){const u=unit[lower[0]];unit.push({x:-u.x,y:-u.y});lower.push(3);}
  const p=(i,d,j=null,e=0)=>({x:n.x+unit[i].x*d+(j===null?0:unit[j].x*e),y:n.y+unit[i].y*d+(j===null?0:unit[j].y*e)});
  const points=[],links=[],addPoint=(p,z)=>{points.push({...p,z});return points.length-1;};
  const outerIds=arms.map((a,i)=>addPoint(p(i,outer),0));
  const innerIds=unit.map((u,i)=>addPoint(p(i,near),pair.includes(i)?1:0));
  const add=(a,b,type,control=null,role='main')=>links.push({a,b,type,control,z:Math.max(points[a].z,points[b].z),role});
  // Preserve the road class on approaches; the central corridor uses the narrower of the pair.
  for(let i=0;i<arms.length;i++)add(outerIds[i],innerIds[i],arms[i].type);
  const mainType=(a,b)=>E.type(arms[a].type).width<=E.type(arms[b].type).width?arms[a].type:arms[b].type;
  add(innerIds[pair[0]],innerIds[pair[1]],mainType(...pair));
  add(innerIds[lower[0]],innerIds[lower[1]],trumpet?arms[lower[0]].type:mainType(...lower));
  const loop=(u,v)=>{
    // Three quadratic quarters with tangent continuity, clockwise traffic.
    const a=innerIds[u],b=innerIds[v],z=points[a].z;
    const q1=addPoint(p(u,2*near,v,near),z),q2=addPoint(p(u,near,v,2*near),points[b].z);
    add(a,q1,4,p(u,2*near),'loop');add(q1,q2,4,p(u,2*near,v,2*near),'loop');add(q2,b,4,p(v,2*near),'loop');
  };
  const order=unit.map((u,i)=>i).sort((a,b)=>Math.atan2(unit[a].y,unit[a].x)-Math.atan2(unit[b].y,unit[b].x));
  const missing=trumpet?3:-1;
  for(let k=0;k<order.length;k++){
    const u=order[k],v=order[(k+1)%order.length];
    if(u!==missing&&v!==missing)add(outerIds[v],outerIds[u],4,{x:n.x,y:n.y},'right');
    if(!trumpet)loop(u,v);
    else if(v===missing)loop(u,v);
    else if(u===lower[0])add(innerIds[u],innerIds[v],4,{x:n.x,y:n.y},'direct');
  }
  // With the stem immediately before the missing arm's opposite main leg,
  // the direct left turn is from the stem to its clockwise predecessor.
  if(trumpet&&!links.some(l=>l.role==='direct'))return fail('Не удалось подобрать направление съезда');
  let cost=0;const ghost=[],geometry=[];
  const bounds=E.bounds(s),ns=new Map(s.nodes.map(n=>[n.id,n]));
  for(const l of links){
    const a=points[l.a],b=points[l.b],t=E.type(l.type),path=sample(a,b,l.control),len=length(path),fine=curvePolyline(a,b,l.control);
    if(minimumCurveRadius(a,b,l.control)+1e-6<t.radius)return fail('Недостаточный радиус съезда');
    if(len<10||Math.abs(a.z-b.z)*6/len>t.grade+1e-8)return fail('Недопустимый уклон съезда');
    if(fine.some(p=>p.x<0||p.y<0||p.x>bounds.width||p.y>bounds.height))return fail('Съезд за границей карты');
    if(s.terrain.some(t=>fine.slice(1).some((p,i)=>segmentHitsTerrain(fine[i],p,t))))return fail('Конфликт с рельефом');
    if(s.buildings.some(b=>roadHitsBuilding(fine,t.width,b,ns.get(b.node),0)))return fail('Съезд пересекает здание');
    cost+=len*t.price*(l.z?2.7:1);ghost.push({points:path,z:l.z});geometry.push({...l,path});
  }
  // Compare new links with each other, retained approaches and all existing roads.
  const existing=s.roads.map(r=>{
    const i=arms.findIndex(a=>a.road===r.id),a=i>=0&&r.a===nodeId?points[outerIds[i]]:ns.get(r.a),b=i>=0&&r.b===nodeId?points[outerIds[i]]:ns.get(r.b);
    return {a:i>=0&&r.a===nodeId?outerIds[i]:'n'+r.a,b:i>=0&&r.b===nodeId?outerIds[i]:'n'+r.b,path:sample(a,b,r.control)};
  });
  for(let i=0;i<geometry.length;i++)if([...geometry.slice(0,i),...existing].some(b=>geometricConflict(geometry[i],b)))return fail('Съезды пересекаются вне общего узла или не имеют достаточного просвета');
  // The removed ground approaches were already paid for; charge the net rebuild.
  cost=Math.ceil(Math.max(0,cost-arms.reduce((sum,a)=>sum+outer*E.type(a.type).price,0)));if(s.mode!=='sandbox'&&s.cash<cost)return {...fail('Недостаточно средств'),cost,ghost};
  return {ok:true,cost,arms,points,links,ghost,style,topology:trumpet?'trumpet':'cloverleaf'};
}
export function buildInterchange(s,E,nodeId,style){
  const plan=planInterchange(s,E,nodeId,style);if(!plan.ok)return plan;
  const nodes=plan.points.map(p=>E.node(s,p.x,p.y,p.z));
  for(let i=0;i<plan.arms.length;i++){const r=s.roads.find(r=>r.id===plan.arms[i].road);if(r.a===nodeId)r.a=nodes[i].id;else r.b=nodes[i].id;}
  const id=s.nextId++;
  for(const l of plan.links){const r=E.road(s,nodes[l.a],nodes[l.b],l.type,l.control,l.z);r.kind=l.z?'elevated':'ground';r.interchangeId=id;r.interchangeTopology=plan.topology;r.interchangeRole=l.role;}
  s.nodes=s.nodes.filter(n=>n.id!==nodeId);
  if(s.mode!=='sandbox')s.cash-=plan.cost;s.stats.expense+=plan.cost;
  return {ok:true,cost:plan.cost};
}
