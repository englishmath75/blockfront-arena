import * as T from 'three';
import {course,rangeItems,bell} from './range-layout.js';

const colors={paving:0xb9a895,plaster:0xc99d83,stone:0x9c8b78,wood:0x69493e,tile:0xae6450,stairs:0x9b9a91,slate:0x657479,basement:0x637682,rock:0x746975,limestone:0xd9bf9b,cornice:0xbda594,crate:0xb18357,console:0x293d45,desk:0x855d49};
function surfaceFinish(mat,kind){
  const floor=kind==='paving'||kind==='slate',wood=['wood','crate','desk'].includes(kind),roof=kind==='tile';
  // World-space patterns retain the scale of the masonry across differently sized instances.
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vRangePoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`#ifdef USE_INSTANCING
      vRangePoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
      vRangePoint=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif
      #include <project_vertex>`);
    shader.fragmentShader='varying vec3 vRangePoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 rp=vRangePoint;
      vec3 norm=abs(normalize(cross(dFdx(rp),dFdy(rp))));
      vec2 uv=norm.y>.68?rp.xz:(norm.x>.68?rp.zy:rp.xy);
      float broad=sin(uv.x*.73+sin(uv.y*.48))*.45+sin(uv.y*.93+uv.x*.41)*.3;
      vec2 row=uv/vec2(${floor?'1.9,.97':wood?'.43,3.7':roof?'.62,.77':'1.45,.57'});
      row.x+=.5*mod(floor(row.y),2.);
      vec2 seams=min(fract(row),1.-fract(row));
      float joint=1.-smoothstep(.004,.018,min(seams.x,seams.y));
      float tone=fract(sin(dot(floor(row),vec2(43.13,37.79)))*4123.71);
      diffuseColor.rgb*=.965+broad*.050+tone*.066-joint*${wood?'.14':roof?'.20':floor?'.115':'.052'};
      ${wood?'diffuseColor.rgb*=.95+.055*sin(uv.x*35.+sin(uv.y*2.3)*1.6);':''}
      ${floor?`float edge=(1.-smoothstep(9.,16.,abs(rp.x)));
        float insideHall=(1.-smoothstep(14.,19.,rp.z))*smoothstep(-25.,-19.,rp.z);
        diffuseColor.rgb*=mix(vec3(.76,.79,.82),vec3(1.),1.-insideHall*(1.-edge)*.8);
        float truss=1.-smoothstep(.03,.26,abs(mod(rp.z+rp.x*.16,7.)-3.5));
        diffuseColor.rgb*=1.-.095*insideHall*truss;`:''}`);
  };
  mat.customProgramCacheKey=()=>'range-'+kind;
}
export function drawRange(scene,structure,put){
  const mats=new Map();
  function material(color){
    if(!mats.has(color))mats.set(color,new T.MeshLambertMaterial({color}));
    return mats.get(color);
  }
  const box=(color,x,y,z,w,h,d)=>put(material(color),x,y,z,w,h,d);
  function shape(geometry,color,x,y,z){
    const mesh=new T.Mesh(geometry,material(color));
    mesh.position.set(x,y,z);scene.add(mesh);return mesh;
  }
  for(const [kind,color] of Object.entries(colors))surfaceFinish(material(color),kind);
  for(const b of structure.boxes){
    box(colors[b.kind],b.x,b.y+b.h/2,b.z,b.w,b.h,b.d);
    if(b.kind==='crate'){
      for(const k of [-.41,.41])box(0x626362,b.x+b.w*k,b.y+b.h*.5,b.z,b.w*.068,b.h+.03,b.d+.05);
      box(0x72553e,b.x,b.y+b.h*.92,b.z,b.w+.04,.11,b.d+.04);
    }
  }
  function beam(a,b,size,color){
    const from=new T.Vector3(...a),to=new T.Vector3(...b),axis=to.clone().sub(from);
    const m=shape(new T.BoxGeometry(size,axis.length(),size),color,...from.lerp(to,.5).toArray());
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
  }
  // Terracotta roofing, exposed timber, skylights and the far wall's arched windows.
  for(const z of [-21,-14,-7,0,7,14]){
    box(0x6c5046,0,7.04,z,33.5,.29,.36);
    for(const sign of [-1,1]){
      beam([sign*16.5,6.84,z],[0,11.45,z],.34,0x614a40);
      beam([sign*14,7.05,z],[sign*10.3,8.67,z],.20,0x766052);
      box(0xdbc4a8,sign*16.28,4.36,z,1.34,.27,1.34);
      box(0x896f5c,sign*16.28,.60,z,1.18,1.2,1.18);
    }
  }
  for(const sign of [-1,1])for(let i=0;i<15;i++)
    box(i%3?0x9e5b4b:0xc77d60,sign*(8.5+i*.54),9.1-i*.15,-4,.11,.12,36.7);
  // The pitched canopy breaks open over the centre court; upper trusses and glazing frame the sky.
  for(const z of [-17.5,-10.5,-3.5,3.5,10.5]){
    for(const sign of [-1,1]){
      for(const x of [5.4,8.2,11.2]){
        const y=11.45-x*.278;
        box(0x775c4d,sign*x,y,z,.15,.16,7.1);
      }
      const rafter=shape(new T.BoxGeometry(7.5,.14,6.8),z===-3.5?0x8d7062:0x9d7762,sign*5.18,10.04,z);
      rafter.rotation.z=-sign*.272;
      for(const x of [2.5,4.4,6.6,8.5])box(0x664d42,sign*x,11.45-x*.278-.09,z,.095,.18,6.9);
    }
  }
  function gable(z){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-16.6,6.84,z,16.6,6.84,z,0,11.43,z],3));
    g.computeVertexNormals();const mat=material(0xc19b80);mat.side=T.DoubleSide;scene.add(new T.Mesh(g,mat));
    box(0xcab79c,0,6.89,z+.03,33.3,.24,.37);
  }
  gable(-22.42);
  for(const sign of [-1,1])for(const z of [-17.4,-10.4,-3.4,3.6,10.6]){
    box(0xa67a62,sign*16.3,4.98,z,.45,1.54,5.91);
    const ring=shape(new T.TorusGeometry(2.65,.16,6,22,Math.PI),0xd6b998,sign*16.01,3.95,z);ring.rotation.y=Math.PI*.5;ring.scale.y=.55;
    box(0x907166,sign*15.99,.48,z,.47,.96,6.2);
    box(0xd0b395,sign*15.72,1.07,z,.21,.16,6.25);
  }
  for(const x of [-9,9]){
    box(0x997d63,x,1.1,-20.85,4.6,2.2,1.26);
    for(const dx of [-1.9,-.65,.65,1.9])box(0x6d6254,x+dx,1.1,-20.15,.09,2.03,.13);
    box(0xc5ad83,x,2.19,-20.78,4.73,.1,1.46);
  }
  for(let k=-3;k<=3;k++){
    const x=k*4.25;
    box(0x88705e,x,3.65,-21.96,2.45,3.2,.12);
    box(0x596a70,x,3.75,-21.86,1.95,2.83,.12);
    const arch=shape(new T.TorusGeometry(1.12,.16,6,24,Math.PI),0xdac1a2,x,5.16,-21.84);
    arch.scale.y=.77;
    for(const dx of [-1.1,0,1.1])box(0xc1aa8d,x+dx,3.66,-21.74,dx?.20:.09,3.04,.16);
    box(0xc5ae91,x,3.8,-21.69,2.1,.13,.14);
    box(0xe0c5a3,x,2.15,-21.65,2.64,.23,.29);
  }
  // Hanging practice banners and sandbag parapets frame the lanes.
  for(const x of [-10.6,10.6]){
    box(0x6f3230,x,3.9,-21.55,1.32,2.9,.06);
    beam([x-.42,4.4,-21.50],[x+.04,3.56,-21.50],.105,0xe4c9a5);
    beam([x+.03,3.56,-21.50],[x+.43,4.08,-21.50],.105,0xe4c9a5);
  }
  for(const x of [-7.6,7.6])for(let i=0;i<3;i++){
    const bag=shape(new T.SphereGeometry(1,10,6),i%2?0xa39a7d:0xb0a288,x+i*.89-.9,.19,10.4);
    bag.scale.set(.63,.23,.38);
  }
  for(const x of [-16.4,16.4])for(let i=0;i<4;i++){
    box(0x98755e,x,1.18,15.4+i*.64,2.2,2.36,.6);
    box(0xe2c09b,x,2.40,15.4+i*.64,2.3,.09,.65);
  }
  for(const z of [9,2,-5,-12]){box(0xddcba5,0,.014,z,26,.022,.055);
    for(let x=-12;x<=12;x+=3)box(0xf1d993,x,.016,z,.06,.025,.44);}
  for(const x of [-14.1,14.1])box(0xd4b26e,x,.013,-4,.09,.022,34);
  function panel(x,y,z,w,h,width,height,draw){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas);
    tex.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}));
    mesh.position.set(x,y,z);scene.add(mesh);
    const update=value=>{draw(ctx,width,height,value);tex.needsUpdate=true;};update();
    update.mesh=mesh;return update;
  }
  function print(c,s,x,y,sz,color='#e5f7ee'){
    c.font='700 '+sz+'px "Malgun Gothic",Arial,sans-serif';c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y);
  }
  for(const item of rangeItems){
    panel(item.x,item.y,item.z,item.w,item.h,320,96,(c,w,h)=>{
      c.fillStyle='#274446';c.fillRect(0,0,w,h);c.strokeStyle='#a9c8b5';c.lineWidth=5;c.strokeRect(4,4,w-8,h-8);print(c,item.label,w/2,h/2,46);
    });
  }
  panel(0,1.35,12.502,2.65,.13,500,36,(c,w,h)=>{c.fillStyle='#293d45';c.fillRect(0,0,w,h);print(c,'사격 시험',w/2,h/2,26,'#dce6d6');});
  const score=panel(0,5.65,-10.2,5.6,1.88,640,216,(c,w,h,s)=>{
    c.fillStyle='#263b43';c.fillRect(0,0,w,h);c.strokeStyle='#72918d';c.lineWidth=6;c.strokeRect(4,4,w-8,h-8);
    c.fillStyle='#59716e';c.fillRect(w/2-1,27,2,160);
    print(c,'점수',w*.25,41,26,'#c7d8cc');print(c,'남은 표적',w*.75,41,26,'#c7d8cc');
    print(c,String(s?.score??0).padStart(2,'0'),w*.25,128,94);print(c,String(s?.left??0).padStart(2,'0'),w*.75,128,94);
  });
  box(0x3b4648,0,5.66,-10.36,5.85,2.08,.26);
  for(const x of [-2,2])box(0x4e4944,x,7.4,-10.38,.075,1.6,.075);
  const sig=(x,y,z,w,text)=>panel(x,y,z,w,.52,640,92,(c,width,height)=>{c.fillStyle='#435452';c.fillRect(0,0,width,height);print(c,text,width/2,height/2,48);});
  sig(17.5,1.6,9.4,3.1,'지하 사무실  ↘');sig(-13,1.5,21,3.3,'←  점프 코스');
  sig(-13,1.5,20.91,3.3,'점프 코스  →').mesh.rotation.y=Math.PI;
  for(const [x,z] of [[17.5,9.35],[-13,20.95]])box(0x465454,x,.76,z,.12,1.52,.1);
  for(const z of [-12,-8,-4,0,4,8])box(0xe4be83,17.22,-.1,z,.18,.17,.64);
  for(const x of [1,6,11,16]){box(0x333f48,x,-.75,-5.62,1.4,.22,.45);box(0xffe8ac,x,-.875,-5.62,1.2,.04,.34);}
  box(0x26333c,-.7,-3.33,-14.4,1.1,.62,.1);box(0x71afa8,-.7,-3.33,-14.33,.94,.47,.02);
  for(const x of [-4.75,-3.6])for(let j=0;j<3;j++)box(0x72604e,x,-4.05+j*.77,-15.8,1.05,.7,.63);
  // Broken volcanic islands and a Venetian skyline sit beyond the traversable terrace.
  const random=i=>{const n=Math.sin(73.17*i+17.1)*8317.42;return n-Math.floor(n);};
  const rock=new T.IcosahedronGeometry(1,0);
  for(let i=0;i<27;i++){
    const side=i%3,pos=-24+Math.floor(i/3)*6.4;
    const x=side===0?-22.6:side===1?25.4:pos,z=side===2?-27.5:pos;
    const crag=shape(rock,i%3?0x80757a:0x92838a,x,-3.4-random(i)*1.7,z);
    crag.scale.set(3.5+random(i+2),4+random(i)*2.2,4.1);
  }
  for(let i=0;i<42;i++){
    const angle=i*2.4,r=50+random(i)*40,x=Math.cos(angle)*r,z=Math.sin(angle)*r,y=-6+random(i+1)*12;
    const cliff=shape(rock,i%2?0x8b8081:0x887e89,x,y-5,z);
    cliff.scale.set(3+random(i+2)*5,5+random(i+3)*7,3+random(i+4)*5);
    if(i%3===0){
      box(0xc3a187,x,y+1,z,5.5,4.8,4.1);
      const roof=shape(new T.ConeGeometry(4.5,2.4,4),0xa56253,x,y+4.45,z);roof.rotation.y=Math.PI/4;
      for(const dx of [-1.4,0,1.4])box(0x655f62,x+dx,y+1.6,z+2.07,.65,1.3,.1);
    }
    if(i%4===1){const tree=shape(new T.ConeGeometry(.95,5.9,8),0x4a6659,x,y+4.2,z);tree.scale.z=.8;}
  }
  for(let i=0;i<course.length;i++){
    const s=course[i],next=course[Math.min(i+1,course.length-1)];
    if(i>0&&i<12){const crag=shape(rock,0x85767b,s.x,s.y-1.03,s.z);crag.scale.set(1.3,1.45,1.3);}
    if(i>11 && i<23)box(0x706060,s.x,s.y-.65,s.z,1.15,.65,1.2);
    const a=Math.atan2(next.x-s.x,next.z-s.z);
    for(const side of [-1,1]){
      const foot=shape(new T.CapsuleGeometry(.095,.14,2,8),s.checkpoint?0x74e7da:0x72b7d2,s.x+side*.15*Math.cos(a),s.y+.013,s.z-side*.15*Math.sin(a));
      foot.scale.z=.12;foot.rotation.order='YXZ';foot.rotation.set(Math.PI/2,a,0,'YXZ');
    }
  }
  const towerRoof=shape(new T.ConeGeometry(3.05,3.9,4),0x789089,-18.4,17,-13.7);towerRoof.rotation.y=Math.PI/4;
  box(0xcfb58e,-18.4,15.06,-13.7,4.25,.30,4.4);
  const bellMesh=shape(new T.LatheGeometry([[.04,-.39],[.42,-.39],[.35,-.27],[.28,.12],[.17,.29],[.07,.32]].map(([x,y])=>new T.Vector2(x,y)),32),0xb08b45,bell.x,bell.y,bell.z);
  box(0x755640,bell.x,14.61,bell.z,.1,.88,.1);
  shape(new T.SphereGeometry(.08,12,8),0x6b5542,bell.x,bell.y-.38,bell.z);
  const plate=panel(24.22,1.84,17,1.9,1.9,448,448,(c,w,h,hits=[])=>{
    c.fillStyle='#c5bfac';c.fillRect(0,0,w,h);
    for(let i=5;i>=1;i--){c.beginPath();c.arc(w/2,h/2,(w*.092)*i,0,2*Math.PI);c.fillStyle=['','#ee8c68','#405159','#aab5ac','#58696a','#e1d7bc'][i];c.fill();}
    c.fillStyle='#fdffb7';for(const [x,y] of hits){c.beginPath();c.arc((x+.5)*w,(.5-y)*h,4,0,2*Math.PI);c.fill();}
  });
  let last='',rang=-100,distance=5,hits=[];
  const strike=(x,y)=>{hits.push([x,y]);if(hits.length>45)hits.shift();plate(hits);};
  return {ring(now){rang=now;},strike,setDistance(m){distance=m;plate.mesh.position.z=22-m;hits=[];plate(hits);},
    get distance(){return distance;},update(s,now){
    const key=s.score+'|'+s.left;if(key!==last){score(s);last=key;}
    const t=now-rang;bellMesh.rotation.z=t<2?Math.sin(t*14)*Math.exp(-2*t)*.4:0;
  }};
}
