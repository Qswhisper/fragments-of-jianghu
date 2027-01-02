using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;
using CardEffects = Sts2Emulator.Core.Effects.CardEffects;
using RelicEffects = Sts2Emulator.Core.Effects.RelicEffects;

namespace KGame.Runtime;

public class Session(string character, string seed, string rules=WuxiaRules.LegacyVersion, int ascension=0)
{
    const int FoulPotionGold = 100;
    public string Id {get;}=Guid.NewGuid().ToString("N");
    public string Character {get;}=character;
    public string Seed {get;}=seed;
    public string Rules {get;}=rules;
    public int Ascension {get;}=ascension is >=0 and <=10 ? ascension : throw new ArgumentOutOfRangeException(nameof(ascension));
    public RunProfile Profile => RunProfile.For(Character, WuxiaRules.Revision(Rules), Ascension);
    public int Revision {get;private set;}
    public RunEngine Engine {get;private set;}=new();
    public List<Move> Actions {get;}=[];
    readonly Dictionary<EnemyState,(int serial,int id)> actors = new(ReferenceEqualityComparer.Instance);
    int nextActor;
    int Actor(EnemyState e) { if(!actors.TryGetValue(e,out var value)||value.serial!=e.MemberSerial) actors[e]=value=(e.MemberSerial,++nextActor); return value.id; }
    void SyncActors() { if(Engine.State.ActiveCombat is {} c) foreach(var e in c.Enemies) Actor(e); }
    internal Action<string, CombatState, EnemyState?>? ReviewFrame { get; set; }
    void ObserveActorOrder(string kind, CombatState fight, EnemyState? subject)
    {
        // Match the exact visitation order in a rendered frame, including
        // summons and enemies removed again before the action is over.
        if (subject != null) Actor(subject);
        foreach (var enemy in fight.Enemies) Actor(enemy);
        ReviewFrame?.Invoke(kind, fight, subject);
    }
    (int Last, int[]? Ids) ActorCheckpoint() =>
        (nextActor, Engine.State.ActiveCombat?.Enemies.Select(e => actors[e].id).ToArray());
    void Rollback(RunEngine backup, (int Last, int[]? Ids) checkpoint)
    {
        Engine = backup;
        nextActor = checkpoint.Last;
        actors.Clear();
        // Only a real rollback makes the cloned enemies live. Successful
        // moves never keep a reference to the abandoned backup roster.
        if (backup.State.ActiveCombat is { } c && checkpoint.Ids is { } ids)
            for (int i = 0; i < Math.Min(c.Enemies.Count, ids.Length); i++)
                actors[c.Enemies[i]] = (c.Enemies[i].MemberSerial, ids[i]);
        LastTrace.Clear();
    }
    readonly List<object> LastTrace=[];
    // Display-only facts rebuilt from the same moves when resuming a run.
    object? opening;
    object? defeat;
    object? defeatEvent;
    // Session-local opening rosters. The carry keeps only its established history,
    // so older battles without a witnessed roster never acquire invented opponents.
    readonly List<object> pursuitOpenings=[];
    // Only the room that actually consumed the crucible effect gets this caption.
    // Replaying moves reconstructs it, including on a save made inside the room.
    bool emptyChest;
    void ObserveFight(RunState previous, int action)
    {
        var now=Engine.State;
        emptyChest = WuxiaRules.Revision14 && now.Phase == RunPhase.Treasure &&
            !previous.SilverCrucibleChestOpened && now.SilverCrucibleChestOpened;
        if (WuxiaRules.Revision14 && now.Phase==RunPhase.Complete && !now.LastPlayerWon &&
            previous.Phase is RunPhase.Event or RunPhase.TransformSelect)
        {
            string? key = previous.PendingSelectionEventEntry ??
                (previous.EventId > 0 ? Catalog.EventKey(previous.EventId) : null);
            if (!string.IsNullOrEmpty(key))
            {
                var context = previous.Continuity;
                string story = context is { ActiveEvent: > 0 } && context.StoryFloor==previous.Floor &&
                    Catalog.EventKey(context.ActiveEvent)==key ? context.ActiveStory : "";
                // A fatal dig can still yield an item. Name it only for a single
                // verified addition, never by guessing from the last inventory slot.
                var dug = previous.EventId == RunConstants.EventTrashHeap && action == 0;
                int? found = dug && now.Relics.Count == previous.Relics.Count + 1 &&
                    previous.Relics.Select(r=>r.DefId).SequenceEqual(now.Relics.Take(previous.Relics.Count).Select(r=>r.DefId))
                    ? now.Relics[^1].DefId : null;
                defeatEvent = new { key, story, page=previous.EventPage, hpBefore=previous.PlayerHp, dug, found,
                    verdict=previous.EventId==RunConstants.EventTrial && previous.EventPage==4 };
            }
        }
        // The tenth warrant switches bosses without leaving Combat. A defeat
        // against the second party must name that party and its own opening HP.
        bool secondGate=WuxiaRules.Revision14 && !previous.SecondBossStarted && now.SecondBossStarted;
        if ((previous.Phase!=RunPhase.Combat || secondGate) && now.Phase==RunPhase.Combat && now.ActiveCombat is {} c)
            opening=new {hp=c.PlayerHp,isElite=c.IsEliteCombat,isBoss=now.CurrentNodeType==RunConstants.NodeBoss,
                foes=c.Enemies.Select((e,i)=>new {id=e.DefId,member=e.MemberSerial,slot=e.Slot<0?i:e.Slot}).ToArray()};
        if (previous.Phase==RunPhase.Combat && now.Phase!=RunPhase.Combat)
        {
            if (now.Phase==RunPhase.Complete && !now.LastPlayerWon && opening!=null && previous.ActiveCombat is {} last)
                defeat=new {opening,turn=last.Turn+1,hpBefore=last.PlayerHp};
            // The history is append-only during play. An elite-shaped event fight
            // need not count as a pursuit encounter.
            if (WuxiaRules.Revision14 && opening!=null && now.Continuity is { } journey &&
                previous.Continuity is { } before && journey.History.Count==before.History.Count+1)
            {
                var record=journey.History[^1];
                pursuitOpenings.Add(new { index=before.History.Count, record.Act, record.Floor,
                    record.Generation, record.Encounter, opening });
            }
            opening=null;
        }
    }
    static readonly JsonSerializerOptions SnapshotOptions = new(){IncludeFields=true,Converters={new JsonStringEnumConverter()}};
    object EnemyView(EnemyState e, int i, EnemyIntentForecast move) {
        var effects=IntentView.Effects(e,move);
        var intent=new {
            type=move.Visible?e.CurrentIntent.Type.ToString():IntentType.Unknown.ToString(),
            damage=move.Damage,perHit=move.PerHit,hits=move.Hits,hitDamage=move.HitDamage,attacks=move.Attacks,
            block=move.Block,ifEndNow=move.IfEndNow,effects=effects.Primary
        };
        var view=new {
            index=i,actor=Actor(e),slot=e.Slot < 0 ? i : e.Slot,member=e.MemberSerial,id=e.DefId,
            name=Data.Enemies.Get(e.DefId).Name,hp=e.Hp,maxHp=e.MaxHp,block=e.Block,buffs=e.Buffs.ToArray(),intent,
            secondary=move.Visible&&e.SecondaryIntent is {} secondary
                ?new {secondary.Type,secondary.Magnitude,secondary.Hits,secondary.CarriesDamage,effects=effects.Secondary}:null
        };
        if(EnemyAI.HeldCard(e) is not {} held)return view;
        var original=RunRewardGenerator.OriginalOfTheft(Engine.State,held);
        var node=JsonSerializer.SerializeToNode(view,RunApi.Json)!.AsObject();
        node["stolenCard"]=JsonSerializer.SerializeToNode(Card(original??held),RunApi.Json);
        node["stolenPermanent"]=original.HasValue;
        node["escapeNext"]=EnemyAI.EscapeAnnounced(e);
        return node;
    }
    // Rebuilt from the accepted action on replay. Drinking or discarding another
    // item while reading this page must not change the cost of the choice.
    object? eventSettlement;
    // Presentation only. Reconstructed from accepted moves, including a mandatory
    // choice and the player using a different potion on the result screen.
    readonly List<object> eventRescues = [];
    void RememberRescue(RunState before, RunState after, int action)
    {
        if (!WuxiaRules.Revision14) return;
        if (after.Phase is RunPhase.Map or RunPhase.Ancient or RunPhase.Combat
            || after.CurrentActIndex != before.CurrentActIndex || after.Floor != before.Floor)
            eventRescues.Clear();
        EventPrice? quote=EventHealth.Pending(before) is { } pending ? EventPrice.Of(pending) : HealthPrice(before,action);
        if (quote is not { } q) return;
        if(before.PendingSelectionEventEntry=="WHISPERING_HOLLOW" && (uint)action<(uint)before.Deck.Count)
            q=HollowPrices(before,q.Loss)?[action]??q;
        int potion = q.PotionSlot < 0 ? 0 : before.PotionSlots[q.PotionSlot];
        if (q.Tail != 0 && after.UsedUpRelics.Contains(q.Tail)
            || potion != 0 && after.PotionSlots[q.PotionSlot] != potion)
            eventRescues.Add(new { q.Loss, remaining=q.Remaining-q.AfterGain, q.Tail, potion });
    }
    int? restUpgradeIndex;
    static object? EventSettlement(RunState before, RunState after, int action) {
        if(before.Phase!=RunPhase.Event || after.EventId!=RunConstants.EventResultPending)return null;
        var gains=new { hp=after.PlayerHp-before.PlayerHp, maxHp=after.PlayerMaxHp-before.PlayerMaxHp, gold=after.Gold-before.Gold };
        if (WuxiaRules.Revision14 && action is >=0 and <3 &&
            before.EventId is RunConstants.EventRelicTrader or RunConstants.EventRanwidTheElder)
        {
            bool elder = before.EventId == RunConstants.EventRanwidTheElder;
            int slot = elder && action == 0 ? RunNonCombatEffects.ElderPotionSlot(before) : -1;
            int index = elder ? action == 2 ? before.EventValue0 ?? -1 : -1
                : before.EventRelicStock is { } stock && stock.Count > action ? stock[action] : -1;
            if (!elder && index < 0) return null;
            return new {
                key=Catalog.EventKey(before.EventId), trade=true, action, slot,
                potion=slot < 0 ? 0 : before.PotionSlots[slot],
                paid=elder && action==1 ? RunNonCombatEffects.ElderGoldPrice(before) : (int?)null,
                relic=index < 0 ? 0 : before.Relics[index].DefId,
                received=after.Relics.Skip(before.Relics.Count - (index < 0 ? 0 : 1)).Select(r=>r.DefId).ToArray(), gains
            };
        }
        if(before.EventId==RunConstants.EventStoneOfAllTime && action==0) {
            int slot=RunNonCombatEffects.StonePaymentSlots(before).First(i=>after.PotionSlots[i]==0);
            return new { key="STONE_OF_ALL_TIME", option="LIFT", slot, potion=before.PotionSlots[slot], gains };
        }
        if(before.EventId==RunConstants.EventReflections && action==1)
            return new { key="REFLECTIONS", option="SHATTER", copies=before.Deck.Count, curses=after.Deck.Count-2*before.Deck.Count, gains };
        return null;
    }
    // Pricing has to follow the same order as payment. A card can heal on
    // entry, and a gold reward can arrive either side of the HP cost.
    // Only exposed resources are projected. No reward or RNG roll is probed.
    sealed record EventPrice(int Loss,int Remaining,int Tail,int PotionSlot,int BeforeGain,int AfterGain)
    {
        public static EventPrice Of(EventHealth.Consequence q,int before=0,int after=0) =>
            new(q.Loss,q.Remaining+after,q.Tail,q.PotionSlot,before,after);
    }

    static EventPrice? HealthPrice(RunState s,int action)
    {
        if (EventHealth.Preview(s,action) is not { } cost) return null;
        if (s.EventId is RunConstants.EventSunkenStatue or RunConstants.EventThisOrThat or
            RunConstants.EventDenseVegetation or RunConstants.EventJungleMazeAdventure)
        {
            var projected=s.Clone();
            bool first=s.EventId==RunConstants.EventSunkenStatue;
            if (!first) EventHealth.Lose(projected,cost.Loss);
            int original=projected.PlayerHp;
            int gold=s.EventId switch
            {
                RunConstants.EventSunkenStatue => RunNonCombatEffects.SunkenStatueGold(projected),
                RunConstants.EventThisOrThat => RunNonCombatEffects.ThisOrThatGold(projected),
                RunConstants.EventDenseVegetation => RunNonCombatEffects.DenseVegetationGold(projected),
                _ => RunNonCombatEffects.JungleMazeSoloGold(projected)
            };
            RunNonCombatEffects.GainGold(projected,gold);
            int gain=projected.PlayerHp-original;
            return first ? EventPrice.Of(EventHealth.Preview(projected,action)!.Value,gain)
                         : EventPrice.Of(cost,after:gain);
        }
        return EventPrice.Of(cost);
    }

    // A transformation keeps the curse pool separate. All additions from
    // one pool have identical HP hooks. Use a representative, never the roll.
    static EventPrice[]? HollowPrices(RunState s, int loss)
    {
        if (s.Deck.Count==0 || !s.Relics.Any(r=>r.DefId is RelicEffects.BookOfFiveRings
            or RelicEffects.DarkstonePeriapt or RelicEffects.DragonFruit)) return null;
        var byCard=new Dictionary<int,EventPrice>();
        var byAddition=new Dictionary<int,EventPrice>();
        return s.Deck.Select(card=>{
            int id=Math.Abs(card.DefId);
            if(byCard.TryGetValue(id,out var known))return known;
            var pool=RunRewardGenerator.TransformOptionsFor(id);
            int kind=pool.Length==0 ? 0 : Data.Cards.Get(pool[0]).Type==CardType.Curse ? 2 : 1;
            if(!byAddition.TryGetValue(kind,out var price))
            {
                var projected=s.Clone();
                projected.Phase=RunPhase.TransformSelect;
                projected.PendingSelectionFollowUpHpLoss=loss;
                if(kind!=0)RunNonCombatEffects.AddCardToDeck(projected,new CardInstance(pool[0],false));
                price=EventPrice.Of(EventHealth.Pending(projected)!.Value,projected.PlayerHp-s.PlayerHp);
                byAddition.Add(kind,price);
            }
            return byCard[id]=price;
        }).ToArray();
    }

    static EventPrice PickPrice(JsonObject node,EventPrice basic,EventPrice[]? quotes)
    {
        if(quotes is not { Length: >0 })return basic;
        if(quotes.All(e=>e==quotes[0]))return quotes[0];
        // Warn before entry whenever any pick ends the run or spends a rescue.
        // Within the picker each card has its own price at its actual index.
        node["healthByPick"]=JsonSerializer.SerializeToNode(quotes, RunApi.Json);
        return quotes.FirstOrDefault(e=>e.Remaining==0) ??
            quotes.FirstOrDefault(e=>e.PotionSlot>=0||e.Tail!=0) ?? quotes.MinBy(e=>e.Remaining)!;
    }

    object EventInfo(RunState s) {
        var node=JsonSerializer.SerializeToNode(new{id=s.EventId,key=Catalog.EventKey(s.EventId),page=s.EventPage,value0=s.EventValue0,value1=s.EventValue1,offer=s.EventRandomOffer,dolls=s.EventId==RunConstants.EventDollRoom && s.EventPage>0?s.EventRandomOffer:[],cost=s.EventId==RunConstants.EventTabletOfTruth?RunNonCombatEffects.TabletOfTruthCost(s):0},RunApi.Json)!.AsObject();
        if (WuxiaRules.Revision14 && s.Phase == RunPhase.Event)
        {
            if (s.EventId == RunConstants.EventCrystalSphere && WuxiaRules.Revision17)
                node["search"] = JsonSerializer.SerializeToNode(new {
                    cash = CrystalSphereGame.CashWork, credit = CrystalSphereGame.CreditWork,
                    lift = CrystalSphereGame.LiftCost, pick = CrystalSphereGame.PickCost
                }, RunApi.Json);
            if (s.EventId == RunConstants.EventRelicTrader && s.EventRelicStock is { } stock)
                node["trade"] = JsonSerializer.SerializeToNode(new {
                    relics=stock.Select(i=>s.Relics[i].DefId).ToArray()
                }, RunApi.Json);
            if (s.EventId == RunConstants.EventRanwidTheElder)
                node["trade"] = JsonSerializer.SerializeToNode(new {
                    price=RunNonCombatEffects.ElderGoldPrice(s), slot=RunNonCombatEffects.ElderPotionSlot(s),
                    relic=s.EventValue0 is int i && i>=0 ? s.Relics[i].DefId : 0
                }, RunApi.Json);
            // Quote each gain separately from the price. Applying GainGold just to
            // read an offer could also trigger relics, even when the net change is zero.
            int? prize = s.EventId switch
            {
                RunConstants.EventTheLanternKey when s.EventPage == 0 => 100,
                RunConstants.EventEndlessConveyor when s.EventValue0 == RunNonCombatEffects.DishGoldenFysh => 75,
                RunConstants.EventColossalFlower => RunConstants.ColossalFlowerPrizes[s.EventPage],
                _ => null
            };
            if (prize is int coins)
                node["goldGain"] = RelicEffects.ModifyGoldGained(s.Relics, coins);
            if (s.EventId == RunConstants.EventColossalFlower && s.EventPage + 1 < RunConstants.ColossalFlowerPrizes.Length)
                node["deeperGoldGain"] = RelicEffects.ModifyGoldGained(s.Relics, RunConstants.ColossalFlowerPrizes[s.EventPage + 1]);
            var burdens = Enumerable.Range(0,2).Select(a => RunNonCombatEffects.EventBurden(s,a)).ToArray();
            if (burdens.Any(id=>id>0))
            {
                var values = burdens.Select((id,a) => id<=0 ? null : new {
                    card=Card(RunNonCombatEffects.PreviewDeckAddition(s,new CardInstance(id,false))),
                    count=RunNonCombatEffects.CopiesDeckAddition(s)?2:1,
                    upgrades=s.EventId==RunConstants.EventTrial && s.EventPage==1 && a==1
                        ? Math.Min(2,s.Deck.Count(c=>RunConstants.IsRunCardUpgradable(c))) : 0,
                    gold=s.EventId==RunConstants.EventTrial && s.EventPage==2 && a==1
                        ? RelicEffects.ModifyGoldGained(s.Relics,300)
                        : s.EventId==RunConstants.EventSunkenTreasury && a==1 ?
                            RelicEffects.ModifyGoldGained(s.Relics,RunNonCombatEffects.SunkenTreasuryLargeChestGold(s.Clone())) : 0,
                    remove=s.EventId is RunConstants.EventFieldOfManSizedHoles or RunConstants.EventLuminousChoir
                        ? Math.Min(2,s.Deck.Count(RunNonCombatEffects.Removable))
                        : s.EventId == RunConstants.EventWellspring ? 1 : 0
                });
                node["burdens"]=JsonSerializer.SerializeToNode(values, RunApi.Json);
            }
            var prices = Enumerable.Range(0,3).Select(a => HealthPrice(s, a)).ToArray();
            if(s.EventId==RunConstants.EventWhisperingHollow && prices[1] is { } hollow)
                prices[1]=PickPrice(node,hollow,HollowPrices(s,hollow.Loss));
            if (prices.Any(value => value!=null)) node["healthCosts"] = JsonSerializer.SerializeToNode(prices, RunApi.Json);
        }
        // During a mandatory pick a player can still drink or discard a potion.
        // Quote the cost against the current belt, including after re-opening.
        if (WuxiaRules.Revision14 && EventHealth.Pending(s) is { } pending)
        {
            var basic=EventPrice.Of(pending);
            var prices=s.PendingSelectionEventEntry=="WHISPERING_HOLLOW" ? HollowPrices(s,pending.Loss) : null;
            node["pendingHealth"] = JsonSerializer.SerializeToNode(PickPrice(node,basic,prices),RunApi.Json);
        }
        if (s.Phase == RunPhase.Event && eventRescues.Count > 0)
            node["rescues"] = JsonSerializer.SerializeToNode(eventRescues, RunApi.Json);
        if (WuxiaRules.Revision17 && s.EventId == RunConstants.EventCrystalSphere &&
            s.Phase == RunPhase.RelicReward && s.CurrentNodeType == RunConstants.NodeEvent)
        {
            node["searchQueue"] = JsonSerializer.SerializeToNode(new {
                gold = (s.RewardGold > 0 ? 1 : 0) + s.PendingGoldRewards.Count,
                medicine = (s.RewardPotion > 0 ? 1 : 0) + s.PendingPotionRewards.Count,
                cards = (s.RewardCardPending ? 1 : 0) + s.CardOfferQueue.Count,
                noGold = RelicEffects.ModifyGoldGained(s.Relics,10) == 0
            }, RunApi.Json);
        }
        if(s.EventId==RunConstants.EventResultPending && eventSettlement!=null)
            node["settlement"]=JsonSerializer.SerializeToNode(eventSettlement,RunApi.Json);
        if(s.EventId==RunConstants.EventReflections) {
            // Reading an option may not roll its sibling's draws or trigger a relic.
            int curses=RunNonCombatEffects.CopiesDeckAddition(s)?2:1;
            node["shatter"]=JsonSerializer.SerializeToNode(new { copies=s.Deck.Count, curses },RunApi.Json);
        }
        if(s.EventId==RunConstants.EventStoneOfAllTime)node["stoneRandom"]=WuxiaRules.Revision13;
        if(WuxiaRules.Revision14 && s.EventId is RunConstants.EventSpiritGrafter or RunConstants.EventSapphireSeed)
            node[s.EventId==RunConstants.EventSpiritGrafter?"graftHasTarget":"seedHasTarget"] =
                RunNonCombatEffects.CanBeginDeckSelection(s,DeckSelection.Upgrade,0);
        if(s.EventId==RunConstants.EventColorfulPhilosophers)node["offerKeys"]=JsonSerializer.SerializeToNode(Engine.ColorfulPhilosopherOffers().Select(o=>o.Key),RunApi.Json);
        return node;
    }
    object CombatView(CombatState c, Dictionary<EnemyState, (int Serial, EnemyIntentForecast Move)>? duringAction=null) {
        // A trace follows one committed action. Freeze the announced moves at
        // its opening, instead of rerunning the rest of the enemy turn on
        // every animation frame. A new decision gets a fresh projection.
        var forecast=duringAction??new();
        if(forecast.Count==0 || c.Enemies.Any(e=>
            !forecast.TryGetValue(e,out var saved) || saved.Serial!=e.MemberSerial))
        {
            var moves=EnemyIntentForecast.Project(c);
            forecast.Clear();
            for(int i=0;i<moves.Length;i++)
                forecast[c.Enemies[i]]=(c.Enemies[i].MemberSerial,moves[i]);
        }
        var selection=c.PendingSelection; var selected=selection==null?[]:SelectionCards(c,selection);
        object InHand(CardInstance x) {
            var shown=Card(x,c);
            if (shown is JsonObject row)
            {
                if (x.Bound) row["bound"] = true;
                if (WuxiaRules.Revision14 && duringAction is null && selection is null &&
                    CardEffects.FirstHitForecast(c,x) is { } first)
                {
                    row["firstHits"] = JsonSerializer.SerializeToNode(first.Hits,RunApi.Json);
                    row["firstLoss"] = JsonSerializer.SerializeToNode(first.Loss,RunApi.Json);
                }
            }
            return shown;
        }
        var result = new {
                potionReserve=c.PotionReserve,infernoReserve=c.InfernoReserve.ToArray(),facing=BuffSystem.Get(c.PlayerBuffs,BuffId.Surrounded), hp=c.PlayerHp,maxHp=c.PlayerMaxHp,gold=c.PlayerGold,turn=c.Turn,energy=c.Energy,maxEnergy=c.MaxEnergy,block=c.PlayerBlock,buffs=c.PlayerBuffs.ToArray(),
                hand=c.Hand.Select(InHand).ToArray(),draw=c.DrawPile.Select(x=>Card(x,DefectContent.Enabled?c:null)).OrderBy(x=>JsonSerializer.Serialize(x)).ToArray(),discard=c.DiscardPile.Select(x=>Card(x,DefectContent.Enabled?c:null)).ToArray(),exhaust=c.ExhaustPile.Select(x=>Card(x,DefectContent.Enabled?c:null)).ToArray(),
                enemies=c.Enemies.Select((e,i)=>EnemyView(e,i,forecast[e].Move)),
                selection=selection==null?null:new {kind=selection.Kind.ToString(),source=selection.SourceCardDefId,amount=selection.Amount,skippable=selection.Skippable,cards=selected},
                encounter=c.EncounterId,isElite=c.IsEliteCombat,isBoss=Engine.State.CurrentNodeType==RunConstants.NodeBoss
            };
        if(RunProfile.Current.AdaptationRevision<7)return result;
        var node=JsonSerializer.SerializeToNode(result,RunApi.Json)!.AsObject();node["stars"]=c.Stars;
        // Turn limits outlive the last visible log entry and can include automatic plays.
        if (BuffSystem.Get(c.PlayerBuffs, BuffId.Ringing) > 0)
            node["ringingUsed"] = c.CardPlaysThisTurn > 0;
        if (c.BoundCardPlayedThisTurn) node["boundUsed"] = true;
        if(WuxiaRules.Revision14)node["witherDamage"]=CardEffects.WitherDamage(c);
        if(RunProfile.Current.AdaptationRevision>=8)
        {
            node["prepared"]=JsonSerializer.SerializeToNode(new {
                capacity=c.OrbCapacity,baseSlots=c.BaseOrbSlots,focus=BuffSystem.Get(c.PlayerBuffs,BuffId.Focus),
                queue=c.Orbs.Select((o,i)=>{var values=Sts2Emulator.Core.Effects.CardEffects.OrbDisplayValues(c,o);return new {order=i+1,type=o.Type.ToString(),passive=values.Passive,evoke=values.Evoke,stored=o.EvokeValue,remaining=o.PassiveValue};}).ToArray()
            },RunApi.Json);
        }
        return node;
    }
    // A pre-r13 save can reach a shop with an unanswered Sea Glass grid.
    // Keep every recorded move unchanged. A new, explicit recovery move resolves
    // just that grid; the current shop (including any paid removal) stays open.
    const int RecoverOffer = 3000;
    static bool CanRecoverOffer(RunState s) =>
        WuxiaRules.Active && !WuxiaRules.Revision13 && s.PendingOfferOptional &&
        s.PendingOffer.Length > 0 && s.PendingOfferPicks == s.PendingOffer.Length &&
        (s.Phase == RunPhase.Shop || s.Phase == RunPhase.TransformSelect &&
            s.PendingSelectionReturn == SelectionReturn.Shop && s.PendingSelectionKind == DeckSelection.Remove);

    public void Apply(int action,int target) => ApplyCore(action, target, captureTrace: true);
    internal void ApplyHistory(int action,int target) => ApplyCore(action, target, captureTrace: false);
    void ApplyCore(int action,int target,bool captureTrace)
    {
        // A rejected request after the ending must leave the final view intact.
        if(Engine.State.Phase==RunPhase.Complete) throw new InvalidOperationException("Run is complete");
        SyncActors(); LastTrace.Clear();
        if(action>=1000 && action<1100) {
            var slot=action-1000;
            var fight=Engine.State.Phase==RunPhase.Combat?Engine.State.ActiveCombat:null;
            var belt=fight?.PotionSlots??Engine.State.PotionSlots;
            if(slot>=(fight?.UsablePotionSlotCount??Engine.State.UsablePotionSlotCount) || belt[slot]==0) throw new InvalidOperationException("Empty potion slot");
            belt[slot]=0;
            if(Engine.State.Phase==RunPhase.Combat) Sts2Emulator.Core.Effects.RelicEffects.RefreshBeltBuckle(Engine.State.ActiveCombat!);
            Actions.Add(new(action,target));Revision++;return;
        }
        if(action>=2000 && action<2100 && Engine.State.Phase!=RunPhase.Combat) {
            var slot=action-2000; var r=Engine.State;
            if(slot>=r.UsablePotionSlotCount || slot<0 || r.PotionSlots[slot]==0) throw new InvalidOperationException("Empty potion slot");
            var name=Data.Potions.Get(r.PotionSlots[slot]).Name;
            if(name=="FruitJuice") RunNonCombatEffects.GainMaxHp(r,5);
            else if(name=="BloodPotion") r.PlayerHp=Math.Min(r.PlayerMaxHp,r.PlayerHp+(int)(r.PlayerMaxHp*.2m));
            else if(name=="FoulPotion"&&r.Phase==RunPhase.Shop) RunNonCombatEffects.GainGold(r,FoulPotionGold);
            else throw new InvalidOperationException("Potion needs combat");
            r.PotionSlots[slot]=0;Actions.Add(new(action,target));Revision++;return;
        }
        if(action==RecoverOffer)
        {
            var s=Engine.State;
            if(!CanRecoverOffer(s) || target < -1 || target>=s.PendingOffer.Length)
                throw new InvalidOperationException("No matching unfinished offer");
            var backupEngine=Engine.Clone();
            var backupActors=ActorCheckpoint();
            try
            {
                if(target>=0)
                {
                    RunNonCombatEffects.AddCardToDeck(s,s.PendingOffer[target]);
                    s.PendingOffer=[.. s.PendingOffer.Where((_,i)=>i!=target)];
                }
                else s.PendingOffer=[];
                s.PendingOfferPicks=s.PendingOffer.Length;
                s.PendingOfferOptional=s.PendingOfferPicks>0;
                Actions.Add(new(action,target));Revision++;return;
            }
            catch {Rollback(backupEngine,backupActors);throw;}
        }
        var mask=new int[RunConstants.MaxActions]; Engine.WriteActionMask(mask);
        if (action<0 || action>=mask.Length || mask[action]==0) throw new InvalidOperationException("Unavailable action");
        var c=Engine.State.ActiveCombat;
        if (Engine.State.Phase==RunPhase.Combat && c?.PendingSelection==null && action<c?.Hand.Count && WuxiaCardResolution.EffectiveTarget(Data.Cards.Get(c.Hand[action].DefId),c)==CardTarget.AnyEnemy && (target<0 || target>=c.Enemies.Count || c.Enemies[target].Hp<=0)) throw new InvalidOperationException("Choose a living target");
        if (Engine.State.Phase==RunPhase.Combat && c?.PendingSelection==null && action>c?.Hand.Count) {
            var slot=action-c.Hand.Count-1;
            if(slot<c.UsablePotionSlotCount && Sts2Emulator.Core.Effects.ReferencePotions.Targeted(c.PotionSlots[slot]) && (target<0||target>=c.Enemies.Count||c.Enemies[target].Hp<=0)) throw new InvalidOperationException("Choose a living target");
        }
        var before=Engine.Clone();
        var priorActors=ActorCheckpoint();
        if (captureTrace)
        {
            var announced=new Dictionary<EnemyState,(int Serial, EnemyIntentForecast Move)>();
            CombatEngine.ReferenceObserver=(kind,fight,enemy)=>LastTrace.Add(new{
                kind,actor=enemy==null?0:Actor(enemy),combat=JsonSerializer.SerializeToElement(CombatView(fight,kind is "end" or "player-poison"?null:announced),SnapshotOptions)
            });
        }
        else CombatEngine.ReferenceObserver=ObserveActorOrder;
        try {
            if(Engine.Step(action,target,out _,out _,out _)!=0) throw new InvalidOperationException("Rule engine rejected action");
            SyncActors();
            if (!ReferenceEquals(c, Engine.State.ActiveCombat))
            {
                // The engine keeps the previous encounter through reward
                // pages. Release it only when another roster takes its place.
                var live=Engine.State.ActiveCombat?.Enemies;
                foreach(var old in actors.Keys.Where(e=>live?.Contains(e)!=true).ToArray())actors.Remove(old);
            }
            eventSettlement=EventSettlement(before.State,Engine.State,action);
            RememberRescue(before.State, Engine.State, action);
            restUpgradeIndex=before.State.PendingRestUpgrade &&
                (Engine.State.RestResultPending || WuxiaRules.Revision14 && Engine.State.Phase==RunPhase.Rest) ? action : null;
            if (RunProfile.Current.AdaptationRevision>=11) ObserveFight(before.State, action);
            Actions.Add(new(action,target)); Revision++;
        } catch {Rollback(before,priorActors);throw;} finally {CombatEngine.ReferenceObserver=null;}
    }
    static object? SearchView(RunState s)
    {
        if (s.CrystalSphere is not { } game) return null;
        var cells = Enumerable.Range(0, CrystalSphereGame.CellCount).Select(i =>
            game.Hidden[i] ? "hidden" : game.CellItem[i] < 0 ? "empty" :
            game.Items[game.CellItem[i]].Kind.ToString()).ToArray();
        if (!game.UsesWork) return new { remaining = game.Divinations, cells };

        // Only a touched parcel has a public footprint. Do not roll its contents
        // or expose any location, rarity or id of an untouched parcel.
        var visible = new HashSet<int>();
        for (int i = 0; i < cells.Length; i++)
            if (!game.Hidden[i] && game.CellItem[i] >= 0) visible.Add(game.CellItem[i]);
        var goods = visible.Select(index => {
            var item = game.Items[index];
            return new {
                kind = item.Kind.ToString(), x = item.X, y = item.Y, w = item.Width, h = item.Height,
                gold = item.Kind == CrystalSphereItemKind.Gold ? (item.IsBigGold ? 30 : 10) : 0,
                grade = item.Kind == CrystalSphereItemKind.CardReward ? ((CardRarity)item.Rarity).ToString() : null,
                needed = game.WorkToFinish(item)
            };
        }).ToArray();
        return new {
            remaining = game.Divinations, total = game.TotalWork, cells, goods,
            lift = game.Cost(CrystalSphereTool.Big), pick = game.Cost(CrystalSphereTool.Small),
            fine = game.Tool == CrystalSphereTool.Small, offset = RunConstants.CrystalSphereSmallToolAction,
            collect = game.IsFinished ? RunConstants.CrystalSphereCollect : (int?)null,
            noGold = RelicEffects.ModifyGoldGained(s.Relics,10) == 0,
            noMedicine = RelicEffects.Has(s.Relics,RelicEffects.Sozu),
            freeSlots = s.UsablePotionSlots().Count(id => id == 0),
            curseCount = RunNonCombatEffects.CopiesDeckAddition(s) ? 2 : 1
        };
    }

    public object View()
    {
        var s=Engine.State;var c=s.Phase==RunPhase.Combat?s.ActiveCombat:null;
        var mask=new int[RunConstants.MaxActions];Engine.WriteActionMask(mask);
        object Incoming(CardInstance card) => Card(WuxiaRules.Revision14
            ? RunNonCombatEffects.PreviewDeckAddition(s,card) : card);
        var selection=c?.PendingSelection;
        var selected=selection==null?[]: SelectionCards(c!,selection);
        var result = new {
            id=Id,revision=Revision,rules=Rules,character=Character,seed=Seed,phase=s.Phase.ToString(),act=s.CurrentActIndex+1,region=s.Act,floor=s.Floor,
            hp=c?.PlayerHp??s.PlayerHp,maxHp=c?.PlayerMaxHp??s.PlayerMaxHp,gold=c?.PlayerGold??s.Gold,
            deck=s.Deck.Select(DeckCard).ToArray(),relics=(c?.Relics??s.Relics).Select(x=>new{x.DefId,x.Counter}).ToArray(),
            potions=(c?.PotionSlots??s.PotionSlots).Take(c?.UsablePotionSlotCount??s.UsablePotionSlotCount).ToArray(),
            actions=Enumerable.Range(0,mask.Length).Where(i=>mask[i]!=0).ToArray(),
            combat=c==null?null:CombatView(c),trace=LastTrace,
            map=s.MapNodes.Values.Select(n=>MapNodeView(s,n)),
            position=s.CurrentMapCoord is {} coord?new {x=coord.Col,y=coord.Row}:null,
            routes=s.MapOptionCoords.Select((v,i)=>new {action=i,type=s.MapNodeTypes[i],x=v?.Col,y=v?.Row}),
            ancient=new {id=s.Ancient,options=s.NeowOptions,proceed=s.NeowAwaitingProceed},
            rewards=new {
                gold=s.RewardGold,potion=s.RewardPotion,relic=s.RelicReward,card=s.RewardCardPending,
                shopSource=s.ShopRewardSource,
                left=s.ShopRewardSource switch {
                    Sts2Emulator.Core.Effects.RelicEffects.Orrery => s.ExtraCardRewardsOwed+1,
                    Sts2Emulator.Core.Effects.RelicEffects.Cauldron => s.PendingPotionRewards.Count+1,
                    _ => 0
                },
                cards=s.RewardCards.Select((id,i)=>id==0?null:Card(RunRewardGenerator.RewardOption(s,i))).ToArray(),
                fourth=s.LastingCandyRewardCard==0?null:Card(RunRewardGenerator.RewardOption(s,RunConstants.RewardFourthCardAction))
            },
            shop=new {cards=s.ShopCards.Select(id=>id==0?null:Incoming(new(id,false))).ToArray(),relics=s.ShopRelics,potions=s.ShopPotions,prices=s.ShopCosts,removed=s.ShopRemovalUsedThisVisit,paymentPending=s.ShopRemovalPending,offerRecovery=CanRecoverOffer(s)?RecoverOffer:0},
            eventInfo=EventInfo(s),
            choose=new{kind=s.PendingSelectionKind.ToString(),remaining=s.PendingSelectionCount,rest=s.PendingRestUpgrade,offer=s.PendingOffer.Select(Incoming).ToArray(),optional=s.PendingOfferOptional,picks=s.PendingOfferPicks},
            bundle=new{cards=s.BundleOffer.Select(id=>Card(new(id,false))).ToArray(),selected=s.SelectedBundle},
            fakeMerchant=new{stock=WuxiaRules.Revision14 && s.EventId==RunConstants.EventRelicTrader ? new List<int>() : s.EventRelicStock??[],price=RunConstants.FakeMerchantRelicCost},
            sphere=SearchView(s),
            potionActions=s.Phase==RunPhase.Complete?[]:(c?.PotionSlots??s.PotionSlots).Take(c?.UsablePotionSlotCount??s.UsablePotionSlotCount).SelectMany((id,i)=>id==0?Array.Empty<int>():c==null && (Data.Potions.Get(id).Name is "FruitJuice" or "BloodPotion" || s.Phase==RunPhase.Shop&&Data.Potions.Get(id).Name=="FoulPotion")?new[]{1000+i,2000+i}:new[]{1000+i}).ToArray(),
            won=s.LastPlayerWon,restResult=s.RestResultPending,restUpgradeIndex,restHeal=Math.Min(s.PlayerMaxHp-s.PlayerHp,Engine.RestHealAmount())
        };
        bool done = WuxiaRules.Revision14 && Engine.CanFinishDeckSelection;
        bool shopping = WuxiaRules.Revision14 && s.Phase == RunPhase.Shop;
        bool resting = WuxiaRules.Revision14 && (s.Phase == RunPhase.Rest || s.PendingRestUpgrade);
        bool route = WuxiaRules.Revision14 && s.Phase is not (RunPhase.Combat or RunPhase.Complete)
            && s.MapNodes.Count != 0 && (uint)s.CurrentActIndex < s.Acts.Count;
        if(s.Continuity is null && Ascension==0 && !done && !shopping && !resting && !route)return result;
        var options=new JsonSerializerOptions(JsonSerializerDefaults.Web){IncludeFields=true,Converters={new JsonStringEnumConverter()}};
        var node=JsonSerializer.SerializeToNode(result,options)!.AsObject();
        if (resting)
            node["camp"] = JsonSerializer.SerializeToNode(new {
                tent = RelicEffects.KeepsRestSiteOpen(s),
                canDraft = s.Relics.Any(r => r.DefId == RelicEffects.DreamCatcher),
                canCollect = s.Relics.Any(r => r.DefId == RelicEffects.TinyMailbox),
                healed = (s.RestOptionsTaken & (1 << RunConstants.RestHealAction)) != 0,
                trained = (s.RestOptionsTaken & (1 << RunConstants.RestUpgradeAction)) != 0
            },options);
        if (done) node["choose"]!["done"] = s.Deck.Count;
        if (shopping)
        {
            var shop = node["shop"]!;
            shop["noTargets"] = JsonSerializer.SerializeToNode(
                s.ShopRelics.Select(id => id!=0 && !RunRewardGenerator.HasShopRelicTarget(s, id)).ToArray(),options);
            if (s.PotionSlots.Take(s.UsablePotionSlotCount).Any(id => id != 0 && Data.Potions.Get(id).Name == "FoulPotion"))
                shop["foulPotionGold"] = RelicEffects.ModifyGoldGained(s.Relics, FoulPotionGold);
        }
        // Omitted means zero, preserving every byte of retained A0 rule views.
        if(Ascension>0)node["ascension"]=Ascension;
        bool doubleGate = Ascension>=10 && s.Acts.Count==3 && s.CurrentActIndex==2
            && s.BossEncounterId>0 && s.SecondBossEncounterId>0;
        if(Ascension>=10 && (!WuxiaRules.Revision14 || doubleGate))
            node["bossChain"]=JsonSerializer.SerializeToNode(new {first=s.Acts.Last().BossEncounterId,second=s.SecondBossEncounterId,stage=s.SecondBossStarted?2:1},options);
        if(route)
        {
            var guardians = new List<int[]>();
            if(s.MapNodes.Values.Any(n=>n.NodeType==RunConstants.NodeBoss) &&
                s.BossEncounterId>0 && WuxiaRules.EncounterAllowed(s.BossEncounterId))
            {
                if(!s.SecondBossStarted) guardians.Add(GateGuardians(s.BossEncounterId));
                if(doubleGate && WuxiaRules.EncounterAllowed(s.SecondBossEncounterId))
                    guardians.Add(GateGuardians(s.SecondBossEncounterId));
            }
            JsonObject Destination((int Col, int Row) p)
            {
                var dest = new JsonObject { ["x"] = p.Col, ["y"] = p.Row };
                if (RunMapGenerator.BootsLeftAfterTravel(s,p) is int left) dest["bootsLeft"] = left;
                return dest;
            }
            node["routePlan"]=JsonSerializer.SerializeToNode(new {
                destinations=RunMapGenerator.AvailableDestinations(s).Select(Destination),
                guardians
            },options);
        }
        if(RunProfile.Current.AdaptationRevision>=11 && JourneyContinuityRules.NextEliteSize(s) is > 0 and var size)
            node["nextEliteSize"]=size;
        if(emptyChest) node["emptyChest"]=true;
        if(defeat!=null) node["defeatFight"]=JsonSerializer.SerializeToNode(defeat,RunApi.Json);
        if(defeatEvent!=null) node["defeatEvent"]=JsonSerializer.SerializeToNode(defeatEvent,RunApi.Json);
        if(pursuitOpenings.Count>0) node["pursuitOpenings"]=JsonSerializer.SerializeToNode(pursuitOpenings,RunApi.Json);
        if(s.Continuity is not null) { node["continuity"]=JsonSerializer.SerializeToNode(s.Continuity,options); node["continuityCarry"]=JsonSerializer.SerializeToNode(s.Continuity.Carry(),options); }
        return node;
    }
    // Only committed identities on the current leg. Do not instantiate a
    // combat, resolve a question mark, or expose reinforcements and moves.
    static int[] GateGuardians(int encounter) => (CombatFactory.ActOneEncounter)encounter switch
    {
        CombatFactory.ActOneEncounter.Aeonglass => [KE.Aeonglass],
        CombatFactory.ActOneEncounter.CeremonialBeast => [KE.CeremonialBeast],
        CombatFactory.ActOneEncounter.KaiserCrab => [KE.Crusher,KE.Rocket],
        CombatFactory.ActOneEncounter.KnowledgeDemon => [KE.KnowledgeDemon],
        CombatFactory.ActOneEncounter.LagavulinMatriarch => [KE.LagavulinMatriarch],
        CombatFactory.ActOneEncounter.Queen => [KE.Queen],
        CombatFactory.ActOneEncounter.SoulFysh => [KE.SoulFysh],
        CombatFactory.ActOneEncounter.TestSubject => [KE.TestSubject],
        CombatFactory.ActOneEncounter.TheInsatiable => [KE.TheInsatiable],
        CombatFactory.ActOneEncounter.TheKin => [KE.KinPriest],
        CombatFactory.ActOneEncounter.Vantom => [KE.Vantom],
        _ => []
    };
    static object MapNodeView(RunState state,RunMapNode n) {
        var result=new {x=n.Col,y=n.Row,type=n.NodeType,edges=n.Children.Select(e=>new{x=e.Col,y=e.Row})};
        if(!SpoilsMapRules.IsMarked(state,n.Col,n.Row))return result;
        var node=JsonSerializer.SerializeToNode(result,RunApi.Json)!.AsObject();
        node["spoilsMark"]=true;
        // The cache is consumed before the bank and any chest at the same stop.
        if (WuxiaRules.Revision14 && state.Phase==RunPhase.Map)
            node["spoilsGold"]=RelicEffects.ModifyGoldGained(state.Relics,600);
        return node;
    }
    static object DeckCard(CardInstance c) {
        var shown=Card(c);
        // Keep otherwise identical deck copies distinct when browsing a removal.
        if (WuxiaRules.Revision14 && shown is JsonObject card &&
            (c.BonusDamage!=0 || c.BonusBlock!=0 || c.TinkerType!=CardType.None || c.TinkerRider!=TinkerRider.None))
            card["variation"]=JsonSerializer.SerializeToNode(new {
                c.BonusDamage,c.BonusBlock,c.TinkerType,c.TinkerRider
            }, RunApi.Json);
        if(!RunConstants.IsRunCardUpgradable(c))return shown;
        var node=shown as JsonObject??JsonSerializer.SerializeToNode(shown,RunApi.Json)!.AsObject();
        var upgraded=Card(c with { Upgraded=true });
        node["upgrade"]=upgraded as JsonObject??JsonSerializer.SerializeToNode(upgraded,RunApi.Json);
        return node;
    }
    static object Card(CardInstance c,CombatState? state=null) {
        var d=Data.Cards.Get(c.DefId);
        var result = new {id=c.DefId,key=d.Entry,eternal=d.Eternal,upgraded=c.Upgraded,cost=state==null?d.Cost+(c.Upgraded?d.UpgradeCost:0):CombatEngine.EffectiveCost(c,state),x=d.HasEnergyCostX,type=d.Type.ToString(),target=WuxiaCardResolution.EffectiveTarget(d,state).ToString(),strikeTag=d.StrikeTag,defendTag=d.DefendTag,enchantment=c.Enchantment.ToString(),enchantAmount=c.EnchantAmount,enchantSpent=c.EnchantSpent,exhaust=c.IsExhaust()||c.Enchantment==Enchantment.Goopy,ethereal=c.IsEthereal(),retain=WuxiaRules.Revision14 && state!=null ? c.IsRetainedInCombat(state) : c.IsRetained(),innate=c.IsInnate(),sly=d.Sly||c.SlyThisTurn||c.SlyForCombat,replay=c.ReplayCount,damage=CardEffects.InstanceDamage(d,c,state),block=(d.Entry=="GENETIC_ALGORITHM"?1:d.BaseBlock)+(c.Upgraded?d.UpgradeBlock:0)};
        if(RunProfile.Current.AdaptationRevision<7)return result;
        var node=JsonSerializer.SerializeToNode(result,RunApi.Json)!.AsObject();
        if(DefectContent.Enabled)
        {
            node["damage"]=result.damage+(d.Entry=="CLAW"&&state!=null?BuffSystem.Get(state.PlayerBuffs,BuffId.ClawDamage):0);
            node["block"]=result.block+c.BonusBlock;
        }
        if(WuxiaRules.Revision14 && d.Entry is "RAMPAGE" or "KINGLY_PUNCH" or "THRASH" or "MAUL" or "MURDER" or "WITHER")
            node["hits"]=d.Entry is "THRASH" or "MAUL" ? 2 : 1;
        if (WuxiaRules.Revision14 && d.Entry=="MURDER" && state!=null)
            node["drawsCounted"]=state.CardsDrawnThisCombat;
        node["printedStarCost"]=d.StarCost;node["starX"]=d.HasStarCostX;
        node["starCost"]=state==null?Math.Max(0,d.StarCost):CombatEngine.EffectiveStarCost(c,state);
        if(d.Entry=="SOVEREIGN_BLADE")node["blade"]=JsonSerializer.SerializeToNode(new{growth=c.BonusDamage,damage=result.damage,allEnemies=state!=null&&WuxiaCardResolution.HitsAllEnemies(d,state),blockAfter=state!=null&&BuffSystem.Get(state.PlayerBuffs,BuffId.Parry)>0,replays=c.ReplayCount},RunApi.Json);
        return node;
    }
    internal static object[] SelectionCards(CombatState c,PendingCardSelection s) {
        if(s.Kind is CardSelectionKind.GeneratedCardToHand or CardSelectionKind.CurseOfKnowledge) return s.GeneratedCandidates.Select(id=>Card(new CardInstance(id,s.GeneratedUpgraded,FreeThisTurn:s.Kind==CardSelectionKind.GeneratedCardToHand&&!s.GeneratedRetained){RetainForCombat=s.GeneratedRetained},c)).ToArray();
        var pile=s.Kind switch {
            CardSelectionKind.DiscardToDrawPileTop or CardSelectionKind.DiscardToHand or CardSelectionKind.PotionDiscardToHand => c.DiscardPile,
            CardSelectionKind.DrawPileToHand or CardSelectionKind.TransformDrawToMinionDiveBomb or CardSelectionKind.TransformDrawPileToSoul or CardSelectionKind.ExhaustFromDrawPile => c.DrawPile,
            _ => c.Hand
        };
        return s.Candidates.Select(i=>Card(pile[i],c)).ToArray();
    }
}
public static class Catalog {
    static object All(Type t)=>(t.GetField("_all",BindingFlags.NonPublic|BindingFlags.Static)?.GetValue(null))??Array.Empty<object>();
    static string Snake(string s)=>Regex.Replace(s,"([a-z0-9])([A-Z])","$1_$2").ToUpperInvariant();
    static readonly Dictionary<int,string> Events=typeof(RunConstants).GetFields(BindingFlags.Public|BindingFlags.Static).Where(f=>f.IsLiteral&&f.FieldType==typeof(int)&&f.Name.StartsWith("Event")&&!f.Name.EndsWith("Action")).GroupBy(f=>(int)f.GetRawConstantValue()!).ToDictionary(g=>g.Key,g=>Snake(g.First().Name[5..]));
    public static string EventKey(int id)=>Events.GetValueOrDefault(id,"RESULT");
    public static object Build()=>new {cards=Data.Cards.All.ToArray(),relics=All(typeof(Data.Relics)),potions=((PotionDef[])All(typeof(Data.Potions))).Select(p=>new {p.Id,p.Name,p.Rarity,entry=Snake(p.Name),target=Sts2Emulator.Core.Effects.ReferencePotions.Targeted(p.Id)?"AnyEnemy":"Self"}),enemies=All(typeof(Data.Enemies)),powers=All(typeof(Data.Powers)),events=Events,ironclad=Data.CardPools.Ironclad.ToArray(),silent=Data.CardPools.Silent.ToArray(),regent=Data.CardPools.Regent.ToArray(),defect=Data.CardPools.Defect.ToArray(),professions=Professions.Available.Select(p=>{
        // No Reset, seed, or game session: opening stats only depend on the
        // selected profession, rules and difficulty. Preserve the A0 fields.
        var profile=RunProfile.For(p.Id(),WuxiaRules.Revision(WuxiaRules.Version));
        var openingByAscension=Enumerable.Range(0,11).Select(level=>{
            var start=profile with { AscensionLevel=level };
            return new {level,hp=start.StartingHp,maxHp=start.MaxHp,potionSlots=start.StartingPotionSlots,starter=start.Starter};
        }).ToArray();
        return new{id=p.Id(),style=p.Style(),maxHp=profile.MaxHp,relic=profile.StartingRelic,starter=profile.Starter,openingByAscension};
    }).ToArray(),nodeTypes=typeof(RunConstants).GetFields().Where(f=>f.IsLiteral&&f.Name.StartsWith("Node")).ToDictionary(f=>f.Name,f=>f.GetRawConstantValue())};
}
