using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

// Controlled rule cases, not ordinary campaign or human difficulty evidence.
public sealed class KGameWuxiaCombinationTests : IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
    static int C(string name) => Cards.FindId(name)!.Value;
    static CombatState Fight()
    {
        var s = new CombatState { AscensionLevel = 0 };
        CombatFactory.Reset(s, new Random(7), [IC.StrikeIronclad, IC.DefendIronclad],
            (int)CombatFactory.ActOneEncounter.Cultists, [], 80, 80, [], 99);
        s.Enemies.ForEach(e => { e.Hp = e.MaxHp = 500; e.Block = 0; e.Buffs.Clear(); });
        s.PlayerBuffs.Clear(); s.Relics.Clear(); s.Energy = 9;
        WuxiaRules.Prepare(s);
        return s;
    }

    [Fact]
    public void ReplayedCorruptedAttackPaysEachSelfCostDespiteDefensesAndReleasesEachReserve()
    {
        var s = Fight(); s.Relics.Add(new(RelicEffects.TungstenRod));
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Buffer, 1);
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Intangible, 1);
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Inferno, 6);
        s.Hand = [new(IC.StrikeIronclad, false, Enchantment: Enchantment.Corrupted, ReplayCount: 1)];
        CombatEngine.Step(s, 0, new Random(1), 0);
        Assert.Equal(76, s.PlayerHp);
        Assert.Equal(1, BuffSystem.Get(s.PlayerBuffs, BuffId.Buffer));
        Assert.Equal(470, s.Enemies[0].Hp);
        Assert.Empty(s.InfernoReserve);
    }

    [Fact]
    public void SeparateInfernoPacketsSpendSeparateSlipperyCharges()
    {
        var s = Fight(); var e = s.Enemies[0];
        BuffSystem.Apply(e.Buffs, BuffId.Slippery, 3);
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Inferno, 6);
        CardEffects.LoseHp(s, 1); CardEffects.LoseHp(s, 1);
        s.Hand = [new(IC.StrikeIronclad, false)];
        CombatEngine.Step(s, 0, new Random(1), 0);
        Assert.Equal(497, e.Hp);
        Assert.Equal(0, BuffSystem.Get(e.Buffs, BuffId.Slippery));
        Assert.Empty(s.InfernoReserve);
    }

    [Fact]
    public void InfernoCollateralKillDoesNotBecomeFeedsFatalGrowth()
    {
        var s = Fight(); var e = s.Enemies[0]; e.Hp = 15;
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Inferno, 6); CardEffects.LoseHp(s, 1);
        s.Hand = [new(IC.Feed, false)];
        CombatEngine.Step(s, 0, new Random(1), 0);
        Assert.Equal(0, e.Hp);
        Assert.Equal(80, s.PlayerMaxHp);
        Assert.Equal(79, s.PlayerHp);
    }

    [Fact]
    public void NonExhaustingAlchemizeRetrievedRepeatedlyCannotRefillTheReserve()
    {
        var s = Fight(); var card = new CardInstance(C("Alchemize"), false,
            Enchantment: Enchantment.SoulsPower, EnchantAmount: 1);
        for (int i = 0; i < 3; i++)
        {
            s.Hand = [card]; s.DiscardPile.Clear(); Array.Clear(s.PotionSlots);
            CombatEngine.Step(s, 0, new Random(i));
            card = Assert.Single(s.DiscardPile);
            Assert.Equal(2 - i, s.PotionReserve);
            Assert.Single(s.PotionSlots.Where(x => x != 0));
        }
        s.Hand = [card]; s.DiscardPile.Clear(); Array.Clear(s.PotionSlots);
        Assert.DoesNotContain(0, CombatEngine.ValidActions(s));
        var energy = s.Energy; CombatEngine.Step(s, 0, new Random(4));
        Assert.Equal(energy, s.Energy); Assert.Equal(0, s.PotionReserve);
        Assert.Single(s.Hand); Assert.All(s.PotionSlots, x => Assert.Equal(0, x));
    }

    [Fact]
    public void EntropicAndAlchemizeSpendTheSameReserveAndCloneDoesNotShareIt()
    {
        var s = Fight(); s.PotionReserve = 2;
        s.Hand = [new(C("Alchemize"), false)]; CombatEngine.Step(s, 0, new Random(1));
        Assert.Equal(1, s.PotionReserve);
        var clone = s.Clone(); Array.Clear(clone.PotionSlots);
        ReferencePotions.Apply(Potions.FindId("EntropicBrew")!.Value, clone, new Random(2));
        Assert.Equal(0, clone.PotionReserve); Assert.Equal(1, s.PotionReserve);
        Array.Clear(s.PotionSlots);
        ReferencePotions.Apply(Potions.FindId("EntropicBrew")!.Value, s, new Random(2));
        Assert.Equal(0, s.PotionReserve); Assert.Single(s.PotionSlots.Where(x => x != 0));
    }

    [Fact]
    public void NewCombatReplenishesReserveOnlyAtItsEntry()
    {
        var s = Fight(); s.PotionReserve = 0;
        WuxiaRules.Prepare(s); Assert.Equal(0, s.PotionReserve);
        var next = Fight(); Assert.Equal(next.MaxPotionSlots, next.PotionReserve);
    }

    [Theory]
    [InlineData(1, "replay", 78)] [InlineData(2, "replay", 76)]
    [InlineData(1, "duplication", 78)] [InlineData(2, "duplication", 76)]
    [InlineData(1, "oneTwoPunch", 78)] [InlineData(2, "oneTwoPunch", 76)]
    [InlineData(1, "auto", 80)] [InlineData(2, "auto", 76)]
    public void PerPlayCostIsVersionedAcrossEveryRepeatEntry(int revision, string entry, int expectedHp)
    {
        using var historical = RunProfile.Use(new(false, 0, revision));
        var s = Fight();
        var card = new CardInstance(IC.StrikeIronclad, false, Enchantment: Enchantment.Corrupted,
            ReplayCount: entry is "replay" or "auto" ? 1 : 0);
        if (entry == "duplication") BuffSystem.Apply(s.PlayerBuffs, BuffId.Duplication, 1);
        if (entry == "oneTwoPunch") BuffSystem.Apply(s.PlayerBuffs, BuffId.OneTwoPunch, 1);
        if (entry == "auto")
        {
            s.AutoPlayQueue.Add(card); s.AutoPlayTargetIndex = 0;
            CombatEngine.ResolvePrePlayPhase(s, new Random(2));
        }
        else { s.Hand = [card]; CombatEngine.Step(s, 0, new Random(2), 0); }
        Assert.Equal(expectedHp, s.PlayerHp);
        // Queue auto-play chooses a live target through the target RNG. Assert the
        // two hits' total instead of incorrectly requiring the first enemy.
        Assert.Equal(18, s.Enemies.Sum(e => 500 - e.Hp));
    }
}

public sealed class KGameWuxiaKifudaProfileTests : KifudaTests, IDisposable
{ readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version))); public void Dispose() => profile.Dispose(); }
public sealed class KGameWuxiaPunchDaggerProfileTests : PunchDaggerTests, IDisposable
{ readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version))); public void Dispose() => profile.Dispose(); }
public sealed class KGameWuxiaRoyalStampProfileTests : RoyalStampTests, IDisposable
{ readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version))); public void Dispose() => profile.Dispose(); }
