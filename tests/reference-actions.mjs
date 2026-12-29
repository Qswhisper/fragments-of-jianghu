// The test owns this flag and its hasTouch context; host hardware can report touch
// capability even when Playwright has not enabled its touch input channel.
export async function referencePress(page,locator){if(page.referenceTouch)await locator.tap();else await locator.click();}
export async function startReference(page,character='ironclad',seed){
  await referencePress(page,page.getByRole('button',{name:'踏入九城',exact:true}));
  if(await page.getByRole('button',{name:'直接选择流派',exact:true}).count())await referencePress(page,page.getByRole('button',{name:'直接选择流派',exact:true}));
  await referencePress(page,page.getByRole('button',{name:character==='silent'?'下三滥':'吹命刀',exact:true}));
  if(seed){await referencePress(page,page.getByRole('button',{name:'行程种子',exact:true}));await page.locator('#seed').fill(seed);await referencePress(page,page.getByRole('button',{name:'确定',exact:true}));}
  await referencePress(page,page.getByRole('button',{name:'入城',exact:true}));
  await page.waitForFunction(()=>document.querySelector('#busy').hidden);
}
export async function referenceTool(page,name){
  await referencePress(page,page.locator('#open-pause'));await referencePress(page,page.getByRole('button',{name,exact:true}));
}
export async function referenceAction(page,action){
  const v=await page.evaluate(()=>KGameReference.getView()),s=await page.evaluate(()=>KGameReference.getState());
  const button=name=>page.getByRole('button',{name,exact:true}),id=value=>page.locator('[data-reference-action="'+value+'"]');
  async function seek(value,next='后一叠'){for(let i=0;i<20;i++){if(await id(value).count()){await referencePress(page,id(value));return;}await referencePress(page,button(next));}throw Error('Could not find '+value);}
  if(s.referencePassage){const staged=page.locator('#reference-story-stage:not([hidden]) [data-story-next]');await referencePress(page,await staged.count()?staged:page.locator('#entry-ui button:visible'));return;}
  if(s.referenceResult){const staged=page.locator('#reference-story-stage.result:not([hidden]) .story-stage-forward');await referencePress(page,await staged.count()?staged:button('继续上路'));return;}
  if(s.reviewReceipt){await referencePress(page,button('继续上路'));return;}
  if(s.scene==='map'){const r=v.routes.find(r=>r.action===(action??v.actions[0]));await seek('route-'+r.x+':'+r.y,'后一段');await referencePress(page,button('前往此处'));return;}
  if(s.scene==='rest'){
    if(s.rest.mode==='upgrade'){await seek('upgrade-'+action,'下一页');await referencePress(page,button('确认精进'));}
    else if(action===3)await referencePress(page,button('继续赶路'));else{await referencePress(page,button(action===0?'温酒裹伤':'残灯练招'));await referencePress(page,button(action===0?'就此疗伤':'挑选招式'));}return;
  }
  if(s.scene==='shop'){
    if(s.shop.mode==='remove'){await seek('remove-'+action);await referencePress(page,button('确认撤去'));return;}
    if(action===14||v.phase==='FakeMerchant'&&action===7){await referencePress(page,button('出门'));return;}
    if(action===13){await referencePress(page,button('撤去旧招'));return;}
    if(v.phase==='FakeMerchant'||action>=7){for(let i=0;i<4&&!(await id('shop-'+action).count());i++)await referencePress(page,page.getByRole('button',{name:/旧物 · 药囊/}));await referencePress(page,id('shop-'+action));}
    else await seek('shop-'+action);
    await referencePress(page,button('确认成交'));return;
  }
  if(s.scene==='reward'){
    if(v.phase==='BundleSelect'){action??=v.bundle.selected<0?0:2;await referencePress(page,button(action===2?'收下整组':'第 '+(action+1)+' 组'));return;}
    const candidate=s.reward.options.find(o=>o.enabled);action??=candidate?.action;
    const skip=['CardReward','RelicReward'].includes(v.phase)?3:v.combat?.selection?.cards.length??(v.choose?.done??(v.choose?.optional?(v.choose.offer.length||v.deck.length):null));
    if(action===skip&&s.reward.referenceHideSkip===false){await referencePress(page,button(s.reward.referenceSkipLabel));return;}
    // Direct choices (spoils, mouse card drafts, offered cards) commit on the press itself.
    const direct=s.reward.referenceDirect;await seek('choice-'+action);if(direct)return;
    const selected=await page.evaluate(()=>KGameReference.getState());await referencePress(page,button(selected.reward.referenceUpgrade?'确认精进':selected.reward.referenceConfirmLabel));return;
  }
  if(s.scene==='event'){const options=page.locator('#reference-story-stage.event:not([hidden]) :is(.story-stage-reading,.fire-reading):not(.fire-outgoing) .story-stage-forward');if(await options.count())await referencePress(page,options);const choice=id('event-'+(action??v.actions[0]));if(await choice.count())await page.waitForFunction(value=>{const e=document.querySelector('[data-reference-action="event-'+value+'"]');return e&&!e.closest('[inert]');},action??v.actions[0]);await seek('event-'+(action??v.actions[0]),'后一页');const confirm=page.locator('#reference-story-stage:not([hidden]) .story-stage-confirm:visible');if(await confirm.count()){await page.waitForFunction(()=>!document.querySelector('#reference-story-stage .story-stage-confirm:not([hidden])')?.closest('[inert]'));await referencePress(page,confirm);}else if(await page.locator('#reader[open]').count())await referencePress(page,button('确认选择'));return;}
  throw Error('Unsupported UI phase '+v.phase+'/'+s.scene);
}
