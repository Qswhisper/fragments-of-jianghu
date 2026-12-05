using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;

public partial class KGameRegentTests
{
    static int Id(string key)=>Cards.All.ToArray().First(c=>c.Entry==key).Id;
    static CombatState Board(int stars=12) {
        var s=new CombatState{AscensionLevel=0};
        CombatFactory.Reset(s,new Random(7),[Id("STRIKE_REGENT"),Id("DEFEND_REGENT"),Id("VENERATE"),Id("FALLING_STAR"),Id("DEFEND_REGENT")],(int)CombatFactory.ActOneEncounter.Cultists,[],75,75,[],99);
        s.Hand=[];s.DrawPile=[];s.DiscardPile=[];s.ExhaustPile=[];s.Relics=[];s.PlayerBuffs=[];s.Energy=10;s.Stars=stars;
        foreach(var e in s.Enemies)e.Hp=e.MaxHp=500;
        return s;
    }
    static void Play(CombatState s,string key,bool upgrade=false){s.Hand.Add(new(Id(key),upgrade));int at=s.Hand.Count-1;Assert.Contains(at,CombatEngine.ValidActions(s));CombatEngine.Step(s,at,new Random(7),0);for(int i=0;i<20&&s.PendingSelection!=null;i++)CombatEngine.Step(s,0,new Random(7),0);Assert.Null(s.PendingSelection);}
    [Fact] public void Core16ResolveBothUpgradesThroughAdaptedLifecycle(){
        using var scope=RunProfile.Use(RunProfile.For("regent",7));
        Assert.Equal(16,RegentContent.CoreEntries.Length);
        foreach(var key in RegentContent.CoreEntries)foreach(bool upgrade in new[]{false,true}){var s=Board();s.Hand=[new(Id("STRIKE_REGENT"),false),new(Id("DEFEND_REGENT"),false)];s.DrawPile=[new(Id("STRIKE_REGENT"),false),new(Id("VENERATE"),false),new(Id("DEFEND_REGENT"),false)];Play(s,key,upgrade);Assert.True(s.Stars>=0);}
    }
    [Fact] public void ExplicitRegentStartAndOldProfilesRemain(){
        using(var p=RunProfile.Use(RunProfile.For("regent",7))){var e=new RunEngine();e.Reset("S4CONFIG");Assert.Equal(75,e.State.PlayerMaxHp);Assert.Equal(10,e.State.Deck.Count);Assert.Contains(e.State.Relics,r=>r.DefId==64);Assert.Equal(2,RunProfile.Current.OtherProfessionCount);}
        using(var p=RunProfile.Use(new(true,0,6))){Assert.Equal(70,RunProfile.Current.MaxHp);Assert.Equal(12,RunProfile.Current.Starter.Length);Assert.Equal(1,RunProfile.Current.OtherProfessionCount);Assert.False(WuxiaRules.CardAllowed(Id("SOVEREIGN_BLADE")));}
    }
    [Fact] public void BothCostsAndOnlyActualStarsPayChild(){
        using var p=RunProfile.Use(RunProfile.For("regent",7));var s=Board(0);s.Hand=[new(Id("CRESCENT_SPEAR"),false)];Assert.DoesNotContain(0,CombatEngine.ValidActions(s));s.Stars=1;s.Energy=0;Assert.DoesNotContain(0,CombatEngine.ValidActions(s));s.Energy=1;BuffSystem.Apply(s.PlayerBuffs,BuffId.ChildOfTheStars,2);CombatEngine.Step(s,0,new Random(1),0);Assert.Equal(0,s.Stars);Assert.Equal(0,s.Energy);Assert.Equal(2,s.PlayerBlock);
    }
    [Fact] public void BlackHoleGainAndPaidCardTriggerOnceWithoutStrengthOrExtraAttack(){
        using var p=RunProfile.Use(RunProfile.For("regent",7));var s=Board(4);BuffSystem.Apply(s.PlayerBuffs,BuffId.BlackHole,3);BuffSystem.Apply(s.PlayerBuffs,BuffId.Strength,50);int hp=s.Enemies[0].Hp;CardEffects.GainStars(s,4);Assert.Equal(hp-3,s.Enemies[0].Hp);
        hp=s.Enemies[0].Hp;int attacks=s.AttackCardsPlayedThisTurn;Play(s,"ALIGNMENT");Assert.Equal(hp-3,s.Enemies[0].Hp);Assert.Equal(attacks,s.AttackCardsPlayedThisTurn);Assert.Equal(5,s.Stars);
    }
    [Fact] public void ForgePreservesAllPileInstancesAndMakesFreshWhenOnlyExhausted(){
        using var p=RunProfile.Use(RunProfile.For("regent",7));var s=Board();s.Hand=[new(448,false){BonusDamage=4}];s.DrawPile=[new(448,false){BonusDamage=8}];s.DiscardPile=[new(448,false){BonusDamage=12}];s.ExhaustPile=[new(448,false){BonusDamage=20}];CardEffects.Forge(s,5);Assert.Equal(9,s.Hand[0].BonusDamage);Assert.Equal(13,s.DrawPile[0].BonusDamage);Assert.Equal(17,s.DiscardPile[0].BonusDamage);Assert.Equal(25,s.ExhaustPile[0].BonusDamage);
        s.Hand=[];s.DrawPile=[];s.DiscardPile=[];CardEffects.Forge(s,3);Assert.Equal(3,s.Hand.Single(c=>c.DefId==448).BonusDamage);Assert.Equal(28,s.ExhaustPile[0].BonusDamage);
    }
}
