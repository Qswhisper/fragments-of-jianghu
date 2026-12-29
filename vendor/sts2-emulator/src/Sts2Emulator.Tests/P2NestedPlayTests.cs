using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

// Havoc plays a card from the top, exhausting it. Uproar plays a random
// attack but lets it land in its own result pile. Both are inline plays,
// separate from the already exercised AutoPlayQueue.
public sealed class P2NestedPlayTests
{
    const int Uproar = 530;
    const int BottledPotential = 8;
    static Session Encounter(int revision, int outer, int child)
    {
        string school = outer == Uproar ? "defect" : "ironclad";
        var session = new Session(school, "BR8000070", $"kgame-wuxia-0.107.1-r{revision}");
        var run = session.Engine;
        run.Reset(session.Seed);
        run.State.CurrentNodeType = run.State.LastResolvedRoomType = RunConstants.NodeNormal;
        run.State.NeowAwaitingProceed = false;
        Assert.Equal(0, run.StartCombat([outer, child], (int)CombatFactory.ActOneEncounter.ThievingHopper,
            [], 200, 200, [], 99));
        var c = run.State.ActiveCombat!;
        var thief = Assert.Single(c.Enemies);
        thief.Hp = thief.MaxHp = 500;
        thief.MoveIndex = 1;
        c.Hand = [new(outer, false, DeckOrigin: 0)];
        c.ExhaustPile = [new(child, false, DeckOrigin: 1)];
        // A temporary card with its own retained damage, followed by
        // enough skills for the next hand to require no discard reshuffle.
        c.DrawPile = [new(child, false, BonusDamage: 4)];
        for (int i = 0; i < 12; i++) c.DrawPile.Add(new(IC.DefendIronclad, false));
        return session;
    }

    [Theory]
    [InlineData(14, IC.Havoc, CL.Bolas)]
    [InlineData(14, Uproar, CL.Bolas)]
    [InlineData(14, IC.Havoc, CL.ThrummingHatchet)]
    [InlineData(14, Uproar, CL.ThrummingHatchet)]
    [InlineData(13, IC.Havoc, CL.Bolas)]
    [InlineData(13, Uproar, CL.Bolas)]
    public void A11_NestedAttackReturnsOnlyThePlayedCopy(int revision, int outer, int child)
    {
        using var profile = RunProfile.Use(RunProfile.For(outer == Uproar ? "defect" : "ironclad", revision));
        var session = Encounter(revision, outer, child);
        var c = session.Engine.State.ActiveCombat!;
        session.Apply(0, outer == Uproar ? 0 : -1);
        var pile = outer == Uproar ? c.DiscardPile : c.ExhaustPile;
        var played = Assert.Single(pile, x => x.DefId == child && x.DeckOrigin < 0);
        Assert.Equal(4, played.BonusDamage);
        if (revision == 14)
        {
            var due = Assert.Single(c.ReturnToHandBeforeDraw);
            Assert.Equal(played.DeckOrigin, due.DeckOrigin);
            Assert.Equal(child, due.DefId);
        }
        else Assert.Empty(c.ReturnToHandBeforeDraw);
        session.Apply(c.Hand.Count, -1);
        Assert.Empty(c.ReturnToHandBeforeDraw);
        if (revision == 14)
        {
            var back = Assert.Single(c.Hand, x => x.DefId == child);
            Assert.Equal(-1, back.DeckOrigin);
            Assert.Equal(4, back.BonusDamage);
            Assert.Equal(1, Assert.Single(c.AllCards(), x => x.DefId == child && x.DeckOrigin != -1).DeckOrigin);
            Assert.Equal(2, c.AllCards().Count(x => x.DefId == child));
        }
        else Assert.DoesNotContain(c.Hand, x => x.DefId == child);
    }

    [Theory]
    [InlineData(14, IC.Havoc, IC.Rampage, false, 0, 5)]
    [InlineData(14, IC.Havoc, IC.Rampage, true, 5, 14)]
    [InlineData(14, IC.Havoc, IC.Thrash, false, 0, 6)]
    [InlineData(14, IC.Havoc, IC.Thrash, false, 5, 11)]
    [InlineData(14, Uproar, IC.Rampage, false, 5, 10)]
    [InlineData(14, Uproar, IC.Thrash, false, 0, 6)]
    [InlineData(13, IC.Havoc, IC.Rampage, false, 0, 0)]
    [InlineData(13, IC.Havoc, IC.Thrash, false, 0, 0)]
    public void C08_AfterRecoveryOnlyTheNestedAttackHasGrown(int revision, int outer,
        int child, bool upgraded, int momentum, int expected)
    {
        using var profile = RunProfile.Use(RunProfile.For(outer == Uproar ? "defect" : "ironclad", revision));
        var c = P2CombatTable.Board(new CardInstance(outer, false, DeckOrigin: 0));
        c.DrawPile = [new(child, upgraded, DeckOrigin: 1,
            Enchantment: momentum > 0 ? Enchantment.Momentum : Enchantment.None, EnchantAmount: momentum)];
        if (child == IC.Thrash) c.Hand.Add(new(IC.StrikeIronclad, false, DeckOrigin: 2));
        c.PotionSlots[0] = BottledPotential;
        var session = P2CombatTable.WithCombat(c, revision);
        session.Apply(0, outer == Uproar ? 0 : -1);
        var played = Assert.Single(outer == Uproar ? c.DiscardPile : c.ExhaustPile, x => x.DefId == child);
        Assert.Equal(expected, played.BonusDamage);
        var parent = Assert.Single(c.DiscardPile, x => x.DefId == outer);
        Assert.Equal(revision == 14 ? 0 : child == IC.Thrash ? 6 : 5, parent.BonusDamage);
        Assert.Equal(0, c.PlayedCardBonusDamage);
        // Use the same real potion action for an exhausted card and for a discard.
        session.Apply(c.Hand.Count + 1, -1);
        Assert.Equal(0, c.PotionSlots[0]);
        int index = c.Hand.FindIndex(x => x.DeckOrigin == 1);
        Assert.InRange(index, 0, c.Hand.Count - 1);
        Assert.Equal(expected, c.Hand[index].BonusDamage);
        if (revision == 14)
        {
            int basis = child == IC.Thrash ? 4 : 9;
            var shown = P2CombatTable.CombatView(session).GetProperty("hand")[index];
            Assert.Equal(basis + expected, shown.GetProperty("damage").GetInt32());
        }
        int before = c.Enemies[0].Hp;
        session.Apply(index, 0);
        Assert.Equal(child == IC.Thrash ? 2 * (4 + expected) : 9 + expected, before - c.Enemies[0].Hp);
    }

    [Theory]
    [InlineData(IC.Havoc, CL.Bolas, Enchantment.Glam, false, 6)]
    [InlineData(IC.Havoc, CL.Bolas, Enchantment.Glam, true, 3)]
    [InlineData(IC.Havoc, IC.Rampage, Enchantment.Glam, false, 23)]
    [InlineData(IC.Havoc, IC.Rampage, Enchantment.Glam, true, 9)]
    [InlineData(IC.Havoc, IC.Rampage, Enchantment.Spiral, false, 23)]
    [InlineData(Uproar, CL.Bolas, Enchantment.Glam, false, 6)]
    [InlineData(Uproar, CL.Bolas, Enchantment.Glam, true, 3)]
    public void C08_RepeatsGrowOrReturnTheSameInnerCopy(int outer, int child,
        Enchantment enchantment, bool spent, int damage)
    {
        using var profile = RunProfile.Use(RunProfile.For(outer == Uproar ? "defect" : "ironclad", 14));
        var session = Encounter(14, outer, child);
        var c = session.Engine.State.ActiveCombat!;
        c.DrawPile[0] = new(child, false, Enchantment: enchantment, EnchantAmount: 1, EnchantSpent: spent);
        int direct = outer == Uproar ? Cards.Get(outer).BaseDamage * 2 : 0;
        session.Apply(0, outer == Uproar ? 0 : -1);
        Assert.Equal(damage + direct, 500 - c.Enemies[0].Hp);
        var played = Assert.Single(c.AllCards(), x => x.DefId == child && x.DeckOrigin < 0);
        if (enchantment == Enchantment.Glam) Assert.True(played.EnchantSpent);
        if (child == IC.Rampage)
            Assert.Equal(spent ? 5 : 10, played.BonusDamage);
        else
        {
            session.Apply(c.Hand.Count, -1);
            Assert.Equal(-1, Assert.Single(c.Hand, x => x.DefId == CL.Bolas).DeckOrigin);
            Assert.Equal(1, Assert.Single(c.ExhaustPile, x => x.DefId == CL.Bolas).DeckOrigin);
        }
    }

    [Fact]
    public void C08_InnerGrowthCannotEscapeThroughTwoNestedSkills()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var c = P2CombatTable.Board(new CardInstance(IC.Havoc, false, DeckOrigin: 0));
        c.DrawPile = [new(IC.Havoc, true, DeckOrigin: 1),
            new(IC.Rampage, false, DeckOrigin: 2, BonusDamage: 10,
                Enchantment: Enchantment.Momentum, EnchantAmount: 5)];
        var session = P2CombatTable.WithCombat(c);
        session.Apply(0, -1);
        Assert.Equal(19, 500 - c.Enemies[0].Hp);
        Assert.Equal(20, Assert.Single(c.ExhaustPile, x => x.DeckOrigin == 2).BonusDamage);
        Assert.Equal(0, Assert.Single(c.ExhaustPile, x => x.DeckOrigin == 1).BonusDamage);
        Assert.Equal(0, Assert.Single(c.DiscardPile).BonusDamage);
        Assert.False(c.AutoPlaying);
        Assert.Equal(0, c.PlayedCardBonusDamage);
    }
}
