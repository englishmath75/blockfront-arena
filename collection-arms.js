import * as T from 'three';
import {reachArm} from './sova-bow.js';
import {collectionCuffs} from './collection-cuffs.js';

// Frame around the authored weapon and glove poses. Seat the shoulders just
// below the preview, using two fixed-length joints to reach the same wrists.
export function collectionArms(rig,weapon){
  const fitCuffs=collectionCuffs(rig,weapon);
  const arms=['L','R'].map((side,index)=>{
    const [upper,elbow,hand]=['Shoulder','Elbow','Hand'].map(n=>rig.getObjectByName(side+'_'+n));
    if(!upper||!elbow||!hand)return null;
    const base=upper.parent.name===side+'_Clavicle'?upper.parent:upper;
    return {base,upper,elbow,hand,sign:index?1:-1,reach:reachArm(rig,side),
      position:new T.Vector3(),
      rotations:[upper,elbow,hand].map(()=>new T.Quaternion())};
  }).filter(Boolean);
  const wrist=new T.Vector3(),offset=new T.Vector3(),ray=new T.Vector3(),target=new T.Vector3();
  const joint=new T.Vector3(),pole=new T.Vector3(),best=new T.Vector3(),ndc=new T.Vector3();
  const parent=new T.Quaternion(),orientation=new T.Quaternion(),normal=new T.Vector3();
  function pose(camera){
    for(const a of arms){
      const {upper,elbow,hand,sign}=a;
      upper.getWorldPosition(target);elbow.getWorldPosition(joint);hand.getWorldPosition(wrist);
      hand.getWorldQuaternion(orientation);
      a.position.copy(a.base.position);
      for(const [i,bone] of [upper,elbow,hand].entries())a.rotations[i].copy(bone.quaternion);
      const upperLength=joint.distanceTo(target),forearm=wrist.distanceTo(joint);
      const comfortable=.89*(upperLength+forearm);
      offset.copy(wrist).sub(camera.position);
      ndc.copy(wrist).project(camera);
      let bestScore=Infinity;
      // Intersect each framing ray with a sphere of comfortable reach. Rays
      // near the same-side wrist take priority over crossing the two forearms.
      for(const [x,y,cost] of [
        [T.MathUtils.clamp(ndc.x+sign*.49,-.92,.92),-1.55,0],
        [sign*.83,-1.45,.012],[sign*1.34,Math.min(.32,ndc.y-.46),.15],
        [T.MathUtils.clamp(ndc.x,-.92,.92),-1.43,.065]
      ]){
        ray.set(x,y,0).unproject(camera).sub(camera.position).normalize();
        const along=offset.dot(ray),across=Math.max(0,offset.lengthSq()-along*along);
        const travel=Math.max(.30,along-Math.sqrt(Math.max(0,comfortable*comfortable-across)));
        target.copy(camera.position).addScaledVector(ray,travel);
        const m=camera.projectionMatrix.elements;
        if(Math.abs(x)>1)normal.set(-sign,0,-sign*(m[8]+sign)/m[0]);
        else normal.set(0,1,(m[9]-1)/m[5]);
        normal.normalize().applyQuaternion(camera.quaternion);
        const signed=normal.dot(joint.copy(target).sub(camera.position));
        target.addScaledVector(normal,-Math.max(0,signed+.21));
        const length=target.distanceTo(wrist),excess=Math.max(0,length-comfortable);
        const score=cost+excess*5;
        if(score<bestScore){bestScore=score;best.copy(target);}
      }
      // Avoid stretching articulated armour or separating the elbow from the upper arm.
      const limit=upperLength+forearm-.002;
      if(best.distanceTo(wrist)>limit)best.sub(wrist).setLength(limit).add(wrist);
      upper.getWorldPosition(target);
      best.sub(target).add(a.base.getWorldPosition(joint));
      a.base.position.copy(a.base.parent.worldToLocal(best));
      pole.set(sign*.52,-.79,.32).applyQuaternion(camera.quaternion);
      a.reach(wrist,pole);
      hand.parent.getWorldQuaternion(parent);
      hand.quaternion.copy(parent.invert().multiply(orientation));
    }
    rig.updateMatrixWorld(true);
    return fitCuffs(camera);
  }
  function restore(){
    for(const a of arms){
      a.base.position.copy(a.position);
      for(const [i,bone] of [a.upper,a.elbow,a.hand].entries())bone.quaternion.copy(a.rotations[i]);
    }
  }
  return {pose,restore};
}
