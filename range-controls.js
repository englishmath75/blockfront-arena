import {AGENTS,SLOTS,skillIcon} from './rules.js';
import {rangeItems,bell} from './range-layout.js';

export const rangeOptions={
  drill:{label:'시험',values:['속도 시험','50개 제거','100개 제거']},
  speed:{label:'속도',values:['쉬움','보통','어려움']},
  bots:{label:'연습 표적 수',values:['1','5','10']},
  strafe:{label:'표적 이동',values:['정지','좌우 이동']},
  armor:{label:'표적 보호막',values:['끔','켬']},
  infinite:{label:'무한 탄약',values:['끔','켬']}
};
export const defaultRange=()=>({drill:0,speed:0,bots:1,strafe:0,armor:0,infinite:1});
export function rangeSettings(s){
  return '<h2>사격장 설정</h2><div class="range-options">'+Object.entries(rangeOptions).map(([id,opt])=>
    '<fieldset><legend>'+opt.label+'</legend>'+opt.values.map((label,i)=>'<button data-range-option="'+id+'" data-choice="'+i+'" aria-pressed="'+(s[id]===i)+'">'+label+'</button>').join('')+'</fieldset>').join('')+'</div><button data-action="back-game">닫기 [F3]</button>';
}
export function skillSheet(agent){
  const a=AGENTS[agent];return '<section class="range-skills"><h2>'+agent+'</h2>'+a.gear.map((name,i)=>
    '<article><img src="'+skillIcon(agent,i)+'" alt=""><div><h3><kbd>'+SLOTS[i]+'</kbd> '+name+'</h3><p>'+a.info[i]+'</p></div></article>').join('')+'</section>';
}
export function rangeSwitch(ray,distance,targetDistance=5){
  for(const s of rangeItems){
    const d=(s.z-ray.origin.z)/ray.direction.z;
    if(d<0||d>distance+.001||ray.direction.z>=0)continue;
    if(Math.abs(ray.origin.x+ray.direction.x*d-s.x)<=s.w/2 && Math.abs(ray.origin.y+ray.direction.y*d-s.y)<=s.h/2)return {id:s.id,d};
  }
  const board=(22-targetDistance-ray.origin.z)/ray.direction.z;
  if(board>=0 && board<=distance && ray.direction.z<0){
    const x=(ray.origin.x+board*ray.direction.x-24.22)/1.9,y=(ray.origin.y+board*ray.direction.y-1.84)/1.9;
    if(Math.abs(x)<=.5 && Math.abs(y)<=.5)return {id:'target-point',x,y,d:board};
  }
  const x=bell.x-ray.origin.x,y=bell.y-ray.origin.y,z=bell.z-ray.origin.z;
  const d=x*ray.direction.x+y*ray.direction.y+z*ray.direction.z;
  if(d>0 && d<distance && x*x+y*y+z*z-d*d<=.43*.43)return {id:'bell',d};
}
export const targetX=i=>[-6,-2.8,.4,4.1,7.7,-8.3,-4.4,-.8,3,6.3][i];
export const targetZ=i=>[-5,-1,-7,-3,-9,-13,-15,-12,-16,-14][i];
export function setRangeTargets(match,active){
  const n=active?[1,5,10][match.range.bots]:0;
  match.practiceActive=active;
  for(const p of match.players)if(p.target)Object.assign(p,{x:targetX(p.i),z:targetZ(p.i),y:0,yaw:0,down:p.i>=n,hp:100,shield:match.range.armor?50:0});
}
