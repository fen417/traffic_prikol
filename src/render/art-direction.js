import * as T from '../../vendor/three/three.module.min.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function lightProfile(mode,time){
  const hour=mode==='evening'?17.5:mode==='day'?11:(7+time/60)%24;
  // Keep night readable in a strategy game, even without a street-light shadow pass.
  const elevation=Math.sin((hour-6)*Math.PI/12);
  const day=smooth(-.25,.55,elevation),warm=(1-smooth(.02,.66,elevation))*smooth(-.3,.06,elevation);
  return {hour,day,warm,ambient:.72+day*.83,direct:.16+day*1.55,
    azimuth:(hour-6)*Math.PI/12,elevation:.25+Math.max(0,elevation)*.95};
}
export function applyLight(world,mode,time,camera,zoom){
  const p=lightProfile(mode,time);
  const sun=new T.Color('#fff3d9').lerp(new T.Color('#ffb676'),p.warm*.75);
  world.sun.color.copy(sun);world.sun.intensity=p.direct;
  world.ambient.color.set('#b5cbe8').lerp(new T.Color('#f0f7ff'),p.day);
  world.ambient.groundColor.set('#626d73').lerp(new T.Color('#89936d'),p.day);
  world.ambient.intensity=p.ambient;
  const x=Math.cos(p.azimuth)*440,z=Math.sin(p.azimuth)*440;
  world.sun.position.set(camera.x-x,440*p.elevation,camera.y-z);
  world.sun.target.position.set(camera.x,0,camera.y);
  world.renderer.setClearColor(new T.Color('#657d87').lerp(new T.Color('#a0b592'),p.day));
  world.waterMaterial.uniforms.uDay.value=.48+.52*p.day;
  world.waterMaterial.uniforms.uWarm.value=p.warm;
  world.terrainDetail.value=clamp((zoom-.24)/.8,0,1);
  return p;
}
// World-space material detail fades with zoom. No texture downloads or repeated mesh tiles.
export function terrainMaterial(detail){
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uDetail=detail;
    shader.vertexShader='varying vec2 vLandscape;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLandscape=(modelMatrix*vec4(position,1.0)).xz;');
    shader.fragmentShader='varying vec2 vLandscape; uniform float uDetail;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float bands=sin(vLandscape.x*.063+sin(vLandscape.y*.021)*2.1)*sin(vLandscape.y*.052);
      float fine=sin(vLandscape.x*1.73+vLandscape.y*.91)*sin(vLandscape.y*2.17-vLandscape.x*.46);
      float grain=(bands*.045+fine*.035)*uDetail;
      diffuseColor.rgb*=1.0+grain;`);
  };
  material.customProgramCacheKey=()=> 'interchange-landscape-v1';
  return material;
}
export function contactTexture(){
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
  const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,5,32,32,32);
  g.addColorStop(0,'rgba(23,36,27,.45)');g.addColorStop(.48,'rgba(23,36,27,.29)');g.addColorStop(1,'rgba(23,36,27,0)');
  c.fillStyle=g;c.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}
