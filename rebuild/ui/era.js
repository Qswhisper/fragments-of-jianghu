/* 1911 presentation.
   Dates on the act openings and act-closing pages, the situation map on the act openings, the day's
   newspaper at rest sites and on two act-closing pages, the epilogue after delivery, the pursuit
   chief showing himself on passage pages 2, 3 and 5, the 人情簿 in the pause menu and the 见闻录 page.
   Display only: it reads the view and its own copy; it never sends an action or touches the save. The
   见闻录 is kept by the cross-run store window.KGameSights, which this file only calls. */
window.KGameEra = (() => {
  let copy = null;
  const ready = fetch('/rebuild/ui/era-copy.json').then(r => { if (!r.ok) throw Error('era copy ' + r.status); return r.json(); })
    .then(j => {
      copy = j;
      [...Object.values(j.map.arts), j.heads?.street].filter(Boolean).forEach(p => G.render?.assets?.getImageEntry(p));
      [...new Set(Object.values(j.epilogue.arts)), 'assets/era-1911/era-paper.jpg', j.ledger?.art, j.sights?.cover].filter(Boolean).forEach(p => { const i = new Image(); i.src = '/' + p; });
    })
    .catch(e => console.warn('KGameEra', e));
  const node = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const pct = (v, of) => (v / of * 100) + '%';

  // ---------- dates ----------
  const MONTHS = {'九月': 9, '十月': 10, '十一月': 11, '十二月': 12};
  const DAY = d => { const head = {'初': 0, '十': 10, '二': 20, '廿': 20, '三': 30}, digit = '一二三四五六七八九'; if (d === '初十') return 10; if (d === '二十') return 20; if (d === '三十') return 30; return head[d[0]] + digit.indexOf(d[1]) + 1; };
  function dayValue(text) { const m = text.match(/^(十二月|十一月|十月|九月)(.+)$/); return m ? MONTHS[m[1]] * 100 + DAY(m[2]) : 0; }
  const dateLine = era => era?.date ? era.date + (era.place ? '　' + era.place : '') : '';

  function intro(view) {
    const c = view?.continuity; if (!copy || !c) return {};
    const d = copy.intro[view.act]; if (!d) return {};
    const retry = view.act === 1 && c.retryAct && !c.replay;
    return {art: copy.map.arts[view.act] || copy.map.arts[1], era: {kind: 'intro', act: view.act, date: retry ? '' : d.date, place: retry ? '' : d.place, seed: String(view.seed ?? '')}};
  }
  function passage(view, id, words) {
    const c = view?.continuity; if (!copy || !c) return {};
    const d = copy.passage[id]; if (!d) return {};
    if (id === 1 && (c.retryAct || c.replay)) return {};
    return {era: {kind: 'passage', act: view.act, id, date: d.date, place: d.place, paper: d.paper || null}, ...chiefPassage(view, id, words)};
  }

  // ---------- the pursuit chief on passage pages 2, 3 and 5 (batch 2) ----------
  // Who is in office and the style noted in the last recorded fight come from the run's own pursuit
  // records (continuity.generation and continuity.history); this only picks lines, it changes nothing.
  const STYLES = ['Attack', 'Skill', 'Power'];
  const chief = (words, c) => { const n = words?.ui?.successorNames || []; return n.length ? n[(c.generation || 0) % n.length] : ''; };
  const noted = c => [...(c.history || [])].reverse().find(e => e.lastCard && STYLES.includes(e.memory))?.memory || 'none';
  function chiefPassage(view, id, words) {
    const h = copy.heads, c = view.continuity, gen = c.generation || 0, name = chief(words, c);
    const base = words?.passages?.[id - 1]?.body; if (!h || !name || !base) return {};
    const fill = t => t.replaceAll('{头目}', name).replace('{路数}', h.style[noted(c)])
      .replace('{一路}', gen ? h.route.many.replace('{数}', h.numbers[gen + 1] || '好几') : h.route.one);
    // Pages 2 and 3 are whole texts here, sized for the reading box at 915x412; page 5 is read a paragraph
    // at a time, so the chief's paragraph goes between its two.
    if (id === 2) return gen ? {body: fill(h.p2.successor) + '\n' + h.p2.crowd} : {body: fill(h.p2.first) + '\n' + h.p2.sighting, art: h.street};
    if (id === 3) return {body: h.p3.lead + '\n' + fill(gen ? h.p3.successor : h.p3.first)};
    if (id === 5) { const [first, second] = base.split('\n'); return {body: first + '\n' + fill(h.p5) + '\n' + second}; }
    return {};
  }
  const origin = name => copy?.heads?.origins?.[name] || '';

  // ---------- the situation map ----------
  // Seals, names, route and notes are printed into each act's opening art (compose_map.py); the page only
  // carries a description of it for screen readers.
  function mapDescription(act) {
    const m = copy.map, state = m.acts[act] || m.acts[1];
    return m.title + '：' + m.legend.replace('：', '为') + '，' + state.count.replace('　', '，');
  }

  // ---------- canvas pages: date line, map description, newspaper button ----------
  function decorate() {
    const opening = G.render?.journeyOpening; if (!opening || opening.eraDecorated) return;
    const base = opening.renderPassage;
    opening.renderPassage = function (s, ctx) {
      base.call(this, s, ctx);
      const era = s?.referencePassage?.era, ui = document.getElementById('entry-ui');
      if (!era || !copy || ui.hidden || !ui.classList.contains('cinematic-passage') || ui.querySelector('.era-mark')) return;
      const mark = node('i', null, 'era-mark'); mark.hidden = true; ui.append(mark);
      if (era.date) sightOf(era.kind, era.kind === 'intro' ? era.act : era.id);
      const L0 = opening.passageLayout();
      if (era.date) { const d = node('div', dateLine(era), 'era-date'); Object.assign(d.style, {left: pct(L0.heading.x + 2, 1280), top: pct(L0.heading.y - 30, 720), width: pct(L0.heading.width, 1280), height: pct(26, 720)}); ui.append(d); }
      if (era.kind === 'intro') ui.append(node('span', mapDescription(era.act), 'era-sr'));
      if (era.paper && copy.papers[era.paper]) {
        // A role=button span keeps the page's single <button> (the way on) unique for the existing tests and hooks.
        const L = opening.passageLayout(), paper = copy.papers[era.paper], b = node('span', copy.paperButton, 'era-paper-open');
        b.setAttribute('role', 'button'); b.tabIndex = 0; b.title = paper.masthead + '　' + paper.date; b.setAttribute('aria-label', copy.paperButton + '：' + paper.masthead);
        b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPaper(era.paper); } };
        Object.assign(b.style, {left: pct(L.heading.x + L.heading.width - 118, 1280), top: pct(L.heading.y + 12, 720), width: pct(118, 1280), height: pct(46, 720)});
        b.onclick = () => openPaper(era.paper);
        ui.classList.add('era-has-paper'); ui.append(b);
      } else ui.classList.remove('era-has-paper');
    };
    opening.eraDecorated = true;
  }

  // ---------- the newspaper ----------
  let paperDialog = null;
  function openPaper(id) {
    const paper = copy?.papers[id]; if (!paper) return;
    sightOf('paper', id);
    paperDialog?.remove();
    const d = node('dialog', null, 'era-paper'); d.id = 'era-paper'; d.setAttribute('aria-label', paper.masthead);
    const sheet = node('div', null, 'era-paper-sheet'), columns = node('div', null, 'era-paper-columns');
    const head = node('header', null, 'era-paper-masthead');
    head.append(node('h2', paper.masthead), node('p', paper.date, 'era-paper-date'));
    if (paper.western) head.append(node('p', paper.western, 'era-paper-western'));
    if (paper.place) head.append(node('p', paper.place, 'era-paper-place'));
    columns.append(head);
    paper.items.forEach(item => { const a = node('article'); a.append(node('h3', item.title), node('p', item.body)); columns.append(a); });
    sheet.append(columns);
    const close = node('button', copy.paperClose, 'era-paper-close'); close.type = 'button'; close.onclick = () => d.close();
    d.append(sheet, close);
    // Focus the sheet itself rather than the button, so the paper opens without a focus box on "放下报纸";
    // Enter, Space or Escape puts it down.
    d.tabIndex = -1;
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key) && !e.target.closest?.('button')) { e.preventDefault(); if (e.target === d) d.close(); } });
    d.addEventListener('close', () => { d.remove(); if (paperDialog === d) paperDialog = null; });
    document.querySelector('#game-shell').append(d); paperDialog = d;
    d.showModal(); d.focus({preventScroll: true});
    try { G.audio?.handleUserGesture?.(); G.audio?.playUiCue?.('open'); } catch {}
  }
  function restPaper(view) {
    if (!copy || !view?.continuity || !copy.papers[view.act]) return null;
    const id = String(view.act);
    return {label: copy.paperButton, box: {x: 962, y: 92, width: 120, height: 40}, open: () => openPaper(id)};
  }

  // ---------- the epilogue ----------
  // A deed's day comes from its act and the map row it happened on (batch 4): row 0 is the act's starting
  // place, row 16 its chief, and the act's days in epilogue.days are spread over those rows. Records keep the
  // run's global floor, so the act's first floor is worked out from where the run stands now (each act is 17
  // floors). Display only; the same days show in the 人情簿 and on the epilogue.
  const ROWS = 16;
  function rowBase(view, act) {
    const y = Number.isFinite(view.position?.y) ? Math.max(0, view.position.y) : view.phase === 'Complete' ? ROWS : 0;
    return (view.floor ?? 1) - y - (ROWS + 1) * ((view.act ?? 1) - act);
  }
  function dayAt(view, act, floor) {
    const days = copy.epilogue.days[act]; if (!days?.length) return '';
    const row = Math.max(0, Math.min(ROWS, floor - rowBase(view, act)));
    return days[Math.min(days.length - 1, Math.floor(row * days.length / ROWS))];
  }
  // The double timeline. `until` (a dayValue) cuts it at today for the 人情簿; the 人情簿 also takes the few
  // extra dated world items in copy.ledger.world (all from the three newspapers or the setting's checked dates).
  function rows(view, until = Infinity) {
    const e = copy.epilogue, c = view.continuity, all = new Map(), cut = until !== Infinity;
    const add = (date, side, text) => { const k = dayValue(date || ''); if (!text || !k || k > until) return; if (!all.has(k)) all.set(k, {date, world: [], mine: []}); all.get(k)[side].push(text); };
    e.world.forEach(([d, t]) => add(d, 'world', t));
    if (cut) (copy.ledger?.world || []).forEach(([d, t]) => add(d, 'world', t));
    add(e.mine.start[0], 'mine', e.mine.start[1]);
    // Deeds before the milestones: on an act's last day the road comes before the act's closing page.
    const deeds = [...(c.facts || []).map(f => ({act: f.act, floor: f.floor, text: e.deeds[f.chain + (f.helped ? '-help' : '-not')]})),
      ...(c.echoes || []).map(x => ({act: x.act, floor: x.floor, text: e.echoes[String(x.key).split(':')[2]]}))].filter(d => d.text);
    deeds.sort((a, b) => a.act - b.act || a.floor - b.floor).forEach(d => add(dayAt(view, d.act, d.floor), 'mine', d.text));
    for (const m of [1, 2, 3, 4, 5]) if (c.milestones?.includes(m)) add(e.mine['m' + m][0], 'mine', e.mine['m' + m][1]);
    if (!cut || c.milestones?.includes(5)) add(e.mine.flag[0], 'mine', e.mine.flag[1]);
    if (e.mine.peng) add(e.mine.peng[0], 'mine', e.mine.peng[1]);
    return [...all.entries()].sort((a, b) => a[0] - b[0]).map(([k, r]) => ({...r, month: Math.floor(k / 100)}));
  }
  function people(view) {
    const e = copy.epilogue, c = view.continuity, out = [];
    for (const chain of ['family', 'school', 'transport', 'informer']) {
      const f = (c.facts || []).find(f => f.chain === chain); if (!f) continue;
      const key = chain + (f.helped ? '-help' : '-not'), text = e.fates[key]; if (text) out.push({key, name: e.people[chain], text});
    }
    return out;
  }
  // ---------- film pages: the epilogue, the 人情簿 and the 见闻录 ----------
  // Film-style pages in the passage-page layout (story-stage.css): the picture fills the game frame and the
  // reading sits on its dark right side. Each page carries its heading (eyebrow, title, sub), its picture and
  // what render() puts in the reading box. A page with a `list` holds only what the box shows at this screen
  // size: fit() moves the rest onto continuation pages (the sub gains '（续）' unless cont is false), so the
  // player turns pages instead of scrolling. Measured with the dialog open, and again after a resize.
  // The dialog is laid over the game frame (#game-shell). With `closer`, a 合上 at the top right closes it.
  function film({id, label, mode, pages: given, render, words, closer = '', start = null, onShow = null}) {
    const d = node('dialog', null, 'era-epilogue era-film era-' + mode); d.id = id; d.setAttribute('aria-label', label);
    const art = node('img', null, 'era-epilogue-art'); art.alt = ''; art.decoding = 'async';
    const heading = node('header', null, 'era-epilogue-heading'), content = node('section', null, 'era-epilogue-content');
    const shade = node('div', null, 'era-epilogue-shade');
    // On screens that are not 16:9 a canvas under the frame paints the margins around it (hold(), below).
    const wide = node('img', null, 'era-film-wide'), paint = document.createElement('canvas'), mosaic = document.createElement('canvas');
    wide.hidden = true; wide.alt = ''; wide.setAttribute('aria-hidden', 'true');
    d.append(wide, art, shade, heading, content);
    if (closer) { const c = node('button', closer, 'era-close'); c.type = 'button'; c.onclick = () => d.close(); d.append(c); }
    const specs = given.map(p => ({...p}));
    let pages = specs.map(p => ({...p})), page = 0, resolve, raf = 0;
    const done = new Promise(r => resolve = r);
    const shell = document.querySelector('#game-shell');
    const frame = () => { const r = shell.getBoundingClientRect(); Object.assign(d.style, {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px'}); };
    const cue = name => { if (!closer) return; try { G.audio?.handleUserGesture?.(); G.audio?.playUiCue?.(name); } catch {} };
    const go = key => { const i = pages.findIndex(p => p.key === key); if (i >= 0) { page = i; show(); } };
    // `measuring` is fit() laying a page out to see what fits: only a page the player is shown counts as shown.
    function show(measuring = false) {
      const p = pages[page], picture = '/' + p.art;
      if (art.getAttribute('src') !== picture) art.src = picture;
      art.classList.toggle('era-art-desk', !!p.desk); // a desk picture (map, notebook) may move left on short screens
      const ahead = pages[page + 1]; if (!measuring && ahead && ahead.art !== p.art) new Image().src = '/' + ahead.art; // no dark flash on the next page
      d.dataset.page = p.kind;
      if (!measuring) onShow?.(p);
      heading.replaceChildren(node('span', p.eyebrow, 'era-eyebrow'), node('h2', p.title));
      if (p.sub) heading.append(node('span', p.sub, 'era-sub'));
      content.replaceChildren();
      const body = node('div', null, 'era-epilogue-body'); body.tabIndex = 0;
      render(p, body, go);
      content.append(body);
      const foot = node('footer'), last = page === pages.length - 1;
      const back = node('button', words.back, 'era-back'), next = node('button', last ? words.last || '' : words.next, 'era-next');
      back.type = next.type = 'button'; back.disabled = page === 0; next.hidden = last && !words.last;
      back.onclick = () => { if (page > 0) { page--; show(); } };
      next.onclick = () => { if (last) d.close(); else { page++; show(); } };
      foot.append(back, node('span', (page + 1) + ' / ' + pages.length, 'era-page'), next);
      foot.hidden = pages.length < 2 && !words.last;
      content.append(foot);
      if (d.open && !measuring) d.focus({preventScroll: true});
      if (!measuring) hold();
      return body;
    }
    // The margins around the frame on screens that are not 16:9, painted as the world backdrop continues a scene
    // (render/world-viewport.js, extend and shade): what the frame shows of the picture (object-fit: cover in its own
    // box, which a desk picture moves left on short screens) is mirrored at the frame's four edges, blurred by 22/1280
    // of the frame's width, at brightness .94 and saturation .88, and darkened towards the screen's edge (0 to .36);
    // over it lies the page's own shade, held at its edge values. Measured from layout, not from boxes, so the dialog's
    // arrival (a slight scale) does not skew it; painted again only when something it shows has changed.
    // Painted off screen and shown as a picture, not as a live canvas: in the Windows client (Electron 45) a canvas
    // painted in the frame a window resize lands in stayed off screen until something drew on it again.
    // A JPEG keeps no clear hole, and a hard edge in it would bleed: the painting runs on under the frame, and
    // a clip on the picture leaves the frame's own place open, as the canvas's cleared hole did. A clip's edges are
    // soft by about a screen pixel: its outer ring lies 8px beyond the picture, off screen, and the hole stops 2px
    // short of the frame's edges, under the art, so neither shows as a line. Two rings in one path, not a polygon
    // whose cut from ring to hole would show as a faint seam.
    let held = '', shown = '';
    const release = () => { if (shown) URL.revokeObjectURL(shown); shown = ''; };
    function hold() {
      const f = shell.getBoundingClientRect(), W = f.width, H = f.height, vw = innerWidth, vh = innerHeight;
      const L = f.left, T = f.top, R = vw - f.right, B = vh - f.bottom;
      if (!W || !H || Math.max(L, T, R, B) < .5) { if (held) { held = ''; wide.hidden = true; wide.removeAttribute('src'); release(); } return; }
      const box = getComputedStyle(art), ax = parseFloat(box.left) || 0, ay = parseFloat(box.top) || 0, aw = parseFloat(box.width) || W, ah = parseFloat(box.height) || H;
      const nw = art.naturalWidth, nh = art.naturalHeight, ready = art.complete && nw > 0, tint = getComputedStyle(shade).backgroundImage;
      const k = Math.min(2, devicePixelRatio || 1), key = [vw, vh, k, L, T, W, H, ready && art.getAttribute('src'), ax, ay, aw, ah, tint].join('|');
      if (key === held) return; held = key;
      const cw = Math.round(vw * k), ch = Math.round(vh * k), ground = getComputedStyle(d).backgroundColor;
      paint.width = cw; paint.height = ch;
      const g = paint.getContext('2d');
      g.fillStyle = ground; g.fillRect(0, 0, cw, ch);
      if (ready) {
        // The nine tiles are laid out first and blurred together, so the blur runs on across the frame's edges.
        const blur = 22 * W / 1280 * k, m = Math.ceil(blur * 3), s = Math.max(aw / nw, ah / nh);
        const dx = ax + (aw - nw * s) / 2, dy = ay + (ah - nh * s) / 2;
        mosaic.width = cw + 2 * m; mosaic.height = ch + 2 * m;
        const o = mosaic.getContext('2d');
        o.setTransform(k, 0, 0, k, L * k + m, T * k + m);
        for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
          o.save(); o.beginPath(); o.rect(i * W, j * H, W, H); o.clip();
          o.translate(i > 0 ? 2 * W : 0, j > 0 ? 2 * H : 0); o.scale(i ? -1 : 1, j ? -1 : 1);
          o.drawImage(art, dx, dy, nw * s, nh * s); o.restore();
        }
        g.filter = 'blur(' + blur.toFixed(1) + 'px) brightness(.94) saturate(.88)'; g.drawImage(mosaic, -m, -m); g.filter = 'none';
        mosaic.width = mosaic.height = 0;
      }
      g.setTransform(k, 0, 0, k, L * k, T * k);
      const tone = v => 'rgba(6,9,11,' + v + ')';
      for (const [x1, y1, x2, y2] of [[0, 0, -L, 0], [W, 0, W + R, 0], [0, 0, 0, -T], [0, H, 0, H + B]]) {
        if (Math.abs(x2 - x1) + Math.abs(y2 - y1) < .5) continue;
        const t = g.createLinearGradient(x1, y1, x2, y2); t.addColorStop(0, tone(0)); t.addColorStop(1, tone(.36)); g.fillStyle = t;
        if (x1 !== x2) g.fillRect(Math.min(x1, x2), -T, Math.abs(x2 - x1), vh); else g.fillRect(-L, Math.min(y1, y2), vw, Math.abs(y2 - y1));
      }
      const stops = [...tint.matchAll(/(rgba?\([^)]*\))\s+([\d.]+)%/g)];
      if (stops.length) { const t = g.createLinearGradient(0, 0, W, 0); stops.forEach(([, c, p]) => t.addColorStop(Math.min(1, +p / 100), c)); g.fillStyle = t; g.fillRect(-L, -T, vw, vh); }
      const x0 = L + 2, y0 = T + 2, x1 = L + W - 2, y1 = T + H - 2;
      const at = {left: -L + 'px', top: -T + 'px', width: vw + 'px', height: vh + 'px',
        clipPath: `path(evenodd, 'M-8 -8H${vw + 8}V${vh + 8}H-8ZM${x0} ${y0}V${y1}H${x1}V${y0}Z')`};
      paint.toBlob(blob => {
        if (held !== key || !blob || !d.open) return; // a later painting replaces this one, or the page has closed
        const url = URL.createObjectURL(blob);
        wide.src = url;
        wide.decode().catch(() => {}).then(() => {
          if (!d.open || wide.getAttribute('src') !== url) return URL.revokeObjectURL(url);
          release(); shown = url; Object.assign(wide.style, at); wide.hidden = false;
        });
      }, 'image/jpeg', .92);
      paint.width = paint.height = 0; // toBlob has taken its copy
    }
    art.addEventListener('load', () => { if (d.open) hold(); });
    function fit() {
      for (page = 0; page < pages.length; page++) {
        const p = pages[page]; if (!p.list || p.list.length < 2) continue;
        const body = show(true);
        if (body.scrollHeight <= body.clientHeight + 2) continue;
        const limit = body.getBoundingClientRect().top + body.clientTop + body.clientHeight - (parseFloat(getComputedStyle(body).paddingBottom) || 0);
        const shown = [...body.querySelectorAll(p.item)];
        const over = shown.findIndex(r => r.getBoundingClientRect().bottom > limit + 1);
        let keep = Math.max(1, over < 0 ? shown.length : over);
        if (keep >= p.list.length) continue;
        keep = Math.ceil(p.list.length / Math.ceil(p.list.length / keep)); // even pages: no page left with a lone entry
        pages.splice(page + 1, 0, {...p, list: p.list.slice(keep), sub: p.cont === false ? p.sub : (p.sub || '').replace(/（续）$/, '') + '（续）'});
        p.list = p.list.slice(0, keep);
      }
      page = 0;
    }
    // After a resize the pages are laid out again; the player stays on the page holding the same first entry.
    function refit() {
      raf = 0; if (!d.open) return;
      const at = page, was = pages[at], first = was.list?.[0];
      pages = specs.map(p => ({...p})); fit();
      const i = pages.findIndex(p => first !== undefined ? p.list?.includes(first) : p.kind === was.kind && p.key === was.key);
      page = i < 0 ? Math.min(pages.length - 1, at) : i; show();
    }
    const resized = () => { frame(); if (!raf) raf = requestAnimationFrame(refit); };
    addEventListener('resize', resized);
    d.addEventListener('close', () => { removeEventListener('resize', resized); if (raf) cancelAnimationFrame(raf); release(); d.remove(); cue('return'); resolve(); });
    // Focus rests on the page itself (no ring on the way-on link); Enter or Space there turns the page.
    d.tabIndex = -1;
    d.addEventListener('keydown', ev => {
      if (!['Enter', ' '].includes(ev.key) || ev.target.closest?.('button')) return;
      ev.preventDefault(); if (ev.target === d && !ev.repeat) { const n = d.querySelector('.era-next'); if (n && !n.hidden) n.click(); }
    });
    shell.append(d);
    d.showModal(); frame(); fit();
    page = start ? Math.max(0, start(pages)) : 0;
    show(); d.focus({preventScroll: true}); cue('open');
    return {dialog: d, done};
  }
  function timeline(list) {
    const box = node('div', null, 'era-timeline');
    list.forEach(r => {
      const row = node('div', null, 'era-row'), lines = node('div', null, 'era-lines');
      r.world.forEach(t => lines.append(node('em', t, 'era-world'))); r.mine.forEach(t => lines.append(node('em', t, 'era-mine')));
      row.append(node('span', r.date, 'era-day'), lines); box.append(row);
    });
    return box;
  }

  // The epilogue after delivery: the double timeline in two parts, the people met, then the sealed records.
  // Timeline and people pages share the street at dawn; the last page is the sealed records.
  let epilogueOpen = null;
  function epilogue(view, words) {
    if (epilogueOpen) return epilogueOpen;
    if (!copy || !view?.continuity) return Promise.resolve();
    const e = copy.epilogue, c = view.continuity, list = rows(view), split = MONTHS[e.monthSplit] || 10;
    const names = words?.ui?.successorNames || [], head = names.length ? names[(c.generation || 0) % names.length] : '';
    const closing = (c.generation || 0) % (names.length || 1) === 0 ? e.closing.same : e.closing.successor.replace('{头目}', head);
    const year = (sub, part) => ({kind: 'timeline', eyebrow: e.eyebrow, title: e.titles.timeline, sub, art: e.arts.timeline, list: part, item: '.era-row'});
    const pages = [year('九月', list.filter(r => r.month < split)), year('十月至腊月', list.filter(r => r.month >= split)),
      {kind: 'people', eyebrow: e.eyebrow, title: e.titles.people, art: e.arts.people, list: people(view), item: '.era-person'},
      {kind: 'closing', eyebrow: e.eyebrow, title: e.titles.closing, sub: e.date, art: e.arts.closing}];
    const render = (p, body) => {
      if (p.kind === 'timeline') body.append(timeline(p.list));
      else if (p.kind === 'people') {
        if (!p.list.length) body.append(node('p', e.noPeople, 'era-quiet'));
        p.list.forEach(f => { const item = node('div', null, 'era-person'); item.append(node('strong', f.name), node('p', f.text)); body.append(item); });
      } else { const text = node('div', null, 'era-closing'); text.append(node('p', closing), node('p', e.final, 'era-final')); body.append(text); }
    };
    const onShow = p => {
      if (p.kind === 'timeline') p.list.forEach(r => sightOf('epilogue-day', r.date));
      else if (p.kind === 'people') p.list.forEach(f => sightOf('epilogue-person', f.key));
      else sightOf('epilogue-closing', '');
    };
    const {done} = film({id: 'era-epilogue', label: e.eyebrow, mode: 'ending', pages, render, onShow, words: {back: e.back, next: e.next, last: e.report}});
    epilogueOpen = done.then(() => { epilogueOpen = null; });
    return epilogueOpen;
  }

  // ---------- 见闻录: the historical scenes seen, kept across runs (batch 4) ----------
  // copy.sights.items[].when names the page that records each one. Keeping them is the cross-run store
  // window.KGameSights; without it nothing is kept and the 见闻录 entry stays hidden.
  function sightOf(kind, key) {
    if (!copy?.sights || window.KGAME_SIGHTS_OFF || !window.KGameSights?.see) return;
    for (const item of copy.sights.items) if (item.when?.[0] === kind && String(item.when[1]) === String(key)) {
      try { window.KGameSights.see(item.id); } catch (e) { console.warn('KGameSights', e); }
    }
  }

  // ---------- 人情簿 and 见闻录 (film pages) ----------
  // The first version laid them out on the pursuit folio's paper sheet; the text there looked
  // pasted on, so both now use the epilogue's film pages: the picture fills the frame, the reading sits on its
  // dark right side, and 合上 at the top right (or Escape, or the phone's back key) returns to where they opened.

  // 人情簿 (pause menu): the run so far as the epilogue's double timeline, cut at today, then the people met and
  // what came of it. Today is the day of the map row the run stands on, or the latest closing page already read;
  // the place is that act's or page's.
  function today(view) {
    const e = copy.epilogue, act = view.act ?? 1, c = view.continuity || {};
    let date = dayAt(view, act, view.floor ?? 1) || e.days[1][0], place = copy.intro[act]?.place || '';
    for (const m of c.milestones || []) {
      const d = m === 5 ? e.mine.flag[0] : e.mine['m' + m]?.[0];
      if (d && dayValue(d) >= dayValue(date)) { date = d; place = copy.passage[m]?.place || place; }
    }
    return {date, place};
  }
  function ledger(view) {
    if (!copy?.ledger || !view?.continuity) return null;
    const L = copy.ledger, e = copy.epilogue, c = view.continuity, now = today(view), act = view.act ?? 1;
    // The picture is the book's own (L.art; the situation map reads as out of place here), else the act's map.
    const sub = L.today + '　' + L.year + now.date + '　' + now.place, art = L.art || copy.map.arts[act] || copy.map.arts[1], desk = !L.art;
    const order = (a, b) => a.act - b.act || a.floor - b.floor;
    // Each person: the deed on the road, then the echoes of it met since, each on its day.
    const folks = (c.facts || []).filter(f => e.people[f.chain]).sort(order).map(f => {
      const echoes = (c.echoes || []).filter(x => String(x.key).split(':')[1] === f.chain).sort(order);
      const lines = [[dayAt(view, f.act, f.floor), e.deeds[f.chain + (f.helped ? '-help' : '-not')]],
        ...echoes.map(x => [dayAt(view, x.act, x.floor), e.echoes[String(x.key).split(':')[2]]])].filter(l => l[1]);
      return {name: e.people[f.chain], mark: f.helped ? L.helped : L.notHelped, lines};
    });
    const pages = [{kind: 'timeline', eyebrow: L.title, title: L.timelineTitle, sub, art, desk, list: rows(view, dayValue(now.date)), item: '.era-row', cont: false},
      {kind: 'people', eyebrow: L.title, title: L.peopleTitle, sub, art, desk, list: folks, item: '.era-person', cont: false}];
    const render = (p, body) => {
      if (p.kind === 'timeline') { body.append(timeline(p.list)); return; }
      if (!p.list.length) body.append(node('p', L.noPeople, 'era-quiet'));
      p.list.forEach(f => {
        const item = node('div', null, 'era-person ledger-person'), name = node('strong', f.name);
        name.append(node('span', f.mark, 'ledger-mark')); item.append(name);
        f.lines.forEach(([date, text]) => {
          const row = node('div', null, 'era-row'), lines = node('div', null, 'era-lines');
          lines.append(node('em', text, 'era-mine')); row.append(node('span', date, 'era-day'), lines); item.append(row);
        });
        body.append(item);
      });
    };
    // It opens on today: the last timeline page.
    return film({id: 'era-ledger', label: L.title, mode: 'ledger', pages, render, words: {back: L.back, next: L.next}, closer: L.close,
      start: ps => ps.map(p => p.kind).lastIndexOf('timeline')});
  }

  // 见闻录 (main menu): a contents page over the notebook, every sight in order (the ones not seen yet keep only
  // their day and place), then one page per sight seen, its picture filling the frame. A seen entry opens its page.
  const CN = n => n <= 10 ? '零一二三四五六七八九十'[n] : n < 20 ? '十' + '零一二三四五六七八九'[n - 10].replace('零', '') : String(n);
  function sightsPage(seen) {
    if (!copy?.sights) return null;
    const S = copy.sights, have = new Set(seen || []), known = S.items.filter(i => have.has(i.id));
    const count = known.length ? S.count.replace('{全}', CN(S.items.length)).replace('{见}', CN(known.length)) : S.none;
    const pages = [{kind: 'index', eyebrow: S.lead, title: S.title, sub: count, art: S.cover, desk: true, list: S.items, item: '.sight-entry', cont: false},
      ...known.map(item => ({kind: 'sight', key: item.id, eyebrow: S.title, title: item.title, sub: [item.date, item.place].filter(Boolean).join('　'), art: item.art, desk: /era-map-act\d/.test(item.art), text: item.text}))];
    const render = (p, body, go) => {
      if (p.kind === 'sight') { body.append(node('p', p.text, 'sight-caption')); return; }
      const list = node('ol', null, 'sight-index');
      p.list.forEach(item => {
        const open = have.has(item.id), li = node('li', null, 'sight-entry' + (open ? '' : ' sight-unseen'));
        const cells = [node('span', item.date, 'sight-day'), node('span', open ? item.title : S.unseen, 'sight-name'), node('span', item.place, 'sight-place')];
        if (open) { const b = node('button', null, 'sight-open'); b.type = 'button'; b.append(...cells); b.onclick = () => go(item.id); li.append(b); }
        else { const row = node('span', null, 'sight-open'); row.append(...cells); li.append(row); }
        list.append(li);
      });
      body.append(list);
    };
    return film({id: 'era-sights', label: S.title, mode: 'sights', pages, render, words: {back: S.back, next: S.next}, closer: S.close});
  }

  const start = () => { decorate(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  return {ready, intro, passage, origin, restPaper, openPaper, epilogue, rows: (v, until) => copy ? rows(v, until) : [],
    ledger: v => copy ? ledger(v) : null, ledgerTitle: () => copy?.ledger?.title || '', today: v => copy ? today(v) : null,
    sights: seen => copy ? sightsPage(seen) : null, sightsTitle: () => copy?.sights?.title || '', eventSeen: key => sightOf('event', key),
    debug: () => ({loaded: !!copy, paper: !!paperDialog, epilogue: !!epilogueOpen})};
})();
