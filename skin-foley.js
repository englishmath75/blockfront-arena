import {finishSignature} from './skin-finish.js';
import {skinDesign} from './skin-design.js';
import blades from './melee-families.json' with {type:'json'};

const plans=new WeakMap();
// Contact noise follows the envelope of the surface under the glove. Short
// mechanisms close sharply; fluid and organic surfaces lose high frequencies as they settle.
const contactFilters={
  tide:['bandpass',1.68,.53,.012],prism:['bandpass',1.34,.84,.004],
  coil:['bandpass',1.26,.63,.002],living:['lowpass',1.48,.38,.009],
  filigree:['bandpass',1.56,.74,.005],frame:['lowpass',2.22,.49,.003],print:['bandpass',1.04,.76,.004],
};
const bladeMass={straight:1,reverse:.9,butterfly:.64,karambit:.78,sword:1.30,heavy:1.58,fan:.71,dual:.85,fist:1.21,staff:1.46};
export function skinSoundPlan(skin,gun,action){
  const design=skinDesign(skin);
  if(!design||!gun||skin.soundOn===false)return;
  if(action==='inspect' && skin.inspectOn===false || action!=='shot' && skin.motionOn===false)return;
  let byAction=plans.get(skin);
  if(!byAction){byAction=new Map();plans.set(skin,byAction);}
  const key=gun+'/'+action;
  if(byAction.has(key))return byAction.get(key);
  const blade=gun==='melee', d=design;
  let url, gain, contacts;
  // The unpitched weapon take carries the body of the sound. Short, damped
  // contacts coincide with the same release, detail and seat poses as the rig.
  switch(action){
    case 'shot':
      if(blade)return;
      url='/weapon-audio/base-'+gun+'-shot.ogg';gain=.91;
      contacts=[[.015, .18, .71],[.048+d.grain*.025,.07,1.40]];break;
    case 'reload':
      if(blade)return;
      url='/weapon-audio/base-'+gun+'-reload.ogg';gain=.80;
      contacts=[[d.release,.21,1.26],[d.seat,.32,.74],[.83+d.grain*.06,.11,1.51]];break;
    case 'inspect':
      url='/weapon-audio/handling-inspect.ogg';gain=.20;
      contacts=[[d.detail,.22,1.42],[.72+d.grain*.10,.14,.74]];break;
    case 'equip':
      url='/weapon-audio/handling-equip.ogg';gain=.34;
      contacts=[[.23+d.y*.10,.16,.80],[.52+d.x*.09,.25,1.17]];break;
    case 'light':case 'heavy':
      if(!blade)return;
      url='/effects/knife-'+action+'.ogg';gain=.82;
      contacts=[[.19,.13,.74],[.27,action==='heavy'?.30:.19,1.16]];break;
    default:return;
  }
  const mass=blade?(bladeMass[blades[skin.id]]??1):1;
  const bands=finishSignature(skin)?.[1],contactTone=bands?(bands[3]-bands[1])/255:0;
  const plan={url,gain,contacts,filter:contactFilters[d.material],grain:d.grain,
    hz:d.hz*(.72+d.x*.32+d.contrast*.46+d.warmth*.18+contactTone*.12)/mass,
    decay:d.decay*(.72+d.light*.42+d.grain*.58)*Math.sqrt(mass),
    resonance:.74+1.70*d.gloss+.56*d.contrast,
    bodyDb:(d.warmth-.46)*3.8+(d.grain-.23)*2.4};
  byAction.set(key,plan);return plan;
}

const noiseByContext=new WeakMap();
function contactBuffer(context){
  if(noiseByContext.has(context))return noiseByContext.get(context);
  const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*.22),context.sampleRate);
  const samples=buffer.getChannelData(0);
  let word=8791;
  for(let i=0;i<samples.length;i++){word=(Math.imul(1664525,word)+1013904223)>>>0;samples[i]=word/2147483648-1;}
  noiseByContext.set(context,buffer);return buffer;
}
export function playFoley(context,buffer,plan,action,duration,volume,balance,offset=0){
  const pan=context.createStereoPanner(),body=context.createBiquadFilter(),mix=context.createGain();
  pan.pan.value=balance;mix.gain.value=volume*.78;
  body.type='lowshelf';body.frequency.value=260;body.gain.value=plan.bodyDb;
  const source=context.createBufferSource(),baseGain=context.createGain();
  source.buffer=buffer;baseGain.gain.value=plan.gain;
  source.connect(body).connect(baseGain).connect(mix).connect(pan).connect(context.destination);
  // Fit only the reload recording to the simulation's duration; never repitch a shot.
  const rate=action==='reload'&&duration>0 ? Math.max(.78,Math.min(1.28,buffer.duration/duration)) : 1;
  source.playbackRate.value=rate;
  const nodes=[source,body,baseGain,mix,pan],sources=[],now=context.currentTime;
  let active=0,cleaned=false;
  function ended(){if(--active<=0)dispose();}
  function dispose(){
    if(cleaned)return;cleaned=true;
    for(const s of sources){s.onended=null;try{s.stop();}catch{}}
    for(const n of nodes)n.disconnect();
    handle.onended?.();
  }
  const handle={stop:dispose,onended:null};
  if(offset*rate<buffer.duration){active++;sources.push(source);source.onended=ended;source.start(now,offset*rate);}
  for(const [phase,level,pitch] of plan.contacts){
    const relative=phase*(action==='shot'?1:duration)-offset;
    if(relative<-.025)continue;
    const start=now+Math.max(0,relative);
    const n=context.createBufferSource(),filter=context.createBiquadFilter(),env=context.createGain();
    const [type,from,to,attack]=plan.filter;
    n.buffer=contactBuffer(context);filter.type=type;filter.Q.value=plan.resonance;
    filter.frequency.setValueAtTime(plan.hz*pitch*from,start);
    filter.frequency.exponentialRampToValueAtTime(plan.hz*pitch*to,start+plan.decay);
    env.gain.setValueAtTime(.001,start);env.gain.exponentialRampToValueAtTime(level,start+Math.min(attack,plan.decay*.36));
    env.gain.exponentialRampToValueAtTime(.001,start+plan.decay);
    n.connect(filter).connect(env).connect(mix);nodes.push(n,filter,env);sources.push(n);active++;n.onended=ended;
    n.start(start,plan.grain*.045+(phase%1)*.012);n.stop(start+plan.decay+.004);
  }
  if(!active)dispose();
  return cleaned?null:handle;
}
