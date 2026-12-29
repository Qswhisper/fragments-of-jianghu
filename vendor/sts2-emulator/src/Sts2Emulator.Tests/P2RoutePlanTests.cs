using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;
using K = Sts2Emulator.Core.Run.RunConstants;

namespace Sts2Emulator.Tests;

public sealed class P2RoutePlanTests
{
    static JsonElement Project(Session session) => JsonSerializer.SerializeToElement(session.View(), RunApi.Json);

    [Theory]
    [InlineData(73, 1)]
    [InlineData(74, 15)]
    [InlineData(75, 19, 67)]
    [InlineData(76, 45)]
    [InlineData(77, 46)]
    [InlineData(78, 66)]
    [InlineData(79, 79)]
    [InlineData(80, 10007)]
    [InlineData(81, 89)]
    [InlineData(82, 44)]
    [InlineData(83, 102)]
    public void D08_OnlyKnownGuardiansMatchTheActualOpeningRoster(int encounter, params int[] expected)
    {
        var session = new Session("ironclad", "BOSS8", WuxiaRules.Version);
        using var rules = RunProfile.Use(session.Profile);
        var e = session.Engine;
        e.Reset(session.Seed);
        var s = e.State;
        s.BossEncounterId = encounter;
        var view = Project(session);
        var plan = view.GetProperty("routePlan");
        Assert.Equal(new[] { "destinations", "guardians" }, plan.EnumerateObject().Select(p => p.Name));
        var ids = plan.GetProperty("guardians").EnumerateArray().Single();
        Assert.Equal(expected, ids.EnumerateArray().Select(g => g.GetInt32()));
        Assert.Equal(0, e.StartCombat([472], encounter, [], 80, 80, [], 99));
        foreach (int guardian in expected) Assert.Contains(s.ActiveCombat!.Enemies, x => x.DefId == guardian);
    }

    [Theory]
    [InlineData(13)]
    [InlineData(14)]
    [InlineData(15)]
    [InlineData(16)]
    public void D08_EarlyLegsDoNotPublishFinalLegAndOldProfileKeepsItsResponse(int revision)
    {
        var version = revision switch
        {
            13 => WuxiaRules.ThirteenthVersion,
            14 => WuxiaRules.FourteenthVersion,
            15 => WuxiaRules.FifteenthVersion,
            _ => WuxiaRules.Version
        };
        var session = new Session("ironclad", "DOUBLE8", version, 10);
        Assert.Equal(revision, session.Profile.AdaptationRevision);
        using var rules = RunProfile.Use(session.Profile);
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        var view = Project(session);
        Assert.Equal(revision < 14, view.TryGetProperty("bossChain", out _));
        Assert.Equal(revision >= 14, view.TryGetProperty("routePlan", out _));
        if (revision < 14) return;
        s.CurrentActIndex = 2;
        s.BossEncounterId = 78;
        s.SecondBossEncounterId = 80;
        RunMapGenerator.GenerateActMap(s);
        view = Project(session);
        Assert.Equal(1, view.GetProperty("bossChain").GetProperty("stage").GetInt32());
        var guardians = view.GetProperty("routePlan").GetProperty("guardians");
        Assert.Equal(new[] { 66, 10007 }, guardians.EnumerateArray().Select(g => g[0].GetInt32()));
        s.SecondBossStarted = true;
        view = Project(session);
        Assert.Equal(2, view.GetProperty("bossChain").GetProperty("stage").GetInt32());
        Assert.Equal(10007, view.GetProperty("routePlan").GetProperty("guardians").EnumerateArray().Single()[0].GetInt32());
        s.SecondBossStarted = false;
        s.SecondBossEncounterId = 0;
        Assert.False(Project(session).TryGetProperty("bossChain", out _));
        s.BossEncounterId = 0;
        Assert.Empty(Project(session).GetProperty("routePlan").GetProperty("guardians").EnumerateArray());
        s.MapNodes.Clear();
        Assert.False(Project(session).TryGetProperty("routePlan", out _));
    }

    [Theory]
    [InlineData(RunPhase.Shop)]
    [InlineData(RunPhase.Rest)]
    [InlineData(RunPhase.CardReward)]
    [InlineData(RunPhase.TransformSelect)]
    public void D08_DestinationsUseTheTravelRulesWithoutFillingAnotherScreensActionMask(RunPhase phase)
    {
        var session = new Session("silent", "PLANNING", WuxiaRules.Version);
        using var rules = RunProfile.Use(session.Profile);
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        s.Phase = phase;
        s.AwaitingActStartNode = false;
        s.CurrentMapCoord = (3, 1);
        s.MapNodes = new()
        {
            [(3,1)] = new(3,1) { NodeType = K.NodeNormal, Children = { (2,2) } },
            [(2,2)] = new(2,2) { NodeType = K.NodeEvent, EncounterId = 999 },
            [(5,2)] = new(5,2) { NodeType = K.NodeElite, EncounterId = 888 },
            [(3,15)] = new(3,15) { NodeType = K.NodeBoss }
        };
        Array.Clear(s.MapOptionCoords);
        Array.Clear(s.MapChoices);
        var original = JsonSerializer.Serialize(new { s.Rng, s.PlayerRng, s.Gold, s.Deck, s.RewardCards, s.ShopCards }, RunApi.Json);
        int[] Options()
        {
            var projection = Project(session);
            foreach (var n in projection.GetProperty("map").EnumerateArray())
                Assert.False(n.TryGetProperty("encounterId", out _));
            var choices = projection.GetProperty("routePlan").GetProperty("destinations");
            foreach (var dest in choices.EnumerateArray())
                Assert.Equal(new[] { "x", "y" }, dest.EnumerateObject().Select(x => x.Name));
            return choices.EnumerateArray().Select(pos => pos.GetProperty("x").GetInt32()).ToArray();
        }
        Assert.Equal(new[] { 2 }, Options());
        s.Relics.Add(new(K.RelicWingedBoots, 2));
        Assert.Equal(new[] { 2, 5 }, Options());
        Assert.Equal(2, s.Relics[^1].Counter);
        s.Relics[^1] = new(K.RelicWingedBoots, 3);
        Assert.Equal(new[] { 2 }, Options());
        Assert.All(s.MapOptionCoords, coord => Assert.Null(coord));
        Assert.All(s.MapChoices, choice => Assert.Equal(0, choice));
        Assert.Equal(original, JsonSerializer.Serialize(new { s.Rng, s.PlayerRng, s.Gold, s.Deck, s.RewardCards, s.ShopCards }, RunApi.Json));
        Assert.Equal(phase, s.Phase);
        Assert.Empty(session.Actions);
        Assert.Equal(0, session.Revision);
    }
}
