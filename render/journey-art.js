/* Location and identity are presentation data, independent of encounter behavior. */
(function(){
  'use strict';
  const root='assets/journey/expansion-20261007/',portraits='assets/portraits/expansion-20261007/';
  const revision=window.KGAME_ART_REVISION;
  // Redrawn elite and boss stages: only the stages r8 reaches; everything else falls back to the revision.
  const redraw=window.KGAME_ENEMY_REDRAW;
  const names=['沦陷九城','焦土驿道','津门租界','北洋铁路营','南下渡口'];
  const north='assets/journey/north-20261215/';
  // Fixed to the street, so the ledge does not follow a retreat or slot change.
  function streetLedge(state){
    if(!state.referenceView||window.KGAME_MOBILE||!state.combat.streetArt||
       !state.combat.enemies.some(e=>e.templateId==='act2_cinder_looter'))return null;
    return 'assets/ui/combat_ground_muddy_earth_foreground_gpt4ovip_cutout_clean_01.png';
  }
  // A save with no itinerary (e.g. direct replay) can still be drawn by station.
  function northStreet(model,visits=[]){
    const y=model.position?.y??model.floor-1;
    let hash=0;
    for(const ch of String(model.seed))hash=(Math.imul(hash,31)+ch.charCodeAt(0))>>>0;
    const arch=hash%4===0?'arch':'street';
    // Advance at street, elite and event locations. An event can itself
    // become a fight. Use the itinerary, never a roll or a battle counter.
    const past=visits.filter(p=>p.act===1&&p.y>0&&p.y<y);
    const count=past.length?past.filter(p=>model.map.some(n=>
      n.x===p.x&&n.y===p.y&&[1,2,7].includes(n.type))).length:Math.max(0,y-1);
    const streets=(hash&4)?[arch,'market','lane']:[arch,'lane','market'];
    return north+streets[count%streets.length]+'.webp';
  }
  const places=Object.fromEntries(names.flatMap((name,i)=>['street','gate'].map(kind=>{
    const act=i+1,id='act'+act+'-'+kind;
    return [id,{id,act,kind,name:name+(kind==='gate'?' · 关口':' · 途中'),path:act===1&&kind==='street'?north+'street.webp':root+'battle-'+id+'.png',rewardPath:revision?.rewardPlaces[id]}];
  })));
  const identities=Object.fromEntries(['act2_elite_zhuo_san','act2_elite_han_bao','act2_boss_reaper','act3_elite_barlow','act3_elite_shen_lie','act3_boss_chief_inspector','act4_elite_luo_wu','act4_elite_qin_biao','act4_boss_warlord','act5_elite_meng_kui','act5_elite_xie_qi','act5_boss_final'].map(id=>[id,Object.fromEntries(['blade','revolver','carbine','rifle'].map(stage=>[stage,portraits+id+'-'+stage+'.png']))]));
  function place(state){
    // A defeated gate keeps its own act even if the route has already advanced.
    const inBattle=['combat','reward'].includes(state?.scene);
    const act=['title','arrival'].includes(state?.scene)?1:Math.max(1,Math.min(5,Number(inBattle?state.combat?.actNumber:state?.map?.actNumber)||1));
    const kind=inBattle&&state.combat?.nodeType==='gate'?'gate':'street';
    const location=places['act'+act+'-'+kind];
    if(location?.id==='act1-street'&&state.combat?.streetArt)return {...location,path:state.combat.streetArt};
    return location;
  }
  function openingFollowUp(view){
    return !!window.KGameRules?.modern(view?.rules)&&view.act===1&&view.position?.y===0&&
      view.ancient?.id==='NEOW'&&view.ancient.proceed&&
      ['TransformSelect','CardReward','RelicReward','BundleSelect'].includes(view.phase);
  }
  function openingUpgrade(view){
    return openingFollowUp(view)&&view.phase==='TransformSelect'&&view.choose?.kind==='Upgrade';
  }
  function rewardArt(view){
    if(view?.phase==='Treasure'&&view.emptyChest)return places['act'+(view.act===3?5:view.act)+'-street']?.path;
    if(openingFollowUp(view))return 'assets/era-1911/ledger-inn.jpg';
    // At the Tianjin stop a gift can open several consecutive card choices.
    // Stay indoors until the contact actually sees the courier out.
    if(window.KGameRules?.modern(view?.rules)&&view.act===2&&view.position?.y===0){
      const contact=view.phase==='Ancient';
      if(contact&&view.ancient?.proceed)return 'assets/journey/story-20261002/event-act3.png';
      if(contact||view.ancient?.proceed&&['TransformSelect','CardReward','RelicReward','BundleSelect'].includes(view.phase))
        return 'assets/journey/events-20261028/act4_telegraph_station.png';
    }
    if(!!window.KGameRules?.modern(view?.rules)&&view.act===1&&view.phase==='Ancient')
      return 'assets/journey/spoils-20261117/act1-street.png';
    if(!['RelicReward','CardReward'].includes(view?.phase))return null;
    return places['act'+(view.act===3?5:view.act)+'-street']?.rewardPath??null;
  }
  function portraitStage(enemy,id,kind,behavior){
    const raw=enemy.firearmStage||enemy.intentData?.firearmStage;
    if(enemy.kind==='nemesis')return ({none:'blade',mauser:'carbine',gatling:'rifle'})[raw]||raw||'blade';
    if(id==='act5_boss_final'&&raw==='carbine')return 'carbine';
    if(kind==='normal')return 'normal';
    return id==='act4_elite_qin_biao'?'rifle':behavior==='mack'?'revolver':'blade';
  }
  // The same officer can carry a revolver at the gate and a carbine on
  // pursuit. Match only the cocking sound to the displayed weapon.
  function firearmCueStage(enemy){
    const stage=enemy?.firearmStage;
    if(stage!=='carbine')return stage;
    const id=enemy.templateId||enemy.sourceTemplateId,row=revision?.enemies[id];
    return row?.stages.revolver&&portraitStage(enemy,id,row.kind,row.behavior)==='revolver'?'revolver':stage;
  }
  function enemyArt(enemy){
    const selected=enemyPortrait(enemy);if(selected)return selected.path;
    const id=enemy.templateId||enemy.sourceTemplateId,family=identities[id];if(!family)return null;
    const stage=portraitStage(enemy,id,null,G.enemies.definitions[id]?.behavior);
    return family[stage]||family.blade;
  }
  // Session assigns consecutive actor IDs to groups of the same encounter. Unlike
  // slots, these survive deaths and are rebuilt in the same order on replay.
  const scouts = ['scout-a','scout-elder','scout-b','scout-c'].map(name =>
    ({path:'assets/portraits/'+(name==='scout-a'||name==='scout-c'?'ambush-20261214/':'street-film-20261214/')+name+'.webp',flip:true}));
  const boatman={path:'assets/portraits/river-20261215/boatman.webp',flip:false};
  const deserter={path:'assets/portraits/ambush-20261214/deserter.webp',flip:true};
  function enemyPortrait(enemy){
    // The integrated opening retains its fixed soldier portrait.
    if(enemy.openingPortrait)return null;
    const id=enemy.templateId||enemy.sourceTemplateId,row=revision?.enemies[id];if(!row)return null;
    if(id==='act2_cinder_looter'&&enemy.portraitActor>0)
      return {path:'assets/portraits/strike-20261216/looter-'+(enemy.portraitActor%2?'elder':'guard')+'.webp',flip:false};
    if(id==='act5_water_knifer' && enemy.portraitActor>0 && enemy.portraitActor%2===0)return boatman;
    if(id==='act3_runner' && enemy.portraitActor>0)return scouts[enemy.portraitActor % scouts.length];
    if(id==='routed_qing_soldier' && enemy.portraitActor>0 && enemy.portraitActor%2===0)return deserter;
    const d=enemy.intentData||{},weapon=portraitStage(enemy,id,row.kind,row.behavior);
    const stages={...(row.stages[weapon]||row.stages.normal||{}),...(redraw?.enemies?.[id]?.stages?.[weapon]||{})};if(!Object.keys(stages).length)return null;
    const aim=weapon!=='blade'&&(d.gunPose==='aim'||d.firearm&&(id==='act5_boss_final'&&d.type==='attack'||d.damage>0||(d.firearmStep||0)>=(enemy.kind==='nemesis'&&weapon==='revolver'?2:1)));
    // Keep the older portrait's paired stance and muzzle anchor through
    // the shot, including after his partner falls.
    if(id==='act2_rifle_cart'&&enemy.portraitActor%2===1)return row.stages.normal[aim?'aim':'ready'];
    return stages[weapon==='blade'?'blade':aim?'aim':'ready']||stages.ready||stages.blade||stages.aim;
  }
  // Normalized barrel tips in the original RGBA sprite, before portrait cropping.
  // Reviewed against the four-weapon identity galleries; never reuse a body's centre.
  const tips={
    act2_elite_zhuo_san:[[.043,.157],[.043,.136],[.036,.150]],
    act2_elite_han_bao:[[.036,.157],[.061,.176],[.036,.150]],
    act2_boss_reaper:[[.043,.140],[.039,.169],[.036,.145]],
    act3_elite_barlow:[[.036,.162],[.057,.179],[.021,.150]],
    act3_elite_shen_lie:[[.032,.162],[.043,.160],[.032,.155]],
    act3_boss_chief_inspector:[[.025,.124],[.061,.160],[.039,.162]],
    act4_elite_luo_wu:[[.039,.126],[.043,.181],[.039,.155]],
    act4_elite_qin_biao:[[.029,.136],[.043,.145],[.043,.190]],
    act4_boss_warlord:[[.036,.200],[.043,.179],[.039,.202]],
    act5_elite_meng_kui:[[.029,.136],[.043,.160],[.039,.188]],
    act5_elite_xie_qi:[[.043,.145],[.043,.164],[.057,.188]],
    act5_boss_final:[[.036,.181],[.057,.179],[.029,.157]]
  };
  const gunAnchors=Object.fromEntries(Object.entries(tips).flatMap(([id,points])=>points.map(([x,y],i)=>[id+'-'+['revolver','carbine','rifle'][i],{x,y}])));
  Object.assign(gunAnchors,revision?.gunAnchors||{},redraw?.gunAnchors||{});
  if(revision)Object.entries(revision.cards).forEach(([id,entry])=>Object.assign(KGAME_CARD_ART_MANIFEST.cards[id],entry,{label:G.cards.definitions[id].name}));
  G.render.journeyArt={places,identities,place,northStreet,streetLedge,rewardArt,openingUpgrade,openingFollowUp,enemyArt,enemyPortrait,firearmCueStage,scouts,deserter,boatman,gunAnchors,revision,redraw};
})();
