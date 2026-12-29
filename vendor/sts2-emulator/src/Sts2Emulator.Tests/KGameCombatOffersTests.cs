using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameCombatOffersTests
{
    static readonly int[] PowerIds = [39,63,64,78,111,137,159,288,291,419,467,507,515];
    static readonly int[] NeutralIds = [10,14,51,121,146,153,191,197,213,225,234,260,270,297,307,342,343,372,411,415,416,431,504];

    sealed class Roll(int first, int length, bool constant = false) : Random(17)
    {
        public int Count;
        public override int Next(int maxValue)
        {
            if (maxValue != length) return base.Next(maxValue);
            return (first + (constant ? 0 : Count++)) % length;
        }
    }

    static CombatState Deal(int source, int index, int length, bool repeated = false)
    {
        var combat = CombatFactory.NewCombat(seed: 0);
        combat.Relics.Clear();
        combat.Hand.Clear();
        combat.DiscardPile.Clear();
        combat.DrawPile.Clear();
        combat.PlayerBuffs.Clear();
        combat.PlayerHp = combat.PlayerMaxHp;
        combat.CardGenerationRng = null;
        combat.Energy = 20;
        var rng = new Roll(index, length, repeated);
        CardEffects.Apply(GeneratedData.Cards.Get(source), false, combat, rng, new CardInstance(source, false));
        if (source == 111)
        {
            Assert.Equal(1, BuffSystem.Get(combat.PlayerBuffs, BuffId.CreativeAi));
            CombatEngine.Step(combat, combat.Hand.Count, rng);
            combat.Energy = 20;
        }
        if (!repeated) Assert.True(rng.Count > 0, $"Source {source} must roll against {length} entries");
        return combat;
    }

    [Theory]
    [InlineData(13, 540)]
    [InlineData(13, 111)]
    [InlineData(13, 146)]
    [InlineData(13, 270)]
    [InlineData(12, 540)]
    [InlineData(12, 111)]
    [InlineData(12, 146)]
    [InlineData(12, 270)]
    public void EveryIndexPreservesItsEligibleOrderAndAction(int revision, int source)
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", revision));
        var original = source is 111 or 540 ? PowerIds : NeutralIds;
        var expected = original.Where(id => revision == 12 || id is not (419 or 213 or 10 or 234 or 39)).ToArray();
        for (int index = 0; index < expected.Length; index++)
        {
            var combat = Deal(source, index, expected.Length);
            if (source == 146)
            {
                var pending = Assert.IsType<PendingCardSelection>(combat.PendingSelection);
                Assert.Equal(Enumerable.Range(0, 3).Select(n => expected[(index + n) % expected.Length]), pending.GeneratedCandidates);
                CombatEngine.Step(combat, 0, new Random(83));
                Assert.Null(combat.PendingSelection);
            }
            var card = Assert.Single(combat.Hand);
            Assert.Equal(expected[index], card.DefId);
            Assert.Equal(source is 540 or 146, card.FreeThisTurn);
            if (revision == 12) continue;
            Assert.True(RunRewardGenerator.IsAllowedSolo(card.DefId));
            var def = GeneratedData.Cards.Get(card.DefId);
            Assert.True(def.CanBeGeneratedInCombat);
            Assert.DoesNotContain(def.Rarity, new[] { CardRarity.Basic, CardRarity.Ancient, CardRarity.Event });
            Assert.Contains(0, CombatEngine.ValidActions(combat));
        }
    }

    [Fact]
    public void EvenRepeatedDiscoveryRollsOfferThreeLegalCards()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var combat = Deal(146, 8, 20, true);
        var ids = combat.PendingSelection!.GeneratedCandidates;
        Assert.Equal(3, ids.Distinct().Count());
        Assert.All(ids, id => Assert.True(RunRewardGenerator.IsAllowedSolo(id) && GeneratedData.Cards.Get(id).CanBeGeneratedInCombat));
    }
}
