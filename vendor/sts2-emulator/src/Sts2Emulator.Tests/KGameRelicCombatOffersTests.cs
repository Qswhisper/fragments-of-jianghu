using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameRelicCombatOffersTests
{
    sealed class Roll(int first, int length, bool repeat = false) : Random(17)
    {
        public int Calls { get; private set; }

        public override int Next(int maxValue)
        {
            Assert.Equal(length, maxValue);
            int index = repeat ? first : (first + Calls) % length;
            Calls++;
            return index;
        }
    }

    static void AssertEligible(CombatState state, int id)
    {
        var def = GeneratedData.Cards.Get(id);
        Assert.True(RunRewardGenerator.IsAllowedSolo(id));
        Assert.True(WuxiaRules.CardExecutable(state, def));
        Assert.True(def.CanBeGeneratedInCombat);
        Assert.Contains(def.Rarity, new[] { CardRarity.Common, CardRarity.Uncommon, CardRarity.Rare });
    }

    [Theory]
    [InlineData("ironclad", 12, 87)]
    [InlineData("silent", 12, 88)]
    [InlineData("regent", 12, 88)]
    [InlineData("defect", 12, 88)]
    [InlineData("ironclad", 13, 78)]
    [InlineData("silent", 13, 79)]
    [InlineData("regent", 13, 79)]
    [InlineData("defect", 13, 80)]
    public void PuzzleboxPreservesEachProfessionIndex(string profession, int revision, int count)
    {
        using var scope = RunProfile.Use(RunProfile.For(profession, revision));
        int[] excluded = profession switch
        {
            "ironclad" => [30, 59, 107, 131, 142, 183, 328, 472, 492],
            "silent" => [134, 196, 323, 444, 475, 482, 483, 500, 543],
            "regent" => [133, 179, 233, 280, 304, 403, 474, 502, 532],
            "defect" => [39, 130, 156, 163, 259, 375, 471, 545],
            _ => throw new ArgumentException(nameof(profession)),
        };
        var expected = RunProfile.Current.Cards.ToArray()
            .Where(id => revision == 12 || !excluded.Contains(id)).ToArray();
        Assert.Equal(count, expected.Length);
        var state = new CombatState { Relics = [new(RelicEffects.VexingPuzzlebox)] };
        for (int i = 0; i < count; i++)
        {
            state.Hand.Clear();
            var roll = new Roll(i, count);
            RelicEffects.ApplyStartOfPlayerTurnRares(state, 1, roll);
            RelicEffects.ApplyStartOfPlayerTurnRares(state, 2, roll);
            Assert.Equal(1, roll.Calls);
            var card = Assert.Single(state.Hand);
            Assert.Equal(expected[i], card.DefId);
            Assert.True(card.FreeThisTurn);
            if (revision == 13) AssertEligible(state, card.DefId);
        }
    }

    static int[] ToolboxPool(int revision) => GeneratedData.CardPools.Colorless.ToArray()
        .Where(WuxiaRules.CardAllowed)
        .Where(id => revision == 12 || id is not (10 or 234 or 250))
        .ToArray();

    [Theory]
    [InlineData(12, 52)]
    [InlineData(13, 49)]
    public void ToolboxOffersThreeChoicesInPoolOrderAndGrantsTheChosenCard(int revision, int count)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision));
        var pool = ToolboxPool(revision);
        Assert.Equal(count, pool.Length);
        var state = CombatFactory.NewCombat(seed: 0);
        state.Relics = [new(RelicEffects.Toolbox)];
        state.CardGenerationRng = null;
        Assert.True(RelicEffects.OpensToolboxScreen(state, 1));
        for (int i = 0; i < count; i++)
        {
            state.Hand.Clear();
            var roll = new Roll(i, count);
            CardEffects.OpenToolboxSelection(state, roll);
            Assert.Equal(3, roll.Calls);
            var selection = Assert.IsType<PendingCardSelection>(state.PendingSelection);
            Assert.Equal(RelicEffects.Toolbox, selection.SourceCardDefId);
            Assert.Equal(Enumerable.Range(0, 3).Select(n => pool[(i + n) % count]), selection.GeneratedCandidates);
            CombatEngine.Step(state, 0, new Random(83));
            Assert.Null(state.PendingSelection);
            var card = Assert.Single(state.Hand);
            Assert.Equal(pool[i], card.DefId);
            Assert.True(card.FreeThisTurn);
            if (revision == 13) AssertEligible(state, card.DefId);
        }
    }

    [Theory]
    [InlineData(12)]
    [InlineData(13)]
    public void ToolboxHandlesRepeatedRollsWithoutSpendingAnExtraDraw(int revision)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", revision));
        var state = new CombatState();
        var pool = ToolboxPool(revision);
        var roll = new Roll(1, pool.Length, repeat: true);
        CardEffects.OpenToolboxSelection(state, roll);
        Assert.Equal(64, roll.Calls);
        var selection = Assert.IsType<PendingCardSelection>(state.PendingSelection);
        int[] expected = revision == 13 ? [pool[1], pool[0], pool[2]] : [pool[1]];
        Assert.Equal(expected, selection.GeneratedCandidates);
        Assert.Equal(Enumerable.Range(0, expected.Length), selection.Candidates);
    }
}
