// Road IDs belong to approaches; lane keys encode road, direction and index.
export function remapApproach(n,from,to,flip=false){
  const road=id=>Number(id)===from?to:Number(id);
  const move=k=>k.split(':').map(road).join(':');
  const lane=k=>{const [id,d,l]=k.split(':').map(Number);return [road(id),id===from&&flip?-d:d,l].join(':');};
  for(const field of ['priority','turnLanes','merge'])if(n[field])n[field]=Object.fromEntries(Object.entries(n[field]).map(([k,v])=>[road(k),v]));
  if(n.turns)n.turns=Object.fromEntries(Object.entries(n.turns).map(([k,v])=>[move(k),v]));
  if(n.links)n.links=Object.fromEntries(Object.entries(n.links).map(([k,v])=>[lane(k),v.map(lane)]));
  for(const p of n.signal?.phases||[]){p.roads=p.roads.map(road);if(p.movements)p.movements=p.movements.map(move);}
}
export function approachState(s,type){
  const map=new Map(s.nodes.map(n=>[n.id,{in:new Set(),out:new Set(),inL:new Set(),outL:new Set()}]));
  for(const r of s.roads)for(const d of [1,-1]){
    const count=d===1?type(r.type).forward:type(r.type).backward;
    const a=map.get(d===1?r.a:r.b),b=map.get(d===1?r.b:r.a);if(!a||!b||!count)continue;
    a.out.add(r.id);b.in.add(r.id);
    for(let l=0;l<count;l++){const k=r.id+':'+d+':'+l;a.outL.add(k);b.inL.add(k);}
  }return map;
}
const equal=(a,b)=>a&&a.size===b.size&&[...b].every(x=>a.has(x));
export function reconcileApproaches(s,type,before){
  const after=approachState(s,type);
  for(const n of s.nodes){
    const a=after.get(n.id),old=before.get(n.id);
    if(old&&equal(old.inL,a.inL)&&equal(old.outL,a.outL))continue;
    const valid=k=>{const [i,j]=k.split(':').map(Number);return a.in.has(i)&&a.out.has(j);};
    for(const [field,set] of [['priority',a.in],['turnLanes',a.in],['merge',a.out]])if(n[field])for(const k of Object.keys(n[field]))if(!set.has(+k))delete n[field][k];
    for(const k of Object.keys(n.turns||{}))if(!valid(k))delete n.turns[k];
    for(const k of Object.keys(n.links||{})){if(!a.inL.has(k))delete n.links[k];else{n.links[k]=n.links[k].filter(l=>a.outL.has(l));if(!n.links[k].length)delete n.links[k];}}
    if(!n.signal)continue;
    const phases=[];
    for(const p of n.signal.phases){
      p.roads=[...new Set(p.roads.filter(id=>a.in.has(id)))];
      if(p.movements?.length){p.movements=p.movements.filter(k=>valid(k)&&p.roads.includes(+k.split(':')[0]));if(!p.movements.length)continue;}
      if(p.roads.length)phases.push(p);
    }
    // Add isolated approach phases for newly possible movements only, not for intentionally red existing movements.
    for(const i of a.in){
      const movements=[...a.out].filter(j=>j!==i&&n.turns?.[i+':'+j]!==false&&(!old?.in.has(i)||!old?.out.has(j))&&!phases.some(p=>p.roads.includes(i)&&(!p.movements?.length||p.movements.includes(i+':'+j)))).map(j=>i+':'+j);
      if(movements.length)phases.push({duration:25,roads:[i],movements});
    }
    if(phases.length)n.signal.phases=phases;else n.signal=null;
  }
}

// Rewrite the baseline too: a split is an ID change, not a new movement.
export function remapBaseline(before,node,from,to){
  const a=before?.get(node);if(!a)return;
  for(const set of [a.in,a.out])if(set.delete(from))set.add(to);
  for(const set of [a.inL,a.outL])for(const k of [...set])if(k.startsWith(from+':')){set.delete(k);set.add(to+k.slice(String(from).length));}
}
