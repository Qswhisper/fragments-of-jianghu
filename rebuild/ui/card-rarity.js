/* Full-size reference cards sit on dark wood. Counter cards keep their light metal trim. */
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
  const METAL = {
    common: ['#2f3133', '#8a8d8f', '#4b4e50'],
    uncommon: ['#5d4322', '#c09258', '#6f5130'],
    rare: ['#7a5a17', '#f0cf72', '#9a7424']
  };
  const tier = rarity => TIER[rarity] || null;
  const counterInset = 4.5;

  // Single-paint readers have no animation loop to replace pending materials.
  function onLoad(card, draw) {
    const paths = [A.getCombatTexturePath('cardPaper')];
    if (tier(card.referenceRarity)) paths.push(tile, wood);
    for (const path of paths) {
      const entry = A.getImageEntry(path);
      if (!entry.loaded && !entry.failed) entry.image.addEventListener('load', draw, {once:true});
    }
  }

  function board(ctx, frame) {
    const {x,y,w,h,counter} = frame;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = counter ? 4 : 6;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = counter ? 1.5 : 3;
    ctx.fillStyle = '#120d09';
    ctx.fillRect(x,y,w,h);
    ctx.shadowColor = 'transparent';
    if (!counter) {
      const grain = A.getImageEntry(wood);
      if (grain.loaded && !grain.failed) {
        ctx.save();
        ctx.globalAlpha *= .55;
        ctx.drawImage(grain.image,200,80,600,860,x,y,w,h);
        ctx.restore();
      }
      const shade = ctx.createLinearGradient(0,y,0,y+h);
      shade.addColorStop(0,'rgba(0,0,0,.25)');
      shade.addColorStop(1,'rgba(0,0,0,.55)');
      ctx.fillStyle = shade;
      ctx.fillRect(x,y,w,h);
    }
    ctx.restore();
  }

  // Finish the frame over the paper and picture, underneath the cost and seals.
  function trim(ctx, frame) {
    const {x,y,w,h,t,counter,inset} = frame;
    const [dark,light,mid] = METAL[t], rim = A.getImageEntry(tile);
    const band = counter ? 2.6 : 5.5, cap = counter ? 8 : 11;
    ctx.save();
    const metal = ctx.createLinearGradient(x,y,x+w*.35,y+h);
    metal.addColorStop(0,light); metal.addColorStop(.18,mid); metal.addColorStop(.5,light);
    metal.addColorStop(.78,dark); metal.addColorStop(1,mid);
    // The narrow inner lip covers the join even when the whole card is tilted.
    ctx.strokeStyle = metal;
    ctx.lineWidth = .8;
    ctx.strokeRect(x+inset,y+inset,w-2*inset,h-2*inset);
    if (counter || !rim.loaded || rim.failed) {
      ctx.lineWidth = band;
      ctx.strokeRect(x+band/2,y+band/2,w-band,h-band);
    }
    if (rim.loaded && !rim.failed) {
      const img = rim.image;
      ctx.filter = TONE[t];
      if (!counter) {
        ctx.drawImage(img,44,0,72,11,x,y,w,band);
        ctx.drawImage(img,44,149,72,11,x,y+h-band,w,band);
        ctx.drawImage(img,0,44,11,72,x,y,band,h);
        ctx.drawImage(img,149,44,11,72,x+w-band,y,band,h);
      }
      // Bevel the inside corner so a square of tile cannot touch the fee seal.
      for (const right of [false,true]) for (const bottom of [false,true]) {
        const ox = right ? x+w : x, oy = bottom ? y+h : y;
        const dx = right ? -cap : cap, dy = bottom ? -cap : cap;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ox,oy); ctx.lineTo(ox+dx,oy);
        ctx.lineTo(ox+dx,oy+dy*.55); ctx.lineTo(ox+dx*.55,oy+dy);
        ctx.lineTo(ox,oy+dy); ctx.closePath(); ctx.clip();
        ctx.drawImage(img,right?145:0,bottom?145:0,15,15,right?ox-cap:ox,bottom?oy-cap:oy,cap,cap);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function mount(card, source, x, y, inset) {
    const t = tier(card.referenceRarity || source?.referenceRarity);
    if (!t) return null;
    const counter = !!card.counterFrame, edge = counter ? counterInset : 0;
    return {t,counter,x:x+edge,y:y+edge,w:card.width-2*edge,h:card.height-2*edge,inset:inset-edge};
  }
  return {tier, mount, board, trim, onLoad, counterInset};
})();
