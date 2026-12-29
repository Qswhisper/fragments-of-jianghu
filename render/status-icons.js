 



(function () {
  'use strict';
  const A = G.render.assets, root = 'assets/ui/status-20261129/';
  const ICONS = {Strength: 'strength', TemporaryStrength: 'strength', Dexterity: 'dexterity', Weak: 'weak', Vulnerable: 'vulnerable', Frail: 'frail', Poison: 'poison',
    Plating: 'plating', Thorns: 'thorns', Artifact: 'artifact', Ritual: 'ritual', Vigor: 'vigor', Focus: 'focus', Constrict: 'constrict',
    Slow: 'slow', Tangled: 'tangled', Shrink: 'shrink', Minion: 'minion', Illusion: 'illusion', Slippery: 'slippery', Ravenous: 'ravenous', Skittish: 'skittish',
    Suck: 'suck', Infested: 'infested', Territorial: 'territorial', Shriek: 'shriek', Stunned: 'stunned', NoBlock: 'noblock', Strangle: 'strangle',
    Intangible: 'intangible', Regen: 'regen', Buffer: 'buffer', Barricade: 'barricade', HardenedShell: 'hardened', HardToKill: 'hardtokill', Enrage: 'enrage', Thievery: 'thievery'};
  // The round tokens keep a square, upright panel for the engraved character, so player techniques use the bronze one too.
  const TOKENS = {buff: 'token-buff', debuff: 'token-debuff', power: 'token-buff'};
  const file = name => root + name + '.png';
  const requested = new Map();
  function image(name) {
    const entry = A.getImageEntry(file(name));
    requested.set(name, entry);
    return entry;
  }
  if(!window.KGAME_PRODUCT_MODE)[...Object.values(ICONS), ...Object.values(TOKENS)].forEach(image);
  const serif = () => G.render.ui.getBodyFontFamily();
  // Cached HUD layers include this, so a layer painted before the icons decoded is repainted once they are ready.
  // A cache lookup must never start a download for a status nobody has.
  function stamp() { let n = 0; for (const entry of requested.values()) if (entry.loaded) n++; return n; }

  function layout(list, x, y, {size = 24, gap = 3, width = 200, rows = 1, align = 'left'} = {}) {
    const step = size + gap, perRow = Math.max(1, Math.floor((width + gap) / step)), room = perRow * rows;
    const fits = list.length <= room, shown = fits ? list : list.slice(0, room - 1);
    const count = shown.length + (fits ? 0 : 1), used = Math.min(perRow, count) * step - gap;
    const start = align === 'right' ? x + width - used : x;
    const cell = i => ({x: start + (i % perRow) * step, y: y + Math.floor(i / perRow) * step, width: size, height: size});
    return {boxes: shown.map((status, i) => ({...cell(i), status})), more: fits ? null : {...cell(shown.length), statuses: list.slice(shown.length)}};
  }

  // Bronze: a dark cut with a lit lower edge. Iron: a pale inlay with a dark shadow, so it reads on the dark metal.
  function engrave(ctx, glyph, b, kind) {
    const size = Math.round(b.width * .56), iron = kind === 'debuff';
    ctx.save(); ctx.font = '900 ' + size + 'px ' + serif(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2 + b.height * .03;
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.6, size * .14);
    ctx.strokeStyle = iron ? 'rgba(8,5,3,.85)' : 'rgba(250,232,190,.72)'; ctx.strokeText(glyph, cx, cy);
    ctx.fillStyle = iron ? '#f0e2c6' : '#1f140a'; ctx.fillText(glyph, cx, cy);
    ctx.restore();
  }
  function count(ctx, value, b, negative) {
    const text = String(value), size = Math.max(10, Math.round(b.width * .5));
    ctx.save(); ctx.font = '800 ' + size + 'px ' + serif(); ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    const x = b.x + b.width + size * .16, y = b.y + b.height + size * .12;
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.4, size * .26); ctx.strokeStyle = '#120c08'; ctx.strokeText(text, x, y);
    ctx.fillStyle = negative ? '#f09a86' : '#f4e7cc'; ctx.fillText(text, x, y); ctx.restore();
  }
  function icon(ctx, s, b) {
    const name = ICONS[s.id], art = name && image(name);
    ctx.save();
    // A soft contact shadow keeps the object sitting on the plate instead of floating.
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(b.x + b.width / 2, b.y + b.height * .9, b.width * .38, b.height * .1, 0, 0, Math.PI * 2); ctx.fill();
    if (art?.loaded) ctx.drawImage(art.image, b.x, b.y, b.width, b.height);
    else {
      const kind = s.kind || 'buff', token = image(TOKENS[kind] || TOKENS.buff);
      if (token.loaded) ctx.drawImage(token.image, b.x, b.y, b.width, b.height);
      else { ctx.fillStyle = kind === 'debuff' ? '#3a2a24' : '#4a3a24'; ctx.strokeStyle = '#a58a5c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(b.x + b.width / 2, b.y + b.height / 2, b.width * .42, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      engrave(ctx, String(s.label || '?').slice(0, 1), b, kind);
    }
    if (!s.single) count(ctx, s.value, b, s.value < 0);
    ctx.restore();
  }
  function moreChip(ctx, b) {
    const token = image('token-power');
    ctx.save();
    if (token.loaded) { ctx.globalAlpha = .9; ctx.drawImage(token.image, b.x, b.y, b.width, b.height); ctx.globalAlpha = 1; }
    ctx.font = '800 ' + Math.round(b.width * .42) + 'px ' + serif(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = '#120c08'; ctx.strokeText('+' + b.statuses.length, b.x + b.width / 2, b.y + b.height * .55);
    ctx.fillStyle = '#f0e2c4'; ctx.fillText('+' + b.statuses.length, b.x + b.width / 2, b.y + b.height * .55); ctx.restore();
  }
  function paint(ctx, list, x, y, options) {
    const L = layout(list || [], x, y, options);
    for (const b of L.boxes) icon(ctx, b.status, b);
    if (L.more) moreChip(ctx, L.more);
    return L;
  }

  // Hit areas are registered every frame by the draw wrappers (the paint itself may come from a cached layer).
  const registry = new Map();
  function register(owner, list, x, y, options, transform) {
    const L = layout(list || [], x, y, options), map = b => transform ? {...b, x: transform.x + b.x * transform.scale, y: transform.y + b.y * transform.scale, width: b.width * transform.scale, height: b.height * transform.scale} : b;
    registry.set(owner, {at: performance.now(), boxes: L.boxes.map(b => ({...map(b), statuses: [b.status]})).concat(L.more ? [{...map(L.more), statuses: L.more.statuses}] : [])});
  }
  function find(p) {
    const now = performance.now();
    for (const [owner, entry] of registry) {
      if (now - entry.at > 400) { registry.delete(owner); continue; }
      const hit = entry.boxes.find(b => p.x >= b.x - 2 && p.x <= b.x + b.width + 2 && p.y >= b.y - 2 && p.y <= b.y + b.height + 2);
      if (hit) return hit;
    }
    return null;
  }

  // Meaning panel: the same dark slip and bronze rule as the belt's tooltip.
  const shell = document.getElementById('game-shell'), canvas = document.getElementById('game-canvas');
  const tip = document.createElement('div'); tip.id = 'combat-status-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); shell.append(tip);
  let tipFor = null;
  function show(hit) {
    if (tipFor === hit.statuses) return;
    tipFor = hit.statuses; tip.replaceChildren();
    for (const s of hit.statuses) {
      const head = document.createElement('strong'); head.textContent = s.label + (s.single ? '' : ' ' + s.value); tip.append(head);
      if (s.detail) { const p = document.createElement('p'); p.textContent = s.detail; tip.append(p); }
    }
    tip.hidden = false;
    const frame = shell.getBoundingClientRect(), view = canvas.getBoundingClientRect(), scale = view.width / 1280;
    const left = view.left - frame.left + hit.x * scale, top = view.top - frame.top + hit.y * scale, bottom = top + hit.height * scale;
    const width = tip.offsetWidth, height = tip.offsetHeight;
    const x = Math.max(4, Math.min(frame.width - width - 4, left + hit.width * scale / 2 - width / 2));
    const y = bottom + 6 + height < frame.height - 4 ? bottom + 6 : Math.max(4, top - height - 6);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hide() { tip.hidden = true; tipFor = null; }
  const point = e => { const r = canvas.getBoundingClientRect(); return {x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 720 / r.height}; };
  const active = () => G.main?.getSceneName?.() === 'combat' && !document.querySelector('dialog[open]');
  let holdTimer = 0, held = false;
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    if (!active() || e.buttons) { hide(); return; }
    const hit = find(point(e)); if (hit) show(hit); else hide();
  });
  canvas.addEventListener('pointerleave', () => { if (!held) hide(); });
  canvas.addEventListener('pointerdown', e => {
    clearTimeout(holdTimer); held = false;
    if (e.pointerType === 'mouse') { hide(); return; }
    if (!active()) return;
    const hit = find(point(e)); if (!hit) return;
    holdTimer = setTimeout(() => { held = true; show(hit); }, 380);
  });
  const release = () => { clearTimeout(holdTimer); holdTimer = 0; if (held) setTimeout(hide, 900); };
  ['pointerup', 'pointercancel'].forEach(type => canvas.addEventListener(type, release));
  window.addEventListener('blur', () => { clearTimeout(holdTimer); held = false; hide(); });
  // The app asks once per release whether this press was a hold on a status (then it is not a tap on the enemy).
  function consume() { if (!held) return false; held = false; return true; }

  const debug = () => [...registry].filter(([, e]) => performance.now() - e.at <= 400).map(([owner, e]) => ({owner, boxes: e.boxes.map(b => ({x: b.x, y: b.y, width: b.width, height: b.height, labels: b.statuses.map(s => s.label + (s.single ? '' : ' ' + s.value))}))}));
  G.render.statusIcons = {paint, register, layout, find, stamp, consume, hide, debug, icons: ICONS};
})();
