using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P2FirstHitTests
{
    [Theory]
    [InlineData(IC.Rampage, 9, 1)]
    [InlineData(IC.Thrash, 4, 2)]
    [InlineData(299, 5, 2)] // Maul
    [InlineData(275, 8, 1)] // Kingly Punch
    [InlineData(SI.Murder, 6, 1)]
    public void OpeningHitUsesTargetAndPublicBonusesBeforeBlock(int id, int amount, int count)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad",14));
        foreach(bool pen in new[]{false,true})
        {
            var c = P2CombatTable.Board(new CardInstance(id, false));
            c.CardsDrawnThisCombat = 5;
            if (pen) c.Relics.Add(new(RelicEffects.PenNib, 9));
            var target = new EnemyState { DefId=16, Hp=300, MaxHp=300, Block=2, CurrentIntent=new(IntentType.Unknown, 0) };
            c.Enemies.Add(target);
            BuffSystem.Apply(target.Buffs, BuffId.Vulnerable, 1);
            var game = P2CombatTable.WithCombat(c);
            int unmodified = amount * (pen ? 2 : 1);
            int first = (int)(unmodified * 1.5m);
            for (int n = 0; n < 2; n++)
            {
                var shown = P2CombatTable.CombatView(game).GetProperty("hand")[0];
                Assert.Equal(amount, shown.GetProperty("damage").GetInt32());
                Assert.Equal(count, shown.GetProperty("hits").GetInt32());
                var hits = shown.GetProperty("firstHits");
                Assert.Equal(unmodified, hits[0].GetInt32());
                Assert.Equal(first, hits[1].GetInt32());
                if (pen) Assert.Equal(9, c.Relics[0].Counter);
                Assert.Equal(300, target.Hp);
                Assert.Equal(2, target.Block);
                Assert.Empty(game.Actions);
            }
            game.Apply(0, 1);
            Assert.Equal(first * count - 2, 300 - target.Hp);
            Assert.Equal(500, c.Enemies[0].Hp);
        }
    }

    [Theory]
    [InlineData(IC.Rampage, 0, 0, 12)]
    [InlineData(IC.Rampage, 4, 0, 12)]
    [InlineData(IC.Rampage, 5, 0, 9)]
    [InlineData(IC.Rampage, 0, RelicEffects.DemonTongue, 9)]
    [InlineData(IC.Rampage, 4, RelicEffects.TungstenRod, 9)]
    [InlineData(IC.Rampage, 0, RelicEffects.RuinedHelmet, 15)]
    [InlineData(IC.Rampage, 1, RelicEffects.IntimidatingHelmet, 12)]
    [InlineData(SI.Murder, 1, RelicEffects.IntimidatingHelmet, 6)]
    [InlineData(SI.Murder, 0, RelicEffects.IntimidatingHelmet, 9)]
    [InlineData(SI.Murder, 0, RelicEffects.CentennialPuzzle, 9)]
    public void C10_ForecastAppliesOnlyThatOpponentsThornsBeforeTheHit(
        int cardId, int block, int extra, int expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var c = P2CombatTable.Board(new CardInstance(cardId, false));
        c.CardsDrawnThisCombat = 5;
        c.PlayerHp = 41;
        c.PlayerMaxHp = 80;
        c.PlayerBlock = block;
        c.Relics.Add(new(RelicEffects.RedSkull));
        if (extra != 0) c.Relics.Add(new(extra));
        c.ShuffleRng = new CountingRandom(23);
        c.DiscardPile = [new(IC.DefendIronclad, false),new(IC.DefendIronclad, false),
            new(IC.DefendIronclad, false),new(IC.DefendIronclad, false)];
        BuffSystem.Apply(c.Enemies[0].Buffs, BuffId.Thorns, 5);
        c.Enemies.Add(new EnemyState { DefId = 16, Hp = 100, MaxHp = 100, CurrentIntent = new(IntentType.Unknown, 0) });
        var session = P2CombatTable.WithCombat(c);
        for (int i = 0; i < 3; i++)
        {
            var hits = P2CombatTable.CombatView(session).GetProperty("hand")[0].GetProperty("firstHits");
            Assert.Equal(expected, hits[0].GetInt32());
            Assert.Equal(cardId == SI.Murder ? 6 : 9, hits[1].GetInt32());
            Assert.Equal(41, c.PlayerHp);
            Assert.Equal(block, c.PlayerBlock);
            Assert.Equal(0, BuffSystem.Get(c.PlayerBuffs, BuffId.Strength));
            Assert.All(c.Relics, relic => Assert.Equal(0, relic.Counter));
            Assert.Equal(0, c.ShuffleRng.CallCount);
            Assert.Equal(5, c.CardsDrawnThisCombat);
            Assert.Equal(4, c.DiscardPile.Count);
            Assert.Empty(session.Actions);
        }
        session.Apply(0, 0);
        Assert.Equal(expected, 500 - c.Enemies[0].Hp);
        Assert.Equal(100, c.Enemies[1].Hp);
        if (extra == RelicEffects.CentennialPuzzle)
        {
            Assert.Equal(8, c.CardsDrawnThisCombat);
            Assert.True(c.ShuffleRng.CallCount > 0);
        }
    }

    [Theory]
    [InlineData(14, false, false, 14)]
    [InlineData(14, true, false, 42)]
    [InlineData(14, false, true, 28)]
    [InlineData(14, true, true, 84)]
    [InlineData(13, true, false, 32)]
    [InlineData(13, false, true, 23)]
    public void C08_GrownRampageCountsBeforeTheActualDrinkAndPenNib(int revision, bool drink, bool pen, int expected)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var c = P2CombatTable.Board(new CardInstance(IC.Rampage, false));
        var session = P2CombatTable.WithCombat(c, revision);
        var enemy = c.Enemies[0];
        if (pen) c.Relics.Add(new(RelicEffects.PenNib, 8));
        session.Apply(0, 0);
        Assert.Equal(491, enemy.Hp);
        var grown = Assert.Single(c.DiscardPile);
        Assert.Equal(5, grown.BonusDamage);
        c.DiscardPile.Clear();
        c.Hand.Add(grown);
        if (drink)
        {
            c.PotionSlots[0] = 32;
            session.Apply(c.Hand.Count + 1, -1);
            Assert.Equal(0, c.PotionSlots[0]);
            Assert.True(BuffSystem.Get(c.PlayerBuffs, BuffId.Gigantification)>0);
        }
        if (pen) Assert.Equal(9, c.Relics[0].Counter);
        var shown = P2CombatTable.CombatView(session).GetProperty("hand")[0];
        Assert.Equal(14, shown.GetProperty("damage").GetInt32());
        session.Apply(0, 0);
        Assert.Equal(expected, 491 - enemy.Hp);
        if (revision==14) Assert.Equal(expected, shown.GetProperty("firstHits")[0].GetInt32());
        Assert.Equal(0, BuffSystem.Get(c.PlayerBuffs, BuffId.Gigantification));
        if (pen) Assert.Equal(0, c.Relics[0].Counter);
    }

    [Theory]
    [InlineData(IC.Rampage, 9, 5, 1)]
    [InlineData(IC.Thrash, 4, 6, 2)]
    [InlineData(299, 5, 1, 2)]
    [InlineData(275, 8, 4, 1)]
    [InlineData(448, 10, 5, 1)]
    public void C10_PermanentValueIsMultipliedExactlyOnceEvenWithMomentum(int id, int basis, int banked, int count)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad",14));
        foreach (bool momentum in new[]{false,true})
        foreach (bool pen in new[]{false,true})
        {
            int stored = banked + (momentum ? 5 : 0);
            var c = P2CombatTable.Board(new CardInstance(id, false, BonusDamage: stored,
                Enchantment: momentum ? Enchantment.Momentum : Enchantment.None, EnchantAmount: momentum ? 5 : 0));
            if (pen) c.Relics.Add(new(RelicEffects.PenNib, 9));
            BuffSystem.Apply(c.PlayerBuffs, BuffId.Gigantification, 1);
            var session = P2CombatTable.WithCombat(c);
            var shown = P2CombatTable.CombatView(session).GetProperty("hand")[0];
            int value = basis + stored;
            int first = value * (pen ? 6 : 3);
            Assert.Equal(value, shown.GetProperty("damage").GetInt32());
            session.Apply(0, 0);
            Assert.Equal(first * count, 500 - c.Enemies[0].Hp);
            if (id != 448) Assert.Equal(first, shown.GetProperty("firstHits")[0].GetInt32());
        }
    }

    [Fact]
    public void C08_ThrashBanksGrownDamageWithoutCopyingTheDrinkOrPenNib()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad",14));
        var c = P2CombatTable.Board(new CardInstance(IC.Thrash, false), new CardInstance(IC.Rampage, false, BonusDamage: 5));
        c.Relics.Add(new(RelicEffects.PenNib, 9));
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Gigantification, 1);
        var session = P2CombatTable.WithCombat(c);
        session.Apply(0, 0);
        Assert.Equal(4 * 6 * 2, 500 - c.Enemies[0].Hp);
        Assert.Equal(14, Assert.Single(c.DiscardPile).BonusDamage);
        Assert.Equal(IC.Rampage, Assert.Single(c.ExhaustPile).DefId);
    }

    [Fact]
    public void MurderStartsAtOneOnBothDeckFaces()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad",14));
        var game = P2CombatTable.WithCombat(P2CombatTable.Board());
        game.Engine.State.Deck.Add(new(SI.Murder, false));
        var card = System.Text.Json.JsonSerializer.SerializeToElement(game.View(), KGame.Runtime.RunApi.Json).GetProperty("deck")[0];
        Assert.Equal(1, card.GetProperty("damage").GetInt32());
        Assert.Equal(1, card.GetProperty("upgrade").GetProperty("damage").GetInt32());
        Assert.False(card.TryGetProperty("firstHits", out _));
    }
}

