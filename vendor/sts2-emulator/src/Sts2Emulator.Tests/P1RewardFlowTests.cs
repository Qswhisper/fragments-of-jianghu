using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

/// <summary>
/// Fixtures pin shop stock or blessings. Replays go through the session action log.
/// The ordered-pair sweep uses the engine and action mask without rendering views.
/// </summary>
public sealed class P1RewardFlowTests
{
    private const string R13 = "kgame-wuxia-0.107.1-r13";
    private const string R12 = "kgame-wuxia-0.107.1-r12";
    private const int Remove = RunConstants.ShopRemoveAction;
    private const int Skip = RunConstants.RewardSkipAction;
    private const int Buy = 7; // First relic on the shelf

    private static Session Fresh(string rules = R13, int ascension = 0, string seed = "P1REWARDS")
    {
        var game = new Session("ironclad", seed, rules, ascension);
        game.Engine.Reset(game.Seed);
        return game;
    }

    private static bool Allows(Session game, int action)
    {
        var mask = new int[RunConstants.MaxActions];
        game.Engine.WriteActionMask(mask);
        return mask[action] != 0;
    }

    // Replay the moves against a fresh, identical fixture. Neither the in-memory
    // engine nor its random streams are carried across the interruption.
    private static Session Resume(Session original, Func<Session> fixture)
    {
        static JsonObject View(Session s)
        {
            var view = JsonSerializer.SerializeToNode(s.View(), RunApi.Json)!.AsObject();
            view.Remove("id");
            return view;
        }

        var replay = fixture();
        foreach (var move in original.Actions)
            replay.Apply(move.Action, move.Target);
        Assert.True(JsonNode.DeepEquals(View(original), View(replay)), "Replayed view differs");
        return replay;
    }

    private static Session AtOrobas()
    {
        var game = Fresh();
        var engine = game.Engine;
        Assert.True(engine.EnterNextAct());
        engine.State.Ancient = RunConstants.AncientOrobas;
        Assert.Equal(0, engine.Step(0, -1, out _, out _, out _));
        Assert.Equal(RunPhase.Ancient, engine.State.Phase);
        engine.State.NeowOptions[0] = RunConstants.RelicSeaGlass;
        return game;
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(15)]
    public void A01_SeaGlassClosesBeforeTheFirstPaidRemoval(int picks)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = AtOrobas();
        int before = game.Engine.State.Deck.Count;
        game.Apply(0, -1);
        var state = game.Engine.State;
        Assert.Equal(RunPhase.TransformSelect, state.Phase);
        Assert.True(state.PendingOfferOptional);
        Assert.Equal(15, state.PendingOfferCards.Length);
        int[] offer = state.PendingOfferCards.ToArray();
        for (var i = 0; i < picks; i++)
        {
            Assert.Equal(15 - i, state.PendingOfferCards.Length);
            game.Apply(0, -1);
        }
        game = Resume(game, AtOrobas);
        state = game.Engine.State;
        if (picks < 15)
            game.Apply(15 - picks, -1);
        Assert.Equal(RunPhase.Ancient, state.Phase);
        Assert.Empty(state.PendingOfferCards);
        Assert.Equal(0, state.PendingOfferPicks);
        Assert.False(state.PendingOfferOptional);
        Assert.Equal(offer.Take(picks), state.Deck.Skip(before).Select(c => c.DefId));
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Map, state.Phase);
        RunRewardGenerator.EnterShop(state);
        state.Gold = 229;
        var expected = state.Deck.Skip(1).ToArray();
        game.Apply(Remove, 0);
        Assert.Equal(RunPhase.Shop, state.Phase);
        Assert.Equal(154, state.Gold);
        Assert.Equal(expected, state.Deck);
        Assert.False(Allows(game, Remove));
    }

    private static Session AtRemoval(string rules = R13)
    {
        var game = Fresh(rules, 5);
        var state = game.Engine.State;
        RunRewardGenerator.EnterShop(state);
        state.Gold = 106;
        state.Relics.Add(new RelicInstance(RelicEffects.MawBank));
        state.Deck[1] = state.Deck[1] with { Upgraded = true };
        Assert.Equal(75, state.ShopCosts[Remove]);
        Assert.Equal(RunConstants.CardAscendersBane, state.Deck[^1].DefId);
        return game;
    }

    private static void NoCharge(RunState state)
    {
        Assert.Equal(106, state.Gold);
        Assert.Equal(0, state.ShopRemovalsUsed);
        Assert.False(state.ShopRemovalUsedThisVisit);
        Assert.Equal(0, state.Relics.Single(r => r.DefId == RelicEffects.MawBank).Counter);
    }

    [Fact]
    public void A02_EternalAndStaleTargetsCannotSpendGoldOrUseTheService()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13, 5));
        var game = AtRemoval();
        var state = game.Engine.State;
        var original = state.Deck.ToArray();
        foreach (int index in new[] { original.Length - 1, original.Length, int.MaxValue })
        {
            Assert.Equal(-1, game.Engine.Step(Remove, index, out _, out _, out _));
            NoCharge(state);
            Assert.Equal(original, state.Deck);
            Assert.Equal(RunPhase.Shop, state.Phase);
            Assert.Equal(DeckSelection.None, state.PendingSelectionKind);
        }

        // This copy of Strike is upgraded. Removing a different copy is observable.
        game.Apply(Remove, 1);
        game = Resume(game, () => AtRemoval());
        state = game.Engine.State;
        Assert.Equal(new Move(Remove, 1), Assert.Single(game.Actions));
        Assert.Equal(original.Where((_, i) => i != 1), state.Deck);
        Assert.Equal(31, state.Gold);
        Assert.Equal(1, state.ShopRemovalsUsed);
        Assert.True(state.ShopRemovalUsedThisVisit);
        Assert.Equal(1, state.Relics.Single(r => r.DefId == RelicEffects.MawBank).Counter);
        Assert.False(Allows(game, Remove));
        Assert.Equal(-1, game.Engine.Step(Remove, 0, out _, out _, out _));
        Assert.Equal(31, state.Gold);
    }

    [Fact]
    public void A02_NoServiceWhenEveryCardIsEternal()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13, 5));
        var game = AtRemoval();
        var s = game.Engine.State;
        s.Deck = [s.Deck[^1], s.Deck[^1]];
        Assert.False(Allows(game, Remove));
        Assert.Equal(-1, game.Engine.Step(Remove, 0, out _, out _, out _));
        Assert.Equal(-1, game.Engine.Step(Remove, -1, out _, out _, out _));
        NoCharge(s);
        Assert.Equal(RunPhase.Shop, s.Phase);
    }

    [Theory]
    [InlineData(12, R12)]
    [InlineData(13, R13)]
    public void A02_TwoStepRemovalChargesOnlyOnceAndOldPaidSelectionsCanResume(
        int revision, string rules)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision, 5));
        var game = AtRemoval(rules);
        game.Apply(Remove, -1);
        game = Resume(game, () => AtRemoval(rules));
        var s = game.Engine.State;
        Assert.Equal(RunPhase.TransformSelect, s.Phase);
        var view = JsonSerializer.SerializeToNode(game.View(), RunApi.Json)!;
        Assert.Equal(revision == 13, view["shop"]!["paymentPending"]!.GetValue<bool>());
        Assert.False(view["deck"]![1]!["eternal"]!.GetValue<bool>());
        Assert.True(view["deck"]![s.Deck.Count - 1]!["eternal"]!.GetValue<bool>());
        Assert.True(Allows(game, 1));
        Assert.False(Allows(game, s.Deck.Count - 1));
        if (revision == 13)
            NoCharge(s);
        else
            Assert.Equal(31, s.Gold);
        int count = s.Deck.Count;
        game.Apply(1, -1);
        Assert.Equal(count - 1, s.Deck.Count);
        Assert.Equal(31, s.Gold);
        Assert.Equal(1, s.ShopRemovalsUsed);
        Assert.Equal(RunPhase.Shop, s.Phase);
    }

    private static Session AtStock(int relic, bool full = false, bool reroll = false)
    {
        var game = Fresh();
        var s = game.Engine.State;
        s.Gold = 800;
        s.CurrentNodeType = RunConstants.NodeShop;
        RunRewardGenerator.EnterShop(s);
        s.ShopRelics[0] = relic;
        s.ShopCosts[Buy] = relic == RelicEffects.Cauldron ? 230 : 216;
        if (reroll) s.Relics.Add(new RelicInstance(RelicEffects.Driftwood));
        if (full)
            for (int i = 0; i < s.MaxPotionSlots; i++)
                s.PotionSlots[i] = 2 + i;
        return game;
    }

    private static void ReturnedToOriginalShop(Session game, int[] shelves, int paid)
    {
        var s = game.Engine.State;
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(800 - paid, s.Gold);
        Assert.Equal(shelves, s.ShopCards);
        Assert.Equal(0, s.ShopRelics[0]);
        Assert.False(Allows(game, Buy));
        Assert.False(RunRewardGenerator.HasPendingRewards(s));
        Assert.Empty(s.PendingPotionRewards);
        Assert.Equal(0, s.ExtraCardRewardsOwed);
        Assert.All(s.RewardCards, c => Assert.Equal(0, c));
        int cost = s.ShopCosts[0];
        game.Apply(0, -1);
        Assert.Equal(800 - paid - cost, s.Gold);
        Assert.Equal(shelves[0], s.Deck[^1].DefId);
        game.Apply(RunConstants.ShopSkipAction, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.False(RunRewardGenerator.HasPendingRewards(s));
    }

    [Theory]
    [InlineData(0)] // Leave all five
    [InlineData(3)] // Take a card, skip a card, ...
    [InlineData(5)] // Take all five, rerolling the second
    public void A03_OrrerySettlesExactlyFiveChoicesThenAllowsAnotherPurchase(int take)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        Session Stock() => AtStock(RelicEffects.Orrery, reroll: take == 5);
        var game = Stock();
        var shelves = game.Engine.State.ShopCards.ToArray();
        var expected = game.Engine.State.Deck.Select(c => c.DefId).ToList();
        game.Apply(Buy, -1);
        for (int i = 0; i < 5; i++)
        {
            Assert.Equal(RunPhase.CardReward, game.Engine.State.Phase);
            if (i == 1 && take == 5)
            {
                game.Apply(RunConstants.RewardRerollAction, -1);
                Assert.False(Allows(game, RunConstants.RewardRerollAction));
            }
            if (i == 1 || i == 4) game = Resume(game, Stock);
            var s = game.Engine.State;
            Assert.All(s.RewardCards, card => Assert.True(card > 0));
            int action = take == 5 || (take == 3 && i % 2 == 0) ? i % 3 : Skip;
            if (action != Skip) expected.Add(s.RewardCards[action]);
            game.Apply(action, -1);
            Assert.Equal(expected, s.Deck.Select(c => c.DefId));
        }
        ReturnedToOriginalShop(game, shelves, 216);
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public void A03_CauldronPresentsFiveSeparateDosesEvenWithAFullBelt(bool full, bool skipAll)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        Session Stock() => AtStock(RelicEffects.Cauldron, full);
        var game = Stock();
        var shelves = game.Engine.State.ShopCards.ToArray();
        var belt = game.Engine.State.PotionSlots.ToArray();
        game.Apply(Buy, -1);
        for (int i = 0; i < 5; i++)
        {
            Assert.Equal(RunPhase.RelicReward, game.Engine.State.Phase);
            int dose = game.Engine.State.RewardPotion;
            Assert.True(dose > 0);
            if (full && i == 0)
            {
                Assert.Throws<InvalidOperationException>(() => game.Apply(0, -1));
                Assert.Equal(dose, game.Engine.State.RewardPotion);
                Assert.Single(game.Actions);
            }
            if (i == 1 || i == 4) game = Resume(game, Stock);
            var s = game.Engine.State;
            if (skipAll || i % 2 == 1)
                game.Apply(Skip, -1);
            else
            {
                int slot = i / 2;
                if (full) game.Apply(1000 + slot, -1);
                Assert.Equal(dose, s.RewardPotion);
                game.Apply(0, -1);
                belt[slot] = dose;
            }
            Assert.Equal(belt, s.PotionSlots);
        }
        ReturnedToOriginalShop(game, shelves, 230);
    }

    private static int Curses(RunState s) => s.Deck.Count(c => Cards.Get(c.DefId).Type == CardType.Curse);

    private static void ClaimBonesChild(Session game, int id)
    {
        var s = game.Engine.State;
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.Equal(id, s.RelicReward);
        Assert.True(s.PendingNeowsBonesCurse);
        Assert.False(Allows(game, Skip));
        Assert.Equal(-1, game.Engine.Step(Skip, -1, out _, out _, out _));
        Assert.Equal(id, s.RelicReward);
        game.Apply(0, -1);
        Assert.Single(s.Relics, r => r.DefId == id);
    }

    private static void FinishedBones(Session game, int expectedCurses = 1)
    {
        var s = game.Engine.State;
        Assert.Equal(RunPhase.Ancient, s.Phase);
        Assert.True(s.NeowAwaitingProceed);
        Assert.False(s.PendingNeowsBonesCurse);
        Assert.Null(s.NextBonesRelic);
        Assert.Equal(expectedCurses, Curses(s));
        Assert.False(RunRewardGenerator.HasPendingRewards(s));
        Assert.Equal(DeckSelection.None, s.PendingSelectionKind);
        Assert.Empty(s.PendingOfferCards);
        Assert.Empty(s.BundleOffer);
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.Equal(expectedCurses, Curses(s));
    }

    [Fact]
    public void A04_AuditedOpeningResumesInsideBothChildChoicesAndChargesTheCurseLast()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        // T01 is a real opening: no injection or altered actions are needed here.
        static Session Start() => Fresh(seed: "BR8000003");
        var game = Start();
        game.Apply(2, -1);
        ClaimBonesChild(game, RunConstants.RelicNewLeaf);
        game = Resume(game, Start);
        Assert.Equal(DeckSelection.TransformToRandom, game.Engine.State.PendingSelectionKind);
        game.Apply(0, -1);
        Assert.Equal(0, Curses(game.Engine.State));

        ClaimBonesChild(game, RunConstants.RelicScrollBoxes);
        Assert.Equal(RunPhase.BundleSelect, game.Engine.State.Phase);
        game.Apply(0, -1);
        game.Apply(1, -1);
        game = Resume(game, Start);
        var s = game.Engine.State;
        var bundle = s.BundleOffer.Skip(3).ToArray();
        Assert.Equal(3, bundle.Length);
        Assert.Equal(0, Curses(s));
        int before = s.Deck.Count;
        game.Apply(RunConstants.BundleConfirmAction, -1);
        Assert.Equal(bundle, s.Deck.Skip(before).Take(3).Select(c => c.DefId));
        Assert.Equal(before + 4, s.Deck.Count);
        FinishedBones(game);
    }

    [Fact]
    public void A04_All650OrderedBlessingPairsSettleTheirChoicesBeforeTheFinalCurse()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        int[] pool = [.. RunConstants.NeowCurseOptions, .. RunConstants.NeowPositiveOptions,
            .. RunConstants.NeowPairedOptions];
        var choices = pool.Where(id => id != RunConstants.RelicNeowsBones).Distinct().ToArray();
        Assert.Equal(26, choices.Length);
        var opening = Fresh().Engine;
        opening.State.NeowOptions[2] = RunConstants.RelicNeowsBones;
        Assert.Equal(0, opening.Step(2, -1, out _, out _, out _));
        var mask = new int[RunConstants.MaxActions];
        int pairs = 0;
        static int OwnCurse(int child) =>
            child is RunConstants.RelicCursedPearl or RunConstants.RelicHeftyTablet ? 1 : 0;
        static bool OpenCard(int id) => id == 0 || RunRewardGenerator.IsAllowedSolo(id);

        foreach (int first in choices)
        foreach (int second in choices)
        {
            if (first == second) continue;
            string pair = $"Blessings {first} -> {second}";
            var engine = opening.Clone();
            var s = engine.State;
            s.RelicReward = first;
            s.PendingBonusRelicRewards = [second];
            int claimed = 0;
            for (int step = 0; s.Phase != RunPhase.Ancient && step < 20; step++)
            {
                Assert.True(s.PendingNeowsBonesCurse, $"{pair} paid the curse early");
                Assert.True(s.RewardCards.All(OpenCard) && s.BundleOffer.All(OpenCard)
                    && s.PendingOfferCards.All(OpenCard), $"{pair} offered an unavailable card");
                engine.WriteActionMask(mask);
                if (s.Phase == RunPhase.RelicReward && s.RelicReward != 0 && s.NextBonesRelic is null)
                {
                    Assert.True(claimed < 2 && s.RelicReward == (claimed == 0 ? first : second)
                        && mask[Skip] == 0, $"{pair} child {claimed + 1} offered {s.RelicReward}");
                    Assert.True(Curses(s) == (claimed == 0 ? 0 : OwnCurse(first)),
                        $"{pair} unexpected curse before child {claimed + 1}");
                    claimed++;
                }
                int action = s.Phase == RunPhase.BundleSelect && s.SelectedBundle >= 0
                    ? RunConstants.BundleConfirmAction : Array.FindIndex(mask, value => value != 0);
                Assert.True(action >= 0 && mask[action] != 0, $"{pair} stalled at {s.Phase}");
                int status = engine.Step(action, -1, out _, out bool terminal, out bool truncated);
                Assert.True(status == 0 && !terminal && !truncated, $"{pair} step {step}, action {action}");
            }

            Assert.True(s.Phase == RunPhase.Ancient && s.NeowAwaitingProceed && claimed == 2,
                $"{pair} stopped at {s.Phase} with {claimed} children");
            Assert.True(s.Relics.Select(r => r.DefId).Where(id => id == first || id == second)
                .SequenceEqual(new[] { first, second }), $"{pair} wrong relic order or multiplicity");
            Assert.True(!s.PendingNeowsBonesCurse && !s.PendingHeftyTabletCurse && s.NextBonesRelic is null
                && !RunRewardGenerator.HasPendingRewards(s) && s.PendingPotionRewards.Count == 0
                && s.ExtraCardRewardsOwed == 0 && s.PendingSelectionKind == DeckSelection.None
                && s.PendingSelectionCount == 0 && s.PendingOfferCards.Length == 0
                && !s.PendingOfferOptional && s.PendingOfferPicks == 0
                && s.BundleOffer.Length == 0 && s.SelectedBundle == -1, $"{pair} left a pending choice");
            Assert.True(s.Deck.All(c => RunRewardGenerator.IsAllowedSolo(c.DefId)),
                $"{pair} granted an unavailable card");
            var last = Cards.Get(s.Deck[^1].DefId);
            int expected = 1 + OwnCurse(first) + OwnCurse(second);
            Assert.True(Curses(s) == expected && last.Type == CardType.Curse && last.CanBeGeneratedByModifiers,
                $"{pair} expected {expected} curse(s), got {Curses(s)} with {last.Entry} last");
            Assert.True(engine.Step(0, -1, out _, out _, out _) == 0 && s.Phase == RunPhase.Map
                && Curses(s) == expected, $"{pair} failed to leave cleanly");
            pairs++;
        }
        Assert.Equal(650, pairs);
    }

    [Theory]
    [InlineData(RunConstants.RelicHeftyTablet, 1, 1)]
    [InlineData(RunConstants.RelicLeadPaperweight, 1, 0)]
    [InlineData(RunConstants.RelicNewLeaf, 0, 0)]
    [InlineData(RunConstants.RelicPomander, 0, 0)]
    [InlineData(RunConstants.RelicPrecariousShears, -2, 0)]
    [InlineData(RunConstants.RelicPreciseScissors, -1, 0)]
    [InlineData(RunConstants.RelicScrollBoxes, 3, 0)]
    [InlineData(RunConstants.RelicSmallCapsule, 0, 0)]
    [InlineData(RunConstants.RelicKaleidoscope, 2, 0)]
    [InlineData(RunConstants.RelicLostCoffer, 1, 0)]
    public void A04_NestedRewardInEitherPositionCannotConsumeItsSibling(
        int nested, int netCards, int extraCurses)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        foreach (bool first in new[] { true, false })
        {
            var game = Fresh();
            var s = game.Engine.State;
            int count = s.Deck.Count;
            s.NeowOptions[2] = RunConstants.RelicNeowsBones;
            game.Apply(2, -1);
            // Replace only the offer, not its state machine. Winged Boots has no choices.
            const int other = RunConstants.RelicWingedBoots;
            s.RelicReward = first ? nested : other;
            s.PendingBonusRelicRewards = [first ? other : nested];
            if (!first) ClaimBonesChild(game, other);
            ClaimBonesChild(game, nested);
            Assert.Equal(0, Curses(s));
            switch (nested)
            {
                case RunConstants.RelicScrollBoxes:
                    Assert.Equal(RunPhase.BundleSelect, s.Phase);
                    game.Apply(1, -1);
                    game.Apply(RunConstants.BundleConfirmAction, -1);
                    break;
                case RunConstants.RelicSmallCapsule:
                    Assert.Equal(RunPhase.RelicReward, s.Phase);
                    int bonus = s.RelicReward;
                    Assert.NotEqual(0, bonus);
                    Assert.NotEqual(other, bonus);
                    game.Apply(0, -1);
                    Assert.Contains(s.Relics, r => r.DefId == bonus);
                    break;
                case RunConstants.RelicLostCoffer:
                    int potion = s.RewardPotion;
                    Assert.True(potion > 0);
                    game.Apply(0, -1);
                    Assert.Contains(potion, s.PotionSlots);
                    game.Apply(0, -1);
                    Assert.Equal(RunPhase.CardReward, s.Phase);
                    game.Apply(1, -1);
                    break;
                case RunConstants.RelicKaleidoscope:
                    for (int i = 0; i < 2; i++)
                    {
                        Assert.Equal(RunPhase.RelicReward, s.Phase);
                        game.Apply(0, -1);
                        Assert.Equal(RunPhase.CardReward, s.Phase);
                        Assert.All(s.RewardCards, id =>
                        {
                            Assert.True(RunRewardGenerator.IsAllowedSolo(id));
                            Assert.Contains(id, RunProfile.Current.OtherCards.ToArray());
                        });
                        game.Apply(1, -1);
                    }
                    break;
                default:
                    Assert.Equal(RunPhase.TransformSelect, s.Phase);
                    game.Apply(0, -1);
                    if (nested == RunConstants.RelicPrecariousShears)
                    {
                        Assert.Equal(RunPhase.TransformSelect, s.Phase);
                        game.Apply(0, -1);
                    }
                    break;
            }
            if (first)
            {
                Assert.Equal(extraCurses, Curses(s));
                ClaimBonesChild(game, other);
            }
            Assert.Equal(count + netCards + extraCurses + 1, s.Deck.Count);
            FinishedBones(game, extraCurses + 1);
        }
    }
}
