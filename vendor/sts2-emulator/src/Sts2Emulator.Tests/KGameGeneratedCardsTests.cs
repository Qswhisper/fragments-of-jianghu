using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameGeneratedCardsTests
{
    static RunEngine Fight(int[]? relics = null, int[]? potions = null)
    {
        var game = new RunEngine();
        game.Reset("BR8000187");
        var s = game.State;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        Assert.Equal(0, game.StartCombat([471, 471, 471, 471, 471, 471], 9,
            relics ?? [], 60, 80, potions ?? [], 99));
        var c = s.ActiveCombat!;
        c.Hand.Clear();
        c.DrawPile.Clear();
        c.DiscardPile.Clear();
        c.Energy = 3;
        return game;
    }

    static void Play(RunEngine game, int action, int target = -1) =>
        Assert.Equal(0, game.Step(action, target, out _, out _, out _));

    static void Observe(CombatState c)
    {
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Arsenal, 1);
        BuffSystem.Apply(c.PlayerBuffs, BuffId.PillarOfCreation, 3);
    }

    static void Check(CombatState c, int count)
    {
        Assert.Equal(count, c.CardsGeneratedThisCombat);
        Assert.Equal(count, BuffSystem.Get(c.PlayerBuffs, BuffId.Strength));
        Assert.Equal(count * 5, c.PlayerBlock); // Pillar 3 and Regalite 2
    }

    [Theory]
    [InlineData(12)]
    [InlineData(14)]
    [InlineData(15)]
    public void WhiteNoiseOnlyGrantsFreeToAnActualNewCard(int revision)
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", revision));
        foreach (bool auto in new[] { false, true })
        foreach (int n in new[] { 8, 9, 10 })
        {
            var g = Fight(potions: [15]);
            var c = g.State.ActiveCombat!;
            for (int i = 0; i < n; i++) c.Hand.Add(new(i == n - 1 ? 130 : 471, false));
            if (auto) c.DrawPile.Add(new(540, false));
            else c.Hand[0] = new(540, false);
            var calls = g.State.ActiveCombatRng!.CallCount;
            var generated = c.CardGenerationRng!.CallCount;
            Play(g, auto ? n + 1 : 0);
            bool full = auto && n == 10;
            Assert.Equal(generated, c.CardGenerationRng.CallCount);
            Assert.Equal(calls + (full ? 0 : 1), g.State.ActiveCombatRng.CallCount);
            Assert.Equal(!full && revision >= 15 ? 1 : 0, c.CardsGeneratedThisCombat);
            Assert.Equal(n + (auto && !full ? 1 : 0), c.Hand.Count);
            Assert.Equal(!full || revision < 15, c.Hand[^1].FreeThisTurn);
            if (!full)
            {
                Assert.Equal(CardType.Power, GeneratedData.Cards.Get(c.Hand[^1].DefId).Type);
                Assert.False(c.Hand[^2].FreeThisTurn);
                continue;
            }
            Assert.Equal(130, c.Hand[^1].DefId);
            Play(g, 9);
            Assert.Equal(revision < 15 ? 3 : 2, c.Energy);
            Assert.Equal(5, c.PlayerBlock);
        }
    }

    [Theory]
    [InlineData(40, 5, 3)]
    [InlineData(40, 9, 1)]
    [InlineData(40, 10, 0)]
    [InlineData(12, 5, 3)]
    [InlineData(12, 9, 1)]
    [InlineData(12, 10, 0)]
    [InlineData(11, 5, 3)] // already counted
    public void PotionsPayPerDeliveredCard(int potion, int held, int added)
    {
        foreach (int revision in new[] { 14, 15 })
        {
            using var scope = RunProfile.Use(RunProfile.For("regent", revision));
            var g = Fight([216], [potion]);
            var c = g.State.ActiveCombat!;
            Observe(c);
            c.Hand.AddRange(Enumerable.Repeat(new CardInstance(474, false), held));
            var calls = c.CardGenerationRng!.CallCount;
            Play(g, held + 1);
            Assert.Equal(held + added, c.Hand.Count);
            Check(c, revision >= 15 || potion == 11 ? added : 0);
            if (potion == 40)
            {
                Assert.Equal(calls + added, c.CardGenerationRng.CallCount);
                Assert.All(c.Hand.Skip(held), card => Assert.True(card.FreeThisTurn));
                Assert.Equal(new[] { CardType.Attack, CardType.Skill, CardType.Power }.Take(added),
                    c.Hand.Skip(held).Select(card => GeneratedData.Cards.Get(card.DefId).Type));
            }
            if (potion == 12)
                Assert.All(c.Hand.Skip(held), card => Assert.True(card.DefId == 430 && card.Upgraded));
        }
    }

    [Theory]
    [InlineData(270, false, 0, 1)]
    [InlineData(270, true, 0, 2)]
    [InlineData(540, false, 0, 1)]
    [InlineData(262, false, 0, 1)]
    [InlineData(271, false, 0, 3)]
    [InlineData(271, false, 9, 1)]
    [InlineData(464, false, 3, 3)]
    [InlineData(468, true, 3, 3)]
    [InlineData(249, true, 0, 2)]
    [InlineData(94, false, 0, 1)] // already counted
    public void CardEffectsCreditExactlyOnce(int id, bool upgraded, int held, int made)
    {
        foreach (int revision in new[] { 14, 15 })
        {
            using var scope = RunProfile.Use(RunProfile.For("regent", revision));
            var g = Fight([216]);
            var c = g.State.ActiveCombat!;
            Observe(c);
            c.Hand.AddRange(Enumerable.Repeat(new CardInstance(474, false), held));
            CardEffects.Apply(GeneratedData.Cards.Get(id), upgraded, c, g.State.ActiveCombatRng!, new(id, upgraded));
            Check(c, revision >= 15 || id == 94 ? made : 0);
        }
    }

    [Theory]
    [InlineData(146)]
    [InlineData(455)]
    public void NoPaymentForOffersAndSamePaymentForManualAndAutomaticChoice(int id)
    {
        foreach (int revision in new[] { 14, 15 })
        foreach (bool auto in new[] { false, true })
        {
            using var scope = RunProfile.Use(RunProfile.For("regent", revision));
            var g = Fight([216]);
            var c = g.State.ActiveCombat!;
            Observe(c);
            c.AutoPlaying = auto;
            CardEffects.Apply(GeneratedData.Cards.Get(id), false, c, g.State.ActiveCombatRng!, new(id, false));
            c.AutoPlaying = false;
            if (!auto)
            {
                Assert.Equal(3, c.PendingSelection!.GeneratedCandidates.Count);
                Assert.Empty(c.Hand);
                Check(c, 0);
                Play(g, 0);
            }
            Assert.Null(c.PendingSelection);
            Assert.True(Assert.Single(c.Hand).FreeThisTurn);
            Check(c, !auto || revision >= 15 ? 1 : 0);
        }
    }

    [Fact]
    public void HiddenDaggersWaitsForDiscardAndCalamityForAttack()
    {
        using var scope = RunProfile.Use(RunProfile.For("regent", 15));
        var g = Fight([216]);
        var c = g.State.ActiveCombat!;
        Observe(c);
        c.Hand.AddRange([new(249, false), new(474, false), new(474, false), new(474, false)]);
        Play(g, 0);
        Check(c, 0);
        Play(g, 0);
        Check(c, 0);
        Play(g, 0);
        Check(c, 2);
        Assert.Equal(2, c.Hand.Count(x => x.DefId == 430));
        BuffSystem.Apply(c.PlayerBuffs, BuffId.CalamityPower, 1);
        Play(g, 0, 0);
        Check(c, 3);
    }

    [Theory]
    [InlineData(14, 0)]
    [InlineData(15, 1)]
    public void ChaosAndOverflowEnterCombatButMovingAnExistingCardDoesNot(int revision, int credit)
    {
        using var scope = RunProfile.Use(RunProfile.For("regent", revision));
        var g = Fight([216]);
        var c = g.State.ActiveCombat!;
        Observe(c);
        var card = new CardInstance(292, false, TinkerType: CardType.Attack, TinkerRider: TinkerRider.Chaos);
        CardEffects.Apply(GeneratedData.Cards.Get(292), false, c, g.State.ActiveCombatRng!, card);
        Assert.True(Assert.Single(c.Hand).FreeThisTurn);
        Check(c, credit);
        c.DrawPile.Add(new(474, false));
        CardEffects.DrawCards(c, 1, g.State.ActiveCombatRng!);
        Assert.Equal(2, c.Hand.Count);
        Check(c, credit);
        c.Hand.AddRange(Enumerable.Repeat(new CardInstance(474, false), 8));
        CardEffects.AddCardsToHand(c, [new(430, false)]);
        Assert.Equal(10, c.Hand.Count);
        Assert.Equal(430, Assert.Single(c.DiscardPile).DefId);
        Check(c, credit * 2);
    }

    [Theory]
    [InlineData(14, 0)]
    [InlineData(15, 1)]
    public void OpeningRelicAndTurnStartPowerUseTheirOriginalCostRules(int revision, int credit)
    {
        using var scope = RunProfile.Use(RunProfile.For("regent", revision));
        var g = Fight([216, 284]);
        var c = g.State.ActiveCombat!;
        Assert.Equal(credit, c.CardsGeneratedThisCombat);
        Assert.Equal(2 * credit, c.PlayerBlock);
        c.Hand.Add(new(111, false));
        c.DrawPile.AddRange(Enumerable.Repeat(new CardInstance(474, false), 5));
        Play(g, 0);
        Play(g, c.Hand.Count);
        var power = Assert.Single(c.Hand, x => GeneratedData.Cards.Get(x.DefId).Type == CardType.Power);
        Assert.False(power.FreeThisTurn);
        Assert.Equal(credit * 2, c.CardsGeneratedThisCombat);
    }

    [Theory]
    [InlineData(14, 5)]
    [InlineData(15, 14)]
    public void SupermassiveUsesActualCombatCount(int revision, int damage)
    {
        using var scope = RunProfile.Use(RunProfile.For("regent", revision));
        var g = Fight(potions: [40]);
        var c = g.State.ActiveCombat!;
        c.Hand.Add(new(481, false));
        Play(g, 2);
        int hp = c.Enemies[0].Hp;
        Play(g, 0, 0);
        Assert.Equal(hp - damage, c.Enemies[0].Hp);
    }

    [Fact]
    public void RealBlockEffectsRollTargetsIndependentlyOfGeneration()
    {
        using var scope = RunProfile.Use(RunProfile.For("regent", 15));
        var g = Fight([216], [40]);
        var c = g.State.ActiveCombat!;
        c.Enemies = [new() { Hp = 50, MaxHp = 50 }, new() { Hp = 50, MaxHp = 50 }];
        c.Hand.Add(new(474, false));
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Juggernaut, 1);
        var targets = c.TargetRng!.CallCount;
        var cards = c.CardGenerationRng!.CallCount;
        Play(g, 2);
        Assert.Equal(3, c.CardsGeneratedThisCombat);
        Assert.Equal(6, c.PlayerBlock);
        Assert.Equal(97, c.Enemies.Sum(x => x.Hp));
        Assert.Equal(targets + 3, c.TargetRng.CallCount);
        Assert.Equal(cards + 3, c.CardGenerationRng.CallCount);
    }
}
