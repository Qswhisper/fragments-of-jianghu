using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;
public partial class KGameDefectTests
{
    public static IEnumerable<object[]> RegularCards()=>CardPools.Defect.ToArray().Select(Cards.Get)
        .Where(d=>!d.MultiplayerOnly&&d.Rarity is CardRarity.Common or CardRarity.Uncommon or CardRarity.Rare)
        .SelectMany(d=>new[]{new object[]{d.Entry,false},new object[]{d.Entry,true}});
    public static IEnumerable<object[]> SpecialCards()=>CardPools.Defect.ToArray().Select(Cards.Get)
        .Where(d=>!d.MultiplayerOnly&&d.Rarity is CardRarity.Basic or CardRarity.Ancient)
        .SelectMany(d=>new[]{new object[]{d.Entry,false},new object[]{d.Entry,true}})
        .Concat(new[]{new object[]{"FUEL",false},new object[]{"FUEL",true}});
    [Theory,MemberData(nameof(RegularCards)),MemberData(nameof(SpecialCards))]
    public void EverySoloSourceResolvesInR8(string key,bool upgraded)
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();s.Energy=20;
        s.Hand=[new(Id("STRIKE_DEFECT"),false),new(Id("DEFEND_DEFECT"),false),new(Id("DAZED"),false)];
        s.DrawPile=[new(Id("CLAW"),false),new(Id("DEFEND_DEFECT"),false),new(Id("ZAP"),false)];
        s.DiscardPile=[new(Id("CLAW"),false),new(Id("ZAP"),false)];
        s.Orbs=[new(OrbType.Lightning),new(OrbType.Dark,12),new(OrbType.Glass,0,2)];
        Play(s,key,upgraded);Assert.Null(s.WuxiaPlay);Assert.True(s.Energy>=0);
        Assert.All(s.Hand.Concat(s.DrawPile).Concat(s.DiscardPile).Concat(s.ExhaustPile),c=>Assert.True(WuxiaRules.CardAllowed(c.DefId)));
        if(Cards.Get(Id(key)).Type==CardType.Power){CombatEngine.Step(s,s.Hand.Count,new Random(9));Assert.True(s.Energy>=0);}
    }
    [Fact] public void EightyRegularSixSpecialAndFuelStayQualified()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var defs=CardPools.Defect.ToArray().Select(Cards.Get).ToArray();
        Assert.Equal(88,defs.Length);Assert.Equal(160,RegularCards().Count());Assert.Equal(14,SpecialCards().Count());
        Assert.Equal(4,defs.Count(d=>d.Rarity==CardRarity.Basic));Assert.Equal(2,defs.Count(d=>d.Rarity==CardRarity.Ancient));Assert.Equal(2,defs.Count(d=>d.MultiplayerOnly));
        Assert.All(defs.Where(d=>!d.MultiplayerOnly),d=>Assert.True(WuxiaRules.CardAllowed(d.Id)));
        Assert.All(defs.Where(d=>d.MultiplayerOnly),d=>Assert.False(WuxiaRules.CardAllowed(d.Id)));
        foreach(var key in new[]{"FUEL","VOID","DAZED","BURN","SLIMED","WOUND"})Assert.True(WuxiaRules.CardAllowed(Id(key)));
        Assert.All(RelicPools.Defect.ToArray(),id=>Assert.True(WuxiaRules.RelicAllowed(id)));Assert.True(WuxiaRules.RelicAllowed(116));
        Assert.All(PotionPools.Defect.ToArray(),id=>Assert.True(WuxiaRules.PotionAllowed(id)));
    }
    [Fact] public void ThreePotionsActuallyExecuteOnTheA0HostPath()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();s.PotionSlots[0]=25;
        CombatEngine.Step(s,s.Hand.Count+1,new Random(7));Assert.Equal(2,BuffSystem.Get(s.PlayerBuffs,BuffId.Focus));Assert.Equal(0,s.PotionSlots[0]);
        s.PotionSlots[0]=43;CombatEngine.Step(s,s.Hand.Count+1,new Random(7));Assert.Equal(5,s.OrbCapacity);
        s.PotionSlots[0]=20;CombatEngine.Step(s,s.Hand.Count+1,new Random(7));Assert.Equal(5,s.Orbs.Count);Assert.All(s.Orbs,o=>Assert.Equal(new OrbState(OrbType.Dark,6),o));
    }
    [Theory]
    [InlineData(52,3,1,0)] [InlineData(116,3,3,0)] [InlineData(56,3,0,1)] [InlineData(226,6,0,0)] [InlineData(257,3,1,0)]
    public void NewRelicOpeningsUseNativeAmountsAndBaseCapacity(int relic,int slots,int orbs,int focus)
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=new CombatState{AscensionLevel=0};
        CombatFactory.Reset(s,new Random(7),RunProfile.Current.Starter,(int)CombatFactory.ActOneEncounter.Cultists,[relic],75,75,[],99);
        Assert.Equal(slots,s.OrbCapacity);Assert.Equal(orbs,s.Orbs.Count);Assert.Equal(focus,BuffSystem.Get(s.PlayerBuffs,BuffId.Focus));
        if(relic==116)Assert.All(s.Orbs,o=>Assert.Equal((4,9),CardEffects.OrbDisplayValues(s,o)));
    }
    [Fact] public void ForeignAcquisitionGetsOneSlotButThreeBulkUpsDoNotRestoreNativeZero()
    {
        using(var p=RunProfile.Use(RunProfile.For("ironclad",8))){var s=Board();Assert.Equal(0,s.BaseOrbSlots);Assert.Equal(0,s.OrbCapacity);Play(s,"GLACIER");Assert.Equal(1,s.OrbCapacity);Assert.Equal(OrbType.Frost,Assert.Single(s.Orbs).Type);Assert.Equal(11,s.PlayerBlock);}
        using(var p=RunProfile.Use(RunProfile.For("defect",8))){var s=Board();for(int i=0;i<3;i++)Play(s,"BULK_UP");Assert.Equal(0,s.OrbCapacity);Assert.Equal(3,s.BaseOrbSlots);Play(s,"ZAP");Assert.Empty(s.Orbs);Assert.Equal(0,s.OrbCapacity);}
    }
    [Fact] public void ExtraPassiveLowestTargetGlassDecayAndClonePreserveInstanceState()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8));var s=Board();s.Relics=[new(106)];
        s.Orbs=[new(OrbType.Dark,12),new(OrbType.Glass,0,2),new(OrbType.Dark,6)];
        CardEffects.TriggerEveryOrbPassive(s,new Random(7));Assert.Equal(new[]{new OrbState(OrbType.Dark,24),new OrbState(OrbType.Glass,0,1),new OrbState(OrbType.Dark,12)},s.Orbs);
        var copy=StateCloning.Clone(s);CardEffects.EvokeLastOrb(copy,new Random(7));Assert.Equal(3,s.Orbs.Count);Assert.Equal(2,copy.Orbs.Count);
        int last=s.Enemies.Count-1;s.Enemies[last].Hp=50;int hp=s.Enemies.Sum(e=>e.Hp);CardEffects.EvokeNextOrb(s,new Random(7));Assert.Equal(26,s.Enemies[last].Hp);Assert.Equal(24,hp-s.Enemies.Sum(e=>e.Hp));
        int hand=s.Hand.Count;hp=s.Enemies.Sum(e=>e.Hp);CardEffects.EvokeNextOrb(s,new Random(7));Assert.Equal(2*s.Enemies.Count,hp-s.Enemies.Sum(e=>e.Hp));Assert.Equal(hand,s.Hand.Count);
    }
}
