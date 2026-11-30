import * as T from 'three';

// Each box is expressed in its joint's bind space. A skinned vertex is a
// weighted average of the joint transforms, so their union also bounds blends.
const boxesByGeometry=new WeakMap();
function jointBoxes(mesh){
  let boxes=boxesByGeometry.get(mesh.geometry);
  if(boxes)return boxes;
  boxes=[];
  const point=new T.Vector3(),attrs=mesh.geometry.attributes;
  for(let i=0;i<attrs.position.count;i++){
    point.fromBufferAttribute(attrs.position,i);
    for(let n=0;n<4;n++){
      if(!attrs.skinWeight.getComponent(i,n))continue;
      const joint=attrs.skinIndex.getComponent(i,n);
      (boxes[joint]??=new T.Box3()).expandByPoint(point);
    }
  }
  boxesByGeometry.set(mesh.geometry,boxes);
  return boxes;
}
function weaponBounds(weapon){
  const records=[],matrix=new T.Matrix4(),base=new T.Matrix4(),point=new T.Vector3();
  function corners(box,transform,include){
    for(let i=0;i<8;i++){
      point.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z);
      include(point.applyMatrix4(transform));
    }
  }
  weapon.traverse(mesh=>{
    if(!mesh.isMesh || mesh.isInstancedMesh || !mesh.geometry.attributes.position ||
       ![mesh.material].flat().some(m=>m.visible))return;
    for(let part=mesh;part;part=part.parent)if(part.name==='Muzzle burst'||part.name==='Blade sweep')return;
    const geo=mesh.geometry;
    if(!geo.boundingBox)geo.computeBoundingBox();
    records.push({mesh,joints:mesh.isSkinnedMesh?jointBoxes(mesh):null});
  });
  return (basis,include)=>{
    for(const {mesh,joints} of records){
      let node=mesh;
      while(node && node.visible)node=node.parent;
      if(node)continue;
      base.multiplyMatrices(basis,mesh.matrixWorld);
      if(!joints){corners(mesh.geometry.boundingBox,base,include);continue;}
      base.multiply(mesh.bindMatrixInverse);
      joints.forEach((rest,id)=>{
        matrix.multiplyMatrices(base,mesh.skeleton.bones[id].matrixWorld)
          .multiply(mesh.skeleton.boneInverses[id]).multiply(mesh.bindMatrix);
        corners(rest,matrix,include);
      });
    }
  };
}

// Calculate the lens shift from the complete digital weapon and the moving hands.
// A stationary eye preserves the first-person perspective. Only the framing
// follows the choreography, on a precomputed smooth path.
export function collectionCamera(view,pose,duration){
  const camera=new T.PerspectiveCamera(48,1,.012,40);
  const muzzle=view.weapon.getObjectByName('MuzzlePoint_Silencer')??view.weapon.getObjectByName('MuzzlePoint')??view.weapon.getObjectByName('Muzzle');
  const grip=view.weapon.getObjectByName('Trigger')??view.rig.getObjectByName('R_Hand');
  const back=new T.Vector3(-.95,.16,-.31).normalize();
  const focus=new T.Vector3(),tip=new T.Vector3(),root=new T.Vector3();
  if(muzzle && grip){
    const directions=[-.99,-.75,-.49,.49,.75,.99].map(yaw=>({
      back:new T.Vector3(-Math.cos(yaw),.17,Math.sin(yaw)).normalize(),score:0
    }));
    let span=0;
    // Keep the stock and muzzle separated on screen even when an inspect
    // rotates the rifle across the player's chest.
    for(const phase of [.18,.35,.52,.69,.84]){
      pose(duration*phase);muzzle.getWorldPosition(tip);grip.getWorldPosition(root);
      focus.add(root).addScaledVector(tip.sub(root),.22);
      span+=tip.length();tip.normalize();
      for(const dir of directions)dir.score+=1-Math.abs(tip.dot(dir.back));
    }
    back.copy(directions.reduce((a,b)=>a.score>=b.score?a:b).back);
    focus.multiplyScalar(.2).addScaledVector(back,.54+.60*span/5);
  }else{
    pose(duration*.42);view.rig.getObjectByName('R_Hand').getWorldPosition(focus);
    focus.addScaledVector(back,.62);
  }
  camera.lookAt(back.clone().negate());camera.updateMatrixWorld();
  const basis=camera.matrixWorldInverse.clone(),eye=focus.applyMatrix4(basis);
  const box=new T.Box3(),point=new T.Vector3();
  const measure=weaponBounds(view.weapon),hands=[];
  for(const side of ['L','R']){
    hands.push(['Hand','Index3','Middle3','Ring3','Pinky3','Thumb3']
      .map(n=>view.rig.getObjectByName(side+'_'+n)).filter(Boolean));
  }
  const depthStep=.04, keys=24, samples=[];
  let nearest=-Infinity,sections;
  function include(p){
    nearest=Math.max(nearest,p.z);
    const i=Math.floor(p.z/depthStep);
    let section=sections.get(i);
    if(!section){section=new T.Box2();sections.set(i,section);}
    section.expandByPoint(p);
  }
  function measurePose(){
    view.scene.updateMatrixWorld(true);measure(basis,include);
    for(const hand of hands){
      box.makeEmpty();for(const joint of hand)box.expandByPoint(joint.getWorldPosition(point).applyMatrix4(basis));
      if(!box.isEmpty()){
        box.expandByScalar(.035);
        for(let i=0;i<8;i++)include(point.set(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z));
      }
    }
  }
  for(let i=0;i<=keys;i++){
    pose(duration*i/keys);sections=new Map();measurePose();samples.push(sections);
  }
  pose(0);
  // A buttstock can briefly pass behind the match camera while a gun is drawn.
  const depth=Math.max(eye.z,nearest+.38);camera.position.set(eye.x,eye.y,depth).applyQuaternion(camera.quaternion);
  camera.updateMatrixWorld();
  function project(frame,d){
    const ranges=new T.Box2();
    for(const [index,section] of frame)for(const z of [index,index+1]){
      const factor=1/(d-z*depthStep);
      ranges.min.x=Math.min(ranges.min.x,(section.min.x-eye.x)*factor);
      ranges.max.x=Math.max(ranges.max.x,(section.max.x-eye.x)*factor);
      ranges.min.y=Math.min(ranges.min.y,(section.min.y-eye.y)*factor);
      ranges.max.y=Math.max(ranges.max.y,(section.max.y-eye.y)*factor);
    }
    return ranges;
  }
  let depths=depth,track=samples.map(frame=>project(frame,depth));
  const live=new Map(),center=new T.Vector2(),size=new T.Vector2();
  return (aspect,progress=0)=>{
    sections=live;live.clear();measurePose();
    const d=Math.max(depth,nearest+.38);
    if(d!==depths){depths=d;track=samples.map(frame=>project(frame,d));}
    const at=T.MathUtils.clamp(progress,0,1)*keys;
    let x=0,y=0,half=0,total=0;
    for(let i=Math.max(0,Math.floor(at)-4);i<=Math.min(keys,Math.ceil(at)+4);i++){
      const w=Math.exp(-.24*(i-at)**2);
      track[i].getCenter(center);track[i].getSize(size);
      x+=center.x*w;y+=center.y*w;half+=Math.max(size.y,size.x/aspect)*.5*w;total+=w;
    }
    x/=total;y/=total;half/=total;
    const actual=project(live,d);
    // Enclose the exact current pose as well as the smoothed window. This also
    // covers discontinuous reveals of magazines and very fast knife spins.
    half=Math.max(.095,half,(x-actual.min.x)/aspect,(actual.max.x-x)/aspect,y-actual.min.y,actual.max.y-y)/.89;
    const n=camera.near;
    camera.position.set(eye.x,eye.y,d).applyQuaternion(camera.quaternion);camera.aspect=aspect;
    camera.projectionMatrix.makePerspective((x-half*aspect)*n,(x+half*aspect)*n,(y+half)*n,(y-half)*n,n,camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();camera.updateMatrixWorld();
    return camera;
  };
}
