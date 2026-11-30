import * as T from 'three';

// Follow actual vertices on the cutting edge. Animated and folding weapons
// move their blade independently of the handle during an attack.
export function bladeEdge(weapon,style){
  weapon.updateWorldMatrix(true,true);
  const basis=weapon.matrixWorld.clone().invert(),v=new T.Vector3(),matrix=new T.Matrix4();
  const pivot=new T.Vector3();
  const grip=weapon.getObjectByName('Grip')??weapon.getObjectByName('Root');
  if(grip)grip.getWorldPosition(pivot).applyMatrix4(basis);
  const points=[];
  weapon.traverseVisible(mesh=>{
    const attr=mesh.geometry?.attributes.position;
    if(!mesh.isMesh||mesh.isInstancedMesh||!attr||![mesh.material].flat().some(m=>m.visible))return;
    matrix.multiplyMatrices(basis,mesh.matrixWorld);
    const stride=Math.max(1,Math.floor(attr.count/320));
    for(let vertex=0;vertex<attr.count;vertex+=stride){
      mesh.getVertexPosition(vertex,v).applyMatrix4(matrix);
      if(v.distanceToSquared(pivot)>1e-9)points.push({mesh,vertex,at:v.clone()});
    }
  });
  if(!points.length)return;
  const tip=points.reduce((a,b)=>a.at.distanceToSquared(pivot)>=b.at.distanceToSquared(pivot)?a:b);
  const near=pivot.clone().lerp(tip.at,({heavy:.62,fist:.64,fan:.58,karambit:.42,staff:.33})[style]??.31);
  const heel=points.reduce((a,b)=>a.at.distanceToSquared(near)<=b.at.distanceToSquared(near)?a:b);
  function read(point,out){
    const mesh=point.mesh;
    mesh.updateWorldMatrix(true,false);
    return mesh.getVertexPosition(point.vertex,out).applyMatrix4(mesh.matrixWorld);
  }
  return (end,start)=>{read(tip,end);read(heel,start);};
}
