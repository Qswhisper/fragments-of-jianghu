using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P2StartingLoadoutTests
{
    [Theory]
    [InlineData("ironclad", 80, 64, 10)]
    [InlineData("silent", 70, 56, 12)]
    [InlineData("regent", 75, 60, 10)]
    [InlineData("defect", 75, 60, 10)]
    public void B11_CatalogMatchesFreshRunForAllLevelsWithoutAdvancingAnExistingRun(
        string character, int hp, int hurt, int cards)
    {
        using var outer = RunProfile.Use(RunProfile.For("silent", 13, 9));
        var previous = RunProfile.Current;
        var existing = new RunEngine();
        existing.Reset("B11EXISTING");
        var before = JsonSerializer.Serialize(existing.State.Rng, RunApi.Json);
        var catalog = JsonSerializer.SerializeToElement(Catalog.Build(), RunApi.Json);
        Assert.Same(previous, RunProfile.Current);
        Assert.Equal(before, JsonSerializer.Serialize(existing.State.Rng, RunApi.Json));
        var school = catalog.GetProperty("professions").EnumerateArray()
            .Single(s => s.GetProperty("id").GetString() == character);
        Assert.Equal(hp, school.GetProperty("maxHp").GetInt32());
        Assert.Equal(cards, school.GetProperty("starter").GetArrayLength());
        var openings = school.GetProperty("openingByAscension");
        Assert.Equal(11, openings.GetArrayLength());
        for (int level = 0; level <= 10; level++)
        {
            using var scope = RunProfile.Use(RunProfile.For(character, 14, level));
            var engine = new RunEngine();
            engine.Reset("B11REAL");
            var actual = engine.State;
            var kit = openings[level];
            var ids = kit.GetProperty("starter").EnumerateArray().Select(i => i.GetInt32()).ToArray();
            Assert.Equal(level, kit.GetProperty("level").GetInt32());
            Assert.Equal(level >= 2 ? hurt : hp, actual.PlayerHp);
            Assert.Equal(actual.PlayerHp, kit.GetProperty("hp").GetInt32());
            Assert.Equal(hp, actual.PlayerMaxHp);
            Assert.Equal(actual.PlayerMaxHp, kit.GetProperty("maxHp").GetInt32());
            Assert.Equal(level >= 4 ? 2 : 3, actual.UsablePotionSlotCount);
            Assert.Equal(actual.UsablePotionSlotCount, kit.GetProperty("potionSlots").GetInt32());
            Assert.Equal(cards + (level >= 5 ? 1 : 0), ids.Length);
            Assert.Equal(level >= 5 ? 1 : 0, ids.Count(i => i == RunConstants.CardAscendersBane));
            Assert.Equal(actual.Deck.Select(c => c.DefId), ids);
            Assert.Equal(actual.Relics[0].DefId, school.GetProperty("relic").GetInt32());
        }
    }
}
