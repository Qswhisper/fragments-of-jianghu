/* Two native media decks. The base score is embedded for direct file:// pages. */
(function () {
  'use strict';
  window.G = window.G || {};
  G.createMusicPlayer = function (options) {
    var decks = [], active = null, desired = null, transitioning = false;
    var stopped = true, serial = 0, finishTimer = 0, lastSave = 0;
    var unavailable = new Set(), firstTitle = !!options.titleStart, blocked = false;
    var positions = {}, storageKey = 'kgame-music-v1:' + location.pathname;
    try { positions = JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; } catch (_) {}
    function trackFor(asset, loop) {
      if (firstTitle && !loop && desired?.key === 'title' && asset.track === 'journey') return asset.track;
      if (unavailable.has(asset.track) && asset.fallbackTrack) return asset.fallbackTrack;
      if (!asset.alternateTrack || unavailable.has(asset.alternateTrack)) return asset.track;
      var alternatePlaying = positions[asset.track + ':playlist'] === asset.alternateTrack;
      if (loop) return alternatePlaying ? asset.track : asset.alternateTrack;
      return alternatePlaying ? asset.alternateTrack : asset.track;
    }
    function matches(deck, request) {
      return deck?.track === trackFor(request.asset) && deck.asset?.entry === request.asset.entry;
    }
    function edges(deck, track=deck.track) {
      var window = options.loopEdges?.(track);
      return { start:window?.start || 0, end:Math.min(deck.media.duration, window?.end ?? Infinity) };
    }
    function bookmark(deck) {
      if (!deck || !deck.track || !Number.isFinite(deck.media.currentTime)) return;
      positions[deck.track] = deck.media.ended ? 0 : deck.media.currentTime;
      if (deck.asset?.entry) positions[deck.track + ':entry'] = deck.asset.entry;
      try { localStorage.setItem(storageKey, JSON.stringify(positions)); } catch (_) {}
    }
    function ramp(deck, value, seconds) {
      var ctx = options.context(), param = deck.gain.gain;
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(ctx.currentTime);
      else { var current = param.value; param.cancelScheduledValues(ctx.currentTime); param.setValueAtTime(current, ctx.currentTime); }
      param.linearRampToValueAtTime(value, ctx.currentTime + seconds);
    }
    function pool() {
      if (decks.length) return;
      var ctx = options.context();
      for (var i = 0; i < 2; i++) {
        var media = new Audio();
        media.preload = 'auto'; media.playbackRate = 1;
        var source = ctx.createMediaElementSource(media), gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain); gain.connect(options.parent());
        var deck = { media: media, gain: gain, track: null, key: null, asset: null };
        media.addEventListener('timeupdate', function (event) {
          var playing = event.currentTarget;
          if (!stopped && active?.media === playing && !playing.paused)
            options.phrase?.(active.track, playing.currentTime);
        });
        decks.push(deck);
        media.addEventListener('error', function () { options.debug('audio:asset_music_error'); });
      }
    }
    async function load(deck, track) {
      var embedded = G.musicLibrary?.[track]?.dataUrl, local = embedded ? null : options.source?.(track);
      if (!embedded && !local) throw new Error('Music data unavailable: ' + track);
      if (deck.loading && deck.loadingTrack === track) return deck.loading;
      if (deck.track === track && deck.media.readyState >= 1) return;
      deck.cancelLoad?.(new Error('Music load superseded'));
      deck.media.pause(); deck.gain.gain.value = 0; deck.track = null;
      if (deck.blobUrl) URL.revokeObjectURL(deck.blobUrl);
      deck.blobUrl = null;
      deck.bytes = null;
      var controller = local ? new AbortController() : null;
      deck.loadingTrack = track;
      deck.loading = new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { fail(new Error('Music load timeout')); }, 10000);
        function clean() {
          clearTimeout(timer); deck.cancelLoad = null;
          deck.media.removeEventListener('loadedmetadata', ready);
          deck.media.removeEventListener('error', decodeError);
        }
        function ready() { clean(); deck.track = track; resolve(); }
        function fail(error) { clean(); controller?.abort(); reject(error); }
        function decodeError() { fail(new Error('Music decode failed')); }
        function open(source) {
          deck.media.addEventListener('loadedmetadata', ready);
          deck.media.addEventListener('error', decodeError);
          deck.media.src = source; deck.media.load();
        }
        deck.cancelLoad = fail;
        // The second deck often loops the same track. Reuse the immutable OGG
        // but give each player its own URL, seek position and lifetime.
        var other = decks.find(function (d) { return d !== deck && d.track === track && d.bytes; });
        function openBytes(bytes) {
          deck.bytes = bytes;
          deck.blobUrl = URL.createObjectURL(bytes);
          open(deck.blobUrl);
        }
        if (embedded) open(embedded);
        else if (other) openBytes(other.bytes);
        else {
          // Local hosts can serve the whole OGG without supporting media range requests.
          fetch(local, { signal: controller.signal }).then(function (response) {
            if (!response.ok) throw new Error('Music file unavailable: ' + response.status);
            return response.blob();
          }).then(function (bytes) {
            if (controller.signal.aborted) return;
            openBytes(bytes);
          }).catch(function (error) { if (!controller.signal.aborted) fail(error); });
        }
      });
      var pending = deck.loading;
      try { await pending; } finally { if (deck.loading === pending) { deck.loading = null; deck.loadingTrack = null; } }
    }
    function warmLoop() {
      if (stopped || !desired?.asset.entry || !active || !matches(active,desired)) return;
      var track = trackFor(desired.asset,true);
      var standby = decks.find(function (deck) { return deck !== active; });
      load(standby,track).catch(function () { /* The requested transition retries and handles fallback. */ });
    }
    async function reconcile(loop) {
      if (stopped || transitioning || !desired) return;
      pool();
      var request = desired, asset = request.asset, track = trackFor(asset, loop);
      if (!loop && active && matches(active, request)) {
        var resumed = active, resumeToken = serial;
        resumed.requestToken = resumeToken;
        active.key = request.key; active.asset = asset;
        // suspend() zeros the native media volume as well as the gain. Restore
        // both on the same deck, retaining its currentTime through inspections.
        active.media.volume = options.audible() ? 1 : 0;
        if (active.media.ended) active.media.currentTime = edges(active).start;
        if (active.media.paused) {
          active.gain.gain.value = 0;
          try { await active.media.play(); blocked = false; } catch (_) { blocked = true; options.debug('audio:asset_music_blocked'); return; }
        }
        if (stopped || resumeToken !== serial) {
          if (resumed.requestToken === resumeToken) resumed.media.pause();
          return;
        }
        ramp(active, asset.volume, .35); options.changed(active.media); warmLoop(); return;
      }
      transitioning = true;
      var token = ++serial, outgoing = active;
      var incoming = decks.find(function (deck) { return deck !== outgoing; });
      incoming.requestToken = token;
      var loaded = false;
      function stillWanted() { return trackFor(desired.asset, loop) === track && desired.asset.entry === asset.entry; }
      try {
        await load(incoming, track);
        loaded = true;
        if (token !== serial || stopped) return;
        if (!stillWanted()) { transitioning = false; reconcile(false); return; }
        var sameEntry = !asset.entry || positions[track + ':entry'] === asset.entry;
        var boundary = edges(incoming,track);
        var position = loop || !sameEntry ? boundary.start : Number(positions[track]) || boundary.start;
        var opening = firstTitle && request.key === 'title' && track === 'journey';
        if (opening) position = options.titleStart;
        incoming.media.currentTime = Math.max(boundary.start, Math.min(position, boundary.end - 3.1));
        incoming.media.playbackRate = 1; incoming.media.volume = options.audible() ? 1 : 0;
        incoming.gain.gain.cancelScheduledValues(options.context().currentTime);
        incoming.gain.gain.value = 0;
        await incoming.media.play();
        if (token !== serial || stopped) {
          // A cancelled play promise must not pause a deck reused by a newer request.
          if (incoming.requestToken === token) incoming.media.pause();
          return;
        }
        if (!stillWanted()) { incoming.media.pause(); transitioning = false; reconcile(false); return; }
        request = desired; asset = request.asset;
        incoming.key = request.key; incoming.asset = asset;
        if (asset.alternateTrack) {
          positions[asset.track + ':playlist'] = track;
          if (loop && outgoing.track !== track) positions[outgoing.track] = 0;
        }
        bookmark(incoming);
        firstTitle = false; blocked = false;
        active = incoming; options.changed(incoming.media);
        options.phrase?.(track,incoming.media.currentTime);
        var fade = loop ? 3 : opening ? .32 : .7;
        ramp(incoming, asset.volume, fade);
        if (outgoing) ramp(outgoing, 0, fade);
        options.debug(loop ? 'music:loop_crossfade' : 'music:transition', { track: track, key: request.key, seconds: fade });
        finishTimer = setTimeout(function () {
          finishTimer = 0;
          if (token !== serial) return;
          if (outgoing) {
            if (!loop && outgoing.track !== active.track) bookmark(outgoing);
            outgoing.media.pause(); outgoing.gain.gain.value = 0;
          }
          transitioning = false;
          if (!stopped && desired && (!matches(active, desired) || desired.key !== active.key)) reconcile(false);
          else warmLoop();
        }, fade * 1000);
      } catch (error) {
        if (token === serial) {
          transitioning = false;
          incoming.media.pause();
          options.debug('audio:asset_music_blocked', { message: error.message, track: track });
          if (!loaded && options.source?.(track) && !unavailable.has(track)) {
            unavailable.add(track);
            if (trackFor(desired.asset,loop) !== track) reconcile(loop && matches(outgoing, desired));
            else blocked = true;
          } else if (!stillWanted()) reconcile(false);
          else blocked = true;
        }
      }
    }
    function suspend() {
      if (stopped) return;
      stopped = true; serial++;
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = 0; transitioning = false;
      decks.forEach(function (deck) { if (deck !== active && !deck.media.paused) bookmark(deck); });
      bookmark(active);
      decks.forEach(function (deck) {
        deck.media.pause(); deck.media.volume = 0;
        deck.gain.gain.cancelScheduledValues(options.context().currentTime); deck.gain.gain.value = 0;
      });
    }
    setInterval(function () {
      if (stopped || !active) return;
      if (Date.now() - lastSave > 5000) { bookmark(active); lastSave = Date.now(); }
      if (!transitioning && desired && matches(active, desired) &&
          Number.isFinite(active.media.duration) && active.media.currentTime >= edges(active).end - 3) reconcile(true);
    }, 50);
    window.addEventListener('pagehide', function () { bookmark(active); suspend(); });
    return {
      select: function (key, asset) { desired = { key: key, asset: asset }; stopped = false; reconcile(false); },
      playingSelection: function () { return !!(active && desired && matches(active, desired) && !active.media.paused); },
      retry: function () { if (blocked && !stopped && !transitioning) { blocked = false; reconcile(false); } },
      suspend: suspend,
      setAudible: function (audible) { decks.forEach(function (deck) { deck.media.volume = audible ? 1 : 0; }); },
      debug: function () { return {
        track: active ? active.track : null, key: active ? active.key : null,
        time: active ? active.media.currentTime : 0, duration: active ? active.media.duration : null,
        paused: !active || active.media.paused, transitioning: transitioning,
        playbackRate: active ? active.media.playbackRate : 1,
        decks: decks.map(function (deck) { return { track: deck.track, time: deck.media.currentTime,
          paused: deck.media.paused, volume: deck.media.volume, gain: deck.gain.gain.value,
          readyState: deck.media.readyState, error: deck.media.error ? deck.media.error.code : null }; }),
        positions: Object.assign({}, positions)
      }; }
    };
  };
})();
