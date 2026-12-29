using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Rng;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
using K = Sts2Emulator.Core.Run.RunConstants;

namespace Sts2Emulator.Tests;

/// <summary>Keep a run and its combat-local random streams on the same path at settlement.</summary>
public sealed class P2AfterCombatStreamTests
{
    private const int Chaos = 82, Trash = 515, Turbo = 518, Strike = 471;
    private static RunEngine Enter(int preload = 0)
    {
        var g = new RunEngine();
        g.Reset("BR8000101");
        g.State.Rng.CombatCardSelection.AdvanceToCallCount(preload);
        g.State.Rng.CombatOrbs.AdvanceToCallCount(preload);
        EnterAgain(g);
        return g;
    }

    private static void EnterAgain(RunEngine g)
    {
        var s = g.State;
        s.CurrentNodeType = s.LastResolvedRoomType = K.NodeNormal;
        Assert.Equal(0, g.StartCombat([Strike, -Strike, Strike, Strike, Strike],
            (int)CombatFactory.ActOneEncounter.Cultists, [], 60, 80, [], 99));
        var fight = s.ActiveCombat!;
        fight.Enemies = [new EnemyState { DefId = 16, Hp = 128, MaxHp = 128 }];
        fight.Orbs.Clear();
        fight.OrbCapacity = 3;
        s.PotionRewardOdds = -1;
    }

    private static void Play(RunEngine engine, CardInstance card, int target = -1)
    {
        var combat = engine.State.ActiveCombat!;
        combat.Energy = 3;
        combat.Hand = [card];
        Assert.Equal(0, engine.Step(0, target, out _, out _, out _));
    }

    private static void Finish(RunEngine engine, bool win)
    {
        var fight = engine.State.ActiveCombat!;
        fight.Enemies = [new EnemyState { DefId = 16, Hp = 1, MaxHp = 1 }];
        fight.PlayerHp = win ? 40 : 2;
        Play(engine, new(win ? Strike : IC.Hemokinesis, false), 0);
        Assert.Equal(win, engine.State.LastPlayerWon);
        Assert.Equal(win ? RunPhase.RelicReward : RunPhase.Complete, engine.State.Phase);
    }

    [Theory]
    [InlineData(14, 0, 0, 1, 4, true)]
    [InlineData(14, 0, 0, 1, 4, false)]
    [InlineData(14, 7, 0, 2, 4, true)]
    [InlineData(14, 7, 1, 2, 4, false)]
    [InlineData(14, 2, 2, 2, 4, true)]
    [InlineData(14, 2, 5, 2, 4, false)]
    [InlineData(14, 5, 1, 2, 1, true)]
    [InlineData(14, 5, 3, 2, 0, true)]
    [InlineData(14, 2, 4, 0, 4, true)]
    [InlineData(13, 2, 5, 2, 4, true)]
    public void D11_ImprovementConsumesTheNextLocalDrawEvenAtDefeat(
        int revision, int preload, int draws, int amount, int eligible, bool won)
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", revision));
        using var experiment = BalanceSimulationProfile.Use(new(ReferenceMode: false, Continuity: false, OriginalCards: true, OriginalEvents: true));
        var g = Enter(preload);
        var s = g.State;
        var combat = s.ActiveCombat!;
        var reference = new GameRng(s.Rng.CombatCardSelection.RawSeed);
        var options = new List<int> { 0, 2, 3, 4 };
        foreach (var id in options.Skip(eligible))
            s.Deck[id] = s.Deck[id] with { Upgraded = true };
        options = options.Take(eligible).ToList();
        for (int n = 0; n < amount; n++)
            Play(g, new(K.CardMadScience, false, TinkerType: CardType.Power,
                TinkerRider: TinkerRider.Improvement), 0);
        Assert.Equal(amount, BuffSystem.Get(combat.PlayerBuffs, BuffId.Improvement));
        Assert.Equal(preload, combat.CardSelectionRng!.CallCount);
        for (int n = 0; n < draws; n++)
            combat.CardSelectionRng.Next(11);
        Assert.Equal(preload, s.Rng.CombatCardSelection.CallCount);
        reference.AdvanceToCallCount(preload + (revision >= 14 ? draws : 0));
        var expected = s.Deck.Select(c => c.Upgraded).ToArray();
        for (int n = 0; n < amount && options.Count > 0; n++)
        {
            int at = reference.NextInt(options.Count);
            expected[options[at]] = true;
            options.RemoveAt(at);
        }
        if (revision < 14) reference.AdvanceToCallCount(preload + draws);
        var clone = g.Clone();
        Finish(g, won);
        Finish(clone, won);
        int finalCount = preload + draws + (revision >= 14 ? Math.Min(amount, eligible) : 0);
        Assert.Equal(finalCount, reference.CallCount);
        Assert.Equal(finalCount, combat.CardSelectionRng.CallCount);
        Assert.Equal(expected, s.Deck.Select(c => c.Upgraded).ToArray());
        Assert.Equal(s.Deck, clone.State.Deck);
        Assert.Equal(finalCount, s.Rng.CombatCardSelection.CallCount);
        Assert.Equal(finalCount, clone.State.Rng.CombatCardSelection.CallCount);
        int next = reference.NextInt(100003);
        if (won)
        {
            EnterAgain(g);
            Assert.Equal(finalCount, s.ActiveCombat!.CardSelectionRng!.CallCount);
            Assert.Equal(next, s.ActiveCombat.CardSelectionRng.Next(100003));
        }
        Assert.Equal(next, clone.State.Rng.CombatCardSelection.NextInt(100003));
        Assert.Equal(next, s.Rng.CombatCardSelection.NextInt(100003));
    }

    [Theory]
    [InlineData(14, 0, false, false)]
    [InlineData(14, 0, true, false)]
    [InlineData(14, 0, false, true)]
    [InlineData(14, 4, true, false)]
    [InlineData(14, 4, false, true)]
    [InlineData(13, 0, false, false)]
    [InlineData(13, 4, true, false)]
    [InlineData(13, 4, false, true)]
    public void D11_RandomOrbsCarryAcrossFightsWithoutTouchingSelection(
        int revision, int start, bool upgraded, bool status)
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", revision));
        var g = Enter(start);
        var s = g.State;
        var expected = new GameRng(s.Rng.CombatOrbs.RawSeed);
        expected.AdvanceToCallCount(start);
        for (int round = 0; round < 2; round++)
        {
            if (round > 0) EnterAgain(g);
            var c = s.ActiveCombat!;
            int before = expected.CallCount;
            Assert.Equal(before, s.Rng.CombatOrbs.CallCount);
            Assert.Equal(before, c.OrbGenerationRng!.CallCount);
            if (status)
            {
                Play(g, new(Trash, false));
                Play(g, new(Turbo, false));
            }
            else Play(g, new(Chaos, upgraded));
            int count = upgraded ? 2 : 1;
            Assert.Equal(before + count, c.OrbGenerationRng.CallCount);
            Assert.Equal(before, s.Rng.CombatOrbs.CallCount);
            Assert.Equal(Enumerable.Range(0, count).Select(_ => (OrbType)expected.NextInt(5)).ToArray(),
                c.Orbs.Select(o => o.Type).ToArray());
            Finish(g, true);
            if (revision < 14)
            {
                expected = new GameRng(s.Rng.CombatOrbs.RawSeed);
                expected.AdvanceToCallCount(start);
            }
            Assert.Equal(expected.CallCount, s.Rng.CombatOrbs.CallCount);
            Assert.Equal(start, s.Rng.CombatCardSelection.CallCount);
        }
        Assert.Equal(expected.NextInt(5), s.Rng.CombatOrbs.NextInt(5));
    }
}
