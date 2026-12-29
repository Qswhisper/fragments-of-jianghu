using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed class P2EventTargetTests
{
    private static readonly int Fairy = W.NamedPotion("FairyInABottle");
    private static readonly CardInstance SharpStrike =
        new(IC.StrikeIronclad, false, Enchantment: Enchantment.Sharp, EnchantAmount: 2);

    private static Session At(int room, int hp = 40, int revision = 14)
    {
        var game = new Session("ironclad", "BR8000093", $"kgame-wuxia-0.107.1-r{revision}");
        game.Engine.Reset(game.Seed);
        var s = game.Engine.State;
        s.NeowAwaitingProceed = false;
        s.CurrentActIndex = room == F.EventSapphireSeed ? 0 : 1;
        s.Floor = s.CurrentActIndex == 0 ? 8 : 21;
        s.LastResolvedRoomType = s.CurrentNodeType = F.NodeEvent;
        s.PlayerMaxHp = 70;
        s.PlayerHp = hp;
        s.Deck = [new(IC.StrikeIronclad, true), new(IC.DefendIronclad, true)];
        W.BeginEvent(s, room);
        return game;
    }

    private static JsonElement View(Session game) => JsonSerializer.SerializeToElement(game.View(), RunApi.Json);
    private static JsonElement Info(Session game) => View(game).GetProperty("eventInfo");
    private static int[] Actions(Session game) =>
        View(game).GetProperty("actions").EnumerateArray().Select(x => x.GetInt32()).ToArray();

    private static void Unavailable(Session game, int action)
    {
        Assert.DoesNotContain(action, Actions(game));
        int count = game.Actions.Count;
        Assert.Throws<InvalidOperationException>(() => game.Apply(action, -1));
        Assert.Equal(count, game.Actions.Count);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void E05_StoneWithOnlyEnchantedAttacksKeepsLiftOrExit(bool discard)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventStoneOfAllTime);
        var s = game.Engine.State;
        s.Deck[0] = SharpStrike; // The other card can take an enchantment, but not Vigorous.
        s.PotionSlots[0] = Fairy;
        Assert.Contains(0, Actions(game));
        Unavailable(game, 1);
        Assert.Equal(40, s.PlayerHp);
        Assert.Equal(Fairy, s.PotionSlots[0]);
        Assert.Null(s.EventRngStream);
        if (discard)
        {
            game.Apply(1000, -1);
            Unavailable(game, 0);
            Unavailable(game, 1);
            Assert.Contains(F.EventSkipAction, Actions(game));
            game.Apply(F.EventSkipAction, -1);
        }
        else game.Apply(0, -1);
        Assert.Equal(F.EventResultPending, s.EventId);
        Assert.Equal(0, s.PotionSlots[0]);
        Assert.Equal(discard ? 70 : 80, s.PlayerMaxHp);
        Assert.Equal(discard ? 40 : 50, s.PlayerHp);
        Assert.Equal(SharpStrike, s.Deck[0]);
    }

    [Fact]
    public void E05_StoneChargesSixOnceAndOffersOnlyTheFreshAttack()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventStoneOfAllTime);
        var s = game.Engine.State;
        s.Deck.Add(SharpStrike);
        s.PotionSlots[0] = Fairy;
        Assert.Contains(1, Actions(game));
        game.Apply(1, -1);
        Assert.Equal(34, s.PlayerHp);
        Assert.Equal(RunPhase.TransformSelect, s.Phase);
        Assert.Equal(0, Assert.Single(Actions(game)));
        game.Apply(0, -1);
        Assert.Equal(F.EventResultPending, s.EventId);
        Assert.Equal(Enchantment.Vigorous, s.Deck[0].Enchantment);
        Assert.Equal(SharpStrike, s.Deck[2]);
        Assert.Equal(Fairy, s.PotionSlots[0]);
        Assert.Equal(34, s.PlayerHp);
    }

    [Theory]
    [InlineData(11, false, false, 1)]
    [InlineData(10, false, false, 0)]
    [InlineData(9, true, false, 21)]
    [InlineData(10, true, true, 35)]
    public void E05_GrafterWithoutUpgradePricesAndChargesImmediately(int hp, bool fairy, bool tail, int remaining)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventSpiritGrafter, hp);
        var s = game.Engine.State;
        var deck = s.Deck.ToArray();
        if (fairy) s.PotionSlots[0] = Fairy;
        if (tail) W.ApplyRelicPickup(s, F.RelicLizardTail);
        Assert.Contains(1, Actions(game));
        var info = Info(game);
        Assert.False(info.GetProperty("graftHasTarget").GetBoolean());
        var price = info.GetProperty("healthCosts")[1];
        Assert.Equal(10, price.GetProperty("loss").GetInt32());
        Assert.Equal(remaining, price.GetProperty("remaining").GetInt32());
        Assert.Equal(tail ? F.RelicLizardTail : 0, price.GetProperty("tail").GetInt32());
        Assert.Equal(fairy && !tail ? 0 : -1, price.GetProperty("potionSlot").GetInt32());
        Assert.Equal(hp, s.PlayerHp);
        game.Apply(1, -1);
        Assert.Equal(remaining, s.PlayerHp);
        Assert.Equal(remaining == 0 ? RunPhase.Complete : RunPhase.Event, s.Phase);
        if (remaining > 0) Assert.Equal(F.EventResultPending, s.EventId);
        Assert.Equal(DeckSelection.None, s.PendingSelectionKind);
        Assert.Equal(0, s.PendingSelectionFollowUpHpLoss);
        Assert.Equal(deck, s.Deck);
        Assert.Equal(tail, s.UsedUpRelics.Contains(F.RelicLizardTail));
        Assert.Equal(fairy && tail ? Fairy : 0, s.PotionSlots[0]);
    }

    [Fact]
    public void E05_GrafterWithTargetDefersTheCostUntilSelection()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventSpiritGrafter);
        var s = game.Engine.State;
        s.Deck[1] = new(IC.DefendIronclad, false);
        Assert.True(Info(game).GetProperty("graftHasTarget").GetBoolean());
        game.Apply(1, -1);
        Assert.Equal(40, s.PlayerHp);
        Assert.Equal(1, Assert.Single(Actions(game)));
        game.Apply(1, -1);
        Assert.True(s.Deck[1].Upgraded);
        Assert.Equal(30, s.PlayerHp);
        Assert.Equal(F.EventResultPending, s.EventId);
    }

    [Theory]
    [InlineData(40, true, 49)]
    [InlineData(66, false, 70)]
    public void E05_SeedWithoutUpgradeHealsOnlyOnce(int hp, bool canSow, int remaining)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventSapphireSeed, hp);
        var s = game.Engine.State;
        if (!canSow) s.Deck = [SharpStrike with { Upgraded = true }];
        var deck = s.Deck.ToArray();
        Assert.False(Info(game).GetProperty("seedHasTarget").GetBoolean());
        Assert.Equal(canSow, Actions(game).Contains(1));
        game.Apply(0, -1);
        Assert.Equal(remaining, s.PlayerHp);
        Assert.Equal(F.EventResultPending, s.EventId);
        Assert.Equal(DeckSelection.None, s.PendingSelectionKind);
        game.Apply(0, -1); // Proceed, never another dose.
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.Equal(remaining, s.PlayerHp);
        Assert.Equal(deck, s.Deck);
    }

    [Fact]
    public void E05_SeedCanUpgradeAnEnchantedCardButCannotSowIt()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventSapphireSeed);
        var s = game.Engine.State;
        s.Deck = [SharpStrike];
        Assert.True(Info(game).GetProperty("seedHasTarget").GetBoolean());
        Unavailable(game, 1);
        Assert.Equal(40, s.PlayerHp);
        game.Apply(0, -1);
        Assert.Equal(49, s.PlayerHp);
        Assert.Equal(DeckSelection.Upgrade, s.PendingSelectionKind);
        game.Apply(0, -1);
        Assert.Equal(SharpStrike with { Upgraded = true }, Assert.Single(s.Deck));
        Assert.Equal(49, s.PlayerHp);
        Assert.Equal(F.EventResultPending, s.EventId);
    }

    [Fact]
    public void E05_SeedCanSowAnUpgradedCardWithoutHealing()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventSapphireSeed);
        var s = game.Engine.State;
        s.Deck[0] = SharpStrike with { Upgraded = true };
        game.Apply(1, -1);
        Assert.Equal(1, Assert.Single(Actions(game)));
        game.Apply(1, -1);
        Assert.Equal(Enchantment.Sown, s.Deck[1].Enchantment);
        Assert.Equal(1, s.Deck[1].EnchantAmount);
        Assert.True(s.Deck[1].Upgraded);
        Assert.Equal(40, s.PlayerHp);
        Assert.Equal(F.EventResultPending, s.EventId);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void E05_LegendsRequiresPermissionAndRoomBeforeTakingEight(bool sozu)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 14));
        var game = At(F.EventTheLegendsWereTrue, 10);
        var s = game.Engine.State;
        if (sozu) s.Relics.Add(new(RelicEffects.Sozu));
        else Array.Fill(s.PotionSlots, Fairy, 0, s.UsablePotionSlotCount);
        int calls = s.PlayerRng.Rewards.CallCount;
        Assert.Contains(0, Actions(game));
        Unavailable(game, 1);
        Assert.Equal(10, s.PlayerHp);
        Assert.Equal(calls, s.PlayerRng.Rewards.CallCount);
        Assert.Empty(s.PendingPotionRewards);
        if (sozu)
        {
            game.Apply(F.EventSkipAction, -1);
            Assert.Equal(10, s.PlayerHp);
            return;
        }
        game.Apply(1000, -1);
        Assert.Contains(1, Actions(game));
        game.Apply(1, -1);
        Assert.Equal(2, s.PlayerHp);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        int id = s.RewardPotion;
        Assert.NotEqual(0, id);
        game.Apply(0, -1);
        Assert.Equal(id, s.PotionSlots[0]);
        Assert.Equal(2, s.PlayerHp);
    }

    [Fact]
    public void E05_R13KeepsOriginalTargetsAndCosts()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 13));
        var stone = At(F.EventStoneOfAllTime, revision: 13);
        stone.Engine.State.Deck[0] = SharpStrike;
        stone.Engine.State.PotionSlots[0] = Fairy;
        Assert.Contains(1, Actions(stone));
        Assert.Equal(-1, stone.Engine.Step(1, -1, out _, out _, out _));
        Assert.Equal(40, stone.Engine.State.PlayerHp);

        var grafter = At(F.EventSpiritGrafter, 10, 13);
        grafter.Engine.State.PotionSlots[0] = Fairy;
        Assert.False(Info(grafter).TryGetProperty("graftHasTarget", out _));
        grafter.Apply(1, -1);
        Assert.Equal(RunPhase.Complete, grafter.Engine.State.Phase);
        Assert.Equal(Fairy, grafter.Engine.State.PotionSlots[0]);

        var seed = At(F.EventSapphireSeed, revision: 13);
        seed.Engine.State.Deck = [SharpStrike with { Upgraded = true }];
        Assert.False(Info(seed).TryGetProperty("seedHasTarget", out _));
        Assert.Contains(1, Actions(seed));
        seed.Apply(0, -1);
        seed.Apply(0, -1);
        Assert.Equal(58, seed.Engine.State.PlayerHp);
        Assert.Equal(F.EventSapphireSeed, seed.Engine.State.EventId);

        var legends = At(F.EventTheLegendsWereTrue, 10, 13);
        legends.Engine.State.Relics.Add(new(RelicEffects.Sozu));
        Assert.Contains(1, Actions(legends));
        legends.Apply(1, -1);
        Assert.Equal(2, legends.Engine.State.PlayerHp);
        Assert.Equal(RunPhase.RelicReward, legends.Engine.State.Phase);
    }
}
