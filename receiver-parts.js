import * as T from 'three';
import {skinDesign} from './skin-design.js';
import colors from './skin-colors.json' with {type:'json'};

const variants={prime:'cell',prime20:'cell',origin:'rings',ion:'reactor',singularity:'shards',singularityep9:'shards',araxys:'vanes',phaseguard:'vanes',mystbloom:'petals'};
const collar=new T.TorusGeometry(1,.10,6,28),half=new T.TorusGeometry(1,.10,6,20,Math.PI*1.50);
const prism=new T.CylinderGeometry(1,1,1,6),shard=new T.OctahedronGeometry(1),vane=new T.ConeGeometry(1,1,4);
const smooth=T.MathUtils.smoothstep;
// All parts live in receiver coordinates. The free cell moves into the equipped
// agent's palm during the handoff; the other components stay on their hinges.
export function receiverParts(weapon,mount,skin,bounds,muzzleLeft,aspect){
  const type=variants[skin?.banner];
  if(!type||!skin.motionOn||!skin.visualOn)return;
  const d=skinDesign(skin),span=bounds.max.x-bounds.min.x,center=bounds.getCenter(new T.Vector3());
  const carrier=new T.Group(),unit=new T.Group(),pieces=[];
  carrier.applyMatrix4(mount.matrixWorld.clone().invert().multiply(weapon.matrixWorld));
  mount.add(carrier);carrier.add(unit);
  unit.position.copy(center);unit.position.x+=(muzzleLeft?1:-1)*span*(d.x-.37)*.37;
  unit.position.y+=span*aspect*(type==='reactor'?.13:.25);
  unit.scale.setScalar(span);if(!muzzleLeft)unit.rotation.y=Math.PI;
  const ink=skin.variant?colors[skin.variant]?.[0]:({cell:0x75d6ff,rings:0x9dfada,reactor:0x55deff,shards:0xb276ff,vanes:colors[skin.id]?.[0],petals:0xff8fc9})[type];
  const emissive=new T.MeshStandardMaterial({color:ink,emissive:ink,emissiveIntensity:1,metalness:.32,roughness:.23});
  const metal=new T.MeshStandardMaterial({color:type==='rings'||type==='cell'?0xb59053:0x373446,metalness:.69,roughness:.34});
  const hand=new T.Vector3(),socket=new T.Vector3();
  function part(parent,geo,mat,x,y,z,sx,sy=sx,sz=sx){
    const mesh=new T.Mesh(geo,mat);parent.add(mesh);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);return mesh;
  }
  const mechanism=new T.Group();unit.add(mechanism);
  if(type==='cell'){
    part(unit,collar,metal,0,0,0,.032).rotation.x=Math.PI/2;
    part(mechanism,prism,emissive,0,0,0,.013,.072,.013);
    for(const s of [-1,1])part(mechanism,prism,metal,0,s*.033,0,.016,.009,.016);
  }else if(type==='rings'||type==='reactor'){
    part(mechanism,shard,emissive,0,0,0,.022,.032,.024);
    for(let i=0;i<3;i++)pieces.push(part(mechanism,half,i===1?emissive:metal,0,0,0,.033+i*.009));
  }else{
    const count=type==='vanes'?6:5;
    for(let i=0;i<count;i++)pieces.push(part(mechanism,type==='vanes'?vane:shard,i%3===1?metal:emissive,0,0,0,.009,.029,.006));
  }
  const update=(action,t,now,palm)=>{
    const inspect=action==='inspect',reload=action==='reload',draw=action==='equip';
    const lift=reload?smooth(t,.12,.29)*(1-smooth(t,.57,.75)):inspect?smooth(t,.07,.31)*(1-smooth(t,.75,.96)):draw?.42*Math.sin(Math.PI*t):0;
    if(type==='cell'){
      mechanism.visible=reload;
      if(reload){socket.set(0,.013+.082*lift,0);
        if(palm && lift>0){palm.getWorldPosition(hand);unit.worldToLocal(hand);socket.lerp(hand,Math.min(1,lift*1.3));}
        mechanism.position.copy(socket);mechanism.rotation.z=lift*(-.44-d.grain*.68);}
      return;
    }
    const clock=now*(type==='reactor'?1.8:1.1);
    mechanism.position.y=lift*(type==='rings'?.084:.035);
    if(type==='rings'||type==='reactor'){
      for(let i=0;i<pieces.length;i++){
        const ring=pieces[i];ring.rotation.set(.44+i*.76+lift*.62,clock*(i%2?1:-1),i*1.41+lift*.8);
        ring.position.x=type==='rings'?(i-1)*lift*.052:0;
      }
    }else for(let i=0;i<pieces.length;i++){
      const piece=pieces[i],a=i*Math.PI*2/pieces.length;
      if(type==='vanes'){
        const sign=i%2?1:-1;piece.position.set((Math.floor(i/2)-1)*.041,.005+.012*lift,sign*(.022+.018*lift));
        piece.rotation.set(sign*(.45+lift*.83),0,-.38);
      }else{
        const theta=a+(type==='shards'?lift*1.64:0),r=.017+lift*(type==='petals'?.047:.038);
        piece.position.set(Math.cos(theta)*r,.018+lift*.05+Math.sin(clock+i)*.003*lift,Math.sin(theta)*r);
        piece.rotation.set(Math.sin(theta)*lift*.94,theta,Math.cos(theta)*lift*.94);
      }
    }
    emissive.emissiveIntensity=.63+lift*(1.02+d.gloss);
  };
  update('idle',0,0);weapon.userData.collectionUpdate=update;
  return ()=>{delete weapon.userData.collectionUpdate;carrier.removeFromParent();metal.dispose();emissive.dispose();};
}
