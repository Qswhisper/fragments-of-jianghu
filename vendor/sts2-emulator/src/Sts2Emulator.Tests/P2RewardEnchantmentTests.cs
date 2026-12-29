using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P2RewardEnchantmentTests
{
    const int Fourth = RunConstants.RewardFourthCardAction;

    static Session Offering(int revision, params int[] relics)
    {
        var session = new Session("ironclad", "BR8000070", $"kgame-wuxia-0.107.1-r{revision}");
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        s.Phase = RunPhase.CardReward;
        s.NeowAwaitingProceed = true;
        s.ReturnToRewardScreenAfterCardReward = true;
        s.Relics = relics.Select(id => new RelicInstance(id)).ToList();
        s.RewardCards = [18, 205, 516];
        s.LastingCandyRewardCard = 265;
        return session;
    }

    static JsonElement View(Session session) => JsonSerializer.SerializeToElement(session.View(), RunApi.Json);

    [Theory]
    [InlineData(0, RelicEffects.WingCharm)]
    [InlineData(1, RelicEffects.WingCharm)]
    [InlineData(2, RelicEffects.WingCharm)]
    [InlineData(Fourth, RelicEffects.WingCharm)]
    [InlineData(0, RelicEffects.Glitter)]
    [InlineData(1, RelicEffects.Glitter)]
    [InlineData(2, RelicEffects.Glitter)]
    [InlineData(Fourth, RelicEffects.Glitter)]
    [InlineData(Fourth, RunConstants.RelicFrozenEgg)]
    public void C09_And_H07_PreviewPickupAndFirstPlayAgreeAtEveryPosition(int action, int relic)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Offering(14, relic);
        var s = session.Engine.State;
        if (action != Fourth)
        {
            s.RewardCards[action] = 265;
            s.LastingCandyRewardCard = 0;
        }
        var expected = relic switch
        {
            RelicEffects.Glitter => Enchantment.Glam,
            RelicEffects.WingCharm => Enchantment.Swift,
            _ => Enchantment.None,
        };
        int niche = s.Rng.Niche.CallCount;
        int rewardRolls = s.PlayerRng.Rewards.CallCount;
        RunRewardGenerator.ApplyWingCharmToCardReward(s);
        var option = RunRewardGenerator.RewardOption(s, action);
        Assert.Equal(expected, option.Enchantment);
        Assert.Equal(relic == RunConstants.RelicFrozenEgg, option.Upgraded);
        var rewards = View(session).GetProperty("rewards");
        var shown = action == Fourth ? rewards.GetProperty("fourth") : rewards.GetProperty("cards")[action];
        Assert.Equal(option.DefId, shown.GetProperty("id").GetInt32());
        Assert.Equal(expected.ToString(), shown.GetProperty("enchantment").GetString());
        Assert.Equal(option.Upgraded, shown.GetProperty("upgraded").GetBoolean());
        Assert.Equal(rewards.GetRawText(), View(session).GetProperty("rewards").GetRawText());
        Assert.Equal(niche + (relic == RelicEffects.WingCharm ? 1 : 0), s.Rng.Niche.CallCount);
        Assert.Equal(rewardRolls, s.PlayerRng.Rewards.CallCount);
        var resumed = session.Engine.Clone();
        session.Apply(action, -1);
        Assert.Equal(0, resumed.Step(action, -1, out _, out _, out _));
        Assert.Equal(option, s.Deck[^1]);
        Assert.Equal(s.Deck, resumed.State.Deck);
        var c = P2CombatTable.Board(s.Deck[^1]);
        c.DrawPile.Add(new(IC.DefendIronclad, false));
        CombatEngine.Step(c, 0, new Random(3));
        Assert.Equal(relic == RunConstants.RelicFrozenEgg ? 3 : expected == Enchantment.Glam ? 4 : 2,
            BuffSystem.Get(c.PlayerBuffs, BuffId.Strength));
        Assert.Equal(expected == Enchantment.Swift ? 1 : 0, c.Hand.Count);
    }

    [Theory]
    [InlineData(13)]
    [InlineData(14)]
    public void C09_LastPowerOnlyHasTheR14Hooks(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var session = Offering(revision, RelicEffects.WingCharm, RelicEffects.Glitter, RelicEffects.FresnelLens);
        var s = session.Engine.State;
        int rolls = s.Rng.Niche.CallCount;
        RunRewardGenerator.ApplyWingCharmToCardReward(s);
        Assert.Equal(revision >= 14 ? Fourth : -1, s.RewardEnchantIndex);
        Assert.Equal(rolls + (revision >= 14 ? 1 : 0), s.Rng.Niche.CallCount);
        for (int i = 0; i < 3; i++)
            Assert.Equal(Enchantment.Glam, RunRewardGenerator.RewardOption(s, i).Enchantment);
        Assert.Equal(revision >= 14 ? Enchantment.Swift : Enchantment.None,
            RunRewardGenerator.RewardOption(s, Fourth).Enchantment);
    }

    [Fact]
    public void C09_FourEligibleOptionsGetOneRollAndOnlyOneSwiftAcrossAllOtherEffects()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Offering(14, RelicEffects.Glitter, RelicEffects.WingCharm, RelicEffects.FresnelLens);
        var s = session.Engine.State;
        s.RewardCards = [7, 9, IC.DemonForm];
        s.SilkenTressPending = true;
        var clone = session.Engine.Clone();
        int rolls = s.Rng.Niche.CallCount;
        int[] actions = [0, 1, 2, Fourth];
        int expected = actions[clone.State.Rng.Niche.NextInt(4)];
        RunRewardGenerator.ApplyWingCharmToCardReward(s);
        RunRewardGenerator.ApplyWingCharmToCardReward(s);
        Assert.Equal(expected, s.RewardEnchantIndex);
        Assert.Equal(rolls + 1, s.Rng.Niche.CallCount);
        foreach (int action in actions)
            Assert.Equal(action == expected ? Enchantment.Swift : Enchantment.Glam,
                RunRewardGenerator.RewardOption(s, action).Enchantment);
        session.Apply(expected, -1);
        Assert.Equal(Enchantment.Swift, s.Deck[^1].Enchantment);
    }

    [Fact]
    public void C09_NoEligibleCardConsumesNoRollAndNoPreviousOfferLeaks()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Offering(14, RelicEffects.WingCharm);
        var s = session.Engine.State;
        RunRewardGenerator.ApplyWingCharmToCardReward(s);
        Assert.Equal(Fourth, s.RewardEnchantIndex);
        int before = s.Rng.Niche.CallCount;
        RunRewardGenerator.ShowCardOffer(s, [new(RunNonCombatEffects.LanternKeyCard, false)]);
        Assert.Equal(0, s.LastingCandyRewardCard);
        Assert.Equal(-1, s.RewardEnchantIndex);
        Assert.Equal(Enchantment.None, RunRewardGenerator.RewardOption(s, 0).Enchantment);
        Assert.Equal(before, s.Rng.Niche.CallCount);
        RunRewardGenerator.ShowCardOffer(s, [new(18, false), new(265, false)]);
        Assert.Equal(1, s.RewardEnchantIndex);
        Assert.Equal(before + 1, s.Rng.Niche.CallCount);
        Assert.Equal(Enchantment.Swift, RunRewardGenerator.RewardOption(s, 1).Enchantment);
    }

    [Theory]
    [InlineData(RunConstants.RelicFrozenEgg)]
    [InlineData(RunConstants.RelicSilverCrucible)]
    public void C09_GeneratedFourthOptionUsesTheExistingRollsAndTheSameUpgrade(int relic)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Offering(14, RelicEffects.LastingCandy, RelicEffects.Glitter);
        var s = session.Engine.State;
        s.Relics[0] = s.Relics[0] with { Counter = 2 };
        s.NeowAwaitingProceed = false;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        var without = session.Engine.Clone();
        s.Relics.Add(new(relic, 1));
        RunRewardGenerator.PopulateCardReward(s);
        RunRewardGenerator.PopulateCardReward(without.State);
        Assert.NotEqual(0, s.LastingCandyRewardCard);
        Assert.Equal(without.State.LastingCandyRewardCard, s.LastingCandyRewardCard);
        Assert.Equal(without.State.PlayerRng.Rewards.CallCount, s.PlayerRng.Rewards.CallCount);
        Assert.True(s.LastingCandyRewardUpgraded);
        var option = RunRewardGenerator.RewardOption(s, Fourth);
        Assert.True(option.Upgraded);
        Assert.Equal(Enchantment.Glam, option.Enchantment);
        if (relic == RunConstants.RelicSilverCrucible) Assert.Equal(0, s.Relics[^1].Counter);
        session.Apply(Fourth, -1);
        Assert.Equal(option, s.Deck[^1]);
    }

    [Theory]
    [InlineData(4, false)]
    [InlineData(131, true)]
    [InlineData(268, true)]
    [InlineData(172, true)]
    [InlineData(193, true)]
    [InlineData(311, true)]
    [InlineData(216, true)]
    [InlineData(461, true)]
    [InlineData(167, true)]
    [InlineData(354, false)]
    [InlineData(448, false)]
    [InlineData(265, false)]
    [InlineData(10001, false)]
    public void C09_LensFollowsTheCardsOwnBlockGains(int id, bool expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var s = new RunState { Relics = [new(RelicEffects.FresnelLens)] };
        var card = new CardInstance(id, false);
        RunNonCombatEffects.AddCardToDeck(s, card);
        Assert.Equal(expected ? Enchantment.Nimble : Enchantment.None, s.Deck[^1].Enchantment);
        Assert.Equal(expected ? 2 : 0, s.Deck[^1].EnchantAmount);
        var marked = card with { Enchantment = Enchantment.Glam, EnchantAmount = 1 };
        Assert.Equal(marked, RunNonCombatEffects.PreviewDeckAddition(s, marked));
    }

    [Theory]
    [InlineData(131, 7)]
    [InlineData(268, 7)]
    [InlineData(193, 9)]
    [InlineData(216, 3)]
    [InlineData(311, 5)]
    [InlineData(461, 4)]
    [InlineData(167, 12)]
    [InlineData(414, 14)]
    [InlineData(172, 5)]
    [InlineData(172, 0)]
    public void C09_TheBonusAppliesToActualBlockAndDoesNotBypassItsCondition(int id, int expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var s = new RunState { Relics = [new(RelicEffects.FresnelLens)] };
        RunNonCombatEffects.AddCardToDeck(s, new(id, false));
        var c = P2CombatTable.Board(s.Deck[^1]);
        if (id == 311) BuffSystem.Apply(c.Enemies[0].Buffs, BuffId.Poison, 3);
        if (id == 167) c.PlayerBlock = 5;
        if (id == 461) c.DiscardPile = [new(131, false), new(131, false)];
        if (id == 414) c.Hand.AddRange([new(131, false), new(131, false)]);
        if (id == 172) c.DrawPile.Add(new(expected == 0 ? 472 : 131, false));
        CombatEngine.Step(c, 0, new Random(2), 0);
        Assert.Equal(expected, c.PlayerBlock);
    }

    [Theory]
    [InlineData(RunPhase.Shop)]
    [InlineData(RunPhase.TransformSelect)]
    [InlineData(RunPhase.CardReward)]
    public void C09_ShopGridAndRewardPreviewMatchTheAcquiredCardWithoutCharging(RunPhase phase)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Offering(14, RelicEffects.FresnelLens, RunConstants.RelicMoltenEgg, RelicEffects.WingCharm);
        var s = session.Engine.State;
        s.Phase = phase;
        s.Gold = 100;
        s.ShopCards[0] = 268;
        s.ShopCosts[0] = 21;
        s.PendingOffer = [new(268, false)];
        s.PendingOfferPicks = 1;
        s.RewardCards[0] = 268;
        int before = s.Deck.Count;
        int rolls = s.Rng.Niche.CallCount;
        var view = View(session);
        var shown = phase switch
        {
            RunPhase.Shop => view.GetProperty("shop").GetProperty("cards")[0],
            RunPhase.TransformSelect => view.GetProperty("choose").GetProperty("offer")[0],
            _ => view.GetProperty("rewards").GetProperty("cards")[0],
        };
        Assert.True(shown.GetProperty("upgraded").GetBoolean());
        Assert.Equal("Nimble", shown.GetProperty("enchantment").GetString());
        Assert.Equal(2, shown.GetProperty("enchantAmount").GetInt32());
        Assert.Equal(100, s.Gold);
        Assert.Equal(before, s.Deck.Count);
        Assert.Equal(rolls, s.Rng.Niche.CallCount);
        session.Apply(0, -1);
        Assert.Equal(phase == RunPhase.Shop ? 79 : 100, s.Gold);
        Assert.Equal(before + 1, s.Deck.Count);
        Assert.Equal(new CardInstance(268, true, Enchantment: Enchantment.Nimble, EnchantAmount: 2), s.Deck[^1]);
        var c = P2CombatTable.Board(s.Deck[^1]);
        CombatEngine.Step(c, 0, new Random(3), 0);
        Assert.Equal(9, c.PlayerBlock);
    }
}
