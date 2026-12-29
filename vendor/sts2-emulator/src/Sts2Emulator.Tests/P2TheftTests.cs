using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P2TheftTests
{
    static Session Encounter(int revision = 14, params int[] deck)
    {
        var session = new Session("ironclad", "BR8000070", $"kgame-wuxia-0.107.1-r{revision}");
        var run = session.Engine;
        run.Reset(session.Seed);
        run.State.CurrentNodeType = run.State.LastResolvedRoomType = RunConstants.NodeNormal;
        run.State.NeowAwaitingProceed = false;
        if (deck.Length == 0)
            deck = Enumerable.Range(0, 23).Select(i => i % 2 == 0 ? IC.StrikeIronclad : -IC.StrikeIronclad).ToArray();
        Assert.Equal(0, run.StartCombat(deck, (int)CombatFactory.ActOneEncounter.ThievingHopper,
            [], 200, 200, [], 99));
        return session;
    }

    static void End(Session s) => s.Apply(s.Engine.State.ActiveCombat!.Hand.Count, -1);

    static JsonElement EnemyShown(Session s) =>
        JsonSerializer.SerializeToElement(s.View(), RunApi.Json).GetProperty("combat").GetProperty("enemies")[0];

    // Same seed, actual combat shuffle, theft, enemy moves and reward path.
    [Theory]
    [InlineData(14, "strike", 23)]
    [InlineData(14, "poison", 23)]
    [InlineData(14, "lightning", 23)]
    [InlineData(14, "escape", 22)]
    [InlineData(13, "strike", 24)]
    [InlineData(13, "escape", 23)]
    public void OnlyActualEscapeChangesTheRunDeck(int revision, string finish, int count)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var session = Encounter(revision);
        var state = session.Engine.State;
        var combat = state.ActiveCombat!;
        var hopper = Assert.Single(combat.Enemies);
        var initial = state.Deck.ToArray();
        Assert.False(EnemyShown(session).TryGetProperty("stolenCard", out _));
        End(session);
        var taken = hopper.StolenCard!.Value;
        Assert.InRange(taken.DeckOrigin, 0, initial.Length - 1);
        Assert.Equal(initial[taken.DeckOrigin].Upgraded, taken.Upgraded);
        Assert.Equal(initial, state.Deck);
        Assert.DoesNotContain(combat.AllCards(), c => c.DeckOrigin == taken.DeckOrigin);
        int generation = combat.CardGenerationRng!.CallCount;
        var shown = EnemyShown(session);
        Assert.Equal(revision >= 14, shown.TryGetProperty("stolenCard", out var shownCard));
        if (revision >= 14)
        {
            Assert.True(shown.GetProperty("stolenPermanent").GetBoolean());
            Assert.False(shown.GetProperty("escapeNext").GetBoolean());
            Assert.Equal(taken.DefId, shownCard.GetProperty("id").GetInt32());
            Assert.Equal(taken.Upgraded, shownCard.GetProperty("upgraded").GetBoolean());
        }
        Assert.Equal(generation, combat.CardGenerationRng.CallCount);
        if (finish == "strike")
        {
            hopper.Hp = 1;
            session.Apply(0, 0);
        }
        else
        {
            for (int i = 2; i <= 4; i++)
            {
                End(session);
                if (revision >= 14)
                    Assert.Equal(i == 4, EnemyShown(session).GetProperty("escapeNext").GetBoolean());
            }
            if (finish != "escape")
            {
                hopper.Hp = 1;
                if (finish == "poison")
                    BuffSystem.Apply(hopper.Buffs, BuffId.Poison, 1);
                else
                    combat.Orbs = [new(OrbType.Lightning)];
            }
            End(session);
        }
        Assert.True(state.LastPlayerWon);
        Assert.Equal(RunPhase.RelicReward, state.Phase);
        Assert.Equal(finish == "escape", hopper.Escaped);
        Assert.Equal(count, state.Deck.Count);
        if (revision >= 14)
        {
            Assert.Null(hopper.StolenCard);
            Assert.Empty(combat.StolenBackCards);
            var expected = initial.Where((_, i) => finish != "escape" || i != taken.DeckOrigin);
            Assert.Equal(expected, state.Deck);
        }
    }

    [Fact]
    public void ReplayAndRepeatedTheftKeepTheSameOriginal()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var first = Encounter();
        var replayed = Encounter();
        End(first);
        foreach (var move in first.Actions)
            replayed.Apply(move.Action, move.Target);
        Assert.Equal(EnemyShown(first).GetRawText(), EnemyShown(replayed).GetRawText());
        var before = first.Engine.State.Deck.ToArray();
        foreach (var session in new[] { first, replayed })
        {
            var s = session.Engine.State;
            var thief = s.ActiveCombat!.Enemies[0];
            int slot = thief.StolenCard!.Value.DeckOrigin;
            // Capture the unchanged original once, then take it in another fight.
            thief.Hp = 1;
            session.Apply(0, 0);
            Assert.Equal(before, s.Deck);
            Assert.Equal(0, session.Engine.StartCombat(
                s.Deck.Select(c => c.Upgraded ? -c.DefId : c.DefId).ToArray(),
                (int)CombatFactory.ActOneEncounter.ThievingHopper, [], 200, 200, [], 99));
            var next = s.ActiveCombat!;
            var same = next.AllCards().Single(c => c.DeckOrigin == slot);
            next.Hand.RemoveAll(c => c.DeckOrigin == slot);
            Steal(next, next.Enemies[0], same);
            Escape(next, next.Enemies[0]);
            session.Engine.SyncAfterCombatForTest();
            Assert.Equal(before.Where((_, i) => i != slot), s.Deck);
        }
        Assert.Equal(first.Engine.State.Deck, replayed.Engine.State.Deck);
    }

    [Fact]
    public void ImminentEscapeRequiresItsPublicTimerAndAnActorAbleToMove()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Encounter();
        End(session);
        var thief = session.Engine.State.ActiveCombat!.Enemies[0];
        thief.MoveIndex = 4;
        Assert.False(EnemyAI.EscapeAnnounced(thief));
        BuffSystem.Remove(thief.Buffs, BuffId.EscapeArtist);
        Assert.False(EnemyAI.EscapeAnnounced(thief));
        BuffSystem.Apply(thief.Buffs, BuffId.EscapeArtist, 1);
        Assert.True(EnemyAI.EscapeAnnounced(thief));
        BuffSystem.Apply(thief.Buffs, BuffId.Stunned, 1);
        Assert.False(EnemyAI.EscapeAnnounced(thief));
        WuxiaRules.ReplaceMember(thief);
        Assert.False(EnemyShown(session).TryGetProperty("stolenCard", out _));
    }

    static void Steal(CombatState c, EnemyState thief, CardInstance card)
    {
        c.DrawPile.Clear();
        c.DiscardPile.Clear();
        c.DiscardPile.Add(card);
        thief.CurrentIntent = new(IntentType.Attack, 1);
        thief.MoveIndex = 0;
        EnemyAI.ExecuteIntent(thief, c, new Random(1));
        Assert.Equal(card, thief.StolenCard);
    }

    static void Escape(CombatState c, EnemyState thief)
    {
        thief.MoveIndex = 4;
        thief.CurrentIntent = new(IntentType.Unknown, 0);
        EnemyAI.ExecuteIntent(thief, c, new Random(1));
        Assert.True(thief.Escaped);
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, true)]
    [InlineData(false, false)]
    [InlineData(true, false)]
    public void DeathOrEscapeIsIndependentOfToothAndTemporaryCards(bool temporary, bool escape)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Encounter(14, IC.StrikeIronclad, IC.StrikeIronclad, -IC.StrikeIronclad);
        var run = session.Engine;
        var s = run.State;
        var c = s.ActiveCombat!;
        var thief = c.Enemies[0];
        s.PaelsToothCards.Add(new(IC.DefendIronclad, false));
        s.Deck[0] = s.Deck[0] with { Enchantment = Enchantment.Sharp, EnchantAmount = 1 };
        s.Deck[1] = s.Deck[1] with { Enchantment = Enchantment.Sharp, EnchantAmount = 3 };
        var before = s.Deck.ToArray();
        c.Hand.RemoveAll(x => x.DeckOrigin == 1);
        var combatCopy = before[1] with { DeckOrigin = temporary ? -1 : 1, Upgraded = true };
        Steal(c, thief, combatCopy);
        var view = EnemyShown(session);
        Assert.Equal(!temporary, view.GetProperty("stolenPermanent").GetBoolean());
        var held = view.GetProperty("stolenCard");
        Assert.Equal(temporary, held.GetProperty("upgraded").GetBoolean());
        Assert.Equal(3, held.GetProperty("enchantAmount").GetInt32());
        if (escape)
        {
            thief.MoveIndex = 4;
            thief.CurrentIntent = new(IntentType.Unknown, 0);
            End(session);
        }
        else
        {
            thief.Hp = 1;
            session.Apply(0, 0);
        }
        Assert.True(s.LastPlayerWon);
        Assert.Empty(s.PaelsToothCards);
        Assert.Equal(new CardInstance(IC.DefendIronclad, true), s.Deck[^1]);
        Assert.Equal(before.Where((_, i) => temporary || !escape || i != 1), s.Deck.SkipLast(1));
    }

    [Fact]
    public void CommitUsesActualEscapesAcrossRosterChangesAndGrowthOnlyOnce()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var run = Encounter(14, IC.StrikeIronclad, IC.DefendIronclad, -IC.StrikeIronclad, 216).Engine;
        var s = run.State;
        var c = s.ActiveCombat!;
        s.Deck[1] = s.Deck[1] with { Enchantment = Enchantment.Goopy, EnchantAmount = 2 };
        c.GoopyGrowth[1] = 4;
        c.GeneticAlgorithmGrowth = new() { [3] = 5 };
        var initial = s.Deck.ToArray();
        var thief = c.Enemies[0];
        Steal(c, thief, initial[1] with { DeckOrigin = 1 });
        WuxiaRules.ReplaceMember(thief);
        Assert.Null(EnemyAI.HeldCard(thief));
        Escape(c, thief);
        foreach (var slot in new[] { 0, 2 })
        {
            var other = new EnemyState { DefId = KE.ThievingHopper, Hp = 30, MaxHp = 30 };
            c.Enemies.Add(other);
            Steal(c, other, initial[slot] with { DeckOrigin = slot });
            Escape(c, other);
            c.Enemies.Remove(other);
        }
        var fork = run.Clone();
        run.SyncAfterCombatForTest();
        run.SyncAfterCombatForTest();
        Assert.Equal(initial, fork.State.Deck);
        Assert.Equal(new[] { initial[1] with { EnchantAmount = 6 }, initial[3] with { BonusBlock = 5 } }, s.Deck);
        fork.SyncAfterCombatForTest();
        Assert.Equal(s.Deck, fork.State.Deck);
    }

    [Theory]
    [InlineData(14, RelicEffects.MusicBox)]
    [InlineData(14, RelicEffects.BurningSticks)]
    [InlineData(13, RelicEffects.MusicBox)]
    [InlineData(13, RelicEffects.BurningSticks)]
    public void RelicCopiesRetainTheirStatsButCannotLoseTheRunOriginal(int revision, int relic)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        bool attack = relic == RelicEffects.MusicBox;
        var session = Encounter(revision, attack ? -IC.StrikeIronclad : -IC.DefendIronclad);
        var s = session.Engine.State;
        var c = s.ActiveCombat!;
        var thief = Assert.Single(c.Enemies);
        var initial = Assert.Single(s.Deck);
        var original = Assert.Single(c.Hand);
        Assert.Equal(0, original.DeckOrigin);
        c.Relics.Add(new(relic));
        if (attack) session.Apply(0, 0);
        else
        {
            c.Hand.Clear();
            CardEffects.ExhaustCard(c, original);
        }
        var copy = Assert.Single(c.Hand);
        Assert.Equal(original.DefId, copy.DefId);
        Assert.True(copy.Upgraded);
        Assert.Equal(attack, copy.EtherealForCombat);
        Assert.Equal(0, Assert.Single(attack ? c.DiscardPile : c.ExhaustPile).DeckOrigin);
        Assert.Equal(revision >= 14 ? -1 : 0, copy.DeckOrigin);
        if (revision < 14) return;

        // Play the copy before Ethereal can exhaust it. Isolate it as the
        // thief's sole discard candidate without touching the run original.
        session.Apply(0, attack ? 0 : -1);
        var discarded = Assert.Single(c.DiscardPile, x => x.DeckOrigin < 0);
        Steal(c, thief, discarded);
        Assert.False(EnemyShown(session).GetProperty("stolenPermanent").GetBoolean());
        Escape(c, thief);
        session.Engine.SyncAfterCombatForTest();
        Assert.Equal(initial, Assert.Single(s.Deck));
    }

    [Theory]
    [InlineData(14)]
    [InlineData(13)]
    public void HistoryCourseReplaysTheEffectWithoutWageringTheOriginal(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var session = Encounter(revision, -IC.StrikeIronclad);
        var s = session.Engine.State;
        var c = s.ActiveCombat!;
        var thief = Assert.Single(c.Enemies);
        thief.Hp = thief.MaxHp = 300;
        thief.MoveIndex = 1;
        var initial = Assert.Single(s.Deck);
        c.Relics.Add(new(RelicEffects.HistoryCourse));
        session.Apply(0, 0);
        int afterFirst = thief.Hp;
        End(session);
        Assert.True(thief.Hp < afterFirst);
        var cards = c.AllCards().Where(x => x.DefId == IC.StrikeIronclad).ToArray();
        Assert.Equal(2, cards.Length);
        Assert.All(cards, card => Assert.True(card.Upgraded));
        Assert.Equal(revision >= 14 ? new[] { -1, 0 } : new[] { 0, 0 }, cards.Select(x => x.DeckOrigin).Order());
        if (revision < 14) return;
        var copy = Assert.Single(cards, x => x.DeckOrigin < 0);
        c.Hand.Remove(copy);
        Steal(c, thief, copy);
        Assert.False(EnemyShown(session).GetProperty("stolenPermanent").GetBoolean());
        Escape(c, thief);
        session.Engine.SyncAfterCombatForTest();
        Assert.Equal(initial, Assert.Single(s.Deck));
    }

    [Theory]
    [InlineData(CL.Bolas, false)]
    [InlineData(CL.ThrummingHatchet, false)]
    [InlineData(CL.Bolas, true)]
    [InlineData(CL.ThrummingHatchet, true)]
    public void CardDueBackFollowsItsOriginalThroughARealEnemyTurn(int id, bool stolen)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Encounter(14, -id);
        var s = session.Engine.State;
        var c = s.ActiveCombat!;
        var thief = Assert.Single(c.Enemies);
        thief.Hp = thief.MaxHp = 300;
        if (!stolen) thief.MoveIndex = 1;
        var initial = Assert.Single(s.Deck);
        session.Apply(0, 0);
        Assert.Single(c.ReturnToHandBeforeDraw);
        End(session);
        Assert.Empty(c.ReturnToHandBeforeDraw);
        Assert.Equal(stolen, thief.StolenCard.HasValue);
        if (stolen)
        {
            Assert.DoesNotContain(c.AllCards(), x => x.DeckOrigin == 0);
            Assert.True(EnemyShown(session).GetProperty("stolenPermanent").GetBoolean());
            Assert.Equal(0, thief.StolenCard!.Value.DeckOrigin);
            Escape(c, thief);
            session.Engine.SyncAfterCombatForTest();
            Assert.Empty(s.Deck);
        }
        else
        {
            var returned = Assert.Single(c.Hand, x => x.DefId == id);
            Assert.True(returned.Upgraded);
            Assert.Equal(0, returned.DeckOrigin);
            Assert.Single(c.AllCards(), x => x.DeckOrigin == 0);
            Assert.Equal(initial, Assert.Single(s.Deck));
        }
    }

    [Theory]
    [InlineData(CL.Bolas)]
    [InlineData(CL.ThrummingHatchet)]
    public void IdenticalTemporaryAndPermanentAttacksReturnOnlyTheirOwnInstances(int id)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Encounter(14, id, id, id);
        var c = session.Engine.State.ActiveCombat!;
        var thief = Assert.Single(c.Enemies);
        thief.Hp = thief.MaxHp = 300;
        thief.MoveIndex = 1;
        c.Energy = 10;
        // Two independent temporary copies, a repeated resolution, and the
        // same face on several other piles. None grants an extra return.
        c.Hand = [new(id, false, DeckOrigin: 0), new(id, false, BonusDamage: 1), new(id, false, BonusDamage: 2)];
        c.ExhaustPile = [new(id, false, DeckOrigin: 1), new(id, false, BonusDamage: 3)];
        c.DrawPile = [new(id, false, DeckOrigin: 2)];
        BuffSystem.Apply(c.PlayerBuffs, BuffId.OneTwoPunch, 1);
        for (int i = 0; i < 3; i++) session.Apply(0, 0);
        End(session);
        Assert.Equal(6, c.AllCards().Count(x => x.DefId == id));
        Assert.Equal(new[] { 0, 1, 2 }, c.AllCards().Where(x => x.DeckOrigin >= 0).Select(x => x.DeckOrigin).Order());
        Assert.Equal(new[] { 1, 2 }, c.Hand.Where(x => x.DefId == id && x.DeckOrigin < 0).Select(x => x.BonusDamage).Order());
        Assert.Equal(new[] { 0, 3 }, c.ExhaustPile.Select(x => x.BonusDamage).Order());
        Assert.Empty(c.ReturnToHandBeforeDraw);
    }

    [Theory]
    [InlineData(CL.Bolas)]
    [InlineData(CL.ThrummingHatchet)]
    public void WhenTwoCopiesAreDueBackOnlyTheUnstolenOneReturns(int id)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Encounter(14, id);
        var s = session.Engine.State;
        var c = s.ActiveCombat!;
        var thief = Assert.Single(c.Enemies);
        thief.Hp = thief.MaxHp = 300;
        c.Relics.Add(new(RelicEffects.MusicBox));
        session.Apply(0, 0);
        Assert.Equal(-1, Assert.Single(c.Hand).DeckOrigin);
        session.Apply(0, 0);
        End(session);
        Assert.True(thief.StolenCard.HasValue);
        bool lost = thief.StolenCard!.Value.DeckOrigin == 0;
        var other = Assert.Single(c.AllCards(), x => x.DefId == id);
        Assert.Equal(lost ? -1 : 0, other.DeckOrigin);
        Assert.Equal(lost, EnemyShown(session).GetProperty("stolenPermanent").GetBoolean());
        Escape(c, thief);
        session.Engine.SyncAfterCombatForTest();
        Assert.Equal(lost ? 0 : 1, s.Deck.Count);
    }

    [Fact]
    public void NestedHatchetReturnsThePlayedTemporaryCardFromExhaust()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = Encounter(14, IC.Havoc, CL.ThrummingHatchet);
        var c = session.Engine.State.ActiveCombat!;
        var thief = Assert.Single(c.Enemies);
        thief.Hp = thief.MaxHp = 300;
        thief.MoveIndex = 1;
        c.Hand = [new(IC.Havoc, false, DeckOrigin: 0)];
        c.ExhaustPile = [new(CL.ThrummingHatchet, false, DeckOrigin: 1)];
        c.DrawPile = [new(CL.ThrummingHatchet, false, BonusDamage: 4)];
        session.Apply(0, -1);
        Assert.Equal(2, c.ExhaustPile.Count(x => x.DefId == CL.ThrummingHatchet));
        End(session);
        var returned = Assert.Single(c.Hand, x => x.DefId == CL.ThrummingHatchet);
        Assert.Equal(-1, returned.DeckOrigin);
        Assert.Equal(4, returned.BonusDamage);
        Assert.Equal(1, Assert.Single(c.ExhaustPile, x => x.DefId == CL.ThrummingHatchet).DeckOrigin);
    }

    [Fact]
    public void StaleOrTransformedCopiesAndProtectedCardsCannotRemoveADeckSlot()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var run = Encounter(14, IC.StrikeIronclad, IC.AscendersBane).Engine;
        var s = run.State;
        var c = s.ActiveCombat!;
        var before = s.Deck.ToArray();
        var thief = c.Enemies[0];
        c.DrawPile.Clear();
        c.DiscardPile = [before[1] with { DeckOrigin = 1 }];
        EnemyAI.ExecuteIntent(thief, c, new Random(1));
        Assert.Null(thief.StolenCard);
        Assert.Single(c.DiscardPile);
        Assert.Null(RunRewardGenerator.OriginalOfTheft(s, new(IC.DefendIronclad, false, DeckOrigin: 0)));
        Assert.Null(RunRewardGenerator.OriginalOfTheft(s, before[0] with { DeckOrigin = 2 }));
        Steal(c, thief, new(IC.DefendIronclad, false));
        Escape(c, thief);
        run.SyncAfterCombatForTest();
        Assert.Equal(before, s.Deck);
    }
}
