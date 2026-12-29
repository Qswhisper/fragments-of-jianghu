 







window.KGameJourneyBar = hooks => {
  'use strict';
  const api = G.journeyBar = {
    on: () => false,
    // Height of the band in 1280×720 design units (the shade reaches further down, fading out).
    height: () => window.KGAME_MOBILE ? 58 : 44,
    shadeHeight: () => window.KGAME_MOBILE ? 112 : 92
  };
  const shell = hooks.shell;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function stat(kind, label, press) {
    const n = el(press ? 'button' : 'span', 'bar-stat ' + kind);
    if (press) { n.type = 'button'; n.addEventListener('click', () => { G.audio?.handleUserGesture?.(); press(); }); }
    const name = el('small', 'bar-label', label), value = el('b', 'bar-value');
    n.append(name, value);
    return {n, name, value};
  }
  const node = el('div', 'journey-bar'); node.id = 'journey-bar'; node.hidden = true;
  node.setAttribute('role', 'toolbar'); node.setAttribute('aria-label', '行囊与菜单');
  const shade = el('div', 'bar-shade'); shade.setAttribute('aria-hidden', 'true');
  const purse = el('div', 'bar-group bar-purse');
  const hp = stat('hp', '气血'), gold = stat('gold', '铜钱'), deck = stat('deck', '招式', () => hooks.openDeck());
  const meter = el('i', 'bar-meter'), fill = el('i'); meter.append(fill); hp.n.append(meter);
  purse.append(hp.n, gold.n, deck.n);
  // The menu is the shell's own pause button (#open-pause), moved in while the bar shows and back for a fight. The belt
  // brings its relics too; they stay hidden here (journey-bar.css) and open from the menu.
  const belt = el('div', 'bar-belt'), menu = hooks.menu, home = menu?.parentNode, slot = el('span', 'bar-menu-slot');
  const kit = el('div', 'bar-group bar-kit'); kit.append(belt, slot);
  node.append(shade, purse, kit);
  shell.append(node);
  let active = false, gainTimer, gainView;
  const gain = el('span', 'bar-gain');
  gain.setAttribute('role', 'status');
  gold.n.append(gain);
  function clearGain() {
    clearTimeout(gainTimer);
    gain.textContent = '';
    gainView = null;
  }
  // Only a successful action can issue a gain. Rendering a save or
  // reopening the menu never starts a new animation.
  function received(view, amount) {
    if (!active || !(amount > 0) || gainView === view) return;
    clearGain();
    gainView = view;
    gain.textContent = '+' + amount;
    gainTimer = setTimeout(clearGain, 1600);
  }
  api.on = () => active;
  function render(view) {
    if (gainView && gainView !== view) clearGain();
    active = true; node.hidden = false; shell.classList.add('journey-bar-on');
    const ratio = Math.max(0, Math.min(1, view.hp / Math.max(1, view.maxHp)));
    hp.value.textContent = view.hp + ' / ' + view.maxHp; hp.n.classList.toggle('low', ratio < .3); fill.style.width = ratio * 100 + '%';
    gold.name.textContent = hooks.currency?.() || '铜钱'; gold.value.textContent = view.gold;
    deck.value.textContent = (view.deck || []).length + ' 张';
    for (const [s, text] of [[hp, '气血 ' + view.hp + ' / ' + view.maxHp], [gold, gold.name.textContent + ' ' + view.gold], [deck, '招式 ' + (view.deck || []).length + ' 张 · 点开翻看']]) { s.n.title = text; s.n.setAttribute('aria-label', text); }
    if (hooks.belt) { hooks.belt.render(view); if (hooks.belt.node.parentNode !== belt) belt.append(hooks.belt.node); }
    if (menu && menu.parentNode !== slot) { menu.classList.add('bar-menu'); slot.append(menu); }
  }
  function hide() {
    clearGain();
    active = false; node.hidden = true; shell.classList.remove('journey-bar-on');
    if (hooks.belt && hooks.belt.node.parentNode === belt) { hooks.belt.hide(); shell.append(hooks.belt.node); }
    if (menu && menu.parentNode === slot) { menu.classList.remove('bar-menu'); home.append(menu); }
  }
  return {node, render, hide, received};
};
