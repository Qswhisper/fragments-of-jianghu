using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P1EnemyIntentTests
{
    static CombatState Combat(params EnemyState[] enemies) => new()
    {
        AscensionLevel = 0,
        PlayerHp = 200,
        PlayerMaxHp = 200,
        PlayerTurn = true,
        Enemies = [.. enemies]
    };

    static EnemyState Enemy(int id, int cycle, int amount, IntentType type = IntentType.Attack,
        int hits = 1) => new()
    {
        DefId = id,
        MoveIndex = cycle,
        Hp = 100,
        MaxHp = 100,
        CurrentIntent = new Intent(type, amount, hits)
    };

    [Fact]
    public void C01_ReadingTheR12FistFighterRepeatedlyPreservesTheTwoRecordedTurns()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 12));
        var run = new RunEngine();
        run.Reset("BR8000020");
        void Step(int action) =>
            Assert.Equal(0, run.Step(action, -1, out _, out _, out _));
        Step(1);
        Step(0);
        Step(1);
        var c = run.State.ActiveCombat!;
        Assert.Equal(91, c.PlayerHp);
        Assert.Equal(KE.Nibbit, Assert.Single(c.Enemies).DefId);
        Assert.Equal(12, Assert.Single(EnemyIntentForecast.Project(c)).Damage);
        Step(5);
        Assert.Equal(79, c.PlayerHp);
        int count = run.State.ActiveCombatRng!.CallCount;
        for (int i = 0; i < 3; i++)
        {
            var shown = Assert.Single(EnemyIntentForecast.Project(c));
            Assert.Equal(6, shown.Damage);
            Assert.Equal(6, shown.Block);
        }
        Assert.Equal(count, run.State.ActiveCombatRng.CallCount);
        Step(5);
        Assert.Equal(73, c.PlayerHp);
        Assert.Equal(6, c.Enemies[0].Block);
    }

    // Synthetic move offsets, including definitions that never enter a solo run.
    // The real selector supplies the move and branch. No HP reactions, old block
    // or passive plating are present in this baseline.
    [Theory]
    [InlineData(0)]
    [InlineData(8)]
    [InlineData(10)]
    public void C01_IsolatedAnnouncementsAgreeWithExecutionAcrossEnemyDefinitions(int level)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var ids = typeof(KE).GetFields().Where(f => f.IsLiteral && f.FieldType == typeof(int))
            .Select(f => (int)f.GetRawConstantValue()!).Distinct().ToArray();
        Assert.NotEmpty(ids);
        foreach (int id in ids)
        for (int move = 0; move < 8; move++)
        {
            var actor = Enemy(id, move, 0);
            var c = Combat(actor);
            c.PlayerHp = c.PlayerMaxHp = 100000;
            c.AscensionLevel = level;
            var rng = new CountingRandom(id * 8 + move);
            EnemyAI.ChooseIntents(c.Enemies, move, rng, ascension: level);
            var expected = actor.CurrentIntent;
            var shown = Assert.Single(EnemyIntentForecast.Project(c));
            Assert.Equal(expected, actor.CurrentIntent);
            if (expected.Type == IntentType.Unknown)
            {
                Assert.False(shown.Visible);
                continue;
            }
            EnemyAI.ExecuteIntent(actor, c, rng);
            Assert.True(shown.Visible && shown.Damage == c.PlayerMaxHp - c.PlayerHp
                && shown.Block == actor.Block,
                $"Id {id}, move {move}, level {level}: {expected}, predicted " +
                $"{shown.Damage}/{shown.Block}, actual {c.PlayerMaxHp - c.PlayerHp}/{actor.Block}");
        }
    }

    [Theory]
    [InlineData(KE.Crusher, 0, 12, 0)]
    [InlineData(KE.Crusher, 4, 12, 18)]
    [InlineData(KE.InfestedPrism, 1, 11, 11)]
    [InlineData(KE.InfestedPrism, 3, 8, 20)]
    [InlineData(KE.Nibbit, 1, 6, 6)]
    [InlineData(KE.Aeonglass, 0, 26, 33)]
    public void C01_TheChosenMoveAnnouncesItsOwnBlockOnly(int id, int cycle, int attack, int guard)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var actor = Enemy(id, cycle, attack);
        var c = Combat(actor);
        c.Turn = 2;
        actor.Block = 8;
        BuffSystem.Apply(actor.Buffs, BuffId.Plating, 4);
        BuffSystem.Apply(actor.Buffs, BuffId.TemporaryStrength, 2);
        var shown = Assert.Single(EnemyIntentForecast.Project(c));
        Assert.Equal(guard, shown.Block);
        Assert.Equal(attack, shown.Damage);
        Assert.DoesNotContain(shown.Effects, x => x.Id == "Strength");
        if (id == KE.InfestedPrism && cycle == 3)
            Assert.Contains(shown.Effects, x => x.Id == "VitalSpark" && x.Amount == 2);
        EnemyAI.ExecuteIntent(actor, c, new CountingRandom(5));
        Assert.Equal(8 + guard + 3, actor.Block); // old guard + move + decayed plating
        Assert.Equal(2, BuffSystem.Get(actor.Buffs, BuffId.Strength));
    }

    [Theory]
    [InlineData(12, KE.KnowledgeDemon, 3, 0, 40, 30, 11, 2)]
    [InlineData(13, KE.KnowledgeDemon, 7, 9, 95, 30, 13, 3)]
    [InlineData(13, KE.KnowledgeDemon, 14, 0, 100, 30, 11, 2)]
    [InlineData(12, KE.WaterfallGiant, 3, 7, 40, 10, 0, 3)]
    [InlineData(13, KE.WaterfallGiant, 3, 8, 95, 15, 0, 3)]
    [InlineData(13, KE.WaterfallGiant, 8, 10, 100, 15, 0, 3)]
    public void C01_AnnounceTheMoveHealBeforeCappingItToLostHealth(
        int revision, int id, int move, int level, int hp, int amount, int damage, int gain)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision, level));
        var actor = Enemy(id, move, 0);
        actor.Hp = hp;
        var c = Combat(actor);
        c.AscensionLevel = level;
        var rng = new CountingRandom(41);
        EnemyAI.ChooseIntents(c.Enemies, move, rng, ascension: level);
        var power = id == KE.KnowledgeDemon ? BuffId.Strength : BuffId.SteamEruption;
        for (int i = 0; i < 2; i++)
        {
            var shown = Assert.Single(EnemyIntentForecast.Project(c));
            Assert.Equal(damage, shown.Damage);
            Assert.Equal(new EnemyIntentEffect("heal", "Heal", amount, "enemy", 0),
                Assert.Single(shown.Effects, e => e.Kind == "heal"));
            Assert.Contains(shown.Effects, e => e.Id == power.ToString() && e.Amount == gain);
            Assert.Equal(hp, actor.Hp);
            Assert.Empty(actor.Buffs);
        }
        EnemyAI.ExecuteIntent(actor, c, rng);
        Assert.Equal(Math.Min(actor.MaxHp, hp + amount), actor.Hp);
        Assert.Equal(200 - damage, c.PlayerHp);
        Assert.Equal(gain, BuffSystem.Get(actor.Buffs, power));
    }

    [Fact]
    public void C01_HealingDoesNotLeakToOtherMovesActorsOrNewCreatures()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var egg = Enemy(KE.ToughEgg, 0, 0, IntentType.Buff);
        egg.Hp = 1;
        BuffSystem.Apply(egg.Buffs, BuffId.Hatch, 1);
        var c = Combat(Enemy(KE.WaterfallGiant, 0, 15, IntentType.Buff),
            Enemy(KE.KnowledgeDemon, 3, 11), egg, Enemy(KE.KnowledgeDemon, 1, 17),
            Enemy(KE.KnowledgeDemon, 3, 0, IntentType.Unknown),
            Enemy(KE.WaterfallGiant, 3, 10, IntentType.Buff));
        BuffSystem.Apply(c.Enemies[5].Buffs, BuffId.Reviving, 1);
        var shown = EnemyIntentForecast.Project(c);
        Assert.Equal(new EnemyIntentEffect("heal", "Heal", 30, "enemy", 1),
            Assert.Single(shown.SelectMany(f => f.Effects), e => e.Kind == "heal"));
        Assert.False(shown[4].Visible);
        Assert.False(shown[5].Visible);
        Assert.Equal(1, egg.Hp);
        Assert.True(BuffSystem.Has(egg.Buffs, BuffId.Hatch));
    }

    [Theory]
    [InlineData(12, 0)]
    [InlineData(13, 1)]
    [InlineData(13, 2)]
    public void C01_TheftAnnouncesTheAttemptOnlyAndNeverRollsForACard(int revision, int size)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var thief = Enemy(KE.ThievingHopper, 0, 17);
        var c = Combat(thief, Enemy(KE.ThievingHopper, 2, 14));
        if (size > 0) c.DrawPile = [new(472, false)];
        if (size > 1) c.DiscardPile = [new(131, false)];
        var rng = c.CardGenerationRng = new CountingRandom(15);
        for (int i = 0; i < 2; i++)
        {
            var shown = EnemyIntentForecast.Project(c);
            Assert.Equal(new EnemyIntentEffect("stealCard", "", 1, "player"), Assert.Single(shown[0].Effects));
            Assert.DoesNotContain(shown[1].Effects, x => x.Kind == "stealCard");
            Assert.Equal(size, c.DrawPile.Count + c.DiscardPile.Count);
            Assert.Null(thief.StolenCard);
            Assert.Equal(0, rng.CallCount);
        }
        EnemyAI.ExecuteIntent(thief, c, new CountingRandom(5));
        Assert.Equal(Math.Min(size, 1), rng.CallCount);
        Assert.Equal(size > 0, thief.StolenCard != null);
        Assert.Equal(Math.Max(0, size - 1), c.DrawPile.Count + c.DiscardPile.Count);
    }

    [Theory]
    [InlineData(0, 0)]
    [InlineData(4, 17)]
    [InlineData(8, 27)]
    [InlineData(8, 57)]
    public void C01_ForcedChoiceAndGoldTheftAreActSpecificAndReadOnly(int cycle, int gold)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var demon = Enemy(KE.KnowledgeDemon, cycle, 0, IntentType.Debuff);
        var c = Combat(demon, Enemy(KE.GremlinMerc, 0, 5), Enemy(KE.GremlinMerc, 0, 5));
        c.PlayerGold = gold;
        c.PlayerBlock = 80;
        var shown = EnemyIntentForecast.Project(c);
        Assert.Equal(new EnemyIntentEffect("choice", "CurseOfKnowledge", 2, "player"),
            Assert.Single(shown[0].Effects));
        Assert.Null(c.PendingSelection);
        Assert.Equal(gold, c.PlayerGold);
        for (int i = 1; i < 3; i++)
        {
            var expected = Math.Min(20, c.PlayerGold);
            Assert.Equal(expected, shown[i].Effects.Where(e => e.Kind == "stealGold").Sum(e => e.Amount));
            Assert.DoesNotContain(shown[i].Effects, e => e.Kind == "choice");
            EnemyAI.ExecuteIntent(c.Enemies[i], c, new CountingRandom(7));
            Assert.Equal(expected, c.Enemies[i].StolenGold);
        }
        EnemyAI.ExecuteIntent(demon, c, new CountingRandom(9));
        Assert.Equal(CardSelectionKind.CurseOfKnowledge, c.PendingSelection!.Kind);
        Assert.Equal(2, c.PendingSelection.Candidates.Count);
    }

    [Fact]
    public void C01_StatusCardsBelongToTheirMoveAndDoNotRevealPlayerDraws()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var c = Combat(Enemy(KE.Noisebot, 0, 1, IntentType.Debuff), Enemy(KE.Nibbit, 0, 10));
        c.Relics = [new(RelicEffects.CentennialPuzzle), new(RelicEffects.SelfFormingClay)];
        c.DrawPile = [new(472, false), new(131, false), new(30, false)];
        var shown = EnemyIntentForecast.Project(c);
        Assert.Equal(2, shown[0].Effects.Length);
        Assert.Contains(shown[0].Effects, x => x.Kind == "card" && x.Pile == "draw" && x.Amount == 1);
        Assert.Contains(shown[0].Effects, x => x.Kind == "card" && x.Pile == "discard" && x.Amount == 1);
        Assert.Empty(shown[1].Effects);
        Assert.Empty(c.Hand);
        Assert.Empty(c.DiscardPile);
        Assert.Equal(3, c.DrawPile.Count);
        Assert.All(c.Relics, r => Assert.Equal(0, r.Counter));
    }

    [Theory]
    [InlineData(12)]
    [InlineData(13)]
    public void C01_HiddenAndInactiveEnemiesNeverAnnounceActions(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var c = Combat(Enemy(KE.Mawler, 0, 3, IntentType.Unknown),
            Enemy(KE.TheObscura, 1, 3, IntentType.Buff),
            Enemy(KE.InfestedPrism, 3, 8), Enemy(KE.Crusher, 4, 12), Enemy(KE.Nibbit, 0, 10));
        BuffSystem.Apply(c.Enemies[1].Buffs, BuffId.Stunned, 1);
        BuffSystem.Apply(c.Enemies[2].Buffs, BuffId.Reviving, 1);
        c.Enemies[3].Hp = 0;
        var shown = EnemyIntentForecast.Project(c);
        Assert.All(shown.Take(4), x =>
        {
            Assert.False(x.Visible);
            Assert.False(x.Attacks);
            Assert.Empty(x.Effects);
            Assert.Equal(0, x.Block);
        });
        Assert.Equal(10, shown[4].Damage);
    }

    [Fact]
    public void C01_RandomSummonsCannotConsumeLiveStreamsReindexActorsOrEmitCombatFrames()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var actor = Enemy(KE.Fabricator, 0, 0, IntentType.Buff);
        var guard = Enemy(KE.Guardbot, 0, 15, IntentType.Defend);
        var c = Combat(actor, guard);
        c.AiRng = new CountingRandom(941);
        c.NicheHpRng = new CountingRandom(713);
        var previous = CombatEngine.ReferenceObserver;
        int calls = 0;
        Action<string, CombatState, EnemyState?> count = (_, _, _) => calls++;
        try
        {
            CombatEngine.ReferenceObserver = count;
            for (int pass = 0; pass < 2; pass++)
            {
                var shown = EnemyIntentForecast.Project(c);
                Assert.Equal(2, shown.Length);
                Assert.Contains(shown[0].Effects, x => x.Kind == "summon" && x.Id == "" && x.Amount == 2);
                Assert.Equal(0, shown[1].Block);
                Assert.Contains(shown[1].Effects, x => x.Kind == "block" && x.EnemyIndex == 0 && x.Amount == 15);
                Assert.Same(count, CombatEngine.ReferenceObserver);
            }
            Assert.Equal(0, calls);
        }
        finally { CombatEngine.ReferenceObserver = previous; }
        Assert.Equal(new[] { actor, guard }, c.Enemies);
        Assert.Equal(0, actor.Block);
        Assert.Equal(0, actor.LastSpawnedDefId);
        Assert.Equal(0, ((CountingRandom)c.AiRng).CallCount);
        Assert.Equal(0, c.NicheHpRng.CallCount);
    }

    [Theory]
    [InlineData(0, 2)]
    [InlineData(2, 2)]
    [InlineData(3, 5)]
    public void C06_CurrentCardCountChangesThePreBlockHitAtEndTurn(int played, int expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var c = Combat(Enemy(KE.Nibbit, 0, 9, hits: 3));
        c.Relics = [new(RelicEffects.PaperKrane), new(RelicEffects.DiamondDiadem)];
        c.CardsPlayedThisTurn = played;
        c.PlayerBlock = 6;
        BuffSystem.Apply(c.Enemies[0].Buffs, BuffId.Weak, 1);
        var shown = Assert.Single(EnemyIntentForecast.Project(c));
        Assert.Equal(played <= 2, shown.IfEndNow);
        Assert.Equal(3, shown.Hits);
        Assert.Equal(expected, shown.PerHit);
        Assert.Equal(new[] { expected, expected, expected }, shown.HitDamage);
        Assert.Equal(3 * expected, shown.Damage);
        Assert.False(BuffSystem.Has(c.PlayerBuffs, BuffId.DiamondDiadem));
        CombatEngine.Step(c, c.Hand.Count, new CountingRandom(54));
        Assert.Equal(200 - (3 * expected - 6), c.PlayerHp);
    }

    [Theory]
    [InlineData(true, 15)]
    [InlineData(false, 10)]
    public void C06_VulnerabilityAffectsOnlyLaterAttacks(bool debuffFirst, int expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var debuff = Enemy(KE.Mawler, 0, 3, IntentType.Debuff);
        var attacker = Enemy(KE.Nibbit, 0, 10);
        var c = debuffFirst ? Combat(debuff, attacker) : Combat(attacker, debuff);
        var shown = EnemyIntentForecast.Project(c);
        Assert.Equal(expected, shown[debuffFirst ? 1 : 0].Damage);
        Assert.Contains(shown[debuffFirst ? 0 : 1].Effects, e => e.Id == "Vulnerable" && e.Amount == 3);
        Assert.Empty(c.PlayerBuffs);
        CombatEngine.Step(c, c.Hand.Count, new CountingRandom(7));
        Assert.Equal(200 - expected, c.PlayerHp);
    }

    [Theory]
    [InlineData(4, 1)]
    [InlineData(5, 0)]
    public void C06_LastPointOfColossusAndVulnerabilityAppliesBeforeTick(int shield, int lost)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var c = Combat(Enemy(KE.Nibbit, 0, 10));
        c.PlayerBlock = shield;
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Colossus, 1);
        BuffSystem.Apply(c.Enemies[0].Buffs, BuffId.Vulnerable, 1);
        Assert.Equal(5, Assert.Single(EnemyIntentForecast.Project(c)).Damage);
        CombatEngine.Step(c, c.Hand.Count, new CountingRandom(7));
        Assert.Equal(200 - lost, c.PlayerHp);
    }
}
