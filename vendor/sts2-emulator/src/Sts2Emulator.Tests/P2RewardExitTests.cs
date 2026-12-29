using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;
using K = Sts2Emulator.Core.Run.RunConstants;

namespace Sts2Emulator.Tests;

public sealed partial class P2EconomyTests
{
    // Pin the question mark and the cursor in the act's real event pool.
    // The short route stands in for the last few stops of the current act.
    private static Session BookRoute(int act, bool boss, bool earlierFight = false)
    {
        var game = earlierFight ? Route(K.NodeEvent, K.NodeNormal, K.NodeRest, K.NodeBoss)
            : boss ? Route(K.NodeEvent, K.NodeRest, K.NodeBoss)
            : Route(K.NodeEvent, K.NodeRest, K.NodeNormal, K.NodeRest, K.NodeBoss);
        var s = game.Engine.State;
        s.CurrentActIndex = act;
        s.Floor = 1 + act * 17;
        s.Continuity!.Milestones.AddRange(Enumerable.Range(1, 2 * act));
        s.UnknownMapPointMonsterOdds = s.UnknownMapPointEliteOdds =
            s.UnknownMapPointTreasureOdds = s.UnknownMapPointShopOdds = -1;
        s.EventSequenceIndex = Array.IndexOf(s.EventSequence, K.EventBrainLeech);
        Assert.True(s.EventSequenceIndex >= 0);
        RunMapGenerator.RefreshMapOptions(s);
        return game;
    }

    private const int LeaveWholeBook = -1;

    [Theory]
    [InlineData(14, LeaveWholeBook)]
    [InlineData(14, Skip)]
    [InlineData(14, 0)]
    [InlineData(13, LeaveWholeBook)]
    [InlineData(13, Skip)]
    [InlineData(13, 0)]
    public void H05_BrainLeechEachBookExitChargesOnceAndReplaysItsOwnProceed(int revision, int pick)
    {
        using var scope = Rules(revision);
        static Session Start() => BookRoute(0, false);
        var game = Start();
        game.Apply(0, -1);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.Event, s.Phase);
        Assert.Equal(K.EventBrainLeech, s.EventId);
        int hp = s.PlayerHp, count = s.Deck.Count, floor = s.Floor;
        game.Apply(1, -1);
        Assert.Equal(hp - 5, s.PlayerHp);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.True(s.RewardCardPending);
        Replay(game, Start);
        if (pick != LeaveWholeBook)
        {
            game.Apply(0, -1);
            Assert.Equal(RunPhase.CardReward, s.Phase);
            Assert.True(s.ReturnToRewardScreenAfterCardReward);
            Replay(game, Start);
        }
        game.Apply(pick == LeaveWholeBook ? Skip : pick, -1);
        CleanRewards(s);
        Assert.False(s.EventAwaitingProceed);
        bool historicalSkip = revision == 13 && pick == LeaveWholeBook;
        if (!historicalSkip)
        {
            Assert.Equal(RunPhase.Event, s.Phase);
            Assert.Equal(K.EventResultPending, s.EventId);
            Replay(game, Start);
            game.Apply(0, -1);
        }
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.Equal(historicalSkip ? K.EventBrainLeech : 0, s.EventId);
        Assert.Equal(new[] { 0 }, Actions(game));
        Assert.Equal(K.NodeRest, s.MapNodeTypes[0]);
        Assert.Equal(floor, s.Floor);
        Assert.Equal(hp - 5, s.PlayerHp);
        Assert.Equal(count + (pick == 0 ? 1 : 0), s.Deck.Count);
        var restored = Replay(game, Start).Engine.State;
        Assert.Equal(s.EventId, restored.EventId);
        Assert.False(restored.EventAwaitingProceed);
        if (revision >= 14)
        {
            var receipt = Assert.Single(restored.Continuity!.Facts).Receipt!;
            Assert.True(receipt.Closed);
            Assert.Equal(pick == 0 ? 1 : 0, receipt.Taken);
        }
    }

    // Allow either initial exit here, independently of the result-page test.
    // A stale event used to capture a later fight only when its card was LAST.
    // Recreate the fixture up to the final hit so that the entire settlement
    // can then be replayed through Session.Apply, including the double boss.
    private static Session AfterBookLastStrike(int act, bool boss, int book, bool earlierFight, bool twice)
    {
        var game = BookRoute(act, boss, earlierFight);
        var s = game.Engine.State;
        void Step(int action, int target = -1)
        {
            Assert.Contains(action, Actions(game));
            Assert.Equal(0, game.Engine.Step(action, target, out _, out _, out _));
        }

        Step(0);
        Assert.Equal(K.EventBrainLeech, s.EventId);
        Step(1);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        if (book != LeaveWholeBook) Step(0);
        Step(book == LeaveWholeBook ? Skip : book);
        if (s.Phase == RunPhase.Event) Step(0);
        Assert.Equal(RunPhase.Map, s.Phase);
        if (earlierFight)
        {
            Step(0);
            LastStrike(s);
            Step(0, 0);
            Assert.True(s.RewardGold > 0);
            Step(1); // card before gold, so the earlier screen is still occupied
            Assert.Equal(RunPhase.CardReward, s.Phase);
            Step(Skip);
            Assert.Equal(RunPhase.RelicReward, s.Phase);
            Step(0);
            Step(Skip);
            Assert.Equal(RunPhase.Map, s.Phase);
        }
        Step(0);
        Assert.Equal(RunPhase.Rest, s.Phase);
        Step(Skip);
        Assert.Equal(RunPhase.Map, s.Phase);
        Step(0);
        Assert.Equal(boss ? K.NodeBoss : K.NodeNormal, s.CurrentNodeType);
        Assert.Equal(RunPhase.Combat, s.Phase);
        if (twice)
        {
            Assert.False(s.SecondBossStarted);
            LastStrike(s);
            Step(0, 0);
            Assert.True(s.SecondBossStarted);
            Assert.Equal(RunPhase.Combat, s.Phase);
            Assert.Equal(s.SecondBossEncounterId, s.ActiveCombat!.EncounterId);
        }
        LastStrike(s);
        return game;
    }

    [Theory]
    [InlineData(14, 0, false, 0, LeaveWholeBook, Skip, false)]
    [InlineData(14, 0, true, 0, LeaveWholeBook, 0, false)]
    [InlineData(14, 1, true, 0, LeaveWholeBook, Skip, false)]
    [InlineData(14, 2, true, 0, LeaveWholeBook, 0, false)]
    [InlineData(14, 2, true, 10, LeaveWholeBook, Skip, false)]
    [InlineData(14, 0, true, 0, LeaveWholeBook, Skip, true)]
    [InlineData(14, 1, true, 0, Skip, 0, false)]
    [InlineData(14, 2, true, 0, 0, Skip, false)]
    [InlineData(13, 0, false, 0, LeaveWholeBook, Skip, false)]
    [InlineData(13, 2, true, 0, 0, Skip, false)]
    public void H05_BrainLeechLastCombatCardReturnsToTheFightAndCanFinishTheRun(
        int revision, int act, bool boss, int ascension, int book, int pick, bool earlierFight)
    {
        using var scope = Rules(revision, ascension);
        Session Start() => AfterBookLastStrike(act, boss, book, earlierFight, ascension == 10);
        var game = Start();
        var s = game.Engine.State;
        int floor = s.Floor;
        game.Apply(0, 0);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.True(s.RewardGold > 0);
        Assert.Equal(0, s.RewardPotion);
        Assert.True(s.RewardCardPending);
        int paid = s.Gold + s.RewardGold, count = s.Deck.Count;
        game.Apply(0, -1);
        Assert.Equal(paid, s.Gold);
        game.Apply(0, -1);
        Assert.Equal(RunPhase.CardReward, s.Phase);
        Replay(game, Start);
        game.Apply(pick, -1);
        Assert.False(s.EventAwaitingProceed);
        CleanRewards(s);
        if (revision == 13 && book == LeaveWholeBook)
        {
            // Old histories proceed with 0 from this detour, not 3 from loot.
            Assert.Equal(RunPhase.Event, s.Phase);
            Assert.Equal(K.EventResultPending, s.EventId);
            game.Apply(0, -1);
        }
        else
        {
            Assert.Equal(RunPhase.RelicReward, s.Phase);
            Assert.Equal(new[] { Skip }, Actions(game));
            game.Apply(Skip, -1);
        }
        Assert.Equal(0, s.EventId);
        Assert.Equal(floor, s.Floor);
        Assert.Equal(paid, s.Gold);
        Assert.Equal(count + (pick == 0 ? 1 : 0), s.Deck.Count);
        if (boss && act == 2)
        {
            Assert.Equal(RunPhase.Complete, s.Phase);
            Assert.True(s.LastPlayerWon);
            Assert.Equal("victory", s.Continuity!.Outcome);
            Assert.Equal(new[] { 1, 2, 3, 4, 5 }, s.Continuity.Milestones);
            Assert.Empty(Actions(game));
        }
        else
        {
            Assert.Equal(RunPhase.Map, s.Phase);
            Assert.Equal(act + (boss ? 1 : 0), s.CurrentActIndex);
            Assert.Equal(boss, s.AwaitingActStartNode);
            Assert.Equal(new[] { 0 }, Actions(game));
            Assert.Equal(boss ? K.NodeAncient : K.NodeRest, s.MapNodeTypes[0]);
            game.Apply(0, -1);
            Assert.Equal(boss ? RunPhase.Ancient : RunPhase.Rest, s.Phase);
        }
        Replay(game, Start);
    }
}
