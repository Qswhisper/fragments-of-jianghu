 














(function () {
  'use strict';
  window.G = window.G || {};
  const INK = "'KGame Ink',serif", SONG = "'KGame Song',serif", SANS = "'KGame Sans',sans-serif";
  // `page`: the big title at a page's top left, on a dark ground (reward pages, the contact, the shop). Song bold,
  // like the style page's titles; the brush face stays for titles printed on paper (map, encounter paper).
  const FACES = {display: [INK, 400], page: [SONG, 700], heading: [SONG, 700], body: [SONG, 600], note: [SONG, 600], seal: [SONG, 800], number: [SANS, 600]};
  const LEVELS = {
    display: {pc: 44, phone: 44}, heading: {pc: 24, phone: 30}, body: {pc: 22, phone: 29}, note: {pc: 21, phone: 26}
  };
  const DISPLAY = 32; // a title this large or larger is a display title, unless the page names the role
  const on = () => G.main?.getSceneName?.() !== 'combat';
  // A title: [family, weight]. Large titles keep the brush face at its one real weight; smaller ones are Song bold.
  function title(size, weight = 600, family = INK, role = null) {
    if (!on()) return [family, weight];
    return FACES[(role || (size >= DISPLAY ? 'display' : 'heading'))] || FACES.heading;
  }
  // Reading text: passages and notes in Song 600 (never the faux-bold brush face).
  function text(role, weight = 500, family = SONG) {
    if (!on()) return [family, weight];
    return FACES[role] || [family, weight];
  }
  const seal = (weight = 600, family = INK) => on() ? FACES.seal : [family, weight];
  const size = value => value;
  // Dark ink on paper prints deeper; light ink on dark grounds is left alone.
  function ink(color) {
    if (!on() || typeof color !== 'string' || color[0] !== '#') return color;
    let h = color.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return color;
    const rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), alpha = h.slice(6);
    const max = Math.max(...rgb) / 255, min = Math.min(...rgb) / 255, light = (max + min) / 2;
    if (light > .45) return color;
    const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * light - 1)), k = sat > .4 ? .84 : .72;
    return '#' + rgb.map(v => Math.round(v * k).toString(16).padStart(2, '0')).join('') + alpha;
  }
  const font = ([family, weight], px) => weight + ' ' + px + 'px ' + family;
  const level = role => LEVELS[role]?.[window.KGAME_MOBILE ? 'phone' : 'pc'];
  G.type = {on, title, text, seal, size, ink, font, level, faces: FACES, families: {ink: INK, song: SONG, sans: SANS}};
})();
