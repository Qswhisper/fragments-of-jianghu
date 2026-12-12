using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public class FixPack14Tests
{
    const string Rules = "kgame-wuxia-0.107.1-r8";
    static JsonNode View(Session s) => JsonSerializer.SerializeToNode(s.View(), RunApi.Json)!;
    static Session Event(string character, int id)
    {
        var s = new Session(character, "P2SETUP" + id, Rules);
        s.Engine.Reset(s.Seed);
        RunNonCombatEffects.BeginEvent(s.Engine.State, id);
        return s;
    }
    [Theory]
    [InlineData(12, 1)] [InlineData(23, 1)] [InlineData(50, 1)] [InlineData(58, 1)] [InlineData(58, 2)]
    public void CompulsoryEventPagesDoNotAdvertiseSkip(int id, int page)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 8));
        var s = Event("ironclad", id); s.Engine.State.EventPage = page;
        if (id == 58) s.Engine.State.EventRandomOffer = [0, 1];
        Assert.DoesNotContain(3, View(s)["actions"]!.AsArray().Select(x => x!.GetValue<int>()));
        Assert.Contains(0, View(s)["actions"]!.AsArray().Select(x => x!.GetValue<int>()));
    }
    [Theory]
    [InlineData("ironclad")] [InlineData("silent")] [InlineData("regent")] [InlineData("defect")]
    public void EveryPhilosopherRemovalAndDoorIsUsableAndNamesItsActualPool(string character)
    {
        using var profile = RunProfile.Use(RunProfile.For(character, 8));
        for (int removed = 0; removed < 4; removed++)
        for (int door = 0; door < 3; door++)
        {
            var s = Event(character, 44);
            s.Engine.State.EventRandomOffer = Enumerable.Range(0, 4).Where(i => i != removed).ToArray();
            var offers = s.Engine.ColorfulPhilosopherOffers();
            var v = View(s);
            Assert.Equal(offers.Select(x => x.Key), v["eventInfo"]!["offerKeys"]!.AsArray().Select(x => x!.GetValue<string>()));
            Assert.Contains(door, v["actions"]!.AsArray().Select(x => x!.GetValue<int>()));
            s.Apply(door, -1);
            Assert.Equal(RunPhase.CardReward, s.Engine.State.Phase);
            Assert.All(s.Engine.State.RewardCards.Where(x => x != 0), c => Assert.Contains(c, offers[door].Cards));
            Assert.All(s.Engine.State.PendingCardOffers.SelectMany(x => x), c => Assert.Contains(c, offers[door].Cards));
        }
    }
    [Fact]
    public void RetainedTestSubjectCombatUsesProductHooksAndCanReachAResult()
    {
        string folder = AppContext.BaseDirectory;
        while (!File.Exists(Path.Combine(folder, "rebuild/runtime/Session.cs"))) folder = Directory.GetParent(folder)!.FullName;
        var save = JsonNode.Parse(File.ReadAllText(Path.Combine(folder, "vendor/sts2-emulator/src/Sts2Emulator.Tests/Fixtures/retained-test-subject.save.json")))!;
        // The broad fix revives an earlier Axebot, making this old action history invalid.
        // Reconstruct the retained combat as a fixture with the old behavior, then test
        // both turn-start actions and the result under ordinary product rules.
        var request = JsonSerializer.Deserialize<StartRequest>(save.ToJsonString(), RunApi.Json)!;
        var session = new Session(request.Character, request.Seed, request.Rules, request.Ascension);
        using var profile = RunProfile.Use(session.Profile);
        using (BalanceSimulationProfile.Use(new(BroadTurnDeaths: false)))
        {
            session.Engine.Reset(session.Seed);
            foreach (var move in request.Actions ?? []) session.Apply(move.Action, move.Target);
        }
        var v = View(session);
        JsonNode End()
        {
            session.Apply(v["combat"]!["hand"]!.AsArray().Count, -1);
            return View(session);
        }
        v = End();
        var subject = v["combat"]!["enemies"]!.AsArray().Single(e => e!["id"]!.GetValue<int>() == KE.TestSubject)!;
        Assert.Equal(0, subject["hp"]!.GetValue<int>());
        Assert.Contains(subject["buffs"]!.AsArray(), b => b!["id"]!.GetValue<string>() == "Reviving");
        v = End();
        Assert.Contains(v["combat"]!["enemies"]!.AsArray(), e => e!["id"]!.GetValue<int>() == KE.TestSubject && e["hp"]!.GetValue<int>() > 0);
        for (int i = 0; i < 80 && v["phase"]!.GetValue<string>() == "Combat"; i++) v = End();
        Assert.Equal("Complete", v["phase"]!.GetValue<string>());
    }
    [Fact]
    public void IntentViewDescribesActualWeakAndDoesNotAlterStateOrRandomStreams()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 8));
        var s = new Session("ironclad", "INTENT14", Rules); s.Engine.Reset(s.Seed);
        var fight = Fight.Hand().Enemy(hp: 100).State;
        var enemy = fight.Enemies[0]; enemy.DefId = KE.SludgeSpinner; enemy.LastMove = 0;
        enemy.CurrentIntent = new(IntentType.Attack, 8);
        EnemyAI.UpdateSecondaryIntents(fight.Enemies);
        s.Engine.State.Phase = RunPhase.Combat; s.Engine.State.ActiveCombat = fight;
        s.Engine.State.ActiveCombatRng = new CountingRandom(14);
        string before = JsonSerializer.Serialize(fight, new JsonSerializerOptions { IncludeFields = true });
        var v = View(s); View(s);
        Assert.Equal(before, JsonSerializer.Serialize(fight, new JsonSerializerOptions { IncludeFields = true }));
        Assert.Equal(0, s.Engine.State.ActiveCombatRng.CallCount);
        var effects = v["combat"]!["enemies"]![0]!["secondary"]!["effects"]!.AsArray();
        Assert.Contains(effects, e => e!["id"]!.GetValue<string>() == "Weak" && e["amount"]!.GetValue<int>() == 1 && e["target"]!.GetValue<string>() == "player");
    }
}
