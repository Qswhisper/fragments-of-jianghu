 









window.KGameCardRarity = (() => {
  const A = G.render.assets, tile = 'assets/ui/belt-20261128/relic-tile.png', wood = 'assets/ui/combat_panel_rotten_wood_plank_gpt4ovip_01.png';
  A.getImageEntry(tile);
  if(!window.KGAME_PRODUCT_MODE)A.getImageEntry(wood);
  const TIER = {Basic: 'common', Common: 'common', Uncommon: 'uncommon', Rare: 'rare', Ancient: 'rare', Event: 'uncommon'};
  const TONE = {
    common: 'grayscale(1) brightness(.62) contrast(1.2)',
    uncommon: 'saturate(.95) brightness(1.04)',
    rare: 'sepia(.45) saturate(1.85) brightness(1.3) hue-rotate(-6deg)'
  };
  const tier = rarity => TIER[rarity] || null;
 


  const METAL = {
    common: ['#2f3133', '#8a8d8f', '#4b4e50'],
    uncommon: ['#5d4322', '#c09258', '#6f5130'],
    rare: ['#7a5a17', '#f0cf72', '#9a7424']
  };
  // The hand-cut sheet's outline (render/assets.js traceCardSurfacePath), pushed out by `grow`.
  function paperPath(ctx, x, y, w, h, grow) {
    const pts = [[x + 8, y + 4, -1, -1], [x + w - 12, y + 6, 1, -1], [x + w - 6, y + h * .22, 1, 0], [x + w - 10, y + h - 12, 1, 1],
      [x + w * .62, y + h - 6, 0, 1], [x + 18, y + h - 10, -1, 1], [x + 6, y + h * .58, -1, 0], [x + 12, y + 18, -1, -1]];
    ctx.beginPath();
    pts.forEach(([px, py, dx, dy], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, px + dx * grow, py + dy * grow));
    ctx.closePath();
  }
  function rimOnly(ctx, card, t) {
    const rimEntry = A.getImageEntry(tile); if (!rimEntry.loaded || rimEntry.failed) return;
    const x = card.x, y = card.y, w = card.width, h = card.height, [dark, light, mid] = METAL[t], cap = 12;
    ctx.save();
    // A soft contact shadow so the line sits on the counter, then the line itself (the sheet covers its inner half).
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
    const metal = ctx.createLinearGradient(x, y, x + w * .35, y + h);
    metal.addColorStop(0, light); metal.addColorStop(.18, mid); metal.addColorStop(.5, light); metal.addColorStop(.78, dark); metal.addColorStop(1, mid);
    paperPath(ctx, x, y, w, h, 1.6); ctx.lineJoin = 'round'; ctx.lineWidth = 2.6; ctx.strokeStyle = metal; ctx.stroke();
    ctx.shadowColor = 'transparent';
    paperPath(ctx, x, y, w, h, 2.7); ctx.lineWidth = .7; ctx.strokeStyle = 'rgba(12,8,5,.75)'; ctx.stroke();
    // Corner caps from the belt's relic tile, over the sheet's four corners (the sheet covers their inner part).
    ctx.filter = TONE[t];
    for (const [cx, cy, sx, sy] of [[x + 3, y - 1, 0, 0], [x + w - 12 - cap + 5, y + 1, 145, 0], [x + 18 - 5, y + h - 10 - cap + 5, 0, 145], [x + w - 10 - cap + 5, y + h - 12 - cap + 5, 145, 145]])
      ctx.drawImage(rimEntry.image, sx, sy, 15, 15, cx, cy, cap, cap);
    ctx.restore();
  }
  function board(ctx, card, source) {
    const t = tier(card.referenceRarity || source?.referenceRarity); if (!t) return;
    if (G.main?.getSceneName?.() === 'shop') { rimOnly(ctx, card, t); return; }
    const rim = A.getImageEntry(tile), grain = A.getImageEntry(wood); if (!rim.loaded || rim.failed) return;
    const x = card.x, y = card.y, w = card.width, h = card.height, band = 5.5, cap = 11, img = rim.image;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#120d09'; ctx.fillRect(x, y, w, h); ctx.shadowColor = 'transparent';
    if (grain.loaded && !grain.failed) { ctx.globalAlpha = .55; ctx.drawImage(grain.image, 200, 80, 600, 860, x, y, w, h); ctx.globalAlpha = 1; }
    const shade = ctx.createLinearGradient(0, y, 0, y + h); shade.addColorStop(0, 'rgba(0,0,0,.25)'); shade.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = shade; ctx.fillRect(x, y, w, h);
    // The tile's straight rim (between its corner caps) along each side, then its four corner caps.
    ctx.filter = TONE[t];
    ctx.drawImage(img, 44, 0, 72, 11, x, y, w, band); ctx.drawImage(img, 44, 149, 72, 11, x, y + h - band, w, band);
    ctx.drawImage(img, 0, 44, 11, 72, x, y, band, h); ctx.drawImage(img, 149, 44, 11, 72, x + w - band, y, band, h);
    for (const [cx, cy, sx, sy] of [[x, y, 0, 0], [x + w - cap, y, 145, 0], [x, y + h - cap, 0, 145], [x + w - cap, y + h - cap, 145, 145]]) ctx.drawImage(img, sx, sy, 15, 15, cx, cy, cap, cap);
    ctx.restore();
  }
  return {tier, board};
})();
