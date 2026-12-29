/* Measured Chinese line breaking for journey prose; combat/card identity stays intact. */
(function(){
  const closing=/^[，。、；：！？）】》」』”’％%]/,opening=/[（【《「『“‘]$/;
  const cache=new Map();let revision=0;
  document.fonts?.addEventListener('loadingdone',()=>{revision++;cache.clear();});
  // Group a card's highlighted terms and numeric units. Closing punctuation
  // travels with its word, so a line break cannot split e.g. 10% or 易伤.
  function cardRows(ctx,paragraph,width){
    const ranges=window.KGameReadingClarity?.ranges(paragraph)||[];
    const ends=new Map(ranges.filter(r=>r.term).map(r=>[r.start,r.end]));
    const unit=/\d+(?:\.\d+)?(?:[%％]|[层点次张个枚])?|伤害|攻击牌|敌人|随机|回合|[A-Za-z]+|./suy;
    const chunks=[];
    let prefix='';
    for(let i=0;i<paragraph.length;){
      unit.lastIndex=i;
      const end=ends.get(i),part=end?paragraph.slice(i,end):unit.exec(paragraph)[0];
      i+=part.length;
      if(opening.test(part)){prefix+=part;continue;}
      if(!prefix&&chunks.length&&closing.test(part))chunks[chunks.length-1]+=part;
      else{chunks.push(prefix+part);prefix='';}
    }
    if(prefix)chunks.push(prefix);
    const rows=[[]];
    let row=rows[0];
    for(const chunk of chunks){
      if(row.length&&ctx.measureText(row.join('')+chunk).width>width){
        row=[];rows.push(row);
      }
      row.push(chunk);
    }
    // Avoid leaving a single character on the last line. Move whole chunks.
    const prior=rows.at(-2);
    while(prior?.length>1&&row.join('').replace(/[\p{P}\s]/gu,'').length<2){
      if(ctx.measureText(prior.at(-1)+row.join('')).width>width)break;
      row.unshift(prior.pop());
    }
    return rows.map(parts=>parts.join(''));
  }
  function lines(ctx,value,width,card=false){
    const key=JSON.stringify([revision,card,ctx.font,ctx.fontKerning,ctx.fontStretch,ctx.fontVariantCaps,ctx.textRendering,ctx.letterSpacing,ctx.wordSpacing,ctx.direction,String(value??''),width]);
    if(cache.has(key)){const rows=cache.get(key);cache.delete(key);cache.set(key,rows);return rows.slice();}
    const result=String(value??'').split('\n').flatMap(paragraph=>{
      if(card)return cardRows(ctx,paragraph,width);
      const tokens=paragraph.match(/\d+(?:\.\d+)?%?|[A-Za-z]+|./gu)||[],rows=[];let row='';
      for(const token of tokens){
        if(row&&ctx.measureText(row+token).width>width){
          if(closing.test(token)){const chars=Array.from(row);const tail=chars.pop();rows.push(chars.join(''));row=tail+token;continue;}
          if(opening.test(row)){const tail=row.slice(-1);rows.push(row.slice(0,-1));row=tail+token;continue;}
          rows.push(row);row=token;
        }else row+=token;
      }
      if(row)rows.push(row);
      if(rows.length>1){
        const last=rows.length-1;
        while(rows[last].replace(/[\p{P}\s]/gu,'').length<2&&rows[last-1].length>3){
          const chars=Array.from(rows[last-1]),tail=chars.pop();
          if(ctx.measureText(tail+rows[last]).width>width)break;
          rows[last]=tail+rows[last];rows[last-1]=chars.join('');
        }
        // Rebalance a very short tail, retaining full text and paragraph boundaries.
        while(ctx.measureText(rows[last]).width<width*.35&&rows[last-1].length>4){
          const chars=Array.from(rows[last-1]),tail=chars.pop();
          if(closing.test(tail)||opening.test(chars.at(-1)||'')||ctx.measureText(tail+rows[last]).width>width*.7)break;
          rows[last]=tail+rows[last];rows[last-1]=chars.join('');
        }
      }
      return rows.length?rows:[''];
    });
    if(document.fonts?.status!=='loading'){cache.set(key,result);if(cache.size>512)cache.delete(cache.keys().next().value);}
    return result.slice();
  }
  G.render.journeyTypesetting={lines};
})();
