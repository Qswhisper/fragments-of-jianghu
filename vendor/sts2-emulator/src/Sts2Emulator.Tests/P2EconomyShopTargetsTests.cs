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
    private const int Hammer = RelicEffects.GnarledHammer;
    private const int Kifuda = RelicEffects.Kifuda;
    private const int Courier = RelicEffects.TheCourier;
    private const int Member = K.RelicMembershipCard;
    private static int Circlet => N.NamedRelic("Circlet");

    private static void Bag(RunState s, params int[] ids)
    {
        s.RelicBag = new();
        s.RelicBag.Populate(ids, s.Rng.UpFront, filterRarities: true);
        s.SharedRelicBag = s.RelicBag.Clone();
    }

    [Theory]
    [InlineData(3)]
    [InlineData(31)]
    [InlineData(142)]
    [InlineData(170)]
    [InlineData(Courier)]
    public void A14_ShopFilterSurvivesNamedOrdinaryAndFallbackRollsWithoutTakingTheCombatDrop(int forbidden)
    {
        using var scope = Rules();
        var s = NewGame().Engine.State;
        Bag(s, forbidden);
        var def = Relics.Get(forbidden);
        Assert.False(def.IsAllowedInShops);
        Assert.Equal(Circlet, G.NextShopRelicOfRarity(s, def.Rarity));
        Assert.Equal(Circlet, G.NextShopRelic(s, def.Rarity));
        Assert.Equal(Circlet, G.NextShopRelic(s, RelicRarity.Shop));
        Assert.Equal(forbidden, Assert.Single(s.RelicBag.Remaining));
        Assert.Equal(forbidden, Assert.Single(s.SharedRelicBag.Remaining));
        // Pin the second roll. The first is Uncommon, which cannot fall back
        // to Common and would miss the aubergine even outside the shop.
        Assert.Equal(0, s.PlayerRng.Rewards.CallCount);
        s.PlayerRng.Rewards.AdvanceToCallCount(1);
        var mirror = new Sts2Emulator.Core.Rng.GameRng(s.PlayerRng.Rewards.RawSeed);
        mirror.AdvanceToCallCount(1);
        Assert.Equal(RelicRarity.Common, RelicGrabBag.RollRarity(mirror));
        Assert.Equal(forbidden, G.NextRelic(s));
        Assert.Empty(s.RelicBag.Remaining);
        Assert.Empty(s.SharedRelicBag.Remaining);
        Bag(s, forbidden);
        G.EnterShop(s);
        Assert.DoesNotContain(forbidden, s.ShopRelics);
        Assert.Equal(forbidden, Assert.Single(s.RelicBag.Remaining));
    }

    private static Session EnchantShop(int relic, int eligible)
    {
        var game = NewGame();
        var s = game.Engine.State;
        s.CurrentNodeType = K.NodeShop;
        s.Phase = RunPhase.Shop;
        s.ShopRelics[0] = relic;
        s.ShopCosts[Buy] = 225;
        s.Gold = 1250;
        s.Relics.Add(new(RelicEffects.MawBank));
        s.Deck = Enumerable.Repeat(new CardInstance(
            relic == Kifuda ? IC.DefendIronclad : IC.StrikeIronclad, false), eligible).ToList();
        s.Deck.Add(new(K.CardAscendersBane, false));
        s.Deck.Add(new(IC.StrikeIronclad, false, Enchantment: Enchantment.Sharp, EnchantAmount: 2));
        return game;
    }

    [Theory]
    [InlineData(Hammer)]
    [InlineData(Kifuda)]
    public void A14_NoTargetsCannotSpendMoneyConsumeTheBankOrTriggerAFreePurchase(int relic)
    {
        using var scope = Rules();
        var game = EnchantShop(relic, 0);
        var s = game.Engine.State;
        if (relic == Hammer) s.Deck.Add(new(IC.DefendIronclad, false));
        Assert.False(G.HasShopRelicTarget(s, relic));
        Rejected(game, Buy);
        Assert.Equal(1250, s.Gold);
        Assert.Equal(relic, s.ShopRelics[0]);
        Assert.Equal(0, s.Relics.Single(r => r.DefId == RelicEffects.MawBank).Counter);
        s.ParasolSweepPending = true;
        G.ContinueLordsParasolSweep(s);
        Assert.DoesNotContain(s.Relics, r => r.DefId == relic);
        Assert.Equal(relic, s.ShopRelics[0]);
        Assert.False(s.ParasolSweepPending);
    }

    [Theory]
    [InlineData(Hammer, 1, 0)]
    [InlineData(Hammer, 1, 1)]
    [InlineData(Hammer, 3, 3)]
    [InlineData(Hammer, 4, 0)]
    [InlineData(Hammer, 4, 1)]
    [InlineData(Hammer, 4, 2)]
    [InlineData(Hammer, 4, 3)]
    [InlineData(Kifuda, 1, 0)]
    [InlineData(Kifuda, 1, 1)]
    [InlineData(Kifuda, 3, 3)]
    [InlineData(Kifuda, 4, 0)]
    [InlineData(Kifuda, 4, 1)]
    [InlineData(Kifuda, 4, 2)]
    [InlineData(Kifuda, 4, 3)]
    public void A14_OptionalEnchantsAllowZeroToThreeDistinctInstances(int relic, int eligible, int take)
    {
        using var scope = Rules();
        Session Start() => EnchantShop(relic, eligible);
        var game = Start();
        var expected = game.Engine.State.Deck.ToArray();
        game.Apply(Buy, -1);
        Assert.True(game.Engine.CanFinishDeckSelection);
        Assert.Contains(expected.Length, Actions(game));
        for (int i = 0; i < take; i++)
        {
            int selected = eligible - i - 1;
            game.Apply(selected, -1);
            expected[selected] = expected[selected] with
            {
                Enchantment = relic == Hammer ? Enchantment.Sharp : Enchantment.Adroit,
                EnchantAmount = 3
            };
            if (game.Engine.CanFinishDeckSelection) Rejected(game, selected);
        }
        game = Replay(game, Start);
        var s = game.Engine.State;
        if (take < Math.Min(3, eligible))
        {
            Assert.True(game.Engine.Clone().CanFinishDeckSelection);
            Assert.Equal(3, game.Engine.Clone().State.PendingSelectionEnchantAmount);
            game.Apply(s.Deck.Count, -1);
        }
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(expected, s.Deck);
        Assert.Equal(1025, s.Gold);
        Assert.False(game.Engine.CanFinishDeckSelection);
        Assert.False(s.PendingSelectionOptional);
        Assert.Equal(DeckSelection.None, s.PendingSelectionKind);
        Assert.Equal(0, s.PendingSelectionCount);
        Assert.Equal(0, s.ShopRelics[0]);
        Assert.Single(s.Relics, r => r.DefId == relic);
        // A mandatory service on the same deck must not inherit this escape.
        s.ShopCosts[Remove] = 75;
        game.Apply(Remove, -1);
        Assert.False(game.Engine.CanFinishDeckSelection);
        Rejected(game, s.Deck.Count);
        Assert.Equal(1025, s.Gold);
        game.Apply(0, -1);
        Assert.Equal(950, s.Gold);
    }

    [Fact]
    public void A14_OldShopMayPullCourierAndCannotEndAnEnchantEarly()
    {
        using var scope = Rules(13);
        var game = EnchantShop(Hammer, 4);
        var s = game.Engine.State;
        Bag(s, Courier);
        Assert.Equal(Courier, G.NextShopRelic(s, RelicRarity.Rare));
        game.Apply(Buy, -1);
        Assert.False(game.Engine.CanFinishDeckSelection);
        Rejected(game, s.Deck.Count);
        game = EnchantShop(Kifuda, 0);
        game.Apply(Buy, -1);
        Assert.Equal(1025, game.Engine.State.Gold);
    }
}
