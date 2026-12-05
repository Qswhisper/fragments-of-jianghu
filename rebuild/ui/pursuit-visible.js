 






window.KGamePursuit = (() => {
  const TYPE = {Attack: '攻', Skill: '技', Power: '蓄'};
  const MAP = {
    unknown: '不知你底细，{头目}暂遣常人把守。',
    攻: '你劲道刚猛，{头目}调来专破蛮力之人。',
    技: '你步法轻盈，{头目}遣此人来困你。',
    蓄: '你气劲积得慢，{头目}遣此人逼你速战。',
    intercepted: '暗线已动，{头目}调令未至此处。'
  };
  const ORDER = {
    unknown: {body: '{地}有密要经行，{敌}且去探探虚实。', sign: '{头目}令'},
    攻: {body: '{地}截杀，{敌}莫与硬拼，化其猛劲。', sign: '{头目}手谕'},
    技: {body: '此人身法滑溜。{敌}速往{地}，锁死四方。', sign: '{头目}手书'},
    蓄: {body: '缓进最是难缠。{敌}至{地}，以快打慢。', sign: '{头目}令'},
    intercepted: {body: '旧令难更，{敌}依原计，守住{地}。', sign: '{头目}旧令'}
  };
  const REMEMBER = '见者留心，必有回响';
  const head = (words, c) => { const names = words?.ui?.successorNames || []; return names.length ? names[(c.generation || 0) % names.length] : '追缉头目'; };
  const fill = (text, values) => text.replace(/\{(头目|敌|地)\}/g, (_, k) => values[k] || '');
  const kindOf = c => c.blockPreparation ? 'intercepted' : TYPE[c.memory] || 'unknown';

  // The deployment that waits at the next 强敌 node (the note beside the map).
  function mapLine(view, words) {
    const c = view?.continuity; if (!c) return null;
    return fill(MAP[kindOf(c)], {头目: head(words, c)});
  }
  // The order that deployment was given, as read on the map before setting out.
  function mapOrder(view, words, place) {
    const c = view?.continuity; if (!c) return null;
    const kind = kindOf(c), values = {头目: head(words, c), 敌: '尔等', 地: place || '前路'};
    return {kind, body: fill(ORDER[kind].body, values), sign: fill(ORDER[kind].sign, values)};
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
