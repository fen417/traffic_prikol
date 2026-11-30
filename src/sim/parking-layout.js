function basis(b,n){
  const a=Math.atan2(b.y-n.y,b.x-n.x),c=Math.cos(a),s=Math.sin(a);
  const world=(u,v)=>({x:b.x+c*u-s*v,y:b.y+s*u+c*v,z:n.z||0});
  return {a,world};
}
export function bayPose(b,n,slot){
  const {a,world}=basis(b,n),u=36+Math.floor(slot/2)*8,v=slot%2?15:-15;
  return {...world(u,v),angle:a+(v>0?1:-1)*Math.PI/2};
}
