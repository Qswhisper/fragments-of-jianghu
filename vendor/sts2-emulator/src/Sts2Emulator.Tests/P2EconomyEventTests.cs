using System.Text.Json;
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
    private static Session Dish(bool full = false, bool sozu = false)
    {
        var game = AtEvent(K.EventEndlessConveyor);
        var s = game.Engine.State;
        s.EventValue0 = N.DishSuspiciousCondiment;
        s.EventValue1 = 3; // Next dish can be taken before the forced fifth.
        s.Gold = 170;
        if (full) s.PotionSlots = [2, 3, 4, 0, 0, 0];
        if (sozu) s.Relics.Add(new(RelicEffects.Sozu));
        return game;
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A16_ConveyorDeliversOnceBeforeAnotherDishOrLeaving(bool full)
    {
        using var scope = Rules();
        Session Start() => Dish(full);
        var game = Start();
        var s = game.Engine.State;
        int before = s.PlayerRng.Rewards.CallCount;
        if (full)
        {
            Rejected(game, 0);
            Assert.Equal(before, s.PlayerRng.Rewards.CallCount);
            Assert.Equal(170, s.Gold);
            Assert.Equal(N.DishSuspiciousCondiment, s.EventValue0);
            Assert.Equal(3, s.EventValue1);
            game.Apply(1001, -1);
        }
        var shadow = game.Engine.Clone().State;
        int expected = G.NextPotion(shadow, shadow.PlayerRng.Rewards);
        game.Apply(0, -1);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(shadow.PlayerRng.Rewards.CallCount, s.PlayerRng.Rewards.CallCount);
        Assert.Equal(130, s.Gold);
        Assert.Equal(expected, s.PotionSlots[full ? 1 : 0]);
        Assert.Empty(s.PendingPotionRewards);
        game.Apply(0, -1);
        if (s.Phase == RunPhase.TransformSelect) game.Apply(Actions(game)[0], -1);
        Assert.Equal(RunPhase.Event, s.Phase);
        game.Apply(1, -1);
        Assert.Equal(K.EventResultPending, s.EventId);
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.Equal(expected, s.PotionSlots[full ? 1 : 0]);
        CleanRewards(s);
    }

    [Fact]
    public void A16_ConveyorDoesNotChargeOrRollWithSozuAndCannotSellToAnEmptyPurse()
    {
        using var scope = Rules();
        var game = Dish(sozu: true);
        var s = game.Engine.State;
        int before = s.PlayerRng.Rewards.CallCount;
        Rejected(game, 0);
        Assert.Equal(before, s.PlayerRng.Rewards.CallCount);
        Assert.Equal(170, s.Gold);
        s.Relics.RemoveAll(r => r.DefId == RelicEffects.Sozu);
        s.Gold = 39;
        Rejected(game, 0);
        Assert.Equal(39, s.Gold);
        Assert.Equal(before, s.PlayerRng.Rewards.CallCount);
        Assert.Empty(s.PendingPotionRewards);
    }

    // Freeze the combat fixture just before the winning hit. Everything up to
    // it, including the initial stall inventory and purchases, uses real steps.
    private static Session BeforeEventVictory(int id, int sold = 0, int victory = 0, bool extra = false)
    {
        var game = AtEvent(id);
        var s = game.Engine.State;
        if (victory != 0) s.Relics.Add(new(Ticket, victory > 5 ? 6 : victory - 1));
        void Step(int action)
        {
            Assert.Contains(action, Actions(game));
            Assert.Equal(0, game.Engine.Step(action, -1, out _, out _, out _));
        }
        if (id == K.EventFakeMerchant)
        {
            s.Gold = 500;
            s.PotionSlots[0] = N.NamedPotion("FoulPotion");
            Step(0);
            for (int i = 0; i < sold; i++) Step(i);
            Assert.Equal(500 - sold * K.FakeMerchantRelicCost, s.Gold);
            int[] unsold = N.FakeMerchantStock(s).Skip(sold).ToArray();
            Step(K.FakeMerchantThrowAction);
            Assert.Equal(0, s.PotionSlots[0]);
            Assert.Equal(new[] { N.NamedRelic("FakeMerchantsRug") }.Concat(unsold), s.PendingBonusRelicRewards);
        }
        else
        {
            s.CurrentActIndex = 1;
            s.Floor = 21;
            s.Relics.Add(new(RelicEffects.Driftwood));
            s.Relics.Add(new(K.RelicPaelsWing));
            Step(1);
            Assert.Equal(new[] { 0 }, Actions(game));
            Step(0);
            Assert.Equal(N.LanternKeyCard, s.PendingSpecialCardReward);
        }
        Assert.Equal(RunPhase.Combat, s.Phase);
        LastStrike(s);
        if (extra) s.ActiveCombat!.ExtraCardRewards = 1;
        return game;
    }

    [Theory]
    [InlineData(0, 0)]
    [InlineData(1, 0)]
    [InlineData(6, 0)]
    [InlineData(0, 4)]
    [InlineData(1, 4)]
    [InlineData(6, 4)]
    [InlineData(0, 5)]
    [InlineData(1, 5)]
    [InlineData(6, 5)]
    [InlineData(0, 6)]
    [InlineData(1, 6)]
    [InlineData(6, 6)]
    public void A16_FakeMerchantReturnsOnlyTheRugAndUnsoldGoodsPlusIndependentTicket(int sold, int victory)
    {
        using var scope = Rules();
        Session Start() => BeforeEventVictory(K.EventFakeMerchant, sold, victory);
        var game = Start();
        var owed = game.Engine.State.PendingBonusRelicRewards.ToArray();
        game.Apply(0, 0);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.Equal(owed[0], s.RelicReward);
        Assert.Equal(owed.Skip(1), s.PendingBonusRelicRewards.Take(owed.Length - 1));
        int count = owed.Length + (victory == 5 ? 3 : 0);
        if (victory != 0) Assert.Equal(victory >= 5 ? 6 : victory, s.Relics.Single(x => x.DefId == Ticket).Counter);
        for (int i = 0; i < count; i++)
        {
            if (i == count / 2) game = Replay(game, Start);
            s = game.Engine.State;
            int id = s.RelicReward;
            Assert.NotEqual(0, id);
            if (i < owed.Length) Assert.Equal(owed[i], id);
            game.Apply(1, -1); // keep the gold in the first row
            Assert.Single(s.Relics, r => r.DefId == id);
        }
        Assert.Equal(0, s.RelicReward);
        Assert.Empty(s.PendingBonusRelicRewards);
        Assert.Equal(K.FakeMerchantInventorySize + 1, s.Relics.Count(r => r.DefId is >= 76 and <= 85));
        game.Apply(Skip, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        CleanRewards(s);
    }

    [Theory]
    [InlineData(4, 0)]
    [InlineData(5, 3)]
    [InlineData(6, 0)]
    public void A17_TicketNeverReplacesTheFixedKeyOrPaysTwice(int victory, int count)
    {
        using var scope = Rules();
        Session Start() => BeforeEventVictory(K.EventTheLanternKey, victory: victory);
        var game = Start();
        game.Apply(0, 0);
        game = Replay(game, Start);
        var s = game.Engine.State;
        Assert.Equal(victory >= 5 ? 6 : victory, s.Relics.Single(r => r.DefId == Ticket).Counter);
        Assert.Equal(count, (s.RelicReward == 0 ? 0 : 1) + s.PendingBonusRelicRewards.Count);
        for (int i = 0; i < count; i++)
        {
            int id = s.RelicReward;
            Assert.NotEqual(0, id);
            game.Apply(1, -1);
            Assert.Single(s.Relics, r => r.DefId == id);
            game = Replay(game, Start);
            s = game.Engine.State;
        }
        Assert.Equal(0, s.RelicReward);
        Assert.Empty(s.PendingBonusRelicRewards);
        Assert.Equal(new[] { N.LanternKeyCard, 0, 0 }, s.RewardCards);
        game.Apply(0, -1);
        game.Apply(0, -1);
        Assert.Equal(new[] { 0, Skip }, Actions(game));
        game.Apply(0, -1);
        Assert.Single(s.Deck, c => c.DefId == N.LanternKeyCard);
        Assert.False(G.HasPendingRewards(s));
    }

    [Theory]
    [InlineData(K.EventFakeMerchant)]
    [InlineData(K.EventTheLanternKey)]
    public void A16_EventDefeatNeverAwardsOrCarriesAnyReservedGoods(int eventId)
    {
        using var scope = Rules();
        var game = BeforeEventVictory(eventId);
        var s = game.Engine.State;
        var c = s.ActiveCombat!;
        c.PlayerHp = 1;
        c.Hand = [new(IC.Bloodletting, false)];
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Complete, s.Phase);
        Assert.False(s.LastPlayerWon);
        Assert.DoesNotContain(s.Deck, card => card.DefId == N.LanternKeyCard);
        Assert.DoesNotContain(s.Relics, relic => relic.DefId == N.NamedRelic("FakeMerchantsRug"));
        CleanRewards(s);
        game.Engine.Reset(game.Seed);
        CleanRewards(s);
    }

    [Theory]
    [InlineData(0, 100, 75, 35, 135)]
    [InlineData(RelicEffects.BowlerHat, 125, 93, 43, 168)]
    [InlineData(RelicEffects.Ectoplasm, 0, 0, 0, 0)]
    [InlineData(-1, 0, 0, 0, 0)]
    public void A16_E05_GoldShownBeforeChoosingMatchesEachPayment(int held, int key, int dish, int first, int last)
    {
        using var scope = Rules();
        void Check(int id, int page, int received, int price, int? deeper = null)
        {
            var session = AtEvent(id);
            var s = session.Engine.State;
            s.Gold = 170;
            s.EventPage = page;
            if (id == K.EventEndlessConveyor)
            {
                s.EventValue0 = N.DishGoldenFysh;
                s.EventValue1 = 3;
            }
            if (held != 0) s.Relics.Add(new(held < 0 ? RelicEffects.BowlerHat : held));
            if (held < 0) s.Relics.Add(new(RelicEffects.Ectoplasm));
            s.Relics.Add(new(RelicEffects.DragonFruit));
            int maxHp = s.PlayerMaxHp, rolls = s.PlayerRng.Rewards.CallCount, niche = s.Rng.Niche.CallCount;
            for (int read = 0; read < 2; read++)
            {
                var offer = JsonSerializer.SerializeToElement(session.View(), RunApi.Json).GetProperty("eventInfo");
                Assert.Equal(received, offer.GetProperty("goldGain").GetInt32());
                Assert.Equal(deeper.HasValue, offer.TryGetProperty("deeperGoldGain", out var later));
                if (deeper.HasValue) Assert.Equal(deeper.Value, later.GetInt32());
                Assert.Equal((170, maxHp, rolls, niche),
                    (s.Gold, s.PlayerMaxHp, s.PlayerRng.Rewards.CallCount, s.Rng.Niche.CallCount));
            }
            session.Apply(0, -1);
            Assert.Equal(170 - price + received, s.Gold);
            Assert.Equal(maxHp + (received > 0 ? 1 : 0), s.PlayerMaxHp);
        }
        Check(K.EventTheLanternKey, 0, key, 0);
        Check(K.EventEndlessConveyor, 0, dish, 40);
        Check(K.EventColossalFlower, 0, first, 0, dish);
        Check(K.EventColossalFlower, 1, dish, 0, last);
        Check(K.EventColossalFlower, 2, last, 0);
    }

    [Theory]
    [InlineData(13)]
    [InlineData(14)]
    public void A16_NoCoinClaimOnFightOrUnrelatedConveyorChoices(int revision)
    {
        using var scope = Rules(revision);
        var key = AtEvent(K.EventTheLanternKey);
        var dish = Dish();
        bool Quotes(Session v) =>
            JsonSerializer.SerializeToElement(v.View(), RunApi.Json).GetProperty("eventInfo")
                .TryGetProperty("goldGain", out _);
        Assert.Equal(revision == 14, Quotes(key));
        key.Apply(1, -1);
        Assert.False(Quotes(key));
        Assert.False(Quotes(dish));
    }

    [Fact]
    public void A16_ReturningTheKeyStillPaysExactlyOneHundred()
    {
        using var scope = Rules();
        var game = AtEvent(K.EventTheLanternKey);
        var s = game.Engine.State;
        game.Apply(0, -1);
        Assert.Equal(199, s.Gold);
        Assert.Equal(K.EventResultPending, s.EventId);
        Assert.False(N.RepyOwesASecondReward(s));
        CleanRewards(s);
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public void A16_FixedKeyReplacesTheOrdinaryOfferWithoutEatingAnIndependentOne(bool take, bool extra)
    {
        using var scope = Rules();
        Session Start() => BeforeEventVictory(K.EventTheLanternKey, extra: extra);
        var game = Start();
        game.Apply(0, 0);
        var s = game.Engine.State;
        int initial = s.Deck.Count;
        Assert.Equal(new[] { N.LanternKeyCard, 0, 0 }, s.RewardCards);
        Assert.Equal(extra ? 1 : 0, s.CardOfferQueue.Count);
        Assert.InRange(s.RewardGold, 10, 20);
        game.Apply(0, -1); // ordinary copper
        game.Apply(0, -1); // fixed card
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(new[] { 0, Skip }, Actions(game));
        Rejected(game, K.RewardRerollAction);
        Rejected(game, K.RewardSacrificeAction);
        game.Apply(take ? 0 : Skip, -1);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.Equal(take ? 1 : 0, s.Deck.Count(c => c.DefId == N.LanternKeyCard));
        if (extra)
        {
            var extraCards = Assert.Single(s.CardOfferQueue);
            game.Apply(0, -1);
            Assert.Equal(extraCards.Select(c => c.DefId), s.RewardCards);
            game.Apply(1, -1);
        }
        Assert.Equal(initial + (take ? 1 : 0) + (extra ? 1 : 0), s.Deck.Count);
        Assert.False(G.HasPendingRewards(s));
        game.Apply(Skip, -1);
        CleanRewards(s);
        Assert.True(game.Engine.EnterNextAct());
        game.Apply(0, -1);
        s.NeowOptions[0] = K.RelicStrawberry;
        game.Apply(0, -1);
        game.Apply(0, -1);
        Assert.Equal(take ? RunPhase.Event : RunPhase.Map, s.Phase);
        if (take) Assert.Equal(K.EventWarHistorianRepy, s.EventId);
    }

    private static Session WithKeys(int count)
    {
        var game = NewGame();
        var s = game.Engine.State;
        s.CurrentActIndex = 1;
        s.Floor = 29;
        s.Continuity!.Facts.Add(new("family", 0, true, 1, 2));
        for (int i = 0; i < count; i++) N.AddCardToDeck(s, new(N.LanternKeyCard, false));
        N.AddCardToDeck(s, new(K.SpoilsMapCard, false));
        SpoilsMapRules.AfterObtained(s);
        Assert.True(game.Engine.EnterNextAct());
        Assert.Equal(0, game.Engine.Step(0, -1, out _, out _, out _));
        s.NeowOptions[0] = K.RelicSeaGlass;
        return game;
    }

    [Theory]
    [InlineData(0, 0)]
    [InlineData(1, 0)]
    [InlineData(1, 1)]
    [InlineData(1, Skip)]
    [InlineData(2, 0)]
    [InlineData(2, 1)]
    public void A16_HistorianRunsOnceAfterTheNextContactWithoutConsumingMapOrEcho(int keys, int first)
    {
        using var scope = Rules();
        Session Start() => WithKeys(keys);
        var game = Start();
        var s = game.Engine.State;
        var quest = Assert.Single(s.SpoilsMaps);
        int cursor = s.EventSequenceIndex;
        int floor = s.Floor;
        game.Apply(0, -1);
        Assert.Equal(RunPhase.TransformSelect, s.Phase);
        game.Apply(s.PendingOffer.Length, -1);
        Assert.Equal(RunPhase.Ancient, s.Phase);
        game.Apply(0, -1);
        if (keys > 0)
        {
            Assert.Equal(K.EventWarHistorianRepy, s.EventId);
            Assert.Equal(RunPhase.Event, s.Phase);
            Assert.Equal(new[] { 0, 1, Skip }, Actions(game));
            game.Apply(first, -1);
            if (keys == 2 && first == 0)
            {
                Assert.Equal(new[] { 1, Skip }, Actions(game));
                Rejected(game, 0);
                game.Apply(1, -1);
            }
            if (first == 1 || keys == 2)
            {
                Assert.Equal(RunPhase.RelicReward, s.Phase);
                int[] relics = [s.RelicReward, Assert.Single(s.PendingBonusRelicRewards)];
                int[] potions = [s.RewardPotion, Assert.Single(s.PendingPotionRewards)];
                game.Apply(1, -1);
                game = Replay(game, Start);
                s = game.Engine.State;
                game.Apply(0, -1);
                game.Apply(0, -1);
                game.Apply(0, -1);
                Assert.Equal(potions, s.UsablePotionSlots().Take(2));
                Assert.All(relics, id => Assert.Contains(s.Relics, r => r.DefId == id));
            }
            if (keys == 2 && first == 1)
            {
                Assert.Equal(new[] { 0, Skip }, Actions(game));
                Rejected(game, 1);
                game.Apply(0, -1);
            }
            Assert.Equal(K.EventResultPending, s.EventId);
            Assert.Equal(first == Skip ? keys : 0, s.Deck.Count(c => c.DefId == N.LanternKeyCard));
            Assert.Equal(first == 0 || keys == 2, s.Relics.Any(r => r.DefId == N.NamedRelic("HistoryCourse")));
            game.Apply(0, -1);
            Assert.Single(s.VisitedEventIds, id => id == K.EventWarHistorianRepy);
        }
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.Equal(floor, s.Floor);
        Assert.Equal(cursor, s.EventSequenceIndex);
        Assert.True(SpoilsMapRules.IsMarked(s, quest.Col, quest.Row));
        Assert.Empty(s.Continuity!.Echoes);
        N.EnterEvent(s);
        Assert.Equal("echo:family:shelter", s.Continuity.ActiveStory);
        Assert.Equal(K.EventPotionCourier, s.EventId);
        Assert.True(SpoilsMapRules.IsMarked(s, quest.Col, quest.Row));
    }

    [Fact]
    public void A16_NoKeyCannotUnlockEitherDoorAndTheHistorianIsNotInTheNormalDraw()
    {
        using var scope = Rules();
        var game = AtEvent(K.EventWarHistorianRepy);
        Assert.False(N.IsEventAllowedForTests(game.Engine.State, K.EventWarHistorianRepy));
        Rejected(game, 0);
        Rejected(game, 1);
        game.Apply(Skip, -1);
        Assert.Equal(K.EventResultPending, game.Engine.State.EventId);
    }

    [Fact]
    public void A16_R13KeepsItsOriginalConveyorAndEventFightResults()
    {
        using var scope = Rules(13);
        var game = Dish();
        game.Apply(0, -1);
        Assert.Single(game.Engine.State.PendingPotionRewards);
        Assert.All(game.Engine.State.UsablePotionSlots(), id => Assert.Equal(0, id));
        game = BeforeEventVictory(K.EventFakeMerchant);
        game.Apply(0, 0);
        Assert.Equal(0, game.Engine.State.RelicReward);
        Assert.Equal(7, game.Engine.State.PendingBonusRelicRewards.Count);
        game = BeforeEventVictory(K.EventTheLanternKey);
        game.Apply(0, 0);
        Assert.DoesNotContain(N.LanternKeyCard, game.Engine.State.RewardCards);
        Assert.All(game.Engine.State.RewardCards, id => Assert.True(id > 0));
    }
}
