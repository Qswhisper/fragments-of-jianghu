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
    // One route and one legal choice per floor. Movement, entry, reward
    // dispatch, next-room setup and the action history all remain production.
    private static Session Route(params int[] rooms)
    {
        var game = NewGame();
        var s = game.Engine.State;
        s.Phase = RunPhase.Map;
        s.MapNodes.Clear();
        s.CurrentMapCoord = (K.MapStartCol, 0);
        var node = new RunMapNode(K.MapStartCol, 0) { NodeType = K.NodeAncient };
        s.MapNodes.Add(s.CurrentMapCoord, node);
        foreach (int room in rooms)
        {
            var child = new RunMapNode(K.MapStartCol, node.Row + 1) { NodeType = room };
            child.Parents.Add((node.Col, node.Row));
            node.Children.Add((child.Col, child.Row));
            s.MapNodes.Add((child.Col, child.Row), child);
            node = child;
        }
        RunMapGenerator.RefreshMapOptions(s);
        return game;
    }

    private static Session FinalTurn(int room = K.NodeNormal, int royalty = 0,
        string seed = "BR8000020", params int[] relics)
    {
        var game = NewGame(seed);
        var s = game.Engine.State;
        s.CurrentNodeType = s.LastResolvedRoomType = room;
        Assert.Equal(0, game.Engine.StartCombat([IC.StrikeIronclad],
            (int)CombatFactory.ActOneEncounter.Cultists, relics, 65, 80, [], 99));
        LastStrike(s);
        if (royalty > 0) s.ActiveCombat!.Hand.Insert(0, new(403, royalty == 40));
        return game;
    }

    [Theory]
    [InlineData(14, 0, 114)]
    [InlineData(14, 30, 144)]
    [InlineData(14, 40, 154)]
    [InlineData(13, 30, 174)]
    [InlineData(13, 40, 194)]
    public void A10_OneClaimableRoyaltyIndependentOfTheOrdinaryCopper(int revision, int amount, int end)
    {
        using var scope = Rules(revision);
        // BR8000081's unspent rewards stream yields the audit's 15-copper row.
        Session Start() => FinalTurn(royalty: amount, seed: "BR8000081");
        var game = Start();
        if (amount != 0) game.Apply(0, -1);
        game.Apply(0, 0);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.Equal(99 + (revision == 13 ? amount : 0), s.Gold);
        Assert.Equal(0, s.RoyaltiesGoldOwed);
        Assert.Equal(0, s.ActiveCombat!.RoyaltiesGold);
        Assert.Equal(15, s.RewardGold);
        Assert.Equal(amount == 0 ? Array.Empty<int>() : new[] { amount }, s.PendingGoldRewards);
        game.Apply(0, -1);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.Equal(amount, s.RewardGold);
        if (amount > 0) game.Apply(0, -1);
        Assert.Equal(end, s.Gold);
        Assert.Empty(s.PendingGoldRewards);
        Assert.Equal(0, s.RewardGold);
        game.Apply(0, -1); // repeat tap can enter the draft, never pay twice
        Assert.Equal(end, s.Gold);
        game.Apply(Skip, -1);
        game.Apply(Skip, -1);
        CleanRewards(s);
    }

    [Theory]
    [InlineData(12, false, 117)]
    [InlineData(12, true, 177)]
    [InlineData(14, false, 117)]
    [InlineData(14, true, 147)]
    public void A10_RecordedRegentOpeningStillPaysEighteenPlusOneOptionalBonus(int revision, bool play, int end)
    {
        // The archived played01 bonus-0 and noBonus-0 share these first 16
        // moves, including the Arcane Scroll roll before the first battle.
        using var scope = RunProfile.Use(RunProfile.For("regent", revision));
        Session Start()
        {
            var run = new Session("regent", "BR8000060", $"kgame-wuxia-0.107.1-r{revision}");
            run.Engine.Reset(run.Seed);
            return run;
        }
        var game = Start();
        Move[] opening =
        [
            new(1,-1), new(0,-1), new(1,-1), new(0,-1), new(1,-1), new(1,-1), new(2,-1), new(2,-1),
            new(1,0), new(0,0), new(0,0), new(1,-1), new(2,-1), new(4,-1), new(2,0), new(1,0)
        ];
        foreach (var move in opening) game.Apply(move.Action, move.Target);
        Assert.Equal(403, game.Engine.State.ActiveCombat!.Hand[0].DefId);
        if (play) game.Apply(0, -1);
        game.Apply(play ? 0 : 1, 0);
        Assert.Equal(18, game.Engine.State.RewardGold);
        game.Apply(0, -1);
        game = Replay(game, Start);
        Assert.Equal(play ? 30 : 0, game.Engine.State.RewardGold);
        if (play) game.Apply(0, -1);
        Assert.Equal(end, game.Engine.State.Gold);
        Assert.Empty(game.Engine.State.PendingGoldRewards);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    public void A10_HatAndFruitReadOnlyClaimedRows(int claims)
    {
        using var scope = Rules();
        static Session Start() => FinalTurn(K.NodeNormal, 30, "BR8000060",
            RelicEffects.BowlerHat, RelicEffects.DragonFruit);
        var game = Start();
        game.Apply(0, -1);
        game.Apply(0, 0);
        int ordinary = game.Engine.State.RewardGold;
        Assert.Equal(99, game.Engine.State.Gold);
        for (int i = 0; i < claims; i++) game.Apply(0, -1);
        game = Replay(game, Start);
        game.Apply(Skip, -1);
        var s = game.Engine.State;
        Assert.Equal(99 + (claims > 0 ? ordinary * 5 / 4 : 0) + (claims == 2 ? 37 : 0), s.Gold);
        Assert.Equal(80 + claims, s.PlayerMaxHp);
        Assert.Equal(65 + claims, s.PlayerHp);
        CleanRewards(s);
    }

    [Fact]
    public void A10_IndependentGoldHasAnEntryEvenWhenTheMonsterPaysNothing()
    {
        using var scope = Rules();
        var game = NewGame();
        var s = game.Engine.State;
        s.ActiveCombat = new()
        {
            EncounterId = K.GremlinMercEncounterId, FatGremlinEscaped = true, MercGoldWasStolen = true,
            RoyaltiesGold = 30
        };
        G.GenerateCombatRewards(s);
        Assert.Equal(30, s.RewardGold);
        game.Apply(0, -1);
        Assert.Equal(129, s.Gold);
        Assert.Empty(s.PendingGoldRewards);
        game.Apply(Skip, -1);
        CleanRewards(s);
    }

    [Theory]
    [InlineData(14, K.NodeRest, false, 12)]
    [InlineData(14, K.NodeEvent, true, 12)]
    [InlineData(14, K.NodeEvent, false, 12)]
    [InlineData(13, K.NodeEvent, true, 24)]
    [InlineData(13, K.NodeEvent, false, 24)]
    public void A17_BankPaysOnlyForTravelNotUnknownResolution(int revision, int room, bool fight, int gain)
    {
        using var scope = Rules(revision);
        Session Start()
        {
            var game = Route(room);
            var s = game.Engine.State;
            s.Relics.Add(new(RelicEffects.MawBank));
            s.UnknownMapPointMonsterOdds = fight ? 1 : -1;
            s.UnknownMapPointTreasureOdds = s.UnknownMapPointShopOdds = -1;
            s.EventSequence = [K.EventBrainLeech];
            s.EventSequenceIndex = 0;
            return game;
        }
        var game = Start();
        game.Apply(0, -1);
        game = Replay(game, Start);
        var s = game.Engine.State;
        Assert.Equal(2, s.Floor);
        Assert.Equal(fight ? RunPhase.Combat : room == K.NodeRest ? RunPhase.Rest : RunPhase.Event, s.Phase);
        Assert.Equal(99 + gain, s.Gold);
        if (fight) Assert.Equal(s.Gold, s.ActiveCombat!.PlayerGold);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(0)]
    [InlineData(10)]
    [InlineData(Remove)]
    public void A17_BankStopsOnlyAfterAnActualPurchase(int purchase)
    {
        using var scope = Rules();
        static Session Start()
        {
            var game = Route(K.NodeShop, K.NodeRest);
            var state = game.Engine.State;
            state.Relics.Add(new(RelicEffects.MawBank));
            state.Gold = 1000;
            return game;
        }
        var game = Start();
        game.Apply(0, -1);
        Assert.Equal(1012, game.Engine.State.Gold);
        if (purchase >= 0) game.Apply(purchase, purchase == Remove ? 0 : -1);
        int before = game.Engine.State.Gold;
        game.Apply(K.ShopSkipAction, -1);
        game.Apply(0, -1);
        game = Replay(game, Start);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.Rest, s.Phase);
        Assert.Equal(before + (purchase < 0 ? 12 : 0), s.Gold);
        Assert.Equal(purchase < 0 ? 0 : 1, s.Relics.Single(r => r.DefId == RelicEffects.MawBank).Counter);
    }

    [Theory]
    [InlineData(14, K.NodeNormal, false, 4, 0)]
    [InlineData(14, K.NodeNormal, false, 5, 3)]
    [InlineData(14, K.NodeNormal, false, 6, 0)]
    [InlineData(14, K.NodeNormal, true, 5, 3)]
    [InlineData(14, K.NodeElite, false, 4, 1)]
    [InlineData(14, K.NodeElite, false, 5, 4)]
    [InlineData(14, K.NodeElite, false, 6, 1)]
    [InlineData(14, K.NodeElite, true, 4, 2)]
    [InlineData(14, K.NodeElite, true, 5, 5)]
    [InlineData(14, K.NodeElite, true, 6, 2)]
    [InlineData(13, K.NodeNormal, false, 5, 4)]
    [InlineData(13, K.NodeElite, false, 5, 4)]
    public void A17_TicketAddsExactlyThreeToTheUnderlyingDrops(
        int revision, int room, bool star, int victory, int total)
    {
        using var scope = Rules(revision);
        Session Start()
        {
            int[] items = star ? [Ticket, RelicEffects.BlackStar] : [Ticket];
            var game = FinalTurn(room, relics: items);
            var s = game.Engine.State;
            int count = victory > 5 ? 6 : victory - 1;
            s.Relics[0] = new(Ticket, count);
            int index = s.ActiveCombat!.Relics.FindIndex(x => x.DefId == Ticket);
            if (index >= 0) s.ActiveCombat.Relics[index] = new(Ticket, count);
            return game;
        }
        var game = Start();
        var baseline = game.Engine.Clone();
        baseline.State.Relics.RemoveAll(r => r.DefId == Ticket);
        baseline.State.ActiveCombat!.Relics.RemoveAll(r => r.DefId == Ticket);
        Assert.Equal(0, baseline.Step(0, 0, out _, out _, out _));
        game.Apply(0, 0);
        var s = game.Engine.State;
        int baseCount = room == K.NodeElite ? (star ? 2 : 1) : 0;
        Assert.Equal(total - baseCount, s.PlayerRng.Rewards.CallCount - baseline.State.PlayerRng.Rewards.CallCount);
        Assert.Equal(total, (s.RelicReward == 0 ? 0 : 1) + s.PendingBonusRelicRewards.Count);
        Assert.Equal(victory >= 5 ? 6 : victory, s.Relics.Single(r => r.DefId == Ticket).Counter);
        for (int i = 0; i < total; i++)
        {
            if (i == total / 2) game = Replay(game, Start);
            s = game.Engine.State;
            int id = s.RelicReward;
            game.Apply(1, -1);
            Assert.Contains(s.Relics, r => r.DefId == id);
        }
        Assert.Equal(0, s.RelicReward);
        game.Apply(Skip, -1);
        CleanRewards(s);
    }

    [Fact]
    public void A17_TicketAndRoyaltiesWaitAcrossTheDoubleBossWithoutAFreeFirstScreen()
    {
        using var scope = Rules(ascension: 10);
        var game = FinalTurn(K.NodeBoss, 30, relics: [Ticket]);
        var s = game.Engine.State;
        s.CurrentActIndex = 2;
        s.SecondBossEncounterId = s.BossEncounterId;
        s.Relics[0] = new(Ticket, 4);
        s.ActiveCombat!.Relics[0] = new(Ticket, 4);
        game.Apply(0, -1);
        game.Apply(0, 0);
        Assert.True(s.SecondBossStarted);
        Assert.Equal(RunPhase.Combat, s.Phase);
        Assert.Equal(99, s.Gold);
        Assert.Equal(30, s.RoyaltiesGoldOwed);
        Assert.False(G.HasPendingRewards(s));
        LastStrike(s);
        game.Apply(0, 0);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.Equal(30, Assert.Single(s.PendingGoldRewards));
        Assert.NotEqual(0, s.RelicReward);
        Assert.Equal(2, s.PendingBonusRelicRewards.Count);
        Assert.Equal(6, s.Relics.Single(r => r.DefId == Ticket).Counter);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(3)]
    [InlineData(4)]
    public void A15_OnlyTheFirstChestIsEmptyRegardlessOfSkippedCardOffers(int offersBefore)
    {
        using var scope = Rules();
        Session Start()
        {
            var game = Route(K.NodeRelic, K.NodeRelic, K.NodeRelic);
            var s = game.Engine.State;
            N.ApplyRelicPickup(s, K.RelicSilverCrucible);
            for (int i = 0; i < offersBefore; i++)
            {
                G.EnterCardReward(s);
                Assert.All(s.RewardUpgraded, flag => Assert.Equal(i < 3, flag));
                Assert.Equal(0, game.Engine.Step(Skip, -1, out _, out _, out _));
            }
            return game;
        }
        var game = Replay(Start(), Start);
        int startCalls = game.Engine.State.PlayerRng.Rewards.CallCount;
        for (int chest = 0; chest < 3; chest++)
        {
            int before = game.Engine.State.Gold;
            game.Apply(0, -1);
            game = Replay(game, Start);
            var s = game.Engine.State;
            Assert.Equal(RunPhase.Treasure, s.Phase);
            Assert.True(s.SilverCrucibleChestOpened);
            Assert.True(game.Engine.Clone().State.SilverCrucibleChestOpened);
            Assert.Equal(startCalls + chest, s.PlayerRng.Rewards.CallCount);
            Assert.InRange(s.Gold - before, chest == 0 ? 0 : 42, chest == 0 ? 0 : 52);
            Assert.Equal(Math.Max(0, 3 - offersBefore), s.Relics.Single(r => r.DefId == K.RelicSilverCrucible).Counter);
            game.Apply(Skip, -1);
        }
        var state = game.Engine.State;
        for (int i = offersBefore; i < 4; i++)
        {
            G.EnterCardReward(state);
            Assert.All(state.RewardUpgraded, flag => Assert.Equal(i < 3, flag));
            game.Apply(Skip, -1);
        }
        Assert.True(game.Engine.EnterNextAct());
        int gold = state.Gold;
        G.EnterTreasureRoom(state);
        Assert.InRange(state.Gold - gold, 42, 52);
        game.Engine.Reset(game.Seed);
        Assert.False(state.SilverCrucibleChestOpened);
    }

    [Fact]
    public void A15_HistoricalCrucibleKeptAllChestsEmpty()
    {
        using var scope = Rules(13);
        var game = Route(K.NodeRelic, K.NodeRelic);
        var s = game.Engine.State;
        N.ApplyRelicPickup(s, K.RelicSilverCrucible);
        for (int i = 0; i < 2; i++)
        {
            game.Apply(0, -1);
            Assert.Equal(99, s.Gold);
            game.Apply(Skip, -1);
        }
    }
}
