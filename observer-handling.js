import * as T from 'three';
import {handlingTracks,sampleHandling} from './handling-motion.js';
import {skinDesign,fingerContact,rigClock} from './skin-design.js';
import {reachArm} from './sova-bow.js';

// Drive the visible player's equipment from the existing replicated action clock.
export function observerHandling(body,weapon,slot,skin,actions,clips,stats,inspectSeconds,equippedAt){
  if(!stats)return;
  const tracks=handlingTracks(slot,skin),design=skin?.motionOn!==false && skinDesign(skin);
  const mixer=new T.AnimationMixer(weapon);
  const animations={};
  for(const name of ['equip','inspect','reload','fire','attack 1','attack 2','attack 3','attack 4','attack 5','alt attack']){
    const clip=clips.find(c=>c.name===actions?.[name]?.weapon);
    if(clip)animations[name]=mixer.clipAction(clip);
  }
  const support=body.getObjectByName('L_Hand'),reach=support && reachArm(body,'L',true);
  const magazine=weapon.getObjectByName('Magazine_Main')??weapon.getObjectByName('Magazine')??weapon.getObjectByName('Trigger');
  const saved=[],fingers=[],pressure=new Float32Array(5),values=new Float32Array(4);
  for(const joint of ['L_Shoulder','L_Elbow','L_Hand','R_Hand']){
    const bone=body.getObjectByName(joint);if(bone)saved.push([bone,new T.Quaternion()]);
  }
  for(const [n,letter] of ['Thumb','Index','Middle','Ring','Pinky'].entries()){
    for(const side of ['L','R']){
      const bone=body.getObjectByName(side+'_'+letter+'2');
      if(bone){fingers.push([bone,n,side==='L']);saved.push([bone,new T.Quaternion()]);}
    }
  }
  const rightShoulder=body.getObjectByName('R_Shoulder');
  if(rightShoulder)saved.push([rightShoulder,new T.Quaternion()]);
  const trigger=body.getObjectByName('R_Hand'),target=new T.Vector3(),grip=new T.Vector3();
  let modified=false,played;
  function restore(){
    if(modified)for(const [bone,q] of saved)bone.quaternion.copy(q);
    modified=false;
  }
  return {
    restore,
    update(player,now){
      if(!player)return;
      let tag,t;
      const strike=player.strike, age=now-(strike?.at??-Infinity);
      const swinging=slot==='melee' && strike?.weapon===slot && age>=0 && age<(strike.alt?1:.5);
      if(player.reloading>now){tag='reload';t=1-(player.reloading-now)/(player.reloadDuration||stats.reload);}
      else if(player.inspectUntil>now){tag='inspect';t=1-(player.inspectUntil-now)/inspectSeconds;}
      else if(swinging){tag=strike.alt?'alt attack':'attack '+(strike.combo||1);t=age/(strike.alt?1:.5);}
      else if(strike?.weapon===slot && age>=0 && age<.15 && slot!=='melee'){tag='fire';t=age/.15;}
      else if(now-equippedAt<(player.drawDuration||stats.equip)){tag='equip';t=(now-equippedAt)/(player.drawDuration||stats.equip);}
      t=T.MathUtils.clamp(t??0,0,1);
      const next=animations[tag];if(played!==next){played?.stop();played=next;if(next){next.reset().play();next.paused=true;}}
      const sourceT=design?rigClock(design,tag,t):t;
      if(played){played.time=sourceT*played.getClip().duration*.999;mixer.update(0);}
      if(weapon.userData.spareMagazine)weapon.userData.spareMagazine.visible=tag==='reload' && sourceT>.12 && sourceT<.82;
      weapon.userData.originOpen?.(tag,t);
      weapon.userData.collectionUpdate?.(tag??'idle',t,now,support);
      weapon.userData.foldBlade?.(tag??'idle',t);
      if(weapon.userData.chaosCore?.enabled)weapon.userData.chaosCore.update(tag??'idle',t,now);
      if(!design || !tracks?.[tag] || tag==='inspect' && skin.inspectOn===false)return;
      for(const [bone,q] of saved)q.copy(bone.quaternion);modified=true;
      sampleHandling(tracks[tag],t,values);fingerContact(design,swinging?(strike.alt?'heavy':'light'):tag,t,pressure);
      const path=tracks.capture[tag];
      if(path){
        const at=t*(path.length-1),i=Math.floor(at),a=path[i],b=path[Math.min(i+1,path.length-1)],mix=at-i;
        const x=T.MathUtils.lerp(a[0],b[0],mix),y=T.MathUtils.lerp(a[1],b[1],mix),roll=T.MathUtils.lerp(a[2],b[2],mix);
        rightShoulder?.rotateY(x*.37);rightShoulder?.rotateX(-y*.39);
        trigger?.rotateZ(roll*.45);
      }
      trigger?.rotateZ(values[0]*.62);trigger?.rotateX(values[2]*.26);
      if(reach && magazine && tag==='reload'){
        magazine.getWorldPosition(target);support.getWorldPosition(grip);
        reach(grip.lerp(target,Math.sin(Math.PI*t)**2*.86));
      }
      for(const [bone,n,left] of fingers)bone.rotateX(pressure[n]*(left?.31:.08));
    },
    dispose(){restore();mixer.stopAllAction();mixer.uncacheRoot(weapon);}
  };
}
