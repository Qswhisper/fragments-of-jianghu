 






window.KGamePursuit = (() => {
  const TYPE = {Attack: '攻', Skill: '技', Power: '蓄'};
  const MAP = {
    unknown: '尚无旧报，{头目}照原令派人。',
    攻: '旧报说你惯用攻招，{头目}据此调防。',
    技: '旧报说你善用巧技，{头目}据此调防。',
    蓄: '旧报说你惯于蓄势，{头目}据此调防。',
    intercepted: '暗线已动，下回强敌仍照原令出战。'
  };
  const ORDER = {
    unknown: {body: '{地}有密要经行，{敌}且去探探虚实。', sign: '{头目}令'},
    攻: {body: '{地}截杀，{敌}莫与硬拼，化其猛劲。', sign: '{头目}手谕'},
    技: {body: '此人身法滑溜。{敌}速往{地}，锁死四方。', sign: '{头目}手书'},
    蓄: {body: '缓进最是难缠。{敌}至{地}，以快打慢。', sign: '{头目}令'},
    intercepted: {body: '旧令难更，{敌}依原计，守住{地}。', sign: '{头目}旧令'}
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
      const prior = {攻:'惯用攻招', 技:'善用巧技', 蓄:'惯于蓄势'}[kind];
      const report = kind === 'intercepted' ? (c.memory?'暗线待命，仍照原令。':'原无旧报，仍照原令。') :
        prior ? (source ? source+'，' : '') + prior + '。' : '来人底细未明。';
      body = report + '下回拦截，先遣' + count + '人。';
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
