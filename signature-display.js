import * as T from 'three';
import inspections from './inspect-gestures.json' with {type:'json'};

const takes={
  '6c4315b8-4ff1-baaa-5aac-5790c7443353':['origin',3,6.7],
  '980fa063-436e-e51f-c38d-70a5b93a0f1c':['spectrum',3,7],
  '36791b03-452d-8dad-0091-898cc28d2196':['oni',3,3.48],
  '4eb45d71-4fa4-be4f-7409-cf92123f1d22':['res',3,4.25],
};
export function inspectTake(s){
  const t=takes[s?.id];return t&&s.level>=t[1]&&!(t[0]==='res' && s.variant)?t:undefined;
}
export function inspectPath(s){return inspectTake(s) && inspections[s.id]?.path;}
const origin=s=>s?.banner==='origin'||s?.name==='오리진 초승달검';
export function suspendedGrip(rig,weapon,skin){
  if(!origin(skin))return controlGrip(rig,skin);
  if(!skin.motionOn)return;
  const fingers=[];rig.traverse(b=>{
    if(b.isBone && /^[LR]_(Thumb|Index|Middle|Ring|Pinky)[123]$/.test(b.name))fingers.push({b,open:b.quaternion.clone(),before:new T.Quaternion()});
  });
  const rest=new T.Vector3(),rot=new T.Quaternion(),a=new T.Vector3(),b=new T.Vector3(),worldUp=new T.Vector3(0,1,0);
  let active=false;
  return {
    restore(){if(!active)return;active=false;weapon.position.copy(rest);weapon.quaternion.copy(rot);for(const f of fingers)f.b.quaternion.copy(f.before);},
    pose(tag,t,now){
      if(tag!=='inspect'||!weapon.parent)return;
      const open=T.MathUtils.smoothstep(t,.07,.30)*(1-T.MathUtils.smoothstep(t,.76,.98));
      if(!open)return;
      active=true;rest.copy(weapon.position);rot.copy(weapon.quaternion);
      weapon.getWorldPosition(a);b.copy(a).addScaledVector(worldUp,open*(.083+.005*Math.sin(now*3.1)));
      weapon.parent.worldToLocal(a);weapon.parent.worldToLocal(b);
      weapon.position.add(b.sub(a));weapon.rotateX(open*(.12+.035*Math.sin(now*1.9)));
      for(const f of fingers){f.before.copy(f.b.quaternion);f.b.quaternion.slerp(f.open,open*.90);}
    }
  };
}
// The Spectrum player points and taps while the other fingers retain their grip.
// The arcade controls move under opposing thumbs. Oni rolls into the left palm.
function controlGrip(rig,skin){
  const family=inspectTake(skin)?.[0];
  if(!['spectrum','res','oni'].includes(family))return;
  const bones=[];
  for(const side of ['L','R'])for(const [digit,name] of ['Thumb','Index','Middle','Ring','Pinky'].entries()){
    for(let phalanx=1;phalanx<=3;phalanx++){
      const bone=rig.getObjectByName(side+'_'+name+phalanx);
      if(bone)bones.push({bone,side,digit,phalanx,rest:new T.Quaternion()});
    }
  }
  let active=false;
  function pose(tag,t){
    if(tag!=='inspect' || !Number.isFinite(t) || t<=0 || t>=1)return;
    const window=(a,b,c,d)=>T.MathUtils.smoothstep(t,a,b)*(1-T.MathUtils.smoothstep(t,c,d));
    const show=window(.12,.30,.70,.91),point=window(.21,.35,.59,.73);
    const press=window(.19,.26,.34,.40)+window(.45,.52,.59,.68);
    active=true;
    for(const {bone,side,digit,phalanx,rest} of bones){
      rest.copy(bone.quaternion);
      const left=side==='L',weight=phalanx===1?1:phalanx===2?.76:.48;
      let bend=0,splay=0;
      if(family==='spectrum'){
        if(!left && digit===1){bend=-.48*point+.21*press;splay=.10*point;}
        else if(!left && digit===0)splay=-.17*show;
        else if(left)bend=show*(digit===0?.06:.12);
      }else if(family==='res'){
        if(digit===0){bend=(left?-.14:.21)*press;splay=(left?.21:-.25)*show;}
        if(digit===1)bend=left?.13*show:-.18*show+.12*press;
        if(digit>1)bend=.08*show;
      }else if(left){
        bend=show*[.09,.02,.14,.18,.21][digit];
        splay=(digit-2)*.035*show;
      }
      bone.rotateX(bend*weight);if(phalanx===1)bone.rotateZ(splay);
    }
  }
  return {pose,restore(){if(active)for(const {bone,rest} of bones)bone.quaternion.copy(rest);active=false;}};
}
const lamp=new T.BoxGeometry(1,1,1),arc=new T.TorusGeometry(1,.045,5,28,Math.PI*1.6);
const families=new Set(['spectrum','rgx11zpro','oni','res-knockout']);
export function receiverDisplay(weapon,mount,skin,bounds,muzzleLeft,aspect){
  const family=skin?.banner;
  if(!families.has(family)||!skin.visualOn||skin.level<(family==='oni'||family==='res-knockout'?3:2))return;
  const shell=new T.Group(),unit=new T.Group(),center=bounds.getCenter(new T.Vector3()),length=bounds.max.x-bounds.min.x;
  shell.applyMatrix4(mount.matrixWorld.clone().invert().multiply(weapon.matrixWorld));mount.add(shell);shell.add(unit);
  unit.position.copy(center);unit.position.x+=(muzzleLeft?1:-1)*length*.1;
  unit.position.y+=length*aspect*.26;unit.scale.setScalar(length);if(!muzzleLeft)unit.rotation.y=Math.PI;
  const glow=new T.MeshBasicMaterial({color:0xb4ead5,toneMapped:false});
  const shade=new T.MeshBasicMaterial({color:0x1a302f}),pieces=[];
  function piece(g,mat,x,y,z,sx,sy,sz){
    const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);unit.add(m);return m;
  }
  const variant=skin.variants?.find(v=>v.id===skin.variant)?.name??'';
  for(const side of [-1,1]){
    if(family==='spectrum'){
      for(let i=0;i<9;i++)pieces.push(piece(lamp,glow,(i-4)*.008,.008,.037*side,.005,.012,.0025));
    }else if(family==='rgx11zpro'){
      for(let i=0;i<5;i++)pieces.push(piece(lamp,glow,-.16+i*.065,.021,side*.032,.043,.003,.0025));
    }else if(family==='oni'){
      for(let i=0;i<3;i++)pieces.push(piece(arc,glow,-.08,.04,side*.032,.02,.012,.018));
    }else{
      piece(lamp,shade,0,.015,side*.040,.106,.048,.004);
      for(let i=0;i<10;i++)pieces.push(piece(lamp,glow,0,.015,side*.044,.006,.007,.002));
    }
  }
  const hues=[.40,.54,.74,.045],clock=(v)=>v-Math.floor(v);
  let hueIndex=variant.length%4,previous='idle',previousTime=0;
  const update=(tag,t,now)=>{
    t=Number.isFinite(t)?T.MathUtils.clamp(t,0,1):0;
    if(family==='rgx11zpro' && tag==='inspect' && t>=.32 && (previous!=='inspect'||previousTime<.32))hueIndex=(hueIndex+1)%4;
    previous=tag;previousTime=t;
    const inspect=tag==='inspect'?Math.sin(Math.PI*t)**.65:0,act=tag==='reload'?Math.sin(Math.PI*t):inspect;
    if(family==='spectrum')glow.color.setHSL(clock(now*.14),.78,.59);
    if(family==='rgx11zpro')glow.color.setHSL(hues[hueIndex],.87,.58);
    if(family==='oni')glow.color.setHex(/흰|백/.test(variant)?0x89ccff:/검|블랙/.test(variant)?0xf7a36a:0x64e99a);
    if(family==='res-knockout')glow.color.setHex(/댄스/.test(variant)?0xf197db:/아웃/.test(variant)?0xffbd6b:0x79dbed);
    for(const [j,m] of pieces.entries()){
      if(family==='spectrum'){const h=.003+(.003+.017*inspect)*(.5+.5*Math.sin(now*9.8+j*1.8));m.scale.y=h;m.position.y=.006+h*.5;}
      else if(family==='rgx11zpro')m.scale.x=.033+.009*Math.max(0,Math.cos(j*.97-now*(inspect?8:2)));
      else if(family==='oni'){
        const i=j%3,side=j<3?-1:1,phase=clock(now*.74+i/3);
        m.position.set(-.07-.065*phase,.025+.05*phase,side*(.027+.012*Math.sin(phase*5+i)));
        m.rotation.set(.6*phase,side*.46,phase*2.1+i);const size=(.004+.018*(1-phase))*(1+act*.65);m.scale.set(size*1.55,size*.72,size);
      }else{
        const i=j%10,beat=clock(now*(inspect?.94:.4)+i*.17);
        if(/댄스/.test(variant))m.position.set((i%4-1.5)*.018,.001+beat*.034,m.position.z);
        else if(/아웃/.test(variant)){m.position.x=(i<5?-.023:.023)+Math.sin(now*5+i%3)*.006;m.position.y=.004+(i%5)*.005;}
        else{m.position.x=-.039+beat*.078;m.position.y=.006+Math.sin(now*3+i)*.012;}
      }
    }
  };
  update('idle',0,0);
  weapon.userData.collectionUpdate=update;
  return ()=>{delete weapon.userData.collectionUpdate;shell.removeFromParent();glow.dispose();shade.dispose();};
}
