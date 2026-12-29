/* Combat SFX palette: D blade + C parry/fist/finisher. */
window.G = window.G || {};
(function () {
  'use strict';
  var assets = {}, base = 'assets/audio/sfx/selected-v1/';
  function group(name, count, volume) {
    var keys = [];
    for (var i = 1; i <= count; i++) {
      var key = 'selected_' + name + '_' + i;
      assets[key] = {src:base + name + '-' + i + '.wav', volume:volume, playbackRate:1};
      keys.push(key);
    }
    return keys;
  }
  var swing = group('swing',3,.52), blade = group('blade',2,.48);
  var parry = group('parry',3,.55), fist = group('contact',3,.48), heavy = group('heavy',3,.48);
  // Preserve the swing/blade sound identity; the new material palette adds
  // dry steel parries and compact body contacts, with three authored variants.
  Object.keys(assets).forEach(function(key){
    if(/^selected_(parry|contact|heavy)_/.test(key))assets[key].src='assets/audio/sfx/material-metal-v1/'+key.replace('selected_','').replace(/_(\d+)$/, '-$1')+'.wav';
    if(/^selected_(contact|heavy)_/.test(key)){
      // Restore the original C body-hit recordings.
      // Keep their authored attacks/decays; do not soften them into bass thuds.
      assets[key].src=base+key.replace('selected_','').replace(/_(\d+)$/, '-$1')+'.wav';
      assets[key].volume=.48;
    }
  });
  var powder=group('powder',3,.5),needle=group('needle',3,.5);
  powder.concat(needle).forEach(function(key){assets[key].src='assets/audio/sfx/dirty-actions-v1/'+key.replace('selected_','').replace(/_(\d+)$/, '-$1')+'.wav';});
  // The approved C shot includes its full stereo reflections and decay.
  var shots=['firearm_echo'];
  assets.firearm_echo={src:'assets/audio/sfx/firearm-echo-v1/shot.wav',volume:.95,playbackRate:1,finishNaturally:true,overlapVolumeCap:.51};
  G.adoptedCombatSounds = {id:'material-metal-v1',assets:assets,groups:{
    style_blade:blade,style_iron:parry,style_dirty:fist,style_combo:heavy,
    player_blade:swing,player_combo:swing,player_iron:swing,player_dirty:swing,player_basic:swing,
    enemy_melee:swing,block:parry,wound:fist,player_contact:fist,
    player_contact_blade:blade,player_contact_fist:fist,player_contact_heavy:heavy,
    player_contact_powder:powder,player_contact_needle:needle,status_fester:powder,
    enemy_contact_blade:blade,enemy_contact_fist:fist,enemy_contact_heavy:heavy,
    gunshot_revolver:shots,gunshot_carbine:shots,gunshot_rifle:shots,
    gunshot_mauser:shots,gunshot_heavy:shots,gunshot_gatling:shots
  }};
  var paletteRoot='assets/audio/sfx/palette-v1/';
  function cue(root,file,volume){return {src:root+file+'.wav',volume:volume};}
  function detail(name,volume){return cue(paletteRoot,name,volume);}
  // One voice per cue keeps rapid contacts distinct even in a 94 ms sweep.
  // Only the shipped game uses these banks. School previews have a separate bank below.
  if (window.KGAME_PRODUCT_MODE) {
    var strikeRoot='assets/audio/sfx/strike-v1/';
    var techniqueRoot='assets/audio/sfx/technique-v1/';
    var impactRoot='assets/audio/sfx/impact-v3/';
    function bank(root,prefix,name,count,volume){
      var keys=[];
      for(var n=1;n<=count;n++){
        var file=name+(count>1?'-'+n:''), key=prefix+file;
        assets[key]=cue(root,file,volume);
        keys.push(key);
      }
      return keys;
    }
    function impact(name,count,volume){return bank(impactRoot,'impact_',name,count,volume);}
    function strike(name,count,volume){return bank(strikeRoot,'strike_',name,count,volume);}
    // The original blade, gun and approved hand contacts keep their own tails.
    blade.forEach(function(key){assets[key].volume=.29;});
    assets.firearm_echo.volume=.56;
    assets.firearm_echo.overlapVolumeCap=.32;
    var hand=impact('fist',3,.54), drive=impact('heavy',3,.57);
    assets.technique_breath=cue(techniqueRoot,'breath',.18);
    var techniques={stance:['stance',.355],venom:['toxin',.26],pins:['pins',.37],
        plant:['plant',.415],settle:['settle',.39],strain:['strain',.34],sleeves:['sleeve',.29]};
    for(const [name,[file,level]] of Object.entries(techniques)){
      assets['technique_'+name]=detail(file,level);
    }
    // Status ticks never replay the scattering powder or a blade.
    Object.assign(assets,{
      status_fester:detail('poison',.55),status_applied:detail('debuff',.235),
      gun_prep_revolver:detail('hammer',.42),gun_prep_carbine:detail('lever',.39),
      gun_prep_rifle:detail('bolt',.44),gun_prep_mauser:detail('slide',.42),
      gun_prep_heavy:detail('breech',.36),gun_prep_gatling:detail('breech',.36),
      strike_brace:detail('guard',.34),impact_fall:detail('fall',.415),
      'strike_edge-1':detail('edge-a',.35),'strike_edge-2':detail('edge-b',.445)
    });
    var groups=G.adoptedCombatSounds.groups;
    delete groups.status_fester;
    ['a','b','c'].forEach(function(letter,i){
      assets[powder[i]]=detail('powder-'+letter,.41);
      assets[needle[i]]=detail('needle-'+letter,.435);
    });
    Object.assign(groups,{
      wound:hand,player_contact:hand,player_contact_fist:hand,enemy_contact_fist:hand,
      player_contact_heavy:drive,enemy_contact_heavy:drive,enemy_contact_blade:['strike_edge-1','strike_edge-2'],
      player_finish:impact('finish',1,.57),player_echo:strike('echo',2,.46),
      block:impact('ward',2,.49),block_enemy:impact('stopped',2,.39),block_break:impact('break',1,.50),
      player_contact_needle:needle,needle_release:impact('release',1,.31),
      blade_contact:impact('bite',2,.38),enemy_fall:impact('down',1,.45),hero_fall:['impact_fall'],
      unarmed_swing:strike('sweep',2,.49),guard_ready:['strike_brace']
    });
  }
  // Menu identities and interface Foley are separate from combat contacts.
  // Changing a school preview must not replace its actual punch/parry bank.
  var uiRoot='assets/audio/sfx/kenney-ui-two-v1/', schoolRoot='assets/audio/sfx/class-selection-stock-v1/';
  G.interfaceSounds={id:'kenney-ui-two-v1',manifest:uiRoot+'manifest.json',assets:{
    ui_press:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_soft:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_select:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_toggle:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_return:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_page:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    card_inspect:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_reject:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_target:{src:uiRoot+'click1.ogg',volume:0.90341463,playbackRate:1},
    ui_confirm:{src:uiRoot+'click2.ogg',volume:0.5155122,playbackRate:1},
    turn_confirm:window.KGAME_PRODUCT_MODE?{src:techniqueRoot+'knock.wav',volume:.51}:
      {src:uiRoot+'click2.ogg',volume:0.5155122,playbackRate:1},
    // Adopted class-selection identities; combat banks above stay unchanged.
    style_dirty:{src:schoolRoot+'dirty-dagger.wav',volume:0.65278049,playbackRate:1},
    style_iron:{src:schoolRoot+'iron-guard.mp3',volume:0.29773171,playbackRate:1}
  }};
  if(window.KGAME_PRODUCT_MODE){
    // One complete gesture per choice. No combat variant cursor or extra UI click.
    const sounds=G.interfaceSounds.assets;
    for(const [key,[file,level]] of Object.entries({
      style_blade:['blade',.91],style_iron:['iron',1],style_combo:['combo',1.14],style_dirty:['dart',1.15],
      ui_edge:['lift',.62],ui_flick:['flick',.55],ui_target:['lock',.46],card_draw:['deal',.30],ui_reject:['deny',.49]
    }))sounds[key]=cue(impactRoot,file,level);
    // Nearby wood and paper sit below committed actions. A reward gets a distinct material.
    for(const [key,[file,level]] of Object.entries({
      ui_press:['touch',.29],ui_soft:['touch',.22],ui_select:['choose',.33],ui_toggle:['toggle',.35],
      ui_return:['releasekey',.28],ui_confirm:['accept',.39],card_inspect:['inspect',.34],
      ui_unfold:['openbook',.36],ui_fold:['closebook',.33],ui_page:['leaf-a',.32],
      ui_page_light:['leaf-a',.34],ui_page_bound:['leaf-b',.33],ui_manual:['manual',.36],
      ui_clasp:['catch',.34],ui_fan:['fan',.45],ui_stamp:['stamp',.43],
      ui_travel_long:['step-a',.38],ui_travel_short:['step-b',.38],turn_confirm:['endturn',.43],
      card_discard:['discard',.255],card_acquire:['receive',.39],result_tuck:['tuck',.38],
      result_coins:['coins',.435],result_purchase:['spend',.36],result_remove:['snip',.475],
      result_vial:['vial',.44],result_dose:['dose',.37],result_splash:['splash',.31],
      result_heal:['rest',.395],result_upgrade:['temper',.35],
      result_relic:['bundle',.435],result_relic_paper:['paper',.42],result_relic_cloth:['cloth',.40],
      result_relic_coin:['coins',.40],result_bound:['parcel',.37],result_lead:['lead',.42],
      result_stone:['stone',.41],result_bamboo:['bamboo',.42],result_bronze:['bronze',.38]
    }))sounds[key]=detail(file,level);
    const gongRoot='assets/audio/sfx/victory-gong-v3/';
    sounds.result_victory=cue(gongRoot,'ordinary',.29);
    sounds.result_victory_gate=cue(gongRoot,'gate',.405);
  }
})();
