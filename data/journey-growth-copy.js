/* Event outcome copy and progression rules. */
(function(){
  G.journeyGrowthCopy={
  "events": [
    {
      "eventId": "act1_child_in_embers",
      "choiceId": "carry_out",
      "resultText": "你用湿衣裹住孩子冲出火场，肩头灼伤。父亲接过孩子，把护身札记递到你手边，又撕下衣袖替你裹伤。"
    },
    {
      "eventId": "act1_teahouse_poison",
      "choiceId": "flip_the_table",
      "resultText": "你掀桌夺走钱和桌下的招谱。拳师退到棚后，茶水流过他没来得及收回的手。"
    },
    {
      "eventId": "act1_river_shrine",
      "choiceId": "blood_oath",
      "resultText": "你引开搜兵，折返时添了新伤。拳师替你清理旧创，把新伤裹好；淤塞的旧伤松快不少，他仍叮嘱：“这几天少使蛮劲。”"
    },
    {
      "eventId": "act2_cinder_cistern",
      "choiceId": "share_water",
      "resultText": "你留下水壶。伤兵替你换好药，肋下旧创随之缓解，他才去接同伴递回的水。你忍着渴意上路，他嘴唇上的裂口还没合。"
    },
    {
      "eventId": "act2_buried_flag",
      "choiceId": "bury_it",
      "resultText": "你不再照旧营的僵招行事，埋旗后在背风处敷药调息。冗招少了一手，旧伤松开一处，气血也顺回几分。"
    },
    {
      "eventId": "act2_buried_flag",
      "choiceId": "carry_it",
      "resultText": "操练册里记着本门的老招。你扛旗将册子一并带出，追兵也循着旗影找准了方向。"
    },
    {
      "eventId": "act3_foreign_clinic",
      "choiceId": "let_him_stitch",
      "resultText": "旧创里的碎片终于取出，新伤也缝好了。医生收起针线，你试着吸气，胸口当场松快了些。"
    },
    {
      "eventId": "act3_foreign_clinic",
      "choiceId": "grab_the_meds",
      "resultText": "你抓走能换钱的麻药和挂着的杂门护院谱。翻窗时，门房一棍击中肋骨；东西带出了窗，伤却来不及处理。"
    },
    {
      "eventId": "act3_bridge_performance",
      "choiceId": "hide_the_edge",
      "resultText": "你收势走入桥阴，随老拳师压稳脚跟、改掉多余发力。招式更顺，旧伤不再处处牵扯呼吸，气息也缓了过来。"
    },
    {
      "eventId": "act3_informer_confession",
      "choiceId": "take_the_hit",
      "resultText": "你架住来刀，将密探拖进暗巷。塞来的口供和招谱沾了血，字还认得清；暗线循口供截下了补给。"
    },
    {
      "eventId": "act4_telegraph_station",
      "choiceId": "intercept_wire",
      "resultText": "你抄下补给时刻，把密电送给暗线安排截运。夹着的杂门操练页也一并取出，追兵下一批军械由此受阻。"
    },
    {
      "eventId": "act4_telegraph_station",
      "choiceId": "burn_the_room",
      "resultText": "你抓起盘缠，抽出那页散招，点燃追缉记录后冲出火场。火舌燎开伤口；补给时刻没能抄出，现有追兵并未减弱。"
    },
    {
      "eventId": "act4_field_hospital",
      "choiceId": "leave_it_for_them",
      "resultText": "担架放下，伤口也挣开了。医官洗净手替你清创缝合；新挣开的伤还疼着，拖了许久的旧患却当场松快下来。"
    },
    {
      "eventId": "act4_payroll_ruts",
      "choiceId": "let_them_pass",
      "resultText": "你侧身让开。领头的松了口气，放下护身谱和军医伤药；伤药当即缓了陈伤，那册谱页也留在了手边。"
    },
    {
      "eventId": "act5_refugee_boat",
      "choiceId": "lift_the_child",
      "resultText": "你顶住推挤，托孩子上船，又卸下重货。船夫替你敷药使旧伤松快几分，又演示了撑船卸力的路数；新伤还疼着，孩子已靠着船篷睡了。"
    },
    {
      "eventId": "act5_broken_tide_shrine",
      "choiceId": "bleed_for_a_path",
      "resultText": "你被船底擦伤，仍把船推入潮里。船夫替你调息，旧伤牵扯呼吸的毛病当即轻了些，他又把卸力步法演给你看。"
    },
    {
      "eventId": "act5_last_letter",
      "choiceId": "read_then_burn",
      "resultText": "家书问新袄合不合身，没提催他回去。你读完信，按札记弃去一式冗招，敷药歇脚后气血缓回几分，才烧掉写着姓名的纸页。"
    },
    {
      "eventId": "act2_courier_names",
      "choiceId": "carry_message",
      "resultText": "你替脚夫蹚过巡哨小路，过卡时受了伤。他留下一册旧营护身谱供你翻看；往南的家信里，收信人也听说了你的名字。"
    },
    {
      "eventId": "act3_medicine_seal",
      "choiceId": "sell_crate",
      "resultText": "牙人付钱留了药，把夹着的杂谱递给你。驮车空着往医院走去，车板轻了，这一批伤员却等不到原定的药。"
    },
    {
      "eventId": "echo_family_watched",
      "choiceId": "draw_patrol",
      "resultText": "你敲响街尾铁门引开巡兵，突围时受了伤。父子俩从后巷脱身，把原本留给你的护身谱托在了接应处。",
      "aftermath": "火巷父子借你引兵的空隙撤走，接应人收到了他留下的旧谱。"
    },
    {
      "eventId": "echo_family_distance",
      "choiceId": "work_for_medicine",
      "resultText": "重木压开新伤。父亲替你洗净伤处，又清理了深处旧创，沉疴随之松快几分。药敷完，他收起药碗，伸手掩上了柴门。",
      "aftermath": "你替火巷父亲搬过棚料，他依约治了旧创，没留你过夜。"
    },
    {
      "eventId": "echo_informer_allies",
      "choiceId": "move_him",
      "resultText": "转移时撞见暗哨，你掩护他受了伤。密探进了新藏处，把护身谱留在你手边；搜兵扑向旧货棚时已空了。",
      "aftermath": "密探换了藏处，留给你那册护身谱，搜兵扑了个空。"
    },
    {
      "eventId": "echo_informer_tracked",
      "choiceId": "break_out_together",
      "resultText": "你带密探翻窗突围，交手时受了伤。护身谱塞到了你手里，追兵借着灯火，也认准了你们是一路人。",
      "aftermath": "你带密探翻窗突围，护身谱到了你手边，追兵也认准了你们是一路。"
    },
    {
      "eventId": "echo_transport_crossing",
      "choiceId": "watch_bank",
      "resultText": "你伏在石滩盯紧巡哨来路。驮队趁巡兵错身的空当渡过浅沟，把油布包好的旧谱搁在岩缝，转入荒道。",
      "aftermath": "驮队借你在岸边望哨避过巡兵，在石缝留下了旧谱。"
    },
    {
      "eventId": "echo_transport_bargain",
      "choiceId": "draw_search",
      "resultText": "你踏响碎瓦引走巡兵，脱身时受了伤。领队把那页散招留在接应处，临走只朝你点了点头。",
      "aftermath": "你引走了查棚巡兵，接应处留下了那页散招，伤员对从前的事仍未释怀。"
    }
  ],
  "ui": {
    "techniqueTitle": "检视所得招式",
    "techniqueIntro": "从三式候选中择一收入牌组，或悉数舍弃。事件代价已结算，取牌不再另扣银钱或气血；可先核看现有牌组，暂关界面亦不会丢失候选。",
    "techniqueConfirm": "收录此招",
    "techniqueSkip": "不取招式",
    "techniquePending": "检视招式",
    "techniqueDone": "招式去留已定。",
    "shopUsed": "本处已撤过一招",
    "shopRule": "新局每处商铺限撤一招；撤招银钱按整局累计次数递升（50/75/100/125封顶）。",
    "inheritance": "旧仇簿会记下尚在追缉的宿敌阶数、兵刃针对与交手旧账，已退场者不再现身；普通敌手不会因此统一变强。新局的牌组、旧物、银钱与气血均会重置。",
    "helpProgression": "商铺每店限撤一招，费用按整局次数递升；奇遇所得招式可于三式中择一或放弃；奇遇提升气血上限时，当场恢复等量当前气血。"
  }
};
})();
