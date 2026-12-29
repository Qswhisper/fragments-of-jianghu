using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
using G = Sts2Emulator.Core.Run.RunRewardGenerator;
using K = Sts2Emulator.Core.Run.RunConstants;
using N = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed partial class P2EconomyTests
{
    private static Session Market(bool courier = false, bool member = false)
    {
        var game = NewGame("AUDIT1226");
        var s = game.Engine.State;
        s.CurrentNodeType = K.NodeShop;
        s.Gold = 5000;
        if (courier) N.ApplyRelicPickup(s, Courier);
        if (member) N.ApplyRelicPickup(s, Member);
        G.EnterShop(s);
        return game;
    }

    private static int[] Goods(RunState s) => [.. s.ShopCards, .. s.ShopRelics, .. s.ShopPotions];

    private static void CheckPrices(RunState s, bool courier, bool member)
    {
        int[] goods = Goods(s);
        for (int i = 0; i <= Remove; i++)
        {
            if (i < Remove ? goods[i] == 0 : s.ShopRemovalUsedThisVisit) continue;
            int amount = s.ShopBaseCosts[i];
            Assert.True(amount > 0);
            if (courier && i != Remove) amount = amount * 4 / 5;
            if (member) amount /= 2;
            Assert.Equal(Math.Max(1, amount), s.ShopCosts[i]);
        }
    }

    [Theory]
    [InlineData(5, false, false)]
    [InlineData(5, false, true)]
    [InlineData(5, true, false)]
    [InlineData(5, true, true)]
    [InlineData(6, false, false)]
    [InlineData(6, false, true)]
    [InlineData(6, true, false)]
    [InlineData(6, true, true)]
    public void A13_BothDiscountsApplyOnEntryButOnlyMembershipAppliesToRemoval(
        int difficulty, bool courier, bool member)
    {
        using var scope = Rules(ascension: difficulty);
        Session Start() => Market(courier, member);
        var game = Start();
        var s = game.Engine.State;
        CheckPrices(s, courier, member);
        Assert.Equal(new[] { 25, 76, 51 }, s.ShopBaseCosts[..3]);
        Assert.Equal(14, s.PlayerRng.Rewards.CallCount);
        Assert.Equal(28, s.PlayerRng.Shops.CallCount);
        int expected = (difficulty >= 6 ? 100 : 75) / (member ? 2 : 1);
        Assert.Equal(expected, s.ShopCosts[Remove]);
        game.Apply(Remove, 0);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(5000 - expected, s.Gold);
        Assert.True(s.ShopRemovalUsedThisVisit);
        Assert.Equal(1, s.ShopRemovalsUsed);
        Assert.Equal(0, s.ShopRestockMask);
        Rejected(game, Remove);
        Assert.Equal(28, s.PlayerRng.Shops.CallCount);
        game.Apply(K.ShopSkipAction, -1);
        G.EnterShop(s);
        Assert.False(s.ShopRemovalUsedThisVisit);
        Assert.Equal((difficulty >= 6 ? 150 : 100) / (member ? 2 : 1), s.ShopCosts[Remove]);
        CheckPrices(s, courier, member);
    }

    [Theory]
    [InlineData(14, false, 220, 12, 50)]
    [InlineData(14, true, 176, 10, 50)]
    [InlineData(13, false, 220, 25, 100)]
    [InlineData(13, true, 176, 20, 100)]
    public void A13_AuditSeedPaysTheActualMembershipQuoteThenOnlyRepricesRemainingStock(
        int revision, bool courier, int membership, int card, int service)
    {
        using var scope = Rules(revision, 6);
        Session Start() => Market(courier);
        var game = Start();
        var s = game.Engine.State;
        Assert.Equal(268, s.ShopCards[0]);
        Assert.Equal(Member, s.ShopRelics[2]);
        Assert.Equal(membership, s.ShopCosts[9]);
        Assert.Equal(courier ? 20 : 25, s.ShopCosts[0]);
        var saved = Goods(s);
        game.Apply(9, -1);
        Assert.Equal(5000 - membership, s.Gold);
        Assert.Single(s.Relics, r => r.DefId == Member);
        Assert.Equal(card, s.ShopCosts[0]);
        Assert.Equal(service, s.ShopCosts[Remove]);
        bool refill = courier && revision == 14;
        Assert.Equal(refill, s.ShopRelics[2] > 0);
        Assert.DoesNotContain(Member, s.ShopRelics);
        Assert.Equal(saved.Where((_, i) => i != 9), Goods(s).Where((_, i) => i != 9));
        CheckPrices(s, courier, revision == 14);
        game.Apply(0, -1);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(5000 - membership - card, s.Gold);
        Assert.Equal(refill, s.ShopCards[0] > 0);
        // The sale belongs to the first card only.
        if (refill) Assert.True(s.ShopBaseCosts[0] >= 47);
        Assert.Equal(service, s.ShopCosts[Remove]);
        game.Apply(Remove, 0);
        Assert.Equal(5000 - membership - card - service, s.Gold);
        Rejected(game, Remove);
        game.Apply(K.ShopSkipAction, -1);
        G.EnterShop(s);
        Assert.Equal(75, s.ShopCosts[Remove]);
        CheckPrices(s, courier, true);
    }

    [Theory]
    [InlineData(0, 2, 2)]
    [InlineData(1, 2, 2)]
    [InlineData(2, 2, 2)]
    [InlineData(3, 2, 2)]
    [InlineData(4, 2, 2)]
    [InlineData(5, 1, 2)]
    [InlineData(6, 1, 2)]
    [InlineData(7, 1, 1)]
    [InlineData(8, 1, 1)]
    [InlineData(9, 0, 1)]
    [InlineData(10, 0, 3)]
    [InlineData(11, 0, 3)]
    [InlineData(12, 0, 3)]
    public void A13_RestockOnlyTheSoldSlotWithItsOwnPoolAndStreams(int action, int rewards, int shops)
    {
        using var scope = Rules();
        Session Start()
        {
            var game = Market(courier: true, member: true);
            if (action is >= 7 and <= 9)
                game.Engine.State.ShopRelics[action - 7] = K.RelicStrawberry;
            return game;
        }

        var game = Start();
        var s = game.Engine.State;
        int[] items = Goods(s);
        int[] prices = s.ShopCosts.ToArray();
        int[] bases = s.ShopBaseCosts.ToArray();
        double offset = s.CardRarityOffset;
        int r = s.PlayerRng.Rewards.CallCount, h = s.PlayerRng.Shops.CallCount;
        game.Apply(action, -1);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(5000 - prices[action], s.Gold);
        Assert.Equal(0, s.ShopRestockMask);
        Assert.Equal(r + rewards, s.PlayerRng.Rewards.CallCount);
        Assert.Equal(h + shops, s.PlayerRng.Shops.CallCount);
        Assert.Equal(offset, s.CardRarityOffset);
        Assert.Equal(items.Where((_, i) => i != action), Goods(s).Where((_, i) => i != action));
        Assert.Equal(prices.Where((_, i) => i != action), s.ShopCosts.Where((_, i) => i != action));
        Assert.Equal(bases.Where((_, i) => i != action), s.ShopBaseCosts.Where((_, i) => i != action));
        Assert.DoesNotContain(0, Goods(s));
        Assert.Equal(7, s.ShopCards.Distinct().Count());
        Assert.Equal(3, s.ShopRelics.Distinct().Count());
        Assert.Equal(3, s.ShopPotions.Distinct().Count());
        Assert.All(s.ShopRelics, id => Assert.True(Relics.Get(id).IsAllowedInShops));
        Assert.All(s.ShopCards[..2], id => Assert.Equal(CardType.Attack, Cards.Get(id).Type));
        Assert.All(s.ShopCards[2..4], id => Assert.Equal(CardType.Skill, Cards.Get(id).Type));
        Assert.Equal(CardType.Power, Cards.Get(s.ShopCards[4]).Type);
        Assert.Equal(CardRarity.Uncommon, Cards.Get(s.ShopCards[5]).Rarity);
        Assert.Equal(CardRarity.Rare, Cards.Get(s.ShopCards[6]).Rarity);
        Assert.Equal(RelicRarity.Shop, Relics.Get(s.ShopRelics[2]).Rarity);
        CheckPrices(s, true, true);
    }

    [Theory]
    [InlineData(RelicEffects.Orrery, 5)]
    [InlineData(RelicEffects.Cauldron, 5)]
    [InlineData(RelicEffects.DollysMirror, 1)]
    [InlineData(Hammer, 1)]
    [InlineData(Kifuda, 1)]
    public void A13_RestockWaitsForThePickupAndResumesOnlyAfterReturningToTheShop(int id, int count)
    {
        using var scope = Rules();
        Session Start()
        {
            var game = Market(courier: true);
            game.Engine.State.ShopRelics[0] = id;
            return game;
        }
        var game = Start();
        int quote = game.Engine.State.ShopCosts[Buy];
        game.Apply(Buy, -1);
        for (int i = 0; i < count; i++)
        {
            if (i == count / 2) game = Replay(game, Start);
            var current = game.Engine.State;
            Assert.NotEqual(RunPhase.Shop, current.Phase);
            Assert.Equal(0, current.ShopRelics[0]);
            Assert.Equal(1 << Buy, current.ShopRestockMask);
            var clone = game.Engine.Clone().State;
            Assert.Equal(1 << Buy, clone.ShopRestockMask);
            Assert.Equal(current.ShopBaseCosts, clone.ShopBaseCosts);
            Assert.NotSame(current.ShopBaseCosts, clone.ShopBaseCosts);
            Assert.Equal(28, current.PlayerRng.Shops.CallCount);
            game.Apply(count == 5 ? Skip : id == RelicEffects.DollysMirror ? 0 : current.Deck.Count, -1);
        }
        var s = Replay(game, Start).Engine.State;
        Assert.Equal(5000 - quote, s.Gold);
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.NotEqual(0, s.ShopRelics[0]);
        Assert.DoesNotContain(id, s.ShopRelics);
        Assert.Equal(0, s.ShopRestockMask);
        Assert.Equal(29, s.PlayerRng.Shops.CallCount);
        CleanRewards(s);
        CheckPrices(s, true, false);
    }

    [Fact]
    public void A13_ParasolTakesOnlyTheOriginalInventoryIncludingBranchesAndOneFreeRemoval()
    {
        using var scope = Rules();
        static Session Start()
        {
            var game = Market(courier: true);
            var s = game.Engine.State;
            s.Relics.Add(new(K.RelicLordsParasol));
            s.Relics.Add(new(RelicEffects.MawBank));
            s.ShopRelics = [RelicEffects.Orrery, RelicEffects.Cauldron, Member];
            s.ParasolSweepPending = true;
            G.ContinueLordsParasolSweep(s);
            return game;
        }
        var game = Start();
        int deck = game.Engine.State.Deck.Count;
        Assert.Equal(NewGame("AUDIT1226").Engine.State.Deck.Count + 7, deck);
        for (int i = 0; i < 10; i++)
        {
            if (i == 6) game = Replay(game, Start);
            var current = game.Engine.State;
            Assert.Equal(i < 5 ? RelicEffects.Orrery : RelicEffects.Cauldron, current.ShopRewardSource);
            Assert.True(current.ParasolSweepPending);
            Assert.Equal(28, current.PlayerRng.Shops.CallCount);
            Assert.All(current.ShopCards, id => Assert.Equal(0, id));
            game.Apply(Skip, -1);
        }
        game = Replay(game, Start);
        var s = game.Engine.State;
        Assert.False(s.ParasolSweepPending);
        Assert.Equal(RunPhase.TransformSelect, s.Phase);
        Assert.Equal(DeckSelection.Remove, s.PendingSelectionKind);
        Assert.Equal(1, s.ShopRemovalsUsed);
        Assert.Equal(28, s.PlayerRng.Shops.CallCount);
        Assert.Equal((1 << 13) - 1, s.ShopRestockMask);
        Assert.All(Goods(s), id => Assert.Equal(0, id));
        game.Apply(0, -1);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(5000, s.Gold);
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(deck - 1, s.Deck.Count);
        Assert.Equal(0, s.ShopRestockMask);
        Assert.Equal(28 + 14 + 3 + 9, s.PlayerRng.Shops.CallCount);
        Assert.DoesNotContain(0, Goods(s));
        Assert.Single(s.Relics, r => r.DefId == Member);
        Assert.Equal(0, s.Relics.Single(r => r.DefId == RelicEffects.MawBank).Counter);
        CheckPrices(s, true, true);
        Rejected(game, Remove);
        G.ContinueLordsParasolSweep(s);
        Assert.Equal(28 + 14 + 3 + 9, s.PlayerRng.Shops.CallCount);
        Assert.Equal(deck - 1, s.Deck.Count);
        Assert.Equal(5000, s.Gold);
        Assert.DoesNotContain(0, Goods(s));
        CleanRewards(s);
    }

    [Fact]
    public void A13_ExhaustedStockChargesAtMostOnceForTheLastCircletAndNeverSellsForbiddenGoods()
    {
        using var scope = Rules();
        static Session Start()
        {
            var game = Market(courier: true, member: true);
            var s = game.Engine.State;
            s.ShopRelics[0] = K.RelicStrawberry;
            Bag(s, 3, 31, 142, 170, Courier);
            return game;
        }
        var game = Start();
        var s = game.Engine.State;
        int spent = s.ShopCosts[Buy];
        game.Apply(Buy, -1);
        Assert.Equal(Circlet, s.ShopRelics[0]);
        Assert.Equal(1, s.ShopBaseCosts[Buy]);
        Assert.Equal(1, s.ShopCosts[Buy]);
        game.Apply(Buy, -1);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(5000 - spent - 1, s.Gold);
        Assert.Equal(0, s.ShopRelics[0]);
        Assert.Equal(0, s.ShopCosts[Buy]);
        Assert.Equal(0, s.ShopBaseCosts[Buy]);
        Assert.Single(s.Relics, r => r.DefId == Circlet);
        Rejected(game, Buy);
        game.Apply(K.ShopSkipAction, -1);
        G.EnterShop(s);
        Assert.All(s.ShopRelics, id => Assert.Equal(0, id));
        Assert.Equal(5, s.RelicBag.Remaining.Count());
        Assert.Equal(5000 - spent - 1, s.Gold);
    }
}
