import { skinProfile, stageNames } from './skin-levels.js';
import timing from './ability-times.json' with { type: 'json' };
import demos from './ability-demos.json' with { type: 'json' };
import { AGENTS, WEAPONS, ARMOR, SLOTS, GAME_MODES, skillIcon } from './rules.js';
import { MAPS } from './arena.js';
import skins from './skins.json' with { type: 'json' };
export const escape = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const btn = (action, label, style = '') =>
  '<button class="' + style + '" data-action="' + action + '">' + label + '</button>';
export function lobby(map, mode) {
  return (
    '<header class="topbar"><b>VALORANT</b><nav>' +
    btn('home', '플레이', 'active') +
    btn('agents', '요원') +
    btn('collection', '컬렉션') +
    btn('secrets','발견 수첩') +
    '</nav>' +
    btn('settings', '설정') +
    '</header>' +
    '<div class="lobby-art" aria-hidden="true"></div><section class="lobby-main"><span class="eyebrow">VALORANT // 플레이</span><h1>플레이</h1>' +
    '<div class="mode-tabs">' +
    GAME_MODES.map(
      (m) => '<button data-mode="' + m + '" aria-pressed="' + (mode === m) + '">' + m + '</button>',
    ).join('') +
    '</div>' +
    '<label class="field">맵<select id="map-choice">' +
    MAPS.map((m) => '<option ' + (m.name === map ? 'selected' : '') + '>' + m.name + '</option>').join('') +
    '</select></label>' +
    '<div class="row">' +
    btn('find', mode === '사용자 설정 게임' ? '방 만들기' : '대전 찾기', 'primary') +
    (mode === '사용자 설정 게임' ? '' : btn('create-room','친구와 방 만들기')) +
    btn('join', '코드로 참가') +
    btn('tour', '맵 자유 연습') +
    '</div>' +
    '<button class="range-link" data-action="range"><span>◎</span><span><strong>사격장</strong><small>사격 시험 · 점프 코스 · 자유 구매</small></span><b>↗</b></button></section>'
  );
}
export function agentCards(id) {
  const a = AGENTS[id];
  return (
    '<div class="agent-layout"><div class="agent-roster">' +
    Object.values(AGENTS)
      .map(
        (o) =>
          '<button title="' +
          o.name +
          '" aria-label="' +
          o.name +
          '" data-agent="' +
          o.name +
          '" aria-pressed="' +
          (o === a) +
          '"><img src="' +
          o.icon +
          '" alt=""><small>' +
          o.name +
          '</small></button>',
      )
      .join('') +
    '</div>' +
    '<article class="agent-detail" style="--agent:' +
    a.color +
    '"><img class="agent-face" src="' +
    a.icon.replace('/agents-', '/agent-').replace('.png', '.webp') +
    '" alt=""><small>' +
    a.role +
    '</small><h2>' +
    a.name +
    '</h2>' +
    a.gear
      .map(
        (name, i) =>
          '<details ' +
          (i === 2 ? 'open' : '') +
          '><summary><img alt="" src="' +
          skillIcon(id, i) +
          '"><kbd>' +
          SLOTS[i] +
          '</kbd> ' +
          escape(name) +
          '</summary><p>' +
          escape(a.info[i]) +
          '</p>' +
          [
            ['equip time', '장착'],
            ['duration', '지속'],
            ['unequip time', '무기 복귀'],
          ]
            .filter(([k]) => timing[name]?.[k] !== undefined)
            .map(([k, label]) => label + ' ' + timing[name][k] + '초')
            .join(' · ') +
          (demos[name]
            ? '<details class="ability-demo"><summary>스킬 시연</summary><video controls playsinline preload="none" src="' +
              demos[name] +
              '"></video></details>'
            : '') +
          '</details>',
      )
      .join('') +
    (a.passive ? '<small>기본 지속 효과 · ' + escape(a.passive) + '</small>' : '') +
    '</article></div>'
  );
}
export function gunDetail(id,p){
  const armor=ARMOR[id],slot=/^skill-([0-2])$/.exec(id);
  if(armor||slot){
    const i=slot?Number(slot[1]):0,agent=AGENTS[p.agent],star=slot && p.agent==='아스트라';
    const name=armor?.name??(star?'별':agent.gear[i]),cost=armor?.cost??(star?150:agent.economy[i].cost);
    return '<aside class="weapon-detail"><small>'+(armor?'방어구':'스킬')+'</small><h2>'+name+'</h2><b>₡ '+cost+'</b><p>'+(armor?
      (id==='regen'?'피해를 먼저 흡수합니다. 피해를 멈추면 예비 보호막을 사용해 회복합니다.':'받는 피해의 일부를 보호막이 흡수합니다.'):'')+
      (slot?escape(star?'별을 설치한 후 스킬로 활성화합니다.':agent.info[i]):'')+'</p>'+(armor?'<p>보호막 '+armor.amount+(armor.pool?' · 예비 '+armor.pool:'')+'</p>':'')+'</aside>';
  }
  const w=WEAPONS[id]??WEAPONS.vandal;
  const stat=(tag,v)=>'<div><dt>'+tag+'</dt><dd>'+v+'</dd></div>';
  return '<aside class="weapon-detail"><small>'+w.type+'</small><h2>'+w.name+'</h2><b>₡ '+w.cost.toLocaleString()+'</b><img src="'+w.icon+'" alt=""><h3>주 공격</h3><dl>'+
    stat('발사 방식',w.auto?'자동':'반자동')+stat('발사 속도',(1/w.interval).toFixed(2)+' 발/초')+
    stat('장착 시간',w.equip+'초')+stat('재장전 시간',w.reload+'초')+stat('탄창 / 예비탄',w.size+' / '+w.reserve)+
    stat('초탄 오차',w.accuracy+'°')+(w.ads?stat('조준 배율',w.ads.zoomMultiplier+'×')+stat('조준 초탄 오차',Math.max(0,w.ads.firstBulletAccuracy)+'°'):'')+
    '</dl><h3>피해량</h3><table><thead><tr><th>부위</th>'+w.damageRanges.map(r=>'<th>'+r.rangeStartMeters+'–'+r.rangeEndMeters+' m</th>').join('')+'</tr></thead><tbody>'+
    [['머리','headDamage'],['몸통','bodyDamage'],['다리','legDamage']].map(([name,key])=>'<tr><th>'+name+'</th>'+w.damageRanges.map(r=>'<td>'+Math.round(r[key])+'</td>').join('')+'</tr>').join('')+'</tbody></table></aside>';
}
export function armory(p,id,free,allies=[]){
  const credits=v=>'₡ '+Math.floor(v??0).toLocaleString(),owner=AGENTS[p.agent];
  const card=(key,name,cost,art,owned,label)=>'<button data-buy="'+key+'" data-inspect="'+key+'" class="store-card'+(owned?' owned':'')+'" aria-disabled="'+(!free && cost>p.credits)+'">'+art+
    '<span>'+name+'<small>'+(label??(owned?'보유 중':credits(cost)))+'</small></span></button>';
  const header=text=>'<h3 class="store-heading">'+text+'</h3>';
  function group(category){
    const entries=Object.entries(WEAPONS).filter(([,w])=>w.category===category).sort((a,b)=>a[1].cost-b[1].cost);
    return '<section class="store-group">'+header(entries[0][1].type)+entries.map(([key,w])=>card(key,w.name,w.cost,'<img src="'+w.icon+'" alt="">',Object.values(p.kit).some(item=>item?.id===key))).join('')+'</section>';
  }
  function portrait(a,me){return '<div class="store-player'+(me?' self':'')+'"><img src="'+AGENTS[a.agent].icon+'" alt=""><div><strong>'+escape(a.name??a.agent)+'</strong><b>'+credits(a.credits)+'</b></div></div>';}
  const abilities=p.agent==='아스트라'?card('skill-0','별',150,'<img src="'+skillIcon(p.agent,0)+'" alt="">',p.stars>=5,p.stars+'/5 · ₡ 150'):
    owner.gear.slice(0,3).map((n,i)=>{const e=owner.economy[i],nHeld=Math.min(p.charges[i],e.max);return card('skill-'+i,n,e.cost,'<img src="'+skillIcon(p.agent,i)+'" alt="">',nHeld>=e.max,nHeld+'/'+e.max+(e.cost?' · '+credits(e.cost):' · 기본'));}).join('');
  return '<header class="store-top"><h2>구매 메뉴</h2>'+btn('back-game','닫기 [B]')+'</header><div class="store-layout"><aside class="store-team">'+portrait(p,true)+
    (free?'<small>자유 구매</small>':'')+allies.map(a=>portrait(a,false)).join('')+'</aside><div class="store-catalog"><div class="store-columns">'+
    [['Pistols'],['SMGs','Shotguns'],['Rifles'],['Sniper Rifles','Heavy Weapons']].map(col=>'<div class="store-column">'+col.map(group).join('')+'</div>').join('')+
    '<div class="store-column"><section class="store-group">'+header('방어구')+Object.entries(ARMOR).map(([k,v])=>card(k,v.name,v.cost,'<i class="store-shield '+k+'"></i>',p.armorType===k && p.shield>0)).join('')+'</section></div></div>'+
    header('스킬')+'<div class="store-abilities">'+abilities+'</div></div><div id="gun-details">'+gunDetail(id,p)+'</div></div>';
}
import skinSources from './skin-sources.json' with {type:'json'};
export function collection(gun, equipped, options = {},agent='제트') {
  const selected = equipped[gun],
    items = skins[gun] ?? [],
    profile = skinProfile(items.find(item=>item.id===selected),options[selected]);
  return (
    '<header class="sheet-head"><h2>컬렉션</h2>' +
    btn('home', '돌아가기') +
    '</header><label class="field">무기<select id="collection-weapon">' +
    Object.keys(skins)
      .map(
        (id) =>
          '<option value="' +
          id +
          '" ' +
          (gun === id ? 'selected' : '') +
          '>' +
          WEAPONS[id].name +
          '</option>',
      )
      .join('') +
    '</select></label><div id="weapon-turntable" aria-label="3D 무기 미리보기"></div><small>드래그해서 회전</small>' +
    '<div class="collection-actions"><label>미리보기 요원 <select id="preview-agent">'+Object.keys(AGENTS).map(n=>'<option'+(n===agent?' selected':'')+'>'+escape(n)+'</option>').join('')+'</select></label>'+
    [['model','외형 회전'],['equip','장착'],...(gun==='melee'?[['light','좌클릭 베기'],['heavy','우클릭 강공격']]:[['shot','사격'],['reload','재장전']]),['inspect','살펴보기'],...(profile?.levels?.includes('Finisher') && profile.finishOn && profile.family?[['finish','마무리']]:[])].map(([id,label])=>'<button data-preview="'+id+'" aria-pressed="'+(id==='model')+'">'+label+'</button>').join('')+'</div>'+
    (skinSources[selected]?'<a class="skin-reference" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/watch?v='+skinSources[selected]+'">스킨 시연 영상</a>':'')+
    skinPreviews(profile) +
    '<div class="skin-grid"><button data-skin="" aria-pressed="' +
    !selected +
    '"><img src="' +
    WEAPONS[gun].icon +
    '" alt="">기본 ' +
    WEAPONS[gun].name +
    '</button>' +
    items
      .map(
        (s) =>
          '<button data-skin="' +
          s.id +
          '" aria-pressed="' +
          (s.id === selected) +
          '"><img loading="lazy" src="' +
          escape(s.image) +
          '" alt="">' +
          escape(s.name) +
          '</button>',
      )
      .join('') +
    '</div>'
  );
}
function skinPreviews(s) {
  if (!s) return '';
  const levels = s.levels ?? ['Model'];
  const option = (value, name, selected) =>
    '<option value="' +
    escape(value) +
    '"' +
    (selected ? ' selected' : '') +
    '>' +
    escape(name) +
    '</option>';
  const color = s.variants?.find((v) => v.id === s.variant);
  const clip = color?.clip ? { url: color.clip } : s.clips?.find((c) => c.level === s.level);
  const preview = clip
    ? '<a class="skin-reference" target="_blank" rel="noopener noreferrer" href="'+escape(clip.url)+'">' +
      escape(s.name) +
      ' · ' +
      s.level +
      '레벨' +
      (color?.clip ? ' · ' + escape(color.name) : '') +
      ' 공식 시연 ↗</a>'
    : '';
  return (
    '<div class="skin-loadout"><img src="' +
    escape(s.image) +
    '" alt="' +
    escape(s.name) +
    '"><label class="field">장착 레벨<select id="skin-level">' +
    levels
      .map((l, i) => option(i + 1, i + 1 + '레벨 · ' + (stageNames[l] ?? l), i + 1 === s.level))
      .join('') +
    '</select></label>' +
    (s.variants?.length
      ? '<label class="field">색상<select id="skin-variant"' +
        (s.level === levels.length ? '' : ' disabled') +
        '>' +
        option('', '기본', !s.variant) +
        s.variants.map((v) => option(v.id, v.name, v.id === s.variant)).join('') +
        '</select></label>'
      : '') +
    btn('try-skin', '사격장에서 사용') +
    '</div>' +
    preview
  );
}
