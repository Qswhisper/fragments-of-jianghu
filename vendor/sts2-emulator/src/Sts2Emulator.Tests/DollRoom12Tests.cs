using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class DollRoom12Tests
{
    private static Session Room(string version)
    {
        var s = new Session("ironclad", "FIXTURE60", version);
        s.Engine.Reset(s.Seed);
        s.Engine.State.PlayerHp = 56;
        RunNonCombatEffects.BeginEvent(s.Engine.State, RunConstants.EventDollRoom);
        return s;
    }

    private static bool Allows(Session s, int action)
    {
        var mask = new int[RunConstants.MaxActions];
        s.Engine.WriteActionMask(mask);
        return mask[action] != 0;
    }

    [Theory]
    [InlineData(1, 5, 2)]
    [InlineData(2, 15, 3)]
    public void PaidPageRequiresOneOfTheOfferedDolls(int wait, int cost, int count)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 12));
        for (var pick = 0; pick < count; pick++)
        {
            var s = Room(WuxiaRules.TwelfthVersion);
            Assert.Equal(12, s.Profile.AdaptationRevision);
            var state = s.Engine.State;
            int relics = state.Relics.Count;
            s.Apply(wait, -1);
            Assert.Equal(56 - cost, state.PlayerHp);
            Assert.Equal(relics, state.Relics.Count);
            var offer = RunNonCombatEffects.DollRoomOffer(state, count).ToArray();
            for (var i = 0; i < 4; i++) Assert.Equal(i < count, Allows(s, i));
            Assert.Throws<InvalidOperationException>(() => s.Apply(RunConstants.EventSkipAction, -1));
            Assert.Equal(-1, s.Engine.Step(RunConstants.EventSkipAction, -1, out _, out _, out _));
            Assert.Equal(1, s.Revision);
            Assert.Single(s.Actions);
            Assert.Equal(wait, state.EventPage);
            Assert.Equal(offer, RunNonCombatEffects.DollRoomOffer(state, count).ToArray());
            s.Apply(pick, -1);
            Assert.Equal(2, s.Revision);
            Assert.Equal(RunConstants.EventResultPending, state.EventId);
            Assert.Equal(56 - cost, state.PlayerHp);
            Assert.Equal(relics + 1, state.Relics.Count);
            Assert.Contains(state.Relics, r => r.DefId == offer[pick]);
            Assert.True(Allows(s, RunConstants.EventSkipAction));
            s.Apply(RunConstants.EventSkipAction, -1);
            Assert.NotEqual(RunConstants.EventDollRoom, state.EventId);
        }
    }

    [Theory]
    [InlineData(0, 1)]
    [InlineData(3, 0)]
    public void FirstPageStillAllowsRandomPickOrFreeExit(int action, int gained)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 12));
        var s = Room(WuxiaRules.TwelfthVersion);
        Assert.True(Allows(s, action));
        var relics = s.Engine.State.Relics.Count;
        s.Apply(action, -1);
        Assert.Equal(56, s.Engine.State.PlayerHp);
        Assert.Equal(relics + gained, s.Engine.State.Relics.Count);
        Assert.Equal(RunConstants.EventResultPending, s.Engine.State.EventId);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(2)]
    public void PriorHistoryWithSkipReplaysAndCanStillClaim(int wait)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 11));
        var s = Room(WuxiaRules.EleventhVersion);
        Assert.Equal(11, s.Profile.AdaptationRevision);
        s.Apply(wait, -1);
        Assert.True(Allows(s, RunConstants.EventSkipAction));
        s.Apply(RunConstants.EventSkipAction, -1);
        Assert.Equal(2, s.Revision);
        Assert.Equal(wait, s.Engine.State.EventPage);
        s.Apply(0, -1);
        Assert.Equal(3, s.Revision);
        Assert.Equal(RunConstants.EventResultPending, s.Engine.State.EventId);
    }
}
