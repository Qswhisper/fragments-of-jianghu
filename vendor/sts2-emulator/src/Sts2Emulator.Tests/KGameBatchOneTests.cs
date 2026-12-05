using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

// Deterministic interaction probes, not balance or official-client certification.
public sealed class KGameBatchOneTests
{
    static int C(string name) => Cards.FindId(name)!.Value;
    static CombatState Fight()
    {
        var s = new CombatState { AscensionLevel = 0 };
        CombatFactory.Reset(s, new Random(7), [IC.StrikeIronclad, IC.DefendIronclad],
            (int)CombatFactory.ActOneEncounter.Cultists, [], 80, 80, [], 99);
        s.Enemies.ForEach(e => { e.Hp = e.MaxHp = 500; e.Block = 0; e.Buffs.Clear(); });
        s.PlayerBuffs.Clear(); s.Relics.Clear(); s.Hand.Clear(); s.DrawPile.Clear(); s.DiscardPile.Clear();
        s.Energy = 9; WuxiaRules.Prepare(s); return s;
    }
    static void Play(CombatState s, CardInstance card, bool auto)
    {
        if (auto) { s.AutoPlayQueue.Add(card); CombatEngine.ResolvePrePlayPhase(s, new Random(4)); }
        else { s.Hand.Insert(0, card); CombatEngine.Step(s, 0, new Random(4), 0); }
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void RepeatsTriggerRageAfterimageAndAttackRelicsEachTime(bool auto)
    {
        using var p = RunProfile.Use(new(false, 0, 5)); var s = Fight();
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Rage, 3); BuffSystem.Apply(s.PlayerBuffs, BuffId.Afterimage, 1);
        s.Relics.Add(new(RelicEffects.Shuriken)); s.Relics.Add(new(RelicEffects.Kunai));
        Play(s, new(IC.StrikeIronclad, false, ReplayCount: 2), auto);
        Assert.Equal(12, s.PlayerBlock); Assert.Equal(3, s.CardPlaysThisTurn);
        Assert.Equal(3, s.AttackCardsPlayedThisTurn);
        Assert.Equal(1, BuffSystem.Get(s.PlayerBuffs, BuffId.Strength));
        Assert.Equal(1, BuffSystem.Get(s.PlayerBuffs, BuffId.Dexterity));
        Assert.Single(s.DiscardPile);
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void PenNibAdvancesBetweenRepeatedHitsAndVigorIsSpentOnce(bool auto)
    {
        using var p = RunProfile.Use(new(false, 0, 5)); var s = Fight();
        s.Relics.Add(new(RelicEffects.PenNib, 8)); BuffSystem.Apply(s.PlayerBuffs, BuffId.Vigor, 5);
        Play(s, new(IC.StrikeIronclad, false, ReplayCount: 1), auto);
        Assert.Equal(23, s.Enemies.Sum(e => 500-e.Hp)); // 6+5, then 6*2
        Assert.Equal(0, s.Relics.Single().Counter);
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void AutoAndRepeatPowerRunsRareRelicHooks(bool auto)
    {
        using var p = RunProfile.Use(new(false, 0, 5)); var s = Fight();
        s.Relics.Add(new(RelicEffects.GamePiece)); s.DrawPile=[new(IC.DefendIronclad,false),new(IC.DefendIronclad,false)];
        Play(s,new(C("Inflame"),false,ReplayCount:1),auto);
        Assert.Equal(2,s.Hand.Count); Assert.Equal(4,BuffSystem.Get(s.PlayerBuffs,BuffId.Strength));
    }
    [Theory]
    [InlineData("Burst", "DefendIronclad", 10)]
    [InlineData("Duplication", "DefendIronclad", 10)]
    [InlineData("OneTwoPunch", "StrikeIronclad", 0)]
    public void AutomaticCardsUseTheSamePlayCountModifiers(string power,string card,int block)
    {
        using var p=RunProfile.Use(new(false,0,5));var s=Fight();
        var buff=Enum.Parse<BuffId>(power);BuffSystem.Apply(s.PlayerBuffs,buff,1);
        Play(s,new(C(card),false),true);Assert.Equal(2,s.CardPlaysThisTurn);
        Assert.Equal(block,s.PlayerBlock);Assert.Equal(0,BuffSystem.Get(s.PlayerBuffs,buff));
    }
    [Fact]
    public void RepeatedDiscardWaitsForBothPlayerChoicesAndClonesPendingState()
    {
        using var p=RunProfile.Use(new(true,0,5));var s=Fight();
        s.Hand=[new(C("Survivor"),false,ReplayCount:1),new(IC.DefendIronclad,false),new(IC.StrikeIronclad,false)];
        CombatEngine.Step(s,0,new Random(2));Assert.NotNull(s.PendingSelection);
        Assert.Equal(8,s.PlayerBlock);var clone=s.Clone();
        CombatEngine.Step(s,0,new Random(2));Assert.NotNull(s.PendingSelection);Assert.Equal(16,s.PlayerBlock);
        Assert.Equal(8,clone.PlayerBlock);Assert.Equal(2,clone.Hand.Count);
        CombatEngine.Step(s,0,new Random(2));Assert.Null(s.PendingSelection);
        Assert.Equal(2,s.CardPlaysThisTurn);Assert.Equal(3,s.DiscardPile.Count);
    }
    [Fact]
    public void RepeatedWhirlwindCapturesXOnceWithoutSpendingTwice()
    {
        using var p=RunProfile.Use(new(false,0,5));var s=Fight();s.Energy=3;
        Play(s,new(IC.Whirlwind,false,ReplayCount:1),false);
        Assert.All(s.Enemies,e=>Assert.Equal(470,e.Hp));Assert.Equal(0,s.Energy);
    }
    [Fact]
    public void ThirdActWitheringPresenceCountsEachRepeat()
    {
        using var p=RunProfile.Use(new(false,0,5));var s=Fight();
        BuffSystem.Apply(s.Enemies[0].Buffs,BuffId.WitheringPresence,2);
        Play(s,new(IC.DefendIronclad,false,ReplayCount:1),false);
        Assert.Contains(s.Hand,c=>c.DefId==ST.Wither);
        Assert.Equal(CombatFactory.WitheringPresenceCards,BuffSystem.Get(s.Enemies[0].Buffs,BuffId.WitheringPresence));
    }
    [Fact]
    public void OneKillPaysHornOnceAcrossRepeatedAttackAndFollowUpHooks()
    {
        using var p=RunProfile.Use(new(false,0,5));var s=Fight();
        var victim=s.Enemies[0];victim.Hp=5;s.Relics.Add(new(RelicEffects.GremlinHorn));s.Energy=3;
        Play(s,new(IC.StrikeIronclad,false,ReplayCount:1),false);
        Assert.Equal(3,s.Energy); // one paid energy, one death reward
        Assert.Equal(0,victim.Hp);Assert.All(s.Enemies,e=>Assert.Equal(500,e.Hp));
    }
    [Fact]
    public void AfterimageWaitsUntilDiscardChoiceHasResolved()
    {
        using var p=RunProfile.Use(new(true,0,5));var s=Fight();BuffSystem.Apply(s.PlayerBuffs,BuffId.Afterimage,1);
        s.Hand=[new(C("Survivor"),false,ReplayCount:1),new(IC.DefendIronclad,false),new(IC.StrikeIronclad,false)];
        CombatEngine.Step(s,0,new Random(2));Assert.Equal(8,s.PlayerBlock);
        CombatEngine.Step(s,0,new Random(2));Assert.Equal(17,s.PlayerBlock);
        CombatEngine.Step(s,0,new Random(2));Assert.Equal(18,s.PlayerBlock);Assert.Null(s.WuxiaPlay);
    }
    [Fact]
    public void SnapshotDebuffsStayOnTheirOwnerWhenEarlierEnemyLeavesTheRoster()
    {
        using var p=RunProfile.Use(new(false,0,5));var s=Fight();var survivor=s.Enemies[1];
        s.Enemies[0].Hp=5;BuffSystem.Apply(survivor.Buffs,BuffId.Strangle,9);
        Play(s,new(IC.StrikeIronclad,false,ReplayCount:1),false);
        Assert.Equal(482,survivor.Hp);
    }
    [Fact]
    public void WitheringAndRepeatedSkillEnrageRemainSeparateFromAttackDamage()
    {
        using var p=RunProfile.Use(new(false,0,5));var s=Fight();
        BuffSystem.Apply(s.Enemies[0].Buffs,BuffId.Enrage,2);
        BuffSystem.Apply(s.Enemies[0].Buffs,BuffId.WitheringPresence,2);
        Play(s,new(IC.DefendIronclad,false,ReplayCount:1),true);
        Assert.Equal(4,BuffSystem.Get(s.Enemies[0].Buffs,BuffId.Strength));
        Assert.Contains(s.Hand,c=>c.DefId==ST.Wither);Assert.Equal(500,s.Enemies[0].Hp);
    }
    [Theory]
    [InlineData(0)] [InlineData(1)] [InlineData(2)] [InlineData(3)] [InlineData(4)]
    public void HistoricalRepeatHookBehaviorRemainsVersioned(int revision)
    {
        using var p=RunProfile.Use(new(false,0,revision));var s=Fight();
        BuffSystem.Apply(s.PlayerBuffs,BuffId.Rage,3);
        Play(s,new(IC.StrikeIronclad,false,ReplayCount:2),false);
        Assert.Equal(3,s.PlayerBlock);Assert.Equal(1,s.CardPlaysThisTurn);
    }
}
