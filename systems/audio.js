window.G = window.G || {};

(function () {
  var AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  var BUS_GAIN = {
    // The adopted tracks are already normalized to about -20 LUFS.
    // Keep them present beneath combat instead of attenuating them twice.
    music: 0.72,
    sfx: 0.82,
    ambience: 0.82
  };
  var MUSIC_ASSETS = {
    title: { track: "journey", volume: 0.8 },
    map: { track: "journey", volume: 0.85 },
    combat: { track: "combat", volume: 0.92 },
    nemesis: { track: "nemesis", volume: 0.95 },
    rest: { track: "journey", volume: 0.6 },
    reward: { track: "journey", volume: 0.7 },
    shop: { track: "journey", volume: 0.7 }
  };
  var LOCAL_MUSIC_TRACKS = new Set(["journey-2", "combat-2", "nemesis-3", "nemesis-2", "interlude"]);
  // Measured edges of the shipped score, in seconds. Keep the audio files intact.
  var MUSIC_LOOP_EDGES = {combat:{start:.46}, "combat-2":{end:165.09},
    "nemesis-2":{start:.43}, "nemesis-3":{start:.87,end:192.54}};
  var SFX_ASSETS = {
    ui_unfold: { src: 'assets/audio/sfx/journey-foley-v1/unfold.wav', volume: .84 },
    ui_fold: { src: 'assets/audio/sfx/journey-foley-v1/fold.wav', volume: .55 },
    ui_leaf: { variants: ['ui_page_light','ui_page_bound'] },
    ui_page_light: { src: 'assets/audio/sfx/journey-foley-v1/page.wav', volume: .52 },
    ui_page_bound: { src: 'assets/audio/sfx/contact-foley-v1/turn.wav', volume: .48 },
    ui_lift: { variants: ['ui_edge','ui_flick'] },
    ui_edge: { src: 'assets/audio/sfx/contact-foley-v1/edge.wav', volume: .39 },
    ui_flick: { src: 'assets/audio/sfx/contact-foley-v1/flick.wav', volume: .36 },
    result_tuck: { src: 'assets/audio/sfx/contact-foley-v1/tuck.wav', volume: .30 },
    ui_manual: { src: 'assets/audio/sfx/contact-foley-v1/manual.wav', volume: .69 },
    ui_stamp: { src: 'assets/audio/sfx/journey-foley-v1/stamp.wav', volume: .73 },
    ui_clasp: { src: 'assets/audio/sfx/journey-foley-v1/clasp.wav', volume: .72 },
    ui_fan: { src: 'assets/audio/sfx/journey-foley-v1/fan.wav', volume: .66 },
    ui_travel: { variants: ['ui_travel_long','ui_travel_short'] },
    ui_travel_long: { src: 'assets/audio/sfx/journey-foley-v1/travel.wav', volume: .81 },
    ui_travel_short: { src: 'assets/audio/sfx/contact-foley-v1/step.wav', volume: .69 },
    result_lead: { src: 'assets/audio/sfx/contact-foley-v1/lead.wav', volume: .36 },
    result_stone: { src: 'assets/audio/sfx/contact-foley-v1/stone.wav', volume: .33 },
    result_bamboo: { src: 'assets/audio/sfx/contact-foley-v1/bamboo.wav', volume: .28 },
    result_bronze: { src: 'assets/audio/sfx/contact-foley-v1/bronze.wav', volume: .24 },
    result_bound: { src: 'assets/audio/sfx/contact-foley-v1/bound.wav', volume: .275 },
    result_vial: { src: 'assets/audio/sfx/journey-foley-v1/vial.wav', volume: .235 },
    result_coins: { src: 'assets/audio/sfx/journey-foley-v1/coins.wav', volume: .20 },
    ui_press: { src: "assets/audio/sfx/material-metal-v1/select.wav", volume: 0.14 },
    ui_target: { src: "assets/audio/sfx/material-metal-v1/select.wav", volume: 0.12 },
    card_draw: { src: "assets/audio/sfx/card-deal-v1/deal.wav", volume: 0.22 },
    card_acquire: { src: "assets/audio/sfx/card-deal-v1/deal.wav", volume: 0.24 },
    card_discard: { src: "assets/audio/sfx/material-metal-v1/discard.wav", volume: 0.30 },
    status_applied: { src: "assets/audio/sfx/material-metal-v1/select.wav", volume: 0.14 },
    turn_confirm: { src: "assets/audio/sfx/material-metal-v1/discard.wav", volume: 0.28 },
    ui_soft: { src: "assets/audio/sfx/material-metal-v1/select.wav", volume: 0.22 },
    ui_confirm: { src: "assets/audio/sfx/material-metal-v1/inspect.wav", volume: 0.24 },
    card_inspect: { src: "assets/audio/sfx/material-metal-v1/inspect.wav", volume: 0.22 },
    result_purchase: { src: "assets/audio/sfx/scene-results-v1/purchase.wav", volume: 0.48 },
    result_remove: { src: "assets/audio/sfx/scene-results-v1/remove.wav", volume: 0.36 },
    result_relic: { src: "assets/audio/sfx/scene-results-v1/relic.wav", volume: 0.48 },
    result_relic_paper: { src: "assets/audio/sfx/scene-results-v1/upgrade.wav", volume: 0.44 },
    result_relic_cloth: { src: "assets/audio/sfx/scene-results-v1/heal.wav", volume: 0.40 },
    result_relic_coin: { src: "assets/audio/sfx/scene-results-v1/purchase.wav", volume: 0.44 },
    result_heal: { src: "assets/audio/sfx/scene-results-v1/heal.wav", volume: 0.44 },
    result_upgrade: { src: "assets/audio/sfx/scene-results-v1/upgrade.wav", volume: 0.44 },
    result_victory: { src: "assets/audio/sfx/victory-gong-v3/ordinary.wav", volume: 0.40 },
    result_victory_gate: { src: "assets/audio/sfx/victory-gong-v3/gate.wav", volume: 0.46 },
    ui_return: { src: "assets/audio/sfx/material-metal-v1/discard.wav", volume: 0.18 },
    ui_reject: { src: "assets/audio/sfx/material-metal-v1/select.wav", volume: 0.18 },
    style_blade: { src: "assets/audio/ui/recorded-v1/blade.wav", volume: 0.58 },
    style_iron: { src: "assets/audio/ui/recorded-v1/iron.wav", volume: 0.16 },
    style_dirty: { src: "assets/audio/ui/recorded-v1/dirty.wav", volume: 0.16 },
    style_combo: { src: "assets/audio/ui/recorded-v1/combo.wav", volume: 0.78 },
    player_blade: { src: "assets/audio/sfx/imported/sword-swing.wav", volume: 0.64, playbackRate: 1.35, maxDurationMs: 220 },
    player_combo: { src: "assets/audio/sfx/imported/sword-swing.wav", volume: 0.58, playbackRate: 1.5, maxDurationMs: 180 },
    player_dirty: { src: "assets/audio/sfx/imported/melee-strike.mp3", volume: 0.64, playbackRate: 1.18, maxDurationMs: 220 },
    player_iron: { src: "assets/audio/sfx/imported/melee-strike.mp3", volume: 0.58, playbackRate: 1.08, maxDurationMs: 240 },
    player_basic: { src: "assets/audio/sfx/imported/melee-strike.mp3", volume: 0.58, playbackRate: 1.12, maxDurationMs: 220 },
    block: { src: "assets/audio/sfx/imported/melee-strike.mp3", volume: 0.48, playbackRate: 1.38, maxDurationMs: 150 },
    wound: { src: "assets/audio/sfx/imported/melee-strike.mp3", volume: 0.56, playbackRate: 1.04, maxDurationMs: 230 },
    enemy_melee: { src: "assets/audio/sfx/imported/melee-strike.mp3", volume: 0.52, playbackRate: 1.14, maxDurationMs: 210 },
    // Source true peak is +5.4 dBTP. Leave >2 dB of single-cue headroom at
    // master/SFX volume 1 (bus 0.82), while keeping the original relative mix.
    gun_prep_revolver: { src: "assets/audio/sfx/material-metal-v1/hammer.wav", volume: 0.56 },
    gun_prep_carbine: { src: "assets/audio/sfx/material-metal-v1/bolt.wav", volume: 0.46 },
    gun_prep_rifle: { src: "assets/audio/sfx/material-metal-v1/bolt.wav", volume: 0.46 },
    gun_prep_mauser: { src: "assets/audio/sfx/material-metal-v1/bolt.wav", volume: 0.46 },
    gun_prep_heavy: { src: "assets/audio/sfx/material-metal-v1/bolt.wav", volume: 0.50 }
  };
  var defaultSfxAssets = cloneJson(SFX_ASSETS);
  var combatSoundProfile = 'original';
  var sfxVariantCursor = {};
  var debugHistoryLimit = 80;
  var musicIntervalId = 0;
  var musicDuckTimerId = 0;
  var currentMusicKey = null;
  var desiredMusicKey = null;
  var currentMusicAsset = null;
  var desiredMusicAsset = null;
  var musicStep = 0;
  var musicDuckFactor = 1;
  var musicPlayer = null;
  var musicPaused = false;
  var pageSuspended = document.hidden;
  var appliedMusicTarget = null;
  var uiCueTimes = {};
  var activeSfxByKey = {};
  var completedCueSerial = 0;
  var activeSfxMix = {};
  var cachedSfxByKey = {};
  var pendingSfxTimers = new Set();
  var victoryTimer = 0, lastFall = -Infinity, lastAccent = -Infinity;
  var sfxPlaybackSerial = 0;
  var ambienceDesired = { key: null, level: 0 };
  var titleAttempted = false, titleReady = false, phraseGain = 1;
  var ambienceVoices = [], ambienceTimer = 0, ambienceSerial = 0;
  var ambienceFailed = {};
  // Session-local playback only. Returning to the map should not restart a
  // passing horse, a ferry stroke or a gust at every single node.
  var ambiencePositions = Object.create(null);
  var preparedAmbience = null;
  var resultFocused = false;
  var resultMusicFactor = 1, resultAmbienceFactor = 1, resultUiFactor = 1;
  var runtime = {
    enabled: true,
    unlocked: false,
    available: !!AudioContextCtor,
    context: null,
    masterGain: null,
    musicGain: null,
    musicAnalyser: null,
    sfxGain: null,
    masterVolumeValue: 0.7,
    musicVolumeValue: 1,
    sfxVolumeValue: 1,
    ambienceVolumeValue: 1,
    noiseBuffer: null,
    currentMusicElement: null,
    debugHistory: [],
    debugCounts: {}
  };

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function pushDebug(name, meta) {
    var entry = {
      name: name,
      time: Date.now(),
      meta: meta || null
    };

    runtime.debugHistory.push(entry);
    runtime.debugCounts[name] = (runtime.debugCounts[name] || 0) + 1;

    if (runtime.debugHistory.length > debugHistoryLimit) {
      runtime.debugHistory.shift();
    }
  }

  function buildNoiseBuffer(ctx) {
    var duration = 2;
    var sampleRate = ctx.sampleRate;
    var frameCount = sampleRate * duration;
    var buffer = ctx.createBuffer(1, frameCount, sampleRate);
    var data = buffer.getChannelData(0);
    var i = 0;

    for (i = 0; i < frameCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.9;
    }

    return buffer;
  }

  function getContext() {
    var ctx = null;

    if (!runtime.available) {
      return null;
    }

    if (runtime.context) {
      return runtime.context;
    }

    try { ctx = new AudioContextCtor(); }
    catch {
      // A WebView may expose the constructor while refusing new contexts.
      runtime.available = false;
      pushDebug('audio:unavailable');
      return null;
    }
    runtime.context = ctx;
    runtime.masterGain = ctx.createGain();
    runtime.musicGain = ctx.createGain();
    runtime.sfxGain = ctx.createGain();
    runtime.masterGain.gain.value = runtime.masterVolumeValue;
    runtime.musicGain.gain.value = BUS_GAIN.music * runtime.musicVolumeValue;
    runtime.sfxGain.gain.value = BUS_GAIN.sfx * runtime.sfxVolumeValue;
    runtime.musicAnalyser = ctx.createAnalyser();
    runtime.musicAnalyser.fftSize = 2048;
    runtime.musicGain.connect(runtime.musicAnalyser);
    runtime.musicAnalyser.connect(runtime.masterGain);
    runtime.sfxGain.connect(runtime.masterGain);
    runtime.masterGain.connect(ctx.destination);
    runtime.noiseBuffer = buildNoiseBuffer(ctx);
    pushDebug("audio:init", { state: ctx.state });
    return ctx;
  }

  function canPlay() {
    var ctx = getContext();
    return !!ctx && runtime.enabled && runtime.unlocked && !pageSuspended;
  }

  function stopMusic() {
    var activeMusic = runtime.currentMusicElement;

    if (musicIntervalId) {
      window.clearInterval(musicIntervalId);
      musicIntervalId = 0;
    }
    if (musicPlayer) {
      musicPlayer.suspend();
    } else if (activeMusic) {
      activeMusic.pause();
      activeMusic.currentTime = 0;
      runtime.currentMusicElement = null;
    }
    currentMusicKey = null;
    currentMusicAsset = null;
  }

  function cleanupActiveSfx(key, audio) {
    if (activeSfxByKey[key] === audio) {
      delete activeSfxByKey[key];
      delete activeSfxMix[key];
      refreshResultFocus();
    }
  }

  function stopActiveSfx(key) {
    var audio = activeSfxByKey[key];

    if (!audio) {
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    audio.kgamePlaybackId = ++sfxPlaybackSerial;
    delete activeSfxByKey[key];
    delete activeSfxMix[key];
    refreshResultFocus();
  }

  function stopAllActiveSfx(options) {
    if (!options?.preserveResultAudio) {
      window.clearTimeout(victoryTimer);
      victoryTimer = 0;
      lastFall = lastAccent = -Infinity;
    }
    pendingSfxTimers.forEach(function (timer) { window.clearTimeout(timer); });
    pendingSfxTimers.clear();
    Object.keys(activeSfxByKey).forEach(function (key) {
      if (options?.preserveGunshotAudio && activeSfxMix[key].asset.finishNaturally) return;
      if (options && options.preserveResultAudio && /^result_victory/.test(activeSfxMix[key].cue)) return;
      if (options?.preserveResultAudio && /^(enemy_fall|player_contact_blade)$/.test(activeSfxMix[key].cue)) return;
      if (options?.preserveGunshotAudio && activeSfxMix[key].cue === 'hero_fall') return;
      if (options && options.preserveUiAudio && /^(?:ui_|style_)|^(?:card_inspect|turn_confirm)$/.test(activeSfxMix[key].cue)) return;
      stopActiveSfx(key);
    });
  }

  function getBusVolume(bus) {
    var gain = bus === 'music' ? BUS_GAIN.music * runtime.musicVolumeValue * musicDuckFactor * resultMusicFactor :
      bus === 'ambience' ? BUS_GAIN.ambience * runtime.ambienceVolumeValue : BUS_GAIN.sfx * runtime.sfxVolumeValue;
    return runtime.masterVolumeValue * gain;
  }

  function applyMediaVolume(media, bus, assetVolume, limit) {
    if (!media) {
      return;
    }

    media.volume = Math.max(0, Math.min(limit ?? 1, getBusVolume(bus) * (assetVolume || 1)));
  }

  function applyActiveSfxVolume(key) {
    var voice = activeSfxMix[key];
    applyMediaVolume(activeSfxByKey[key], 'sfx', voice.asset.volume * voice.gain, voice.volumeCap);
  }

  // Quiet place beds have their own two-voice limit. They cannot evict a hit,
  // result cue or complete deal. Only fades run a timer; steady rooms are idle.
  function ambienceLevel(voice) {
    voice.audio.volume = Math.max(0, Math.min(1, getBusVolume('ambience') * voice.level));
  }

  function bedTarget() {
    return ambienceDesired.level * resultAmbienceFactor * (runtime.musicVolumeValue > 0 ? phraseGain : 1);
  }

  // Follow long quiet passages, never the amplitude of individual notes.
  function scorePhrase(track, t) {
    var soft = (track === 'journey' && t >= 6.8 && t < 11.4) ||
      (track === 'journey-2' && (t < 3 || (t >= 13 && t < 18.8))) ||
      (track === 'combat' && t < 8) || (track === 'interlude' && t < 3.8);
    var next = soft ? (track === 'journey' ? .60 : .67) : 1;
    if (next === phraseGain) return;
    phraseGain = next;
    ambienceVoices.filter(v => v.ready && v.key === ambienceDesired.key)
      .forEach(v => fadeAmbience(v,bedTarget(),soft ? 560 : 1150));
  }

  function removeAmbience(voice) {
    if (voice.ready && Number.isFinite(voice.audio.currentTime)) {
      ambiencePositions[voice.key] = voice.audio.currentTime;
    }
    voice.controller?.abort();
    voice.audio.pause();
    voice.audio.removeAttribute('src');
    voice.audio.load();
    if (voice.url) URL.revokeObjectURL(voice.url);
    ambienceVoices = ambienceVoices.filter(function(v) { return v !== voice; });
  }

  function stopAmbience() {
    ambienceSerial++;
    discardPreparedAmbience();
    if (ambienceTimer) window.clearTimeout(ambienceTimer);
    ambienceTimer = 0;
    ambienceVoices.slice().forEach(removeAmbience);
  }

  function fadeAmbience(voice, target, durationMs) {
    if (voice.target === target) {
      if (voice.ready && target === 0 && voice.level === 0) removeAmbience(voice);
      return;
    }
    voice.from = voice.level;
    voice.target = target;
    voice.fadeAt = performance.now();
    // In a brief visit the characteristic sound should be present before departure.
    voice.fadeDuration = durationMs || 460;
    if (!ambienceTimer) ambienceTimer = window.setTimeout(stepAmbience, 40);
  }

  function stepAmbience() {
    ambienceTimer = 0;
    var moving = false, now = performance.now();
    ambienceVoices.slice().forEach(function(voice) {
      if (!voice.ready) return;
      var t = Math.max(0, Math.min(1, (now - voice.fadeAt) / voice.fadeDuration));
      var eased = t * t * (3 - 2 * t);
      voice.level = voice.from + (voice.target - voice.from) * eased;
      ambienceLevel(voice);
      if (t >= 1 && voice.target === 0) removeAmbience(voice);
      else if (t < 1) moving = true;
    });
    if (moving) ambienceTimer = window.setTimeout(stepAmbience, 40);
  }

  function createAmbience(key) {
    var src = 'assets/audio/sfx/schools-road-v2/' + key + '.ogg';
    var audio = new Audio();
    audio.preload = 'auto'; audio.loop = true; audio.volume = 0;
    var voice = {key:key, src:src, audio:audio, level:0, from:0, target:0, fadeAt:0, ready:false};
    function open(url) {
      audio.src = url;
      if (ambiencePositions[key] > 0) audio.currentTime = ambiencePositions[key];
    }
    // The local hosts can send a whole OGG without range support. Like the
    // score decks, use a seekable blob so a return really resumes the loop.
    if (location.protocol === 'file:') open(src);
    else {
      var controller = voice.controller = new AbortController();
      voice.loading = fetch(src, {signal:controller.signal}).then(function(response) {
        if (!response.ok) throw new Error('Room audio unavailable');
        return response.blob();
      }).then(function(bytes) {
        if (!controller.signal.aborted) open(voice.url = URL.createObjectURL(bytes));
      }).catch(function() {
        if (!controller.signal.aborted) open(src);
      });
    }
    return voice;
  }

  function discardPreparedAmbience() {
    if (!preparedAmbience) return;
    removeAmbience(preparedAmbience);
    preparedAmbience = null;
  }

  function prepareAmbience(room) {
    var key = beds[room]?.[0];
    if (!key || !runtime.enabled || !runtime.unlocked || musicPaused || pageSuspended || getBusVolume('ambience') <= 0) return;
    if (preparedAmbience?.key === key || ambienceVoices.some(function(v) { return v.key === key; })) return;
    discardPreparedAmbience();
    // Keep only one silent destination. A preview never starts a new loop.
    preparedAmbience = createAmbience(key);
  }

  function ensureAmbience() {
    if (!runtime.enabled || !runtime.unlocked || musicPaused || pageSuspended || getBusVolume('ambience') <= 0) {
      stopAmbience();
      return;
    }
    var key = ambienceDesired.key;
    if (key === 'street' && desiredMusicKey === 'title' && !titleReady && getBusVolume('music') > 0) return;
    if (!key || ambienceFailed[key]) {
      ambienceVoices.forEach(function(v) { fadeAmbience(v, 0); });
      return;
    }
    var voice = ambienceVoices.find(function(v) { return v.key === key; });
    if (voice) {
      if (voice.ready) {
        fadeAmbience(voice, bedTarget());
        ambienceVoices.filter(function(v) { return v !== voice; }).forEach(function(v) { fadeAmbience(v, 0); });
      }
      return;
    }
    // Rapid scene changes discard a pending/quiet tail before allocating a bed.
    if (ambienceVoices.length >= 2) removeAmbience(ambienceVoices.slice().sort(function(a,b) { return a.level-b.level; })[0]);
    if (preparedAmbience?.key !== key || preparedAmbience.audio.error) discardPreparedAmbience();
    voice = preparedAmbience || createAmbience(key);
    preparedAmbience = null;
    var audio = voice.audio;
    ambienceVoices.push(voice);
    var serial = ambienceSerial;
    var fail = function(error) {
      if (!ambienceVoices.includes(voice)) return;
      // A WebView may require play() inside a fresh user gesture. Retain
      // this silent, loaded element for that retry instead of fetching again.
      if (error?.name === 'NotAllowedError' && !preparedAmbience && ambienceDesired.key === key) {
        audio.removeEventListener('error', fail);
        ambienceVoices = ambienceVoices.filter(function(v) { return v !== voice; });
        preparedAmbience = voice;
      } else removeAmbience(voice);
      if (error && error.name === 'AbortError') return;
      // Android can temporarily reject media during focus changes. Allow
      // another attempt on the next user gesture.
      if (error?.name !== 'NotAllowedError') ambienceFailed[key] = true;
      pushDebug('ambience:error', { key:key });
      ambienceVoices.forEach(function(v) { fadeAmbience(v, 0); });
    };
    audio.addEventListener('error', fail, { once:true });
    function start() {
      if (serial !== ambienceSerial || !ambienceVoices.includes(voice)) return;
      return audio.play();
    }
    var playing = audio.src ? start() : voice.loading.then(start);
    if (playing && playing.then) playing.then(function() {
      if (serial !== ambienceSerial || !ambienceVoices.includes(voice)) return;
      voice.ready = true;
      // Keep the previous place audible until the new bed actually starts.
      fadeAmbience(voice, ambienceDesired.key === key ? bedTarget() : 0,
        desiredMusicKey === 'title' && key === 'street' && runtime.musicVolumeValue ? 2150 : 560);
      if (ambienceDesired.key === key) ambienceVoices.filter(function(v) { return v !== voice; }).forEach(function(v) { fadeAmbience(v, 0); });
      pushDebug('ambience:ready', { key:key });
    }).catch(fail);
  }

  // Stereo beds are mastered together near -23 LUFS. Leave extra room for
  // the quiet phrases under school selection and the opening bars of combat.
  var beds = {street:['street',.157],road:['patrol',.188],shelter:['eaves',.112],
      lane:['lane',.166],avenue:['street',.174],postroad:['postroad',.19],landing:['landing',.185],
      counter:['stalls',.16],desk:['coals',.14],temple:['temple',.141],archive:['attic',.134],
      forest:['woodland',.172],crossing:['canal',.169],mountain:['ridge',.178],
      scorched:['cinders',.171],bank:['ford',.168],port:['pier',.173]};
  function syncAmbience(state) {
    // A replay restores the place, never the action before the save.
    var bed = beds[state?.ambience];
    if (state?.scene !== 'map' && preparedAmbience?.key !== bed?.[0]) discardPreparedAmbience();
    // The same outdoor loop carries through to the spoils. Leave room for strikes.
    var distance = state.scene==='combat' ? .39 : state.scene==='title' ? .50 :
      state.scene==='map' ? .74 : .57;
    var level = bed ? bed[1] * distance : 0;
    ambienceDesired = {key:bed ? bed[0] : null, level:level};
    ensureAmbience();
  }

  function applyCurrentMusicLevel() {
    if (runtime.musicGain) {
      var gain = runtime.musicGain.gain, ctx = runtime.context;
      var target = BUS_GAIN.music * runtime.musicVolumeValue * musicDuckFactor * resultMusicFactor;
      if (appliedMusicTarget !== target) {
        gain.cancelScheduledValues(ctx.currentTime);
        if (!target) gain.setValueAtTime(0, ctx.currentTime);
        else gain.setTargetAtTime(target, ctx.currentTime, musicDuckFactor < 1 || resultFocused ? 0.025 : 0.08);
        appliedMusicTarget = target;
      }
    }
    if (musicPlayer) {
      musicPlayer.setAudible(getBusVolume('music') > 0 && !musicPaused && !pageSuspended && runtime.enabled);
    } else if (runtime.currentMusicElement) {
      applyMediaVolume(runtime.currentMusicElement, "music", currentMusicAsset ? currentMusicAsset.volume : 1);
    }
  }

  function refreshResultFocus() {
    var playing = Object.keys(activeSfxMix).filter(function(key) { return activeSfxMix[key].resultPlaying; });
    var focused = playing.length > 0, music = 1, ambience = 1, ui = 1;
    playing.forEach(function(key) {
      var cue = activeSfxMix[key].cue;
      var profile = /^result_victory/.test(cue) ? [window.KGAME_PRODUCT_MODE ? .77 : .62,.35,.45] :
        [window.KGAME_PRODUCT_MODE ? .83 : .78,.55,.55];
      music = Math.min(music,profile[0]); ambience = Math.min(ambience,profile[1]); ui = Math.min(ui,profile[2]);
    });
    if (focused === resultFocused && music === resultMusicFactor && ambience === resultAmbienceFactor && ui === resultUiFactor) return;
    resultFocused = focused;
    resultMusicFactor = music; resultAmbienceFactor = ambience; resultUiFactor = ui;
    Object.keys(activeSfxByKey).forEach(function(key) {
      var voice = activeSfxMix[key];
      if (voice.priority !== 1) return;
      var factor = focused ? resultUiFactor : 1;
      voice.gain = voice.gain / (voice.uiFocusFactor || 1) * factor;
      voice.uiFocusFactor = factor;
      applyActiveSfxVolume(key);
    });
    applyCurrentMusicLevel();
    ambienceVoices.filter(function(v) { return v.ready && v.key === ambienceDesired.key; }).forEach(function(v) {
      fadeAmbience(v, bedTarget(), focused ? 120 : 380);
    });
    pushDebug('audio:result_focus', { active:focused, musicFactor:music, ambienceFactor:ambience, uiFactor:ui });
  }

  function duckMusic(durationMs, factor) {
    var releaseDelay = Math.max(60, Math.round(durationMs || 180));
    var nextFactor = Math.max(0.18, Math.min(1, Number(factor) || 1));

    if (!runtime.enabled || !runtime.unlocked) {
      return;
    }

    musicDuckFactor = Math.min(musicDuckFactor, nextFactor);
    applyCurrentMusicLevel();
    pushDebug("audio:duck", {
      factor: musicDuckFactor,
      durationMs: releaseDelay
    });

    if (musicDuckTimerId) {
      window.clearTimeout(musicDuckTimerId);
    }
    musicDuckTimerId = window.setTimeout(function () {
      musicDuckFactor = 1;
      applyCurrentMusicLevel();
      pushDebug("audio:duck_release");
      musicDuckTimerId = 0;
    }, releaseDelay);
  }

  function playExternalSfx(key, delayMs, mix) {
    var cueKey = key;
    // A silent settings change must not consume the short audible-click
    // debounce window and suppress the next deliberate unmute activation.
    if (SFX_ASSETS[key] && runtime.enabled && runtime.unlocked && getBusVolume('sfx') <= 0) { completedCueSerial++;return true; }
    var gain = mix && Number.isFinite(mix.gain) ? Math.max(0,Math.min(1.2,mix.gain)) : 1;
    if (/^ui_|^card_inspect$|^style_|^turn_confirm$/.test(cueKey)) gain *= .40;
    // UI detail must never steal a contact, shot or the full dealing sound tail.
    var priority = /^result_|^card_(draw|acquire)$/.test(cueKey) ? 4 : /^ui_|^card_inspect$|^style_/.test(cueKey) ? 1 : /windup|^player_(blade|combo|iron|dirty|basic)$|^enemy_melee$|^status_applied$/.test(cueKey) ? 2 : 3;
    if (window.KGAME_PRODUCT_MODE) {
      if (/^(enemy_fall|hero_fall|result_victory.*)$/.test(cueKey)) priority = 6;
      else if (/^(player_contact|enemy_contact|block|wound|player_finish)/.test(cueKey)) priority = 5;
      else if (/^(card_draw|card_discard|unarmed_swing|needle_release)$/.test(cueKey)) priority = 2;
    }
    if (/^ui_|^card_inspect$/.test(key)) {
      var now = Date.now();
      if (uiCueTimes[key] && now-uiCueTimes[key]<65) { completedCueSerial++; return true; }
      uiCueTimes[key]=now;
    }
    var group = SFX_ASSETS[key];
    if (group && group.variants) {
      var cursor = sfxVariantCursor[key] || 0;
      key = group.variants[cursor % group.variants.length];
      sfxVariantCursor[cueKey] = cursor + 1;
    }
    var asset = SFX_ASSETS[key];
    var startDelay = Math.max(0, Math.round(delayMs || 0));

    if (!asset || !runtime.enabled || !runtime.unlocked || pageSuspended) {
      return false;
    }
    completedCueSerial++;

    if (getBusVolume('sfx') <= 0) return true;
    var startPlayback=function () {
      if(timer!==undefined)pendingSfxTimers.delete(timer);
      if (!runtime.enabled || !runtime.unlocked || pageSuspended || getBusVolume('sfx') <= 0) return;
      var audio = getCachedSfx(key);
      var voiceKey = key;
      var volumeCap;
      var playAttempt = null;

      if (asset.finishNaturally) {
        // Leave headroom for the shared reflections at high user volume.
        if (Object.values(activeSfxMix).some(function(voice){return voice.asset===asset;})) volumeCap = asset.overlapVolumeCap;
        // Reuse the preloaded sample once it is idle. Overlapping reports get
        // independent media so a new shot cannot restart the previous echo.
        if (activeSfxByKey[key]) {
          voiceKey = key + ':' + (sfxPlaybackSerial + 1);
          audio = audio.cloneNode();
          watchSfx(audio, voiceKey, key);
        }
      } else {
        var voices = Object.keys(activeSfxByKey).filter(function(voice){return voice!==key && !activeSfxMix[voice].asset.finishNaturally;});
        if (voices.length >= (window.KGAME_PRODUCT_MODE ? 5 : 3)) {
          var quietest = voices.reduce(function(a,b){return activeSfxMix[b].priority<activeSfxMix[a].priority?b:a;});
          if (activeSfxMix[quietest].priority > priority) {
            pushDebug('audio:detail_suppressed',{cue:cueKey});return;
          }
          stopActiveSfx(quietest);
        }
        stopActiveSfx(key);
      }
      activeSfxByKey[voiceKey] = audio;
      // A delayed turn of the page may start after the preceding pickup ended.
      var uiFactor = priority === 1 && resultFocused ? resultUiFactor : 1;
      activeSfxMix[voiceKey] = {asset:asset,gain:gain*uiFactor,volumeCap:volumeCap,priority:priority,cue:cueKey,uiFocusFactor:uiFactor};
      audio.currentTime = 0;
      var playbackId = ++sfxPlaybackSerial;
      audio.kgamePlaybackId = playbackId;
      applyActiveSfxVolume(voiceKey);
      if (mix?.rate && 'preservesPitch' in audio) audio.preservesPitch=false;
      audio.playbackRate = mix?.rate || asset.playbackRate || 1;
      playAttempt = audio.play();
      if (/^result_|^card_acquire$/.test(cueKey) && playAttempt && playAttempt.then) {
        // Loading/rejected playback does not duck the score. Real media start
        // opens focus; natural end, eviction, pause and mute all close it.
        playAttempt.then(function() {
          if (activeSfxByKey[voiceKey] !== audio || audio.kgamePlaybackId !== playbackId) return;
          activeSfxMix[voiceKey].resultPlaying = true;
          refreshResultFocus();
        }, function() {});
      }
      if (playAttempt && typeof playAttempt.catch === "function") {
        playAttempt.catch(function () {
          if (audio.kgamePlaybackId !== playbackId) return;
          cleanupActiveSfx(voiceKey, audio);
          pushDebug("audio:asset_sfx_blocked", { key: key });
        });
      }
      if (asset.maxDurationMs) {
        var clipTimer = window.setTimeout(function () {
          pendingSfxTimers.delete(clipTimer);
          if (activeSfxByKey[voiceKey] !== audio || audio.kgamePlaybackId !== playbackId) {
            return;
          }

          audio.pause();
          audio.currentTime = 0;
          cleanupActiveSfx(voiceKey, audio);
          pushDebug("audio:asset_sfx_clip", { key: key, maxDurationMs: asset.maxDurationMs });
        }, asset.maxDurationMs);
        pendingSfxTimers.add(clipTimer);
      }
    };
    // A zero-delay timer ran only after the expensive Canvas render returned,
    // making contact sound late on a stalled frame. Submit it at the hit beat.
    var timer;
    if(startDelay){timer=window.setTimeout(startPlayback,startDelay);pendingSfxTimers.add(timer);}
    else startPlayback();

    pushDebug("audio:asset_sfx", { key: key, cue: cueKey, src: asset.src, delayMs: startDelay, gain:gain, priority:priority });
    return true;
  }

  function watchSfx(audio, voiceKey, key) {
    audio.addEventListener('error', function () {
      cleanupActiveSfx(voiceKey, audio);
      pushDebug('audio:asset_sfx_error', { key: key });
    });
    audio.addEventListener('ended', function () { cleanupActiveSfx(voiceKey, audio); });
  }

  function getCachedSfx(key) {
    if (cachedSfxByKey[key]) return cachedSfxByKey[key];
    var audio = new window.Audio(SFX_ASSETS[key].src);
    audio.preload = 'auto';
    watchSfx(audio, key, key);
    cachedSfxByKey[key] = audio;
    audio.load();
    return audio;
  }

  function stopCombatSfx(options) {
    if (options?.continueCombat) return;
    stopAllActiveSfx(options);
    // Already scheduled synthesized tails must not follow a retry into the new fight.
    if (runtime.context && runtime.sfxGain) {
      runtime.sfxGain.disconnect();
      runtime.sfxGain = runtime.context.createGain();
      runtime.sfxGain.gain.value = BUS_GAIN.sfx * runtime.sfxVolumeValue;
      runtime.sfxGain.connect(runtime.masterGain);
    }
    if (musicDuckTimerId) window.clearTimeout(musicDuckTimerId);
    musicDuckTimerId = 0;
    musicDuckFactor = 1;
    applyCurrentMusicLevel();
  }

  function setCombatSoundProfile(profile) {
    stopCombatSfx();
    cachedSfxByKey = {};
    sfxVariantCursor = {};
    SFX_ASSETS = cloneJson(defaultSfxAssets);
    combatSoundProfile = profile ? profile.id : 'original';
    if (profile) {
      Object.keys(profile.assets).forEach(function (key) { SFX_ASSETS[key] = profile.assets[key]; });
      Object.keys(profile.groups).forEach(function (key) { SFX_ASSETS[key] = { variants: profile.groups[key].slice() }; });
    }
    if (G.interfaceSounds) Object.keys(G.interfaceSounds.assets).forEach(function(key){SFX_ASSETS[key]=cloneJson(G.interfaceSounds.assets[key]);});
    pushDebug('audio:profile', { id: combatSoundProfile });
  }

  function startExternalMusic(key, asset) {
    if (!asset || !runtime.enabled || !runtime.unlocked || !G.createMusicPlayer) {
      return false;
    }
    if (!musicPlayer) {
      musicPlayer = G.createMusicPlayer({
        context: getContext,
        parent: function () { return runtime.musicGain; },
        debug: pushDebug,
        source: function (track) {
          // The HTTP product ships the original OGGs too. Fetch only the selected score.
          // Direct file pages still prefer their embedded music library in music-player.
          if (track === "journey" || track === "combat" || track === "nemesis")
            return "assets/audio/music/suno-weathered-v1/" + track + ".ogg";
          return LOCAL_MUSIC_TRACKS.has(track) ? "assets/audio/music/suno-weathered-v2/" + track + ".ogg" : null;
        },
        loopEdges: function (track) { return MUSIC_LOOP_EDGES[track]; },
        titleStart: window.KGAME_PRODUCT_MODE ? .46 : 0,
        phrase: scorePhrase,
        changed: function (media) {
          runtime.currentMusicElement = media;
          if (!titleReady) { titleReady = true; ensureAmbience(); }
        },
        audible: function () { return getBusVolume('music') > 0 && !musicPaused && !pageSuspended && runtime.enabled; }
      });
    }
    if (currentMusicKey !== key) pushDebug("music:asset:" + key);
    currentMusicKey = key;
    currentMusicAsset = asset;
    musicPlayer.select(key, asset);
    return true;
  }

  function connectMaybePan(node, parent, panValue) {
    var ctx = getContext();
    var target = parent;

    if (ctx.createStereoPanner && typeof panValue === "number") {
      target = ctx.createStereoPanner();
      target.pan.value = Math.max(-1, Math.min(1, panValue));
      target.connect(parent);
      node.connect(target);
      return;
    }

    node.connect(parent);
  }

  function playTone(startTime, duration, options) {
    var ctx = getContext();
    var opts = options || {};
    var oscillator = null;
    var filter = null;
    var gain = null;
    var parent = null;
    var peak = Math.max(0.0001, opts.volume || 0.08);
    var endTime = startTime + Math.max(0.02, duration);
    var attack = Math.max(0.002, opts.attack || 0.005);
    var decay = Math.max(0.02, opts.decay || duration * 0.75);
    var startFreq = Math.max(30, opts.from || opts.frequency || 440);
    var endFreq = Math.max(30, opts.to || startFreq);

    if (!canPlay()) {
      return;
    }

    parent = opts.bus === "music" ? runtime.musicGain : runtime.sfxGain;
    oscillator = ctx.createOscillator();
    oscillator.type = opts.type || "triangle";
    oscillator.frequency.setValueAtTime(startFreq, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(endFreq, endTime);

    gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peak, startTime + attack);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * (opts.sustain || 0.18)), startTime + Math.min(duration * 0.35, attack + decay));
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    if (opts.filterType) {
      filter = ctx.createBiquadFilter();
      filter.type = opts.filterType;
      filter.frequency.setValueAtTime(opts.filterFrequency || 1200, startTime);
      if (opts.filterQ) {
        filter.Q.value = opts.filterQ;
      }
      oscillator.connect(filter);
      filter.connect(gain);
    } else {
      oscillator.connect(gain);
    }

    connectMaybePan(gain, parent, opts.pan);
    oscillator.start(startTime);
    oscillator.stop(endTime + 0.02);
  }

  function playNoise(startTime, duration, options) {
    var ctx = getContext();
    var opts = options || {};
    var source = null;
    var filter = null;
    var gain = null;
    var parent = null;
    var peak = Math.max(0.0001, opts.volume || 0.06);
    var endTime = startTime + Math.max(0.02, duration);

    if (!canPlay() || !runtime.noiseBuffer) {
      return;
    }

    parent = opts.bus === "music" ? runtime.musicGain : runtime.sfxGain;
    source = ctx.createBufferSource();
    source.buffer = runtime.noiseBuffer;

    filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || "bandpass";
    filter.frequency.setValueAtTime(opts.filterFrequency || 900, startTime);
    filter.Q.value = opts.filterQ || 0.8;

    gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peak, startTime + Math.max(0.002, opts.attack || 0.004));
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * (opts.sustain || 0.2)), startTime + Math.max(0.015, duration * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    source.connect(filter);
    filter.connect(gain);
    connectMaybePan(gain, parent, opts.pan);
    source.start(startTime);
    source.stop(endTime + 0.02);
  }

  function playPulseSeries(startTime, count, interval, options) {
    var i = 0;

    for (i = 0; i < count; i += 1) {
      playTone(startTime + i * interval, options.duration || 0.06, {
        type: options.type || "square",
        from: options.from || 240,
        to: options.to || 110,
        volume: (options.volume || 0.05) * (1 - i * 0.12),
        filterType: options.filterType,
        filterFrequency: options.filterFrequency,
        pan: options.pan,
        bus: options.bus
      });
      if (options.withNoise) {
        playNoise(startTime + i * interval, options.duration || 0.05, {
          volume: (options.noiseVolume || 0.03) * (1 - i * 0.12),
          filterType: options.noiseFilterType || "highpass",
          filterFrequency: options.noiseFilterFrequency || 1800,
          pan: options.pan,
          bus: options.bus
        });
      }
    }
  }

  function playKick(startTime, volume, bus) {
    playTone(startTime, 0.18, {
      type: "sine",
      from: 140,
      to: 46,
      volume: volume || 0.08,
      bus: bus || "music"
    });
    playNoise(startTime, 0.05, {
      volume: (volume || 0.08) * 0.14,
      filterType: "highpass",
      filterFrequency: 1400,
      bus: bus || "music"
    });
  }

  function playMetal(startTime, brightness, bus) {
    playNoise(startTime, 0.1, {
      volume: brightness || 0.05,
      filterType: "bandpass",
      filterFrequency: 2200,
      filterQ: 1.4,
      bus: bus || "music"
    });
    playTone(startTime, 0.12, {
      type: "triangle",
      from: 1320,
      to: 740,
      volume: (brightness || 0.05) * 0.5,
      bus: bus || "music"
    });
  }

  function playPluck(startTime, frequency, volume, pan, bus) {
    playTone(startTime, 0.22, {
      type: "triangle",
      from: frequency,
      to: Math.max(60, frequency * 0.72),
      volume: volume || 0.035,
      filterType: "lowpass",
      filterFrequency: 1800,
      pan: pan,
      bus: bus || "music"
    });
    playNoise(startTime, 0.03, {
      volume: (volume || 0.035) * 0.35,
      filterType: "highpass",
      filterFrequency: 2600,
      pan: pan,
      bus: bus || "music"
    });
  }

  function playUiSoft() {
    pushDebug("sfx:ui_soft");
    playExternalSfx("ui_soft");
  }

  function playUiConfirm() {
    pushDebug("sfx:ui_confirm");
    playExternalSfx("ui_confirm");
  }

  function playCardInspect(styleId) {
    var style = styleId || "basic";
    pushDebug("sfx:card_inspect", { style: style });
    playExternalSfx("card_inspect");
  }

  function playMapMove() {
    pushDebug("sfx:map_move");
    // Arrival is already visible. No extra confirmation after the route click.
  }

  function playStylePreview(styleId) {
    if (window.KGAME_PRODUCT_MODE) {
      Object.keys(activeSfxByKey).forEach(function(key) {
        if (/^style_/.test(activeSfxMix[key].cue)) stopActiveSfx(key);
      });
    }
    pushDebug("sfx:style_" + styleId);
    playExternalSfx("style_" + styleId);
  }

  function playPlayerCard(styleId, meta) {
    var now = getContext() ? getContext().currentTime : 0;
    var info = meta || {};
    var assetKey = "player_" + (styleId || "basic");
    if (SFX_ASSETS.unarmed_swing && (info.attackStyle==='fist'||info.attackStyle==='heavy')) assetKey='unarmed_swing';

    pushDebug("sfx:player_" + (styleId || "basic"), {
      damage: info.damage || 0,
      block: info.block || 0
    });
    // The physical contact owns the accent. Keep cloth/arm travel behind it;
    // retain the blade windup and its original media untouched.
    var motionGain = info.attackStyle ? (info.attackStyle==='blade'||info.attackStyle==='bayonet' ? (styleId==='combo'?.42:.82) : info.attackStyle==='heavy' ? .42 : .34) : styleId==='blade'?1:.42;
    if (playExternalSfx(assetKey,0,{gain:motionGain}) || playExternalSfx("player_basic",0,{gain:motionGain})) {
      return;
    }

    if (styleId === "blade") {
      playNoise(now, 0.1, { volume: 0.07, filterType: "highpass", filterFrequency: 3200, pan: -0.2 });
      playTone(now, 0.14, { type: "sawtooth", from: 1320, to: 420, volume: 0.05 });
    } else if (styleId === "iron") {
      playKick(now, 0.07, "sfx");
      playTone(now + 0.02, 0.11, { type: "square", from: 220, to: 110, volume: 0.03 });
      if ((info.block || 0) > 0) {
        playMetal(now + 0.05, 0.03, "sfx");
      }
    } else if (styleId === "dirty") {
      playNoise(now, 0.14, { volume: 0.065, filterType: "bandpass", filterFrequency: 1400, filterQ: 1.2 });
      playTone(now + 0.04, 0.12, { type: "square", from: 280, to: 150, volume: 0.026 });
    } else if (styleId === "combo") {
      playPulseSeries(now, 4, 0.035, { from: 680, to: 380, volume: 0.032, withNoise: true, noiseVolume: 0.013 });
    } else {
      playNoise(now, 0.08, { volume: 0.045, filterType: "highpass", filterFrequency: 2500 });
      playTone(now, 0.09, { type: "triangle", from: 760, to: 420, volume: 0.03 });
    }

    if ((info.damage || 0) > 0) {
      playTone(now + 0.05, 0.1, {
        type: "sine",
        from: 180,
        to: 90,
        volume: 0.022
      });
    }
  }

  function playBlock(broken, enemyBlocked) {
    var now = getContext() ? getContext().currentTime : 0;

    pushDebug("sfx:block");
    if (broken) pushDebug('sfx:guard_break');
    var key=broken&&SFX_ASSETS.block_break?'block_break':'block';
    // A blocked attack stops short. The ringing parry belongs to the defender we control.
    if (key==='block' && enemyBlocked && SFX_ASSETS.block_enemy) key='block_enemy';
    if (playExternalSfx(key,0,{gain:key==='block_break'?.92:broken?1.1:.9})) {
      return;
    }
    playMetal(now, 0.042, "sfx");
    playTone(now + 0.01, 0.08, { type: "square", from: 420, to: 260, volume: 0.018 });
  }

  function playerSoundMaterial(state, template) {
    return G.cards.getAttackMaterial(state, template);
  }

  // Read only visible changes from a committed card. A displayed buff, a full
  // hand or a resisted poison does not by itself mean another effect landed.
  function increasesPoison(before,after) {
    function stacks(e){return e?.refBuffs?.find(function(b){return b.id==='Poison';})?.magnitude || 0;}
    return after.combat.enemies.some(function(e){
      var old=before.combat.enemies.find(function(x){return x.id===e.id;});
      return old && e.hp>0 && stacks(e)>stacks(old);
    });
  }

  function techniqueCue(before,after,card) {
    if(!SFX_ASSETS.technique_stance || !before.referenceView || !card) return '';
    if(card.type==='power') return 'technique_stance';
    if(card.type!=='skill') return '';
    if(increasesPoison(before,after)) return card.refKey==='SNAKEBITE'?'player_contact_needle':'technique_venom';
    if(after.combat.hand.some(function(c){
      return c.refKey==='SHIV' && !before.combat.hand.some(function(old){return old.id===c.id;});
    })) return 'technique_pins';
    if(after.player.stars>before.player.stars) return 'technique_plant';
    if(after.player.energy>before.player.energy) return 'technique_breath';
    return '';
  }

  var audibleDebuffs=new Set(['Weak','Vulnerable','Frail','Poison','Tangled','Stunned','Doom']);
  function hasNewDebuff(before,after) {
    function increased(old,actor) {
      return actor.hp>0&&(actor.refBuffs||[]).some(function(buff){
        return audibleDebuffs.has(buff.id)&&buff.magnitude>(old?.refBuffs?.find(b=>b.id===buff.id)?.magnitude||0);
      });
    }
    return increased(before.player,after.player)||after.combat.enemies.some(function(actor){
      var old=before.combat.enemies.find(e=>e.id===actor.id);
      return old?.hp>0&&increased(old,actor);
    });
  }

  function playPlayerContact(before, after, contact) {
    var info = contact || {}, template = info.cardTemplate || {};
    var style = template.style || after.combat.lastPlayedCardStyle || 'basic';
    if (style === 'basic') style = after.player.chosenStyle || 'basic';
    var key = 'player_contact';
    // Material/weight selection is sound feedback only; it never changes damage.
    // Generic starter strikes inherit the selected school's physical profile;
    // their shared printed name must not turn an unarmed hit into a blade hit.
    var attackStyle=playerSoundMaterial(after,template);
    var blade = attackStyle ? attackStyle==='blade'||attackStyle==='bayonet' : style==='blade';
    if(attackStyle==='powder'&&SFX_ASSETS.player_contact_powder)key='player_contact_powder';
    else if(attackStyle==='needle'&&SFX_ASSETS.player_contact_needle)key='player_contact_needle';
    else if (SFX_ASSETS.player_contact_blade && blade) key = 'player_contact_blade';
    else if (SFX_ASSETS.player_contact_fist) {
      var lastComboHit = style === 'combo' && info.contactCount > 1 && info.contactIndex === info.contactCount - 1;
      var heavy = attackStyle==='heavy' || lastComboHit || template.cost >= 2 || template.damage >= 10;
      key = heavy && SFX_ASSETS.player_contact_heavy ? 'player_contact_heavy' : 'player_contact_fist';
    }
    var lethal = enemyFell(before,after);
    var early = info.contactCount>1 && info.contactIndex<info.contactCount-1;
    var gain = lethal ? 1.12 : early ? .82 : 1;
    if (SFX_ASSETS.player_finish && key!=='player_contact_blade') {
      if (key==='player_contact_fist'||key==='player_contact_heavy') {
        if (info.derived) key='player_echo';
        else if (lethal) key='player_finish';
      }
      // Leave space between rapid contacts without pitching up short recorded punches.
      if (info.sweep && early) gain=lethal?.93:.75;
      else if (early) gain=info.contactIndex===0?.84:.92;
      else if (!lethal && key==='player_contact_heavy' && getBusVolume('sfx')>0) duckMusic(142,.87);
      if (info.derived) gain*=.8;
    }
    pushDebug('sfx:player_contact', {cue:key,style:style,material:attackStyle,lethal:lethal,gain:gain,index:info.contactIndex,count:info.contactCount});
    if (key==='player_contact_blade' && SFX_ASSETS.blade_contact && !info.derived) {
      playExternalSfx('blade_contact',0,{gain:lethal ? .48 : early ? .64 : 1});
    }
    if (!playExternalSfx(key,0,{gain:gain})) {
      var now = getContext() ? getContext().currentTime : 0;
      playNoise(now,0.045,{volume:0.026,filterType:'bandpass',filterFrequency:850});
      playTone(now,0.07,{type:'sine',from:150,to:70,volume:0.025});
    }
  }

  function playWound(contact) {
    var now = getContext() ? getContext().currentTime : 0;

    pushDebug("sfx:wound");
    var style=contact&&contact.attackStyle,key='wound';
    // The recorded gunshot owns this contact. A second generic punch sample
    // made firearm damage sound like a fist, especially over the old synth shot.
    if(style==='firearm')return;
    if(style==='blade'||style==='bayonet')key='enemy_contact_blade';
    else if(style==='heavy')key='enemy_contact_heavy';
    else if(style==='fist'||style==='needle')key='enemy_contact_fist';
    if (playExternalSfx(key) || (key!=='wound'&&playExternalSfx('wound'))) {
      return;
    }
    playNoise(now, 0.12, { volume: 0.055, filterType: "bandpass", filterFrequency: 950, filterQ: 0.8 });
    playTone(now, 0.18, { type: "sine", from: 220, to: 70, volume: 0.032 });
  }

  function enemyFell(before,after) {
    if (!window.KGAME_PRODUCT_MODE) return getAliveEnemyCount(before)>getAliveEnemyCount(after);
    return after.combat.enemies.some(e=>e.hp<=0 && before.combat.enemies.some(old=>old.id===e.id && old.hp>0));
  }

  function playKillAccent(atContact, indirect) {
    pushDebug("sfx:kill");
    if(!atContact || getBusVolume('sfx')<=0) return;
    if (SFX_ASSETS.enemy_fall) {
      lastFall = performance.now();
      // A tight row of falls has one copper tail, while every contact still sounds.
      if (lastFall-lastAccent>=350) {
        lastAccent=lastFall;
        playExternalSfx('enemy_fall',0,{gain:indirect ? .74 : 1});
      }
    }
    duckMusic(190,.82);
  }

  function playReward() {
    var now = getContext() ? getContext().currentTime : 0;

    pushDebug("sfx:reward");
    if (playExternalSfx("card_acquire")) return;
    playTone(now, 0.12, { type: "sine", from: 520, to: 780, volume: 0.04 });
    playTone(now + 0.06, 0.12, { type: "sine", from: 780, to: 1040, volume: 0.04 });
    playTone(now + 0.12, 0.18, { type: "triangle", from: 1040, to: 1180, volume: 0.03 });
  }

  // Stable item keys from the current art catalogue. Other items keep their
  // usual sound, or the wrapped parcel when accepted at the first contact.
  var relicSounds = Object.create(null);
  var relicGroups = {
    lead: 'LEAD_PAPERWEIGHT MINI_REGENT SEAL_OF_GOLD GNARLED_HAMMER STONE_CRACKER TUNGSTEN_ROD ANCHOR FAKE_ANCHOR IRON_CLUB',
    stone: 'HEFTY_TABLET GIRYA STONE_HUMIDIFIER PETRIFIED_TOAD WHITE_BEAST_STATUE WHETSTONE',
    bamboo: 'FISHING_ROD BOOKMARK DRIFTWOOD KIFUDA FORGOTTEN_SOUL MEAL_TICKET CHOICES_PARADOX LUCKY_FYSH PAELS_LEGION AKABEKO SOZU',
    bronze: 'BELT_BUCKLE ASTROLABE CIRCLET CLOAK_CLASP CRACKED_CORE DATA_DISK DOLLYS_MIRROR GOLDEN_COMPASS MYSTIC_LIGHTER PAELS_WING UNDYING_SIGIL BRONZE_SCALES GORGET VAJRA SAI',
    bound: 'FENCING_MANUAL DUSTY_TOME BOOK_OF_FIVE_RINGS ARCANE_SCROLL MASSIVE_SCROLL NINJA_SCROLL YUMMY_COOKIE VITRUVIAN_MINION',
    vial: 'BLOOD_VIAL FAKE_BLOOD_VIAL PRESERVED_FOG',
    coins: 'OLD_COIN'
  };
  Object.keys(relicGroups).forEach(function(group) {
    relicGroups[group].split(' ').forEach(function(id){relicSounds[id]='result_'+group;});
  });

  function playRelic(relicId) {
    var now = getContext() ? getContext().currentTime : 0;
    var material = /^(secret_manual|settlement_map|wanted_poster)$/.test(relicId) ? 'paper' :
      /^(blood_bandage|lime_packet|beiyang_boots|cheat_cuff)$/.test(relicId) ? 'cloth' :
      relicId === 'heavy_money_bag' ? 'coin' : 'hard';
    var key = material === 'hard' ? 'result_relic' : 'result_relic_' + material;
    pushDebug("sfx:relic", { id:relicId || null, material:material });
    if (playExternalSfx(key)) return;
    playTone(now, 0.2, { type: "sine", from: 440, to: 660, volume: 0.038 });
    playTone(now + 0.08, 0.18, { type: "sine", from: 660, to: 990, volume: 0.036 });
    playMetal(now + 0.12, 0.025, "sfx");
  }

  function playHeal() {
    var now = getContext() ? getContext().currentTime : 0;

    pushDebug("sfx:heal");
    if (playExternalSfx("result_heal")) return;
    playTone(now, 0.18, { type: "triangle", from: 320, to: 540, volume: 0.035 });
    playTone(now + 0.1, 0.2, { type: "sine", from: 540, to: 820, volume: 0.03 });
    playNoise(now, 0.18, { volume: 0.01, filterType: "highpass", filterFrequency: 4200 });
  }

  function playUpgrade() {
    var now = getContext() ? getContext().currentTime : 0;

    pushDebug("sfx:upgrade");
    if (playExternalSfx("result_upgrade")) return;
    playNoise(now, 0.12, { volume: 0.05, filterType: "highpass", filterFrequency: 3600 });
    playTone(now + 0.04, 0.2, { type: "triangle", from: 560, to: 1120, volume: 0.036 });
  }

  function playShopBuy() {
    var now = getContext() ? getContext().currentTime : 0;

    pushDebug("sfx:shop_buy");
    playExternalSfx("result_purchase");
    if (playExternalSfx("card_acquire")) return;
    playTone(now, 0.08, { type: "square", from: 760, to: 980, volume: 0.03 });
    playTone(now + 0.05, 0.1, { type: "square", from: 980, to: 1320, volume: 0.03 });
  }

  function playShopRemove() {
    var now = getContext() ? getContext().currentTime : 0;

    pushDebug("sfx:shop_remove");
    if (playExternalSfx("result_remove")) return;
    playNoise(now, 0.12, { volume: 0.05, filterType: "bandpass", filterFrequency: 1600, filterQ: 1.2 });
    playTone(now + 0.04, 0.12, { type: "sine", from: 300, to: 180, volume: 0.025 });
  }

  function playNemesisReveal() {
    pushDebug("sfx:nemesis_reveal");
    // The portrait and existing nemesis score carry the reveal, without a synth sting.
  }

  function playVictory(nodeType) {
    // The outcome beat also starts the ink verdict animation. One acoustic
    // strike; real playback owns result focus and its natural release.
    var cue = nodeType || "street";
    pushDebug("sfx:victory");
    pushDebug("sfx:victory_" + cue);
    var sound = cue === 'gate' ? 'result_victory_gate' : 'result_victory';
    var wait = 460 - (performance.now() - lastFall);
    if (wait>0 && !pageSuspended && !musicPaused && getBusVolume('sfx')>0) {
      // This timer belongs to the verdict, so the combat-to-loot handoff may
      // preserve it. An actual pause, mute, new run or exit still cancels it.
      window.clearTimeout(victoryTimer);
      victoryTimer=window.setTimeout(function () {
        victoryTimer=0;
        playExternalSfx(sound);
      },wait);
    } else playExternalSfx(sound);
  }

  function playDefeat() {
    pushDebug("sfx:defeat");
    if (SFX_ASSETS.hero_fall && !Object.values(activeSfxMix).some(v=>v.cue==='technique_settle'))
      playExternalSfx('hero_fall');
  }

  function playEnemyMelee(offsetSeconds, attackStyle) {
    var now = getContext() ? getContext().currentTime : 0;
    var start = now + (offsetSeconds || 0);

    pushDebug("sfx:enemy_melee");
    var gain=attackStyle ? (attackStyle==='blade'||attackStyle==='bayonet'?.82:attackStyle==='heavy'?.7:.56) : 1;
    var unarmed=SFX_ASSETS.unarmed_swing && (attackStyle==='fist'||attackStyle==='heavy');
    if (playExternalSfx(unarmed?'unarmed_swing':'enemy_melee', (offsetSeconds || 0) * 1000,{gain:gain})) {
      return;
    }
    playNoise(start, 0.09, { volume: 0.055, filterType: "highpass", filterFrequency: 2400, pan: 0.18 });
    playTone(start, 0.11, { type: "triangle", from: 520, to: 180, volume: 0.024, pan: 0.18 });
  }

  function playEnemyBrace(offsetSeconds) {
    pushDebug("sfx:enemy_brace");
    // Sleeves and a leather cuff tighten. Metal is reserved for actual contact.
    if (SFX_ASSETS.guard_ready) playExternalSfx('guard_ready',0,{gain:offsetSeconds===0?1:.72});
  }

  function playGuard() {
    // Gaining guard is preparation; reserve the metallic clash for absorbed hits.
    pushDebug('sfx:guard');
    playEnemyBrace(0);
  }

  function playGunPrep(stage, step, offsetSeconds) {
    var now = getContext() ? getContext().currentTime : 0;
    var start = now + (offsetSeconds || 0);
    var label = "sfx:gun_prep_" + stage + "_" + step;

    pushDebug(label);
    if (playExternalSfx("gun_prep_" + stage, (offsetSeconds || 0) * 1000)) {
      return;
    }

    if (stage === "revolver") {
      playTone(start, 0.06, { type: "square", from: 780, to: 420, volume: 0.024, pan: 0.22 });
      playNoise(start, 0.04, { volume: 0.018, filterType: "highpass", filterFrequency: 3600, pan: 0.22 });
      return;
    }

    if (stage === "mauser" || stage === "carbine" || stage === "rifle") {
      playNoise(start, 0.08, { volume: 0.03, filterType: "bandpass", filterFrequency: 2400, filterQ: 1.4, pan: 0.26 });
      playTone(start + 0.02, 0.08, { type: "square", from: 520, to: 240, volume: 0.02, pan: 0.26 });
      return;
    }

    playPulseSeries(start, 3, 0.035, {
      from: 220,
      to: 130,
      volume: 0.025,
      withNoise: true,
      noiseVolume: 0.018,
      noiseFilterType: "bandpass",
      noiseFilterFrequency: 900,
      pan: 0.3
    });
  }

  function playGunShot(stage, targetAll, offsetSeconds) {
    var now = getContext() ? getContext().currentTime : 0;
    var start = now + (offsetSeconds || 0);
    var label = "sfx:gunshot_" + stage + (targetAll ? "_all" : "_single");

    pushDebug(label);

    if (playExternalSfx('gunshot_' + stage, (offsetSeconds || 0) * 1000) || playExternalSfx('gunshot_rifle', (offsetSeconds || 0) * 1000)) {
      duckMusic(targetAll ? 320 : 260, targetAll ? 0.58 : 0.65);
      return;
    }
    if (stage === "revolver") {
      playMetal(start, 0.06, "sfx");
      playNoise(start, 0.16, { volume: 0.13, filterType: "highpass", filterFrequency: 3200, pan: 0.3 });
      playTone(start, 0.14, { type: "square", from: 260, to: 76, volume: 0.075, pan: 0.28 });
      playTone(start, 0.18, { type: "sine", from: 128, to: 48, volume: 0.045, pan: 0.18 });
      playNoise(start + 0.04, 0.22, { volume: 0.04, filterType: "bandpass", filterFrequency: 760, filterQ: 0.5, pan: 0.18 });
      duckMusic(240, targetAll ? 0.6 : 0.65);
      return;
    }

    if (stage === "mauser" || stage === "carbine" || stage === "rifle") {
      playMetal(start, 0.065, "sfx");
      playNoise(start, 0.18, { volume: 0.14, filterType: "highpass", filterFrequency: 3400, pan: 0.32 });
      playTone(start, 0.12, { type: "square", from: 320, to: 84, volume: 0.082, pan: 0.3 });
      playTone(start, 0.16, { type: "triangle", from: 154, to: 58, volume: 0.038, pan: 0.18 });
      playNoise(start + 0.035, 0.2, { volume: 0.045, filterType: "bandpass", filterFrequency: 980, filterQ: 0.6, pan: 0.24 });
      duckMusic(250, targetAll ? 0.58 : 0.63);
      return;
    }

    playPulseSeries(start, targetAll ? 4 : 3, 0.05, {
      from: 260,
      to: 95,
      volume: 0.058,
      withNoise: true,
      noiseVolume: 0.068,
      noiseFilterType: "highpass",
      noiseFilterFrequency: 2500,
      pan: 0.34
    });
    playTone(start, 0.24, { type: "sine", from: 142, to: 44, volume: 0.05, pan: 0.12 });
    playNoise(start, 0.32, { volume: 0.05, filterType: "bandpass", filterFrequency: 520, filterQ: 0.4, pan: 0.18 });
    duckMusic(targetAll ? 320 : 260, targetAll ? 0.55 : 0.6);
  }

  function playMusicTitle(startTime, step) {
    if (step === 0) {
      playTone(startTime, 0.45, { type: "sine", from: 130, to: 110, volume: 0.024, bus: "music" });
      playPluck(startTime + 0.08, 330, 0.028, -0.25, "music");
    } else if (step === 2) {
      playPluck(startTime, 392, 0.028, 0.18, "music");
    } else if (step === 4) {
      playTone(startTime, 0.32, { type: "triangle", from: 260, to: 196, volume: 0.018, bus: "music" });
      playMetal(startTime + 0.1, 0.012, "music");
    } else if (step === 6) {
      playPluck(startTime, 294, 0.026, -0.12, "music");
    }
  }

  function playMusicMap(startTime, step) {
    if (step % 2 === 0) {
      playKick(startTime, 0.045, "music");
    }

    if (step === 1 || step === 5) {
      playPluck(startTime + 0.02, 294, 0.022, -0.18, "music");
    }

    if (step === 3 || step === 7) {
      playPluck(startTime + 0.02, 392, 0.022, 0.18, "music");
    }
  }

  function playMusicCombat(startTime, step) {
    playKick(startTime, step % 2 === 0 ? 0.065 : 0.05, "music");

    if (step % 2 === 1) {
      playMetal(startTime + 0.02, 0.028, "music");
    }

    if (step === 2 || step === 6) {
      playTone(startTime + 0.04, 0.16, { type: "triangle", from: 220, to: 170, volume: 0.018, bus: "music" });
    }
  }

  function playMusicNemesis(startTime, step) {
    playMusicCombat(startTime, step);

    if (step === 0 || step === 4) {
      playNoise(startTime, 0.2, { volume: 0.014, filterType: "bandpass", filterFrequency: 620, filterQ: 0.55, bus: "music" });
    }

    if (step === 3 || step === 7) {
      playTone(startTime, 0.22, { type: "sawtooth", from: 180, to: 120, volume: 0.012, bus: "music" });
    }
  }

  function playMusicRest(startTime, step) {
    playNoise(startTime, 0.42, {
      volume: 0.008,
      filterType: "highpass",
      filterFrequency: 4800,
      bus: "music"
    });

    if (step === 0 || step === 3 || step === 6) {
      playPluck(startTime + 0.04, step === 6 ? 262 : 330, 0.02, step === 3 ? 0.16 : -0.16, "music");
    }

    if (step === 4) {
      playTone(startTime, 0.28, { type: "sine", from: 196, to: 156, volume: 0.012, bus: "music" });
    }
  }

  function playMusicReward(startTime, step) {
    if (step === 0) {
      playPluck(startTime, 392, 0.022, -0.14, "music");
    } else if (step === 2) {
      playPluck(startTime, 494, 0.024, 0.14, "music");
    } else if (step === 4) {
      playTone(startTime, 0.24, { type: "sine", from: 330, to: 440, volume: 0.013, bus: "music" });
    } else if (step === 6) {
      playPluck(startTime, 524, 0.022, 0, "music");
    }
  }

  function playMusicShop(startTime, step) {
    if (step === 0 || step === 4) {
      playKick(startTime, 0.032, "music");
    }

    if (step === 1 || step === 5) {
      playPluck(startTime + 0.03, 262, 0.02, -0.1, "music");
    }

    if (step === 3 || step === 7) {
      playPluck(startTime + 0.02, 349, 0.02, 0.12, "music");
    }
  }

  var musicPresets = {
    title: { length: 8, intervalMs: 720, play: playMusicTitle },
    map: { length: 8, intervalMs: 480, play: playMusicMap },
    combat: { length: 8, intervalMs: 340, play: playMusicCombat },
    nemesis: { length: 8, intervalMs: 340, play: playMusicNemesis },
    rest: { length: 8, intervalMs: 840, play: playMusicRest },
    reward: { length: 8, intervalMs: 620, play: playMusicReward },
    shop: { length: 8, intervalMs: 560, play: playMusicShop }
  };

  function startMusic(key) {
    var preset = musicPresets[key] || musicPresets.map;
    var ctx = null;

    if (!runtime.enabled || !runtime.unlocked) {
      return;
    }

    if (currentMusicKey === key && currentMusicAsset === desiredMusicAsset &&
        (musicIntervalId || runtime.currentMusicElement)) {
      return;
    }

    if (startExternalMusic(key, desiredMusicAsset)) {
      return;
    }

    ctx = getContext();
    if (!ctx) {
      return;
    }

    stopMusic();
    currentMusicKey = key;
    currentMusicAsset = desiredMusicAsset;
    musicStep = 0;
    pushDebug("music:" + key);

    function tick() {
      var now = ctx.currentTime + 0.05;
      preset.play(now, musicStep);
      musicStep = (musicStep + 1) % preset.length;
    }

    tick();
    musicIntervalId = window.setInterval(tick, preset.intervalMs);
  }

  function ensureMusic() {
    if (!runtime.enabled || !runtime.unlocked || musicPaused || pageSuspended || getBusVolume('music') <= 0) {
      stopMusic();
      return;
    }

    if (!desiredMusicKey) {
      stopMusic();
      return;
    }

    startMusic(desiredMusicKey);
  }

  function startTitle() {
    if (titleAttempted || runtime.unlocked || !runtime.enabled || pageSuspended ||
        !runtime.masterVolumeValue || desiredMusicKey !== 'title' || musicPaused) return;
    titleAttempted = true;
    var ctx = getContext();
    if (!ctx) return;
    // Some browser policies leave resume() pending until the first gesture.
    // Do not report an unlock or start media on that path until it succeeds.
    function ready() {
      if (ctx.state !== 'running' || runtime.unlocked) return;
      runtime.unlocked = true;
      ensureMusic(); ensureAmbience();
    }
    if (ctx.state === 'running') ready();
    else ctx.resume().then(ready, function () { pushDebug('audio:title_waiting'); });
  }

  function resumeContext() {
    var ctx = getContext();

    if (!ctx) {
      return Promise.resolve(false);
    }

    runtime.unlocked = true;
    if (ctx.state === "suspended") {
      return ctx.resume().then(function () {
        pushDebug("audio:resume", { state: ctx.state });
        ensureMusic();
        musicPlayer?.retry();
        ensureAmbience();
        return true;
      },function () { runtime.unlocked = false; return false; });
    }

    ensureMusic();
    musicPlayer?.retry();
    ensureAmbience();
    return Promise.resolve(true);
  }

  function setDesiredMusicKey(key, score) {
    var base = MUSIC_ASSETS[key];
    var asset = base && score ? Object.assign({ fallbackTrack: base.track }, base, score) : base;
    var previous = desiredMusicAsset;
    if (key !== desiredMusicKey || asset?.track !== previous?.track ||
        asset?.entry !== previous?.entry || asset?.alternateTrack !== previous?.alternateTrack) {
      desiredMusicAsset = asset;
    }
    desiredMusicKey = key || null;
    ensureMusic();
  }

  function getSceneMusicKey(state) {
    if (!state || !state.scene) {
      return "title";
    }

    if (state.scene === "combat") {
      return state.combat && state.combat.nodeType === "nemesis" ? "nemesis" : "combat";
    }

    if (state.scene === "nemesis") {
      return "nemesis";
    }

    if (state.scene === "rest") {
      return "rest";
    }

    if (state.scene === "reward") {
      return "reward";
    }

    if (state.scene === "shop") {
      return "shop";
    }

    if (state.scene === "map" || state.scene === "event") {
      return "map";
    }

    return "title";
  }

  function getTotalEnemyHp(state) {
    var enemies = state && state.combat && Array.isArray(state.combat.enemies) ? state.combat.enemies : [];
    return enemies.reduce(function (sum, enemy) {
      return sum + Math.max(0, Number(enemy.hp) || 0);
    }, 0);
  }

  function getAliveEnemyCount(state) {
    var enemies = state && state.combat && Array.isArray(state.combat.enemies) ? state.combat.enemies : [];
    return enemies.filter(function (enemy) {
      return enemy && enemy.hp > 0;
    }).length;
  }

  function sameDeckSignature(left, right) {
    var a = left && left.player && Array.isArray(left.player.masterDeckNames) ? left.player.masterDeckNames.join("|") : "";
    var b = right && right.player && Array.isArray(right.player.masterDeckNames) ? right.player.masterDeckNames.join("|") : "";
    return a === b;
  }

  function playEnemyTurnFromPreviousState(previousState) {
    var enemies = previousState && previousState.combat && Array.isArray(previousState.combat.enemies) ? previousState.combat.enemies : [];

    enemies.forEach(function (enemy, index) {
      var data = Object.assign({}, enemy.intentData || {});
      var offset = index * 0.09;

      if (enemy.hp <= 0) {
        return;
      }

      if (data.block) {
        playEnemyBrace(offset);
      }

      if (data.firearmPrep || (data.noteOnly && data.firearm)) {
        playGunPrep(data.firearmStage || "revolver", data.firearmStep || 0, offset + 0.02);
      }

      if (data.damage) {
        if (data.firearm) {
          playGunShot(data.firearmStage || "revolver", data.target === "all", offset + 0.04);
        } else {
          playEnemyMelee(offset + 0.04);
        }
      }
    });
  }

  function syncTitle(previousState, nextState) {
    var previousStyle = previousState && previousState.title ? previousState.title.selectedStyle : null;
    var nextStyle = nextState && nextState.title ? nextState.title.selectedStyle : null;

    if (previousStyle !== nextStyle && nextStyle) {
      playStylePreview(nextStyle);
    } else if ((previousState.title && previousState.title.mode) !== (nextState.title && nextState.title.mode)) {
      if (nextState.title.mode === "styles") playUiConfirm();
      else playUiSoft();
    }
  }

  function syncMap(previousState, nextState) {
    var previousMap = previousState && previousState.map ? previousState.map : null;
    var nextMap = nextState && nextState.map ? nextState.map : null;

    if (!previousMap || !nextMap) {
      return;
    }

    if (previousMap.currentNodeId !== nextMap.currentNodeId && nextMap.currentNodeId) {
      if(!G.render.sceneEntry?.queueCue('arrival',playMapMove))playMapMove();
    }

    if (previousMap.nemesisNodeId !== nextMap.nemesisNodeId && nextMap.nemesisNodeId) {
      playNemesisReveal();
    }
  }

  function syncCombat(previousState, nextState) {
    if (G.scenes.combat.feedback && G.scenes.combat.feedback.ownsAudio(nextState)) return;
    var prevCombat = previousState && previousState.combat ? previousState.combat : {};
    var nextCombat = nextState && nextState.combat ? nextState.combat : {};
    var enemyHpDelta = getTotalEnemyHp(previousState) - getTotalEnemyHp(nextState);
    var blockDelta = (nextState.player.block || 0) - (previousState.player.block || 0);
    var aliveDelta = getAliveEnemyCount(previousState) - getAliveEnemyCount(nextState);
    var cardPlayed = nextCombat.lastPlayedCardId && nextCombat.lastPlayedCardId !== prevCombat.lastPlayedCardId;
    var inspectOpened = prevCombat.inspectCardId !== nextCombat.inspectCardId && !!nextCombat.inspectCardId;
    var inspectedCard = null;

    if (inspectOpened && Array.isArray(nextCombat.hand)) {
      inspectedCard = nextCombat.hand.find(function (card) {
        return card.id === nextCombat.inspectCardId;
      }) || null;
    }

    if (inspectOpened && inspectedCard?.playable !== false) {
      playCardInspect(inspectedCard && inspectedCard.style ? inspectedCard.style : "basic");
    } else if (prevCombat.selectedCardId !== nextCombat.selectedCardId && nextCombat.selectedCardId) {
      playUiSoft();
    }
    if(prevCombat.selectedCardId&&!nextCombat.selectedCardId&&!cardPlayed&&!inspectOpened)G.audio.playUiCue('return');

    if (prevCombat.ui && prevCombat.ui.overlay && nextCombat.ui && nextCombat.ui.overlay &&
      prevCombat.ui.overlay.title !== nextCombat.ui.overlay.title) {
      playUiSoft();
    } else if ((!prevCombat.ui || !prevCombat.ui.overlay) && nextCombat.ui && nextCombat.ui.overlay) {
      playUiSoft();
    }

    if (cardPlayed) {
      playPlayerCard(nextCombat.lastPlayedCardStyle || "basic", {
        damage: enemyHpDelta,
        block: Math.max(0, blockDelta)
      });
    } else if (blockDelta > 0 && nextCombat.turn === prevCombat.turn) {
      playBlock();
    }

    if (aliveDelta > 0) {
      playKillAccent();
    }

    if ((previousState.player.hp || 0) > (nextState.player.hp || 0)) {
      playWound();
    }

    if ((nextCombat.turn || 0) > (prevCombat.turn || 0) && previousState.scene === "combat") {
      playEnemyTurnFromPreviousState(previousState);
    }

    if (prevCombat.result !== "victory" && nextCombat.result === "victory") {
      playVictory(nextCombat.nodeType || "street");
    }

    if (prevCombat.result !== "defeat" && nextCombat.result === "defeat") {
      playDefeat();
    }
  }

  function syncReward(previousState, nextState) {
    if (previousState.scene !== "reward") return;
    if ((nextState.player.relics || []).length > (previousState.player.relics || []).length) {
      playRelic(nextState.player.relics.find(function(id) { return previousState.player.relics.indexOf(id) < 0; }));
    } else if ((nextState.player.deckSize || 0) > (previousState.player.deckSize || 0)) {
      playReward();
    } else if (nextState.scene === "map") {
      playUiSoft();
    }
  }

  function syncRest(previousState, nextState) {
    if (previousState.scene === "rest") {
      if ((nextState.player.hp || 0) > (previousState.player.hp || 0)) {
        playHeal();
      } else if (!sameDeckSignature(previousState, nextState)) {
        playUpgrade();
      }
    }
  }

  function syncShop(previousState, nextState) {
    if (previousState.scene !== "shop") {
      return;
    }

    if (nextState.scene === "shop") {
      if ((nextState.player.relics || []).length > (previousState.player.relics || []).length) {
        var relicId = nextState.player.relics.find(function(id) { return previousState.player.relics.indexOf(id) < 0; });
        if (nextState.player.gold < previousState.player.gold && relicId !== 'heavy_money_bag') playExternalSfx('result_purchase',0,{gain:.72});
        playRelic(relicId);
      } else if ((nextState.player.removeServiceCount || 0) > (previousState.player.removeServiceCount || 0) ||
        (nextState.player.deckSize || 0) < (previousState.player.deckSize || 0)) {
        playShopRemove();
      } else if ((nextState.player.deckSize || 0) > (previousState.player.deckSize || 0) &&
        (nextState.player.gold || 0) < (previousState.player.gold || 0)) {
        playShopBuy();
      }
      return;
    }

    if (nextState.scene === "map") {
      playUiConfirm();
    }
  }

  function syncSceneTransition(previousState, nextState) {
    if (!previousState || previousState.scene === nextState.scene) {
      return;
    }
    if(G.render.sceneEntry?.ownsTransition(previousState,nextState))return;

    if (nextState.scene === "combat" && previousState.scene !== "combat") {
      playUiConfirm();
    } else if (nextState.scene === "nemesis") {
      playNemesisReveal();
    } else if (nextState.scene === "shop" || nextState.scene === "rest" || nextState.scene === "reward") {
      playUiConfirm();
    }
  }

  function syncState(previousState, nextState, options) {
    setDesiredMusicKey(getSceneMusicKey(nextState), options?.score);
    syncAmbience(nextState);

    // Restoring an already committed receipt sets music but never awards a cue.
    if (!previousState || !nextState || options && options.rebase) {
      return;
    }

    syncSceneTransition(previousState, nextState);

    if (nextState.scene === "title") {
      syncTitle(previousState, nextState);
    }

    if (nextState.scene === "map" || previousState.scene === "map") {
      syncMap(previousState, nextState);
    }

    if (!(options && options.rebase) && (nextState.scene === "combat" || previousState.scene === "combat")) {
      syncCombat(previousState, nextState);
    }

    syncReward(previousState, nextState);
    syncRest(previousState, nextState);
    syncShop(previousState, nextState);
  }

  function getDebugState() {
    var ctx = runtime.context;

    return {
      available: runtime.available,
      enabled: runtime.enabled,
      unlocked: runtime.unlocked,
      masterVolume: runtime.masterVolumeValue,
      musicVolume: runtime.musicVolumeValue,
      sfxVolume: runtime.sfxVolumeValue,
      ambienceVolume: runtime.ambienceVolumeValue,
      musicBusGain: runtime.musicGain ? runtime.musicGain.gain.value : null,
      sfxBusGain: runtime.sfxGain ? runtime.sfxGain.gain.value : null,
      musicMediaVolume: runtime.currentMusicElement ? runtime.currentMusicElement.volume : null,
      musicTargetGain: BUS_GAIN.music * runtime.musicVolumeValue * musicDuckFactor,
      musicPlayback: musicPlayer ? musicPlayer.debug() : null,
      activeSfxVolumes: Object.keys(activeSfxByKey).map(function(key){return {key:key,volume:activeSfxByKey[key].volume,cue:activeSfxMix[key].cue,priority:activeSfxMix[key].priority};}),
      pendingSfxTimers: pendingSfxTimers.size + Number(!!victoryTimer),
      preloadedSfx: Object.keys(cachedSfxByKey).map(function(key){return {key:key,readyState:cachedSfxByKey[key].readyState};}),
      desiredMusicKey: desiredMusicKey,
      currentMusicKey: currentMusicKey,
      musicMode: runtime.currentMusicElement ? "asset" : (musicIntervalId ? "procedural" : "idle"),
      activeSfxCount: Object.keys(activeSfxByKey).length,
      resultFocus: { active:resultFocused, musicFactor:resultMusicFactor, ambienceFactor:resultAmbienceFactor, uiFactor:resultUiFactor },
      ambience: { desired:cloneJson(ambienceDesired), fadeTimer:!!ambienceTimer, prepared:preparedAmbience?.key||null,
        voices:ambienceVoices.map(function(v) { return { key:v.key, src:v.src, volume:v.audio.volume, level:v.level, target:v.target, ready:v.ready, paused:v.audio.paused }; }) },
      combatSoundProfile: combatSoundProfile,
      activeSfxKeys: Object.keys(activeSfxByKey),
      contextState: ctx ? ctx.state : "unavailable",
      debugCounts: cloneJson(runtime.debugCounts),
      history: cloneJson(runtime.debugHistory.slice(-20))
    };
  }

  G.audio = {
    startTitle: startTitle,
    playStylePreview: playStylePreview,
    playSceneArrival: function(scene) {
      // The place fade carries arrival; avoid a universal confirmation clack.
      pushDebug('sfx:scene_arrival', { scene:scene });
    },
    playJourneyResult: function (cue, art, parcel) {
      if (cue === 'relic') {
        var itemKey = relicSounds[art?.key] || (parcel && 'result_bound');
        if (itemKey) { pushDebug('sfx:'+itemKey,{id:art?.key}); playExternalSfx(itemKey); return; }
        if (art?.art) { playRelic(art.art); return; }
      }
      var key = {relic:'result_relic',coins:'result_coins',vial:'result_vial',purchase:'result_purchase',
        dose:'result_dose',splash:'result_splash',stone:'result_stone',apply:'result_relic_cloth',upgrade:'result_upgrade',heal:'result_heal',
        remove:'result_remove',card:'card_acquire',tuck:'result_tuck'}[cue];
      if (key) { pushDebug('sfx:'+key); playExternalSfx(key,0,{gain:cue==='card'?1.2:1}); }
    },
    playUiCue: function (cue, delayMs) {
      var material = {press:'ui_press',select:'ui_select',page:window.KGAME_PRODUCT_MODE?'ui_leaf':'ui_page',
        book:'ui_unfold',fold:'ui_fold',lift:'ui_lift',stamp:'ui_stamp',clasp:'ui_clasp',fan:'ui_fan',manual:'ui_manual',travel:'ui_travel',
        toggle:'ui_toggle',target:'ui_target',draw:'card_draw',discard:'card_discard',turn:'turn_confirm'}[cue];
      if(material){pushDebug('sfx:'+material);playExternalSfx(material,delayMs);}
      else if (cue === "confirm") playUiConfirm();
      else if (cue === "open") playCardInspect("basic");
      else if (cue === "return" || cue === "cancel") { pushDebug('sfx:ui_return');playExternalSfx('ui_return'); }
      else if (cue === "reject") { pushDebug('sfx:ui_reject');playExternalSfx('ui_reject'); }
      else playUiSoft();
    },
    prepareAmbience: prepareAmbience,
    preloadCues: function (keys) {
      if (pageSuspended || !runtime.enabled || getBusVolume('sfx') <= 0) return;
      // Warm each option without advancing the playback cursor.
      keys.forEach(function(key) {
        (SFX_ASSETS[key]?.variants || [key]).forEach(function(id) {
          if (SFX_ASSETS[id]?.src) getCachedSfx(id);
        });
      });
    },
    preloadCombatSfx: function (openingOnly) {
      Object.keys(SFX_ASSETS).filter(function(key){
        return !!SFX_ASSETS[key].src && (!openingOnly || (window.KGAME_PRODUCT_MODE?/^(technique_|turn_confirm$|strike_|selected_(swing|blade|needle|powder)_)/:/^selected_(swing|blade|contact|heavy|parry|needle|powder)_/).test(key));
      }).forEach(getCachedSfx);
    },
    setCombatSoundProfile: setCombatSoundProfile,
    stopCombatSfx: stopCombatSfx,
    previewCombatCue: function (cue) {
      if (cue === 'swing') playPlayerCard('blade', {});
      else if (cue === 'contact') playExternalSfx('player_contact') || playWound();
      else if (cue === 'parry') playBlock();
      else if (cue === 'prep') playGunPrep('rifle', 0);
      else if (cue === 'shot') playGunShot('rifle', false);
    },
    // The realistic review dispatches these at the same timeline beats as its visuals.
    playCombatBeat: function (type, before, after, enemy) {
      var hpLoss = (before.player.hp || 0) - (after.player.hp || 0);
      var blockSpent = (before.player.block || 0) - (after.player.block || 0);
      var data = enemy && enemy.intentData || {};
      var outcome = function(){
        if (before.combat.result !== 'victory' && after.combat.result === 'victory') playVictory(after.combat.nodeType || 'street');
        if (before.combat.result !== 'defeat' && after.combat.result === 'defeat') playDefeat();
      };
      if(type==='outcome'){outcome();return;}
      if(type==='route_ready'){
        if(SFX_ASSETS.technique_sleeves) {
          var bracing=after.player.block>before.player.block;
          playExternalSfx('technique_sleeves',0,{gain:bracing?.80:.39});
        }
        return;
      }
      if(type==='status_applied'){
        // Poison applied by a skill has its own contact sound on this frame.
        if(before.referenceView && enemy?.type==='skill' && SFX_ASSETS.technique_venom && increasesPoison(before,after))return;
        if(hasNewDebuff(before,after))playExternalSfx('status_applied');
        return;
      }
      if(type==='player_poison'){
        if(hpLoss>0)playExternalSfx('status_fester',0,{gain:.35});
        return;
      }
      if(type==='discard'){
        // A loss recorded during discard has no enemy swing. Keep it distinct
        // from normal discard, poison ticks and the opponent's next attack.
        if(hpLoss>0 && before.referenceView && SFX_ASSETS.technique_strain) {
          var fallen=after.player.hp<=0;
          playExternalSfx(fallen?'technique_settle':'technique_strain');
          if(getBusVolume('sfx')>0)duckMusic(fallen?820:240,fallen?.46:.8);
        }else if(before.combat.hand.length)G.audio.playUiCue('discard');
        return;
      }
      var technique=type==='player_hit' && !enemy?.derived && !enemy?.contactIndex ?
        techniqueCue(before,after,enemy?.cardTemplate) : '';
      if(type==='draw'||type==='turn_start'||(type==='player_hit'&&!enemy?.deferDraw)){
        var oldHand=new Set(before.combat.hand.map(function(c){return c.id;}));
        if(technique!=='technique_pins' && after.combat.hand.some(function(c){return !oldHand.has(c.id);}))G.audio.playUiCue('draw');
        if(type==='draw')return;
      }
      if (type === 'enemy_windup') {
        if (data.type==='attack' && !data.firearm) {
          playEnemyMelee(0,G.render.combatVfx?.profile(before,enemy.id));
          return;
        }
        // The product view carries the weapon and reload pose on the actor.
        // Only an existing, non-attacking pose may trigger a mechanical cue.
        var stage=data.firearmStage || (window.KGAME_PRODUCT_MODE && before.referenceView ?
          G.render.journeyArt?.firearmCueStage?.(enemy) : null) || enemy?.firearmStage;
        var reload=window.KGAME_PRODUCT_MODE && before.referenceView && enemy?.gunState==='reload' && SFX_ASSETS['gun_prep_'+stage];
        if (data.type!=='attack' && !data.damage && (data.firearmPrep || data.firearm || data.gunPose || reload)) playGunPrep(stage || 'rifle',data.firearmStep || 0);
        else if (data.damage && !data.firearm) playEnemyMelee(0,G.render.combatVfx?.profile(before,enemy.id));
        else if (data.block) playEnemyBrace();
        return;
      }
      if (type === 'player_windup') {
        if (enemy?.throwCue) { G.audio.playJourneyResult(enemy.throwCue); return; }
        var template=enemy&&enemy.cardTemplate;
        if(enemy?.derived&&(template||SFX_ASSETS.player_echo)){
          if(enemy.confirmCard&&template&&template.type!=='attack')playExternalSfx('card_discard',0,{gain:.36});
          return;
        }
        var attacking=template ? !!(template.damage||template.damagePerFlaw||template.damagePerCombo||template.damagePerBlock||template.hits||template.trueDamage) : getTotalEnemyHp(before)!==getTotalEnemyHp(after)||before.combat.enemies.some(function(e,i){return e.block>(after.combat.enemies[i]?.block||0);});
        var style=template?.style||after.combat.lastPlayedCardStyle||'basic';
        if(style==='basic')style=after.player.chosenStyle||'basic';
        var material=playerSoundMaterial(after,template);
        // Powder release and dart contact have their own cue at the actual
        // effect beat, including status-only actions. No sword sweep for them.
        if(material==='needle' && SFX_ASSETS.needle_release && (attacking || increasesPoison(before,after)))
          playExternalSfx('needle_release');
        if(material==='powder'||material==='needle')return;
        if(techniqueCue(before,after,template))return;
        if (attacking) playPlayerCard(style,{attackStyle:material});
        else if (!before.referenceView) playUiSoft();
        else if (template && !(SFX_ASSETS.guard_ready && after.player.block>before.player.block)) playExternalSfx('card_discard',0,{gain:.36});
        return;
      }
      if (type === 'enemy_hit' && (data.damage || data.type==='attack') && data.firearm)
        playGunShot(data.firearmStage || enemy.firearmStage || 'rifle',data.target === 'all');
      if (type !== 'turn_start' && blockSpent > 0) playBlock((after.player.block||0)===0&&hpLoss>0);
      if (type !== 'turn_start' && type !== 'discard' && hpLoss > 0) {
        // A firearm beat owns its hit even if the previous pose still carries a blade.
        var attackStyle='';
        if(type==='enemy_hit') attackStyle=data.firearm?'firearm':G.render.combatVfx?.profile(before,enemy.id);
        playWound({attackStyle:attackStyle});
      }
      if (type === 'player_hit') {
        if (technique) playExternalSfx(technique);
        else if ((after.player.block || 0) > (before.player.block || 0)) playGuard();
        // A bystander's remaining armour must not mask the struck target's break.
        var blocked=false,broken=false;
        before.combat.enemies.forEach(function(old){
          if(!(old.block>0))return;
          var target=after.combat.enemies.find(function(e){return e.id===old.id;});
          if ((target?.block||0)>=old.block) return;
          blocked=true;
          if (!target?.block && (target?.hp||0)<old.hp) broken=true;
        });
        var dealtHp=window.KGAME_PRODUCT_MODE ? after.combat.enemies.some(e=>
          before.combat.enemies.some(old=>old.id===e.id && old.hp>0 && e.hp<old.hp)) :
          getTotalEnemyHp(before)>getTotalEnemyHp(after);
        if (blocked) playBlock(broken,true);
        if (enemy?.throwCue) {
          // Use the same light impact bank across schools. A fully stopped
          // throw already sounded its block, and a fall keeps its own accent.
          if (dealtHp) {
            var lethal=enemyFell(before,after),gain=lethal?1:.8;
            pushDebug('sfx:potion_contact',{source:enemy.throwCue,cue:'player_echo',lethal:lethal,gain:gain});
            playExternalSfx('player_echo',0,{gain:gain});
          }
        } else if (dealtHp||(!blocked&&enemy?.cardTemplate&&['powder','needle'].includes(playerSoundMaterial(after,enemy.cardTemplate)) &&
            (!window.KGAME_PRODUCT_MODE || hasNewDebuff(before,after)))) {
          playPlayerContact(before,after,enemy);
        }
      }
      if(type==='enemy_status'&&getTotalEnemyHp(before)>getTotalEnemyHp(after))playExternalSfx('status_fester',0,{gain:.35});
      if (enemyFell(before,after)) playKillAccent(true,type!=='player_hit'||enemy?.derived);
      if (!enemy?.deferOutcome) outcome();
    },
    handleUserGesture: function () {
      return resumeContext();
    },
    setEnabled: function (enabled) {
      runtime.enabled = !!enabled;
      pushDebug("audio:enabled", { value: runtime.enabled });
      if (!runtime.enabled) {
        stopAllActiveSfx();
      }
      ensureMusic();
      ensureAmbience();
    },
    setPaused: function (paused, options) {
      // Reading freezes game actions while the current score keeps its place.
      // Lifecycle pauses still silence the game through the default call.
      musicPaused = !!paused && !(options && options.keepMusic);
      if (paused) stopCombatSfx();
      ensureMusic();
      ensureAmbience();
    },
    applySettings: function (settings) {
      var volume = Number(settings && settings.volume);

      if (!isFinite(volume)) {
        return getDebugState();
      }

      runtime.masterVolumeValue = Math.max(0, Math.min(1, volume));
      function channelVolume(key) {
        var value = settings && settings[key] !== null ? Number(settings[key]) : NaN;
        return Math.max(0, Math.min(1, isFinite(value) ? value : 1));
      }
      runtime.musicVolumeValue = channelVolume('musicVolume');
      runtime.sfxVolumeValue = channelVolume('sfxVolume');
      runtime.ambienceVolumeValue = channelVolume('ambienceVolume');
      if (runtime.masterGain) {
        runtime.masterGain.gain.value = runtime.masterVolumeValue;
      }
      applyCurrentMusicLevel();
      ensureMusic();
      if (runtime.sfxGain) runtime.sfxGain.gain.value = BUS_GAIN.sfx * runtime.sfxVolumeValue;
      Object.keys(activeSfxByKey).forEach(applyActiveSfxVolume);
      if (getBusVolume('sfx') <= 0) stopAllActiveSfx();
      ambienceVoices.forEach(ambienceLevel);
      ensureAmbience();
      pushDebug("audio:volume", { value: runtime.masterVolumeValue });
      return getDebugState();
    },
    syncState: syncState,
    // A delayed combat download can finish under the victory gong. Supersede
    // that request only. A playing deck fades at the normal scene handoff.
    finishCombatMusic: function (score) {
      if ((desiredMusicKey === 'combat' || desiredMusicKey === 'nemesis') &&
          musicPlayer && !musicPlayer.playingSelection()) setDesiredMusicKey('reward', score);
    },
    getDebugState: getDebugState,
    sampleMusicSignal: function () {
      if (!runtime.musicAnalyser) return { peak: 0, rms: 0 };
      var data = new Float32Array(runtime.musicAnalyser.fftSize), peak = 0, power = 0;
      runtime.musicAnalyser.getFloatTimeDomainData(data);
      for (var i = 0; i < data.length; i++) { peak = Math.max(peak, Math.abs(data[i])); power += data[i] * data[i]; }
      return { peak: peak, rms: Math.sqrt(power / data.length) };
    },
    debugUnlock: function () {
      runtime.unlocked = true;
      var ctx = getContext();
      if (ctx && ctx.state === 'suspended') ctx.resume();
      ensureMusic();
      ensureAmbience();
      pushDebug("audio:debug_unlock");
      return getDebugState();
    }
  };
  document.addEventListener('visibilitychange', function () {
    pageSuspended = document.hidden;
    if (pageSuspended) stopCombatSfx();
    else if (window.KGAME_PRODUCT_MODE) startTitle();
    ensureMusic(); ensureAmbience();
  });

  // Reference pages use DOM controls. Only a completed activation earns a
  // click cue, and a semantic cue from the target handler takes precedence.
  // Capture the serial before that handler so one click never sounds twice.
  var buttonActivations = new WeakMap();
  function buttonCue(button) {
    if (button.dataset.audioCue) return button.dataset.audioCue;
    var label=button.getAttribute('aria-label')||button.textContent||'',action=button.dataset.referenceAction||'';
    if (action.startsWith('route-')) return 'none'; // The atlas knows whether this press previews or leaves.
    if (window.KGAME_PRODUCT_MODE && (button.closest('.era-film') || label==='见闻录')) return 'none';
    if (window.KGAME_PRODUCT_MODE && button.matches('.notice-link,.reference-card-tile')) return 'page';
    if (window.KGAME_PRODUCT_MODE && /^(shop|upgrade)-/.test(action)) return /^shop-(?:[789]|1[012])$/.test(action)?'stamp':'lift';
    if (window.KGAME_PRODUCT_MODE && /^旧物 · 药囊 /.test(label)) return 'page';
    if (/返回|关闭|收起|再想想|本次不收|跳过|取消/.test(label)) return 'return';
    if (/上一页|下一页|前一页|后一页|前一叠|后一叠|前一段|后一段|回到当前位置|归位/.test(label)) return 'page';
    if (/^(?:choice|shop|upgrade)-/.test(action)||button.dataset.style||/温酒裹伤|残灯练招/.test(label)) return 'select';
    if (button.id==='open-pause'||button.matches('.entry-loadout,.reference-card-tile')||/设置|鸣谢|翻看|查看|细读|牌堆|余势与主招|初入江湖|教学/.test(label)||/^(牌组|旧物|药囊|宿敌)$/.test(label.trim())) return 'open';
    if (/确认|收下|启程|前往|入城|踏入九城|再续前路|开始行程|继续|我来挑选|试着出招|带走|领取|成交|就此疗伤/.test(label)) return 'confirm';
    return 'press';
  }
  document.addEventListener('click', function (event) {
    if (!window.KGAME_STORAGE_NAMESPACE) return;
    var button = event.target.closest && event.target.closest('button');
    if (!button || button.disabled || button.getAttribute('aria-disabled')==='true') return;
    if(document.querySelector('#busy')?.hidden===false&&!button.closest('dialog[open]'))return;
    var cue = buttonCue(button);
    if (cue === 'none') return;
    G.audio.handleUserGesture();
    buttonActivations.set(event, {serial:completedCueSerial,cue:cue});
  }, true);
  document.addEventListener('click', function (event) {
    var activation = buttonActivations.get(event);
    if (activation && activation.serial === completedCueSerial) G.audio.playUiCue(activation.cue);
  });
  document.addEventListener('change',function(event){
    if(window.KGAME_STORAGE_NAMESPACE&&event.target.matches('input[type="range"],input[type="checkbox"],input[type="radio"],select')&&!event.target.disabled){G.audio.handleUserGesture();G.audio.playUiCue('toggle');}
  });
  if (G.adoptedCombatSounds) setCombatSoundProfile(G.adoptedCombatSounds);
})();

