using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGamePotionCapacityTests
{
    const int Holster = RunConstants.RelicPhialHolster;
    const int Belt = RelicEffects.PotionBelt;
    const int Coffer = RunConstants.RelicAlchemicalCoffer;
    static int Potion(string name) => RunNonCombatEffects.NamedPotion(name);
    static Session NewSession(int ascension, int revision = 13) =>
        new("ironclad", "BR8000081", $"kgame-wuxia-0.107.1-r{revision}", ascension);

    static int[] Project(Session session, string field) =>
        JsonSerializer.SerializeToElement(session.View(), RunApi.Json).GetProperty(field)
            .EnumerateArray().Select(x => x.GetInt32()).ToArray();

    static void Expand(RunState state, params int[] relics)
    {
        foreach (int relic in relics) RunNonCombatEffects.ApplyRelicPickup(state, relic);
    }

    static CombatState Fight(RunEngine engine)
    {
        var s = engine.State;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        s.NeowAwaitingProceed = false;
        Assert.Equal(0, engine.StartCombat(
            [IC.StrikeIronclad, IC.DefendIronclad, IC.StrikeIronclad, IC.Bash, IC.DefendIronclad],
            (int)CombatFactory.ActOneEncounter.Cultists, s.Relics.Select(r => r.DefId).ToArray(),
            80, 80, s.PotionSlots, s.Gold));
        return Assert.IsType<CombatState>(s.ActiveCombat);
    }

    static void Win(RunEngine engine)
    {
        var c = engine.State.ActiveCombat!;
        c.Enemies = [new EnemyState { DefId = 16, Hp = 1, MaxHp = 1 }];
        c.Hand = [new(IC.StrikeIronclad, false)];
        c.Energy = 3;
        Assert.Equal(0, engine.Step(0, 0, out _, out _, out _));
        Assert.True(engine.State.LastPlayerWon);
        Assert.Equal(RunPhase.RelicReward, engine.State.Phase);
    }

    [Theory]
    [InlineData(3, 3, false)]
    [InlineData(3, 3, true)]
    [InlineData(4, 2, false)]
    [InlineData(4, 2, true)]
    public void EachPickupOrderPreservesOwnedSlotsAndUsesOnlyItsOwnDraws(
        int ascension, int initial, bool full)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13, ascension));
        var engine = new RunEngine();
        engine.Reset("BR8000081");
        Assert.Equal(initial, engine.State.UsablePotionSlotCount);

        // Each prefix of a permutation is a possible subset in acquisition order.
        void Visit(RunEngine current, int[] remaining)
        {
            foreach (int relic in remaining)
            {
                var fork = current.Clone();
                var s = fork.State;
                int owned = s.MaxPotionSlots;
                if (full) Array.Fill(s.PotionSlots, Potion("BloodPotion"), 0, owned);
                int[] before = s.UsablePotionSlots().ToArray();
                int rewards = s.PlayerRng.Rewards.CallCount;
                int draws = s.Rng.CombatPotionGeneration.CallCount;
                (int extra, int bottles) = relic switch
                {
                    Holster => (1, 2),
                    Belt => (2, 0),
                    Coffer => (4, 4),
                    _ => throw new InvalidOperationException()
                };
                Expand(s, relic);
                Assert.Equal(owned + extra, s.MaxPotionSlots);
                Assert.Equal(owned + extra, s.UsablePotionSlotCount);
                Assert.Equal(Math.Max(6, owned + extra), s.PotionSlots.Length);
                for (int i = 0; i < owned; i++)
                    if (before[i] != 0) Assert.Equal(before[i], s.PotionSlots[i]);
                Assert.Equal(Math.Min(owned + extra, before.Count(p => p != 0) + bottles),
                    s.UsablePotionSlots().Count(p => p != 0));
                Assert.Equal(rewards, s.PlayerRng.Rewards.CallCount);
                Assert.Equal(draws + 2 * bottles, s.Rng.CombatPotionGeneration.CallCount);
                Assert.Equal(owned, current.State.MaxPotionSlots);
                Visit(fork, remaining.Where(id => id != relic).ToArray());
            }
        }

        Visit(engine, [Holster, Belt, Coffer]);
    }

    [Theory]
    [InlineData(12, 6)]
    [InlineData(13, 7)]
    public void AncientChoicePreservesTheHistoricalSixSlotReplayAndFourDraws(int revision, int visible)
    {
        var session = NewSession(0, revision);
        using var profile = RunProfile.Use(session.Profile);
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        s.NeowOptions[1] = Coffer;
        Array.Fill(s.PotionSlots, Potion("BloodPotion"), 0, 3);
        int draws = s.Rng.CombatPotionGeneration.CallCount;
        session.Apply(1, -1);
        Assert.Equal(7, s.MaxPotionSlots);
        Assert.Equal(visible, s.UsablePotionSlotCount);
        Assert.Equal(visible, s.PotionSlots.Length);
        Assert.Equal(draws + 8, s.Rng.CombatPotionGeneration.CallCount);
        Assert.All(s.PotionSlots, id => Assert.NotEqual(0, id));
        Assert.Equal(s.PotionSlots, Project(session, "potions"));
        var c = Fight(session.Engine);
        Assert.Equal(7, c.PotionReserve);
        Assert.Equal(s.PotionSlots, c.PotionSlots);
        Assert.Equal(c.PotionSlots, Project(session, "potions"));
        Assert.DoesNotContain(1000 + visible, Project(session, "potionActions"));
        Assert.Throws<InvalidOperationException>(() => session.Apply(1000 + visible, -1));
    }

    [Theory]
    [InlineData(0, 3)]
    [InlineData(4, 6)]
    [InlineData(0, 7)]
    [InlineData(4, 9)]
    [InlineData(0, 10)]
    public void BrewAtLastSlotRefillsOnceAndSurvivesSyncCloneAndReset(int ascension, int count)
    {
        var session = NewSession(ascension);
        using var profile = RunProfile.Use(session.Profile);
        var engine = session.Engine;
        engine.Reset(session.Seed);
        var s = engine.State;
        if (count >= 6) Expand(s, Coffer);
        if (count >= 9) Expand(s, Holster, Belt);
        Array.Clear(s.PotionSlots);
        int last = count - 1;
        int brew = Potion("EntropicBrew");
        s.PotionSlots[last] = brew;
        var c = Fight(engine);
        Assert.Equal(count, c.UsablePotionSlotCount);
        Assert.Equal(count, c.PotionReserve);
        Assert.Equal(s.PotionSlots, c.PotionSlots);
        Assert.NotSame(s.PotionSlots, c.PotionSlots);
        int use = c.Hand.Count + 1 + last;
        Assert.Contains(use, Project(session, "actions"));
        var fork = engine.Clone();
        int revision = session.Revision;
        session.Apply(use, -1);
        Assert.Equal(revision + 1, session.Revision);
        Assert.Equal(0, c.PotionReserve);
        Assert.All(Project(session, "potions"), id => Assert.NotEqual(0, id));
        Assert.Equal(count, Project(session, "potions").Length);
        Assert.Equal(count, fork.State.ActiveCombat!.PotionReserve);
        Assert.Single(fork.State.ActiveCombat.PotionSlots.Where(p => p != 0));
        Assert.Equal(0, fork.Step(use, -1, out _, out _, out _));
        Assert.Equal(c.PotionSlots, fork.State.ActiveCombat.PotionSlots);
        Assert.Equal(0, fork.State.ActiveCombat.PotionReserve);
        session.Apply(1000 + last, -1);
        Assert.Equal(0, c.PotionSlots[last]);
        Assert.NotEqual(0, fork.State.ActiveCombat.PotionSlots[last]);
        Assert.False(WuxiaRules.CanReplenish(c));
        Assert.DoesNotContain(use, Project(session, "actions"));
        Assert.DoesNotContain(1000 + last, Project(session, "potionActions"));
        Assert.Throws<InvalidOperationException>(() => session.Apply(1000 + last, -1));
        var expected = c.PotionSlots.ToArray();
        Win(engine);
        Assert.Equal(expected, s.PotionSlots);
        var next = Fight(engine);
        Assert.Equal(count, next.PotionReserve);
        Assert.Equal(expected, next.PotionSlots);
        engine.Reset(session.Seed);
        Assert.Null(s.ActiveCombat);
        Assert.Equal(ascension >= 4 ? 2 : 3, s.UsablePotionSlotCount);
        Assert.Equal(6, s.PotionSlots.Length);
        Assert.All(s.PotionSlots, id => Assert.Equal(0, id));
    }

    [Theory]
    [InlineData(0, 10)]
    [InlineData(4, 9)]
    public void LastSlotControlsShopRewardsUseAndDiscardWithoutChangingIndices(int ascension, int count)
    {
        var session = NewSession(ascension);
        using var profile = RunProfile.Use(session.Profile);
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        Expand(s, Belt, Holster, Coffer);
        int last = count - 1;
        int juice = Potion("FruitJuice");
        int blood = Potion("BloodPotion");
        Array.Fill(s.PotionSlots, blood);
        s.Phase = RunPhase.Shop;
        s.ShopPotions[0] = juice;
        s.ShopCosts[10] = 13;
        int gold = s.Gold;
        Assert.DoesNotContain(10, Project(session, "actions"));
        Assert.Throws<InvalidOperationException>(() => session.Apply(10, -1));
        Assert.Equal(gold, s.Gold);
        Assert.Contains(1000 + last, Project(session, "potionActions"));
        session.Apply(1000 + last, -1);
        Assert.Contains(10, Project(session, "actions"));
        session.Apply(10, -1);
        Assert.Equal(juice, s.PotionSlots[last]);
        Assert.Equal(gold - 13, s.Gold);
        int max = s.PlayerMaxHp;
        Assert.Contains(2000 + last, Project(session, "potionActions"));
        session.Apply(2000 + last, -1);
        Assert.Equal(max + 5, s.PlayerMaxHp);
        Assert.Equal(0, s.PotionSlots[last]);
        Assert.Throws<InvalidOperationException>(() => session.Apply(2000 + count, -1));
        Assert.Throws<InvalidOperationException>(() => session.Apply(1000 + count, -1));

        s.Phase = RunPhase.RelicReward;
        s.RewardGold = 10;
        s.RewardPotion = blood;
        Assert.Contains(1, Project(session, "actions"));
        session.Apply(1, -1);
        Assert.Equal(10, s.RewardGold);
        Assert.Equal(blood, s.PotionSlots[last]);
        s.RewardPotion = juice;
        Assert.DoesNotContain(1, Project(session, "actions"));
        Assert.False(RunRewardGenerator.ClaimRewardAtIndex(s, 1));
        Assert.Equal(juice, s.RewardPotion);
        session.Apply(1000 + last, -1);
        session.Apply(1, -1);
        Assert.Equal(juice, s.PotionSlots[last]);
        Assert.Equal(0, s.RewardPotion);
        Assert.All(s.PotionSlots.Take(last), p => Assert.Equal(blood, p));
    }

    [Fact]
    public void QueuedShopBottlesWaitForRoomInTheTenthSlot()
    {
        var session = NewSession(0);
        using var profile = RunProfile.Use(session.Profile);
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        Expand(s, Coffer, Belt, Holster);
        Array.Fill(s.PotionSlots, Potion("BloodPotion"));
        s.Phase = RunPhase.RelicReward;
        s.ShopRewardSource = RelicEffects.Cauldron;
        s.RewardPotion = Potion("FirePotion");
        s.PendingPotionRewards.Add(Potion("FruitJuice"));
        Assert.DoesNotContain(0, Project(session, "actions"));
        Assert.Throws<InvalidOperationException>(() => session.Apply(0, -1));
        Assert.Single(s.PendingPotionRewards);
        session.Apply(1009, -1);
        session.Apply(0, -1);
        Assert.Equal(Potion("FirePotion"), s.PotionSlots[9]);
        Assert.Equal(Potion("FruitJuice"), s.RewardPotion);
        Assert.DoesNotContain(0, Project(session, "actions"));
        session.Apply(1009, -1);
        session.Apply(0, -1);
        Assert.Equal(Potion("FruitJuice"), s.PotionSlots[9]);
        Assert.Equal(RunPhase.Shop, s.Phase);
    }

    [Fact]
    public void TargetingTheTenthPotionDoesNotExposeItInTheFixedObservation()
    {
        var session = NewSession(0);
        using var profile = RunProfile.Use(session.Profile);
        var engine = session.Engine;
        engine.Reset(session.Seed);
        Expand(engine.State, Holster, Coffer, Belt);
        var c = Fight(engine);
        Array.Fill(c.PotionSlots, Potion("BloodPotion"));
        var before = new int[RunConstants.RunObsSize];
        engine.WriteObservation(before);
        Assert.Equal(6, CombatObservation.MaxPotions);
        Assert.Equal(3, RunConstants.PotionObsSlots);
        Assert.Equal(c.PotionSlots[5], before[CombatObservation.PotionOffset + 5 * CombatObservation.PotionSlotSize]);
        Assert.Equal(c.PotionSlots[2], before[RunConstants.CombatObsSize + RunConstants.PotionObsOffset + 2]);
        c.PotionSlots[9] = Potion("FirePotion");
        var after = new int[RunConstants.RunObsSize];
        engine.WriteObservation(after);
        Assert.Equal(before, after);
        Assert.Equal(Potion("FirePotion"), Project(session, "potions")[9]);
        int action = c.Hand.Count + 10;
        Assert.Contains(action, Project(session, "actions"));
        Assert.Throws<InvalidOperationException>(() => session.Apply(action, -1));
        Assert.Equal(Potion("FirePotion"), c.PotionSlots[9]);
        var target = c.Enemies[0];
        int hp = target.Hp;
        session.Apply(action, 0);
        Assert.True(target.Hp < hp);
        Assert.Equal(0, c.PotionSlots[9]);
        Assert.All(c.PotionSlots.Take(9), p => Assert.Equal(Potion("BloodPotion"), p));
    }

    [Fact]
    public void LastFreeSlotIsSharedByAlchemizeAndBrewWithoutRefillingQuota()
    {
        var session = NewSession(0);
        using var profile = RunProfile.Use(session.Profile);
        session.Engine.Reset(session.Seed);
        Expand(session.Engine.State, Holster, Belt, Coffer);
        var c = Fight(session.Engine);
        Array.Fill(c.PotionSlots, Potion("BloodPotion"));
        c.PotionSlots[0] = Potion("EntropicBrew");
        c.Hand = [new(Cards.FindId("Alchemize")!.Value, false)];
        c.Energy = 3;
        c.PotionReserve = 1;
        int brew = c.Hand.Count + 1;
        Assert.DoesNotContain(0, Project(session, "actions"));
        Assert.DoesNotContain(brew, Project(session, "actions"));
        session.Apply(1009, -1);
        Assert.Contains(0, Project(session, "actions"));
        Assert.Contains(brew, Project(session, "actions"));
        session.Apply(0, -1);
        Assert.NotEqual(0, c.PotionSlots[9]);
        Assert.Equal(0, c.PotionReserve);
        session.Apply(1009, -1);
        Assert.DoesNotContain(c.Hand.Count + 1, Project(session, "actions"));
        Assert.Equal(0, c.PotionReserve);
    }

    [Fact]
    public void CombatStartFillAndStoneUseTheLastEmptySlotAndSozuStillBlocksProcurement()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var engine = new RunEngine();
        engine.Reset("BR8000081");
        var s = engine.State;
        Expand(s, Coffer, Holster, Belt);
        Array.Fill(s.PotionSlots, Potion("BloodPotion"));
        s.PotionSlots[9] = 0;
        var stone = engine.Clone();
        stone.State.Relics.Add(new(RelicEffects.PetrifiedToad));
        Assert.Equal(Potion("PotionShapedRock"), Fight(stone).PotionSlots[9]);
        int draws = s.Rng.CombatPotionGeneration.CallCount;
        s.Relics.Add(new(RelicEffects.DelicateFrond));
        var c = Fight(engine);
        Assert.NotEqual(0, c.PotionSlots[9]);
        Assert.Equal(s.PotionSlots, c.PotionSlots);
        Assert.Equal(draws + 2, s.Rng.CombatPotionGeneration.CallCount);

        engine.Reset("BR8000081");
        s.Relics.Add(new(RelicEffects.Sozu));
        Expand(s, Holster, Belt, Coffer);
        Assert.Equal(10, s.UsablePotionSlotCount);
        Assert.All(s.PotionSlots, p => Assert.Equal(0, p));
        Assert.False(RunRewardGenerator.CanAddPotion(s));
        Assert.False(RunRewardGenerator.AddPotion(s, Potion("BloodPotion")));
        Assert.False(WuxiaRules.CanReplenish(Fight(engine)));
    }

    [Fact]
    public void SpareStorageIsNotAnOwnedSlotAtTheFourthAscension()
    {
        var session = NewSession(4);
        using var profile = RunProfile.Use(session.Profile);
        var engine = session.Engine;
        engine.Reset(session.Seed);
        var s = engine.State;
        s.PotionSlots[2] = Potion("FruitJuice");
        Assert.Equal(new[] { 0, 0 }, Project(session, "potions"));
        Assert.DoesNotContain(1002, Project(session, "potionActions"));
        Assert.Throws<InvalidOperationException>(() => session.Apply(1002, -1));
        Assert.Throws<InvalidOperationException>(() => session.Apply(2002, -1));
        var c = Fight(engine);
        Assert.Equal(0, c.PotionSlots[2]);
        c.PotionSlots[2] = Potion("FirePotion");
        Assert.DoesNotContain(c.Hand.Count + 3, CombatEngine.ValidActions(c));
        Assert.Throws<InvalidOperationException>(() => session.Apply(1002, -1));
    }

    // Recreate the audited belt and the injected brew. The ancient and the fight are
    // controlled, so this remains independent of later changes to route generation.
    [Theory]
    [InlineData(12, 7, 6, 3)]
    [InlineData(13, 7, 7, 4)]
    [InlineData(13, 1, 7, 1)]
    public void ReplacingTheFirstOfFourBottlesDoesNotRollbackOrRerollOccupiedSlots(
        int revision, int reserve, int visible, int generated)
    {
        var session = new Session("regent", "BR8000081", $"kgame-wuxia-0.107.1-r{revision}");
        using var profile = RunProfile.Use(session.Profile);
        var engine = session.Engine;
        engine.Reset(session.Seed);
        var s = engine.State;
        s.NeowOptions[1] = Coffer;
        session.Apply(1, -1);
        Assert.Equal(4, s.UsablePotionSlots().Count(id => id != 0));
        Assert.Equal(0, engine.StartCombat(s.Deck.Select(x => x.DefId).ToArray(),
            (int)CombatFactory.ActOneEncounter.Cultists, s.Relics.Select(r => r.DefId).ToArray(),
            80, 80, s.PotionSlots, s.Gold));
        var c = s.ActiveCombat!;
        Assert.Equal(7, c.PotionReserve);
        c.PotionSlots[0] = Potion("EntropicBrew");
        c.PotionReserve = reserve;
        int[] preserved = c.PotionSlots[1..4];
        int draws = c.PotionGenerationRng!.CallCount;
        int action = c.Hand.Count + 1;
        Assert.Contains(action, Project(session, "actions"));
        session.Apply(action, -1);
        Assert.Equal(2, session.Revision);
        Assert.Equal(visible, Project(session, "potions").Length);
        Assert.Equal(3 + generated, c.PotionSlots.Count(id => id != 0));
        Assert.Equal(preserved, c.PotionSlots[1..4]);
        Assert.Equal(draws + 2 * generated, c.PotionGenerationRng.CallCount);
        Assert.Equal(reserve - generated, c.PotionReserve);
    }

    [Fact]
    public void TradeCanStillFindTheTenthSlotAfterAnEarlierBottleIsDiscarded()
    {
        var session = NewSession(0);
        using var profile = RunProfile.Use(session.Profile);
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        Expand(s, Coffer, Belt, Holster);
        Array.Clear(s.PotionSlots);
        s.PotionSlots[8] = Potion("BloodPotion");
        s.PotionSlots[9] = Potion("FirePotion");
        RunNonCombatEffects.BeginEvent(s, RunConstants.EventTheFutureOfPotions);
        Assert.Contains(1, Project(session, "actions"));
        session.Apply(1008, -1);
        Assert.DoesNotContain(1, Project(session, "actions"));
        session.Apply(0, -1);
        Assert.Equal(0, s.PotionSlots[9]);
        Assert.Equal(RunPhase.CardReward, s.Phase);
        Assert.Contains(s.RewardCards, id => id != 0);
    }
}
