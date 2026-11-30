import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import catalogue from './skins.json' with {type:'json'};
import reviewed from './premium-actions.json' with {type:'json'};
import {premiumMotion} from './weapon-motion.js';
import {skinProfile} from './skin-levels.js';
import {skinDesign,rigClock} from './skin-design.js';
import {strikeProfile,strikeVisual,skinTracers} from './skin-strike.js';
import {receiverParts} from './receiver-parts.js';
import {skinArticulation} from './skin-articulation.js';
import {finisher,referenceCues} from './skin-performance.js';
import {skinImpacts} from './skin-impacts.js';
import {gripContact} from './grip-contact.js';
import {handlingTracks} from './handling-motion.js';
import {bladeEdge} from './blade-edge.js';
import {finishSignature,muzzleSignature,curveAt} from './skin-finish.js';
import {inspectTake,suspendedGrip,receiverDisplay} from './signature-display.js';
import {collection} from './interface.js';

import {collectionCamera} from './collection-camera.js';
import {collectionArms} from './collection-arms.js';

test('collection lens keeps the stock, loose magazine and fingertips within a resized preview',()=>{
  const scene=new T.Scene(),rig=new T.Group(),weapon=new T.Group();
  scene.add(rig,weapon);
  function joint(parent,name,x,y,z){
    const bone=new T.Bone();
    bone.name=name;bone.position.set(x,y,z);parent.add(bone);
    return bone;
  }
  const hand=joint(rig,'R_Hand',.2,.1,.12);
  const finger=joint(hand,'R_Index3',-.08,-.03,0);
  joint(weapon,'Trigger',0,0,0);const tip=joint(weapon,'MuzzlePoint',-.76,0,0);
  const body=new T.Mesh(new T.BoxGeometry(1.32,.14,.09));
  body.position.x=-.13;
  const magazine=new T.Mesh(new T.BoxGeometry(.12,.28,.06));
  weapon.add(body,magazine);
  function pose(t){
    weapon.rotation.y=.85*Math.sin(t*Math.PI*2);
    weapon.rotation.z=.29*Math.cos(t*Math.PI*2);
    magazine.visible=t>.2 && t<.8;
    magazine.position.set(.13,-.2-.45*Math.sin(t*Math.PI),.18);
    hand.position.y=.1+.27*Math.sin(t*Math.PI*2);
  }
  const frame=collectionCamera({scene,rig,weapon},pose,1);
  function inFrame(p,camera){
    p.project(camera);
    assert(Math.abs(p.x)<.94 && Math.abs(p.y)<.94 && p.z>-1 && p.z<1);
  }
  for(const t of [.07,.212,.43,.747,.94]){
    pose(t);
    for(const aspect of [.82,16/9,3.8]){
      const camera=frame(aspect,t);
      for(const mesh of [body,magazine].filter(m=>m.visible)){
        const vertices=mesh.geometry.attributes.position;
        for(let i=0;i<vertices.count;i++)inFrame(new T.Vector3().fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld),camera);
      }
      for(const bone of [finger,tip])inFrame(bone.getWorldPosition(new T.Vector3()),camera);
    }
  }
});

test('collection arm framing preserves wrist contact, finger orientation and articulated segment lengths',()=>{
  const rig=new T.Group(),weapon=new T.Group();
  rig.add(weapon);
  for(const [i,side] of ['L','R'].entries()){
    let parent=rig;
    for(const [name,x,y,z] of [['Clavicle',i*.32-.16,-.36,.33],['Shoulder',.02,-.02,0],['Elbow',0,-.15,-.26],['Hand',0,.19,-.18],['Middle3',0,.01,-.06]]){
      const bone=new T.Bone();
      bone.name=side+'_'+name;bone.position.set(x,y,z);parent.add(bone);parent=bone;
    }
  }
  const camera=new T.PerspectiveCamera(55,1.6,.01,20);
  camera.position.set(-.6,.45,1.2);camera.lookAt(0,-.22,0);camera.updateMatrixWorld();
  const get=(side,name)=>rig.getObjectByName(side+'_'+name);
  const world=bone=>bone.getWorldPosition(new T.Vector3());
  const arms=collectionArms(rig,weapon);
  const original=new Map();
  rig.traverse(bone=>original.set(bone,{local:bone.position.clone(),rot:bone.quaternion.clone(),world:world(bone),axis:bone.getWorldQuaternion(new T.Quaternion())}));
  arms.pose(camera);
  for(const side of ['L','R']){
    for(const label of ['Hand','Middle3']){
      const bone=get(side,label);
      assert(world(bone).distanceTo(original.get(bone).world)<1e-6);
      assert(bone.getWorldQuaternion(new T.Quaternion()).angleTo(original.get(bone).axis)<1e-6);
    }
    for(const [a,b] of [['Shoulder','Elbow'],['Elbow','Hand']]){
      const upper=get(side,a),lower=get(side,b);
      assert(Math.abs(world(upper).distanceTo(world(lower))-original.get(upper).world.distanceTo(original.get(lower).world))<1e-6);
    }
  }
  arms.restore();
  for(const [bone,previous] of original){
    assert(bone.position.equals(previous.local));assert(bone.quaternion.equals(previous.rot));
  }
});


test('each unlocked catalog finisher draws native geometry and releases it when interrupted',()=>{
  let count=0;
  for(const items of Object.values(catalogue))for(const item of items){
    if(!item.levels?.includes('Finisher'))continue;
    const scene=new T.Scene(),skin=skinProfile(item);
    const fx=finisher(scene,skin.family,{x:0,y:0,z:0,theme:skin.banner},0);
    assert(fx,item.name);assert(fx.update(.3));assert(scene.children.length);
    assert.equal(fx.update(Infinity),false);assert.equal(scene.children.length,0);count++;
  }
  assert.equal(count,280);
  const origin=catalogue.vandal.find(item=>item.banner==='origin'),equipped={vandal:origin.id};
  assert(collection('vandal',equipped).includes('data-preview="finish"'));
  assert(!collection('vandal',equipped,{[origin.id]:{level:1}}).includes('data-preview="finish"'));
});

test('starting or interrupting a recorded blade inspect between ticks keeps the hand transforms finite',()=>{
  const skin=skinProfile(catalogue.melee.find(item=>item.name.startsWith('요루의 스타일리시')));
  const root=new T.Group(),weapon=new T.Group(),hand=new T.Bone();
  hand.name='R_Hand';root.add(weapon,hand);
  const rig=skinArticulation(root,weapon,'melee',skin,{},{});
  assert(rig);
  for(const progress of [-.001,Number.NaN,0,.4,1.001]){
    rig.restore();rig.update('inspect',progress,2);root.updateMatrixWorld(true);
    assert(weapon.matrixWorld.elements.every(Number.isFinite));
    assert(hand.matrixWorld.elements.every(Number.isFinite));
  }
});

test('every catalog cosmetic supplies a finite strike profile and a monotone rig clock',()=>{
  for(const [gun,skins] of Object.entries(catalogue))for(const raw of skins){
    const skin=skinProfile(raw),style=strikeProfile(skin,gun),design=skinDesign(skin);
    assert(style && typeof style.tint==='number' && style.reach>0 && style.life>.04,raw.name);
    for(const action of ['reload','inspect','equip']){
      let previous=0;
      for(let k=1;k<=50;k++){const t=rigClock(design,action,k/50);assert(t>previous&&t<=1,raw.name);previous=t;}
      assert.equal(previous,1);
    }
    if(raw.levels?.includes('VFX')||raw.levels?.includes('SoundEffects')){
      const base=skinProfile(raw,{level:1});if(!base.visualOn)assert.equal(strikeProfile(base,gun).form,'spark');
    }
  }
});

test('reviewed motion closes each 3D path and unlocks its local sound at the recorded tier',()=>{
  const inventory=new Map(Object.values(catalogue).flat().map(s=>[s.id,s]));let count=0;
  for(const [id,actions] of Object.entries(reviewed))for(const [tag,take] of Object.entries(actions)){
    count++;const raw=inventory.get(id),skin=skinProfile(raw);
    assert.equal(premiumMotion(skin,tag),take);if(take.level>1)assert.equal(premiumMotion(skinProfile(raw,{level:take.level-1}),tag),undefined);
    assert(take.path.length>=3 && take.seconds>.2 && take.path.flat().every(Number.isFinite));
    for(const end of [take.path[0],take.path.at(-1)])assert(end.every(x=>x===0));
    const file=new URL('./public/motion/'+id+'-review-'+tag+'.ogg',import.meta.url);
    assert.equal(fs.existsSync(file),take.audio,raw.name);
    if(take.audio)assert.equal(fs.readFileSync(file).toString('ascii',0,4),'OggS');
  }
  assert.equal(count,174);
});

test('3D muzzle bursts attach to the muzzle, shared tracer slots expire, melee sweeps reset on a new attack',()=>{
  const gun=new T.Group(),socket=new T.Bone();socket.position.set(-.42,.03,0);gun.add(socket);
  const skin=skinProfile(catalogue.vandal.find(s=>s.banner==='prime'));const profile=strikeProfile(skin,'vandal');
  const burst=strikeVisual(gun,'vandal',skin,socket);burst.update(.02,17,false);
  const flash=gun.getObjectByName('Muzzle burst');assert(flash.visible);assert(flash.position.distanceTo(socket.position)<1e-9);
  assert(flash.children.some(o=>o.isInstancedMesh));burst.update(.3,17,false);assert(!flash.visible);burst.dispose();assert(!flash.parent);
  const scene=new T.Scene(),trails=skinTracers(scene),pool=scene.getObjectByName('Skin tracers');
  for(let i=0;i<200;i++)trails.add(new T.Vector3(1,1,1),new T.Vector3(2,1,3),4,profile);
  trails.update(4.01);assert.equal(pool.count,96);trails.update(5);assert.equal(pool.count,0);trails.dispose();assert(!pool.parent);
  const blade=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(.59,.03,.01));mesh.position.x=.17;blade.add(mesh);
  const sweep=strikeVisual(blade,'melee',skinProfile(catalogue.melee[0]));const holder=blade.getObjectByName('Blade sweep');
  sweep.update(.11,6,false);blade.rotation.y=.45;sweep.update(.16,6,false);const geo=holder.children[0].geometry;
  assert(geo.drawRange.count>=6);assert(geo.attributes.position.array.every(Number.isFinite));
  sweep.update(2,6,false);assert(!holder.visible);sweep.update(.11,7,true);assert.equal(geo.drawRange.count,0);sweep.dispose();
});

test('every equipped finish has its own surface response and measured pulses stay within the simulation window',()=>{
  const seen=new Set();let captured=0;
  for(const [gun,items] of Object.entries(catalogue))for(const raw of items){
    for(const variant of [undefined,...(raw.variants??[]).map(v=>v.id)]){
      const skin=skinProfile(raw,{variant}),signature=finishSignature(skin),pulse=muzzleSignature(skin);
      assert.equal(signature[0].length,12,skin.name);assert.equal(signature[1].length,6);
      const key=signature.flat().join(',');
      assert(!seen.has(key),skin.name);seen.add(key);
      if(!variant && pulse.measured)captured++;
      assert(pulse.rays.length===12 && pulse.pulse.length===7);
      for(const t of [0,.25,.5,.75,1])assert(curveAt(pulse.pulse,t)>=0 && curveAt(pulse.pulse,t)<=1);
      assert(Number.isFinite(strikeProfile(skin,gun).reach),skin.name);
    }
  }
  assert.equal(seen.size,2935);assert.equal(captured,245);
});

test('contact particles align with the surface, have a hard capacity and expire',()=>{
  const scene=new T.Scene(),fx=skinImpacts(scene),style=strikeProfile(skinProfile(catalogue.vandal.find(s=>s.banner==='origin')),'vandal');
  const point=new T.Vector3(3,2,-4),normal=new T.Vector3(1,0,0);
  for(let i=0;i<120;i++)fx.add(point,normal,8,style);
  fx.update(8.01);const [sparks,rings]=scene.children;
  assert(sparks.count>0 && sparks.count<=288);assert.equal(rings.count,36);
  const matrix=new T.Matrix4();rings.getMatrixAt(0,matrix);
  assert(new T.Vector3(0,0,1).transformDirection(matrix).dot(normal)>.999);
  fx.update(10);assert.equal(sparks.count+rings.count,0);fx.dispose();assert.equal(scene.children.length,0);
});

test('the edge sweep uses the moving blade and the inspect returns the weapon to its grip',()=>{
  const rig=new T.Group(),weapon=new T.Group(),hinge=new T.Group(),finger=new T.Bone();
  finger.name='L_Index1';rig.add(weapon,finger);weapon.add(hinge);
  const blade=new T.Mesh(new T.BoxGeometry(.58,.03,.016));blade.position.x=.31;hinge.add(blade);
  const read=bladeEdge(weapon,'butterfly'),end=new T.Vector3(),heel=new T.Vector3();
  read(end,heel);const rest=end.clone();hinge.rotation.z=Math.PI/2;read(end,heel);
  assert(end.distanceTo(rest)>.5);assert(end.y>heel.y);
  const skin=skinProfile(catalogue.vandal.find(s=>s.banner==='origin')),pose=suspendedGrip(rig,weapon,skin);
  finger.rotation.x=.6;pose.pose('inspect',.5,2);
  assert(weapon.position.y>.07 && finger.rotation.x<.2);pose.restore();
  assert(weapon.position.length()<1e-9 && Math.abs(finger.rotation.x-.6)<1e-8);
});

test('recorded inspections respect the selected upgrade and displays animate and detach cleanly',()=>{
  for(const [gun,banner] of [['vandal','origin'],['phantom','spectrum'],['phantom','oni'],['phantom','res-knockout']]){
    const raw=catalogue[gun].find(s=>s.banner===banner),skin=skinProfile(raw),take=inspectTake(skin);
    assert(take && take[2]>3,raw.name);assert.equal(inspectTake(skinProfile(raw,{level:1})),undefined);
    const [sound]=referenceCues(skin,'inspect');
    assert.equal(fs.readFileSync(new URL('./public'+sound,import.meta.url)).toString('ascii',0,4),'OggS',raw.name);
    if(banner==='origin')continue;
    const root=new T.Group(),mount=new T.Group();root.add(mount);
    const dispose=receiverDisplay(root,mount,skin,new T.Box3(new T.Vector3(-.4,-.1,-.04),new T.Vector3(.4,.1,.04)),true,.3);
    for(const t of [-.01,.25,.62,1.01]){root.userData.collectionUpdate('inspect',t,9+t);root.updateMatrixWorld(true);root.traverse(m=>assert(m.matrixWorld.elements.every(Number.isFinite)));}
    dispose();assert.equal(mount.children.length,0);
  }
});

test('finger pads follow the visible deformed skin and release a hidden magazine',()=>{
  const rig=new T.Group(),weapon=new T.Group(),knuckle=new T.Bone(),tip=new T.Bone(),mag=new T.Bone();
  knuckle.name='L_Index2';tip.name='L_Index3';tip.position.x=.02;
  rig.add(knuckle,weapon);knuckle.add(tip);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([.3,0,0],3));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute([0,0,0,0],4));g.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0],4));
  const mesh=new T.SkinnedMesh(g,new T.MeshStandardMaterial());weapon.add(mesh);mesh.add(mag);
  mesh.bind(new T.Skeleton([mag]));const contact=gripContact(rig,weapon),neutral=knuckle.quaternion.clone();
  contact.apply(.5);assert.equal(neutral.angleTo(knuckle.quaternion),0);contact.restore();
  mag.position.set(-.277,.008,0);contact.apply(.5);assert(neutral.angleTo(knuckle.quaternion)>.02);contact.restore();
  mesh.visible=false;contact.apply(.5);assert.equal(neutral.angleTo(knuckle.quaternion),0);
});

test('recorded handling moves the gun and player rig together in a collection pose',()=>{
  const raw=catalogue.phantom.find(s=>s.banner==='spectrum'),skin=skinProfile(raw),tracks=handlingTracks('phantom',skin);
  assert(tracks.capture.inspect.length>=60);
  const rig=new T.Group(),weapon=new T.Group(),master=new T.Bone(),hand=new T.Bone();
  hand.name='R_Hand';master.name='MasterWeapon';rig.add(hand,master);master.add(weapon);
  const pose=skinArticulation(rig,weapon,'phantom',skin,{},{});
  assert(pose.carriesPath('inspect'));pose.update('inspect',.43,10);
  assert(master.position.length()>.02);pose.restore();assert(master.position.length()<1e-8);
});

test('the custom cell follows the support hand and disappears on interruption',()=>{
  const raw=catalogue.odin.find(s=>s.banner==='prime20'),skin=skinProfile(raw);
  const root=new T.Group(),mount=new T.Group(),hand=new T.Bone();root.add(mount,hand);hand.position.set(.14,.22,.08);
  const bounds=new T.Box3(new T.Vector3(-.5,-.15,-.08),new T.Vector3(.5,.15,.08));
  const dispose=receiverParts(root,mount,skin,bounds,true,.3);const cell=mount.children[0].children[0].children.find(c=>c.isGroup);
  root.userData.collectionUpdate('reload',.43,2,hand);assert(cell.visible);
  assert(cell.getWorldPosition(new T.Vector3()).distanceTo(hand.position)<1e-5);
  root.userData.collectionUpdate('idle',0,3,hand);assert(!cell.visible);dispose();assert(!mount.children.length);
});
