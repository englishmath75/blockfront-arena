import * as T from 'three';
// A single-stroke display alphabet with beveled ends; glyphs have physical
// depth so both sides of the projected badge can be read as it turns.
const alphabet={
 A:'07 02 20 42 47/04 44',B:'07 00 30 41 42 33 03/33 44 46 37 07',
 C:'40 10 01 06 17 47',D:'07 00 20 42 45 27 07',E:'40 00 07 47/03 33',
 F:'40 00 07/03 33',G:'40 10 01 06 17 47 44 24',H:'00 07/40 47/03 43',
 I:'00 40/20 27/07 47',J:'00 40 46 37 17 06',K:'00 07/40 03 47',
 L:'00 07 47',M:'07 00 23 40 47',N:'07 00 47 40',O:'10 30 41 46 37 17 06 01 10',
 P:'07 00 30 41 43 34 04',Q:'10 30 41 46 37 17 06 01 10/24 47',
 R:'07 00 30 41 43 34 04/24 47',S:'40 10 01 02 13 33 44 46 37 07',
 T:'00 40/20 27',U:'00 06 17 37 46 40','Ü':'01 06 17 37 46 41/10 11/30 31',
 V:'00 05 27 45 40',W:'00 07 24 47 40',X:'00 47/40 07',
 Y:'00 23 40/23 27',Z:'00 40 07 47','0':'10 30 41 46 37 17 06 01 10/06 41',
 '1':'02 20 27/07 47','2':'01 10 30 41 42 07 47','3':'00 30 41 42 33 23/33 44 46 37 07',
 '4':'00 04 44/40 47','5':'40 00 03 33 44 46 37 07','6':'40 10 01 06 17 37 46 44 33 03',
 '7':'00 40 17','8':'10 30 41 42 33 13 02 01 10/13 04 06 17 37 46 44 33','9':'47 41 30 10 01 03 14 44',
};
function lettering(text){
  const shapes=[];
  for(const [index,ch] of [...text].entries()){
    for(const path of (alphabet[ch]??'00 40 47 07 00').split('/')){
      const points=path.split(' ').map(v=>new T.Vector2((index*6+Number(v[0]))*.007,-Number(v[1])*.007));
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y;
        const k=.0038/Math.hypot(dx,dy),x=-dy*k,y=dx*k,shape=new T.Shape();
        shape.moveTo(a.x+x-dx*k,a.y+y-dy*k);shape.lineTo(b.x+x+dx*k,b.y+y+dy*k);
        shape.lineTo(b.x-x+dx*k,b.y-y+dy*k);shape.lineTo(a.x-x-dx*k,a.y-y-dy*k);shape.closePath();shapes.push(shape);
      }
    }
  }
  return new T.ExtrudeGeometry(shapes,{depth:.003,bevelEnabled:false});
}
function accent(pixels){
  const bins=Array.from({length:24},()=>[0,0,0,0]),color=new T.Color(),hsl={};
  for(let i=0;i<pixels.length;i+=12){
    if(pixels[i+3]<160)continue;
    const r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255;
    color.setRGB(r,g,b).getHSL(hsl);
    if(hsl.l<.12||hsl.l>.83||hsl.s<.24)continue;
    const bucket=bins[Math.min(23,Math.floor(hsl.h*24))],w=hsl.s*hsl.s*(.5+hsl.l);
    bucket[0]+=w;bucket[1]+=r*w;bucket[2]+=g*w;bucket[3]+=b*w;
  }
  const [w,r,g,b]=bins.reduce((a,v)=>v[0]>a[0]?v:a);
  return w?color.setRGB(r/w,g/w,b/w,T.SRGBColorSpace):color.setHex(0xb2deff);
}
export function teamProjection(root,mount,skin,bounds,muzzleLeft,pixels){
  const team=skin.name.match(/^VCT(?:\d+)?\s+x\s+(\S+)/i)?.[1];
  if(!team||!skin.soundOn)return;
  const carrier=new T.Group(),display=new T.Group(),light=new T.MeshBasicMaterial({color:accent(pixels),side:T.DoubleSide});
  const glass=new T.MeshBasicMaterial({color:light.color,opacity:.23,transparent:true,depthWrite:false,side:T.DoubleSide});
  carrier.applyMatrix4(mount.matrixWorld.clone().invert().multiply(root.matrixWorld));
  mount.add(carrier);carrier.add(display);
  const size=bounds.getSize(new T.Vector3()),middle=bounds.getCenter(new T.Vector3()),forward=muzzleLeft?-1:1;
  display.position.set(middle.x-forward*size.x*.10,bounds.max.y+size.x*.05,middle.z);
  display.rotation.y=muzzleLeft?0:Math.PI;
  const tag=new T.Shape();
  tag.moveTo(-.184,-.040);tag.lineTo(.156,-.040);tag.lineTo(.184,-.018);tag.lineTo(.184,.043);
  tag.lineTo(-.157,.043);tag.lineTo(-.184,.021);tag.closePath();
  const plate=new T.Mesh(new T.ExtrudeGeometry(tag,{depth:.005,bevelEnabled:false}),glass);display.add(plate);
  const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(tag.getPoints(1)),new T.LineBasicMaterial({color:light.color}));
  line.position.z=.007;display.add(line);
  const glyph=lettering(team);
  glyph.center();glyph.computeBoundingBox();const width=glyph.boundingBox.max.x-glyph.boundingBox.min.x;
  for(const side of [-1,1]){
    const word=new T.Mesh(glyph,light);word.position.z=side*.009;word.rotation.y=side>0?0:Math.PI;
    word.scale.x=Math.min(1,.28/Math.max(.01,width));display.add(word);
  }
  const update=(tag,t,now)=>{
    const show=tag==='inspect'?T.MathUtils.smoothstep(t,.13,.28)*(1-T.MathUtils.smoothstep(t,.83,.98)):0;
    display.visible=show>.001;if(!display.visible)return;
    display.scale.set(size.x*show,size.x*Math.min(1,show*1.8),size.x);
    display.position.y=bounds.max.y+size.x*(.04+show*.07+Math.sin(now*3)*.003);
    glass.opacity=.17+.09*show;
  };
  update('idle',0,0);root.userData.collectionUpdate=update;
  return ()=>{delete root.userData.collectionUpdate;carrier.removeFromParent();glyph.dispose();plate.geometry.dispose();line.geometry.dispose();line.material.dispose();light.dispose();glass.dispose();};
}
