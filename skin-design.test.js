import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import catalog from './skins.json' with {type:'json'};
import {skinProfile} from './skin-levels.js';
import {skinDesign,fingerContact} from './skin-design.js';
import {skinSoundPlan} from './skin-foley.js';
import {skinArticulation} from './skin-articulation.js';
import {teamMotion} from './weapon-motion.js';
import {referenceCues} from './skin-performance.js';
import teamTakes from './team-motion.json' with {type:'json'};
import shotTakes from './showcase-shots.json' with {type:'json'};

test('every skin has an individual acoustic response, fingertip contact phases and the correct weapon source',()=>{
  const sounds=new Set(),files=new Set(),contact=new Float32Array(5);
  for(const [gun,items] of Object.entries(catalog))for(const item of items){
    const skin=skinProfile(item),design=skinDesign(skin);
    const steps=gun==='melee'?['light','heavy','equip','inspect']:['shot','reload','equip','inspect'];
    const fingerprint=[];
    for(const name of steps){
      const plan=skinSoundPlan(skin,gun,name);
      assert(plan && plan.hz>0 && plan.decay>0 && plan.gain>0,item.name);
      files.add(plan.url);fingerprint.push(plan);
      assert.equal(plan.url.includes('knife-'),name==='heavy'||name==='light');
      if(name==='reload'||name==='shot')assert(plan.url.includes('base-'+gun+'-'));
      if(name!=='shot'){
        assert(fingerContact(design,name,name==='reload'?design.seat:name==='inspect'?design.detail:name==='equip'?.55:.25,contact).some(x=>Math.abs(x)>.05));
        for(const t of [0,1])assert(fingerContact(design,name,t,contact).every(x=>x===0));
      }
    }
    const serialized=JSON.stringify(fingerprint);
    assert(!sounds.has(serialized),item.name);sounds.add(serialized);
    assert.equal(skinSoundPlan({...skin,soundOn:false},gun,steps[0]),undefined);
    assert.equal(skinSoundPlan({...skin,motionOn:false},gun,'equip'),undefined);
    assert.equal(skinSoundPlan({...skin,inspectOn:false},gun,'inspect'),undefined);
  }
  for(const file of files)assert.equal(readFileSync(new URL('./public'+file,import.meta.url)).toString('ascii',0,4),'OggS',file);
  assert.equal(sounds.size,Object.values(catalog).flat().length);
});

test('shared clips articulate the support fingers in the live rig and restore without accumulating rotation',()=>{
  const skin=skinProfile(catalog.vandal.find(s=>s.name==='알티튜드 밴달'));
  const rig=new T.Group(),weapon=new T.Group();
  for(const n of ['R_Hand','L_Hand','L_Index1','L_Index2','R_Index1','R_Index2','MasterWeapon','R_Clavicle','L_Clavicle']){
    const bone=new T.Bone();bone.name=n;rig.add(bone);
  }
  rig.add(weapon);
  const stock={reload:{arms:'stock reload'},inspect:{arms:'stock inspect'},equip:{arms:'stock equip'}};
  const motion=skinArticulation(rig,weapon,'vandal',skin,stock,stock),finger=rig.getObjectByName('L_Index1');
  const rest=finger.quaternion.clone();
  for(const tag of ['reload','inspect','equip']){
    motion.update(tag,.47,100);
    const moved=finger.quaternion.clone();
    assert(rest.angleTo(moved)>.01,tag);motion.restore();assert(rest.angleTo(finger.quaternion)<1e-6);
    motion.update(tag,.47,100);assert(moved.angleTo(finger.quaternion)<1e-6);motion.restore();
  }
  const native=skinArticulation(rig,weapon,'vandal',skin,{...stock,inspect:{arms:'dedicated clip'}},stock);
  native.update('inspect',.47,100);assert(rest.angleTo(finger.quaternion)<1e-6);
});

test('official reference sounds are local, upgrade gated and backed by a matching catalog showcase',()=>{
  const skins=new Map(Object.values(catalog).flat().map(s=>[s.id,s]));
  const isAudio=path=>assert.equal(readFileSync(new URL('./public'+path,import.meta.url)).toString('ascii',0,4),'OggS',path);
  for(const [id,[level,at,duration,match]] of Object.entries(shotTakes)){
    const item=skins.get(id);assert(item.clips.some(c=>c.level===level));
    assert(at>0 && duration>=.21 && match>=.78);
    const src='/weapon-audio/'+id+'-showcase.ogg';isAudio(src);
    assert(referenceCues(skinProfile(item),'shot').includes(src));
    assert(!referenceCues(skinProfile(item,{level:level-1}),'shot').includes(src));
  }
  for(const [id,actions] of Object.entries(teamTakes))for(const [name,take] of Object.entries(actions)){
    const item=skins.get(id);assert(item.clips.some(c=>c.level===take.level));
    assert.equal(teamMotion(skinProfile(item),name),take);
    assert.equal(teamMotion(skinProfile(item,{level:1}),name),undefined);
    assert(take.seconds>1 && take.path.every(row=>row.length===3 && row.every(Number.isFinite)));
    isAudio('/motion/'+id+'-team-'+name+'.ogg');
  }
});
