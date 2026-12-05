using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

public class KGameWuxiaAncientTests
{
    public static IEnumerable<object[]> Blessings => new[] { 21,33,58,60,102,121,138,238,12,50,53,118,148,228,247,258,263,286,272,22,289,88,207,235,62,47,159,139,120 }.Select(id => new object[] { id });

    [Theory, MemberData(nameof(Blessings))]
    public void EveryEnabledThirdActBlessingCanFinishItsFollowUps(int relic)
    {
        using var p = RunProfile.Use(new(false, 0, 3));
        var e = ThirdAct("TANX");
        e.State.Deck.AddRange(Enumerable.Repeat(new CardInstance(Cards.FindId("Inflame")!.Value, false), 4));
        e.State.NeowOptions[0] = relic;
        Assert.Equal(0, e.Step(0, -1, out _, out _, out _));
        for (int n = 0; n < 24 && e.State.Phase != RunPhase.Map; n++)
        {
            var mask = new int[4096]; e.WriteActionMask(mask);
            int action = Array.FindIndex(mask, x => x != 0);
            Assert.True(action >= 0, $"Relic {relic}: stuck in {e.State.Phase}");
            Assert.Equal(0, e.Step(action, -1, out _, out _, out _));
        }
        Assert.Equal(RunPhase.Map, e.State.Phase);
        Assert.All(e.State.Deck, c => Assert.True(WuxiaRules.CardAllowed(Math.Abs(c.DefId))));
    }

    static RunEngine ThirdAct(string ancient, string seed = "THIRDENTRY")
    {
        var e = new RunEngine(); e.Reset(seed); e.EnterNextAct(); e.EnterNextAct();
        e.State.Ancient = ancient;
        Assert.Equal(0, e.Step(0, -1, out _, out _, out _));
        Assert.Equal(RunPhase.Ancient, e.State.Phase);
        return e;
    }

    [Theory]
    [InlineData(false, "NONUPEIPE")]
    [InlineData(false, "TANX")]
    [InlineData(false, "VAKUU")]
    [InlineData(true, "NONUPEIPE")]
    [InlineData(true, "TANX")]
    [InlineData(true, "VAKUU")]
    public void ActualThirdActEntranceOffersThreeUsableChoices(bool silent, string ancient)
    {
        using var p = RunProfile.Use(new(silent, 0, 3));
        var e = ThirdAct(ancient);
        Assert.Equal(3, e.State.NeowOptions.Where(id => id != 0).Distinct().Count());
        Assert.All(e.State.NeowOptions, id => Assert.True(WuxiaRules.RelicAllowed(id)));
        foreach (int choice in new[] { 0, 1, 2 })
        {
            var copy = e.Clone();
            Assert.Equal(0, copy.Step(choice, -1, out _, out _, out _));
            Assert.Contains(copy.State.Relics, r => r.DefId == e.State.NeowOptions[choice]);
            Assert.True(copy.State.NeowAwaitingProceed || copy.State.PendingSelectionCount > 0);
        }
    }

    [Theory]
    [InlineData(0)] [InlineData(1)] [InlineData(2)]
    public void OldRevisionsKeepTheirExistingHistory(int revision)
    {
        using var p = RunProfile.Use(new(false, 0, revision));
        Assert.All(ThirdAct("TANX").State.NeowOptions, id => Assert.Equal(0, id));
    }

    [Theory]
    [InlineData("TANX", "StrikeIronclad", 3, "TriBoomerang")]
    [InlineData("NONUPEIPE", "Inflame", 4, "BeautifulBracelet")]
    public void ConditionalTrainingRequiresEnoughEligibleCards(string ancient, string card, int minimum, string relic)
    {
        using var p = RunProfile.Use(new(false, 0, 3));
        var initial = new RunEngine(); initial.Reset("CONDITIONAL");
        int special = Relics.FindId(relic)!.Value;
        bool found = false;
        for (int seed = 0; seed < 80; seed++)
        {
            foreach (int count in new[] { minimum - 1, minimum })
            {
                var s = initial.Clone().State;
                s.Rng = new Sts2Emulator.Core.Rng.RunRngSet("GATE" + seed);
                s.Deck = Enumerable.Repeat(new CardInstance(Cards.FindId(card)!.Value, false), count).ToList();
                var options = RunNonCombatEffects.GenerateAncientOptions(s, ancient);
                Assert.Equal(3, options.Distinct().Count());
                if (count < minimum) Assert.DoesNotContain(special, options);
                else found |= options.Contains(special);
            }
        }
        Assert.True(found);
    }

    [Fact]
    public void VakuuKeepsOneChoiceFromEachPoolAndDoesNotOfferExcludedRelics()
    {
        using var p = RunProfile.Use(new(false, 0, 3));
        string[][] pools = [["BloodSoakedRose", "WhisperingEarring", "Fiddle"], ["PreservedFog", "SereTalon", "DistinguishedCape"], ["ChoicesParadox", "MusicBox", "LordsParasol", "JeweledMask"]];
        var e = new RunEngine(); e.Reset("POOLS");
        for (int i = 0; i < 30; i++)
        {
            var s = e.Clone().State; s.Rng = new Sts2Emulator.Core.Rng.RunRngSet("POOL" + i);
            var options = RunNonCombatEffects.GenerateAncientOptions(s, "VAKUU");
            Assert.Equal(3, options.Length);
            for (int n = 0; n < 3; n++) Assert.Contains(options[n], pools[n].Select(name => Relics.FindId(name)!.Value));
            Assert.DoesNotContain(RunConstants.RelicFurCoat, RunNonCombatEffects.GenerateAncientOptions(s, "NONUPEIPE"));
        }
    }
}
