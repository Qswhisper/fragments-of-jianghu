using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameParasolRewardTests
{
    private const int Potions = RelicEffects.Cauldron;
    private const int Cards = RelicEffects.Orrery;
    private const int Copy = RelicEffects.DollysMirror;
    private const int Skip = RunConstants.RewardSkipAction;
    private const int BottleOnShelf = 6;

    // Use the real sweep with a fixed shelf. The shop prices exceed our
    // gold and the belt is full, so the two free purchases cannot be faked
    // by clicking a standard shop action or automatically taking each dose.
    private static Session Shop(int[] shelf)
    {
        string rules = $"kgame-wuxia-0.107.1-r{RunProfile.Current.AdaptationRevision}";
        var game = new Session("ironclad", "PARASOLP1", rules);
        game.Engine.Reset(game.Seed);
        var s = game.Engine.State;
        s.CurrentNodeType = RunConstants.NodeShop;
        s.Phase = RunPhase.Shop;
        s.Gold = 41;
        Array.Fill(s.ShopCosts, 400);
        s.Relics.Add(new RelicInstance(RunConstants.RelicLordsParasol));
        s.Relics.Add(new RelicInstance(RelicEffects.MawBank));
        for (int i = 0; i < s.UsablePotionSlotCount; i++) s.PotionSlots[i] = 2 + i;
        s.ShopCards[0] = s.Deck[0].DefId;
        shelf.CopyTo(s.ShopRelics, 0);
        s.ShopPotions[0] = BottleOnShelf;
        s.ParasolSweepPending = true;
        RunRewardGenerator.ContinueLordsParasolSweep(s);
        return game;
    }

    private static JsonObject Snapshot(Session session)
    {
        var view = JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!.AsObject();
        view.Remove("id");
        return view;
    }

    private static Session Replay(Session original, int[] shelf)
    {
        var copy = Shop(shelf);
        foreach (var move in original.Actions)
            copy.Apply(move.Action, move.Target);
        Assert.True(JsonNode.DeepEquals(Snapshot(original), Snapshot(copy)));
        Assert.Equal(original.Engine.State.PlayerRng.Rewards.CallCount, copy.Engine.State.PlayerRng.Rewards.CallCount);
        return copy;
    }

    [Theory]
    [InlineData(Potions)]
    [InlineData(Cards)]
    public void A03_EnteringTheShopPausesOnTheLastRelicSlot(int relic)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = new Session("ironclad", "PARASOLENTRY", WuxiaRules.Version);
        game.Engine.Reset(game.Seed);
        var s = game.Engine.State;
        s.CurrentNodeType = RunConstants.NodeShop;
        s.Relics.Add(new RelicInstance(RunConstants.RelicLordsParasol));
        // A normal merchant rolls the first two slots, then asks for a Shop
        // relic. Restrict just that last queue, letting the shop do the rest.
        foreach (int id in s.RelicBag.Remaining.ToArray())
            if (id != relic && Sts2Emulator.GeneratedData.Relics.Get(id).Rarity == RelicRarity.Shop)
                s.RelicBag.Remove(id);

        RunRewardGenerator.EnterShop(s);
        Assert.All(s.ShopCards, id => Assert.Equal(0, id));
        Assert.All(s.ShopRelics, id => Assert.Equal(0, id));
        Assert.All(s.ShopPotions, id => Assert.NotEqual(0, id));
        Assert.True(s.ParasolSweepPending);
        Assert.Contains(s.Relics, r => r.DefId == relic);
        for (int i = 0; i < 5; i++)
        {
            Assert.Equal(relic, s.ShopRewardSource);
            Assert.Equal(relic == Potions ? RunPhase.RelicReward : RunPhase.CardReward, s.Phase);
            game.Apply(Skip, -1);
        }
        Assert.False(s.ParasolSweepPending);
        Assert.Equal(DeckSelection.Remove, s.PendingSelectionKind);
        Assert.All(s.ShopPotions, id => Assert.Equal(0, id));
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(1, s.ShopRemovalsUsed);
    }

    [Theory]
    [InlineData(false, new int[] { Potions, Cards })]
    [InlineData(true, new int[] { Cards, Potions })]
    [InlineData(true, new int[] { Copy, Cards, Potions })]
    [InlineData(true, new int[] { Potions, Copy, Cards })]
    [InlineData(false, new int[] { Cards, Potions, Copy })]
    public void A03_SweepWaitsForEachRelicThenGivesOneFreeRemoval(bool takeSome, int[] shelf)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = Shop(shelf);
        var deck = game.Engine.State.Deck.ToList();
        Assert.Equal(11, deck.Count); // one free shelf card
        var belt = game.Engine.State.PotionSlots.ToArray();
        for (int i = 0; i < shelf.Length; i++)
        {
            int current = shelf[i];
            game = Replay(game, shelf);
            var s = game.Engine.State;
            Assert.True(s.ParasolSweepPending);
            Assert.False(s.ShopRemovalUsedThisVisit);
            Assert.Equal(0, s.ShopRemovalsUsed);
            Assert.Equal(BottleOnShelf, s.ShopPotions[0]);
            Assert.All(s.ShopCards, id => Assert.Equal(0, id));
            for (int j = 0; j < shelf.Length; j++)
                Assert.Equal(j <= i ? 0 : shelf[j], s.ShopRelics[j]);

            if (current == Copy)
            {
                Assert.Equal(0, s.ShopRewardSource);
                Assert.Equal(RunPhase.TransformSelect, s.Phase);
                Assert.Equal(DeckSelection.Duplicate, s.PendingSelectionKind);
                deck.Add(deck[0]);
                game.Apply(0, -1);
                continue;
            }

            for (int step = 0; step < 5; step++)
            {
                if (step == 2) game = Replay(game, shelf);
                s = game.Engine.State;
                var rewards = Snapshot(game)["rewards"]!.AsObject();
                Assert.Equal(current, rewards["shopSource"]!.GetValue<int>());
                Assert.Equal(5 - step, rewards["left"]!.GetValue<int>());
                Assert.Equal(41, s.Gold);
                Assert.True(s.ParasolSweepPending);
                Assert.Equal(BottleOnShelf, s.ShopPotions[0]);
                Assert.Equal(DeckSelection.None, s.PendingSelectionKind);
                bool take = takeSome && step % 2 == 0;
                if (current == Potions)
                {
                    Assert.Equal(RunPhase.RelicReward, s.Phase);
                    int id = s.RewardPotion;
                    Assert.True(id > 0);
                    Assert.Equal(4 - step, s.PendingPotionRewards.Count);
                    Assert.All(s.RewardCards, card => Assert.Equal(0, card));
                    Assert.Throws<InvalidOperationException>(() => game.Apply(0, -1));
                    Assert.Equal(id, s.RewardPotion);
                    if (take)
                    {
                        game.Apply(1000, -1); // discard before accepting this dose
                        belt[0] = id;
                    }
                }
                else
                {
                    Assert.Equal(RunPhase.CardReward, s.Phase);
                    Assert.Equal(4 - step, s.ExtraCardRewardsOwed);
                    Assert.All(s.RewardCards, card => Assert.True(card > 0));
                    Assert.Empty(s.PendingPotionRewards);
                    if (take) deck.Add(RunRewardGenerator.RewardOption(s, 0));
                }
                game.Apply(take ? 0 : Skip, -1);
                Assert.Equal(deck, s.Deck);
                Assert.Equal(belt, s.PotionSlots);
            }
        }

        game = Replay(game, shelf);
        var final = game.Engine.State;
        Assert.Equal(RunPhase.TransformSelect, final.Phase);
        Assert.Equal(DeckSelection.Remove, final.PendingSelectionKind);
        Assert.False(final.ParasolSweepPending);
        Assert.False(final.ShopRemovalPending);
        Assert.True(final.ShopRemovalUsedThisVisit);
        Assert.Equal(1, final.ShopRemovalsUsed);
        Assert.Equal(0, final.ShopRewardSource);
        Assert.Equal(0, final.ExtraCardRewardsOwed);
        Assert.Empty(final.PendingPotionRewards);
        Assert.False(RunRewardGenerator.HasPendingRewards(final));
        Assert.Equal(BottleOnShelf, final.ShopPotions[0]); // belt is full again
        foreach (int id in shelf) Assert.Single(final.Relics, relic => relic.DefId == id);
        deck.RemoveAt(0);
        game.Apply(0, -1);
        Assert.Equal(deck, final.Deck);
        Assert.Equal(RunPhase.Shop, final.Phase);
        Assert.Throws<InvalidOperationException>(() => game.Apply(RunConstants.ShopRemoveAction, -1));
        Assert.Equal(41, final.Gold);
        Assert.Equal(1, final.ShopRemovalsUsed);
        RunNonCombatEffects.PayMawBank(final);
        Assert.Equal(53, final.Gold);
        game.Apply(RunConstants.ShopSkipAction, -1);
        Assert.Equal(RunPhase.Map, final.Phase);
    }

    [Fact]
    public void A03_LastSkipResumesThePotionShelfBeforeRemoval()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = Shop([Potions]);
        var s = game.Engine.State;
        game.Apply(1000, -1);
        for (int step = 0; step < 5; step++)
        {
            Assert.Equal(BottleOnShelf, s.ShopPotions[0]);
            Assert.Equal(0, s.PotionSlots[0]);
            game.Apply(Skip, -1);
        }
        Assert.Equal(0, s.ShopPotions[0]);
        Assert.Equal(BottleOnShelf, s.PotionSlots[0]);
        Assert.Equal(DeckSelection.Remove, s.PendingSelectionKind);
    }

    [Theory]
    [InlineData(Potions)]
    [InlineData(Cards)]
    public void A03_R12SweepsKeepTheirOriginalActions(int relic)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 12));
        var game = Shop([relic]);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.TransformSelect, s.Phase);
        Assert.Equal(DeckSelection.Remove, s.PendingSelectionKind);
        Assert.False(s.ParasolSweepPending);
        Assert.Equal(0, s.ShopRewardSource);
        Assert.Equal(relic == Potions ? 5 : 0, s.PendingPotionRewards.Count);
        Assert.Equal(relic == Cards ? 5 : 0, s.ExtraCardRewardsOwed);
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(41, s.Gold);
    }
}
