 






window.KGamePursuit = (() => {
  const TYPE = {Attack: '攻', Skill: '技', Power: '蓄'};
  const MAP = {
    unknown: '{头目}还没摸清你的招路，照原令派人。',
    攻: '{头目}看过旧报，叫手下提防你的攻招。',
    技: '{头目}看过旧报，叫手下当心你的巧招。',
    蓄: '{头目}看过旧报，叫手下防你蓄势。',
    intercepted: '已托人截报。这批追兵照原令出战。'
  };
  const ORDER = {
    unknown: {body: '送卷人要过{地}。先探探他的底细。', sign: '{头目}令'},
    攻: {body: '去{地}拦人。他出手猛，别跟他硬拼。', sign: '{头目}手谕'},
    技: {body: '此人善用巧招。去{地}堵住他的退路。', sign: '{头目}手书'},
    蓄: {body: '到{地}就动手，别给他蓄势的工夫。', sign: '{头目}令'},
    intercepted: {body: '照原令守住{地}。', sign: '{头目}旧令'}
  };
  const REMEMBER = '此事有人记在心上';
  const head = (words,c) => window.KGameContinuity.chief(words,c.generation||0);
  const fill = (text, values) => text.replace(/\{(头目|敌|地)\}/g, (_, k) => values[k] || '');
  const kindOf = c => c.blockPreparation ? 'intercepted' : TYPE[c.memory] || 'unknown';

  // The deployment that waits at the next 强敌 node (the note beside the map).
  function mapLine(view, words) {
    const c = view?.continuity; if (!c) return null;
    return fill(MAP[kindOf(c)], {头目: head(words, c)});
  }
  // The order that deployment was given, as read on the map before setting out.
  function mapOrder(view, words, place, source = '') {
    const c = view?.continuity; if (!c) return null;
    const kind = kindOf(c), values = {头目: head(words, c), 敌: '尔等', 地: place || '前路'};
    const count = ['', '一', '二', '三', '四'][view.nextEliteSize];
    let body = fill(ORDER[kind].body, values);
    if (count) {
      const prior = {攻:'惯用攻招', 技:'善用巧招', 蓄:'惯于蓄势'}[kind];
      const report = kind === 'intercepted' ? (c.memory?'照原令办。':'招路不明。照原令办。') :
        prior ? (source ? source+'，' : '') + '此人' + prior + '。' : '此人招路不明。';
      body = report + '派' + count + '人拦截。';
    }
    return {kind, body, sign: fill(ORDER[kind].sign, values)};
  }
  // The slip (DOM); the caller places it in shell percentages beside the chosen node.
  function slip(order) {
    const part = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; return n; };
    const root = part('div', 'pursuit-slip' + (order.kind === 'intercepted' ? ' intercepted' : ''));
    root.setAttribute('role', 'note'); root.setAttribute('aria-label', '密令'); root.dataset.kind = order.kind;
    const text = part('div', 'pursuit-slip-text');
    text.append(part('b', 'pursuit-slip-title', '密令'), document.createTextNode(order.body), part('span', 'pursuit-slip-sign', order.sign));
    root.append(text, part('span', 'pursuit-slip-seal', '缉'));
    if (order.kind === 'intercepted') root.append(part('span', 'pursuit-slip-cut', '截'));
    return root;
  }
  return {mapLine, mapOrder, slip, remember: REMEMBER};
})();
