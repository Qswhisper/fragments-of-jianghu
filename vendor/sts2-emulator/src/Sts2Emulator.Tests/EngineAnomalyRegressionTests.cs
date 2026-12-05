using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Data=Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

// Captured turn-end work is separate from the later live-hand flush.
// Reference: CombatManager.DoTurnEnd / EndPlayerTurnPhaseTwoInternal, and
// CentennialPuzzle.AfterDamageReceived. See the pinned source links in RESULT.md.
public class EngineAnomalyRegressionTests
{
    public static IEnumerable<object[]> Levels => Enumerable.Range(0,11).Select(n=>new object[]{n});
    static CardInstance Card(string name) => new(Data.Cards.FindId(name)!.Value,false);
    static CombatState FightWith(params CardInstance[] cards)
    {
        var s=Fight.Hand(cards).Enemy(hp:1000).State;
        s.PlayerHp=s.PlayerMaxHp=1000;s.PlayerBlock=0;
        s.Hand=[..cards];s.DiscardPile=[];s.ExhaustPile=[];
        s.DrawPile=Enumerable.Range(0,20).Select(i=>Card("DefendIronclad") with{BonusBlock=i}).ToList();
        s.Relics=[new(RelicEffects.CentennialPuzzle)];return s;
    }
    static (CardInstance[] hand,CardInstance[] discard,CardInstance[] exhaust,int hp,int draw) EndAndCapture(CombatState s)
    {
        (CardInstance[],CardInstance[],CardInstance[],int,int)? result=null;
        CombatEngine.ReferenceObserver=(kind,state,_)=>{if(kind=="discard")result=(state.Hand.ToArray(),state.DiscardPile.ToArray(),state.ExhaustPile.ToArray(),state.PlayerHp,state.DrawPile.Count);};
        try{CombatEngine.Step(s,s.Hand.Count,new CountingRandom(0));}finally{CombatEngine.ReferenceObserver=null;}
        Assert.NotNull(result);return result.Value;
    }
    [Theory,MemberData(nameof(Levels))]
    public void SelfDamageDrawsAreFlushedWithoutNewStatusOrEtherealTriggers(int level)
    {
        using var profile=RunProfile.Use(RunProfile.For("ironclad",8,level));
        var s=FightWith(Card("StrikeIronclad"),Card("Toxic"),Card("DefendIronclad"));s.AscensionLevel=level;
        var arrivals=new[]{Card("Burn"),Card("AscendersBane"),Card("StrikeIronclad") with{BonusDamage=7}};
        s.DrawPile.InsertRange(0,arrivals);
        int total=s.Hand.Count+s.DrawPile.Count;
        var snapshot=EndAndCapture(s);
        Assert.Empty(snapshot.hand);Assert.Empty(snapshot.exhaust);
        Assert.Equal(1000-Data.Cards.Get(Card("Toxic").DefId).BaseDamage,snapshot.hp);
        Assert.Equal(6,snapshot.discard.Length);
        Assert.Equal(arrivals,snapshot.discard.TakeLast(3));
        Assert.Equal(total,s.Hand.Count+s.DrawPile.Count+s.DiscardPile.Count+s.ExhaustPile.Count);
    }
    [Theory,MemberData(nameof(Levels))]
    public void EffectCardFreesItsSlotBeforePuzzleDrawAtFullHand(int level)
    {
        using var profile=RunProfile.Use(RunProfile.For("ironclad",8,level));
        var s=FightWith([Card("Toxic"),..Enumerable.Repeat(Card("StrikeIronclad"),9)]);s.AscensionLevel=level;
        var snapshot=EndAndCapture(s);
        Assert.Equal(19,snapshot.draw);Assert.Equal(11,snapshot.discard.Length);Assert.Empty(snapshot.hand);
    }
    [Theory,MemberData(nameof(Levels))]
    public void DuplicateStatusesEachResolveOnceAndRetainedArrivalsSurvive(int level)
    {
        using var profile=RunProfile.Use(RunProfile.For("ironclad",8,level));
        var toxic=Card("Toxic");var s=FightWith(toxic,toxic,Card("StrikeIronclad"));s.AscensionLevel=level;
        s.DrawPile.Insert(0,toxic);BuffSystem.Apply(s.PlayerBuffs,BuffId.RetainHand,1);
        var snapshot=EndAndCapture(s);
        Assert.Equal(1000-2*Data.Cards.Get(toxic.DefId).BaseDamage,snapshot.hp);
        Assert.Equal(6,snapshot.hand.Length);Assert.Empty(snapshot.discard);
        Assert.Equal(3,snapshot.hand.Count(c=>c.DefId==toxic.DefId));
    }
    [Theory,MemberData(nameof(Levels))]
    public void EarlyHandExhaustDoesNotEraseCardsDrawnByItsHooks(int level)
    {
        using var profile=RunProfile.Use(RunProfile.For("ironclad",8,level));
        var s=FightWith(Card("StrikeIronclad"),Card("DefendIronclad"));s.AscensionLevel=level;
        s.Relics=[new(RelicEffects.PaelsEye)];BuffSystem.Apply(s.PlayerBuffs,BuffId.DarkEmbrace,1);
        var snapshot=EndAndCapture(s);
        Assert.Equal(2,snapshot.exhaust.Length);Assert.Equal(2,snapshot.discard.Length);
        Assert.Equal(22,s.Hand.Count+s.DrawPile.Count+s.DiscardPile.Count+s.ExhaustPile.Count);
    }
    static RunEngine Shop(int level,bool sozu,bool full=false)
    {
        var e=new RunEngine();e.Reset("SHOPGUARD");var s=e.State;s.Phase=RunPhase.Shop;s.Gold=100;
        s.Relics=sozu?[new(RelicEffects.Sozu)]:[];
        s.ShopPotions=[1,1,1];s.ShopCosts[10]=s.ShopCosts[11]=s.ShopCosts[12]=20;
        Array.Clear(s.PotionSlots);if(full)for(int i=0;i<s.MaxPotionSlots;i++)s.PotionSlots[i]=1;
        return e;
    }
    [Theory,MemberData(nameof(Levels))]
    public void SozuHidesPotionPurchasesAndRejectedPurchaseHasNoSideEffects(int level)
    {
        using var profile=RunProfile.Use(RunProfile.For("defect",8,level));var e=Shop(level,true);var mask=new int[RunConstants.MaxActions];
        e.WriteActionMask(mask);Assert.All(mask.Skip(10).Take(3),value=>Assert.Equal(0,value));
        Assert.Equal(-1,e.Step(10,-1,out _,out _,out _));Assert.Equal(100,e.State.Gold);Assert.All(e.State.PotionSlots,value=>Assert.Equal(0,value));Assert.Equal(1,e.State.ShopPotions[0]);
    }
    [Theory,MemberData(nameof(Levels))]
    public void LegalPotionPurchaseSucceedsAndOnlyUsableSlotsCount(int level)
    {
        using var profile=RunProfile.Use(RunProfile.For("defect",8,level));var e=Shop(level,false);var mask=new int[RunConstants.MaxActions];
        e.WriteActionMask(mask);Assert.Equal(1,mask[10]);Assert.Equal(0,e.Step(10,-1,out _,out _,out _));Assert.Equal(80,e.State.Gold);Assert.Equal(1,e.State.PotionSlots[0]);Assert.Equal(0,e.State.ShopPotions[0]);
        e=Shop(level,false,full:true);e.WriteActionMask(mask);Assert.Equal(0,mask[10]);Assert.Equal(-1,e.Step(10,-1,out _,out _,out _));Assert.Equal(100,e.State.Gold);
    }
}
