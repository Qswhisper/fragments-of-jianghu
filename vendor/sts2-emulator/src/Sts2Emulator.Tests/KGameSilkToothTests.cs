using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameSilkToothTests
{
    static void Step(RunEngine engine, int action, int target = -1) =>
        Assert.Equal(0, engine.Step(action, target, out _, out _, out _));

    static RunEngine Opening()
    {
        var engine = new RunEngine();
        engine.Reset("BR8000012");
        Assert.Equal(RunConstants.RelicSilkenTress, engine.State.NeowOptions[2]);
        Assert.Equal(99, engine.State.Gold);
        Step(engine, 2);
        Assert.Equal(0, engine.State.Gold);
        Step(engine, 0);
        return engine;
    }

    // Original A05 path, through the first fight and the first card-reward page.
    // Exercise the runtime projection as well as the three independent choices.
    [Theory]
    [InlineData(13, 0)]
    [InlineData(13, 1)]
    [InlineData(13, 2)]
    [InlineData(12, 0)]
    public void FirstRewardPreviewAndClaimAgreeAfterReplay(int revision, int pick)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        Session Replay()
        {
            var session = new Session("ironclad", "BR8000012", $"kgame-wuxia-0.107.1-r{revision}");
            session.Engine.Reset(session.Seed);
            (int Action, int Target)[] moves =
            [
                (2,-1), (0,-1), (0,-1), (1,1), (2,1), (0,-1), (2,-1), (3,1), (1,1),
                (3,-1), (0,0), (0,0), (1,0), (2,-1), (3,0), (0,-1), (0,-1), (0,-1)
            ];
            foreach (var move in moves)
                session.Apply(move.Action, move.Target);
            Assert.Equal(RunPhase.CardReward, session.Engine.State.Phase);
            return session;
        }

        var session = Replay();
        var state = session.Engine.State;
        int draws = state.PlayerRng.Rewards.CallCount;
        var expected = revision >= 13 ? Enchantment.Glam : Enchantment.None;
        var options = JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!["rewards"]!["cards"]!.AsArray();
        Assert.Equal(3, options.Count);
        Assert.All(options, card => Assert.Equal(expected.ToString(), card!["enchantment"]!.GetValue<string>()));
        Assert.Equal(draws, state.PlayerRng.Rewards.CallCount);
        var restored = Replay();
        session.Apply(pick, -1);
        restored.Apply(pick, -1);
        Assert.Equal(options[pick]!["id"]!.GetValue<int>(), state.Deck[^1].DefId);
        Assert.Equal(expected, state.Deck[^1].Enchantment);
        Assert.Equal(revision >= 13 ? 1 : 0, state.Deck[^1].EnchantAmount);
        Assert.False(state.SilkenTressPending);
        Assert.Equal(state.Deck, restored.Engine.State.Deck);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(RunConstants.RewardSkipAction)]
    [InlineData(RunConstants.RewardSacrificeAction)]
    public void RerollKeepsTheEffectUntilThisOfferIsAnswered(int answer)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var engine = Opening();
        var s = engine.State;
        s.Relics.Add(new(RelicEffects.Driftwood));
        s.Relics.Add(new(RunConstants.RelicPaelsWing));
        s.ExtraCardRewardsOwed = 1;
        RunRewardGenerator.EnterCardReward(s);
        Assert.Equal(-1, engine.Step(99, -1, out _, out _, out _));
        Assert.True(s.SilkenTressPending);
        var unspent = engine.Clone();
        Step(engine, RunConstants.RewardRerollAction);
        Assert.False(s.CardRewardRerollAvailable);
        for (int i = 0; i < s.RewardCards.Length; i++)
            Assert.Equal(Enchantment.Glam, RunRewardGenerator.RewardOption(s, i).Enchantment);
        int count = s.Deck.Count;
        Step(engine, answer);
        Assert.Equal(count + (answer == 0 ? 1 : 0), s.Deck.Count);
        Assert.False(s.SilkenTressPending);
        Assert.True(unspent.State.SilkenTressPending);
        Assert.Equal(RunPhase.CardReward, s.Phase);
        Assert.Equal(Enchantment.None, RunRewardGenerator.RewardOption(s, 0).Enchantment);
        Step(engine, 0);
        Assert.Equal(Enchantment.None, s.Deck[^1].Enchantment);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void SkippingTheEntireLootScreenOnlySpendsTheEffectIfItHadACardReward(bool hasCard)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var engine = Opening();
        var s = engine.State;
        if (hasCard)
            RunRewardGenerator.PopulateCardReward(s);
        s.Phase = RunPhase.RelicReward;
        s.RewardCardPending = hasCard;
        s.RewardGold = 10;
        Step(engine, RunConstants.RewardSkipAction);
        Assert.Equal(!hasCard, s.SilkenTressPending);
    }

    [Fact]
    public void FirstOfferRespectsIneligibleAndAlreadyEnchantedCardsAndCoversFourthOption()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var engine = Opening();
        var s = engine.State;
        s.Phase = RunPhase.CardReward;
        s.RewardCards = [IC.Inflame, IC.AscendersBane, IC.StrikeIronclad];
        s.LastingCandyRewardCard = IC.DemonForm;
        s.RewardEnchantIndex = 0;
        s.RewardEnchantment = Enchantment.Swift;
        Assert.Equal(Enchantment.Swift, RunRewardGenerator.RewardOption(s, 0).Enchantment);
        Assert.Equal(Enchantment.None, RunRewardGenerator.RewardOption(s, 1).Enchantment);
        Assert.Equal(Enchantment.Glam, RunRewardGenerator.RewardOption(s, 2).Enchantment);
        var wing = engine.Clone();
        Step(wing, 0);
        Assert.Equal(Enchantment.Swift, wing.State.Deck[^1].Enchantment);
        var fourth = RunRewardGenerator.RewardOption(s, RunConstants.RewardFourthCardAction);
        Step(engine, RunConstants.RewardFourthCardAction);
        Assert.Equal(Enchantment.Glam, fourth.Enchantment);
        Assert.Equal(fourth, s.Deck[^1]);
        Assert.False(s.SilkenTressPending);
    }

    [Theory]
    [InlineData(13, false, true)]
    [InlineData(13, true, false)]
    [InlineData(12, true, true)]
    public void ToothOfferRequiresFiveActualCandidates(int revision, bool fifthAlreadyUpgraded, bool offered)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var s = new RunState { Rng = new("BR8000070") };
        s.Deck.AddRange(Enumerable.Repeat(new CardInstance(IC.DefendIronclad, false), 4));
        s.Deck.Add(new(IC.StrikeIronclad, fifthAlreadyUpgraded));
        s.Deck.Add(new(IC.AscendersBane, false));
        var choices = RunNonCombatEffects.GenerateAncientOptions(s, RunConstants.AncientPael);
        Assert.Equal(offered, choices[1] == RunConstants.RelicPaelsTooth);
    }

    static RunEngine WithTooth()
    {
        var engine = new RunEngine();
        engine.Reset("BR8000070");
        var s = engine.State;
        // Make all five otherwise-identical copies distinguishable.
        for (int i = 0; i < 5; i++)
            s.Deck[i] = new(IC.StrikeIronclad, false, Enchantment: Enchantment.Sharp, EnchantAmount: i + 1);
        s.NeowOptions[0] = RunConstants.RelicPaelsTooth;
        Step(engine, 0);
        Assert.Equal(DeckSelection.RemoveUpgradable, s.PendingSelectionKind);
        Assert.Equal(-1, engine.Step(99, -1, out _, out _, out _));
        Assert.Empty(s.PaelsToothCards);
        for (int i = 0; i < 5; i++)
            Step(engine, 0);
        Assert.Equal(5, s.Deck.Count);
        return engine;
    }

    // Resolve a one-hit victory through RunEngine.Step, including post-combat sync.
    static void Win(RunEngine engine)
    {
        var s = engine.State;
        s.Phase = RunPhase.Combat;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        s.ActiveCombatRng = new CountingRandom(13);
        s.ActiveCombat = new CombatState
        {
            AscensionLevel = 0, PlayerHp = 80, PlayerMaxHp = 80, Energy = 3, MaxEnergy = 3,
            Relics = [..s.Relics], Hand = [new(IC.StrikeIronclad, false)],
            Enemies = [new EnemyState { DefId = 16, Hp = 1, MaxHp = 1 }],
        };
        Step(engine, 0, 0);
        Assert.True(s.LastPlayerWon);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
    }

    [Fact]
    public void ToothReturnsOneUpgradedOriginalPerVictoryWithoutReplacementOrCloneAliasing()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var engine = WithTooth();
        var s = engine.State;
        var originals = s.PaelsToothCards.ToList();
        Assert.Equal(5, originals.Count);
        var fork = engine.Clone();
        for (int n = 1; n <= 6; n++)
        {
            int count = s.PaelsToothCards.Count;
            Win(engine);
            Assert.Equal(count, fork.State.PaelsToothCards.Count);
            Assert.Equal(Math.Max(5 - n, 0), s.PaelsToothCards.Count);
            Assert.Equal(5 + Math.Min(n, 5), s.Deck.Count);
            if (n <= 5)
            {
                Assert.True(s.Deck[^1].Upgraded);
                Assert.True(originals.Remove(s.Deck[^1] with { Upgraded = false }));
            }
            Win(fork);
            Assert.Equal(s.Deck, fork.State.Deck);
            Assert.Equal(s.PaelsToothCards, fork.State.PaelsToothCards);
        }
        Assert.Empty(originals);
    }

    [Fact]
    public void ToothIsInertInOldRunsAndNeitherObligationLeaksAcrossReset()
    {
        using (RunProfile.Use(RunProfile.For("ironclad", 12)))
        {
            var old = WithTooth();
            Assert.Empty(old.State.PaelsToothCards);
            Win(old);
            Assert.Equal(5, old.State.Deck.Count);
        }
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var current = WithTooth();
        RunNonCombatEffects.ApplyRelicPickup(current.State, RunConstants.RelicSilkenTress);
        Assert.True(current.State.SilkenTressPending);
        Assert.NotEmpty(current.State.PaelsToothCards);
        current.Reset("BR8000012");
        Assert.False(current.State.SilkenTressPending);
        Assert.Empty(current.State.PaelsToothCards);
    }
}
