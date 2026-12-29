using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;
using RC = Sts2Emulator.Core.Run.RunConstants;

namespace Sts2Emulator.Tests;

public sealed class KGameNormalEncounterTests
{
    // The three-act BR8000047 trace enters act two after 7 normals and 1 elite,
    // and act three after 11 normals and 2 elites. Keep the real generated tables.
    [Fact]
    public void ANewRunOnTheSameEngineDoesNotInheritAnyEncounterCursor()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = Opening(3);
        game.Reset("BR8000047");
        Assert.Equal(0, game.State.NormalEncountersVisited);
        Assert.Equal(0, game.State.EliteEncountersVisited);
        var first = Offer(game, RC.NodeNormal);
        Assert.Equal(game.State.NormalEncounterSequence[0], game.State.MapChoices[first]);
    }

    static RunEngine Opening(int act)
    {
        var engine = new RunEngine();
        engine.Reset("BR8000047");
        var s = engine.State;
        s.Relics.Clear();
        for (int i = 2; i <= act; ++i)
        {
            s.NormalEncountersVisited = i == 2 ? 7 : 11;
            s.EliteEncountersVisited = i - 1;
            Assert.True(engine.EnterNextAct());
            Assert.True(s.AwaitingActStartNode);
        }
        return engine;
    }

    // Reuse the first reachable coordinate to isolate room dispatch from fight
    // outcomes. Every selection goes through RefreshMapOptions and RunEngine.Step.
    static int Offer(RunEngine engine, int kind)
    {
        var s = engine.State;
        s.Phase = RunPhase.Map;
        s.ActiveCombat = null;
        s.ActiveCombatRng = null;
        s.AwaitingActStartNode = false;
        s.CurrentMapCoord = (RC.MapStartCol, 0);
        var coord = s.MapNodes[s.CurrentMapCoord].Children.First();
        s.MapNodes[coord].NodeType = kind;
        RunMapGenerator.RefreshMapOptions(s);
        int action = Array.FindIndex(s.MapOptionCoords, p => p.HasValue && p.Value == coord);
        Assert.True(action >= 0);
        return action;
    }

    static int Enter(RunEngine engine, int action)
    {
        Assert.Equal(0, engine.Step(action, -1, out _, out _, out _));
        Assert.Equal(RunPhase.Combat, engine.State.Phase);
        return engine.State.ActiveCombat!.EncounterId;
    }

    [Theory]
    [InlineData(12, 2, 32, 36, 40)]
    [InlineData(13, 2, 4, 33, 39)]
    [InlineData(12, 3, 46, 44, 47)]
    [InlineData(13, 3, 47, 43, 50)]
    public void NormalAndQuestionShareOneCursorWithoutResettingLifetimeTotals(
        int revision, int act, int first, int second, int third)
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", revision));
        var original = Opening(act);
        var engine = original.Clone();
        var s = engine.State;
        int normals = act == 2 ? 7 : 11, elites = act - 1;
        int[] table = s.NormalEncounterSequence.ToArray();
        int[] opening = [first, second, third];
        Assert.Equal(act == 2 ? 4 : 47, table[0]);
        for (int i = 0; i <= table.Length; ++i)
        {
            int expected = table[((revision == 13 ? 0 : normals) + i) % table.Length];
            if (i < opening.Length) Assert.Equal(opening[i], expected);
            int action = Offer(engine, RC.NodeNormal);
            Assert.Equal(expected, s.MapChoices[action]);
            RunMapGenerator.RefreshMapOptions(s);
            Assert.Equal(expected, s.MapChoices[action]);
            int rolls = s.Rng.UnknownMapPoint.CallCount;
            bool question = i == 1 || i == table.Length;
            if (question)
            {
                action = Offer(engine, RC.NodeEvent);
                s.UnknownMapPointMonsterOdds = 1;
            }
            Assert.Equal(expected, Enter(engine, action));
            Assert.Equal(RC.NodeNormal, s.LastResolvedRoomType);
            Assert.Equal(normals + i + 1, s.NormalEncountersVisited);
            Assert.Equal(elites, s.EliteEncountersVisited);
            Assert.Equal(normals + elites + i, s.CompletedCombatRoomsBeforeCurrent);
            Assert.Equal(rolls + (question ? 1 : 0), s.Rng.UnknownMapPoint.CallCount);
        }
        Assert.Equal(table, s.NormalEncounterSequence);
        Assert.Equal(normals, original.State.NormalEncountersVisited);
        int unvisited = Offer(original, RC.NodeNormal);
        Assert.Equal(first, original.State.MapChoices[unvisited]);
    }

    [Theory]
    [InlineData(false, 3, 69)]
    [InlineData(true, 1, 64)]
    public void ElitePreviewAndPursuitKeepTheLifetimeSchedule(bool disrupt, int size, int actual)
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var e = Opening(2);
        var s = e.State;
        var memory = s.Continuity!;
        memory.Memory = "Attack";
        memory.BlockPreparation = disrupt;
        int elite = Offer(e, RC.NodeElite);
        Assert.Equal(64, s.MapChoices[elite]);
        Assert.Equal(size, JourneyContinuityRules.NextEliteSize(s));
        Assert.Equal(disrupt, memory.BlockPreparation);
        Assert.Equal(0, memory.LastElite);
        Assert.Equal(actual, Enter(e, elite));
        Assert.Equal(2, s.EliteEncountersVisited);
        Assert.Equal(7, s.NormalEncountersVisited);
        Assert.Equal(4, Enter(e, Offer(e, RC.NodeNormal)));
    }

    [Fact]
    public void EventFightLeavesTheFirstOrdinaryEncounterAvailable()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var e = Opening(2);
        var s = e.State;
        s.AwaitingActStartNode = false;
        s.Phase = RunPhase.Event;
        s.CurrentNodeType = s.LastResolvedRoomType = RC.NodeEvent;
        s.EventId = RC.EventPunchOff;
        s.EventPage = 1;
        Assert.Equal(RC.PunchOffEncounterId, Enter(e, 0));
        Assert.Equal(7, s.NormalEncountersVisited);
        Assert.Equal(1, s.EliteEncountersVisited);
        Assert.Equal(4, Enter(e, Offer(e, RC.NodeNormal)));
    }
}
