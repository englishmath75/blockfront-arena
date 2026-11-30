import {inspectTake,suspendedGrip} from './signature-display.js';
import {finishMaterials} from './skin-finish.js';
import { fitSkinOutline, muzzleAtMinX, muzzleSocket } from './skin-outline.js';
import { recordedAction } from './recorded-weapon.js';
import {observerHandling} from './observer-handling.js';
import {skinDesign,rigClock} from './skin-design.js';
import {strikeVisual} from './skin-strike.js';
import { motionAction, sampleMotion, premiumMotion } from './weapon-motion.js';
import {skillHandling} from './skill-handling.js';
import { lightViewmodel } from './viewmodel-light.js';
import { fieldProp } from './agent-fields.js';
import { coreHandling } from './chaos-core.js';
import {gripContact} from './grip-contact.js';
import { bindFingers } from './finger-pose.js';
import { skinArticulation } from './skin-articulation.js';
import { abilityProp } from './skill-prop.js';
import {overdriveBeam} from './overdrive-beam.js';
import {authoredHandling,worldSculpture} from './ability-sculptures.js';
import { usesBow, bowPresentation } from './sova-bow.js';
import { unpack } from './compressed.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import timing from './ability-times.json' with { type: 'json' };
import library from './model-index.json' with { type: 'json' };
import { WEAPONS } from './rules.js';
import { sleeveEdges } from './viewmodel-pose.js';
import {firearmGrip} from './firearm-grip.js';
import {signatureTrack} from './signature-handling.js';
const korean = [
  '아스트라',
  '브리치',
  '브림스톤',
  '체임버',
  '클로브',
  '사이퍼',
  '데드록',
  '페이드',
  '게코',
  '하버',
  '허시',
  '아이소',
  '제트',
  '케이/오',
  '킬조이',
  '믹스',
  '네온',
  '오멘',
  '피닉스',
  '레이즈',
  '레이나',
  '세이지',
  '스카이',
  '소바',
  '테호',
  '비토',
  '바이퍼',
  '바이스',
  '웨이레이',
  '요루',
];
const english =
  'astra breach brimstone chamber clove cypher deadlock fade gekko harbor hush iso jett kayo killjoy miks neon omen phoenix raze reyna sage skye sova tejo veto viper vyse waylay yoru'.split(
    ' ',
  );
const agents = Object.fromEntries(korean.map((n, i) => [n, english[i]])),
  files = new Map(),
  images = new Map();
const loader = new GLTFLoader(),
  texLoader = new T.TextureLoader();
function texture(id) {
  if (!images.has(id)) {
    const t = texLoader.load(id);
    t.flipY = false;
    t.colorSpace = T.SRGBColorSpace;
    images.set(id, t);
    if (images.size > 80) images.delete(images.keys().next().value);
  }
  return images.get(id);
}
function asset(id) {
  if (files.has(id)) return files.get(id);
  const result = (async () => {
    const r = await fetch('/models/' + id + '.glb.gz');
    if (!r.ok) throw Error(id);
    const data = await unpack(r);
    const g = await loader.parseAsync(data, '/models/');
    const spec = library.models[id];
    if (spec) {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        for (let m of [o.material].flat()) {
          const src = spec.materials[m.name];
          if (src) {
            m.map = texture('/models/' + src + '.webp');
            m.color.set(0xffffff);
            m.needsUpdate = true;
          }
        }
        o.frustumCulled = false;
      });
      for (const c of spec.constraints ?? []) {
        const src = g.scene.getObjectByName(c.SourceObject),
          dst = g.scene.getObjectByName(c.TargetObject)?.getObjectByName(c.Bone);
        if (!src || !dst) continue;
        dst.add(src);
        src.position.set(c.Offset.X, c.Offset.Y, c.Offset.Z);
        src.rotation.set(...[c.Rotation.X, c.Rotation.Y, c.Rotation.Z].map(T.MathUtils.degToRad));
        if (c.Scale) src.scale.set(c.Scale.X, c.Scale.Y, c.Scale.Z);
      }
    }
    return g;
  })().catch((e) => {
    files.delete(id);
    throw e;
  });
  files.set(id, result);
  if (files.size > 24) files.delete(files.keys().next().value);
  return result;
}
const propBounds=new WeakMap();
function boundsFor(g,model) {
  if(!propBounds.has(g))propBounds.set(g,new T.Box3().setFromObject(model,true));
  return propBounds.get(g);
}
export function attachProp(parent, slug, size, animated=false) {
  if (!library.models[slug]) return;
  let scene=parent;
  while(scene.parent)scene=scene.parent;
  return (scene.userData.propAssets?.get(slug) ?? asset(slug))
    .then((g) => {
      if (!parent.parent) return;
      const model = cloneRig(g.scene),
        b = boundsFor(g,model),
        s = b.getSize(new T.Vector3()),
        k = size / (slug==='wingman'?Math.max(.001,s.y):Math.max(s.x,s.y,s.z,.001));
      model.scale.multiplyScalar(k);
      model.position.sub(b.getCenter(new T.Vector3()).multiplyScalar(k));
      const pivot = new T.Group();
      if(slug==='wingman' || slug==='stealth-drone')pivot.rotation.y=Math.PI;
      pivot.add(model);
      parent.add(pivot);
      parent.userData.prop = pivot;
      if(animated && g.animations.length){
        const mixer=new T.AnimationMixer(model);
        let action;
        parent.userData.animateProp=(suffix,time)=>{
          const clip=g.animations.find(c=>c.name.endsWith(suffix))??g.animations.find(c=>c.name==='Idle');
          if(!clip)return;
          if(action?.getClip()!==clip){action?.stop();action=mixer.clipAction(clip);action.reset().play();action.paused=true}
          action.time=Math.max(0,time)%Math.max(.01,clip.duration);mixer.update(0);
        };
      }
      if (parent.isMesh) parent.material.visible = false;
    })
    .catch(() => {});
}
export function character(parent,name,spectral=null) {
  const ref = agents[name];
  const gripRotation=new T.Quaternion(),bodyRotation=new T.Quaternion(),aimRotation=new T.Quaternion();
  const aimEuler=new T.Euler(0,0,0,'XYZ');
  let mixer,
    body,
    left,
    right,
    animation,
    grip,
    held,
    selected,
    disposeHeld,
    outlined = false;
  const parts = [];
  let ready;
  if (ref)
    ready=asset(ref)
      .then((g) => {
        if (!parent.parent) return;
        body = cloneRig(g.scene);
        body.traverse((o) => {
          if (!o.isMesh) return;
          if(spectral){const surface=o.material.clone?.()??new T.MeshStandardMaterial();
            surface.color?.set(spectral.shade);surface.emissive?.set(spectral.glow);surface.transparent=true;surface.opacity=.78;surface.depthWrite=false;o.material=surface;}
          const originals = [o.material].flat(),
            glow = originals.map((m) => {
              const copy = m.clone();
              copy.depthTest = false;
              copy.depthWrite = false;
              if (copy.emissive) copy.emissive.set(0xe85d35);
              return copy;
            });
          parts.push({ mesh: o, original: o.material, glow: Array.isArray(o.material) ? glow : glow[0] });
        });
        mixer = new T.AnimationMixer(body);
        const clip =
          g.animations.find((a) => /idle_loop|idlepose/i.test(a.name)) ??
          g.animations.find((a) => a.name !== 'Idle');
        if (clip) {
          animation = mixer.clipAction(clip);
          animation.play();
          mixer.update(0.001);
        }
        const b = boundsFor(g,body),
          size = b.getSize(new T.Vector3()),
          k = 1.76 / Math.max(0.5, size.y),
          ctr = b.getCenter(new T.Vector3());
        body.scale.multiplyScalar(k);
        body.position.set(ctr.x * k, -b.min.y * k, ctr.z * k);
        body.rotation.y = Math.PI;
        parent.clear();
        parent.add(body);
        grip = body.getObjectByName('R_WeaponPoint') ?? body.getObjectByName('R_Hand');
        left = body.getObjectByName('L_Thigh');
        right = body.getObjectByName('R_Thigh');
      })
      .catch(() => {});
  let remoteFx,handling;
  const castAgents=new Set(['게코','페이드','브리치','데드록','테호','브림스톤','아이소','클로브','네온','요루','웨이레이','세이지','레이나','오멘','제트']);
  const animate = (time, stride, revealed = false, weaponKey, skin, attack, pitch=0,skill,slot=weaponKey,player) => {
    const utility=castAgents.has(name)?skill:null;
    const stamp = utility?'skill/'+utility:(weaponKey ?? '') + '/' + (skin?.profileKey ?? '');
    if (mixer) {
      if (grip && weaponKey && selected !== stamp) {
        selected = stamp;
        handling?.dispose();handling=null;
        remoteFx?.dispose();remoteFx=null;
        disposeHeld?.();
        disposeHeld = null;
        held?.removeFromParent();
        held = null;
        if(utility && ['고속 기어','오버드라이브','추월 차선'].includes(utility))held=null;
        else if(utility){
          held=new T.Group();grip.add(held);
          const scale=grip.getWorldScale(new T.Vector3());
          held.scale.set(1/scale.x,1/scale.y,1/scale.z);
          const slug=utilityItems[utility],span=heldSpans[utility]??.21;
          if(slug)attachProp(held,slug,span);
          else held.add(worldSculpture(utility,span));
        }else if (library.models[weaponKey])
          void asset(weaponKey)
            .then(async (g) => {
              if (selected !== stamp || !parent.parent) return;
              const candidate = cloneRig(g.scene);
              const release = skin ? await applyAppearance(candidate, skin) : null;
              if (selected !== stamp || !parent.parent) {
                release?.();
                return;
              }
              held = candidate;
              disposeHeld = release;
              held.rotation.y = Math.PI / 2;
              if(held.getObjectByName('Muzzle') || held.getObjectByName('MuzzlePoint'))
                held.userData.forwardYaw=muzzleAtMinX(held)?-Math.PI/2:Math.PI/2;
              grip.add(held);
              handling=observerHandling(body,held,slot,skin,library.models[weaponKey]?.actions??library.models[slot]?.actions,g.animations,WEAPONS[slot],inspectLength(slot,skin),time);
              if(skin)remoteFx=strikeVisual(held,slot,skin,muzzleSocket(held));
            })
            .catch(() => {});
      }
      if (revealed !== outlined) {
        outlined = revealed;
        for (const { mesh, original, glow } of parts) {
          if(revealed)for(const m of [glow].flat()){m.depthTest=revealed==='empress';m.emissive?.set(revealed==='empress'?0xf42562:0xe85d35);}
          mesh.material = revealed ? glow : original;
          mesh.renderOrder = revealed ? 12 : 0;
        }
      }
      handling?.restore();
      mixer.setTime(time);
      if(held?.userData.forwardYaw!==undefined){
        parent.getWorldQuaternion(bodyRotation);grip.getWorldQuaternion(gripRotation);
        aimRotation.setFromEuler(aimEuler.set(pitch,held.userData.forwardYaw,0));
        held.quaternion.copy(gripRotation.invert()).multiply(bodyRotation).multiply(aimRotation);
      }
      if (held && slot==='melee' && attack?.weapon === 'melee') {
        const t = Math.max(0, Math.min(1, (time - attack.at) / (attack.alt ? 0.62 : 0.44)));
        held.rotation.z = (attack.alt ? 0.32 : 1.25) * Math.sin(t * Math.PI) * (attack.combo % 2 ? 1 : -1);
        held.rotation.x = attack.alt ? -0.65 * Math.sin(t * Math.PI) : 0;
      }
      handling?.update(player,time);
      remoteFx?.update(attack?.weapon===slot ? time-attack.at : Infinity,attack?.at??0,attack?.alt);
      if (left && right && stride) {
        left.rotation.x += Math.sin(time * 11) * stride * 0.3;
        right.rotation.x -= Math.sin(time * 11) * stride * 0.3;
      }
    }
  };
  animate.dispose = () => {
    selected = null;
    handling?.dispose();handling=null;
    remoteFx?.dispose();remoteFx=null;
    disposeHeld?.();
    disposeHeld = null;
    held?.removeFromParent();
    mixer?.stopAllAction();
    for(const row of parts){for(const glow of [row.glow].flat())glow.dispose();if(spectral)for(const base of [row.original].flat())base.dispose();}
  };
  animate.ready=ready;
  return animate;
}
const abilityWeapons = { blades: 'blade-storm', headhunter: 'headhunter', tour: 'tour-de-force' };
export const modelKey = (gun, skin) => library.skins[skin?.id] ?? abilityWeapons[gun] ?? gun;
export const inspectLength = (gun, skin) =>
  inspectTake(skin)?.[2] ?? recordedAction(skin, 'inspect')?.seconds ??
  motionAction(skin, 'inspect')?.seconds ??
  library.models[skin?.motionOn === false ? gun : modelKey(gun, skin)]?.actions?.inspect?.seconds ??
  2.6;
async function applyAppearance(root,skin){
  const base=await buildAppearance(root,skin);
  const finish=finishMaterials(root,skin);
  return ()=>{finish?.();base?.();};
}
async function buildAppearance(root, skin) {
  if (!library.skins[skin.id]) {
    try {return await fitSkinOutline(root,skin.image,skin);}
    catch (e) {console.warn('스킨 외형',skin.name,e.message);return;}
  }
  if (!skin.variant) return;
  const lut = await texLoader.loadAsync('/models/chromas/'+skin.variant+'.png');
  lut.flipY=false;
  lut.generateMipmaps=false;
  lut.minFilter=lut.magFilter=T.NearestFilter;
  const materials=new Map();
  function recolor(source){
    if(!source.map)return source;
    if(materials.has(source))return materials.get(source);
    const material=source.clone();
    material.onBeforeCompile=shader=>{
      shader.uniforms.skinPalette={value:lut};
      shader.fragmentShader='uniform sampler2D skinPalette;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec3 original=sRGBTransferOETF(diffuseColor).rgb;
        vec3 bins=min(floor(original*16.),15.);
        vec2 lookup=(vec2(bins.b,bins.r*16.+bins.g)+.5)/vec2(16.,256.);
        vec3 delta=(texture2D(skinPalette,lookup).rgb-128./255.)*2.;
        diffuseColor.rgb=sRGBTransferEOTF(vec4(clamp(original+delta,0.,1.),1.)).rgb;`);
    };
    material.customProgramCacheKey=()=>'weapon-chroma-v1';
    materials.set(source,material);
    return material;
  }
  root.traverse(mesh=>{if(mesh.isMesh)mesh.material=Array.isArray(mesh.material)?mesh.material.map(recolor):recolor(mesh.material)});
  return ()=>{for(const m of materials.values())m.dispose();lut.dispose()};
}
let carousel;
export function previewWeapon(canvas,gun,skin){
  if(!canvas){if(carousel){carousel.ticket++;carousel.clean?.();carousel.renderer.dispose();carousel.renderer.forceContextLoss();carousel=null}return}
  if(!carousel){
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    carousel={renderer,ticket:0};
  }
  const viewer=carousel,ticket=++viewer.ticket;viewer.clean?.();
  const renderer=viewer.renderer;canvas.append(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.01,40),pivot=new T.Group();
  lightViewmodel(scene);
  scene.add(pivot,new T.HemisphereLight(0xfffaf0,0x8ba7b4,2.1));
  const light=new T.DirectionalLight(0xfff4d9,2.1);light.position.set(-1,3,3);scene.add(light);
  let cleanup,model,drag;
  const extents=new T.Vector3(.9,.28,.22),bounds=new T.Box3(),rotation=new T.Matrix4();
  const draw=()=>{if(viewer.ticket!==ticket)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;
    const tan=Math.tan(camera.fov*Math.PI/360);
    rotation.makeRotationFromEuler(pivot.rotation);
    bounds.min.copy(extents).negate();bounds.max.copy(extents);bounds.applyMatrix4(rotation);
    camera.position.z=bounds.max.z+1.14*Math.max(bounds.max.x/(tan*camera.aspect),bounds.max.y/tan);
    camera.updateProjectionMatrix();renderer.render(scene,camera)};
  const resize=new ResizeObserver(draw);resize.observe(canvas);
  renderer.domElement.onpointerdown=e=>{drag=[e.clientX,e.clientY];renderer.domElement.setPointerCapture(e.pointerId)};
  renderer.domElement.onpointermove=e=>{if(!drag)return;pivot.rotation.y+=(e.clientX-drag[0])*.009;pivot.rotation.x=T.MathUtils.clamp(pivot.rotation.x+(e.clientY-drag[1])*.008,-1.3,1.3);drag=[e.clientX,e.clientY];draw()};
  renderer.domElement.onpointerup=renderer.domElement.onpointercancel=()=>{drag=null};
  viewer.clean=()=>{resize.disconnect();cleanup?.();model?.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose()});scene.clear()};
  void (async()=>{
    const gltf=await asset(modelKey(gun,skin));if(ticket!==viewer.ticket)return;
    model=cloneRig(gltf.scene);
    if(skin)cleanup=await applyAppearance(model,skin);
    if(ticket!==viewer.ticket){cleanup?.();return}
    model.updateMatrixWorld(true);
    const box=new T.Box3();
    model.traverseVisible(o=>{if(o.isMesh && [o.material].flat().some(m=>m.visible))box.expandByObject(o,true)});
    if(box.isEmpty())return;
    box.getSize(extents).multiplyScalar(.5);
    model.position.sub(box.getCenter(new T.Vector3()));pivot.add(model);
    pivot.rotation.set(.08,muzzleAtMinX(model)?-.14:Math.PI+.14,-.045);
    draw();
    // Textures resolve separately from the mesh. Draw them once ready as well.
    for(let i=0;i<8 && ticket===viewer.ticket;i++){await new Promise(r=>setTimeout(r,240));draw()}
  })().catch(()=>{if(viewer.ticket===ticket)canvas.textContent='모델을 불러올 수 없습니다.'});
}
const heldSpans={'면도날 덩굴':.15,'아크 장미':.145,'포탑':.92,'알람봇':.35,'귀체':.20,'포박':.17,'추적귀':.24,'황혼':.20,'잠입 드론':.27,'특별 배송':.19,
  '소멸':.41,'장벽망':.22,'음향 센서':.19,'중력그물':.17,'지원봇':.26,'기절봇':.24,'요동봇':.26,'폭파봇 지옥':.19,
  '폭발 봇':.37,'폭발 팩':.19,'페인트탄':.17,'대미 장식':.92,'트레이드마크':.13,'랑데부':.12,'헤드헌터':.28,'역작':1.18,
  '파편/탄':.14,'플래시/드라이브':.16,'제로/포인트':.32,'무력화/명령':.18,'재생':.16,'정찰자':.19,'인도하는 빛':.22,'추적자':.24,
  '함정':.13,'사이버 감옥':.13,'스파이캠':.15,'신경 절도':.28};
const utilityItems = {
  '잠입 드론': 'stealth-drone',
  '올빼미 드론': 'owl-drone',
  '정찰용 화살': 'recon-bolt',
  '충격 화살': 'shock-dart',
  '사냥꾼의 분노': 'hunters-fury',
  '칼날 폭풍': 'blade-storm',
  '폭발 봇': 'boom-bot',
  페인트탄: 'paintshell',
  '폭발 팩': 'blast-pack',
  '대미 장식': 'showstopper',
  소이탄: 'incendiary',
  '자극제 신호기': 'stim-beacon',
  헤드헌터: 'headhunter',
  역작: 'tour-de-force',
  랑데부: 'rendezvous',
  트레이드마크: 'trademark',
  중력그물: 'gravnet',
  '음향 센서': 'sonic-sensor',
  스파이캠: 'spycam',
  함정: 'trapwire',
  '사이버 감옥': 'cyber-cage',
  나노스웜: 'nanoswarm',
  봉쇄: 'lockdown',
  알람봇: 'alarmbot',
  포탑: 'turret',
  지원봇: 'baby-wingman',
  기절봇: 'baby-dizzy',
  요동봇: 'baby-thrash',
  장벽망: 'barrier-mesh',
  소멸: 'annihilation',
  '아크 장미': 'arc-rose',
  '면도날 덩굴': 'razorvine',
  '신경 절도': 'neural-theft',
  '차원 표류': 'dimensional-drift',

  '폭파봇 지옥': 'mosh-pit',
  '제로/포인트': 'zeropoint',
  '플래시/드라이브': 'flashdrive',
  '뱀 이빨': 'snake-bite',
  '독성 연기': 'poison-cloud',
  '인도하는 빛': 'guiding-light-trinket',
  정찰자: 'trailblazer-trinket',
};
export async function warmLoadout(items){
  const ids=new Set();
  for(const [gun,skin] of items){
    const id=modelKey(gun,skin),spec=library.models[id];
    if(!spec)continue;
    ids.add(id);
    const actions=skin?.motionOn===false ? library.models[gun]?.actions : spec.actions??library.models[gun]?.actions;
    for(const action of Object.values(actions??{})){
      if(action.armFile)ids.add(action.armFile);
      if(action.gunFile)ids.add(action.gunFile);
    }
  }
  await Promise.allSettled([...ids].map(asset));
}
// Prepare the deployed or flying meshes for the agents actually in this room.
export async function warmWorldProps(world,skills,isCurrent){
  const fieldModels={'지원봇':'wingman','기절봇':'dizzy','요동봇':'thrash','인도하는 빛':'guiding-light','정찰자':'trailblazer'};
  const airborne=new Set(['recon-bolt','shock-dart','stealth-drone','owl-drone','spycam','guiding-light',
    'trailblazer','paintshell','zeropoint','blast-pack','flashdrive','thrash','mosh-pit','gravnet','barrier-mesh']);
  const ids=new Set(skills.map(name=>fieldModels[name]??utilityItems[name])
    .filter(id=>library.models[id] && (fieldProp(id) || airborne.has(id))));
  for(const name of skills)if(heldSpans[name] && library.models[utilityItems[name]])ids.add(utilityItems[name]);
  const keep=new Map();world.scene.userData.propAssets=keep;
  const staging=new T.Scene();staging.fog=world.scene.fog;
  for(const light of world.scene.children)if(light.isLight)staging.add(light.clone());
  await Promise.allSettled([...ids].map(async id=>{
    const task=asset(id);keep.set(id,task);
    try{
      const model=await task;if(!isCurrent())return;
      boundsFor(model,model.scene);
      const sample=cloneRig(model.scene);staging.add(sample);
    }catch(error){keep.delete(id);throw error;}
  }));
  try{
    if(isCurrent() && keep.size)await world.renderer.compileAsync(staging,world.camera);
  } finally {
    staging.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose()});staging.clear();
  }
}

export function firstPerson({collection=false}={}) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(48, 1, 0.007, 12);
  lightViewmodel(scene);
  scene.add(new T.HemisphereLight(0xfff5ed, 0x879ab6, 2.5));
  const sun = new T.DirectionalLight(0xffedda, 2);
  sun.position.set(1, 3, 2);
  scene.add(sun);
  let id = '',
    state,
    clock = 0,
    ready = false;
  const aimPoint = new T.Vector3(), playerEye = new T.Vector3();
  const beam=overdriveBeam(scene);
  const rack=new Map();
  let generation=0, retryAt=0, retryDelay=450;
  function release(model) {
    model.rig.removeFromParent();
    model.armMixer.stopAllAction();
    model.gunMixer.stopAllAction();
    model.strikeFx?.dispose();
    for(const material of model.armMaterials.values())material.dispose();
    model.disposeSkin?.();
    model.weapon.userData.release?.();
    model.bow?.dispose();
    if (model.spark.material.map !== glow()) model.spark.material.map?.dispose();
    model.spark.material.dispose();
    model.rig.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose()});
  }
  async function equip(agent, gun, skin, stamp, skill) {
    const ticket=++generation, requestedAt=clock;
    if(state){state.rig.removeFromParent();rack.set(state.stamp,state);}
    state=rack.get(stamp);
    ready=!!state;
    if(state){
      rack.delete(stamp);state.equip=clock;scene.add(state.rig);return;
    }
    if(rack.size>7){const [key,old]=rack.entries().next().value;rack.delete(key);release(old);}
    const arm = agents[agent] + '-fp',
      item = utilityItems[skill] ?? abilityWeapons[gun],
      native = library.models[arm]?.gestures?.[skill==='랑데부'?'chamber-cards':item],
      model = skill==='랑데부'?'chamber-cards':skill ? (item && library.models[item] ? item : 'paintshell') : modelKey(gun, skin),
      spec = library.models[model];
    if (!spec) return;
    const fallback = library.models[gun]?.actions ?? library.models.vandal.actions,
      poseKey = ['recon-bolt', 'shock-dart', 'hunters-fury'].includes(item) ? 'recon-bolt' :
        ['브리치','바이퍼','브림스톤','테호'].includes(agent) ? 'snake-bite' :
        ['네온','오멘','피닉스','세이지','하버','제트','아스트라','레이나','클로브'].includes(agent) ? 'baby-dizzy' : 'paintshell',
      donor = {'recon-bolt':'sova-fp','snake-bite':'viper-fp','baby-dizzy':'gekko-fp','paintshell':'raze-fp'}[poseKey],
      gesture = native?.idle ? native : library.models[donor]?.gestures?.[poseKey];
    const actions = usesBow(skill) ? library.models.guardian.actions :
      (skill || ['blades', 'tour', 'headhunter'].includes(gun)) && gesture?.idle
        ? gesture
        : skin?.motionOn === false
          ? fallback
          : spec.actions?.idle
            ? spec.actions
            : fallback;
    if (!actions?.idle) return;
    const sources = [
      ...new Set(
        Object.values(actions)
          .flatMap((v) => [v.armFile, v.gunFile])
          .filter(Boolean),
      ),
    ];
    const reference = actions === gesture && !native?.idle ? donor : arm;
    const [a, g, gestureRig, ...externals] = await Promise.all([
      asset(arm),
      asset(['shock-dart', 'recon-bolt'].includes(item) && skill ? 'hunters-fury' : model),
      asset(reference),
      ...sources.map(asset),
    ]);
    if (generation !== ticket) return;
    const rig = cloneRig(a.scene),
      weapon =
        skill && !library.models[item]
          ? abilityProp(agent,skill)
          : cloneRig(g.scene);
    const disposeSkin = !skill && skin ? await applyAppearance(weapon, skin) : null;
    if (generation !== ticket) {
      disposeSkin?.();
      weapon.userData.release?.();
      return;
    }
    const socket = rig.getObjectByName(spec.fp?.Bone ?? 'R_WeaponMaster');
    if (!socket) {disposeSkin?.();weapon.userData.release?.();return;}
    const armMaterials=new Map();
    if(collection){
      // These meshes are shared with the game, whose cuff shader is tuned for
      // its fixed eye. The collection poses the entire arm geometrically.
      rig.traverse(node=>{
        if(!node.isSkinnedMesh)return;
        const copies=[node.material].flat().map(material=>{
          if(!armMaterials.has(material))armMaterials.set(material,material.clone());
          return armMaterials.get(material);
        });
        node.material=Array.isArray(node.material)?copies:copies[0];
      });
    }else sleeveEdges(rig);
    if(!native?.idle && skill && ['blast-pack','stealth-drone','spycam','trademark','cyber-cage','neural-theft','arc-rose','razorvine'].includes(item)){
      const box=boundsFor(g,weapon),span=box.getSize(new T.Vector3()),width=heldSpans[skill];
      const factor=width/Math.max(span.x,span.y,span.z,.001),center=box.getCenter(new T.Vector3());
      const carrier=new T.Group(); carrier.add(...[...weapon.children]);weapon.add(carrier);
      carrier.scale.setScalar(factor);carrier.position.copy(center).multiplyScalar(-factor);
    }
    if(skill==='포탑' || skill==='알람봇')weapon.visible=false;
    socket.add(weapon);
    const rot = spec.fp?.Rotation ?? { X: 0, Y: 90, Z: 0 };
    weapon.rotation.set(...[rot.X, rot.Y, rot.Z].map(T.MathUtils.degToRad));
    const gunMixer = new T.AnimationMixer(weapon),
      armMixer = new T.AnimationMixer(rig);
    const banks = Object.fromEntries(sources.map((u, i) => [u, externals[i].animations]));
    const poses = {};
    for (const [name, v] of Object.entries(actions)) {
      const h = (banks[v.armFile] ?? gestureRig.animations).find((c) => c.name === v.arms),
        w = (banks[v.gunFile] ?? g.animations).find((c) => c.name === v.weapon);
      if (h)
        poses[name] = {
          hands: armMixer.clipAction(h),
          gun: w ? gunMixer.clipAction(w) : null,
          duration: h.duration,
        };
    }
    if (!poses.idle) {for(const m of armMaterials.values())m.dispose();disposeSkin?.();weapon.userData.release?.();return;}
    scene.add(rig);
    const eye = rig.getObjectByName('Camera'),
      muzzle = muzzleSocket(weapon);
    const spark = new T.Sprite(
      new T.SpriteMaterial({
        color: 0xffd27a,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    spark.material.map = glow();
    if (skin?.visualOn && skin.tint) spark.material.color.set(skin.tint);
    spark.scale.set(0.14, 0.14, 1);
    spark.visible = false;
    muzzle?.add(spark);
    const knives =
      gun === 'blades'
        ? Array.from({ length: 5 }, (_, i) => weapon.getObjectByName('Knife' + (i + 1)))
        : null;
    state = { stamp, rig, weapon, armMaterials, eye, muzzle,beamTip:skill==='오버드라이브'?rig.getObjectByName('R_Index3'):null, spark, knives, disposeSkin, armMixer, gunMixer, poses,
      design:!skill && skin?.motionOn ? skinDesign(skin) : undefined,
      sharedClips:new Set(['inspect','equip','reload'].filter(tag=>actions[tag]?.arms===fallback[tag]?.arms && actions[tag]?.armFile===fallback[tag]?.armFile)),
      strikeFx:!skill && skin ? strikeVisual(weapon,gun,skin,muzzle) : null,
      presentation:!skill && skin ? suspendedGrip(rig,weapon,skin) : null,
      supportHand:rig.getObjectByName('L_Hand'),
      gesture:skill && !native?.idle && !usesBow(skill)?authoredHandling(rig,weapon,eye,skill)??skillHandling(rig,weapon,eye,skill):null,
      bow:usesBow(skill)?bowPresentation(rig,weapon,skill,eye):null,
      articulation:skill ? null : skinArticulation(rig,weapon,gun,skin,actions,fallback),
      core:!skill && gun==='vandal' ? coreHandling(rig,weapon) : null,
      grip:skill ? null : firearmGrip(rig,weapon,gun),
      contact:skin && !skill ? gripContact(rig,weapon) : null,
      fingers: bindFingers(rig), equip: requestedAt };
    ready = true;
  }
  function pose(tag, ratio) {
    const next = state.poses[tag] ?? state.poses.idle;
    if (state.pose !== next) {
      state.armMixer.stopAllAction();
      state.gunMixer.stopAllAction();
      for (const a of [next.hands, next.gun])
        if (a) {
          a.reset().play();
          a.paused = true;
        }
      state.pose = next;
    }
    for (const a of [next.hands, next.gun])
      if (a) a.time = Math.min(a.getClip().duration * 0.999, Math.max(0, ratio) * a.getClip().duration);
    state.armMixer.update(0);
    state.gunMixer.update(0);
  }
  return {
    update(p, gun, skin, now, enabled, reloadSeconds, skill = '', charge = 0) {
      clock = now;
      const stamp = skill ? [p.agent,'skill',skill].join('/') : [p.agent,gun,skin?.profileKey].join('/');
      if (id !== stamp || (retryAt && performance.now() >= retryAt)) {
        if (stamp !== id) retryDelay = 450;
        id = stamp;
        retryAt = 0;
        this.loading = equip(p.agent, gun, skin, stamp, skill).catch((error) => {
          if (id !== stamp) return;
          console.warn('1인칭 모델', error.message);
          retryAt = performance.now() + retryDelay;
          retryDelay = Math.min(8000, retryDelay * 2);
        });
      }
      this.visible = !!(ready && enabled);
      if (!this.visible) return false;
      const age = now - p.shot,
        inspection = inspectLength(gun, skin),
        idle = Math.max(0.1, state.poses.idle.duration),
        equipSeconds = Math.max(
          0.1,
          (skill ? timing[skill]?.['equip time'] : p.drawDuration || WEAPONS[gun]?.equip) ?? state.poses.equip?.duration ?? 0.65,
        ),
        fireSeconds = Math.max(0.06, state.poses.fire?.duration ?? 0.26);
      const strike = p.strike,
        bladeAttack = !skill && ['melee', 'blades'].includes(gun) && strike?.weapon === gun;
      const attackSeconds=gun==='melee' ? (strike?.alt ? 1 : .5) : .3;
      const attackName = strike?.alt ? 'alt attack' : 'attack ' + (strike?.combo ?? 1),
        attackPose = state.poses[attackName] ? attackName : state.poses['attack 1'] ? 'attack 1' : 'fire';
      let tag = 'idle',
        ratio = (now % idle) / idle;
      if (skill) {
        const cast = p.lastCast;
        const gesture =
          cast?.name === skill &&
          cast.end > now &&
          [cast.alt && 'short throw', 'cast', 'throw', 'fire','place'].find((name) => state.poses[name]);
        if (gesture) {
          tag = gesture;
          ratio = (now - cast.at) / Math.max(0.05, cast.end - cast.at);
        } else if (now - state.equip < equipSeconds && state.poses.equip) {
          tag = 'equip';
          ratio = (now - state.equip) / equipSeconds;
        }
      } else if (p.reloading > now) {
        tag = 'reload';
        ratio = 1 - (p.reloading - now) / reloadSeconds;
      } else if (p.inspectUntil > now) {
        tag = 'inspect';
        ratio = 1 - (p.inspectUntil - now) / inspection;
      } else if (bladeAttack && age >= 0 && age < attackSeconds) {
        tag = attackPose;
        ratio = age / attackSeconds;
      } else if (!['blades', 'melee'].includes(gun) && age >= 0 && age < fireSeconds) {
        tag = 'fire';
        ratio = age / fireSeconds;
      } else if (now - state.equip < equipSeconds) {
        tag = 'equip';
        ratio = (now - state.equip) / equipSeconds;
      }
      state.presentation?.restore();
      state.grip?.restore();
      state.core?.restore();
      state.gesture?.restore();
      state.contact?.restore();
      state.fingers.restore();
      state.articulation?.restore();
      const customCore=state.core && (tag==='reload' || tag==='inspect' || tag==='equip');
      const guided=signatureTrack(skin,gun,tag);
      const floatingLoad=guided && tag==='reload' && ['kuronami','chronovoid'].includes(skin.banner);
      const sourceRatio=!guided && !customCore && state.design && state.sharedClips.has(tag) && (tag!=='inspect' || skin?.inspectOn!==false)
        ? rigClock(state.design,tag,ratio) : ratio;
      pose(customCore || floatingLoad?'idle':tag,T.MathUtils.clamp(sourceRatio,0,1));
      if(!customCore)state.articulation?.update(bladeAttack && tag===attackPose ? attackName : tag,ratio,age);
      if (!customCore && !skill && skin && (tag==='inspect' || tag==='reload' || tag==='equip'))
        if(guided || !state.fingers.apply(skin, tag, ratio))state.contact?.apply(ratio);
      if(skill==='폭발 팩'){
        const cast=p.lastCast;
        state.weapon.visible=!(cast?.name===skill && cast.end>now && (cast.alt || now-cast.at>.14));
      }
      if(skill==='차원 표류')state.weapon.visible=!(p.phaseUntil>now && now>(p.driftEntered??0)+.48);
      state.weapon.userData.animate?.(now,tag,ratio,p.pulseMode);
      state.weapon.userData.drawGlow?.(tag,ratio);
      state.weapon.userData.foldBlade?.(tag,ratio);
      if(state.core)state.core.update(tag,ratio,now);
      else if(state.weapon.userData.chaosCore?.enabled)state.weapon.userData.chaosCore.update(tag,ratio,now);
      if(!customCore)state.grip?.update(tag,ratio,skin,p.ads);
      state.gesture?.update(tag,ratio,now);
      state.bow?.update(charge,tag,ratio);
      state.presentation?.pose(tag,ratio,now);
      state.weapon.userData.originOpen?.(tag,ratio);
      state.weapon.userData.collectionUpdate?.(tag,ratio,now,state.supportHand);
      if(state.weapon.userData.spareMagazine)state.weapon.userData.spareMagazine.visible=!customCore && !floatingLoad && tag==='reload' && sourceRatio>.12 && sourceRatio<.82;
      if (state.knives) {
        const mag = p.kit.special?.mag ?? 0;
        state.knives.forEach((knife, i) => {
          if (knife) knife.visible = i >= 5 - mag;
        });
      }
      if (state.eye) state.eye.getWorldPosition(cam.position);
      else cam.position.set(0, 1.5, 0);
      cam.lookAt(cam.position.x + 1, cam.position.y, cam.position.z);
      if(p.ads && !skill && state.muzzle && tag!=='reload' && tag!=='inspect'){
        state.muzzle.getWorldPosition(aimPoint);
        cam.position.z=aimPoint.z;
        cam.position.y=aimPoint.y+(gun==='headhunter'?.052:.083);
      }
      const sample = !guided && !customCore && !skill && !state.articulation?.carriesPath(tag) && !premiumMotion(skin,tag) && sampleMotion(motionAction(skin, tag), ratio);
      if (sample) {
        // The capture measures the foreground relative to the playfield. Move the first-person
        // camera only; movement, crosshair, and hit envelopes remain in world coordinates.
        cam.translateX(-sample[0] * 0.38);
        cam.translateY(sample[1] * 0.22);
        cam.rotateZ(sample[2] * 0.55);
      }
      if(skill && ['웨이레이','세이지','레이나','오멘','제트'].includes(p.agent)){
        cam.position.x-=.11;cam.position.y-=.026;
      }
      if(!p.ads && !skill){
        const handling=tag==='reload'||tag==='inspect'?Math.sin(Math.PI*ratio):0;
        const tall = Math.max(1, 1.70 / Math.max(.6, cam.aspect));
        const pullback = (gun==='melee' ? .065 : .035) + .032 * handling;
        cam.position.x -= pullback * Math.min(1.75,tall);
        cam.position.z += (tag==='inspect'?.048:-.026) * handling;
        if(gun!=='melee'){cam.position.z-=.057;cam.position.y-=.032;}
      }
      cam.fov = p.ads ? 43 : skill ? 59 : gun==='melee'?67:58;
      state.strikeFx?.update(strike?.weapon===gun ? age : Infinity,p.shot,strike?.alt);
      state.spark.visible = !state.strikeFx && !skill && !['melee', 'blades'].includes(gun) && age >= 0 && age < 0.072;
      return true;
    },
    async warmSkills(renderer,p,gun,skin,skills,now,reload,isCurrent){
      const target=new T.WebGLRenderTarget(32,32);
      try{
        for(const skill of skills){
          if(!isCurrent())break;
          this.update(p,gun,skin,now,true,reload,skill);await this.loading;
          if(!isCurrent() || !this.update(p,gun,skin,now,true,reload,skill))continue;
          await renderer.compileAsync(scene,cam);if(!isCurrent())break;
          const previous=renderer.getRenderTarget();
          try{renderer.setRenderTarget(target);this.render(renderer,1);}
          finally{renderer.setRenderTarget(previous);}
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
      } finally {
        target.dispose();
        if(isCurrent()){this.update(p,gun,skin,now,true,reload);await this.loading;}
      }
    },
    render(renderer, aspect, showcase=false,hit=null,worldCamera=null) {
      if (!this.visible) return;
      if(showcase){
        playerEye.copy(cam.position);
        cam.translateZ(.18);
        cam.translateY(-.075);
      }
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      beam.draw(state?.beamTip,hit,worldCamera,cam,clock);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(scene, cam);
      if(showcase) cam.position.copy(playerEye);
      renderer.autoClear = true;
    },
    dispose() {
      id = '';
      generation++;
      if(state)release(state);
      for(const old of rack.values())release(old);
      beam.dispose();rack.clear();state=null;ready=false;this.visible=false;
    },
    scene,
    cam,
    get weapon(){return state?.weapon;},
    get rig(){return state?.rig;},
  };
}
let lightMap;
function glow() {
  if (lightMap) return lightMap;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'white');
  g.addColorStop(0.2, '#fff2bb');
  g.addColorStop(0.5, '#ffa94d99');
  g.addColorStop(1, '#ff990000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return (lightMap = new T.CanvasTexture(c));
}
