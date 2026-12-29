using System.Text.Json;
using System.Text.Json.Nodes;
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

/// <summary>
/// P2, stage 2. Pin the room or stock under investigation, then move through
/// Session.Apply, including its action mask. Replay builds a new engine and
/// replays the moves against the same fixture, never a copy of the result.
/// </summary>
public sealed partial class P2EconomyTests
{
    private const int Skip = K.RewardSkipAction;
    private const int Buy = 7;
    private const int Remove = K.ShopRemoveAction;
    private const int Ticket = RelicEffects.WongosMysteryTicket;

    private static IDisposable Rules(int revision = 14, int ascension = 0) =>
        RunProfile.Use(RunProfile.For("ironclad", revision, ascension));

    private static Session NewGame(string seed = "BR8000020")
    {
        var p = RunProfile.Current;
        var game = new Session("ironclad", seed, $"kgame-wuxia-0.107.1-r{p.AdaptationRevision}", p.AscensionLevel);
        game.Engine.Reset(seed);
        return game;
    }

    private static int[] Actions(Session game)
    {
        var mask = new int[K.MaxActions];
        game.Engine.WriteActionMask(mask);
        return Enumerable.Range(0, mask.Length).Where(i => mask[i] != 0).ToArray();
    }

    private static void Rejected(Session game, int action)
    {
        Assert.DoesNotContain(action, Actions(game));
        Assert.Equal(-1, game.Engine.Step(action, -1, out _, out _, out _));
    }

    private static Session Replay(Session original, Func<Session> fixture)
    {
        static JsonObject View(Session game)
        {
            var result = JsonSerializer.SerializeToNode(game.View(), RunApi.Json)!.AsObject();
            result.Remove("id");
            return result;
        }
        var copy = fixture();
        foreach (var move in original.Actions)
            copy.Apply(move.Action, move.Target);
        Assert.True(JsonNode.DeepEquals(View(original), View(copy)), "Replayed view differs");
        var before = original.Engine.State;
        var after = copy.Engine.State;
        Assert.Equal(before.PlayerRng.Rewards.CallCount, after.PlayerRng.Rewards.CallCount);
        Assert.Equal(before.PlayerRng.Shops.CallCount, after.PlayerRng.Shops.CallCount);
        Assert.Equal(before.ShopBaseCosts, after.ShopBaseCosts);
        Assert.Equal(before.ShopRestockMask, after.ShopRestockMask);
        Assert.Equal(before.PendingSelectionOptional, after.PendingSelectionOptional);
        Assert.Equal(before.PendingBonusRelicRewards, after.PendingBonusRelicRewards);
        Assert.Equal(before.PendingPotionRewards, after.PendingPotionRewards);
        Assert.Equal(before.PendingGoldRewards, after.PendingGoldRewards);
        return copy;
    }

    private static void CleanRewards(RunState s)
    {
        Assert.False(G.HasPendingRewards(s));
        Assert.Empty(s.PendingGoldRewards);
        Assert.Empty(s.PendingPotionRewards);
        Assert.Empty(s.PendingBonusRelicRewards);
        Assert.Empty(s.CardOfferQueue);
        Assert.Empty(s.PendingOffer);
        Assert.Equal(0, s.ExtraCardRewardsOwed);
        Assert.Equal(0, s.PendingSpecialCardReward);
        Assert.Equal(0, s.ShopRewardSource);
        Assert.False(s.ReturnToRewardScreenAfterCardReward);
        Assert.All(s.RewardCards, id => Assert.Equal(0, id));
    }

    private static Session AtEvent(int id)
    {
        var game = NewGame();
        var s = game.Engine.State;
        s.CurrentNodeType = s.LastResolvedRoomType = K.NodeEvent;
        N.BeginEvent(s, id);
        return game;
    }

    // Keep the real encounter id, reward streams, counters and run/combat
    // boundary. Only the last strike is controlled, so no solver is needed.
    private static void LastStrike(RunState s)
    {
        var c = Assert.IsType<CombatState>(s.ActiveCombat);
        c.Enemies = [new EnemyState { DefId = 16, Hp = 1, MaxHp = 1 }];
        c.Hand = [new(IC.StrikeIronclad, false)];
        c.Energy = 3;
        s.PotionRewardOdds = -1;
    }

    [Fact]
    public void H05_AncientGridAndBothMandatoryBonesChildrenReturnToTheSameContact()
    {
        using var scope = Rules();
        static Session Grid()
        {
            var game = NewGame();
            game.Engine.State.NeowOptions[0] = K.RelicSeaGlass;
            return game;
        }
        var game = Grid();
        game.Apply(0, -1);
        var s = game.Engine.State;
        int before = s.Deck.Count;
        Assert.Equal(15, s.PendingOffer.Length);
        var first = s.PendingOffer[0];
        game.Apply(0, -1);
        game = Replay(game, Grid);
        s = game.Engine.State;
        game.Apply(14, -1);
        Assert.Equal(before + 1, s.Deck.Count);
        Assert.Equal(first, s.Deck[^1]);
        Assert.Equal(RunPhase.Ancient, s.Phase);
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        CleanRewards(s);

        static Session Bones() => NewGame("BR8000003");
        game = Bones();
        game.Apply(2, -1);
        Assert.Equal(K.RelicNewLeaf, game.Engine.State.RelicReward);
        Rejected(game, Skip);
        game.Apply(0, -1);
        game = Replay(game, Bones);
        game.Apply(0, -1);
        Assert.Equal(K.RelicScrollBoxes, game.Engine.State.RelicReward);
        Rejected(game, Skip);
        game.Apply(0, -1);
        game.Apply(1, -1);
        game = Replay(game, Bones);
        game.Apply(K.BundleConfirmAction, -1);
        s = game.Engine.State;
        Assert.Equal(RunPhase.Ancient, s.Phase);
        Assert.Single(s.Deck, c => Cards.Get(c.DefId).Type == CardType.Curse);
        Assert.False(s.PendingNeowsBonesCurse);
        Assert.Null(s.NextBonesRelic);
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        CleanRewards(s);
    }

    [Theory]
    [InlineData(RelicEffects.Cauldron)]
    [InlineData(RelicEffects.Orrery)]
    public void H05_FiveChoicesReturnToOriginalStockAndDoNotLeakIntoNextOffer(int id)
    {
        using var scope = Rules();
        Session Shop()
        {
            var game = NewGame();
            var state = game.Engine.State;
            state.Gold = 800;
            state.CurrentNodeType = K.NodeShop;
            G.EnterShop(state);
            state.ShopRelics[0] = id;
            state.ShopCosts[Buy] = 215;
            return game;
        }
        var game = Shop();
        var shelf = game.Engine.State.ShopCards.ToArray();
        game.Apply(Buy, -1);
        for (int n = 0; n < 5; n++)
        {
            if (n == 2) game = Replay(game, Shop);
            var state = game.Engine.State;
            Assert.Equal(id, state.ShopRewardSource);
            Assert.Equal(id == RelicEffects.Cauldron ? RunPhase.RelicReward : RunPhase.CardReward, state.Phase);
            Assert.Equal(4 - n, id == RelicEffects.Cauldron ? state.PendingPotionRewards.Count : state.ExtraCardRewardsOwed);
            game.Apply(n % 2 == 0 ? 0 : Skip, -1);
        }
        var s = game.Engine.State;
        Assert.Equal(RunPhase.Shop, s.Phase);
        Assert.Equal(585, s.Gold);
        Assert.Equal(shelf, s.ShopCards);
        Assert.Equal(0, s.ShopRelics[0]);
        CleanRewards(s);
        game.Apply(K.ShopSkipAction, -1);
        G.EnterCardReward(s);
        game.Apply(Skip, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        CleanRewards(s);
    }

    [Fact]
    public void H05_EventPotionsRememberTheProceedPageOnCloneReplayAndAbandon()
    {
        using var scope = Rules();
        static Session Start() => AtEvent(K.EventPotionCourier);
        var game = Start();
        game.Apply(0, -1);
        game.Apply(0, -1);
        game = Replay(game, Start);
        var clone = game.Engine.Clone();
        Assert.True(clone.State.EventAwaitingProceed);
        Assert.Equal(0, clone.Step(Skip, -1, out _, out _, out _));
        Assert.Equal(RunPhase.Event, clone.State.Phase);
        Assert.Equal(K.EventResultPending, clone.State.EventId);
        Assert.False(clone.State.EventAwaitingProceed);
        CleanRewards(clone.State);
        game.Apply(0, -1);
        game.Apply(0, -1);
        Assert.Equal(K.EventResultPending, game.Engine.State.EventId);
        Assert.All(game.Engine.State.UsablePotionSlots(), p => Assert.Equal(N.NamedPotion("FoulPotion"), p));
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Map, game.Engine.State.Phase);
        CleanRewards(game.Engine.State);
    }
}
