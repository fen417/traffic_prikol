// Deterministic original landscape palette: broad fields, fine mottling and
// rock on the actual mountain slopes. Independent of simulation and camera.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const rgb=h=>[parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255];
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const colors={grass:rgb('789457'),meadow:rgb('a7b67a'),dry:rgb('b5a476'),forest:rgb('6a8453'),rock:rgb('99968a'),soil:rgb('9b896e')};
function hash(x,y,seed){let n=Math.imul(x+seed,374761393)^Math.imul(y+127,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
export function noise(x,y,seed){const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,a=u*u*(3-2*u),b=v*v*(3-2*v);return mix(mix(hash(ix,iy,seed),hash(ix+1,iy,seed),a),mix(hash(ix,iy+1,seed),hash(ix+1,iy+1,seed),a),b);}
export function landscapeTone(x,y,h,slope,seed){
 const large=noise(x/410,y/410,seed),mid=noise(x/95,y/95,seed+29),fine=noise(x/29,y/29,seed+71);
 const forest=noise(x/220,y/220,seed+43);
 let c=blend(colors.grass,colors.meadow,clamp(large*.85+mid*.35-.10));
 c=blend(c,colors.dry,clamp((large-.58)*1.65)*.66);
 c=blend(c,colors.forest,clamp((forest-.55)*1.7)*.56);
 const rock=clamp((slope-.12)*2.4+Math.max(0,h-35)/150);
 c=blend(c,blend(colors.soil,colors.rock,clamp(mid*.6+slope)),rock);
 return c.map(v=>clamp(v*(.94+fine*.12)));
}
export function forestDensity(x,y,seed){return clamp((noise(x/250,y/250,seed+43)-.25)*1.6)*.7+.03;}
