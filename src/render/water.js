import * as T from '../../vendor/three/three.module.min.js';

// Subtle animated water surface over the existing shoreline geometry.
export function waterMaterial(){
  return new T.ShaderMaterial({
    uniforms:{uTime:{value:0},uDay:{value:1},uWarm:{value:0}},side:T.DoubleSide,
    vertexShader:`varying vec2 vMap; void main(){vec4 p=modelMatrix*vec4(position,1.0);vMap=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform float uTime,uDay,uWarm; varying vec2 vMap;
      void main(){
        float w=sin(vMap.x*.073+vMap.y*.038+uTime*.65)*.5+sin(vMap.y*.11-vMap.x*.024-uTime*.44)*.3;
        float ripple=sin(vMap.y*.38+vMap.x*.12+uTime*.85+w*1.9);
        float light=smoothstep(.87,1.,ripple)*.045;
        vec3 c=mix(vec3(.065,.19,.25),vec3(.15,.36,.40),.5+w*.15)+light;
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
    geometry.rotateX(-Math.PI/2);
    const m=new T.Mesh(geometry,material);m.position.set(x,.42,y);group.add(m);
  }
  return group;
}
