using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Rng;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
using G = Sts2Emulator.Core.Run.RunRewardGenerator;
using K = Sts2Emulator.Core.Run.RunConstants;

namespace Sts2Emulator.Tests;

/// <summary>
/// Frozen 0.107.1 supply rules. Use a separate cursor over the same stream to
/// isolate thresholds from card identity and from how a player answers an offer.
/// </summary>
public sealed class KGameSupplyTests
{
    private const string Seed = "BR8000020";

    private static Session Room(int act = 2, int node = K.NodeNormal)
    {
        var p = RunProfile.Current;
        var game = new Session("ironclad", Seed, $"kgame-wuxia-0.107.1-r{p.AdaptationRevision}", p.AscensionLevel);
        game.Engine.Reset(Seed);
        var s = game.Engine.State;
        s.CurrentActIndex = act - 1;
        s.CurrentNodeType = s.LastResolvedRoomType = node;
        return game;
    }

    private static GameRng Copy(RunState s)
    {
        var mirror = new GameRng(s.PlayerRng.Rewards.RawSeed);
        mirror.AdvanceToCallCount(s.PlayerRng.Rewards.CallCount);
        return mirror;
    }

    // The first three upgrade draws on this stream are 0.2090, 0.2226, 0.0305.
    [Theory]
    [InlineData(13, 0, 1, "000")]
    [InlineData(13, 0, 2, "111")]
    [InlineData(13, 6, 2, "111")]
    [InlineData(13, 7, 2, "001")]
    [InlineData(13, 10, 2, "001")]
    [InlineData(13, 7, 3, "111")]
    [InlineData(12, 0, 2, "000")]
    [InlineData(12, 7, 3, "000")]
    public void D01_NaturalUpgradesPersistFromPreviewThroughClaim(int revision, int level, int act, string flags)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision, level));
        var game = Room(act);
        var s = game.Engine.State;
        G.EnterCardReward(s);
        Assert.Equal(new[] { 18, 205, 516 }, s.RewardCards);
        var shown = JsonSerializer.SerializeToElement(game.View(), RunApi.Json)
            .GetProperty("rewards").GetProperty("cards");
        Assert.Equal(9, s.PlayerRng.Rewards.CallCount);
        for (int i = 0; i < 3; i++)
        {
            bool expected = flags[i] == '1';
            Assert.Equal(expected, shown[i].GetProperty("upgraded").GetBoolean());
            var fork = game.Engine.Clone();
            fork.State.ReturnToRewardScreenAfterCardReward = true;
            Assert.Equal(0, fork.Step(i, -1, out _, out _, out _));
            Assert.Equal(new CardInstance(s.RewardCards[i], expected), fork.State.Deck[^1]);
            Assert.Equal(9, fork.State.PlayerRng.Rewards.CallCount);
            Assert.Equal(s.CardRarityOffset, fork.State.CardRarityOffset);
        }
    }

    [Theory]
    [InlineData(6, 0.5)]
    [InlineData(7, 0.25)]
    public void D01_ThirdActAndRerollUseOwnDraws(int level, double threshold)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, level));
        var game = Room(3);
        var s = game.Engine.State;
        s.Relics.Add(new RelicInstance(RelicEffects.Driftwood));
        var rng = Copy(s);
        void CheckPage()
        {
            for (int i = 0; i < 3; i++)
            {
                rng.NextDouble();
                rng.NextInt(100);
                var d = Cards.Get(s.RewardCards[i]);
                bool hit = rng.NextDouble() < threshold;
                Assert.Equal(hit && d.Upgradable && d.Rarity is CardRarity.Common or CardRarity.Uncommon,
                    s.RewardUpgraded[i]);
            }
            Assert.Equal(rng.CallCount, s.PlayerRng.Rewards.CallCount);
        }
        G.EnterCardReward(s);
        CheckPage();
        Assert.True(s.CardRewardRerollAvailable);
        game.Apply(K.RewardRerollAction, -1);
        CheckPage();
        Assert.False(s.CardRewardRerollAvailable);
        G.EnterCardReward(s);
        CheckPage();
        // Third page starts at 0.4811, above the A7 threshold but below A6.
        Assert.Equal(level < 7, s.RewardUpgraded[0]);
    }

    [Theory]
    [InlineData(6)]
    [InlineData(7)]
    public void D01_BossRareRequiresAnOverrideAndKeepsDrawOrder(int level)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, level));
        var plain = Room(3, K.NodeBoss).Engine.State;
        var silver = Room(3, K.NodeBoss).Engine.State;
        silver.Relics.Add(new RelicInstance(K.RelicSilverCrucible, 3));
        var lamp = Room(3, K.NodeBoss).Engine.State;
        lamp.Relics.Add(new RelicInstance(RelicEffects.LavaLamp));
        foreach (var s in new[] { plain, silver, lamp })
        {
            s.CardRarityOffset = 0.4;
            G.EnterCardReward(s);
            Assert.All(s.RewardCards, id => Assert.Equal(CardRarity.Rare, Cards.Get(id).Rarity));
            Assert.Equal(plain.RewardCards, s.RewardCards);
            Assert.All(s.RewardUpgraded, up => Assert.Equal(s != plain, up));
            Assert.Equal(9, s.PlayerRng.Rewards.CallCount);
            Assert.Equal(-0.05, s.CardRarityOffset);
        }
        Assert.Equal(2, silver.Relics.Single(r => r.DefId == K.RelicSilverCrucible).Counter);
    }

    [Theory]
    [InlineData(13, 0, 0.01)]
    [InlineData(13, 6, 0.01)]
    [InlineData(13, 7, 0.005)]
    [InlineData(13, 10, 0.005)]
    [InlineData(12, 0, 0.005)]
    public void D02_ThreeMissesSkipHitResetAndCap(int revision, int level, double step)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision, level));
        var game = Room();
        var s = game.Engine.State;
        Assert.Equal(-0.05, s.CardRarityOffset);
        G.EnterCardReward(s);
        Assert.Equal(-0.05 + 3 * step, s.CardRarityOffset, 10);
        s.ReturnToRewardScreenAfterCardReward = true;
        game.Apply(K.RewardSkipAction, -1);
        Assert.Equal(-0.05 + 3 * step, s.CardRarityOffset, 10);
        Assert.Equal(9, s.PlayerRng.Rewards.CallCount);

        // First roll hits a Rare. The same three-slot offer has two misses left.
        var reset = Room().Engine.State;
        reset.CardRarityOffset = 0.4;
        reset.PlayerRng.Rewards.AdvanceToCallCount(2);
        G.EnterCardReward(reset);
        Assert.Equal(CardRarity.Rare, Cards.Get(reset.RewardCards[0]).Rarity);
        Assert.Equal(-0.05 + 2 * step, reset.CardRarityOffset, 10);

        var cap = Room().Engine.State;
        cap.CardRarityOffset = 0.399;
        // Seek three consecutive rarity rolls that miss even at the cap.
        var mirror = Copy(cap);
        var rolls = Enumerable.Range(0, 100).Select(_ => mirror.NextDouble()).ToArray();
        int start = Enumerable.Range(0, 94).First(i => rolls[i] > .44 && rolls[i+3] > .44 && rolls[i+6] > .44);
        cap.PlayerRng.Rewards.AdvanceToCallCount(start);
        G.EnterCardReward(cap);
        Assert.Equal(0.4, cap.CardRarityOffset);
    }

    [Theory]
    [InlineData(13, 0, 0.09)]
    [InlineData(13, 6, 0.09)]
    [InlineData(13, 7, 0.045)]
    [InlineData(12, 0, 0.045)]
    public void D02_FiveClassShopSlotsReadButNeverSpendPity(int revision, int level, double rare)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision, level));
        foreach (double offset in new[] { -.05, 0, .4 })
        {
            var shop = Room(2, K.NodeShop).Engine.State;
            shop.CardRarityOffset = offset;
            var rolls = Copy(shop);
            G.EnterShop(shop);
            Assert.Equal(offset, shop.CardRarityOffset);
            Assert.Equal(14, shop.PlayerRng.Rewards.CallCount);
            Assert.Equal(28, shop.PlayerRng.Shops.CallCount);
            for (int i = 0; i < 5; i++)
            {
                double r = rolls.NextDouble();
                var expected = r < rare + offset ? CardRarity.Rare :
                    i == 4 || r < rare + offset + .37 ? CardRarity.Uncommon : CardRarity.Common;
                Assert.Equal(expected, Cards.Get(shop.ShopCards[i]).Rarity);
                rolls.NextDouble();
            }
            Assert.Equal(CardRarity.Uncommon, Cards.Get(shop.ShopCards[5]).Rarity);
            Assert.Equal(CardRarity.Rare, Cards.Get(shop.ShopCards[6]).Rarity);
        }
    }

    [Theory]
    [InlineData(0)]
    [InlineData(7)]
    public void D02_FourthCardUsesBaseOddsAndNeverMutatesPity(int level)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, level));
        var withCandy = Room(1);
        var s = withCandy.Engine.State;
        var rng = Copy(s);
        var rolls = Enumerable.Range(0, 2048).Select(_ => rng.NextDouble()).ToArray();
        // The first three leave the +40% counter intact. Reading it on the
        // fourth would turn an Uncommon power into a Rare one.
        int start = Enumerable.Range(0, rolls.Length - 12).First(i =>
            rolls[i] > .44 && rolls[i+3] > .44 && rolls[i+6] > .44 &&
            rolls[i+9] is > .04 and < .39);
        s.PlayerRng.Rewards.AdvanceToCallCount(start);
        s.CardRarityOffset = .4;
        var without = withCandy.Engine.Clone().State;
        s.Relics.Add(new RelicInstance(RelicEffects.LastingCandy, 2));
        s.Relics.Add(new RelicInstance(K.RelicFrozenEgg));
        G.EnterCardReward(without);
        G.EnterCardReward(s);
        Assert.Equal(without.RewardCards, s.RewardCards);
        Assert.Equal(.4, s.CardRarityOffset);
        Assert.Equal(start + 12, s.PlayerRng.Rewards.CallCount);
        int fourth = s.LastingCandyRewardCard;
        Assert.Equal(CardType.Power, Cards.Get(fourth).Type);
        Assert.Equal(CardRarity.Uncommon, Cards.Get(fourth).Rarity);
        Assert.DoesNotContain(fourth, s.RewardCards);
        var option = G.RewardOption(s, K.RewardFourthCardAction);
        Assert.True(option.Upgraded);
        s.ReturnToRewardScreenAfterCardReward = true;
        withCandy.Apply(K.RewardFourthCardAction, -1);
        Assert.Equal(option, s.Deck[^1]);
        Assert.Equal(start + 12, s.PlayerRng.Rewards.CallCount);
        Assert.Equal(.4, s.CardRarityOffset);
    }

    [Fact]
    public void D02_FourthCardCannotRaiseOrResetTheCounter()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, 0));
        var s = Room().Engine.State;
        s.Relics.Add(new RelicInstance(RelicEffects.LastingCandy, 2));
        G.EnterCardReward(s);
        Assert.Equal(-.02, s.CardRarityOffset, 10);
        Assert.Equal(12, s.PlayerRng.Rewards.CallCount);
    }

    [Fact]
    public void D02_OrreryAndItsRerollsLeaveTheOffsetAlone()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, 0));
        int[] Sequence(double offset)
        {
            var game = Room(2, K.NodeShop);
            var s = game.Engine.State;
            s.CardRarityOffset = offset;
            s.Relics.Add(new RelicInstance(RelicEffects.Driftwood));
            s.Phase = RunPhase.Shop;
            s.ShopRelics[0] = RelicEffects.Orrery;
            s.ShopCosts[7] = 1;
            game.Apply(7, -1);
            var ids = new List<int>();
            for (int n = 0; n < 5; n++)
            {
                Assert.Equal(RunPhase.CardReward, s.Phase);
                ids.AddRange(s.RewardCards);
                Assert.Equal(offset, s.CardRarityOffset);
                game.Apply(K.RewardRerollAction, -1);
                ids.AddRange(s.RewardCards);
                Assert.Equal(offset, s.CardRarityOffset);
                game.Apply(K.RewardSkipAction, -1);
            }
            Assert.Equal(RunPhase.Shop, s.Phase);
            Assert.Equal(90, s.PlayerRng.Rewards.CallCount);
            return ids.ToArray();
        }
        Assert.Equal(Sequence(-.05), Sequence(.4));
    }

    [Theory]
    [InlineData(12, "000")]
    [InlineData(13, "101")]
    public void D01_HuntCarriesItsOwnThreeUpgradeRollsAcrossCloning(int revision, string flags)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision, 0));
        var game = Room(3);
        var s = game.Engine.State;
        s.ActiveCombat = new CombatState { ExtraCardRewards = 1 };
        s.PotionRewardOdds = -1;
        G.GenerateCombatRewards(s);
        Assert.Equal(20, s.PlayerRng.Rewards.CallCount);
        var fork = game.Engine.Clone().State;
        G.OfferFirstPendingCardOffer(fork);
        Assert.Single(s.PendingCardOffers);
        Assert.Empty(fork.PendingCardOffers);
        Assert.Equal(new[] { 69, 263, 254 }, fork.RewardCards);
        Assert.Equal(flags.Select(c => c == '1').ToArray(), fork.RewardUpgraded);
        Assert.Equal(20, fork.PlayerRng.Rewards.CallCount);
        G.OfferFirstPendingCardOffer(s);
        Assert.Equal(fork.RewardUpgraded, s.RewardUpgraded);
        Assert.Equal(fork.RewardCards, s.RewardCards);
    }

    [Theory]
    [InlineData(13, false, true)]
    [InlineData(13, true, false)]
    [InlineData(12, false, false)]
    public void D01_HuntGetsCombatLampWhenNoDamageWasTaken(int revision, bool hit, bool extraUpgraded)
    {
        using var scope = RunProfile.Use(RunProfile.For("silent", revision, 0));
        var game = new Session("silent", Seed, $"kgame-wuxia-0.107.1-r{revision}");
        game.Engine.Reset(Seed);
        var s = game.Engine.State;
        s.CurrentNodeType = s.LastResolvedRoomType = K.NodeNormal;
        s.CurrentActIndex = 0;
        s.Relics.Add(new RelicInstance(RelicEffects.LavaLamp));
        s.ActiveCombat = new CombatState { ExtraCardRewards = 1 };
        s.TookUnblockedDamageThisCombat = hit;
        s.PotionRewardOdds = -1;
        G.GenerateCombatRewards(s);
        Assert.True(G.ClaimNextReward(s)); // gold
        Assert.True(G.ClaimNextReward(s)); // ordinary three cards
        Assert.All(s.RewardUpgraded, up => Assert.Equal(!hit, up));
        game.Apply(K.RewardSkipAction, -1);
        Assert.True(G.ClaimNextReward(s)); // queued Hunt offer
        for (int i = 0; i < 3; i++)
            Assert.Equal(extraUpgraded && Cards.Get(s.RewardCards[i]).Upgradable, s.RewardUpgraded[i]);
        var choice = G.RewardOption(s, 0);
        game.Apply(0, -1);
        Assert.Equal(choice, s.Deck[^1]);
        Assert.Equal(20, s.PlayerRng.Rewards.CallCount);
    }

    [Theory]
    [InlineData(13, 0, false)]
    [InlineData(13, 2, false)]
    [InlineData(13, 3, true)]
    [InlineData(13, 10, true)]
    [InlineData(12, 0, true)]
    public void D03_TreasureUsesOneDrawAndTruncatesBeforeBowlerHat(int revision, int level, bool reduced)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision, level));
        var s = Room(1, K.NodeRelic).Engine.State;
        var mirror = Copy(s);
        var awarded = new HashSet<int>();
        for (int i = 0; i < 36; i++)
        {
            int raw = mirror.NextInt(42, 53);
            awarded.Add(raw);
            int was = s.Gold;
            G.EnterTreasureRoom(s);
            Assert.Equal(reduced ? raw * 3 / 4 : raw, s.Gold - was);
            Assert.Equal(i + 1, s.PlayerRng.Rewards.CallCount);
        }
        Assert.Equal(11, awarded.Count);
        s.Relics.Add(new RelicInstance(RelicEffects.BowlerHat));
        for (int i = 0; i < 12; i++)
        {
            int raw = mirror.NextInt(42, 53);
            int was = s.Gold;
            G.EnterTreasureRoom(s);
            Assert.Equal((reduced ? raw * 3 / 4 : raw) * 5 / 4, s.Gold - was);
        }
        s.Relics.Add(new RelicInstance(K.RelicSilverCrucible, 3));
        int before = s.Gold;
        G.EnterTreasureRoom(s);
        Assert.Equal(before, s.Gold);
        Assert.Equal(mirror.CallCount, s.PlayerRng.Rewards.CallCount);
    }

    private static Session ShopWithOrrery()
    {
        var game = Room(1, K.NodeShop);
        var s = game.Engine.State;
        s.Phase = RunPhase.Shop;
        s.CardRarityOffset = .4;
        s.ShopRelics[0] = RelicEffects.Orrery;
        s.ShopCosts[7] = 1;
        return game;
    }

    [Fact]
    public void D01_OrreryIgnoresLastFightLampButKeepsSilverCrucibleAndEggs()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, 0));
        var game = ShopWithOrrery();
        var s = game.Engine.State;
        s.TookUnblockedDamageThisCombat = false;
        s.Relics.Add(new RelicInstance(RelicEffects.LavaLamp));
        s.Relics.Add(new RelicInstance(K.RelicSilverCrucible, 3));
        s.Relics.Add(new RelicInstance(K.RelicToxicEgg));
        game.Apply(7, -1);
        int byEgg = 0, ordinary = 0;
        for (int n = 0; n < 5; n++)
        {
            Assert.Equal(RunPhase.CardReward, s.Phase);
            Assert.Equal(Math.Max(0, 2 - n), s.Relics.Single(r => r.DefId == K.RelicSilverCrucible).Counter);
            for (int i = 0; i < 3; i++)
            {
                var d = Cards.Get(s.RewardCards[i]);
                bool egg = d.Type == CardType.Skill && d.Upgradable;
                if (n >= 3)
                {
                    if (egg) byEgg++;
                    else ordinary++;
                }
                Assert.Equal(n < 3 || egg, s.RewardUpgraded[i]);
            }
            var option = G.RewardOption(s, 0);
            game.Apply(0, -1);
            Assert.Equal(option, s.Deck[^1]);
        }
        Assert.True(byEgg > 0);
        Assert.True(ordinary > 0);
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(45, s.PlayerRng.Rewards.CallCount);
        Assert.Equal(.4, s.CardRarityOffset);
    }

    [Fact]
    public void D02_OrreryIgnoresEvenCombatCandyButAllowsDriftwoodEveryPage()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, 0));
        var game = ShopWithOrrery();
        var s = game.Engine.State;
        s.Relics.Add(new RelicInstance(RelicEffects.LastingCandy, 2));
        s.Relics.Add(new RelicInstance(RelicEffects.Driftwood));
        game.Apply(7, -1);
        for (int n = 0; n < 5; n++)
        {
            Assert.Equal(RunPhase.CardReward, s.Phase);
            Assert.Equal(0, s.LastingCandyRewardCard);
            Assert.True(s.CardRewardRerollAvailable);
            Assert.Equal(n * 18 + 9, s.PlayerRng.Rewards.CallCount);
            game.Apply(K.RewardRerollAction, -1);
            Assert.False(s.CardRewardRerollAvailable);
            Assert.Equal(0, s.LastingCandyRewardCard);
            Assert.Equal(n * 18 + 18, s.PlayerRng.Rewards.CallCount);
            Assert.Equal(.4, s.CardRarityOffset);
            game.Apply(K.RewardSkipAction, -1);
        }
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(2, s.Relics.Single(r => r.DefId == RelicEffects.LastingCandy).Counter);
    }

    [Theory]
    [InlineData(12, K.EventColorfulPhilosophers, 3, false)]
    [InlineData(12, K.EventColorfulPhilosophers, 3, true)]
    [InlineData(13, K.EventColorfulPhilosophers, 3, false)]
    [InlineData(13, K.EventColorfulPhilosophers, 3, true)]
    [InlineData(12, K.EventTrial, 2, false)]
    [InlineData(12, K.EventTrial, 2, true)]
    [InlineData(13, K.EventTrial, 2, false)]
    [InlineData(13, K.EventTrial, 2, true)]
    public void D01_EventQueuesKeepEachPageUntilAnswered(int revision, int encounter, int pages, bool skip)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision, 0));
        var game = Room(2, K.NodeEvent);
        var s = game.Engine.State;
        s.CardRarityOffset = .4;
        RunNonCombatEffects.BeginEvent(s, encounter);
        bool fixedRarity = encounter == K.EventColorfulPhilosophers;
        if (!fixedRarity) s.EventPage = 3; // Nondescript defendant, guilty.
        var rng = Copy(s);
        game.Apply(0, -1);
        int start = s.Deck.Count;
        int draws = s.PlayerRng.Rewards.CallCount;
        Assert.Equal(pages * 6, draws);
        for (int page = 0; page < pages; page++)
        {
            if (s.Phase == RunPhase.RelicReward)
                game.Apply(0, -1);
            Assert.Equal(RunPhase.CardReward, s.Phase);
            Assert.Equal(pages - page - 1, s.PendingCardOffers.Count);
            var shown = JsonSerializer.SerializeToElement(game.View(), RunApi.Json)
                .GetProperty("rewards").GetProperty("cards");
            for (int i = 0; i < 3; i++)
            {
                int id = s.RewardCards[i];
                var d = Cards.Get(id);
                if (fixedRarity) Assert.Equal(new[] { CardRarity.Common, CardRarity.Uncommon, CardRarity.Rare }[page], d.Rarity);
                rng.NextInt(100);
                double roll = rng.NextDouble();
                // Trial spends a rarity roll and an id only. It has no upgrade roll.
                bool expected = revision >= 13 && fixedRarity && page < 2 && d.Upgradable && roll < .25;
                Assert.Equal(expected, s.RewardUpgraded[i]);
                Assert.Equal(id, shown[i].GetProperty("id").GetInt32());
                Assert.Equal(expected, shown[i].GetProperty("upgraded").GetBoolean());
            }
            var selected = G.RewardOption(s, page);
            game.Apply(skip ? K.RewardSkipAction : page, -1);
            Assert.Equal(start + (skip ? 0 : page + 1), s.Deck.Count);
            if (!skip) Assert.Equal(selected, s.Deck[^1]);
            Assert.Equal(draws, s.PlayerRng.Rewards.CallCount);
            Assert.Equal(.4, s.CardRarityOffset);
            if (revision == 12)
            {
                // The historical action after this page is already a map action.
                Assert.Equal(RunPhase.Map, s.Phase);
                Assert.Equal(pages - 1, s.PendingCardOffers.Count);
                return;
            }
        }
        Assert.Empty(s.PendingCardOffers);
        Assert.False(s.RewardCardPending);
        Assert.NotEqual(RunPhase.CardReward, s.Phase);
    }

    [Theory]
    [InlineData(6, .25)]
    [InlineData(7, .125)]
    public void D01_SeaGlassKeepsItsRolledUpgradeWhenGridShrinks(int level, double threshold)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13, level));
        var game = Room(2, K.NodeEvent);
        var s = game.Engine.State;
        s.Phase = RunPhase.Ancient;
        s.NeowOptions[0] = K.RelicSeaGlass;
        var mirror = Copy(s);
        game.Apply(0, -1);
        Assert.Equal(RunPhase.TransformSelect, s.Phase);
        Assert.Equal(30, s.PlayerRng.Rewards.CallCount);
        var expected = new List<CardInstance>();
        foreach (int id in s.PendingOfferCards)
        {
            mirror.NextInt(100);
            double roll = mirror.NextDouble();
            var d = Cards.Get(id);
            expected.Add(new CardInstance(id, d.Rarity != CardRarity.Rare && d.Upgradable && roll < threshold));
        }
        Assert.Equal(15, expected.Count);
        Assert.Contains(expected, c => c.Upgraded);
        var fork = game.Engine.Clone();
        while (expected.Count != 0)
        {
            var grid = JsonSerializer.SerializeToElement(game.View(), RunApi.Json)
                .GetProperty("choose").GetProperty("offer");
            Assert.Equal(expected.Count, grid.GetArrayLength());
            int slot = expected.Count % 2 == 0 ? 0 : expected.Count / 2;
            Assert.Equal(expected[slot].DefId, grid[slot].GetProperty("id").GetInt32());
            Assert.Equal(expected[slot].Upgraded, grid[slot].GetProperty("upgraded").GetBoolean());
            game.Apply(slot, -1);
            Assert.Equal(expected[slot], s.Deck[^1]);
            expected.RemoveAt(slot);
        }
        Assert.Equal(30, s.PlayerRng.Rewards.CallCount);
        Assert.Empty(s.PendingOfferCards);
        Assert.Equal(15, fork.State.PendingOfferCards.Length);
        Assert.Equal(0, fork.Step(15, -1, out _, out _, out _));
        Assert.Equal(fork.State.Deck.Count + 15, s.Deck.Count);
    }
}
