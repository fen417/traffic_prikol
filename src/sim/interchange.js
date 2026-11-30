// Grade-separated interchange templates; construction is atomic in worker.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(a,b,t)=>({
  x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t
});
const ang=(p,o)=>Math.atan2(p.y-o.y,p.x-o.x);
const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function planInterchange(s,E,nodeId,style='compact'){
  let n=s.nodes.find(n=>n.id===nodeId);
  if(!n)return {
    ok:false,error:'Перекрёсток не найден'
  };
  let rs=s.roads.filter(r=>r.a===n.id||r.b===n.id);
  if(rs.length<3||rs.length>4)return {
    ok:false,error:'Нужно три или четыре подхода'
  };
  if(rs.some(r=>r.z!==0||r.control))return {
    ok:false,error:'Нужны прямые наземные подходы'
  };
  if(s.buildings.some(b=>b.node===n.id))return {
    ok:false,error:'К узлу подключено здание'
  };
  let radius=style==='wide'?175:style==='trumpet'?135:105;
  const minGrade=Math.min(...rs.map(r=>E.type(r.type).grade));
  radius=Math.max(radius,Math.ceil(6/minGrade/.76));
  let arms=rs.map(r=>{
    let other=s.nodes.find(p=>p.id===(r.a===n.id?r.b:r.a)),t=E.type(r.type),l=dist(n,other);
    return {
      road:r.id,other,angle:ang(other,n),x:n.x+(other.x-n.x)*radius/l,y:n.y+(other.y-n.y)*radius/l,in:r.b===n.id?t.forward>0:t.backward>0,out:r.a===n.id?t.forward>0:t.backward>0,type:r.type,len:l
    }
  });
  if(arms.some(a=>a.len<radius+35))return {
    ok:false,error:'Недостаточная длина подходов'
  };
  arms.sort((a,b)=>a.angle-b.angle);
  if(s.buildings.some(b=>dist(n,b)<radius*.94))return {
    ok:false,error:'Шаблон пересекает здания'
  };
  if(s.terrain.some(t=>arms.some(a=>E.inside(a,t))||E.inside(n,t)))return {
    ok:false,error:'Конфликт с рельефом'
  };
  if(arms.some(a=>a.x<0||a.y<0||a.x>s.world.width||a.y>s.world.height))return {
    ok:false,error:'За границей карты'
  };
  let pairs=[];
  for(let i=0;
  i<arms.length;
  i++)for(let j=i+1;
  j<arms.length;
  j++)pairs.push({
    i,j,score:Math.abs(diff(arms[i].angle,arms[j].angle))
  });
  pairs.sort((a,b)=>b.score-a.score);
  let p=pairs[0],upper=[p.i,p.j],lower=arms.map((_,i)=>i).filter(i=>!upper.includes(i));
  let points=arms.map((a,i)=>({
    x:a.x,y:a.y,z:0,arm:i
  })),links=[];
  let add=(a,b,type,z,control=null)=>links.push({
    a,b,type,z,control
  });
  let extra=(p,z)=>{
    points.push({
      ...p,z
    });
    return points.length-1
  };
 // Both directions share a single carriageway and the same ramp nodes.
 function main(a,b,z){
    if(a===undefined||b===undefined)return;
    const ab=arms[a].in&&arms[b].out,ba=arms[b].in&&arms[a].out;
    if(!ab&&!ba)return;
    const lanes=Math.max(1,Math.min(E.type(arms[a].type).forward,E.type(arms[b].type).forward));
    const tt=ab&&ba?[2,5,8,11][Math.min(4,lanes)-1]:lanes>1?6:4;
    const x=ab?a:b,y=ab?b:a;
    if(z===0){add(x,y,tt,0);return;}
    const ramp=Math.max(.55,6/(radius*E.type(tt).grade)+.015);
    const pi=extra(mix(arms[x],n,ramp),1),pj=extra(mix(arms[y],n,ramp),1);
    add(x,pi,tt,1);add(pi,pj,tt,1);add(pj,y,tt,1);
  }
 main(upper[0],upper[1],1);
  if(lower.length===2)main(lower[0],lower[1],0);
 for(let i=0;
  i<arms.length;
  i++)for(let j=0;
  j<arms.length;
  j++){
    if(i===j||!arms[i].in||!arms[j].out)continue;
    if(upper.includes(i)&&upper.includes(j)||lower.length===2&&lower.includes(i)&&lower.includes(j))continue;
    let A=arms[i],B=arms[j],turn=diff(B.angle,A.angle+Math.PI),bis={
      x:n.x+(Math.cos(A.angle)+Math.cos(B.angle))*radius*.67,y:n.y+(Math.sin(A.angle)+Math.sin(B.angle))*radius*.67
    };
    let z=turn<0?1:0;
    if(turn<-.4&&(style==='wide'||style==='trumpet')){
      let q1=extra({
        x:n.x+Math.cos(A.angle+.75)*radius*.91,y:n.y+Math.sin(A.angle+.75)*radius*.91
      },1),q2=extra({
        x:n.x+Math.cos(B.angle-.75)*radius*.91,y:n.y+Math.sin(B.angle-.75)*radius*.91
      },1);
      add(i,q1,4,1,bis);
      add(q1,q2,4,1,{
        x:2*bis.x-n.x,y:2*bis.y-n.y
      });
      add(q2,j,4,1,bis)
    }else if(z){
      // A road tagged elevated with two ground endpoints was rendered at ground level.
      // Split the inner connector at a real raised node, preserving the quadratic tangents.
      const inner=mix(n,bis,.28),c1=mix(A,inner,.5),c2=mix(inner,B,.5);
      const middle=extra(mix(c1,c2,.5),1);
      add(i,middle,4,1,c1);add(middle,j,4,1,c2);
    }else add(i,j,4,0,bis)
  }
 let cost=0,ghost=[];
  for(let l of links){
    let a=points[l.a],b=points[l.b],path=l.control?Array.from({
      length:17
    },(_,i)=>{
      let t=i/16,u=1-t;
      return {
        x:u*u*a.x+2*u*t*l.control.x+t*t*b.x,y:u*u*a.y+2*u*t*l.control.y+t*t*b.y
      }
    }):[a,b];
    let len=E.length(path);
    if(path.some(p=>p.x<0||p.y<0||p.x>s.world.width||p.y>s.world.height))return {ok:false,error:'Съезд за границей карты'};
    if(len<10)return {
      ok:false,error:'Слишком тесная геометрия'
    };
    cost+=len*E.type(l.type).price*(l.z?2.7:1);
    ghost.push({
      points:path,z:l.z
    });
    if(path.some(p=>s.buildings.some(b=>dist(b,p)<21)))return {
      ok:false,error:'Съезд пересекает здание'
    }
  }
 cost=Math.ceil(cost);
  if(s.mode!=='sandbox'&&s.cash<cost)return {
    ok:false,error:'Недостаточно средств',cost,ghost
  };
  return {
    ok:true,cost,arms,points,links,ghost,style
  }
}
export function buildInterchange(s,E,nodeId,style){
  let plan=planInterchange(s,E,nodeId,style);
  if(!plan.ok)return plan;
  let nodes=plan.points.map(p=>E.node(s,p.x,p.y,p.z));
  for(let [i,a] of plan.arms.entries()){
    let r=s.roads.find(r=>r.id===a.road);
    if(r.a===nodeId)r.a=nodes[i].id;
    else r.b=nodes[i].id
  }for(let l of plan.links){
    let r=E.road(s,nodes[l.a],nodes[l.b],l.type,l.control,l.z);
    r.kind=l.z?'elevated':'ground'
  }s.nodes=s.nodes.filter(n=>n.id!==nodeId);
  if(s.mode!=='sandbox')s.cash-=plan.cost;
  s.stats.expense+=plan.cost;
  return {
    ok:true,cost:plan.cost
  }
}
