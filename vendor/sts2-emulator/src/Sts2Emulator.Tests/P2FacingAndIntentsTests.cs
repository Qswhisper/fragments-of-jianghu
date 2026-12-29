using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P2FacingAndIntentsTests
{
    static EnemyState Attacker(int damage) => new()
    {
        DefId = KE.Nibbit, Hp = 100, MaxHp = 100,
        CurrentIntent = new(IntentType.Attack, damage),
    };

    static CombatState BetweenEnemies(int facing, int card, bool all)
    {
        var c = P2CombatTable.Board(new CardInstance(card, false));
        c.Enemies = [Attacker(6), Attacker(10)];
        BuffSystem.Apply(c.Enemies[0].Buffs, BuffId.BackAttackLeft, 1);
        BuffSystem.Apply(c.Enemies[1].Buffs, BuffId.BackAttackRight, 1);
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Surrounded, facing);
        if (all)
            BuffSystem.Apply(c.PlayerBuffs, card == 430 ? BuffId.FanOfKnives : BuffId.SeekingEdge, 1);
        return c;
    }

    static int[] Incoming(JsonElement view) => view.GetProperty("enemies").EnumerateArray()
        .Select(e => e.GetProperty("intent").GetProperty("damage").GetInt32()).ToArray();

    [Theory]
    [InlineData(430, false, RunConstants.FacingRight)]
    [InlineData(430, false, RunConstants.FacingLeft)]
    [InlineData(430, true, RunConstants.FacingRight)]
    [InlineData(430, true, RunConstants.FacingLeft)]
    [InlineData(448, false, RunConstants.FacingRight)]
    [InlineData(448, false, RunConstants.FacingLeft)]
    [InlineData(448, true, RunConstants.FacingRight)]
    [InlineData(448, true, RunConstants.FacingLeft)]
    public void C11_EffectiveRangeAgreesWithInputFacingAndNextAttack(int card, bool all, int facing)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        foreach (int choice in new[] { -1, 0, 1 })
        {
            var c = BetweenEnemies(facing, card, all);
            var session = P2CombatTable.WithCombat(c);
            var view = P2CombatTable.CombatView(session);
            var hand = view.GetProperty("hand")[0];
            Assert.Equal(all ? "AllEnemies" : "AnyEnemy", hand.GetProperty("target").GetString());
            if (card == 448) Assert.Equal(all, hand.GetProperty("blade").GetProperty("allEnemies").GetBoolean());
            if (!all && choice < 0)
            {
                Assert.Throws<InvalidOperationException>(() => session.Apply(0, choice));
                Assert.Equal(0, session.Revision);
                Assert.Equal(facing, BuffSystem.Get(c.PlayerBuffs, BuffId.Surrounded));
                continue;
            }
            session.Apply(0, choice);
            int damage = card == 430 ? 4 : 10;
            Assert.Equal(all || choice == 0 ? 100 - damage : 100, c.Enemies[0].Hp);
            Assert.Equal(all || choice == 1 ? 100 - damage : 100, c.Enemies[1].Hp);
            int after = all ? facing : choice == 0 ? RunConstants.FacingLeft : RunConstants.FacingRight;
            Assert.Equal(after, BuffSystem.Get(c.PlayerBuffs, BuffId.Surrounded));
            var expected = after == RunConstants.FacingRight ? new[] { 9, 10 } : new[] { 6, 15 };
            Assert.Equal(expected, Incoming(P2CombatTable.CombatView(session)));
            foreach (var e in c.Enemies) EnemyAI.ExecuteIntent(e, c, new Random(2));
            Assert.Equal(100 - expected.Sum(), c.PlayerHp);
        }
    }

    [Theory]
    [InlineData(430)]
    [InlineData(448)]
    public void C11_OneOpponentDoesNotRequireAnAimAfterWidening(int card)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var c = BetweenEnemies(RunConstants.FacingRight, card, true);
        c.Enemies.RemoveAt(1);
        var session = P2CombatTable.WithCombat(c);
        session.Apply(0, -1);
        Assert.Equal(card == 430 ? 96 : 90, c.Enemies[0].Hp);
        Assert.Equal(RunConstants.FacingRight, BuffSystem.Get(c.PlayerBuffs, BuffId.Surrounded));
    }

    [Theory]
    [InlineData(430)]
    [InlineData(448)]
    public void C11_R13RetainsTheOldRequiredTargetAndTurn(int card)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var c = BetweenEnemies(RunConstants.FacingRight, card, true);
        var session = P2CombatTable.WithCombat(c, 13);
        Assert.Throws<InvalidOperationException>(() => session.Apply(0, -1));
        session.Apply(0, 0);
        Assert.Equal(new[] { 6, 15 }, Incoming(P2CombatTable.CombatView(session)));
        Assert.All(c.Enemies, e => Assert.Equal(card == 430 ? 96 : 90, e.Hp));
    }

    [Fact]
    public void C11_QueuedInkyShivsUseTheSameRangeAndSpendNoTargetRolls()
    {
        using var profile = RunProfile.Use(RunProfile.For("silent", 14));
        var c = BetweenEnemies(RunConstants.FacingRight, 430, true);
        c.Hand.Clear();
        c.AutoPlayQueue = [new(430, false, ReplayCount: 1, Enchantment: Enchantment.Inky, EnchantAmount: 1)];
        c.TargetRng = new CountingRandom(12);
        CombatEngine.ResolvePrePlayPhase(c, new Random(3));
        Assert.Equal(0, c.TargetRng.CallCount);
        Assert.Equal(RunConstants.FacingRight, BuffSystem.Get(c.PlayerBuffs, BuffId.Surrounded));
        Assert.All(c.Enemies, e =>
        {
            Assert.Equal(90, e.Hp);
            Assert.Equal(2, BuffSystem.Get(e.Buffs, BuffId.Weak));
        });
    }

    [Fact]
    public void C11_OnlyAnAimedPotionTurnsThePlayer()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var c = BetweenEnemies(RunConstants.FacingRight, 430, true);
        c.PotionSlots[0] = RunNonCombatEffects.NamedPotion("BlockPotion");
        c.PotionSlots[1] = RunNonCombatEffects.NamedPotion("FirePotion");
        var session = P2CombatTable.WithCombat(c);
        session.Apply(c.Hand.Count + 1, -1);
        Assert.Equal(RunConstants.FacingRight, BuffSystem.Get(c.PlayerBuffs, BuffId.Surrounded));
        Assert.Throws<InvalidOperationException>(() => session.Apply(c.Hand.Count + 2, -1));
        session.Apply(c.Hand.Count + 2, 0);
        Assert.Equal(RunConstants.FacingLeft, BuffSystem.Get(c.PlayerBuffs, BuffId.Surrounded));
        Assert.Equal(80, c.Enemies[0].Hp);
    }

    [Theory]
    [InlineData(0, 0)]
    [InlineData(0, 1)]
    [InlineData(0, 2)]
    [InlineData(18, 0)]
    [InlineData(18, 1)]
    [InlineData(18, 2)]
    [InlineData(22, 0)]
    [InlineData(22, 1)]
    [InlineData(22, 2)]
    public void C07_TwoAttackersNeverAnnounceAPlayersOwnFirstLossDraws(int block, int equipment)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var c = P2CombatTable.Board();
        c.Enemies = [Attacker(18), Attacker(3)];
        c.PlayerBlock = block;
        c.DrawPile = [new(472, false), new(131, false), new(30, false)];
        c.ShuffleRng = new CountingRandom(1);
        c.CardGenerationRng = new CountingRandom(2);
        c.TargetRng = new CountingRandom(3);
        if (equipment > 0) c.Relics.Add(new(RelicEffects.CentennialPuzzle));
        if (equipment == 2) c.Relics.Add(new(RelicEffects.SelfFormingClay));
        for (int pass = 0; pass < 2; pass++)
        {
            var forecast = EnemyIntentForecast.Project(c);
            Assert.Equal(new[] { 18, 3 }, forecast.Select(m => m.Damage));
            Assert.All(forecast, m => Assert.DoesNotContain(m.Effects, e => e.Kind == "card"));
            Assert.Empty(c.Hand);
            Assert.Equal(3, c.DrawPile.Count);
            Assert.Equal(block, c.PlayerBlock);
            Assert.Equal(0, c.ShuffleRng.CallCount + c.CardGenerationRng.CallCount + c.TargetRng.CallCount);
            Assert.All(c.Relics, r => Assert.Equal(0, r.Counter));
        }
        EnemyAI.ExecuteIntent(c.Enemies[0], c, new Random(4));
        Assert.Equal(equipment > 0 && block < 18 ? 3 : 0, c.Hand.Count);
        EnemyAI.ExecuteIntent(c.Enemies[1], c, new Random(5));
        Assert.Equal(equipment > 0 && block < 21 ? 3 : 0, c.Hand.Count);
        Assert.Equal(c.Hand.Count, c.CardsDrawnThisCombat);
        Assert.Equal(3 - c.Hand.Count, c.DrawPile.Count);
        Assert.Equal(100 - Math.Max(0, 21 - block), c.PlayerHp);
    }
}
