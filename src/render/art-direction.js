import * as T from '../../vendor/three/three.module.min.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function lightProfile(mode,time){
  const hour=mode==='evening'?17.5:mode==='day'?11:(7+time/60)%24;
  // Keep night readable in a strategy game, even without a street-light shadow pass.
  const elevation=Math.sin((hour-6)*Math.PI/12);
  const day=smooth(-.25,.55,elevation),warm=(1-smooth(.02,.66,elevation))*smooth(-.3,.06,elevation);
  return {hour,day,warm,ambient:.74+day*.51,direct:.16+day*1.39,
    azimuth:(hour-6)*Math.PI/12,elevation:.25+Math.max(0,elevation)*.95};
}
export function applyLight(world,mode,time,camera,zoom){
  const p=lightProfile(mode,time);
  const sun=new T.Color('#fff3d9').lerp(new T.Color('#ffb676'),p.warm*.75);
  world.sun.color.copy(sun);world.sun.intensity=p.direct;
  world.ambient.color.set('#b5cbe8').lerp(new T.Color('#e6efff'),p.day);
  world.ambient.groundColor.set('#626d73').lerp(new T.Color('#7a8869'),p.day);
  world.ambient.intensity=p.ambient;
  const x=Math.cos(p.azimuth)*440,z=Math.sin(p.azimuth)*440;
  world.sun.position.set(camera.x-x,440*p.elevation,camera.y-z);
  world.sun.target.position.set(camera.x,0,camera.y);
  world.renderer.setClearColor(new T.Color('#657d87').lerp(new T.Color('#a0b592'),p.day));
  world.waterMaterial.uniforms.uDay.value=.48+.52*p.day;
  world.waterMaterial.uniforms.uWarm.value=p.warm;
  world.terrainDetail.value=clamp((zoom-.24)/.8,0,1)*(world.detailQuality==='low'?0:1);
  return p;
}
// World-space material detail fades with zoom. No texture downloads or repeated mesh tiles.
// World-space value noise with derivative-based filtering to avoid shimmer.
const noiseGLSL=`
float mapHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float mapNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mapHash(i),mapHash(i+vec2(1,0)),f.x),mix(mapHash(i+vec2(0,1)),mapHash(i+vec2(1,1)),f.x),f.y);}
float filteredNoise(vec2 p){float footprint=max(length(dFdx(p)),length(dFdy(p)));return (mapNoise(p)-.5)*(1.-smoothstep(.25,1.2,footprint));}
`;
function detailMaterial(detail,road){
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
   shader.uniforms.uDetail=detail;
   shader.vertexShader='varying vec3 vMapDetail;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvMapDetail=(modelMatrix*vec4(position,1.0)).xyz;');
   shader.fragmentShader='varying vec3 vMapDetail; uniform float uDetail;\n'+noiseGLSL+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec2 p=vMapDetail.xz;
     float macro=filteredNoise(p*.065);
     float fine=0.,micro=0.;
     if(uDetail>.01){fine=filteredNoise(p*.57);micro=filteredNoise(p*2.1);}
     ${road?'float mask=1.-smoothstep(.12,.38,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))); diffuseColor.rgb*=1.+uDetail*mask*(macro*.12+fine*.16+micro*.12);':'diffuseColor.rgb*=1.+macro*.09+uDetail*(fine*.20+micro*.13);'}
   `);
 };
 material.customProgramCacheKey=()=>road?'interchange-road-v2':'interchange-landscape-v2';
 return material;
}
export function terrainMaterial(detail){return detailMaterial(detail,false);}
export function roadMaterial(detail){return detailMaterial(detail,true);}
export function contactTexture(){
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
  const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,5,32,32,32);
  g.addColorStop(0,'rgba(23,36,27,.57)');g.addColorStop(.48,'rgba(23,36,27,.34)');g.addColorStop(1,'rgba(23,36,27,0)');
  c.fillStyle=g;c.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}
