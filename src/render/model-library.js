import * as T from '../../vendor/three/three.module.min.js';
import {GLTFLoader} from '../../vendor/three/loaders/GLTFLoader.js';

export const MODEL_NAMES=['car','suv','truck','bus','house-a','house-b','house-c','house-d','house-e','house-f','office','office-b','shop','shop-b','industry','warehouse','tree-oak','tree-simple','train','metro','freight','street-lamp','stop-sign','planter','fence-low','awning','parasol'];
const url=name=>new URL('../../assets/models/'+(['industry','warehouse'].includes(name)?'industrial/':['train','metro','freight'].includes(name)?'train/':'')+name+'.glb',import.meta.url).href;
export async function loadModels(){
  const loader=new GLTFLoader(),result=new Map();
  await Promise.all(MODEL_NAMES.map(async name=>{
    const gltf=await loader.loadAsync(url(name));
    const root=gltf.scene;root.updateMatrixWorld(true);
    // Bake node transforms into each primitive. Normalize all source meshes to a common footprint.
    const vehicle=['car','suv','truck','bus','train','metro','freight'].includes(name);
    const initial=new T.Box3().setFromObject(root),size=initial.getSize(new T.Vector3());
    const correction=new T.Matrix4();
    if(vehicle&&size.x>size.z)correction.makeRotationY(Math.PI/2);
    const parts=[],bounds=new T.Box3();
    root.traverse(o=>{
      if(!o.isMesh)return;
      const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(correction);
      geometry.computeBoundingBox();bounds.union(geometry.boundingBox);
      const source=o.material;
      const convert=m=>new T.MeshLambertMaterial({color:m.color||0xffffff,map:m.map||null,vertexColors:!!m.vertexColors,
        transparent:!!m.transparent,opacity:m.opacity??1,alphaTest:m.alphaTest||0,side:m.side});
      const material=Array.isArray(source)?source.map(convert):convert(source);
      parts.push({geometry,material});
    });
    if(!parts.length||bounds.isEmpty())throw Error('Empty model: '+name);
    const center=bounds.getCenter(new T.Vector3()),span=bounds.getSize(new T.Vector3());
    const transform=new T.Matrix4().makeScale(1/Math.max(.001,span.x),1/Math.max(.001,span.y),1/Math.max(.001,span.z))
      .multiply(new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
    for(const p of parts){p.geometry.applyMatrix4(transform);p.geometry.computeBoundingSphere();}
    result.set(name,parts);
  }));
  return result;
}
// Instancing keeps the number of draws dependent on model types, not vehicle count.
export class Instances{
  constructor(scene,library,name,capacity,shadows=true,staticBatch=false){
    this.count=0;this.capacity=capacity;this.scene=scene;this.meshes=[];this.staticBatch=staticBatch;
    for(const {geometry,material} of library.get(name)){
      const mesh=new T.InstancedMesh(geometry,material,capacity);
      mesh.count=0;mesh.instanceMatrix.setUsage(staticBatch?T.StaticDrawUsage:T.DynamicDrawUsage);mesh.castShadow=shadows;mesh.receiveShadow=true;
      mesh.frustumCulled=staticBatch;scene.add(mesh);this.meshes.push(mesh);
    }
  }
  begin(){this.count=0;}
  add(matrix,tint=null){
    if(this.count>=this.capacity)return;
    for(const m of this.meshes){m.setMatrixAt(this.count,matrix);if(tint)m.setColorAt(this.count,tint);}
    this.count++;
  }
  end(){for(const m of this.meshes){m.count=this.count;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;if(this.staticBatch)m.computeBoundingSphere();}}
  dispose(){for(const m of this.meshes){this.scene.remove(m);m.dispose();}}
}
