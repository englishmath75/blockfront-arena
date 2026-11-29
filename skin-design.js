import details from './skin-details.json' with {type:'json'};

// Turn, lift, wrist rotation and closure at the handoff between poses.
// The inspect gesture exposes the part the support hand is interacting with.
const materials = {
  tide:     {inspect:'cradle', draw:[-.30,.76,.64], fingers:[.52,-.26,-.32,.45,.68], roughness:.24,metalness:.25,hz:460,decay:.075},
  prism:    {inspect:'reflect',draw:[-.74,.80,-.66],fingers:[-.42,-.56,.25,.58,.78],roughness:.19,metalness:.36,hz:950,decay:.069},
  coil:     {inspect:'press',draw:[.72,.61,-.58],fingers:[.65,-.91,.44,.62,.71],roughness:.36,metalness:.48,hz:1320,decay:.039},
  living:   {inspect:'cradle',draw:[.43,.88,.70],fingers:[.42,-.50,-.34,-.14,.60],roughness:.64,metalness:.05,hz:510,decay:.047},
  filigree: {inspect:'trace',draw:[.65,.71,.46],fingers:[.40,-.88,-.17,.49,.72],roughness:.31,metalness:.52,hz:1640,decay:.059},
  frame:    {inspect:'brace',draw:[-.43,.58,.34],fingers:[.72,-.16,.51,.73,.84],roughness:.56,metalness:.38,hz:730,decay:.032},
  print:    {inspect:'turn',draw:[.49,.66,-.39],fingers:[.38,-.45,.16,.55,.70],roughness:.47,metalness:.18,hz:1040,decay:.030},
};
const gestures={
  cradle:[[.17,-.22,.63,.35,-.43],[.38,-.64,.91,.74,-.66],[.61,-.46,.82,.55,-.52],[.79,.38,.53,-.48,.45]],
  reflect:[[.18,-.34,.59,.31,-.29],[.37,-.75,.88,.77,-.72],[.58,.18,.9,-.24,-.64],[.72,.73,.70,-.68,-.28],[.86,.40,.41,-.26,.46]],
  press:[[.16,.27,.46,-.22,.32],[.33,.70,.76,.57,-.65],[.47,.74,.78,.67,-.77],[.54,.60,.72,.31,.35],[.71,-.49,.49,-.61,.53]],
  trace:[[.17,.33,.51,-.22,.13],[.34,.79,.80,.41,-.70],[.54,.88,.83,.77,-.73],[.71,.54,.63,.31,-.27],[.85,-.24,.32,-.33,.47]],
  brace:[[.18,.28,.36,.24,.45],[.39,.61,.59,.43,.51],[.61,.72,.70,-.21,-.18],[.81,-.22,.32,-.33,.51]],
  turn:[[.18,.44,.46,-.24,.22],[.37,.91,.75,.36,-.43],[.57,.78,.65,.57,-.21],[.78,-.43,.42,-.51,.43]],
};
const catalogue=new Map();
const rest=()=>[0,0,0,0,0];
export function skinDesign(skin) {
  const id=skin?.id, row=details[id];
  if(!row)return;
  if(catalogue.has(id))return catalogue.get(id);
  const [material,...values]=row, [x,y,grain,contrast,gloss,light,warmth]=values.map(v=>v/1000);
  const m=materials[material], [swing,rise,twist]=m.draw;
  const design={material,x,y,grain,contrast,gloss,light,warmth,...m,
    roughness:Math.min(.85,Math.max(.15,m.roughness+.21*grain-.18*gloss)),
    metalness:Math.min(.7,m.metalness+.12*contrast),
    release:.19+.13*y,seat:.57+.16*x,detail:.31+.25*x,
    equip:[rest(),[.17+.09*y,-swing*.58,.37*rise,-twist*.57,-.45],
      [.39+.13*x,swing,rise,twist,.34],[.66+.09*grain,swing*.28,rise*.36,-twist*.41,.68],[1,0,0,0,0]],
    inspection:[rest(),...gestures[m.inspect],[1,0,0,0,0]]};
  catalogue.set(id,design);
  return design;
}
// Preserve contact landmarks in the shared skeletal clip while changing when
// the hand releases, catches or turns the individual skin.
export function rigClock(design,tag,t){
  if(!design || t<=0 || t>=1)return t;
  let a,b,first,second;
  if(tag==='reload'){a=design.release;b=design.seat;first=.26;second=.69;}
  else if(tag==='inspect'){a=design.detail;b=.70+.12*design.grain;first=.42;second=.76;}
  else if(tag==='equip'){a=.17+.09*design.y;b=.52+.09*design.x;first=.21;second=.56;}
  else return t;
  const left=t<a?0:t<b?a:b,right=t<a?a:t<b?b:1;
  const deltaLeft=left===0?0:left===a?first-a:second-b;
  const deltaRight=right===1?0:right===a?first-a:second-b;
  const u=(t-left)/(right-left);
  return t+deltaLeft+(deltaRight-deltaLeft)*u*u*(3-2*u);
}
function pulse(t,center,width){
  const d=Math.max(0,1-Math.abs(t-center)/width);
  return d*d*(3-2*d);
}
// One curve per digit. All offsets return to the animated bind pose at the boundaries.
export function fingerContact(design,action,t,out){
  out.fill(0);
  if(!design||t<=0||t>=1)return out;
  const d=design;
  for(let i=0;i<5;i++){
    const lead=i*.011*(1+d.contrast);
    if(action==='inspect')out[i]=d.fingers[i]*pulse(t,d.detail+lead,.20+.10*d.grain)
      +(.32-.13*i)*pulse(t,.74-lead,.13);
    else if(action==='reload')out[i]=-(.36+i*.075)*pulse(t,d.release+lead,.12)
      +(.62+.40*d.fingers[i])*pulse(t,d.seat-lead,.11);
    else if(action==='equip')out[i]=-.35*pulse(t,.20+lead,.13)
      +(.44+.32*d.fingers[i])*pulse(t,.53+lead,.20);
    else if(action==='light'||action==='heavy')out[i]=(.39+.34*d.fingers[i])*pulse(t,.24+lead,action==='heavy'?.20:.12);
  }
  return out;
}
