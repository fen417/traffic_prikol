// Triangle ownership by centroid; geometry remains intact at chunk boundaries.
export function partitionTriangles(data,size=1200){
  const chunks=new Map();
  if(data.length%18!==0)throw Error('Invalid triangle stream');
  for(let i=0;i<data.length;i+=18){
    const x=(data[i]+data[i+6]+data[i+12])/3,y=(data[i+1]+data[i+7]+data[i+13])/3;
    const key=Math.floor(x/size)+':'+Math.floor(y/size);
    let target=chunks.get(key);if(!target)chunks.set(key,target=[]);
    for(let j=0;j<18;j++)target.push(data[i+j]);
  }
  return chunks;
}
// Query only obstacles in nearby cells. Insert conservative bounds, then apply exact checks.
export class BoundsGrid{
  constructor(size=180){this.size=size;this.cells=new Map();}
  insert(value,minX,minY,maxX,maxY){
    const s=this.size;
    for(let y=Math.floor(minY/s);y<=Math.floor(maxY/s);y++)
      for(let x=Math.floor(minX/s);x<=Math.floor(maxX/s);x++){
        const key=x+':'+y;let list=this.cells.get(key);
        if(!list)this.cells.set(key,list=[]);list.push(value);
      }
  }
  at(x,y){return this.cells.get(Math.floor(x/this.size)+':'+Math.floor(y/this.size))||[];}
}
