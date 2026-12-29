using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public class JourneyContinuity11Tests
{
    [Theory]
    [InlineData(11, RunConstants.NodeElite, 69, true)]
    [InlineData(11, RunConstants.NodeElite, 70, true)]
    [InlineData(11, RunConstants.NodeElite, 72, true)]
    [InlineData(11, RunConstants.NodeBoss, 77, false)]
    [InlineData(11, RunConstants.NodeBoss, 72, false)]
    [InlineData(10, RunConstants.NodeElite, 69, false)]
    [InlineData(10, RunConstants.NodeElite, 72, true)]
    public void HornUsesResolvedRoomBeforeOpeningDraw(int revision, int room, int encounter, bool triggers)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var engine = new RunEngine();
        engine.Reset("HORN");
        var s = engine.State;
        s.LastResolvedRoomType = room;
        engine.StartCombat(s.Deck.Select(x => x.DefId).ToArray(), encounter,
            [Sts2Emulator.Core.Effects.RelicEffects.BoomingConch], 80, 80, [], 0);
        var fight = s.ActiveCombat!;
        Assert.Equal(triggers, fight.IsEliteCombat);
        Assert.Equal(triggers ? 7 : 5, fight.Hand.Count);
        Assert.Equal(triggers ? 4 : 3, fight.Energy);
    }

    [Theory]
    [InlineData(WuxiaRules.TenthVersion, "echo:transport:bargain")]
    [InlineData(WuxiaRules.Version, "echo:family:watched")]
    public void FamilyCanReuseItsOwnRootOnlyInNewJourneys(string rules, string expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", WuxiaRules.Revision(rules)));
        var engine = new RunEngine();
        engine.Reset("CONTINUITY");
        var s = engine.State;
        s.PlayerHp = s.PlayerMaxHp = 80;
        s.Gold = 999;
        s.Floor = 5;
        s.EventSequence = [RunConstants.EventThisOrThat, RunConstants.EventJungleMazeAdventure];
        s.EventSequenceIndex = 0;
        foreach (int choice in new[] { 1, 0 })
        {
            RunNonCombatEffects.EnterEvent(s);
            Assert.Equal(0, engine.Step(choice, -1, out _, out _, out _));
            s.Floor += 4;
        }
        Assert.Contains(RunConstants.EventThisOrThat, s.VisitedEventIds);
        engine.EnterNextAct();
        s.Floor = 24;
        RunNonCombatEffects.EnterEvent(s);
        Assert.Equal(expected, s.Continuity!.ActiveStory);
        Assert.Equal(0, engine.Step(RunConstants.EventSkipAction, -1, out _, out _, out _));
        Assert.Equal(expected, Assert.Single(s.Continuity.Echoes).Key);
        Assert.False(s.Continuity.BlockPreparation);
        Assert.Equal(6, JourneyContinuityRules.ChooseEvent(s, 6));
        engine.EnterNextAct();
        s.Floor = 41;
        JourneyContinuityRules.ChooseEvent(s, 6);
        Assert.NotEqual(expected, s.Continuity.PendingStory);
        Assert.Contains(RunConstants.EventThisOrThat, s.VisitedEventIds);
    }

    [Theory]
    [InlineData(62, 1)] [InlineData(63, 1)] [InlineData(64, 1)]
    [InlineData(65, 1)] [InlineData(66, 1)] [InlineData(67, 1)]
    [InlineData(68, 1)] [InlineData(69, 3)] [InlineData(70, 3)]
    [InlineData(71, 1)] [InlineData(72, 4)] [InlineData(86, 1)]
    public void PreviewMatchesActualOpeningAndDoesNotSpendSupport(int encounter, int expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 11));
        var engine = new RunEngine();
        engine.Reset("CONTINUITY");
        var s = engine.State;
        s.Phase = RunPhase.Map;
        s.EliteEncounterSequence = [62, encounter];
        s.EliteEncountersVisited = 1;
        var c = s.Continuity!;
        c.LastElite = 65;
        c.Memory = "Attack";
        c.BlockPreparation = true;
        Assert.Equal(expected, JourneyContinuityRules.NextEliteSize(s));
        Assert.Equal(expected, JourneyContinuityRules.NextEliteSize(s));
        Assert.True(c.BlockPreparation);
        Assert.Equal(65, c.LastElite);
        Assert.Equal(1, s.EliteEncountersVisited);
        s.LastResolvedRoomType = RunConstants.NodeElite;
        engine.StartCombat(s.Deck.Select(x => x.DefId).ToArray(), encounter, [], 80, 80, [], 0);
        Assert.True(c.ActiveDisruption);
        Assert.False(c.BlockPreparation);
        Assert.Equal(encounter, s.ActiveCombat!.EncounterId);
        Assert.True(s.ActiveCombat.IsEliteCombat);
        Assert.Equal(expected, s.ActiveCombat.Enemies.Count);
    }
}
