using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameHandLimitTests
{
    static RunEngine Fight(int held = 0, int[]? relics = null, int potion = 15, bool opening = false)
    {
        var g = new RunEngine();
        g.Reset("BR8000205");
        var s = g.State;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        Assert.Equal(0, g.StartCombat(Enumerable.Repeat(472, 15).ToArray(), 9,
            relics ?? [], 120, 120, [potion], 99));
        if (opening) return g;
        var c = s.ActiveCombat!;
        c.Hand = Enumerable.Repeat(new CardInstance(472, false), held).ToList();
        c.DiscardPile.Clear();
        c.DrawPile.Clear();
        c.Energy = 4;
        return g;
    }

    static void Step(RunEngine g, int action, int target = -1) =>
        Assert.Equal(0, g.Step(action, target, out _, out _, out _));

    static void Apply(RunEngine g, int id)
    {
        var c = g.State.ActiveCombat!;
        CardEffects.Apply(GeneratedData.Cards.Get(id), false, c, g.State.ActiveCombatRng!, new(id, false));
    }

    [Theory]
    [InlineData(14, 10, 11, 0)]
    [InlineData(15, 10, 11, 1)]
    [InlineData(16, 10, 10, 0)]
    [InlineData(16, 9, 10, 1)]
    public void SplashRollsTheSameOfferAndPaysOnlyForDelivery(int rev, int held, int size, int credit)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", rev));
        var g = Fight(held, [216]);
        var c = g.State.ActiveCombat!;
        c.DrawPile.Add(new(455, false));
        var before = c.Hand.ToArray();
        var calls = c.CardGenerationRng!.CallCount;
        Step(g, held + 1);
        Assert.Equal(calls + 79, c.CardGenerationRng.CallCount);
        Assert.Equal(size, c.Hand.Count);
        Assert.Equal(before, c.Hand.Take(held));
        Assert.Null(c.PendingSelection);
        Assert.Equal(credit, c.CardsGeneratedThisCombat);
        Assert.Equal(credit * 2, c.PlayerBlock);
        if (size > held)
        {
            Assert.True(c.Hand[^1].FreeThisTurn);
            Assert.Equal(481, c.Hand[^1].DefId);
        }
    }

    [Fact]
    public void BlockedMovesDoNotStopTheRestOfThePotion()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 16));
        var g = Fight(10);
        var c = g.State.ActiveCombat!;
        c.DiscardPile.Add(new(131, false, DeckOrigin: 6));
        c.DrawPile = [new(252, false), new(455, false), new(472, false)];
        var hp = c.Enemies.Sum(e => e.Hp);
        Step(g, 11);
        Assert.Equal(10, c.Hand.Count);
        Assert.Equal(6, c.DiscardPile[0].DeckOrigin);
        Assert.Equal(0, c.CardsGeneratedThisCombat);
        Assert.True(c.PlayerBlock > 0);
        Assert.True(c.Enemies.Sum(e => e.Hp) < hp);
        Assert.Empty(c.AutoPlayQueue);
        Assert.Null(c.PendingSelection);
    }

    [Theory]
    [InlineData(15, 12, 6)]
    [InlineData(16, 10, 8)]
    public void OpeningDrawCountsCardsAlreadyGivenByRelics(int rev, int hand, int left)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", rev));
        var g = Fight(relics: [RelicEffects.NinjaScroll, RelicEffects.RingOfTheSnake, RelicEffects.BagOfPreparation], opening: true);
        var c = g.State.ActiveCombat!;
        Assert.Equal(hand, c.Hand.Count);
        Assert.Equal(left, c.DrawPile.Count);
        Assert.Equal(3, c.Hand.Count(card => card.DefId == 430));
    }

    [Fact]
    public void LaterOpeningCardsCanFillTheToolboxSlotWithoutLosingGamblingChip()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 16));
        var g = Fight(relics: [RelicEffects.NinjaScroll, RelicEffects.Toolbox,
            RelicEffects.OrangeDough, RelicEffects.GamblingChip], opening: true);
        var c = g.State.ActiveCombat!;
        Assert.Equal(10, c.Hand.Count);
        Assert.Equal(CardSelectionKind.DiscardAnyThenDraw, c.PendingSelection!.Kind);
        Assert.False(c.GamblingChipOwed);
    }

    [Theory]
    [InlineData(15, 9, 11, 0)]
    [InlineData(16, 9, 10, 1)]
    [InlineData(16, 8, 10, 0)]
    public void IterationReservesTheTriggeringCardAndPreservesNormalOrder(int rev, int held, int size, int left)
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", rev));
        var g = Fight(held);
        var c = g.State.ActiveCombat!;
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Iteration, 1);
        c.DrawPile = [new(ST.Burn, false), new(131, false)];
        CardEffects.DrawCards(c, 1, g.State.ActiveCombatRng!);
        Assert.Equal(size, c.Hand.Count);
        Assert.Equal(left, c.DrawPile.Count);
        Assert.Equal(ST.Burn, c.Hand[^1].DefId);
        Assert.Equal(131, left == 0 ? c.Hand[^2].DefId : c.DrawPile[0].DefId);
        Assert.Equal(0, c.ReservedHandSlots);
        Assert.Equal(2 - left, c.CardsDrawnThisCombat);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void ShuffleDrawsRecheckSpaceIncludingAnOuterDraw(bool nested)
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 16));
        var g = Fight(nested ? 8 : 9);
        var c = g.State.ActiveCombat!;
        if (nested)
        {
            c.DrawPile.Add(new(ST.Burn, false));
            BuffSystem.Apply(c.PlayerBuffs, BuffId.Iteration, 1);
        }
        c.DiscardPile = [new(131, false), new(131, false), new(131, false)];
        BuffSystem.Apply(c.PlayerBuffs, BuffId.StratagemPower, 2);
        CardEffects.DrawCards(c, 1, g.State.ActiveCombatRng!);
        Assert.Equal(10, c.Hand.Count);
        Assert.Equal(2, c.DrawPile.Count);
        Assert.Empty(c.DiscardPile);
        Assert.Equal(0, c.ReservedHandSlots);
        Assert.Equal(nested ? ST.Burn : 131, c.Hand[^1].DefId);
    }

    [Theory]
    [InlineData(2)]
    [InlineData(16)]
    [InlineData(37)]
    [InlineData(40)]
    [InlineData(12)]
    public void NoEmptyPotionChoiceOrSpuriousGeneration(int potion)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 16));
        var g = Fight(10, potion: potion);
        var c = g.State.ActiveCombat!;
        c.DrawPile.Add(new(131, false));
        c.DiscardPile.Add(new(268, false));
        Step(g, 11);
        Assert.Equal(10, c.Hand.Count);
        Assert.Equal(131, Assert.Single(c.DrawPile).DefId);
        Assert.Equal(268, Assert.Single(c.DiscardPile).DefId);
        Assert.Null(c.PendingSelection);
        Assert.Equal(0, c.CardsGeneratedThisCombat);
    }

    [Theory]
    [InlineData(204)]
    [InlineData(252)]
    [InlineData(455)]
    [InlineData(146)]
    [InlineData(157)]
    public void NoEmptySelectionOrPileRemovalOnAutoOrManualResolution(int source)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 16));
        foreach (bool auto in new[] { true, false })
        {
            var g = Fight(10);
            var c = g.State.ActiveCombat!;
            c.AutoPlaying = auto;
            c.DrawPile.Add(new(131, false));
            c.DiscardPile.Add(new(268, false));
            Apply(g, source);
            Assert.Equal(10, c.Hand.Count);
            Assert.Single(c.DrawPile);
            Assert.Single(c.DiscardPile);
            Assert.Equal(0, c.CardsGeneratedThisCombat);
            Assert.Null(c.PendingSelection);
        }
    }

    [Fact]
    public void MultiPickClosesAfterTheLastAvailableSlot()
    {
        using var scope = RunProfile.Use(RunProfile.For("regent", 16));
        var g = Fight(9);
        var c = g.State.ActiveCombat!;
        c.DrawPile = [new(131, false), new(268, false), new(472, false)];
        CardEffects.OpenDrawPileToHandSelection(c, 3);
        Step(g, 1);
        Assert.Equal(268, c.Hand[^1].DefId);
        Assert.Equal(new[] { 131, 472 }, c.DrawPile.Select(x => x.DefId));
        Assert.Null(c.PendingSelection);
    }

    [Theory]
    [InlineData(9)]
    [InlineData(10)]
    public void AggressionNeverDeletesAnAttackThatDidNotFit(int held)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 16));
        var g = Fight(held);
        var c = g.State.ActiveCombat!;
        c.DiscardPile = [new(472, false, DeckOrigin: 1), new(131, false), new(268, false, DeckOrigin: 3)];
        var before = c.DiscardPile.ToArray();
        CardEffects.MoveDiscardedAttacksToHandForAggression(c, 2, g.State.ActiveCombatRng!);
        Assert.Equal(10, c.Hand.Count);
        Assert.Equal(before.Take(held == 9 ? 2 : 3), c.DiscardPile);
        if (held == 9) Assert.Equal(3, c.Hand[^1].DeckOrigin);
    }

    [Theory]
    [InlineData(15, 12)]
    [InlineData(16, 10)]
    public void CopiesAndFeralReturnShareOneSlotAndSpendTheirTriggers(int rev, int expected)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", rev));
        var g = Fight(10, [RelicEffects.MusicBox]);
        var c = g.State.ActiveCombat!;
        c.Hand[0] = new(472, false, FreeThisTurn: true, DeckOrigin: 7);
        c.AttackCardsPlayedThisTurn = 2;
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Juggling, 1);
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Feral, 1);
        Step(g, 0, 0);
        Assert.Equal(expected, c.Hand.Count);
        Assert.True(c.MusicBoxUsedThisTurn);
        Assert.Equal(1, BuffSystem.Get(c.PlayerBuffs, BuffId.FeralUsed));
        if (rev == 16) Assert.Equal(7, Assert.Single(c.DiscardPile).DeckOrigin);
        else Assert.Equal(7, c.Hand[^1].DeckOrigin);
    }

    [Theory]
    [InlineData(KE.Myte, ST.Toxic)]
    [InlineData(KE.MechaKnight, ST.Burn)]
    [InlineData(KE.PhrogParasite, ST.Infection)]
    public void EnemyStatusDeliveryRespectsItsDestination(int enemy, int status)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 16));
        var g = Fight(9);
        var c = g.State.ActiveCombat!;
        var foe = c.Enemies[0];
        foe.DefId = enemy;
        foe.CurrentIntent = new(IntentType.Debuff, 3);
        EnemyAI.ExecuteIntent(foe, c, g.State.ActiveCombatRng!);
        Assert.Equal(enemy == KE.PhrogParasite ? 9 : 10, c.Hand.Count);
        Assert.Equal(enemy == KE.PhrogParasite ? 3 : 1,
            c.Hand.Concat(c.DiscardPile).Count(x => x.DefId == status));
        Assert.Equal(0, c.CardsGeneratedThisCombat);
    }

    [Theory]
    [InlineData(15)]
    [InlineData(16)]
    public void RetainedHandAndQueuedReturnPreserveTheActualCard(int rev)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", rev));
        var g = Fight();
        var c = g.State.ActiveCombat!;
        c.Hand = Enumerable.Repeat(new CardInstance(131, false, RetainForCombat: true), 10).ToList();
        var original = new CardInstance(CL.Bolas, false, DeckOrigin: -2, BonusDamage: 4);
        c.DiscardPile.Add(original);
        c.ReturnToHandBeforeDraw.Add(original);
        c.CopiesToHandBeforeDraw.Add(new(268, false));
        Step(g, 10);
        Assert.Empty(c.ReturnToHandBeforeDraw);
        Assert.Empty(c.CopiesToHandBeforeDraw);
        Assert.Equal(rev == 16 ? 10 : 11, c.Hand.Count);
        var card = Assert.Single(rev == 16 ? c.DiscardPile : c.Hand.Where(x => x.DefId == CL.Bolas));
        Assert.Equal(-1, card.DeckOrigin);
        Assert.Equal(4, card.BonusDamage);
    }

    [Fact]
    public void EndTurnDamageDrawCanUseTheVacatedSlotWithoutDeletingTheRetainedBurn()
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 16));
        var g = Fight(relics: [RelicEffects.CentennialPuzzle]);
        var c = g.State.ActiveCombat!;
        c.Hand = Enumerable.Repeat(new CardInstance(131, false, RetainForCombat: true), 9).ToList();
        c.Hand.Add(new(ST.Burn, false, RetainForCombat: true, DeckOrigin: 5));
        c.DrawPile.Add(new(268, false, RetainForCombat: true));
        Step(g, 10);
        Assert.Equal(10, c.Hand.Count);
        Assert.Equal(268, c.Hand[^1].DefId);
        Assert.Equal(5, Assert.Single(c.DiscardPile).DeckOrigin);
    }
}
