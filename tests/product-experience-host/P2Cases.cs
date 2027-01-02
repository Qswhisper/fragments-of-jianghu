using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;

// This class is compiled exclusively into the loopback test host. Each named
// starting state can be reconstructed without a prior run or any save file.
// Decisions after it, including re-opening the run, go through Session.Apply.
internal static class P2Cases
{
    public static Session? Create(StartRequest request)
    {
        if (!request.Seed.StartsWith("P2", StringComparison.Ordinal) ||
            request.Rules is not (WuxiaRules.FourteenthVersion or WuxiaRules.FifteenthVersion or WuxiaRules.SixteenthVersion or WuxiaRules.Version)) return null;
        var session = new Session(request.Character, request.Seed, request.Rules, request.Ascension);
        using var profile = RunProfile.Use(session.Profile);
        var run = session.Engine;
        run.Reset(session.Seed);
        var s = run.State;
        s.NeowAwaitingProceed = false;
        void Event(int id)
        {
            s.LastResolvedRoomType = s.CurrentNodeType = F.NodeEvent;
            s.Gold = 101;
            W.BeginEvent(s, id);
        }
        switch (session.Seed)
        {
            case "P2THEFT":
                s.CurrentNodeType = s.LastResolvedRoomType = F.NodeNormal;
                int[] deck = Enumerable.Range(0, 23).Select(i => i % 2 == 0 ? IC.StrikeIronclad : -IC.StrikeIronclad).ToArray();
                if (run.StartCombat(deck, 35 /* ThievingHopper */,
                    [], 200, 200, [], 99) != 0) throw new Exception("Theft fixture rejected");
                break;
            case "P2TREEBOOK":
            case "P2TREEMIX":
            case "P2SUNKEN":
            case "P2FRUITFIRE":
            case "P2FIRECHILD":
            case "P2COURTCAP":
            case "P2COURTCOIN":
            case "P2COURTZERO":
                s.CurrentActIndex = 0;
                s.CurrentMapCoord=(3,5);
                s.Floor=6;
                s.PlayerMaxHp=70;
                s.PlayerHp=9;
                if(session.Seed.StartsWith("P2TREE",StringComparison.Ordinal))
                {
                    s.PotionSlots[1]=W.NamedPotion("FairyInABottle");
                    if(session.Seed=="P2TREEBOOK")s.Relics.Add(new(RelicEffects.BookOfFiveRings,4));
                    else
                    {
                        s.Relics.Add(new(RelicEffects.DarkstonePeriapt));
                        s.Deck[1]=new(W.NamedCard("Shame"),false);
                    }
                    Event(F.EventWhisperingHollow);
                }
                else if(session.Seed.StartsWith("P2COURT",StringComparison.Ordinal))
                {
                    s.CurrentActIndex=2;
                    s.Floor=39;
                    Event(F.EventTrial);
                    s.EventPage=session.Seed=="P2COURTCAP"?1:2;
                    if(s.EventPage==1)
                    {
                        for(int i=1;i<s.Deck.Count;i++)s.Deck[i]=s.Deck[i] with {Upgraded=true};
                    }
                    else s.Relics.Add(new(session.Seed=="P2COURTZERO"?RelicEffects.Ectoplasm:RelicEffects.BowlerHat));
                }
                else
                {
                    if(session.Seed!="P2FIRECHILD")s.Relics.Add(new(RelicEffects.DragonFruit));
                    s.PlayerHp=session.Seed=="P2SUNKEN"?7:6;
                    Event(session.Seed=="P2SUNKEN"?F.EventSunkenStatue:F.EventThisOrThat);
                }
                break;
            case "P2SEEDBARE":
                s.PlayerMaxHp = 70;
                s.PlayerHp = 66;
                s.Deck = [new(IC.StrikeIronclad,true,Enchantment:Enchantment.Sharp,EnchantAmount:2)];
                Event(F.EventSapphireSeed);
                break;
            case "P2SOZUMAP":
                s.PlayerHp = 10;
                s.Relics.Add(new(RelicEffects.Sozu));
                Event(F.EventTheLegendsWereTrue);
                break;
            case "P2GRAFTED":
                s.PlayerMaxHp = 70;
                s.PlayerHp = 10;
                s.PotionSlots[1] = W.NamedPotion("FairyInABottle");
                for (int i=0; i<s.Deck.Count;i++) s.Deck[i]=s.Deck[i] with { Upgraded=true };
                Event(F.EventSpiritGrafter);
                break;
            case "P2STONELOCK":
                s.PotionSlots[1] = W.NamedPotion("FoulPotion");
                s.Deck = [new(IC.StrikeIronclad,
                    false,Enchantment:Enchantment.Sharp,EnchantAmount:2)];
                Event(F.EventStoneOfAllTime);
                break;
            case "P2TREE":
            case "P2TAIL":
            case "P2FAIRY":
            case "P2GRAFT":
            case "P2TRIAL":
                s.PlayerMaxHp = 70;
                s.PlayerHp = session.Seed == "P2GRAFT" ? 10 : 9;
                if (session.Seed != "P2TREE") s.PotionSlots[1] = W.NamedPotion("FairyInABottle");
                if (session.Seed is "P2TAIL" or "P2TRIAL") W.ApplyRelicPickup(s, F.RelicLizardTail);
                Event(session.Seed switch {
                    "P2TRIAL" => F.EventTrial, "P2GRAFT" => F.EventSpiritGrafter, _ => F.EventWhisperingHollow
                });
                break;
            case "P2COINKEY":
            case "P2COINKEYHAT":
            case "P2COINKEYSTOP":
            case "P2COINMEAL":
            case "P2COINMEALHAT":
            case "P2COINMEALSTOP":
            case "P2COINDIGHAT":
            case "P2COINDIGSTOP":
            {
                var id = session.Seed.StartsWith("P2COINKEY", StringComparison.Ordinal) ? F.EventTheLanternKey
                    : session.Seed.StartsWith("P2COINMEAL", StringComparison.Ordinal) ? F.EventEndlessConveyor
                    : F.EventColossalFlower;
                Event(id);
                s.Gold = 170;
                if (id == F.EventEndlessConveyor)
                {
                    s.EventValue0 = W.DishGoldenFysh;
                    s.EventValue1 = 3;
                }
                if (session.Seed.EndsWith("HAT", StringComparison.Ordinal)) s.Relics.Add(new(RelicEffects.BowlerHat));
                if (session.Seed.EndsWith("STOP", StringComparison.Ordinal)) s.Relics.Add(new(RelicEffects.Ectoplasm));
                s.Relics.Add(new(RelicEffects.DragonFruit));
                break;
            }
            case "P2CACHEBANK":
            case "P2CACHESHOP":
            case "P2CACHETREASURE":
            case "P2CACHEREST":
            case "P2CACHEELITE":
            case "P2CACHEUNKNOWN":
            case "P2CACHEEMPTY":
            {
                // Use a real edge, with a declared mark and room on the next row.
                RunMapGenerator.AdvanceToNextAct(s);
                var spot = s.MapNodes.Values.First(p => p.Row == 2 && p.Parents.Count > 0);
                spot.NodeType = session.Seed switch {
                    "P2CACHESHOP" => F.NodeShop,
                    "P2CACHETREASURE" => F.NodeRelic,
                    "P2CACHEREST" or "P2CACHEEMPTY" => F.NodeRest,
                    "P2CACHEELITE" => F.NodeElite,
                    "P2CACHEUNKNOWN" => F.NodeEvent,
                    _ => F.NodeNormal
                };
                s.CurrentMapCoord = spot.Parents.First();
                s.Phase = RunPhase.Map;
                s.AwaitingActStartNode = false;
                s.Floor = 19;
                s.Deck.Add(new(F.SpoilsMapCard, false));
                s.SpoilsMaps.Add(new(s.CurrentActIndex, spot.Col, spot.Row));
                s.Relics.Add(new(RelicEffects.MawBank));
                if (session.Seed != "P2CACHEREST") s.Relics.Add(new(RelicEffects.BowlerHat));
                if (session.Seed == "P2CACHEEMPTY") s.Relics.Add(new(RelicEffects.Ectoplasm));
                if (spot.NodeType == F.NodeEvent)
                {
                    s.UnknownMapPointMonsterOdds = s.UnknownMapPointShopOdds = -1;
                    s.UnknownMapPointTreasureOdds = s.UnknownMapPointEliteOdds = -1;
                    s.EventSequence = [F.EventBrainLeech];
                    s.EventSequenceIndex = 0;
                }
                RunMapGenerator.RefreshMapOptions(s);
                break;
            }
            case "P2MEAL":
            case "P2BAMBOO":
                Event(F.EventEndlessConveyor);
                s.EventValue0 = W.DishSuspiciousCondiment;
                s.EventValue1 = 3;
                s.Gold = 170;
                if (session.Seed == "P2BAMBOO") s.Relics.Add(new(RelicEffects.Sozu));
                else for(int i=0; i<s.UsablePotionSlotCount; i++) s.PotionSlots[i] = 2 + i;
                break;
            case "P2KEYS":
            case "P2ONEKEY":
                if (session.Seed == "P2KEYS") W.AddCardToDeck(s, new(W.NamedCard("LanternKey"), false));
                W.AddCardToDeck(s, new(W.NamedCard("LanternKey"), false));
                Event(F.EventWarHistorianRepy);
                break;
            case "P2SMOKE":
            case "P2SMOKESTOP":
            case "P2SMOKEHAT":
                s.Gold=101;
                s.CurrentNodeType=s.LastResolvedRoomType=F.NodeShop;
                if(session.Seed=="P2SMOKESTOP")s.Relics.Add(new(RelicEffects.Ectoplasm));
                if(session.Seed=="P2SMOKEHAT")s.Relics.Add(new(RelicEffects.BowlerHat));
                RunRewardGenerator.EnterShop(s);
                s.PotionSlots[0]=W.NamedPotion("FoulPotion");
                break;
            case "P2STALLDOOR":
                s.Floor = 6;
                Event(F.EventFakeMerchant);
                s.PotionSlots[0] = W.NamedPotion("FoulPotion");
                break;
            case "P2STALL":
            case "P2KEYFIGHT":
            {
                // Construct an actual pending reward page, not its contents.
                // The host repeats the same event and winning hit on reload.
                // Player choices begin with all the rewards still unclaimed.
                void Advance(int a, int target = -1)
                {
                    if (run.Step(a, target, out _, out _, out _) != 0)
                        throw new Exception("Event reward setup rejected");
                }
                if (session.Seed == "P2STALL")
                {
                    s.Floor = 6;
                    Event(F.EventFakeMerchant);
                    s.PotionSlots[0] = W.NamedPotion("FoulPotion");
                    Advance(0); // enter
                    Advance(0); // buy the first trinket before the fight
                    Advance(F.FakeMerchantThrowAction);
                }
                else
                {
                    s.CurrentActIndex = 1;
                    s.Floor = 21;
                    Event(F.EventTheLanternKey);
                    Advance(1);
                    Advance(0);
                }
                var fight = s.ActiveCombat ?? throw new Exception("Missing event fight");
                fight.Enemies = [new EnemyState { DefId = 16, Hp = 1, MaxHp = 1 }];
                fight.Hand = [new(IC.StrikeIronclad, false)];
                fight.Energy = 3;
                s.PotionRewardOdds = -1;
                Advance(0, 0);
                if (s.Phase != RunPhase.RelicReward) throw new Exception("Missing event rewards");
                break;
            }
            case "P2TENT":
                s.Phase = RunPhase.Rest;
                s.CurrentNodeType = s.LastResolvedRoomType = F.NodeRest;
                s.PlayerHp = 31;
                s.PlayerMaxHp = 80;
                s.Relics.Add(new(RelicEffects.MiniatureTent));
                s.Relics.Add(new(RelicEffects.DreamCatcher));
                break;
            case "P2HAMMER":
            case "P2STAMPSOLD":
            case "P2DAGGERSOLD":
            case "P2SOLD":
            case "P2SHOP":
                s.Gold = 1250;
                if (session.Seed == "P2SHOP") s.Relics.Add(new(RelicEffects.TheCourier));
                s.CurrentNodeType = s.LastResolvedRoomType = F.NodeShop;
                RunRewardGenerator.EnterShop(s);
                if (session.Seed == "P2SHOP")
                {
                    s.ShopRelics[0] = F.RelicMembershipCard;
                    s.ShopCosts[7] = 180;
                }
                else
                {
                    s.ShopRelics[0] = session.Seed switch {
                        "P2STAMPSOLD" => RelicEffects.RoyalStamp, "P2DAGGERSOLD" => RelicEffects.PunchDagger,
                        _ => RelicEffects.GnarledHammer
                    };
                    s.ShopCosts[7] = 225;
                    s.Deck = Enumerable.Repeat(new CardInstance(
                        session.Seed == "P2SOLD" ? IC.DefendIronclad : IC.StrikeIronclad, false), 4).ToList();
                    if (session.Seed is "P2STAMPSOLD" or "P2DAGGERSOLD")
                        s.Deck = [new(IC.StrikeIronclad,false,Enchantment:Enchantment.Sharp,EnchantAmount:2)];
                }
                break;
            case "P2THORN":
            case "P2SHIELD":
            case "P2GROW":
            case "P2MADE":
            case "P2MADEMINIONS":
            case "P2MADESLEEVES":
            case "P2MADESTATUS":
            case "P2FAN":
            case "P2BLADE":
            case "P2SINGLE":
            case "P2MIGHT":
            case "P2WITHER":
            case "P2SEALED":
            {
                s.CurrentNodeType = s.LastResolvedRoomType = F.NodeNormal;
                int[] testPotions = session.Seed == "P2MADEMINIONS" ? [W.NamedPotion("OrobicAcid")] : [];
                if (run.StartCombat(s.Deck.Select(x=>x.DefId).ToArray(),9,[],80,80,testPotions,99)!=0)
                    throw new Exception("Card fixture rejected");
                var c = s.ActiveCombat!;
                c.Energy = 5;
                c.Hand.Clear(); c.PlayerBuffs.Clear(); c.DrawPile.Clear(); c.DiscardPile.Clear();
                c.CardsDrawnThisCombat = 5;
                var target = c.Enemies[0];
                target.Hp=target.MaxHp=200; target.Block=2; target.Buffs.Clear();
                BuffSystem.Apply(target.Buffs,BuffId.Vulnerable,1);
                if (session.Seed == "P2GROW")
                {
                    BuffSystem.Apply(target.Buffs,BuffId.WitherIntensity,2);
                    c.Hand = [new(IC.Rampage,false,BonusDamage:10,Enchantment:Enchantment.Momentum,EnchantAmount:5),
                        new(275,false,BonusDamage:4),new(275,false,BonusDamage:8),new(IC.Thrash,false,BonusDamage:4),new(ST.Wither,false)];
                    c.DiscardPile = [new(299,true,BonusDamage:4),new(SI.Murder,true),new(ST.Wither,false)];
                }
                else if(session.Seed is "P2BLADE" or "P2SINGLE")
                {
                    s.Relics.Add(new(RelicEffects.WingCharm));
                    s.Relics.Add(new(F.RelicClaws));
                    c.Relics=[..s.Relics];
                    c.Hand=[new(448,false,BonusDamage:5)];
                    c.DiscardPile=[new(448,false,BonusDamage:5)];
                    if(session.Seed=="P2BLADE") BuffSystem.Apply(c.PlayerBuffs,BuffId.SeekingEdge,1);
                }
                else if(session.Seed=="P2WITHER")
                {
                    c.Hand=[new(ST.Wither,false),new(131,false)];
                    c.Enemies=[new EnemyState{DefId=KE.Aeonglass,Hp=300,MaxHp=300,MoveIndex=2}];
                    EnemyAI.ChooseIntents(c.Enemies,3,new Random(7),ascension:0);
                }
                else if(session.Seed=="P2SEALED")
                {
                    s.Deck=[new(SI.Murder,false)];
                    c.Hand=[new(SI.Murder,false),new(430,false)];
                    BuffSystem.Apply(c.PlayerBuffs,BuffId.PhantomBlades,9);
                }
                else if(session.Seed is "P2THORN" or "P2SHIELD")
                {
                    s.PlayerHp = c.PlayerHp = 41;
                    c.PlayerBlock = session.Seed == "P2SHIELD" ? 5 : 0;
                    s.Relics.Add(new(RelicEffects.RedSkull));
                    c.Relics = [..s.Relics];
                    c.Hand = [new(IC.Rampage, false)];
                    target.Buffs.Clear();
                    BuffSystem.Apply(target.Buffs, BuffId.Thorns, 5);
                }
                else if(session.Seed=="P2MIGHT")
                {
                    target.Buffs.Clear();
                    c.Hand=[new(IC.Rampage,false,BonusDamage:5)];
                    BuffSystem.Apply(c.PlayerBuffs,BuffId.Gigantification,1);
                }
                else if(session.Seed=="P2MADEMINIONS")
                    c.Hand=[new(83,false),new(83,true),new(37,false),new(37,true),new(229,false),new(229,true),new(94,false),new(110,true)];
                else if(session.Seed=="P2MADESLEEVES")
                    c.Hand=[new(42,true),new(43,true),new(249,true),new(468,true),new(281,true),new(528,true),new(264,true),new(91,true),new(180,true)];
                else if(session.Seed=="P2MADESTATUS")
                    c.Hand=[new(54,false),new(190,false),new(231,true),new(338,false),new(518,true)];
                else if(session.Seed=="P2FAN")
                    c.Hand=[new(180,false)];
                else
                    c.Hand = [new(91,false),new(91,true),new(364,false),new(364,true),new(SI.Murder,true)];
                break;
            }
            case "P2GHOST":
            case "P2EMPTYGHOST":
            case "P2ELDER0":
            case "P2ELDER37":
            case "P2ELDER100":
            case "P2ELDER101":
                s.CurrentActIndex = 1;
                s.Floor = 20;
                if (session.Seed != "P2EMPTYGHOST")
                    foreach (int id in new[]{3,67,92,93,103,142}) s.Relics.Add(new RelicInstance(id));
                s.PotionSlots[1] = W.NamedPotion("BloodPotion");
                s.PotionSlots[2] = W.NamedPotion("FairyInABottle");
                if (session.Seed.StartsWith("P2ELDER", StringComparison.Ordinal))
                {
                    Event(F.EventRanwidTheElder);
                    s.Gold = int.Parse(session.Seed["P2ELDER".Length..]);
                }
                else Event(F.EventRelicTrader);
                break;
            case "P2VERDICT":
                s.CurrentActIndex = 2;
                s.Floor = 38;
                s.CurrentMapCoord=(3,4);
                s.PlayerHp = 56;
                s.PotionSlots[1] = W.NamedPotion("FairyInABottle");
                W.ApplyRelicPickup(s, F.RelicLizardTail);
                if (s.Continuity != null) s.Continuity.Milestones.AddRange([1,2,3,4]);
                Event(F.EventTrial);
                break;
            case "P2FIELD":
            case "P2COPYFIELD":
            case "P2CHOIR":
            case "P2GRAVE":
            case "P2WISP":
            case "P2PUNCH":
            case "P2CHEST":
            case "P2RESTCURSE":
            case "P2WELL":
            case "P2CLUMSY":
            case "P2ECHO1":
            case "P2ECHO2":
            case "P2ECHO3":
            case "P2COURT1":
            case "P2COURT2":
            case "P2COURT3":
                s.CurrentActIndex = 2;
                s.Floor = 38;
                if (session.Seed == "P2GRAVE") s.Deck.Add(new(W.NamedCard("Afterlife"),false));
                if (session.Seed == "P2COPYFIELD") s.Relics.Add(new(RelicEffects.BingBong));
                if (session.Seed.StartsWith("P2ECHO",StringComparison.Ordinal))
                {
                    var chain = session.Seed[^1] switch {
                        '1' => "echo:family:distance", '2' => "echo:transport:bargain", _ => "echo:informer:receipt"
                    };
                    s.Continuity!.PendingStory = chain;
                    s.Continuity.Facts.Add(new(chain.Split(':')[1],0,false,
                        chain=="echo:informer:receipt"?2:1,chain=="echo:informer:receipt"?21:7));
                }
                Event(session.Seed switch {
                    "P2FIELD" or "P2COPYFIELD" => F.EventFieldOfManSizedHoles,
                    "P2CHOIR" => F.EventLuminousChoir, "P2GRAVE" => F.EventGraveOfTheForgotten,
                    "P2WISP" => F.EventLostWisp, "P2PUNCH" => F.EventPunchOff, "P2CHEST" => F.EventSunkenTreasury,
                    "P2RESTCURSE" => F.EventUnrestSite, "P2WELL" => F.EventWellspring, "P2CLUMSY" => F.EventThisOrThat,
                    "P2COURT1" or "P2COURT2" or "P2COURT3" => F.EventTrial, _ => F.EventCrystalSphere
                });
                if (session.Seed.StartsWith("P2COURT",StringComparison.Ordinal)) s.EventPage=session.Seed[^1]-'0';
                break;
            case "P2SHEARS":
            case "P2ENGRAVED":
                s.NeowOptions[0] = F.RelicPreciseScissors;
                if (session.Seed=="P2ENGRAVED")
                {
                    s.Deck[0] = s.Deck[0] with { Upgraded = true };
                    s.Deck[1] = s.Deck[1] with { Enchantment = Enchantment.Sharp, EnchantAmount = 2 };
                    s.Deck[4] = s.Deck[4] with { Enchantment = Enchantment.Sharp, EnchantAmount = 1 };
                    s.Deck.Add(new(W.NamedCard("Rampage"),false,BonusDamage:5));
                    s.Deck.Add(new(W.NamedCard("Rampage"),false,BonusDamage:10));
                }
                break;
            case "P2BOOK":
            case "P2INFBOOK":
            case "P2FAMILYLOSS":
            case "P2TEACHERLOSS":
            case "P2ROUTELOSS":
            case "P2LESSON":
            case "P2MASTER":
            case "P2TRADEGAP":
            case "P2HERBS":
            case "P2FULLHERBS":
            case "P2SHELTER":
            case "P2TRAIN":
            case "P2DRYFIRE":
            case "P2DRYROAD":
            case "P2DRYHERBS":
            case "P2DRYTRAIN":
            case "P2TWINBOX":
            {
                string story=session.Seed switch {
                    "P2BOOK"=>"echo:school:fellowship", "P2INFBOOK"=>"echo:informer:allies",
                    "P2FAMILYLOSS" or "P2DRYFIRE"=>"root:family","P2ROUTELOSS" or "P2DRYROAD"=>"root:transport",
                    "P2TEACHERLOSS" or "P2LESSON"=>"root:school", "P2MASTER" or "P2TRADEGAP"=>"echo:school:divided",
                    "P2SHELTER"=>"echo:family:shelter", "P2TRAIN" or "P2DRYTRAIN"=>"echo:transport:joined",
                    "P2TWINBOX"=>"echo:transport:crossing", _=>"root:informer"
                };
                if(session.Seed is "P2DRYFIRE" or "P2DRYROAD")s.Relics.Add(new(RelicEffects.Ectoplasm));
                if(session.Seed is "P2DRYHERBS" or "P2DRYTRAIN")s.Relics.Add(new(RelicEffects.Sozu));
                if(session.Seed=="P2TWINBOX")s.Relics.Add(new(RelicEffects.BingBong));
                s.CurrentActIndex=story=="root:informer"?1:story.StartsWith("root:",StringComparison.Ordinal)?0:2;
                if(session.Seed.EndsWith("LOSS",StringComparison.Ordinal))s.PlayerHp=1;
                s.Floor=new[]{6,21,38}[s.CurrentActIndex];
                s.CurrentMapCoord=(3,new[]{5,3,4}[s.CurrentActIndex]);
                var c=s.Continuity!;
                if (story.StartsWith("echo:",StringComparison.Ordinal))
                {
                    string chain=story.Split(':')[1];
                    c.PendingStory=story;
                    c.Facts.Add(new JourneyFact(chain,chain=="school"?0:1,true,chain=="informer"?2:1,chain=="informer"?21:6)
                        {Station=chain=="informer"?3:5});
                    if(session.Seed=="P2DRYTRAIN")c.Facts.Add(new JourneyFact("family",1,true,1,9){Station=8});
                }
                if(session.Seed is "P2BOOK" or "P2INFBOOK")
                {
                    s.Deck.Add(new(W.NamedCard("DaggerSpray"),true));
                    s.Deck.Add(new(W.NamedCard("DefendIronclad"),false));
                    s.Deck.Add(new(W.NamedCard("Inflame"),false));
                }
                if(session.Seed=="P2TRADEGAP")
                {
                    c.Facts.Add(new JourneyFact("transport",0,false,1,9){Station=8});
                    s.PotionSlots[0]=0;
                    s.PotionSlots[1]=W.NamedPotion("BloodPotion");
                    s.PotionSlots[2]=W.NamedPotion("FairyInABottle");
                }
                if(session.Seed is "P2FULLHERBS" or "P2MASTER")
                    for(int i=0;i<s.UsablePotionSlotCount;i++)s.PotionSlots[i]=W.NamedPotion("BloodPotion");
                Event(session.Seed switch{
                    "P2BOOK" or "P2INFBOOK"=>F.EventSelfHelpBook,
                    "P2FAMILYLOSS" or "P2DRYFIRE" or "P2TWINBOX"=>F.EventThisOrThat,
                    "P2ROUTELOSS" or "P2DRYROAD"=>F.EventJungleMazeAdventure,
                    "P2TEACHERLOSS" or "P2LESSON"=>F.EventBrainLeech, "P2MASTER" or "P2TRADEGAP"=>F.EventTheFutureOfPotions,
                    _=>F.EventPotionCourier
                });
                break;
            }
            case "P2NORTH":
            case "P2SOUTH":
            case "P2WITHYU":
            case "P2ENDED":
            case "P2RELIEF":
            case "P2INHERIT":
            case "P2REPLACE":
            case "P2FERRY":
            case "P2ROAD":
            {
                // Hold only the previous chapters fixed. The UI advances the
                // current scene and, at the ferry, submits the last reward.
                JourneyContinuityRules.Inherit(s, request.Continuity);
                var log=s.Continuity!;
                int act=session.Seed=="P2NORTH"?2:3;
                while (s.CurrentActIndex+1<act) RunMapGenerator.AdvanceToNextAct(s);
                int origin=act==2?18:34;
                s.Floor=origin;
                s.CurrentMapCoord=(3,0);
                log.Milestones=Enumerable.Range(1,(act-1)*2).ToList();
                if(session.Seed is "P2WITHYU" or "P2RELIEF")
                    log.Facts.Add(new JourneyFact("informer",1,true,2,23){Station=5,BossStation=15});
                if(session.Seed is "P2NORTH" or "P2SOUTH" or "P2WITHYU")
                {
                    s.Phase=RunPhase.Ancient;
                    break;
                }
                if(session.Seed is "P2FERRY" or "P2ROAD")
                {
                    int row=session.Seed=="P2FERRY"?RunMapGenerator.BossRow(s):8;
                    s.Floor=origin+row-1;
                    s.CurrentMapCoord=(3,row-1);
                    s.Phase=RunPhase.Map;
                    s.AwaitingActStartNode=true;
                    s.PlayerHp=1;
                    s.Relics.Clear();
                    Array.Clear(s.PotionSlots);
                    s.MapNodeTypes[0]=session.Seed=="P2FERRY"?F.NodeBoss:F.NodeNormal;
                    s.MapChoices[0]=session.Seed=="P2FERRY"?s.Acts[2].BossEncounterId:3;
                    s.MapOptionCoords[0]=(3,row);
                    break;
                }
                if(session.Seed is "P2RELIEF" or "P2REPLACE")
                {
                    log.History.Add(new PursuitBattle(log.Generation,3,43,9,"","Attack",472,7,30,true,false)
                        { Station=9 });
                    if(++log.Defeats==3){log.Generation++;log.Defeats=0;}
                    log.Memory="Attack";log.LastCard=472;
                }
                s.CurrentNodeType=s.LastResolvedRoomType=F.NodeBoss;
                s.Floor=origin+RunMapGenerator.BossRow(s);
                s.CurrentMapCoord=(3,RunMapGenerator.BossRow(s));
                s.LastPlayerWon=true;
                s.Phase=RunPhase.RelicReward;
                s.PlayerHp=13;
                s.RewardGold=10;
                break;
            }
            default: return null;
        }
        foreach (var move in request.Actions ?? []) session.Apply(move.Action, move.Target);
        return session;
    }
}

