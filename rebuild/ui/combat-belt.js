/* Combat belt: medicine and relics stay in sight during a fight, as the reference game's
   top bar keeps them. Presentation only. Using medicine still goes through the medicine
   reader, so targeting, selection locks and rule checks are unchanged.
   Each item shows its own painting on a wooden plaque (relics) or in a bronze-rimmed socket
   (medicine). An item without a painting falls back to one character of its name: relics the
   head noun (鳞 for 青铜护鳞), medicine the first character. A long run's relics are not all
   laid out: past the cap, a "+N" plaque opens the full relic list, on desktop and phone alike. */
window.KGameCombatBelt = hooks => {
  'use strict';
  const node = document.createElement('div');
  node.id = 'combat-belt';
  node.hidden = true;
  node.setAttribute('aria-label', '行囊');
  const tip = document.createElement('div');
  tip.id = 'combat-belt-tip';
  tip.hidden = true;
  tip.setAttribute('role', 'tooltip');
  hooks.shell.append(node, tip);
  const cjk = /[㐀-鿿]/;
  function glyph(name, kind) {
    const chars = [...String(name || '')].filter(ch => cjk.test(ch));
    if (!chars.length) return kind === 'potion' ? '药' : '物';
    return kind === 'potion' ? chars[0] : chars[chars.length - 1];
  }
  const tone = rarity => ({Starter: 'starter', Common: 'common', Uncommon: 'uncommon', Rare: 'rare', Shop: 'shop', Event: 'event', Ancient: 'ancient'})[rarity] || 'common';
  const rarityWord = rarity => ({Starter: '随身', Common: '凡品', Uncommon: '精品', Rare: '稀有', Shop: '商货', Event: '奇遇所得', Ancient: '古物'})[rarity] || '';
  let key = '', tipFor = null;
  function showTip(button, title, text, note) {
    tipFor = button;
    tip.replaceChildren();
    const head = document.createElement('strong');
    head.textContent = title;
    tip.append(head);
    if (note) { const small = document.createElement('small'); small.textContent = note; tip.append(small); }
    if (text) { const p = document.createElement('p'); p.textContent = text; tip.append(p); }
    tip.hidden = false;
    const shell = hooks.shell.getBoundingClientRect(), b = button.getBoundingClientRect();
    const left = Math.min(Math.max(0, b.left - shell.left), shell.width - tip.offsetWidth - 4);
    tip.style.left = left / shell.width * 100 + '%';
    tip.style.top = (b.bottom - shell.top + shell.width * .006) / shell.height * 100 + '%';
  }
  function hideTip(button) { if (!button || tipFor === button) { tip.hidden = true; tipFor = null; } }
  function item({kind, label, title, text, note, cls, onPress, disabled, count, icon}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'belt-item ' + kind + ' ' + cls + (icon ? ' has-icon' : '');
    b.disabled = !!disabled;
    b.setAttribute('aria-label', title + (text ? '：' + text : ''));
    const seal = document.createElement('span');
    seal.className = 'belt-seal';
    // Items with their own painted icon show it; the rest keep the one-character seal.
    if (icon) {
      const img = document.createElement('img');
      img.src = '/' + icon;
      img.alt = '';
      img.decoding = 'async';
      img.onerror = () => { img.remove(); seal.textContent = label; b.classList.remove('has-icon'); };
      seal.append(img);
    } else seal.textContent = label;
    b.append(seal);
    if (count) { const c = document.createElement('small'); c.className = 'belt-count'; c.textContent = count; b.append(c); }
    if (!disabled) {
      b.addEventListener('click', () => { hideTip(); onPress(); });
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(b, title, text, note); });
      b.addEventListener('pointerleave', () => hideTip(b));
      b.addEventListener('focus', () => showTip(b, title, text, note));
      b.addEventListener('blur', () => hideTip(b));
    }
    return b;
  }
  function render(view) {
    const relics = view.relics || [], potions = view.potions || [];
    // Leave the first intent visible when the back rank starts beside the round plaque.
    const dense = view.combat?.enemies.length > 3;
    const mobile = !!window.KGAME_MOBILE;
    const battle = !!view.combat;
    const next = JSON.stringify([dense, mobile, battle, relics.map(r => [r.defId, r.counter]), potions, !!view.combat?.selection]);
    node.hidden = false;
    if (next === key) return;
    key = next;
    hideTip();
    const medicine = document.createElement('div');
    medicine.className = 'belt-group belt-medicine';
    // Keep the round and intent seals clear. The final socket opens the
    // first occupied overflow slot. All slots remain in the medicine reader.
    const limit = mobile ? (battle ? (dense ? 5 : 7) : 6) : 10;
    const visible = potions.length > limit ? limit - 1 : potions.length;
    potions.slice(0, visible).forEach((id, i) => {
      if (!id) { medicine.append(item({kind: 'potion', label: '', title: '空药位', cls: 'empty', disabled: true})); return; }
      const d = hooks.item('potions', id), def = hooks.def('potions', id);
      medicine.append(item({kind: 'potion', label: glyph(d.name, 'potion'), title: d.name, text: d.text, note: '点开即可使用', cls: tone(def?.rarity), icon: hooks.icon?.('potions', id), onPress: () => hooks.openPotion(i)}));
    });
    if (visible < potions.length) {
      const extra = potions.length - visible;
      const index = potions.findIndex((id, i) => i >= visible && id);
      medicine.append(item({kind:'potion', label:'+'+extra, title:'药囊 · 另有 '+extra+' 个药位',
        text:'点开查看全部 '+potions.length+' 个药位。', cls:'belt-more', onPress:()=>hooks.openPotion(index < 0 ? visible : index)}));
    }
    const kept = document.createElement('div');
    kept.className = 'belt-group belt-relics';
    const cap = Math.max(1,Math.min(mobile?5:9,(mobile?(dense?6:8):(dense?11:13))-medicine.childElementCount));
    const shown = relics.length > cap ? relics.slice(0, cap - 1) : relics;
    shown.forEach(r => {
      const d = hooks.item('relics', r.defId), def = hooks.def('relics', r.defId);
      kept.append(item({kind: 'relic', label: glyph(d.name, 'relic'), title: d.name, text: d.text, note: rarityWord(def?.rarity), cls: tone(def?.rarity), count: r.counter > 0 ? String(r.counter) : '', icon: hooks.icon?.('relics', r.defId), onPress: hooks.openRelics}));
    });
    const more = relics.length - shown.length;
    if (more > 0) kept.append(item({kind: 'relic', label: '+' + more, title: '另有 ' + more + ' 件旧物', text: '点开查看全部旧物。', cls: 'belt-more', onPress: hooks.openRelics}));
    node.replaceChildren(medicine, kept);
  }
  function hide() { node.hidden = true; hideTip(); key = ''; }
  return {node, render, hide, glyph};
};
