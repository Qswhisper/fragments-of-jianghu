using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;

namespace KGame.Runtime;

public class Session(string character, string seed, string rules=WuxiaRules.LegacyVersion, int ascension=0)
{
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
    readonly List<object> LastTrace=[];
    static readonly JsonSerializerOptions SnapshotOptions = new(){IncludeFields=true,Converters={new JsonStringEnumConverter()}};
    object EnemyView(CombatState c, EnemyState e, int i) {
        var effects=IntentView.Effects(c,i,Engine.State.ActiveCombatRng);
        return new {index=i,actor=Actor(e),slot=e.Slot < 0 ? i : e.Slot,member=e.MemberSerial,id=e.DefId,name=Data.Enemies.Get(e.DefId).Name,hp=e.Hp,maxHp=e.MaxHp,block=e.Block,buffs=e.Buffs.ToArray(),intent=new {type=e.CurrentIntent.Type.ToString(),damage=e.CurrentIntent.AnnouncedDamage(e.Buffs,c.PlayerBuffs),hits=e.CurrentIntent.Hits,attacks=e.CurrentIntent.Type==IntentType.Attack||e.CurrentIntent.CarriesDamage,effects=effects.Primary},secondary=e.SecondaryIntent is {} secondary ? new {secondary.Type,secondary.Magnitude,secondary.Hits,secondary.CarriesDamage,effects=effects.Secondary} : null};
    }
    object EventInfo(RunState s) {
        var node=JsonSerializer.SerializeToNode(new{id=s.EventId,key=Catalog.EventKey(s.EventId),page=s.EventPage,value0=s.EventValue0,value1=s.EventValue1,offer=s.EventRandomOffer,dolls=s.EventId==RunConstants.EventDollRoom && s.EventPage>0?s.EventRandomOffer:[],cost=s.EventId==RunConstants.EventTabletOfTruth?RunNonCombatEffects.TabletOfTruthCost(s):0},RunApi.Json)!.AsObject();
        if(s.EventId==RunConstants.EventColorfulPhilosophers)node["offerKeys"]=JsonSerializer.SerializeToNode(Engine.ColorfulPhilosopherOffers().Select(o=>o.Key),RunApi.Json);
        return node;
    }
    object CombatView(CombatState c) {
        var selection=c.PendingSelection; var selected=selection==null?[]:SelectionCards(c,selection);
        var result = new {
                potionReserve=c.PotionReserve,infernoReserve=c.InfernoReserve.ToArray(),facing=BuffSystem.Get(c.PlayerBuffs,BuffId.Surrounded), hp=c.PlayerHp,maxHp=c.PlayerMaxHp,gold=c.PlayerGold,turn=c.Turn,energy=c.Energy,maxEnergy=c.MaxEnergy,block=c.PlayerBlock,buffs=c.PlayerBuffs.ToArray(),
                hand=c.Hand.Select(x=>Card(x,c)).ToArray(),draw=c.DrawPile.Select(x=>Card(x,DefectContent.Enabled?c:null)).OrderBy(x=>JsonSerializer.Serialize(x)).ToArray(),discard=c.DiscardPile.Select(x=>Card(x,DefectContent.Enabled?c:null)).ToArray(),exhaust=c.ExhaustPile.Select(x=>Card(x,DefectContent.Enabled?c:null)).ToArray(),
                enemies=c.Enemies.Select((e,i)=>EnemyView(c,e,i)),
                selection=selection==null?null:new {kind=selection.Kind.ToString(),source=selection.SourceCardDefId,amount=selection.Amount,skippable=selection.Skippable,cards=selected},
                encounter=c.EncounterId,isElite=c.IsEliteCombat,isBoss=Engine.State.CurrentNodeType==RunConstants.NodeBoss
            };
        if(RunProfile.Current.AdaptationRevision<7)return result;
        var node=JsonSerializer.SerializeToNode(result,RunApi.Json)!.AsObject();node["stars"]=c.Stars;
        if(RunProfile.Current.AdaptationRevision>=8)
        {
            node["prepared"]=JsonSerializer.SerializeToNode(new {
                capacity=c.OrbCapacity,baseSlots=c.BaseOrbSlots,focus=BuffSystem.Get(c.PlayerBuffs,BuffId.Focus),
                queue=c.Orbs.Select((o,i)=>{var values=Sts2Emulator.Core.Effects.CardEffects.OrbDisplayValues(c,o);return new {order=i+1,type=o.Type.ToString(),passive=values.Passive,evoke=values.Evoke,stored=o.EvokeValue,remaining=o.PassiveValue};}).ToArray()
            },RunApi.Json);
        }
        return node;
    }
    public void Apply(int action,int target)
    {
        SyncActors(); LastTrace.Clear();
        if(Engine.State.Phase==RunPhase.Complete) throw new InvalidOperationException("Run is complete");
        if(action>=1000 && action<1100) {
            var slot=action-1000; var belt=Engine.State.Phase==RunPhase.Combat?Engine.State.ActiveCombat!.PotionSlots:Engine.State.PotionSlots;
            if(slot>=belt.Length || belt[slot]==0) throw new InvalidOperationException("Empty potion slot");
            belt[slot]=0;
            if(Engine.State.Phase==RunPhase.Combat) Sts2Emulator.Core.Effects.RelicEffects.RefreshBeltBuckle(Engine.State.ActiveCombat!);
            Actions.Add(new(action,target));Revision++;return;
        }
        if(action>=2000 && action<2100 && Engine.State.Phase!=RunPhase.Combat) {
            var slot=action-2000; var r=Engine.State;
            if(slot>=r.MaxPotionSlots || slot<0 || r.PotionSlots[slot]==0) throw new InvalidOperationException("Empty potion slot");
            var name=Data.Potions.Get(r.PotionSlots[slot]).Name;
            if(name=="FruitJuice") RunNonCombatEffects.GainMaxHp(r,5);
            else if(name=="BloodPotion") r.PlayerHp=Math.Min(r.PlayerMaxHp,r.PlayerHp+(int)(r.PlayerMaxHp*.2m));
            else if(name=="FoulPotion"&&r.Phase==RunPhase.Shop) RunNonCombatEffects.GainGold(r,100);
            else throw new InvalidOperationException("Potion needs combat");
            r.PotionSlots[slot]=0;Actions.Add(new(action,target));Revision++;return;
        }
        var mask=new int[RunConstants.MaxActions]; Engine.WriteActionMask(mask);
        if (action<0 || action>=mask.Length || mask[action]==0) throw new InvalidOperationException("Unavailable action");
        var c=Engine.State.ActiveCombat;
        if (Engine.State.Phase==RunPhase.Combat && c?.PendingSelection==null && action<c?.Hand.Count && Data.Cards.Get(c.Hand[action].DefId).Target==CardTarget.AnyEnemy && (target<0 || target>=c.Enemies.Count || c.Enemies[target].Hp<=0)) throw new InvalidOperationException("Choose a living target");
        if (Engine.State.Phase==RunPhase.Combat && c?.PendingSelection==null && action>c?.Hand.Count) {
            var slot=action-c.Hand.Count-1;
            if(slot<c.MaxPotionSlots && Sts2Emulator.Core.Effects.ReferencePotions.Targeted(c.PotionSlots[slot]) && (target<0||target>=c.Enemies.Count||c.Enemies[target].Hp<=0)) throw new InvalidOperationException("Choose a living target");
        }
        var before=Engine.Clone();
        if(c!=null && before.State.ActiveCombat is {} backup) for(var i=0;i<Math.Min(c.Enemies.Count,backup.Enemies.Count);i++) actors[backup.Enemies[i]]=(c.Enemies[i].MemberSerial,Actor(c.Enemies[i]));
        CombatEngine.ReferenceObserver=(kind,fight,enemy)=>LastTrace.Add(new{kind,actor=enemy==null?0:Actor(enemy),combat=JsonSerializer.SerializeToElement(CombatView(fight),SnapshotOptions)});
        try {
            if(Engine.Step(action,target,out _,out _,out _)!=0) throw new InvalidOperationException("Rule engine rejected action");
            SyncActors(); Actions.Add(new(action,target)); Revision++;
        } catch {Engine=before;LastTrace.Clear();throw;} finally {CombatEngine.ReferenceObserver=null;}
    }
    public object View()
    {
        var s=Engine.State;var c=s.Phase==RunPhase.Combat?s.ActiveCombat:null;
        var mask=new int[RunConstants.MaxActions];Engine.WriteActionMask(mask);
        var selection=c?.PendingSelection;
        var selected=selection==null?[]: SelectionCards(c!,selection);
        var result = new {
            id=Id,revision=Revision,rules=Rules,character=Character,seed=Seed,phase=s.Phase.ToString(),act=s.CurrentActIndex+1,region=s.Act,floor=s.Floor,
            hp=c?.PlayerHp??s.PlayerHp,maxHp=c?.PlayerMaxHp??s.PlayerMaxHp,gold=c?.PlayerGold??s.Gold,
            deck=s.Deck.Select(x=>Card(x)).ToArray(),relics=(c?.Relics??s.Relics).Select(x=>new{x.DefId,x.Counter}).ToArray(),
            potions=(c?.PotionSlots??s.PotionSlots).Take(c?.MaxPotionSlots??s.MaxPotionSlots).ToArray(),
            actions=Enumerable.Range(0,mask.Length).Where(i=>mask[i]!=0).ToArray(),
            combat=c==null?null:CombatView(c),trace=LastTrace,
            map=s.MapNodes.Values.Select(n=>MapNodeView(s,n)),
            position=s.CurrentMapCoord is {} coord?new {x=coord.Col,y=coord.Row}:null,
            routes=s.MapOptionCoords.Select((v,i)=>new {action=i,type=s.MapNodeTypes[i],x=v?.Col,y=v?.Row}),
            ancient=new {id=s.Ancient,options=s.NeowOptions,proceed=s.NeowAwaitingProceed},
            rewards=new {gold=s.RewardGold,potion=s.RewardPotion,relic=s.RelicReward,card=s.RewardCardPending,cards=s.RewardCards.Select((id,i)=>id==0?null:Card(new(id,s.RewardUpgraded[i]))).ToArray(),fourth=s.LastingCandyRewardCard==0?null:Card(new(s.LastingCandyRewardCard,s.LastingCandyRewardUpgraded))},
            shop=new {cards=s.ShopCards.Select(id=>id==0?null:Card(new(id,false))).ToArray(),relics=s.ShopRelics,potions=s.ShopPotions,prices=s.ShopCosts,removed=s.ShopRemovalUsedThisVisit},
            eventInfo=EventInfo(s),
            choose=new{kind=s.PendingSelectionKind.ToString(),remaining=s.PendingSelectionCount,rest=s.PendingRestUpgrade,offer=s.PendingOfferCards.Select(id=>Card(new(id,false))).ToArray(),optional=s.PendingOfferOptional,picks=s.PendingOfferPicks},
            bundle=new{cards=s.BundleOffer.Select(id=>Card(new(id,false))).ToArray(),selected=s.SelectedBundle},
            fakeMerchant=new{stock=s.EventRelicStock??[],price=RunConstants.FakeMerchantRelicCost},
            sphere=s.CrystalSphere==null?null:new{remaining=s.CrystalSphere.Divinations,cells=Enumerable.Range(0,121).Select(i=>s.CrystalSphere.Hidden[i]?"hidden":s.CrystalSphere.CellItem[i]<0?"empty":s.CrystalSphere.Items[s.CrystalSphere.CellItem[i]].Kind.ToString()).ToArray()},
            potionActions=s.Phase==RunPhase.Complete?[]:(c?.PotionSlots??s.PotionSlots).Take(c?.MaxPotionSlots??s.MaxPotionSlots).SelectMany((id,i)=>id==0?Array.Empty<int>():c==null && (Data.Potions.Get(id).Name is "FruitJuice" or "BloodPotion" || s.Phase==RunPhase.Shop&&Data.Potions.Get(id).Name=="FoulPotion")?new[]{1000+i,2000+i}:new[]{1000+i}).ToArray(),
            won=s.LastPlayerWon,restResult=s.RestResultPending,restHeal=Math.Min(s.PlayerMaxHp-s.PlayerHp,Engine.RestHealAmount())
        };
        if(s.Continuity is null && Ascension==0)return result;
        var options=new JsonSerializerOptions(JsonSerializerDefaults.Web){IncludeFields=true,Converters={new JsonStringEnumConverter()}};
        var node=JsonSerializer.SerializeToNode(result,options)!.AsObject();
        // Omitted means zero, preserving every byte of retained A0 rule views.
        if(Ascension>0)node["ascension"]=Ascension;
        if(Ascension>=10)node["bossChain"]=JsonSerializer.SerializeToNode(new {first=s.Acts.Last().BossEncounterId,second=s.SecondBossEncounterId,stage=s.SecondBossStarted?2:1},options);
        if(s.Continuity is not null) { node["continuity"]=JsonSerializer.SerializeToNode(s.Continuity,options); node["continuityCarry"]=JsonSerializer.SerializeToNode(s.Continuity.Carry(),options); }
        return node;
    }
    static object MapNodeView(RunState state,RunMapNode n) {
        var result=new {x=n.Col,y=n.Row,type=n.NodeType,edges=n.Children.Select(e=>new{x=e.Col,y=e.Row})};
        if(!SpoilsMapRules.IsMarked(state,n.Col,n.Row))return result;
        var node=JsonSerializer.SerializeToNode(result,RunApi.Json)!.AsObject();node["spoilsMark"]=true;return node;
    }
    static object Card(CardInstance c,CombatState? state=null) {
        var d=Data.Cards.Get(c.DefId);
        var result = new {id=c.DefId,key=d.Entry,upgraded=c.Upgraded,cost=state==null?d.Cost+(c.Upgraded?d.UpgradeCost:0):CombatEngine.EffectiveCost(c,state),x=d.HasEnergyCostX,type=d.Type.ToString(),target=d.Target.ToString(),strikeTag=d.StrikeTag,defendTag=d.DefendTag,enchantment=c.Enchantment.ToString(),enchantAmount=c.EnchantAmount,enchantSpent=c.EnchantSpent,exhaust=c.IsExhaust(),ethereal=c.IsEthereal(),retain=c.IsRetained(),innate=c.IsInnate(),sly=d.Sly||c.SlyThisTurn||c.SlyForCombat,replay=c.ReplayCount,damage=d.BaseDamage+(c.Upgraded?d.UpgradeDamage:0)+c.BonusDamage,block=d.BaseBlock+(c.Upgraded?d.UpgradeBlock:0)};
        if(RunProfile.Current.AdaptationRevision<7)return result;
        var node=JsonSerializer.SerializeToNode(result,RunApi.Json)!.AsObject();
        if(DefectContent.Enabled)
        {
            node["damage"]=result.damage+(d.Entry=="CLAW"&&state!=null?BuffSystem.Get(state.PlayerBuffs,BuffId.ClawDamage):0);
            node["block"]=result.block+c.BonusBlock;
        }
        node["printedStarCost"]=d.StarCost;node["starX"]=d.HasStarCostX;
        node["starCost"]=state==null?Math.Max(0,d.StarCost):CombatEngine.EffectiveStarCost(c,state);
        if(d.Entry=="SOVEREIGN_BLADE")node["blade"]=JsonSerializer.SerializeToNode(new{growth=c.BonusDamage,damage=result.damage,allEnemies=state!=null&&BuffSystem.Get(state.PlayerBuffs,BuffId.SeekingEdge)>0,blockAfter=state!=null&&BuffSystem.Get(state.PlayerBuffs,BuffId.Parry)>0,replays=c.ReplayCount},RunApi.Json);
        return node;
    }
    static object[] SelectionCards(CombatState c,PendingCardSelection s) {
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
    public static object Build()=>new {cards=Data.Cards.All.ToArray(),relics=All(typeof(Data.Relics)),potions=((PotionDef[])All(typeof(Data.Potions))).Select(p=>new {p.Id,p.Name,p.Rarity,entry=Snake(p.Name),target=Sts2Emulator.Core.Effects.ReferencePotions.Targeted(p.Id)?"AnyEnemy":"Self"}),enemies=All(typeof(Data.Enemies)),powers=All(typeof(Data.Powers)),events=Events,ironclad=Data.CardPools.Ironclad.ToArray(),silent=Data.CardPools.Silent.ToArray(),regent=Data.CardPools.Regent.ToArray(),defect=Data.CardPools.Defect.ToArray(),professions=Professions.Available.Select(p=>{using var scope=RunProfile.Use(RunProfile.For(p.Id(),8));var profile=RunProfile.Current;return new{id=p.Id(),style=p.Style(),maxHp=profile.MaxHp,relic=profile.StartingRelic,starter=profile.Starter};}).ToArray(),nodeTypes=typeof(RunConstants).GetFields().Where(f=>f.IsLiteral&&f.Name.StartsWith("Node")).ToDictionary(f=>f.Name,f=>f.GetRawConstantValue())};
}
