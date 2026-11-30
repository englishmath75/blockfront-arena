import * as T from 'three';
import signatures from './surface-signatures.json' with {type:'json'};
import flashes from './flash-curves.json' with {type:'json'};
import {skinDesign} from './skin-design.js';

export function finishSignature(skin){return signatures[skin?.variant]??signatures[skin?.id];}
export function muzzleSignature(skin){
  const finish=finishSignature(skin);
  if(!finish)return;
  const observed=skin.visualOn!==false && flashes[skin.id];
  if(observed)return {rays:observed[0],pulse:observed[1],duration:Math.min(.18,Math.max(.05,observed[2]/1000)),measured:true};
  const [rays,bands]=finish;
  return {rays,pulse:[0,255,178+Math.floor(bands[0]/6),100+Math.floor(bands[1]/4),50+Math.floor(bands[2]/6),16,0],measured:false};
}
export function curveAt(samples,phase){
  const i=Math.max(0,Math.min(1,phase))*(samples.length-1),a=Math.floor(i),b=Math.min(samples.length-1,a+1);
  return (samples[a]+(samples[b]-samples[a])*(i-a))/255;
}
// Use the artwork as relief for reconstructed pieces. Authored normal maps and
// chroma lookups are retained where the source model already provides them.
export function finishMaterials(root,skin){
  const data=finishSignature(skin),design=skinDesign(skin);if(!data || !design)return;
  const bands=data[1],response=(bands[2]+bands[3]+bands[4])/(3*255);
  const materials=new Map(),meshes=[];
  function finish(source){
    if(!source?.visible||!source.isMeshStandardMaterial||!source.map)return source;
    if(materials.has(source))return materials.get(source);
    const copy=source.clone(),compile=source.onBeforeCompile,key=source.customProgramCacheKey();
    if(!source.normalMap && !source.bumpMap){copy.bumpMap=source.map;copy.bumpScale=.105+.19*response+.09*design.gloss;}
    copy.onBeforeCompile=(shader,renderer)=>{
      compile.call(source,shader,renderer);
      shader.uniforms.skFinishResponse={value:response};
      shader.fragmentShader='uniform float skFinishResponse;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float skLuma=dot(diffuseColor.rgb,vec3(.213,.715,.072));
        roughnessFactor=clamp(roughnessFactor+(0.36-skLuma)*(.12+.12*skFinishResponse),.09,.98);`);
      if(copy.bumpMap===source.map){
        const bump=T.ShaderChunk.bumpmap_pars_fragment.replace(/texture2D\( bumpMap, ([^)]+) \)\.x/g,'dot(texture2D(bumpMap,$1).rgb,vec3(.213,.715,.072))');
        shader.fragmentShader=shader.fragmentShader.replace('#include <bumpmap_pars_fragment>',bump);
      }
    };
    copy.customProgramCacheKey=()=>'skin-surface-v1/'+key;
    materials.set(source,copy);return copy;
  }
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const original=mesh.material,enhanced=Array.isArray(original)?original.map(finish):finish(original);
    if(Array.isArray(original)?original.every((m,i)=>m===enhanced[i]):original===enhanced)return;
    meshes.push([mesh,original]);mesh.material=enhanced;
  });
  return ()=>{for(const [mesh,source] of meshes)mesh.material=source;for(const copy of materials.values())copy.dispose();};
}
