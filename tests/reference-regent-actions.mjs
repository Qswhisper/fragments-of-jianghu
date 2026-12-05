import assert from 'node:assert/strict';
import {referenceAction} from './reference-actions.mjs';
export const regentPlans={
  'regent-stars':{steps:[['play','BLACK_HOLE'],['play','CHILD_OF_THE_STARS'],['play','VENERATE'],['play','COMET',0]],cold:3},
  'regent-forge':{steps:[['play','REFINE_BLADE'],['play','SOVEREIGN_BLADE',0],['end'],['potion',58]],cold:1},
  'regent-generate':{steps:[['play','ARSENAL'],['play','BEGONE'],['choose','STRIKE_REGENT'],['play','QUASAR'],['choose',0],['play','MINION_STRIKE',0]],cold:4}
};
export const canonical=v=>{v=structuredClone(v);delete v.id;delete v.trace;return v;};
export function regentMove(v,step){
  const [kind,key,target=-1]=step;
  let action=kind==='potion'?v.combat.hand.length+1+v.potions.indexOf(key):kind==='end'?v.combat.hand.length:kind==='choose'?(typeof key==='number'?key:v.combat.selection.cards.findIndex(c=>c.key===key)):v.combat.hand.findIndex(c=>c.key===key);
  assert.ok(action>=0&&v.actions.includes(action),JSON.stringify({step,actions:v.actions,hand:v.combat.hand.map(c=>c.key),selection:v.combat.selection}));
  return{action,target};
}
export async function clickRegentMove(page,move){
  const v=await page.evaluate(()=>KGameReference.getView());
  if(v.combat.selection){await referenceAction(page,move.action);return;}
  if(move.action>v.combat.hand.length){const slot=move.action-v.combat.hand.length-1;await page.locator('#potionbar button').click();await page.locator('[data-potion-tab="'+slot+'"]').click();await page.locator('[data-potion-slot="'+slot+'"] .potion-use').click();return;}
  async function click(x,y){const r=await page.locator('#game-canvas').boundingBox();await page.mouse.click(r.x+x*r.width/1280,r.y+y*r.height/720);}
  if(move.action===v.combat.hand.length){const b=await page.evaluate(()=>G.scenes.combat.debugGetLayout().endTurn);await click(b.x+b.width/2,b.y+b.height/2);return;}
  const p=await page.evaluate(index=>{const s=KGameReference.getState(),card=s.combat.hand[index],b=G.scenes.combat.getHandLayoutBoxes(s).find(b=>b.index===index);for(let y=b.y+15;y<Math.min(715,b.y+b.height-8);y+=9)for(let x=b.x+8;x<b.x+b.width-8;x+=9){const h=G.scenes.combat.getHandCardAtPoint(s,{x,y});if((h?.id||h?.card?.id)===card.id)return{x,y};}throw Error('No card hit '+index);},move.action);
  await click(p.x,p.y);
  if(move.target>=0){const e=await page.evaluate(n=>{const b=G.scenes.combat.getEnemyLayoutBoxes(KGameReference.getState()).find(x=>x.enemy.refIndex===n);return{x:b.x+b.width/2,y:b.y+b.height*.45};},move.target);await click(e.x,e.y);}else await click(p.x,p.y);
}
export function assertRegentState(name,v){
  assert.equal(v.character,'regent');assert.equal(v.rules,'kgame-wuxia-0.107.1-r7');
  if(name==='regent-stars'&&v.revision===3){assert.equal(v.combat.stars,5);assert.equal(v.combat.energy,0);}
  if(name==='regent-stars'&&v.revision===4){assert.equal(v.combat.stars,0);assert.equal(v.combat.block,10);}
  if(name==='regent-forge'&&v.revision===1){const b=v.combat.hand.find(c=>c.key==='SOVEREIGN_BLADE');assert.equal(b.blade.growth,9);assert.equal(b.damage,19);}
  if(name==='regent-forge'&&v.revision===3)assert.equal(v.combat.stars,3);
  if(name==='regent-forge'&&v.revision===4){assert.equal(v.combat.stars,6);assert.equal(v.potions.includes(58),false);}
  if(name==='regent-generate'&&v.revision===4)assert.equal(v.combat.selection.kind,'GeneratedCardToHand');
  if(name==='regent-generate'&&v.revision===5)assert.equal(v.combat.buffs.find(b=>b.id==='Strength')?.magnitude,1);
  if(name==='regent-generate'&&v.revision===6)assert.ok(v.combat.exhaust.some(c=>c.key==='MINION_STRIKE'));
}
