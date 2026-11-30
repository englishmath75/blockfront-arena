import * as T from 'three';

const shapes=new WeakMap();
function cuffGeometry(mesh){
  if(shapes.has(mesh.geometry))return shapes.get(mesh.geometry);
  const {skinIndex,skinWeight,position}=mesh.geometry.attributes;
  const bones=mesh.skeleton.bones,rest=mesh.skeleton.boneInverses;
  const p=new T.Vector3(),matrix=new T.Matrix4();
  const origin=i=>new T.Vector3().setFromMatrixPosition(matrix.copy(rest[i]).invert());
  const sides=['L','R'].map(side=>{
    const s=bones.findIndex(b=>b.name===side+'_Shoulder'),e=bones.findIndex(b=>b.name===side+'_Elbow');
    if(s<0||e<0)return null;
    const start=origin(s),axis=origin(e).sub(start);
    return {start,axis:axis.multiplyScalar(1/Math.max(.0001,axis.lengthSq()))};
  });
  const branches=bones.map(b=>{
    for(let a=b;a;a=a.parent){
      if(a.name==='L_Clavicle'||a.name==='L_Shoulder')return -1;
      if(a.name==='R_Clavicle'||a.name==='R_Shoulder')return 1;
    }
    return 0;
  });
  const weights=new Float32Array(position.count),ends=[[],[]];
  for(let i=0;i<weights.length;i++){
    let side=0;
    for(let k=0;k<4;k++)side+=branches[skinIndex.getComponent(i,k)]*skinWeight.getComponent(i,k);
    const index=side<0?0:1,arm=sides[index];
    if(!arm||Math.abs(side)<.5)continue;
    p.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix).sub(arm.start);
    const t=T.MathUtils.smoothstep(p.dot(arm.axis),.30,.87);
    // Treat vertices immediately beside the seam as part of the same rigid ring.
    const atSeam=t<.005;
    weights[i]=Math.sign(side)*(atSeam?1:1-t);
    if(atSeam)ends[index].push(i);
  }
  mesh.geometry.setAttribute('collectionCuff',new T.BufferAttribute(weights,1));
  shapes.set(mesh.geometry,ends);
  return ends;
}

// Only the proximal cut rings have to leave the picture. Translate each ring
// intact to the nearest lower/side edge; taper to zero before the forearm.
export function collectionCuffs(rig,weapon){
  const parts=[],shift=[new T.Vector2(),new T.Vector2()];
  rig.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    for(let a=mesh;a;a=a.parent)if(a===weapon)return;
    parts.push({mesh,ends:cuffGeometry(mesh)});
    for(const material of [mesh.material].flat()){
      material.customProgramCacheKey=()=>'collection-cuff-v1';
      material.onBeforeCompile=shader=>{
        shader.uniforms.leftEdge={value:shift[0]};shader.uniforms.rightEdge={value:shift[1]};
        shader.vertexShader='attribute float collectionCuff;uniform vec2 leftEdge, rightEdge;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
          mvPosition.xy+=abs(collectionCuff)*(collectionCuff<0.0?leftEdge:rightEdge);
          gl_Position=projectionMatrix*mvPosition;`);
      };
    }
  });
  const p=new T.Vector3(),matrix=new T.Matrix4();
  return camera=>{
    const m=camera.projectionMatrix.elements;
    for(const [index,delta] of shift.entries()){
      const sign=index?1:-1;
      const bottom=(m[9]-1)/m[5],edge=(m[8]+sign)/m[0];
      let down=0,out=0;
      for(const {mesh,ends} of parts){
        matrix.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
        for(const i of ends[index]){
          mesh.getVertexPosition(i,p).applyMatrix4(matrix);
          if(p.z>=-camera.near)continue;
          down=Math.max(down,p.y+bottom*p.z);
          out=Math.max(out,-sign*(p.x+edge*p.z));
        }
      }
      if(down<=out)delta.set(0,down>0?-down-.019:0);
      else delta.set(out>0?sign*(out+.019):0,0);
    }
    return shift;
  };
}
