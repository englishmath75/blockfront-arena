// Heights and distances are in metres. The same surfaces drive rendering and collision.
export const course=[
  [-19,27,0],[-21.5,28,.4],[-24,29,.9],[-26.3,28,1.42],[-28,26,1.94],
  [-29.5,23.8,2.46],[-30,21.2,2.98],[-30,18.6,3.50],[-29.4,16,4.02],
  [-28.3,13.6,4.54],[-27,11.3,5.06],[-26,8.9,5.58],[-25,6.5,6.10],
  [-24.4,4,6.62],[-24.4,1.4,7.14],[-24.4,-1.2,7.66],[-24.4,-3.8,8.18],
  [-24.4,-6.4,8.70],[-24.4,-9,9.22],[-24.4,-11.6,9.74],[-24.4,-14.2,10.26],
  [-23.4,-16.6,10.78],[-21,-17.5,11.30],[-18.7,-16.3,11.82],[-18.4,-13.7,12.34]
].map(([x,z,y],i)=>({x,z,y,w:i===24?3.9:2.15,d:i===24?3.14:2.15,checkpoint:i%6===0}));
export const rangeItems=[
  {id:'start',label:'시작',x:-.76,y:1.12,z:12.5,w:1.38,h:.39},
  {id:'practice',label:'연습',x:.76,y:1.12,z:12.5,w:1.38,h:.39},
  {id:'sens-down',label:'−',x:-1.17,y:.64,z:12.5,w:.53,h:.30},
  {id:'sens-fine-down',label:'−',x:-.54,y:.64,z:12.5,w:.31,h:.21},
  {id:'sens-fine-up',label:'+',x:.54,y:.64,z:12.5,w:.31,h:.21},
  {id:'sens-up',label:'+',x:1.17,y:.64,z:12.5,w:.53,h:.30},
  ...[5,10,20,30,50].map((n,i)=>({id:'distance-'+n,label:n+' m',x:23.15+i*.53,y:.79,z:20.6,w:.50,h:.31})),
  {id:'reset',label:'코스 초기화',x:-19,y:1,z:26.2,w:1.35,h:.47}
];
export const bell={x:-18.4,y:13.85,z:-14.4};
export function rangeBlocks(){
  const boxes=[];
  const block=(kind,x,y,z,w,h,d)=>boxes.push({kind,x,y,z,w,h,d});
  block('paving',-3,-.55,1.5,40,.55,59);
  block('paving',24,-.55,1.5,4,.55,59);
  block('paving',19.5,-.55,20,5,.55,22);
  block('paving',19.5,-.55,-16.5,5,.55,23);
  for(let i=0;i<22;i++)block('stairs',19.5,-4.84,8.7-i*.60,5,4.84-.21*(i+1),.60);
  block('slate',9.4,-4.9,-5.6,25.2,.28,4.4);
  block('slate',-.9,-4.9,-12.2,9.4,.28,9);
  block('basement',8,-4.62,-3.4,18,4.1,.26);
  block('basement',12.3,-4.62,-7.8,17,4.1,.28);
  block('basement',-5.6,-4.62,-11.2,.32,4.1,11.4);
  block('basement',3.8,-4.62,-12.4,.32,4.1,9.1);
  block('basement',-.9,-4.62,-16.7,9.5,4.1,.32);
  block('basement',21.95,-4.62,-5.9,.3,4.12,4.5);
  for(const x of [-16.3,16.3]){
    for(const z of [-21,-14,-7,0,7,14])block('plaster',x,0,z,1.05,6.8,1.05);
    for(const z of [-17.5,-10.5,-3.5])block('plaster',x,0,z,.65,4,6.2);
    block('wood',x,6.5,-3.5,.6,.49,36.4);
  }
  block('plaster',0,0,-22.4,33,7,.75);
  block('stone',0,0,-21.85,32.8,1.05,.35);
  for(const x of [-11.2,11.2])block('plaster',x,0,18.5,10,5.1,.7);
  for(const side of [-1,1])for(let i=0;i<8;i++)block('tile',side*(15.55-i),6.86+i*.28,-4,1.02,.25,36.5);
  block('plaster',-18.4,0,-13.7,3.4,11.97,2.60);
  for(const [i,p] of course.entries())if(i)block(i<12?'rock':i===24?'limestone':'cornice',p.x,p.y-.35,p.z,p.w,.35,p.d);
  for(const x of [-19.96,-16.84])for(const z of [-15.43,-11.97])block('limestone',x,12.34,z,.28,2.65,.28);
  for(const [x,z,w,h,d] of [[-12,-16,2.8,1.7,2.4],[-13.3,-13.7,1.6,1.3,1.6],[13,-18,3.2,1.9,2.2],[13,-18,2.7,3.15,1.7],[-12,13,2.4,1.55,2.1]])block('crate',x,0,z,w,h,d);
  block('console',0,0,12.16,3.25,1.40,.60);
  block('console',-19,0,26,1.54,1.29,.32);
  block('console',24.21,0,20.4,2.86,.99,.32);
  block('desk',-.7,-4.62,-14.1,3.25,.9,1.35);
  return boxes;
}
export function onCourse(p,step){return Math.abs(p.y-step.y)<.13 && Math.abs(p.x-step.x)<=step.w/2+.1 && Math.abs(p.z-step.z)<=step.d/2+.1;}
export function advanceCourse(run,p,now){
  if(!run && onCourse(p,course[0]))return {at:now,index:0,save:0};
  if(!run || run.end!=null)return run;
  const next=run.index+1;
  if(next<course.length && onCourse(p,course[next])){
    run.index=next;if(course[next].checkpoint)run.save=next;
    if(next===course.length-1)run.end=now;
  }
  return run;
}
export function rangeFloor(x,z){
  return x>=-23&&x<=26&&z>=-28&&z<=31 || course.some(p=>Math.abs(x-p.x)<=p.w/2+.35 && Math.abs(z-p.z)<=p.d/2+.35);
}
