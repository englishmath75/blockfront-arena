import * as T from 'three';
import {bladeEdge} from './blade-edge.js';
import {muzzleSignature,curveAt} from './skin-finish.js';
import {skinDesign} from './skin-design.js';
import colors from './skin-colors.json' with {type:'json'};
import flashes from './flash-samples.json' with {type:'json'};
import bladeStyles from './melee-families.json' with {type:'json'};

const profiles=new WeakMap();
const themes=[
  ['water',/neptune|kuronami|splash|bubble|hydro/],['void',/singularity|chronovoid|origin|preludetochaos|reaver/],
  ['arc',/magepunk|overdrive|rgx|glitchpop|araxys|cyrax|ion$|protocol|phaseguard/],
  ['facet',/prime|imperium|sentinelsoflight|champions|sovereign/],['ember',/elderflame|primordium|gaiasvengeance|dreamwings|mystbloom/],
];
const finishes={tide:'water',prism:'facet',coil:'arc',living:'ember',filigree:'facet',frame:'spark',print:'spark'};
const warm=0xffc47e;
function luminous(rgb,floor){
  const c=new T.Color(rgb),hsl={};c.getHSL(hsl);
  return c.setHSL(hsl.h,hsl.s,Math.max(floor,hsl.l)).getHex();
}
export function strikeProfile(skin,gun){
  const design=skinDesign(skin);if(!design)return;
  if(profiles.has(skin))return profiles.get(skin);
  const unlocked=skin.visualOn!==false,pack=colors[skin.variant]??colors[skin.id];
  const measured=unlocked && flashes[skin.id],premium=skin.levels?.some(v=>v!=='Model');
  const form=unlocked ? themes.find(([,names])=>names.test(skin.banner??''))?.[0]??(premium?finishes[design.material]:'spark') : 'spark';
  const tint=unlocked ? luminous(skin.variant ? pack[0] : measured ? measured[0] : skin.tint??pack[0],.33) : warm;
  const secondary=unlocked?luminous(pack[1],.44):0xffe5bd;
  const pistol=['classic','sheriff','shorty','ghost','frenzy','bandit'].includes(gun);
  const subdued=['ghost','phantom','spectre'].includes(gun);
  const width=measured?T.MathUtils.clamp(Math.sqrt(measured[3])/12,.49,1.45):.66+design.grain*.49+design.contrast*.32;
  const size=(pistol?.72:1)*(subdued?.70:1)*width;
  const style=bladeStyles[skin.id];
  const value={form,tint,secondary,size,style,life:.065+.040*design.grain+(form==='water'||form==='void'?.045:0),
    reach:(.16+.11*design.x+.07*design.gloss)*size,petals:3+Math.round(5*design.grain+2*design.contrast),
    twist:(design.warmth-.42)*3+design.y,spread:.48+design.contrast*.9,
    edge:.017+design.grain*.022,trailLife:(style==='heavy'||style==='sword'?.18:.115)+.045*design.grain,
    tracerRadius:(subdued?.0017:.0025)*(.78+design.grain+.22*design.contrast),
    tracerLife:.040+.025*design.grain+.016*design.gloss};
  value.flash=muzzleSignature(skin);
  if(value.flash?.measured)value.life=value.flash.duration;
  profiles.set(skin,value);return value;
}
const shapes={
  core:new T.OctahedronGeometry(1,0),drop:new T.IcosahedronGeometry(1,1),shard:new T.ConeGeometry(1,1,4),
  petal:new T.SphereGeometry(1,6,4),ring:new T.TorusGeometry(1,.09,5,24),angular:new T.TorusGeometry(1,.09,4,6),
};
const yAxis=new T.Vector3(0,1,0);
const emissive=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false});
// One draw call for all live cosmetic tracers, including multi-pellet shots.
export function skinTracers(scene){
  const capacity=96,geometry=new T.CylinderGeometry(1,1,1,5,1,true);
  const material=new T.MeshBasicMaterial({transparent:true,opacity:.79,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
  const mesh=new T.InstancedMesh(geometry,material,capacity);mesh.name='Skin tracers';mesh.frustumCulled=false;
  mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
  const pool=Array.from({length:capacity},()=>({origin:new T.Vector3(),axis:new T.Vector3(),end:-Infinity}));
  const matrix=new T.Object3D(),color=new T.Color();let cursor=0,remaining=0;
  return {
    add(from,to,now,p){
      const distance=from.distanceTo(to);if(distance<.06)return;
      const row=pool[cursor];cursor=(cursor+1)%capacity;
      row.axis.subVectors(to,from).divideScalar(distance);row.origin.copy(from);
      row.length=distance;row.start=now;row.end=now+p.tracerLife;row.radius=p.tracerRadius;row.tint=p.tint;
      remaining=Math.max(remaining,row.end);
    },
    update(now){
      if(now>=remaining){mesh.count=0;return;}
      let n=0;
      for(const row of pool){
        if(row.end<=now||row.start>now)continue;
        const t=(now-row.start)/(row.end-row.start),front=row.length*(.47+.53*t);
        const tail=Math.max(Math.min(.32,row.length*.12),front-row.length*(.50-.20*t));
        matrix.position.copy(row.origin).addScaledVector(row.axis,(front+tail)/2);
        matrix.quaternion.setFromUnitVectors(yAxis,row.axis);matrix.scale.set(row.radius,front-tail,row.radius);matrix.updateMatrix();
        mesh.setMatrixAt(n,matrix.matrix);mesh.setColorAt(n,color.setHex(row.tint).multiplyScalar(1.35-.47*t));n++;
      }
      mesh.count=n;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    },
    dispose(){mesh.removeFromParent();mesh.dispose();material.dispose();geometry.dispose();},
  };
}

// Return the visual bounds in the weapon's coordinates, including the live bind pose of skinned meshes.
function visibleBounds(weapon){
  const points=new T.Box3(),p=new T.Vector3(),matrix=new T.Matrix4();
  weapon.updateWorldMatrix(true,true);const inverse=weapon.matrixWorld.clone().invert();
  weapon.traverseVisible(mesh=>{
    const attr=mesh.geometry?.getAttribute('position');
    if(!mesh.isMesh || !attr || ![mesh.material].flat().some(m=>m.visible))return;
    matrix.multiplyMatrices(inverse,mesh.matrixWorld);
    const stride=Math.max(1,Math.floor(attr.count/220));
    for(let i=0;i<attr.count;i+=stride){mesh.getVertexPosition(i,p);points.expandByPoint(p.applyMatrix4(matrix));}
  });
  return points;
}
function edgeTrail(weapon,holder,bounds,p){
  const tip=bounds.getCenter(new T.Vector3()),base=tip.clone(),span=bounds.getSize(new T.Vector3());
  const axis=span.y>span.x && span.y>span.z?'y':span.z>span.x?'z':'x';
  tip[axis]=Math.abs(bounds.max[axis])>Math.abs(bounds.min[axis])?bounds.max[axis]:bounds.min[axis];
  base[axis]=tip[axis]+(base[axis]-tip[axis])*.89;
  const follow=bladeEdge(weapon,p.style);
  const positions=new Float32Array(9*6),geometry=new T.BufferGeometry(),attr=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',attr);
  const indices=[];for(let i=0;i<8;i++){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
  const vertexColor=new Float32Array(18*3),tint=new T.Color(p.tint),shine=new T.Color(p.secondary);
  for(let i=0;i<9;i++){tint.toArray(vertexColor,i*6);shine.toArray(vertexColor,i*6+3);}
  geometry.setAttribute('color',new T.BufferAttribute(vertexColor,3));
  geometry.setIndex(indices);geometry.setDrawRange(0,0);
  const mat=emissive(0xffffff,.42);mat.vertexColors=true;const trail=new T.Mesh(geometry,mat);trail.frustumCulled=false;holder.add(trail);
  const glint=new T.Mesh(shapes.core,emissive(p.secondary));holder.add(glint);
  glint.position.copy(tip);const radius=Math.max(.006,span[axis]*p.edge);glint.scale.setScalar(radius);
  const samples=Array.from({length:9},()=>({t:0,a:new T.Vector3(),b:new T.Vector3()}));
  let head=0,count=0,lastStrike=-Infinity,lastAge=-1;
  const inv=new T.Matrix4(),v=new T.Vector3();
  return {
    update(age,stamp,alt){
      const end=alt?.62:.42;
      holder.visible=age>=.05 && age<end;if(!holder.visible){count=0;return;}
      if(stamp!==lastStrike || age<lastAge || age-lastAge>.12){count=0;head=0;}
      weapon.updateWorldMatrix(true,false);inv.copy(weapon.matrixWorld).invert();
      if(!count || age-lastAge>.003){
        const row=samples[head];row.t=age;
        if(follow)follow(row.a,row.b);
        else{row.a.copy(tip).applyMatrix4(weapon.matrixWorld);row.b.copy(base).applyMatrix4(weapon.matrixWorld);}
        glint.position.copy(row.a).applyMatrix4(inv);
        head=(head+1)%9;count=Math.min(9,count+1);
      }
      lastStrike=stamp;lastAge=age;let drawn=0;
      for(let i=0;i<count;i++){
        const row=samples[(head-count+i+9)%9];if(age-row.t>p.trailLife*(alt?1.25:1))continue;
        v.copy(row.a).applyMatrix4(inv).toArray(positions,drawn*6);
        v.copy(row.b).applyMatrix4(inv).toArray(positions,drawn*6+3);drawn++;
      }
      attr.needsUpdate=true;geometry.setDrawRange(0,Math.max(0,drawn-1)*6);
      const intensity=Math.sin(Math.PI*Math.min(1,(age-.05)/(end-.05)));
      mat.opacity=.36*intensity;glint.material.opacity=.69*intensity;
    },
    dispose(){geometry.dispose();mat.dispose();glint.material.dispose();holder.removeFromParent();},
  };
}
export function strikeVisual(weapon,gun,skin,muzzle){
  const p=strikeProfile(skin,gun);if(!p)return;
  const holder=new T.Group();holder.name=gun==='melee'?'Blade sweep':'Muzzle burst';holder.visible=false;
  const bounds=(gun==='melee'||!muzzle)?visibleBounds(weapon):null;
  weapon.add(holder);
  if(gun==='melee')return edgeTrail(weapon,holder,bounds,p);
  const socket=new T.Vector3(),origin=new T.Vector3(),direction=new T.Vector3();
  const grip=weapon.getObjectByName('Trigger');
  const toLocal=(part,out)=>weapon.worldToLocal(part.getWorldPosition(out));
  if(grip)toLocal(grip,origin);
  if(muzzle)toLocal(muzzle,socket);
  else{bounds.getCenter(socket);socket.x=Math.abs(bounds.min.x-origin.x)>Math.abs(bounds.max.x-origin.x)?bounds.min.x:bounds.max.x;socket.y=bounds.max.y-.12*(bounds.max.y-bounds.min.y);}
  direction.set(socket.x<origin.x?-1:1,0,0);holder.quaternion.setFromUnitVectors(yAxis,direction);
  const main=emissive(p.tint),bright=emissive(p.secondary),inner=new T.Mesh(shapes.core,bright);
  holder.add(inner);
  const particles=new T.InstancedMesh(p.form==='water'?shapes.drop:p.form==='ember'?shapes.petal:shapes.shard,main,p.petals);
  particles.frustumCulled=false;particles.instanceMatrix.setUsage(T.DynamicDrawUsage);holder.add(particles);
  const ringed=p.form==='void'||p.form==='water'||p.form==='arc'||p.form==='facet';
  const ring=ringed?new T.Mesh(p.form==='facet'?shapes.angular:shapes.ring,main):null;
  if(ring){ring.rotation.x=-Math.PI/2;holder.add(ring);}
  const particle=new T.Object3D(),vel=new T.Vector3();
  return {
    update(age,stamp){
      holder.visible=age>=0 && age<p.life;if(!holder.visible)return;
      if(muzzle)toLocal(muzzle,socket);
      holder.position.copy(socket);
      const t=Math.max(0,age/p.life),fade=1-t,span=p.reach,spin=(Math.floor(stamp*997)%31)*.203;
      const thick=span*(p.form==='water'?.19:.14);
      inner.position.y=span*.33;inner.scale.set(thick*(1.1-.46*t),span*(.54+.32*t),thick*(1.1-.46*t));
      const energy=curveAt(p.flash.pulse,Math.min(1,t+.045));
      bright.opacity=Math.min(1,energy*1.46);main.opacity=Math.min(.94,energy*1.28);
      if(ring){const r=thick*(.56+2.7*t);ring.position.y=span*(.20+.83*t);ring.scale.set(r,r,r);ring.rotation.z=spin+t*p.twist;}
      for(let i=0;i<p.petals;i++){
        const a=i*2*Math.PI/p.petals+spin+(p.form==='arc'?t*2.8:t*.24)*p.twist;
        const lobe=p.flash.rays[Math.floor(i*12/p.petals)]/255;
        const radial=thick*(.24+t*(1.7+(i%3)*.36))*p.spread*(.52+lobe);
        particle.position.set(Math.cos(a)*radial,span*(.12+.73*t+(i%3)*.10),Math.sin(a)*radial);
        vel.set(Math.cos(a)*(.38+t*.22),1,Math.sin(a)*(.38+t*.22)).normalize();particle.quaternion.setFromUnitVectors(yAxis,vel);
        const w=thick*(p.form==='water'?.33:.19)*(1-.45*t);
        particle.scale.set(w*(.68+lobe*.48),p.form==='water'?w*(1+lobe*.5):span*(.16+lobe*.37)*fade,w);
        particle.updateMatrix();particles.setMatrixAt(i,particle.matrix);
      }
      particles.instanceMatrix.needsUpdate=true;
    },
    dispose(){particles.dispose();main.dispose();bright.dispose();holder.removeFromParent();},
  };
}
