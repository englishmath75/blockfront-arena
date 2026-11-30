import * as T from 'three';

// Pool all contact effects for a room. Each collision carries its own local
// surface normal and finish, even when the owner switches weapons right away.
export function skinImpacts(scene){
  const capacity=36,maxPieces=8;
  function batch(geometry,n){
    const mat=new T.MeshBasicMaterial({vertexColors:false,transparent:true,opacity:.82,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,side:T.DoubleSide});
    const mesh=new T.InstancedMesh(geometry,mat,n);mesh.frustumCulled=false;mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);return mesh;
  }
  const sparks=batch(new T.OctahedronGeometry(1),capacity*maxPieces),rings=batch(new T.TorusGeometry(1,.055,4,22),capacity);
  const slots=Array.from({length:capacity},()=>({end:-Infinity,point:new T.Vector3(),normal:new T.Vector3(),basis:new T.Quaternion()}));
  const normalZ=new T.Vector3(0,0,1),axisY=new T.Vector3(0,1,0),dir=new T.Vector3(),unit=new T.Object3D(),tint=new T.Color();
  let head=0,activeUntil=-Infinity;
  function add(point,normal,now,style){
    if(!style||!normal?.lengthSq()||!Number.isFinite(now))return;
    const s=slots[head];head=(head+1)%capacity;
    s.point.copy(point);s.normal.copy(normal).normalize();s.basis.setFromUnitVectors(normalZ,s.normal);
    s.style=style;s.start=now;s.end=now+style.life+.115;s.phase=now*3.4%6.28;activeUntil=Math.max(activeUntil,s.end);
  }
  function update(now){
    if(now>=activeUntil){sparks.count=rings.count=0;return;}
    let n=0,r=0;
    for(const s of slots){
      if(now<s.start||now>=s.end)continue;
      const p=s.style,t=(now-s.start)/(s.end-s.start),fade=1-t;
      const radius=(.08+p.reach*.75)*(.25+.75*t);
      const count=Math.min(maxPieces,p.petals);
      for(let i=0;i<count;i++){
        const weight=p.flash.rays[Math.floor(12*i/count)]/255;
        const a=i*Math.PI*2/count+s.phase;
        dir.set(Math.cos(a)*(.32+weight),Math.sin(a)*(.32+weight),.24+.62*(1-weight)).normalize().applyQuaternion(s.basis);
        unit.position.copy(s.point).addScaledVector(s.normal,.013).addScaledVector(dir,radius*(.45+weight));
        unit.quaternion.setFromUnitVectors(axisY,dir);
        const w=(p.form==='water'?.013:.006)*Math.sqrt(fade);
        unit.scale.set(w,w*(p.form==='water'?1.4:2+weight*3),w);unit.updateMatrix();sparks.setMatrixAt(n,unit.matrix);
        tint.setHex(i%3?p.tint:p.secondary).multiplyScalar(fade*(.75+weight));sparks.setColorAt(n++,tint);
      }
      if(['arc','void','water','facet'].includes(p.form)){
        unit.position.copy(s.point).addScaledVector(s.normal,.014);unit.quaternion.copy(s.basis);unit.scale.setScalar(radius*.59);unit.updateMatrix();rings.setMatrixAt(r,unit.matrix);
        rings.setColorAt(r++,tint.setHex(p.secondary).multiplyScalar(fade*.7));
      }
    }
    for(const [mesh,k] of [[sparks,n],[rings,r]]){
      mesh.count=k;if(k){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
    }
  }
  function dispose(){for(const m of [sparks,rings]){m.removeFromParent();m.dispose();m.geometry.dispose();m.material.dispose();}}
  return {add,update,dispose};
}
