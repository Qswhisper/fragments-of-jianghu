/* One learning goal per beat. Figures appear only for observed comparisons. */
window.KGameFeatureLesson = v => {
  const p=v.practice,m=p.metrics||{},c=v.combat;
  const lessons={
    r_gain:[1,'先蓄余势','打出**沉腰扎马**。','余势与体力**分开使用**。','VENERATE'],
    r_hold:[1,'余势会留下吗？','点**结束回合**，观察余势。','','turn'],
    r_held:[1,'余势没有清空','余势能留到**下回合**。','仅限**本场交锋**。'],
    r_spend:[1,'用余势出招','打出**耗余势的攻击牌**。','','FALLING_STAR'],
    r_spent:[1,'支付的是余势','这张牌支付了**余势**。','体力不能代付余势。'],
    r_forge:[2,'试一次整招','打出**擦拭锋刃**。','整招会强化**压阵重手**。','REFINE_BLADE'],
    r_forged:[2,'主招出现了','**压阵重手**已加入手牌。','再整招一次，观察变化。'],
    r_forge_again:[2,'再整招一次','再打出**擦拭锋刃**。','','REFINE_BLADE'],
    r_grown:[2,'主招继续增强','整招效果在**本场累加**。',''],
    r_forge_hold:[2,'主招会留下','点**结束回合**。','观察主招是否还在手里。','turn'],
    r_blade_ready:[2,'主招和增伤都在','现在用出**压阵重手**。',''],
    r_blade:[2,'用主招收势','把**压阵重手**打向敌人。','','SOVEREIGN_BLADE'],
    r_hit:[2,'增强已经生效','主招打出了**增强后的伤害**。',''],
    r_challenge:[3,'自己安排余势','用余势击中敌人，**至少留下1点**。','出牌后，结束回合。'],
    r_failed:[3,'再安排一次',m.damage>0?'已经打中，还要**留下余势**。':'先蓄余势，再**支付余势出招**。',''],
    r_done:[3,'余势与主招练习完成','已经会**蓄势、支付和整招**。',''],
    p_place:[1,'先布置招路','打出**起手快拳**。','观察**招路栏**。','ZAP'],
    p_passive:[1,'让招路自动发动','点**结束回合**。','出牌与自动发动的时机不同。','turn'],
    p_passive_seen:[1,'发动后仍然留下','快手已造成伤害，**仍在队列中**。',''],
    p_evoke:[1,'试一次激发','打出**双催招路**。','激发先入招路，再将它**移出**。','DUALCAST'],
    p_evoked:[1,'激发后移出了','这次快手连续激发后，**离开队列**。',''],
    p_focus_place:[2,'再布置一路快手','打出**起手快拳**。','','ZAP'],
    p_focus:[2,'提高熟练','打出**理顺拳路**。','观察招路数值变化。','DEFRAGMENT'],
    p_focused:[2,'熟练强化招路','现在再**结束回合**。',''],
    p_focus_end:[2,'观察强化后的发动','点**结束回合**。','','turn'],
    p_focus_seen:[2,'自动伤害提高了','**熟练**强化的是招路。',''],
    p_order_one:[3,'先布置快手','打出**起手快拳**。','','ZAP'],
    p_order_two:[3,'再布置护架','打出**沉着换步**。','新招路排在**后入**端。','COOLHEADED'],
    p_order_three:[3,'填满招路栏','再打出**起手快拳**。','','ZAP'],
    p_order_question:[3,'满位后会怎样？','再布置时，会先激发**哪一路**？',p.answer===1?'先入的那路先让出位置。':'','prepared'],
    p_overflow:[3,'再布置一路护架','打出**沉着换步**。','观察**先入**的快手。','COOLHEADED'],
    p_overflow_seen:[3,'先入让位，后入排队','先入快手已激发，新护架排到**后端**。',''],
    p_challenge:[4,'自己安排先后','激发**护架**，让**快手留在队列**。','自己决定布招顺序。'],
    p_failed:[4,'顺序还需调整','要激发哪路，就先把它排在**先入**。','同时留下一路快手。'],
    p_done:[4,'招路练习完成','已经会**自动发动、激发和排队**。',''],
    c_choice:[1,'留下一次起因','读完后选择**救人出巷**。','选择会留下记录。'],
    c_fact:[1,'这次选择记下了','你刚才确实**救了人**。','接着练一场追缉交锋。'],
    c_first_fight:[2,'让对手看到路数','用**攻击牌**击败这批来敌。','对手记的是实际交锋。','attack'],
    c_memory:[2,'攻击路数被记住了','对手留下了**偏重攻击**的报录。','练习跳到后一次交锋。'],
    c_rematch:[2,'对方按报录调防','观察来敌，再击败他们。','部署改变，**不等于必定更强**。','attack'],
    c_prepared:[2,'调防来自此前交锋','这次针对的，是刚才的**攻击路数**。','练习跳到后程重逢。'],
    c_reunion:[3,'旧选择带来接应','读完重逢，**接下这次接应**。','本练习固定演示一次重逢。'],
    c_support:[3,'接应已经备下','下一次交锋再看**调防**。','接应尚未使用。'],
    c_disrupted:[3,'这次调防被中断','对手仍记得路数，这次却**未针对部署**。','接应只用一次，现已用尽。'],
    c_try_choice:[4,'自己连起这段因果','让后面的接应**中断一次调防**。','沿用刚才的交锋记录，自己选择。'],
    c_try_fact:[4,'起因已留下','继续到后程，看看**重逢**。',''],
    c_try_reunion:[4,'这次自己取舍','让接应**中断一次调防**。',''],
    c_try_support:[4,'去交锋中验证','看接应是否真的**影响调防**。',''],
    c_failed:[4,'这次未达成目标','起因与后续选择，都要接成**实际接应**。','换一种选择，再试一次。'],
    c_done:[4,'人情与追缉练习完成','你用实际选择**中断了一次调防**。','这份接应已经用尽。']
  };
  const [step,title,text,note,focus]=lessons[p.stage];
  const values={r_held:[['回合前',m.stars],'→',['回合后',m.held,'guard']],r_spent:[['支付余势',m.paid],['剩余余势',c?.stars]],r_grown:[['主招伤害',m.bladeBefore],'→',['主招伤害',m.blade,'guard']],r_hit:[['实际伤害',m.damage]],r_failed:[['剩余余势',m.left],['伤害',m.damage]],p_passive_seen:[['自动伤害',m.passive],['招路仍在',c?.prepared.queue.length]],p_evoked:[['激发伤害',m.evoked],['剩余招路',c?.prepared.queue.length]],p_focus_seen:[['强化前',m.passive],'→',['强化后',m.focused,'guard']]};
  const continuations={r_held:'试着支付余势',r_spent:'练习整招',r_forged:'继续整招',r_grown:'看看下回合',r_blade_ready:'用出主招',r_hit:'我来安排余势',p_passive_seen:'练习激发',p_evoked:'练习熟练',p_focused:'观察自动发动',p_focus_seen:'练习招路顺序',p_overflow_seen:'我来安排先后',c_fact:'练一次交锋',c_memory:'看后一次交锋',c_prepared:'看看后程重逢',c_support:'看下一场部署',c_disrupted:'我来连起因果',c_try_fact:'去后程重逢',c_try_support:'验证本次接应'};
  const buttons=[];
  if(continuations[p.stage])buttons.push([continuations[p.stage],'continue']);
  if(p.stage==='p_order_question')buttons.push(['先入','answer',0],['后入','answer',1]);
  if(p.stage.endsWith('_failed'))buttons.push(['再试一次','retry']);
  if(p.stage.endsWith('_done'))buttons.push(['返回练习目录','finish'],['从头再练','restart']);
  return {step,total:p.course==='regent'?3:4,title,text,note,values:values[p.stage]||[],buttons,focus};
};
