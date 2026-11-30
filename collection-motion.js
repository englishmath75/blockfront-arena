import {firstPerson,inspectLength} from './actor-models.js';
import {WEAPONS} from './rules.js';
import {collectionCamera} from './collection-camera.js';
import {collectionArms} from './collection-arms.js';
import * as T from 'three';
import {finisher,recordedEffect} from './skin-performance.js';

export function collectionFinisher(container,skin,volume){
  if(!skin?.finishOn || !skin.family)return;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.05,50);
  const effect=finisher(scene,skin.family,{theme:skin.banner,x:0,y:0,z:0},0);
  if(!effect)return;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));container.replaceChildren(renderer.domElement);
  const floor=new T.Mesh(new T.CircleGeometry(4.2,64),new T.MeshStandardMaterial({color:0x19292f,roughness:.83}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.014;
  scene.add(floor,new T.HemisphereLight(0xe6f5ff,0x7996a3,1.95));
  const sun=new T.DirectionalLight(0xffeed4,2.1);sun.position.set(2,5,3);scene.add(sun);
  let frame,active=true;
  const start=performance.now(),elapsed=()=>Math.max(0,(performance.now()-start)/1000);
  const stopAudio=volume>0 && recordedEffect('finish-'+skin.family,volume,elapsed);
  function size(){
    const w=container.clientWidth,h=container.clientHeight;
    if(!w || !h)return;
    camera.aspect=w/h;const distance=Math.max(1,1.2/camera.aspect);
    camera.position.set(2.3*distance,2.6,5.9*distance);camera.lookAt(0,1.45,0);camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);renderer.render(scene,camera);
  }
  function render(){
    active=effect.update(elapsed());
    if(!active)return;
    renderer.render(scene,camera);frame=requestAnimationFrame(render);
  }
  const resize=new ResizeObserver(size);resize.observe(container);size();render();
  return ()=>{
    cancelAnimationFrame(frame);resize.disconnect();
    if(stopAudio)stopAudio();
    if(active)effect.update(Infinity);
    floor.geometry.dispose();floor.material.dispose();
    renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  };
}

// Share the match renderer's player rig and pose clock for collection playback.
export function collectionMotion(container,gun,skin,agent,name,onStart){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));container.replaceChildren(renderer.domElement);
  const view=firstPerson({collection:true}), stats=WEAPONS[gun];
  const duration=name==='light'?.5:name==='heavy'?1:name==='shot'?.40:name==='reload'?stats.reload:name==='inspect'?inspectLength(gun,skin):stats.equip;
  const player={agent,kit:{},shot:-20,drawDuration:stats.equip};
  const status=document.createElement('small');status.textContent='3D 동작 준비 중';container.append(status);
  let frame,dead=false,width=0,height=0,framing,arms,progress=0;
  function render(){
    const w=container.clientWidth,h=container.clientHeight;
    if(w>0 && h>0){
      if(w!==width || h!==height){width=w;height=h;renderer.setSize(w,h,false);}
      renderer.clear();
      if(framing){
        const camera=framing(w/h,progress);arms.pose(camera);
        try{renderer.render(view.scene,camera);}finally{arms.restore();}
      }
    }
  }
  const base=10;
  view.update(player,gun,skin,base,true,stats.reload);
  view.loading.then(()=>{
    if(dead)return;
    if(!view.update(player,gun,skin,base,true,stats.reload)){status.textContent='3D 동작을 불러올 수 없습니다.';return}
    status.remove();
    const from=base+(name==='equip'?0:stats.equip+.05);
    if(name==='shot'||name==='light'||name==='heavy')player.shot=from;
    if(name==='shot'||name==='light'||name==='heavy')player.strike={weapon:gun,alt:name==='heavy',combo:1,at:from};
    if(name==='reload')player.reloading=from+duration;
    if(name==='inspect')player.inspectUntil=from+duration;
    const pose=t=>view.update(player,gun,skin,from+t,true,stats.reload);
    arms=collectionArms(view.rig,view.weapon);
    framing=collectionCamera(view,pose,duration);
    const start=performance.now();
    onStart(duration);
    const draw=stamp=>{
      if(dead)return;
      const t=Math.min(duration+.15,Math.max(0,(stamp-start)/1000));
      progress=t/duration;pose(t);render();
      if(t<duration+.15)frame=requestAnimationFrame(draw);
    };
    draw(start);
  });
  const resize=new ResizeObserver(render);resize.observe(container);
  return ()=>{dead=true;cancelAnimationFrame(frame);resize.disconnect();view.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();status.remove()};
}
