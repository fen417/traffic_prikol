// Shared phase calculation for 3D lamps and the 2D overlay.
export function signalColor(signal,road,time){
  const phases=signal?.phases||[],total=phases.reduce((a,p)=>a+p.duration+3,0);
  let t=total?((time+(signal.offset||0))%total+total)%total:0;
  for(const p of phases){
    if(t<p.duration+3)return !p.roads.includes(road)?'red':t>=p.duration?'yellow':'green';
    t-=p.duration+3;
  }
  return 'red';
}
