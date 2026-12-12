using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Rng;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public class RunSpoilsMapTests
{
    private static Session Start(string rules = WuxiaRules.Version)
    {
        var session = new Session("ironclad", "SPOILS21", rules);
        session.Engine.Reset(session.Seed);
        return session;
    }

    private static void TakeMap(Session session)
    {
        RunNonCombatEffects.BeginEvent(session.Engine.State, RunConstants.EventTheLegendsWereTrue);
        session.Apply(0, -1);
    }

    private static JsonElement View(Session session) => JsonSerializer.SerializeToElement(session.View(), RunApi.Json);
    private static JsonElement[] Marks(Session session) => View(session).GetProperty("map").EnumerateArray()
        .Where(n => n.TryGetProperty("spoilsMark", out var mark) && mark.GetBoolean()).ToArray();

    // A labelled cursor precondition, not an authored payout. Refresh and Apply use the
    // real connected edge, real room dispatch and real combat snapshot.
    private static void Enter(Session session, int col, int row)
    {
        var state = session.Engine.State;
        state.Phase = RunPhase.Map; state.AwaitingActStartNode = false;
        state.CurrentMapCoord = state.MapNodes[(col, row)].Parents.First();
        RunMapGenerator.RefreshMapOptions(state);
        int action = Array.FindIndex(state.MapOptionCoords, coord => coord == (col, row));
        Assert.True(action >= 0);
        session.Apply(action, -1);
    }

    [Fact]
    public void R10NextActHasExactlyOneMarkAndEntryPaysAndConsumesQuest()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start(); TakeMap(session);
        Assert.Empty(Marks(session));
        Assert.True(session.Engine.EnterNextAct());
        var mark = Assert.Single(Marks(session));
        int x = mark.GetProperty("x").GetInt32(), y = mark.GetProperty("y").GetInt32();
        Assert.True(y > 1);
        Assert.DoesNotContain(mark.GetProperty("type").GetInt32(), new[] { RunConstants.NodeAncient, RunConstants.NodeBoss });
        int before = View(session).GetProperty("gold").GetInt32();
        Enter(session, x, y);
        Assert.Equal(before + 600, View(session).GetProperty("gold").GetInt32());
        Assert.DoesNotContain(session.Engine.State.Deck, c => c.DefId == RunConstants.SpoilsMapCard);
        Assert.Empty(Marks(session));
        SpoilsMapRules.AfterRoomEntered(session.Engine.State);
        Assert.Equal(before + 600, View(session).GetProperty("gold").GetInt32());
    }

    [Theory]
    [InlineData(0)] [InlineData(1)] [InlineData(8)] [InlineData(9)]
    public void PriorRulesHaveNoQuestStateNoViewFieldAndNoPayout(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var session = Start(revision == 0 ? WuxiaRules.LegacyVersion : $"kgame-wuxia-0.107.1-r{revision}");
        TakeMap(session); Assert.True(session.Engine.EnterNextAct());
        Assert.Empty(session.Engine.State.SpoilsMaps);
        Assert.All(View(session).GetProperty("map").EnumerateArray(), n => Assert.False(n.TryGetProperty("spoilsMark", out _)));
        int gold = session.Engine.State.Gold;
        var node = session.Engine.State.MapNodes.Values.First(n => n.Row > 1 && n.NodeType == RunConstants.NodeNormal);
        Enter(session, node.Col, node.Row);
        Assert.Equal(gold, View(session).GetProperty("gold").GetInt32());
        Assert.Single(session.Engine.State.Deck.Where(c => c.DefId == RunConstants.SpoilsMapCard));
    }

    [Fact]
    public void LastActMapHasNoNextActToMarkOrPay()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start();
        Assert.True(session.Engine.EnterNextAct()); Assert.True(session.Engine.EnterNextAct());
        TakeMap(session); Assert.False(session.Engine.EnterNextAct());
        Assert.Empty(Marks(session)); Assert.Empty(session.Engine.State.SpoilsMaps);
        Assert.Single(session.Engine.State.Deck.Where(c => c.DefId == RunConstants.SpoilsMapCard));
    }

    [Fact]
    public void EctoplasmBlocksGoldButQuestCompletes()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start(); TakeMap(session); session.Engine.State.Relics.Add(new(RelicEffects.Ectoplasm));
        Assert.True(session.Engine.EnterNextAct()); var mark = Assert.Single(Marks(session));
        int before = session.Engine.State.Gold;
        Enter(session, mark.GetProperty("x").GetInt32(), mark.GetProperty("y").GetInt32());
        Assert.Equal(before, View(session).GetProperty("gold").GetInt32());
        Assert.Empty(Marks(session)); Assert.DoesNotContain(session.Engine.State.Deck, c => c.DefId == RunConstants.SpoilsMapCard);
    }

    [Fact]
    public void GoldModifierAndAfterGoldGainedUseTheExistingChokepoint()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start(); TakeMap(session);
        int hat = RelicEffects.BowlerHat;
        session.Engine.State.Relics.Add(new(hat));
        session.Engine.State.Relics.Add(new(RelicEffects.DragonFruit));
        int maxHp = session.Engine.State.PlayerMaxHp;
        Assert.True(session.Engine.EnterNextAct()); var mark = Assert.Single(Marks(session));
        int before = session.Engine.State.Gold;
        Enter(session, mark.GetProperty("x").GetInt32(), mark.GetProperty("y").GetInt32());
        Assert.Equal(before + 750, View(session).GetProperty("gold").GetInt32());
        Assert.Equal(maxHp + 1, session.Engine.State.PlayerMaxHp);
    }

    [Fact]
    public void MultipleMapsMarkDistinctSitesAndEachConsumesExactlyOneCard()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start(); TakeMap(session); TakeMap(session);
        Assert.True(session.Engine.EnterNextAct()); var marks = Marks(session);
        Assert.Equal(2, marks.Length);
        Assert.Equal(2, marks.Select(m => (m.GetProperty("x").GetInt32(), m.GetProperty("y").GetInt32())).Distinct().Count());
        int before = session.Engine.State.Gold;
        for (int i = 0; i < marks.Length; i++)
        {
            Enter(session, marks[i].GetProperty("x").GetInt32(), marks[i].GetProperty("y").GetInt32());
            Assert.Equal(before + (i + 1) * 600, View(session).GetProperty("gold").GetInt32());
            Assert.Equal(1 - i, session.Engine.State.Deck.Count(c => c.DefId == RunConstants.SpoilsMapCard));
        }
        Assert.Empty(Marks(session));
    }

    [Fact]
    public void MissedMarkDoesNotMigrateAndNewMapStillMarksOnlyItsNextAct()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start(); TakeMap(session); Assert.True(session.Engine.EnterNextAct());
        Assert.Single(Marks(session)); TakeMap(session); Assert.True(session.Engine.EnterNextAct());
        Assert.Single(Marks(session));
        var mark = Marks(session)[0]; Enter(session, mark.GetProperty("x").GetInt32(), mark.GetProperty("y").GetInt32());
        Assert.Single(session.Engine.State.Deck.Where(c => c.DefId == RunConstants.SpoilsMapCard));
        Assert.Empty(Marks(session));
    }

    [Fact]
    public void SameSeedAndActionsRegenerateSameMarkWithoutMovingExistingStreams()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var left = Start(); TakeMap(left);
        var before = left.Engine.State.Clone();
        Assert.True(left.Engine.EnterNextAct());
        // Compare the existing streams against the exact old map-generation path.
        Assert.True(RunMapGenerator.AdvanceToNextAct(before));
        foreach (var prop in typeof(RunRngSet).GetProperties().Where(p => p.PropertyType == typeof(GameRng)))
        {
            var a = (GameRng)prop.GetValue(before.Rng)!;
            var b = (GameRng)prop.GetValue(left.Engine.State.Rng)!;
            Assert.Equal(a.CallCount, b.CallCount); Assert.Equal(a.Clone().NextInt(), b.Clone().NextInt());
        }
        var right = Start(); TakeMap(right); Assert.True(right.Engine.EnterNextAct());
        Assert.Equal(Marks(left).Select(m => m.GetRawText()), Marks(right).Select(m => m.GetRawText()));
        var clone = left.Engine.Clone();
        Assert.Equal(left.Engine.State.SpoilsMaps, clone.State.SpoilsMaps);
        clone.State.SpoilsMaps.Clear(); Assert.Single(left.Engine.State.SpoilsMaps);
        SpoilsMapRules.AfterMapGenerated(left.Engine.State); Assert.Single(Marks(left));
    }

    [Theory]
    [InlineData(9)] [InlineData(10)]
    public void GoldenCompassReplacesCurrentActMarksOnlyUnderR10(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        Session Redraw()
        {
            var session = Start($"kgame-wuxia-0.107.1-r{revision}");
            TakeMap(session); Assert.True(session.Engine.EnterNextAct());
            session.Engine.State.Relics.Add(new(RunConstants.RelicGoldenCompass));
            RunNonCombatEffects.ApplyRelicPickup(session.Engine.State, RunConstants.RelicGoldenCompass);
            return session;
        }
        var left = Redraw(); var right = Redraw();
        if (revision == 9)
        {
            Assert.Empty(left.Engine.State.SpoilsMaps); Assert.Empty(Marks(left));
            return;
        }
        var mark = Assert.Single(Marks(left));
        Assert.Equal(Marks(left).Select(m => m.GetRawText()), Marks(right).Select(m => m.GetRawText()));
        var quest = Assert.Single(left.Engine.State.SpoilsMaps);
        Assert.Equal(left.Engine.State.CurrentActIndex, quest.ActIndex);
        Assert.Equal((quest.Col, quest.Row), (mark.GetProperty("x").GetInt32(), mark.GetProperty("y").GetInt32()));
        int gold = left.Engine.State.Gold;
        Enter(left, quest.Col, quest.Row);
        Assert.Equal(gold + 600, View(left).GetProperty("gold").GetInt32());
        Assert.Empty(Marks(left));
    }

    [Theory]
    [InlineData(9)] [InlineData(10)]
    public void RemovingOnlyMapWithdrawsItsMarkAndCannotPay(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var session = Start($"kgame-wuxia-0.107.1-r{revision}");
        TakeMap(session); Assert.True(session.Engine.EnterNextAct());
        var state = session.Engine.State;
        var node = revision == 10 ? state.MapNodes[(state.SpoilsMaps[0].Col, state.SpoilsMaps[0].Row)]
            : state.MapNodes.Values.First(n => n.Row > 1 && n.NodeType == RunConstants.NodeNormal);
        state.Deck.RemoveAll(c => c.DefId == RunConstants.SpoilsMapCard);
        Assert.Empty(Marks(session));
        int gold = state.Gold;
        Enter(session, node.Col, node.Row);
        Assert.Equal(gold, View(session).GetProperty("gold").GetInt32());
    }

    [Fact]
    public void RemovingOneOfTwoMapsKeepsFirstMarkAndPaysOnlyThatSite()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start(); TakeMap(session); TakeMap(session);
        Assert.True(session.Engine.EnterNextAct());
        var state = session.Engine.State; var first = state.SpoilsMaps[0]; var second = state.SpoilsMaps[1];
        state.Deck.RemoveAt(state.Deck.FindIndex(c => c.DefId == RunConstants.SpoilsMapCard));
        var mark = Assert.Single(Marks(session));
        Assert.Equal((first.Col, first.Row), (mark.GetProperty("x").GetInt32(), mark.GetProperty("y").GetInt32()));
        int gold = state.Gold;
        Enter(session, second.Col, second.Row);
        Assert.Equal(gold, View(session).GetProperty("gold").GetInt32());
        Assert.Single(Marks(session));
        Enter(session, first.Col, first.Row);
        Assert.Equal(gold + 600, View(session).GetProperty("gold").GetInt32());
        Assert.Empty(Marks(session));
        Assert.DoesNotContain(state.Deck, c => c.DefId == RunConstants.SpoilsMapCard);
    }

    [Fact]
    public void NewMarksReserveEvenInactiveMarkedSites()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 10));
        var session = Start(); TakeMap(session); TakeMap(session);
        Assert.True(session.Engine.EnterNextAct());
        var state = session.Engine.State;
        state.Deck.RemoveAll(c => c.DefId == RunConstants.SpoilsMapCard);
        state.SpoilsMaps.Add(new(state.CurrentActIndex));
        SpoilsMapRules.AfterMapGenerated(state);
        Assert.Equal(3, state.SpoilsMaps.Select(q => (q.Col, q.Row)).Distinct().Count());
        Assert.All(state.SpoilsMaps, q => Assert.True(q.Row > 1));
        Assert.Empty(Marks(session));
    }

    [Theory]
    [InlineData(9)] [InlineData(10)]
    public void LegendsEventStillAllowedInSecondActButNotFinalActUnderR10(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var session = Start($"kgame-wuxia-0.107.1-r{revision}");
        Assert.True(session.Engine.EnterNextAct());
        Assert.True(RunNonCombatEffects.IsEventAllowedForRun(session.Engine.State, RunConstants.EventTheLegendsWereTrue));
        Assert.True(session.Engine.EnterNextAct());
        Assert.Equal(revision == 9, RunNonCombatEffects.IsEventAllowedForRun(session.Engine.State, RunConstants.EventTheLegendsWereTrue));
    }

    [Theory]
    [InlineData(WuxiaRules.NinthVersion)] [InlineData(WuxiaRules.Version)]
    public void ApiAcceptsBothCurrentAndR9Saves(string rules)
    {
        var reply = new RunApi().Handle("POST", "run", JsonSerializer.Serialize(new StartRequest("ironclad", "SPOILS21", Rules: rules), RunApi.Json));
        Assert.Equal(200, reply.Status);
        Assert.Equal(rules, JsonDocument.Parse(reply.Json).RootElement.GetProperty("rules").GetString());
    }
}
