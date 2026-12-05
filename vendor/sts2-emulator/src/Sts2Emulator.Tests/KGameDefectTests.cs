using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;

public partial class KGameDefectTests
{
    static int Id(string key)=>Cards.All.ToArray().First(c=>c.Entry==key).Id;
    static CombatState Board()
    {
        var s=new CombatState{AscensionLevel=0};
        CombatFactory.Reset(s,new Random(7),[Id("STRIKE_DEFECT"),Id("DEFEND_DEFECT"),Id("ZAP"),Id("DUALCAST"),Id("DEFEND_DEFECT")],(int)CombatFactory.ActOneEncounter.Cultists,[],75,75,[],99);
        s.Hand=[];s.DrawPile=[];s.DiscardPile=[];s.ExhaustPile=[];s.Relics=[];s.PlayerBuffs=[];s.Energy=10;
        foreach(var e in s.Enemies)e.Hp=e.MaxHp=500;
        return s;
    }
    static void Play(CombatState s,string key,bool upgrade=false)
    {
        s.Hand.Add(new(Id(key),upgrade));int at=s.Hand.Count-1;
        Assert.Contains(at,CombatEngine.ValidActions(s));CombatEngine.Step(s,at,new Random(7),0);
        for(int i=0;i<25&&s.PendingSelection!=null;i++)CombatEngine.Step(s,0,new Random(7),0);
        Assert.Null(s.PendingSelection);
    }
    [Fact] public void Core16ResolveBothUpgradesThroughAdaptedLifecycle()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));Assert.Equal(16,DefectContent.CoreEntries.Length);
        foreach(var key in DefectContent.CoreEntries)foreach(bool upgrade in new[]{false,true})
        {
            var s=Board();s.Hand=[new(Id("DAZED"),false)];s.DrawPile=[new(Id("STRIKE_DEFECT"),false),new(Id("VOID"),false),new(Id("ZAP"),false)];s.DiscardPile=[new(Id("CLAW"),false)];
            Play(s,key,upgrade);Assert.True(s.Energy>=0);Assert.Null(s.WuxiaPlay);
        }
    }
    [Fact] public void ExplicitStartUsesTenCardsThreeSlotsAndOnlyNativeRelicOpening()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var e=new RunEngine();e.Reset("S5CONFIG");
        Assert.Equal(75,e.State.PlayerMaxHp);Assert.Equal(99,e.State.Gold);Assert.Equal(10,e.State.Deck.Count);Assert.Contains(e.State.Relics,r=>r.DefId==52);
        var s=Board();Assert.Equal(3,s.OrbCapacity);Assert.Equal(3,s.BaseOrbSlots);Assert.Empty(s.Orbs);
        CombatFactory.Reset(s,new Random(7),RunProfile.Current.Starter,(int)CombatFactory.ActOneEncounter.Cultists,[52],75,75,[],99);
        Assert.Equal(OrbType.Lightning,Assert.Single(s.Orbs).Type);Assert.Equal(3,s.OrbCapacity);
    }
    [Fact] public void FiveTypesHaveNativeFocusAndTimingAndIndependentValues()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();s.OrbCapacity=6;
        BuffSystem.Apply(s.PlayerBuffs,BuffId.Focus,2);
        foreach(var type in Enum.GetValues<OrbType>())CardEffects.ChannelOrb(s,type);
        Assert.Equal(new[]{(5,10),(4,7),(8,6),(1,2),(6,12)},s.Orbs.Select(o=>CardEffects.OrbDisplayValues(s,o)));
        int energy=s.Energy;CardEffects.TriggerAllOrbBeforeTurnEndPassives(s,new Random(8));
        Assert.Equal(energy,s.Energy);Assert.Equal(14,s.Orbs[2].EvokeValue);Assert.Equal(3,s.Orbs[4].PassiveValue);
        CardEffects.ChannelOrb(s,OrbType.Dark);Assert.Equal(6,s.Orbs[5].EvokeValue);
        CardEffects.TriggerAllOrbAfterTurnStartPassives(s,new Random(8));Assert.Equal(energy+1,s.Energy);
        CardEffects.EvokeLastOrb(s,new Random(8));Assert.Equal(14,s.Orbs[2].EvokeValue);
    }
    [Fact] public void FullQueueReleasesFirstAndDoublecastRepeatsSameInstance()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();s.Orbs=[new(OrbType.Frost),new(OrbType.Dark,18),new(OrbType.Glass,0,2)];
        CardEffects.ChannelOrb(s,OrbType.Plasma);Assert.Equal(5,s.PlayerBlock);Assert.Equal(new[]{OrbType.Dark,OrbType.Glass,OrbType.Plasma},s.Orbs.Select(o=>o.Type));
        int hp=s.Enemies.Sum(e=>e.Hp);Play(s,"DUALCAST");Assert.Equal(36,hp-s.Enemies.Sum(e=>e.Hp));Assert.Equal(new[]{OrbType.Glass,OrbType.Plasma},s.Orbs.Select(o=>o.Type));
        Assert.Equal(2,s.Orbs[0].PassiveValue);
    }
    [Fact] public void CapacityZeroDistinguishesNativeFromForeignChannel()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();s.OrbCapacity=0;CardEffects.ChannelOrb(s,OrbType.Dark);Assert.Empty(s.Orbs);Assert.Equal(0,s.OrbCapacity);
        s.BaseOrbSlots=0;CardEffects.ChannelOrb(s,OrbType.Dark);Assert.Equal(1,s.OrbCapacity);Assert.Single(s.Orbs);
    }
    [Fact] public void ZeroCostGrowthAndReturnKeepTheSameCombatRelationship()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();int hp=s.Enemies[0].Hp;
        Play(s,"CLAW");Play(s,"HOLOGRAM",true);Assert.Contains(s.Hand,c=>c.DefId==Id("CLAW"));
        CombatEngine.Step(s,s.Hand.FindIndex(c=>c.DefId==Id("CLAW")),new Random(7),0);
        Assert.Equal(8,hp-s.Enemies[0].Hp);Play(s,"ALL_FOR_ONE");Assert.Contains(s.Hand,c=>c.DefId==Id("CLAW"));Assert.Equal(4,BuffSystem.Get(s.PlayerBuffs,BuffId.ClawDamage));
    }
    [Fact] public void CreatedStatusCompactFuelAndIterationKeepDistinctTriggers()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();
        Play(s,"SMOKESTACK");int hp=s.Enemies.Sum(e=>e.Hp);Play(s,"TURBO");Assert.Equal(5*s.Enemies.Count,hp-s.Enemies.Sum(e=>e.Hp));Assert.Contains(s.DiscardPile,c=>c.DefId==Id("VOID"));
        s.Hand=[new(Id("DAZED"),false),new(Id("VOID"),false)];Play(s,"COMPACT",true);
        Assert.Equal(2,s.Hand.Count(c=>c.DefId==Id("FUEL")&&c.Upgraded));Assert.DoesNotContain(s.Hand,c=>Cards.Get(c.DefId).Type==CardType.Status);
        int energy=s.Energy;s.DrawPile=[new(Id("CLAW"),false),new(Id("ZAP"),false)];CombatEngine.Step(s,0,new Random(7),0);Assert.Equal(energy+1,s.Energy);Assert.Contains(s.ExhaustPile,c=>c.DefId==Id("FUEL"));
        s.Hand=[];s.DrawPile=[];s.DiscardPile=[];Play(s,"ITERATION");
        s.DrawPile=[new(Id("DAZED"),false),new(Id("CLAW"),false),new(Id("ZAP"),false),new(Id("DEFEND_DEFECT"),false)];
        CardEffects.DrawCards(s,1,new Random(7));Assert.Equal(3,s.Hand.Count);CardEffects.DrawCards(s,1,new Random(7));Assert.Equal(4,s.Hand.Count);
    }
}
