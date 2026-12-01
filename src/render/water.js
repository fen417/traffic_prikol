import * as T from '../../vendor/three/three.module.min.js';
// One shared shader, with per-vertex waterbody dimensions. No reflection pass.
export function waterMaterial(){
 return new T.ShaderMaterial({
  uniforms:{uTime:{value:0},uDay:{value:1},uWarm:{value:0},uDetail:{value:1}},side:T.DoubleSide,
  vertexShader:`attribute vec3 waterShape; varying vec2 vMap,vUV; varying vec3 vShape; void main(){vec4 p=modelMatrix*vec4(position,1.0);vMap=p.xz;vUV=uv;vShape=waterShape;gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader:`uniform float uTime,uDay,uWarm,uDetail; varying vec2 vMap,vUV; varying vec3 vShape;
  void main(){
    vec2 uv=vUV*2.-1.;
    float edge=vShape.z>.5?(1.-length(uv))*min(vShape.x,vShape.y)*.5:min(min(vUV.x,1.-vUV.x)*vShape.x,min(vUV.y,1.-vUV.y)*vShape.y);
    float shallow=1.-smoothstep(0.,18.,edge);
    float wave=sin(vMap.x*.075+vMap.y*.048+uTime*.65)*.5+sin(vMap.y*.13-vMap.x*.037-uTime*.42)*.3;
    float phase=vMap.y*.31+vMap.x*.17+uTime*.85+wave*2.;
    float waveAA=1.-smoothstep(.3,2.,fwidth(phase));
    float ripple=smoothstep(.84,1.,sin(phase))*waveAA*uDetail;
    vec3 c=mix(vec3(.048,.132,.18),vec3(.19,.31,.25),shallow*.80);
    c+=wave*.016+ripple*.035;
    float foam=(1.-smoothstep(.35,1.35,edge))* (.45+.35*sin(vMap.x*.26+vMap.y*.34+uTime*.65));
    c=mix(c,vec3(.43,.51,.40),foam*.42);
    c=c*uDay+vec3(.045,.018,0.)*uWarm;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`
 });
}
export function makeWater(s,material){
 const group=new T.Group();
 for(const t of s.terrain){
  let geometry=null,x=t.x,y=t.y;
  if(t.kind==='river'){geometry=new T.PlaneGeometry(t.w,t.h);x+=t.w/2;y+=t.h/2;}
  else if(t.kind==='lake'){geometry=new T.CircleGeometry(1,96);geometry.scale(t.w/2,t.h/2,1);}
  if(!geometry)continue;
  const a=new Float32Array(geometry.attributes.position.count*3);
  for(let i=0;i<a.length;i+=3){a[i]=t.w;a[i+1]=t.h;a[i+2]=t.kind==='lake'?1:0;}
  geometry.setAttribute('waterShape',new T.BufferAttribute(a,3));geometry.rotateX(-Math.PI/2);
  const m=new T.Mesh(geometry,material);m.position.set(x,.42,y);group.add(m);
 }return group;
}
