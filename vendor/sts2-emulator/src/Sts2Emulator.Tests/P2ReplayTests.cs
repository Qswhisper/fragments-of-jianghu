using System.Collections;
using System.Reflection;
using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P2ReplayTests
{
    const string Seed = "BR8000020";
    static readonly Move[] Opening = [new(1), new(0), new(1), new(1, 0)];
    const BindingFlags Hidden = BindingFlags.NonPublic | BindingFlags.Instance;
    static object Field(object owner, string name) => owner.GetType().GetField(name, Hidden)!.GetValue(owner)!;
    static JsonObject View(Session session) => JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!.AsObject();
    static JsonObject Post(RunApi api, string path, object request)
    {
        var reply = api.Handle("POST", path, JsonSerializer.Serialize(request, RunApi.Json));
        Assert.True(reply.Status == 200, reply.Json);
        return JsonNode.Parse(reply.Json)!.AsObject();
    }
    static Session NewGame(string rules)
    {
        var session = new Session("ironclad", Seed, rules);
        session.Engine.Reset(Seed);
        JourneyContinuityRules.Inherit(session.Engine.State, null);
        return session;
    }
    static void SameView(JsonObject live, JsonObject resumed)
    {
        live.Remove("id");
        resumed.Remove("id");
        Assert.True(JsonNode.DeepEquals(live, resumed), "Replay diverged from individual actions");
    }

    [Theory]
    [InlineData(12)]
    [InlineData(13)]
    [InlineData(14)]
    public void RestoringIncludesTheFinalAttackAndKeepsTheNextTurnAndActors(int revision)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision));
        var rules = $"kgame-wuxia-0.107.1-r{revision}";
        var live = NewGame(rules);
        foreach (var move in Opening) live.Apply(move.Action, move.Target);
        var api = new RunApi();
        var restored = Post(api, "run", new StartRequest("ironclad", Seed, Opening, rules));
        var id = restored["id"]!.GetValue<string>();
        Assert.NotEmpty(restored["trace"]!.AsArray());
        SameView(View(live), restored);
        int endTurn = live.Engine.State.ActiveCombat!.Hand.Count;
        live.Apply(endTurn, -1);
        SameView(View(live), Post(api, "step", new StepRequest(id, Opening.Length, endTurn)));
        var sessions = (Dictionary<string, Session>)Field(api, "sessions");
        var loaded = sessions[id];
        Assert.Equal(loaded.Engine.State.ActiveCombat!.Enemies.Count, ((ICollection)Field(loaded, "actors")).Count);
        Assert.Equal(Field(live, "nextActor"), Field(loaded, "nextActor"));
    }

    [Fact]
    public void HistoricalMovesDropFramesAndRollbackRestoresRealEnemyIdentities()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 12));
        var live = NewGame(WuxiaRules.TwelfthVersion);
        var replay = NewGame(WuxiaRules.TwelfthVersion);
        var history = typeof(Session).GetMethod("ApplyHistory", Hidden)!.CreateDelegate<Action<int,int>>(replay);
        foreach (var move in Opening[..3]) {
            live.Apply(move.Action, move.Target);
            history(move.Action, move.Target);
        }
        var prior = replay.Engine;
        // This fixture reaches the real backup and fails inside the start-frame
        // observer, after target selection. The bad card is removed only from
        // the restored clone before retrying the exact same valid strike.
        prior.State.ActiveCombat!.ExhaustPile.Add(new(int.MaxValue, false));
        Assert.Throws<ArgumentException>(() => replay.Apply(1, 0));
        Assert.NotSame(prior, replay.Engine);
        Assert.Equal(3, replay.Revision);
        Assert.Null(CombatEngine.ReferenceObserver);
        var restored = replay.Engine.State.ActiveCombat!;
        Assert.Equal(int.MaxValue, restored.ExhaustPile.Last().DefId);
        restored.ExhaustPile.RemoveAt(restored.ExhaustPile.Count - 1);
        live.Apply(1, 0);
        history(1, 0);
        var expected = View(live);
        Assert.NotEmpty(expected["trace"]!.AsArray());
        expected["trace"] = new JsonArray();
        SameView(expected, View(replay));
        live.Apply(restored.Hand.Count, -1);
        replay.Apply(restored.Hand.Count, -1);
        SameView(View(live), View(replay));
    }

    [Fact]
    public void AnIncompleteBookNeverRegistersAPlayableSession()
    {
        var api = new RunApi();
        var request = new StartRequest("ironclad", Seed, Opening, WuxiaRules.TwelfthVersion);
        var book = Post(api, "read-delivery", request);
        Assert.False(book["delivered"]!.GetValue<bool>());
        Assert.False(book.ContainsKey("view"));
        Assert.Empty((IDictionary)Field(api, "sessions"));
    }

    [Theory]
    [InlineData("null", 200)]
    [InlineData("{\"attempt\":2,\"history\":null}", 200)]
    [InlineData("{\"Attempt\":2,\"History\":[]}", 200)]
    [InlineData("[]", 400)]
    [InlineData("{\"attempt\":\"2\"}", 400)]
    [InlineData("{\"history\":[null]}", 400)]
    [InlineData("{\"history\":[{}]}", 400)]
    [InlineData("{\"generation\":-1}", 400)]
    public void OnlyWellFormedLegacyOrCurrentCarryCanReachReplay(string carry, int expected)
    {
        string body = $$"""{"character":"silent","seed":"CARRY2","rules":"{{WuxiaRules.Version}}","continuity":{{carry}}}""";
        Assert.Equal(expected, new RunApi().Handle("POST", "run", body).Status);
    }
}
