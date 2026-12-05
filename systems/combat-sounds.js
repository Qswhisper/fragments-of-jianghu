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
    turn_confirm:{src:uiRoot+'click2.ogg',volume:0.5155122,playbackRate:1},
    // Adopted class-selection identities; combat banks above stay unchanged.
    style_dirty:{src:schoolRoot+'dirty-dagger.wav',volume:0.65278049,playbackRate:1},
    style_iron:{src:schoolRoot+'iron-guard.mp3',volume:0.29773171,playbackRate:1}
  }};
})();
