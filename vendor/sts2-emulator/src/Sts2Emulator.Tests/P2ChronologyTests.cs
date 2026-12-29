using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
using J = Sts2Emulator.Core.Run.JourneyContinuityRules;
using K = Sts2Emulator.Core.Run.RunConstants;

namespace Sts2Emulator.Tests;

public sealed class P2ChronologyTests
{
    private static RunEngine Enter(int act, int row, bool compass = false)
    {
        var game = new RunEngine();
        game.Reset("BR8000047");
        int origin = 1;
        for (int i = 1; i <= act; i++)
        {
            if (i == 2 && compass) RunNonCombatEffects.ApplyRelicPickup(game.State, K.RelicGoldenCompass);
            Assert.Equal(i == 2 && compass ? 17 : 17 - i, RunMapGenerator.BossRow(game.State));
            if (i == act) break;
            origin += RunMapGenerator.BossRow(game.State) + 1;
            Assert.True(game.EnterNextAct());
        }
        var node = game.State.MapNodes.Values.First(n => n.Row == row);
        game.State.CurrentMapCoord = (node.Col, row);
        game.State.Floor = origin + row;
        return game;
    }

    private static void RememberBattle(RunState s)
    {
        var fight = new CombatState
        {
            EncounterId = 70, Turn = 6, PlayerHp = 30,
            PursuitCards = new() {{ IC.StrikeIronclad, 3 }}, PursuitLastCard = IC.StrikeIronclad,
        };
        s.Phase = RunPhase.RelicReward;
        s.LastPlayerWon = true;
        J.AfterStep(s, RunPhase.Combat, fight, K.NodeElite, s.CurrentActIndex + 1);
    }

    [Theory]
    [InlineData(14, false, 9, 43)]
    [InlineData(14, true, 9, 45)]
    [InlineData(14, true, 7, 43)]
    [InlineData(13, false, 9, 43)]
    [InlineData(12, false, 9, 43)]
    public void E09_SameFloorInDifferentRoutesKeepsRealStationWhenInheritedTwice(
        int revision, bool compass, int row, int floor)
    {
        using var p = RunProfile.Use(RunProfile.For("defect", revision));
        var game = Enter(3, row, compass);
        var state = game.State;
        Assert.Equal(floor, state.Floor);
        int rolls = state.PlayerRng.Rewards.CallCount;
        RememberBattle(state);
        var battle = Assert.Single(state.Continuity!.History);
        Assert.Equal(3, battle.Act);
        Assert.Equal(floor, battle.Floor);
        Assert.Equal(revision >= 14 ? row : (int?)null, battle.Station);
        Assert.Equal(7, battle.Turns);
        Assert.Equal(30, battle.Hp);
        Assert.Equal("Attack", battle.Memory);
        Assert.Equal(battle, Assert.Single(game.Clone().State.Continuity!.History));
        state.LastPlayerWon = false;
        state.Phase = RunPhase.Complete;
        J.AfterStep(state, RunPhase.Combat, new CombatState(), K.NodeBoss, 3);
        Assert.Equal("defeat", state.Continuity.Outcome);
        Assert.Equal(rolls, state.PlayerRng.Rewards.CallCount);
        var carry = state.Continuity.Carry();
        for (int i = 0; i < 2; i++)
        {
            var request = new StartRequest("defect", "BR8000047", Continuity: carry);
            string json = JsonSerializer.Serialize(request, RunApi.Json);
            Assert.Equal(revision >= 14, json.Contains("\"station\""));
            var restore = JsonSerializer.Deserialize<StartRequest>(json, RunApi.Json)!;
            var next = Enter(1, 0);
            J.Inherit(next.State, restore.Continuity);
            Assert.Equal(battle, Assert.Single(next.State.Continuity!.History));
            carry = next.State.Continuity.Carry();
        }
    }

    [Theory]
    [InlineData(14, 1, 0, 1, false)]
    [InlineData(14, 1, 5, 6, false)]
    [InlineData(14, 1, 16, 17, false)]
    [InlineData(14, 2, 0, 18, false)]
    [InlineData(14, 2, 15, 33, false)]
    [InlineData(14, 2, 17, 35, true)]
    [InlineData(14, 3, 0, 34, false)]
    [InlineData(14, 3, 14, 48, false)]
    [InlineData(14, 3, 14, 50, true)]
    [InlineData(13, 1, 5, 6, false)]
    [InlineData(12, 2, 9, 27, false)]
    public void E09_StoryReceiptsUseTheMapInEffectAtTheMomentOfTheDecision(
        int revision, int act, int row, int floor, bool compass)
    {
        using var p = RunProfile.Use(RunProfile.For("ironclad", revision));
        var game = Enter(act, row, compass);
        var s = game.State;
        Assert.Equal(floor, s.Floor);
        var c = s.Continuity!;
        c.StoryFloor = floor;
        J.RecordChoice(s, "root:family", K.EventThisOrThat, 0, 1);
        c.ChoiceRecorded = false;
        J.RecordChoice(s, "echo:family:watched", K.EventTeaMaster, 0, 0);
        var copy = game.Clone().State.Continuity!;
        var fact = Assert.Single(copy.Facts);
        var echo = Assert.Single(copy.Echoes);
        Assert.Equal(floor, fact.Floor);
        Assert.Equal(floor, echo.Floor);
        Assert.Equal(revision >= 14 ? row : (int?)null, fact.Station);
        Assert.Equal(revision >= 14 ? RunMapGenerator.BossRow(s) : (int?)null, fact.BossStation);
        Assert.Equal(fact.Station, echo.Station);
        Assert.Equal(fact.BossStation, echo.BossStation);
        foreach (object record in new object[] { fact, echo })
        {
            var node = JsonSerializer.SerializeToNode(record, RunApi.Json)!.AsObject();
            Assert.Equal(revision >= 14, node.ContainsKey("station"));
            Assert.Equal(revision >= 14, node.ContainsKey("bossStation"));
        }
    }

    [Fact]
    public void E09_AStaleMapOriginDoesNotInventAnActThreeStation()
    {
        using var p = RunProfile.Use(RunProfile.For("ironclad", 14));
        var s = Enter(1, 0).State;
        s.CurrentActIndex = 2;
        s.Floor = 38;
        RememberBattle(s);
        Assert.Null(Assert.Single(s.Continuity!.History).Station);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(18)]
    [InlineData(50)]
    public void E09_InvalidOptionalStationCannotEnterACarry(int station)
    {
        var battle = new PursuitBattle(0, 3, 43, 70, "", "Attack", 428, 7, 30, true, false) { Station = station };
        var request = new StartRequest("ironclad", "BR8000047", Continuity: new JourneyCarry(History: [battle]));
        var json = JsonSerializer.Serialize(request, RunApi.Json);
        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<StartRequest>(json, RunApi.Json));
    }
}
