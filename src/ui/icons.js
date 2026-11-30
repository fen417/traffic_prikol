export function icon(name){
  return '<svg class="uiIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="./assets/icons.svg#'+name+'"></use></svg>'
}
export function roadIcon(t){
  let w=64,h=44,n=t.forward+t.backward,x=9,y=4,ww=46,lw=ww/n;
  let art='<rect x="5" y="2" width="54" height="40" rx="4" fill="#788377"/><rect x="'+x+'" y="'+y+'" width="'+ww+'" height="36" rx="1" fill="'+(t.id===1?'#a59b7c':'#363f46')+'"/>';
  for(let i=1;
  i<n;
  i++){
    let xx=x+i*lw;
    art+='<path d="M'+xx+' 5V39" stroke="'+(i===t.forward&&t.backward?'#e8cb79':'#c5d1d1')+'" stroke-width="'+(i===t.forward&&t.backward?1.8:1)+'" '+(t.divided&&i===t.forward?'':'stroke-dasharray="4 4"')+'/>'
  }for(let i=0;
  i<n;
  i++){
    let xx=x+(i+.5)*lw,up=i<t.forward;
    art+='<path d="M'+xx+' '+(up?31:13)+'V'+(up?13:31)+'m-3 '+(up?3:-3)+' 3 '+(up?-3:3)+' 3 '+(up?3:-3)+'" fill="none" stroke="'+(up?'#e6ebeb':'#a7c5cb')+'" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>'
  }return '<svg class="roadThumb" viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+art+'</svg>'
}
