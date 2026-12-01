// Pure geometry helpers shared by the simulation.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),lerp=(a,b,t)=>({
  x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t
});
export function length(p){
  return p.slice(1).reduce((sum,x,i)=>sum+dist(x,p[i]),0)
}
export function at(p,d){
  for(let i=1;
  i<p.length;
  i++){
    let l=dist(p[i-1],p[i]);
    if(d<=l||i===p.length-1){
      let t=clamp(d/Math.max(l,.001),0,1);
      return {
        ...lerp(p[i-1],p[i],t),angle:Math.atan2(p[i].y-p[i-1].y,p[i].x-p[i-1].x)
      }
    }d-=l
  }return {
    ...p[0],angle:0
  }
}
export function projection(p,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/Math.max(dx*dx+dy*dy,.001),0,1),v=lerp(a,b,t);
  return {
    ...v,t,d:dist(p,v)
  }
}
export function intersect(a,b,c,d){
  let rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,k=rx*sy-ry*sx;
  if(Math.abs(k)<.00001)return null;
  let qx=c.x-a.x,qy=c.y-a.y,t=(qx*sy-qy*sx)/k,u=(qx*ry-qy*rx)/k;
  if(t>.001&&t<.999&&u>.001&&u<.999)return {
    ...lerp(a,b,t),t,u
  };
  return null
}
export function inside(p,t){
  return t.kind==="river"?p.x>=t.x&&p.x<=t.x+t.w&&p.y>=t.y&&p.y<=t.y+t.h:((p.x-t.x)/(t.w/2))**2+((p.y-t.y)/(t.h/2))**2<=1
}

// Exact minimum planar radius of a quadratic Bezier (not a polyline estimate).
export function minimumCurveRadius(a,b,c){
  if(!c)return Infinity;
  if(![a,b,c].every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))return 0;
  const ux=c.x-a.x,uy=c.y-a.y,wx=b.x-2*c.x+a.x,wy=b.y-2*c.y+a.y;
  const ww=wx*wx+wy*wy,t=ww?clamp(-(ux*wx+uy*wy)/ww,0,1):0;
  const speed=Math.hypot(ux+t*wx,uy+t*wy),cross=Math.abs(ux*wy-uy*wx);
  // Collinear retracing or a zero tangent is a cusp, not a straight road.
  if(speed<=1e-9*Math.max(1,Math.hypot(ux,uy),Math.sqrt(ww)))return 0;
  return cross?2*speed**3/cross:Infinity;
}

// Segment/terrain intersection, including narrow obstacles between sample vertices.
export function segmentHitsTerrain(a,b,t){
  if(t.kind==='river'){
    let lo=0,hi=1;
    for(const [axis,min,max] of [['x',t.x,t.x+t.w],['y',t.y,t.y+t.h]]){
      const d=b[axis]-a[axis];if(!d){if(a[axis]<min||a[axis]>max)return false;continue;}
      const u=(min-a[axis])/d,v=(max-a[axis])/d;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));if(lo>hi)return false;
    }return true;
  }
  const norm=p=>({x:(p.x-t.x)/(t.w/2),y:(p.y-t.y)/(t.h/2)});
  return projection({x:0,y:0},norm(a),norm(b)).d<=1;
}
export function curvePolyline(a,b,c,tolerance=.05){
  if(!c)return [a,b];
  const out=[a];
  function subdivide(a,c,b,depth){
    const ac=lerp(a,c,.5),cb=lerp(c,b,.5),mid=lerp(ac,cb,.5);
    if(depth>=16||dist(mid,lerp(a,b,.5))<=tolerance){out.push(b);return;}
    subdivide(a,ac,mid,depth+1);subdivide(mid,cb,b,depth+1);
  }subdivide(a,c,b,0);return out;
}
