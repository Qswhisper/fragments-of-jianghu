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
    private const int Heal = K.RestHealAction;
    private const int Upgrade = K.RestUpgradeAction;
    private const int Tent = RelicEffects.MiniatureTent;
    private const int Catcher = RelicEffects.DreamCatcher;
    private const int Mailbox = RelicEffects.TinyMailbox;

    private static Session RestRoute(params int[] relics)
    {
        var game = Route(K.NodeRest, K.NodeRelic, K.NodeRest);
        var s = game.Engine.State;
        s.PlayerHp = 31;
        s.Floor = 8;
        foreach (int relic in relics) s.Relics.Add(new(relic));
        return game;
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(false, true)]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public void A08_TentCommitsEachChoiceOnceInEitherOrderIncludingTheUpgradeSelector(bool healFirst, bool catcher)
    {
        using var scope = Rules();
        Session Start() => catcher ? RestRoute(Tent, Catcher) : RestRoute(Tent);
        var game = Start();
        game.Apply(0, -1);
        foreach (int action in healFirst ? new[] { Heal, Upgrade } : new[] { Upgrade, Heal })
        {
            game.Apply(action, -1);
            if (action == Upgrade)
            {
                Assert.Equal(RunPhase.TransformSelect, game.Engine.State.Phase);
                game = Replay(game, Start);
                Assert.True(game.Engine.State.PendingRestUpgrade);
                game.Apply(0, -1);
                Assert.True(game.Engine.State.Deck[0].Upgraded);
            }
            else if (catcher)
            {
                game = Replay(game, Start);
                Assert.Equal(RunPhase.CardReward, game.Engine.State.Phase);
                game.Apply(Skip, -1);
            }
            game = Replay(game, Start);
            Assert.Equal(RunPhase.Rest, game.Engine.State.Phase);
            Assert.False(game.Engine.State.RestResultPending);
            Rejected(game, action);
        }
        var s = game.Engine.State;
        Assert.Equal(55, s.PlayerHp);
        Assert.Single(s.Deck, c => c.Upgraded);
        Assert.Equal(new[] { Skip }, Actions(game));
        game.Apply(Skip, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.Equal(0, s.RestOptionsTaken);
        CleanRewards(s);
    }

    [Theory]
    [InlineData(Heal)]
    [InlineData(Upgrade)]
    public void A08_OrdinaryRestOnlyOffersProceedAfterOneCommittedOption(int action)
    {
        using var scope = Rules();
        static Session Start() => RestRoute();
        var game = Start();
        game.Apply(0, -1);
        game.Apply(action, -1);
        if (action == Upgrade) game.Apply(1, -1);
        game = Replay(game, Start);
        var s = game.Engine.State;
        Assert.True(s.RestResultPending);
        Assert.Equal(new[] { Skip }, Actions(game));
        Rejected(game, Upgrade);
        Rejected(game, Heal);
        Assert.Equal(action == Heal ? 55 : 31, s.PlayerHp);
        Assert.Equal(action == Upgrade, s.Deck[1].Upgraded);
        game.Apply(Skip, -1);
        Assert.False(s.RestResultPending);
        Assert.Equal(0, s.RestOptionsTaken);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void A08_LiftAndCookShareTheSameTentVisitAndCookCanResumeMidSelection(bool cookFirst)
    {
        using var scope = Rules();
        static Session Start() => RestRoute(Tent, RelicEffects.Girya, K.RelicMeatCleaver);
        var game = Start();
        game.Apply(0, -1);
        int before = game.Engine.State.Deck.Count;
        if (!cookFirst) game.Apply(K.RestLiftAction, -1);
        game.Apply(K.RestCookAction, -1);
        game.Apply(0, -1);
        game = Replay(game, Start);
        var s = game.Engine.State;
        Assert.Equal(1, s.PendingSelectionCount);
        game.Apply(0, -1);
        if (cookFirst) game.Apply(K.RestLiftAction, -1);
        Assert.Equal(before - 2, s.Deck.Count);
        Assert.Equal(89, s.PlayerMaxHp);
        Assert.Equal(1, s.Relics.Single(r => r.DefId == RelicEffects.Girya).Counter);
        Rejected(game, K.RestCookAction);
        Rejected(game, K.RestLiftAction);
        Assert.Equal(new[] { Heal, Upgrade, Skip }, Actions(game));
        game.Apply(Skip, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
    }

    [Theory]
    [InlineData(false, false, false)]
    [InlineData(false, true, false)]
    [InlineData(false, true, true)]
    [InlineData(true, false, false)]
    [InlineData(true, true, false)]
    [InlineData(true, true, true)]
    public void A09_BothRestsRemainPlayableOnTheNinthAndEleventhFloors(bool tent, bool catcher, bool take)
    {
        using var scope = Rules();
        Session Start()
        {
            var items = new List<int>();
            if (tent) items.Add(Tent);
            if (catcher) items.Add(Catcher);
            return RestRoute(items.ToArray());
        }
        var game = Start();
        for (int visit = 0; visit < 2; visit++)
        {
            game.Apply(0, -1);
            game = Replay(game, Start);
            var s = game.Engine.State;
            Assert.Equal(RunPhase.Rest, s.Phase);
            Assert.Equal(9 + visit * 2, s.Floor);
            Assert.Equal(0, s.RestOptionsTaken);
            Assert.False(s.RestResultPending);
            Assert.False(s.RestRewardsPending);
            game.Apply(Heal, -1);
            if (catcher)
            {
                Assert.Equal(RunPhase.CardReward, s.Phase);
                Assert.True(s.RestRewardsPending);
                Assert.True(game.Engine.Clone().State.RestRewardsPending);
                game = Replay(game, Start);
                s = game.Engine.State;
                game.Apply(take ? 1 : Skip, -1);
            }
            Assert.Equal(55 + visit * 24, s.PlayerHp);
            Assert.Equal(10 + (take ? visit + 1 : 0), s.Deck.Count);
            Assert.Equal(RunPhase.Rest, s.Phase);
            Assert.Equal(!tent, s.RestResultPending);
            Assert.False(s.RestRewardsPending);
            Assert.Equal(tent, Actions(game).Contains(Upgrade));
            Rejected(game, Heal);
            game.Apply(Skip, -1);
            Assert.Equal(RunPhase.Map, s.Phase);
            Assert.Equal(0, s.RestOptionsTaken);
            CleanRewards(s);
            if (visit == 0)
            {
                game.Apply(0, -1);
                Assert.Equal(RunPhase.Treasure, s.Phase);
                game.Apply(Skip, -1);
            }
        }
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(false, true)]
    [InlineData(true, false)]
    [InlineData(true, true)]
    public void A09_PotionQueueAndDraftArePartOfTheSameHeal(bool takeCardFirst, bool abandon)
    {
        using var scope = Rules();
        static Session Start() => RestRoute(Tent, Catcher, Mailbox);
        var game = Start();
        game.Apply(0, -1);
        game.Apply(Heal, -1);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.NotEqual(0, s.RewardPotion);
        Assert.Single(s.PendingPotionRewards);
        Assert.True(s.RewardCardPending);
        if (takeCardFirst)
        {
            game.Apply(1, -1);
            game.Apply(0, -1);
        }
        else game.Apply(0, -1);
        game = Replay(game, Start);
        s = game.Engine.State;
        Assert.True(s.RestRewardsPending);
        if (abandon) game.Apply(Skip, -1);
        else
        {
            game.Apply(0, -1);
            game.Apply(0, -1);
            if (!takeCardFirst) game.Apply(0, -1);
        }
        Assert.Equal(RunPhase.Rest, s.Phase);
        Assert.Equal(55, s.PlayerHp);
        Assert.Equal(abandon && !takeCardFirst ? 10 : 11, s.Deck.Count);
        int received = abandon ? takeCardFirst ? 0 : 1 : 2;
        Assert.Equal(received, s.UsablePotionSlots().Count(p => p != 0));
        Assert.Equal(new[] { Upgrade, Skip }, Actions(game));
        CleanRewards(s);
        game.Apply(Upgrade, -1);
        game.Apply(0, -1);
        Assert.Equal(new[] { Skip }, Actions(game));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(Skip)]
    public void A09_DreamCatcherDuringAnEventReturnsToItsCompulsoryFight(int answer)
    {
        using var scope = Rules();
        static Session Start()
        {
            var game = AtEvent(K.EventDenseVegetation);
            game.Engine.State.Relics.Add(new(Catcher));
            game.Engine.State.Relics.Add(new(Tent));
            return game;
        }
        var game = Start();
        game.Apply(1, -1);
        Assert.Equal(RunPhase.CardReward, game.Engine.State.Phase);
        game = Replay(game, Start);
        game.Apply(answer, -1);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.Event, s.Phase);
        Assert.Equal(new[] { 0 }, Actions(game));
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Combat, s.Phase);
        Assert.Equal(K.DenseVegetationEncounterId, game.Engine.ActiveEncounterId);
        Assert.False(s.RestRewardsPending);
        Assert.Equal(0, s.RestOptionsTaken);
    }

    [Fact]
    public void A09_R13StillCarriesTheOriginalRestFlagAndEndsTheTentAfterAnUpgrade()
    {
        using var scope = Rules(13);
        var game = RestRoute(Catcher);
        var s = game.Engine.State;
        game.Apply(0, -1);
        game.Apply(Heal, -1);
        game.Apply(Skip, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.True(s.RestResultPending);
        game.Apply(0, -1);
        game.Apply(Skip, -1);
        game.Apply(0, -1);
        game.Apply(Heal, -1);
        Assert.Equal(55, s.PlayerHp);
        Assert.Equal(RunPhase.Map, s.Phase);
        game = RestRoute(Tent);
        game.Apply(0, -1);
        game.Apply(Upgrade, -1);
        game.Apply(0, -1);
        Assert.True(game.Engine.State.RestResultPending);
    }

    [Theory]
    [InlineData(13, false, false)]
    [InlineData(14, false, false)]
    [InlineData(14, true, false)]
    [InlineData(14, false, true)]
    public void A12_RearrangeOrAbandonAFullBeltWithoutLosingOrDuplicatingTheReward(
        int revision, bool sozu, bool abandon)
    {
        using var scope = Rules(revision);
        Session Start()
        {
            var game = NewGame();
            var s = game.Engine.State;
            if (sozu) s.Relics.Add(new(RelicEffects.Sozu));
            s.PotionSlots = [2, 3, 4, 0, 0, 0];
            s.Phase = RunPhase.RelicReward;
            s.RewardGold = 17;
            s.RewardPotion = 23;
            return game;
        }
        var game = Start();
        Rejected(game, 1);
        Assert.Equal(23, game.Engine.State.RewardPotion);
        Assert.Equal(new[] { 2, 3, 4 }, game.Engine.State.UsablePotionSlots());
        if (!abandon) game.Apply(1001, -1);
        game = Replay(game, Start);
        var s = game.Engine.State;
        Assert.Equal(23, s.RewardPotion);
        if (sozu) Rejected(game, 1);
        else if (!abandon) game.Apply(1, -1);
        game.Apply(0, -1);
        Assert.Equal(116, s.Gold);
        game.Apply(Skip, -1);
        Assert.Equal(new[] { 2, abandon ? 3 : sozu ? 0 : 23, 4 }, s.UsablePotionSlots());
        CleanRewards(s);
    }
}
