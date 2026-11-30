import {Vector3,Quaternion,Matrix4} from 'three';

// Sample the visible skin surface in weapon space. Fingers close only when the
// animated pad is close enough to touch the body, grip or detachable magazine.
export function gripContact(rig,weapon){
  weapon.updateWorldMatrix(true,true);
  const inverse=weapon.matrixWorld.clone().invert(),local=new Matrix4(),v=new Vector3();
  const clouds=[];
  let candidates=0;
  weapon.traverse(mesh=>{
    if(!mesh.isMesh || mesh.isInstancedMesh || ![mesh.material].flat().some(m=>m.visible) || mesh.userData.plate)return;
    const count=mesh.geometry.attributes.position?.count;
    if(!count)return;
    const parents=[];
    for(let node=mesh;node && node!==weapon;node=node.parent){
      if(node.name==='Muzzle burst'||node.name==='Blade sweep')return;
      parents.push(node);
    }
    const step=Math.max(1,Math.ceil(count/100)),indices=[];
    for(let i=0;i<count;i+=step)indices.push(i);
    clouds.push({mesh,indices,parents});candidates+=indices.length;
  });
  // Distribute a fixed contact budget once. Read each surviving vertex from
  // the live pose so folding blades and skinned magazines carry their fingers.
  let sample=0;
  const stride=Math.max(1,Math.ceil(candidates/380));
  for(const cloud of clouds)cloud.indices=cloud.indices.filter(()=>sample++%stride===0);
  const surface=new Float32Array(Math.ceil(candidates/stride)*3),q=new Quaternion(),turn=new Quaternion();
  const from=new Vector3(),to=new Vector3(),current=new Vector3(),target=new Vector3(),toward=new Vector3();
  const digits=['Thumb','Index','Middle','Ring','Pinky'].flatMap(name=>['L','R'].flatMap(side=>{
    const knuckle=rig.getObjectByName(side+'_'+name+'2'), tip=rig.getObjectByName(side+'_'+name+'3');
    return knuckle && tip?[{knuckle,tip}]:[];
  }));
  const saved=digits.map(()=>new Quaternion());
  let changed=false;
  return {
    restore(){if(changed)digits.forEach(({knuckle},i)=>knuckle.quaternion.copy(saved[i]));changed=false},
    apply(progress){
      const blend=Math.min(1,Math.max(0,progress)*9,Math.max(0,1-progress)*9);
      if(!blend || !digits.length)return;
      weapon.updateWorldMatrix(true,true);
      inverse.copy(weapon.matrixWorld).invert();
      let count=0;
      for(const {mesh,indices,parents} of clouds){
        if(!indices.length || parents.some(node=>!node.visible))continue;
        local.multiplyMatrices(inverse,mesh.matrixWorld);
        for(const index of indices)mesh.getVertexPosition(index,v).applyMatrix4(local).toArray(surface,3*count++);
      }
      if(!count)return;
      changed=true;
      digits.forEach(({knuckle,tip},i)=>{
        saved[i].copy(knuckle.quaternion);
        tip.getWorldPosition(to);knuckle.getWorldPosition(from);
        v.copy(to).applyMatrix4(inverse);
        let best=.032**2,index=-1;
        for(let k=0;k<count*3;k+=3){
          const x=surface[k]-v.x,y=surface[k+1]-v.y,z=surface[k+2]-v.z;
          const d=x*x+y*y+z*z;if(d<best){best=d;index=k}
        }
        if(index<0 || best<.002**2)return;
        target.fromArray(surface,index).applyMatrix4(weapon.matrixWorld);
        current.subVectors(to,from).normalize();toward.subVectors(target,from).normalize();
        if(current.dot(toward)<.45)return;
        knuckle.parent.getWorldQuaternion(q).invert();
        turn.setFromUnitVectors(current.applyQuaternion(q),toward.applyQuaternion(q)).multiply(saved[i]);
        knuckle.quaternion.rotateTowards(turn,.22*blend*(1-Math.sqrt(best)/.032));
      });
    }
  };
}
