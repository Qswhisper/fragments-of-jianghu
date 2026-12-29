using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class P2CardLinksAndBoundariesTests
{
    static JsonElement View(Session session) => JsonSerializer.SerializeToElement(session.View(), RunApi.Json);

    [Theory]
    [InlineData(91, false, 1, false)]
    [InlineData(91, true, 2, false)]
    [InlineData(180, false, 4, true)]
    [InlineData(180, true, 5, true)]
    public void C13_ShivSourcesProduceTheNamedCountAndActualTargetRange(int source, bool up, int count, bool all)
    {
        using var profile = RunProfile.Use(RunProfile.For("silent", 14));
        var c = P2CombatTable.Board(new CardInstance(source, up));
        c.Enemies.Add(new EnemyState { DefId = 16, Hp = 500, MaxHp = 500 });
        var session = P2CombatTable.WithCombat(c);
        session.Apply(0, -1);
        Assert.Equal(count, c.Hand.Count);
        Assert.All(c.Hand, card => Assert.Equal(430, card.DefId));
        Assert.Equal(all ? 0 : 6, c.PlayerBlock);
        var first = P2CombatTable.CombatView(session).GetProperty("hand")[0];
        Assert.Equal("SHIV", first.GetProperty("key").GetString());
        Assert.Equal(0, first.GetProperty("cost").GetInt32());
        Assert.True(first.GetProperty("exhaust").GetBoolean());
        Assert.Equal(all ? "AllEnemies" : "AnyEnemy", first.GetProperty("target").GetString());
        BuffSystem.Apply(c.PlayerBuffs, BuffId.ShivDamage, 4);
        session.Apply(0, all ? -1 : 0);
        Assert.Equal(492, c.Enemies[0].Hp);
        Assert.Equal(all ? 492 : 500, c.Enemies[1].Hp);
        Assert.Equal(430, Assert.Single(c.ExhaustPile).DefId);
    }

    [Theory]
    [InlineData(13,true)]
    [InlineData(14,true)]
    [InlineData(14,false)]
    public void C13_SleevedShivsRemainInHandAndExhaustOnUse(int revision,bool keep)
    {
        using var profile=RunProfile.Use(RunProfile.For("silent",revision));
        var c=P2CombatTable.Board(new(430,false),new(472,false));
        c.DrawPile.AddRange(Enumerable.Repeat(new CardInstance(131,false),8));
        if(keep) BuffSystem.Apply(c.PlayerBuffs,BuffId.PhantomBlades,9);
        var session=P2CombatTable.WithCombat(c,revision);
        var hand=P2CombatTable.CombatView(session).GetProperty("hand");
        Assert.Equal(revision==14&&keep,hand[0].GetProperty("retain").GetBoolean());
        Assert.False(hand[1].GetProperty("retain").GetBoolean());
        Assert.True(hand[0].GetProperty("exhaust").GetBoolean());
        session.Apply(c.Hand.Count,-1);
        Assert.Equal(keep,c.Hand.Any(x=>x.DefId==430));
        if(keep){
            session.Apply(c.Hand.FindIndex(x=>x.DefId==430),0);
            Assert.Equal(430,Assert.Single(c.ExhaustPile).DefId);
        }
    }

    [Theory]
    [InlineData(false, 16)]
    [InlineData(true, 20)]
    public void C13_And_A11_RocksHaveTheSourceUpgradeAndNoPermanentOrigin(bool up, int amount)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var c = P2CombatTable.Board(new(364, up), new(472, !up, DeckOrigin: 0),
            new(131, false, DeckOrigin: 1), new(268, up, DeckOrigin: 2));
        var session = P2CombatTable.WithCombat(c);
        session.Apply(0, -1);
        Assert.Equal(new[] { 217, 131, 217 }, c.Hand.Select(x => x.DefId));
        Assert.Equal(new[] { -1, 1, -1 }, c.Hand.Select(x => x.DeckOrigin));
        var rock = P2CombatTable.CombatView(session).GetProperty("hand")[0];
        Assert.Equal("GIANT_ROCK", rock.GetProperty("key").GetString());
        Assert.Equal(1, rock.GetProperty("cost").GetInt32());
        Assert.Equal(amount, rock.GetProperty("damage").GetInt32());
        Assert.Equal(up, rock.GetProperty("upgraded").GetBoolean());
        session.Apply(0, 0);
        Assert.Equal(500 - amount, c.Enemies[0].Hp);
    }

    [Theory]
    [InlineData(103, Enchantment.Sharp, 9, 0)]
    [InlineData(125, Enchantment.Adroit, 6, 3)]
    public void C13_ShopRelicGrantsTheListedEnchantmentAndAmount(
        int relic, Enchantment expected, int damage, int block)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var s = new RunState { Deck = [new(472, false), new(472, false), new(472, false)] };
        Assert.Equal(RunFollowUp.TransformSelect, RunNonCombatEffects.ApplyRelicPickup(s, relic));
        Assert.True(s.PendingSelectionOptional);
        Assert.Equal(3, s.PendingSelectionCount);
        Assert.True(RunNonCombatEffects.ApplyDeckSelection(s, 1));
        Assert.Equal(Enchantment.None, s.Deck[0].Enchantment);
        Assert.Equal(expected, s.Deck[1].Enchantment);
        Assert.Equal(3, s.Deck[1].EnchantAmount);
        var c = P2CombatTable.Board(s.Deck[1]);
        CombatEngine.Step(c, 0, new Random(3), 0);
        Assert.Equal(500 - damage, c.Enemies[0].Hp);
        Assert.Equal(block, c.PlayerBlock);
    }

    [Theory]
    [InlineData(17, "ethereal", true, false)]
    [InlineData(146, "exhaust", true, false)]
    [InlineData(225, "retain", false, true)]
    [InlineData(264, "innate", false, true)]
    public void H07_UpgradePreviewFollowsTheSelectedInstanceAndKeyword(int id, string flag, bool before, bool after)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var session = new Session("ironclad", "P2-UPGRADE", WuxiaRules.Version);
        var state = session.Engine.State;
        state.PlayerHp = state.PlayerMaxHp = 80;
        state.Phase = RunPhase.TransformSelect;
        state.PendingRestUpgrade = true;
        state.Deck = [new(id, false), new(id, false, Enchantment: Enchantment.Adroit, EnchantAmount: 3)];
        var original = state.Deck[1];
        var shown = View(session).GetProperty("deck")[1];
        Assert.Equal(before, shown.GetProperty(flag).GetBoolean());
        var upgrade = shown.GetProperty("upgrade");
        Assert.Equal(after, upgrade.GetProperty(flag).GetBoolean());
        Assert.Equal("Adroit", upgrade.GetProperty("enchantment").GetString());
        Assert.Equal(original, state.Deck[1]);
        session.Apply(1, -1);
        Assert.Equal(new CardInstance(id, false), state.Deck[0]);
        Assert.Equal(original with { Upgraded = true }, state.Deck[1]);
        Assert.Equal(upgrade.GetRawText(), View(session).GetProperty("deck")[1].GetRawText());
    }

    [Theory]
    [InlineData(0, 10)]
    [InlineData(4, 9)]
    public void H07_DiscardRefillReplayAndTargetTheActualLastPotion(int ascension, int count)
    {
        var session = new Session("ironclad", "BR8000081", WuxiaRules.Version, ascension);
        using var profile = RunProfile.Use(session.Profile);
        var run = session.Engine;
        run.Reset(session.Seed);
        var s = run.State;
        foreach (int relic in new[] { RelicEffects.PotionBelt, RunConstants.RelicPhialHolster,
                     RunConstants.RelicAlchemicalCoffer })
            RunNonCombatEffects.ApplyRelicPickup(s, relic);
        Assert.Equal(count, s.UsablePotionSlotCount);
        Array.Fill(s.PotionSlots, RunNonCombatEffects.NamedPotion("BlockPotion"));
        int last = count - 1;
        s.Phase = RunPhase.Shop;
        s.Gold = 100;
        int fire = RunNonCombatEffects.NamedPotion("FirePotion");
        s.ShopPotions[0] = fire;
        s.ShopCosts[10] = 11;
        Assert.Throws<InvalidOperationException>(() => session.Apply(10, -1));
        Assert.Throws<InvalidOperationException>(() => session.Apply(1000 + count, -1));
        session.Apply(1000 + last, -1);
        session.Apply(10, -1);
        Assert.Equal(89, s.Gold);
        Assert.Equal(fire, View(session).GetProperty("potions")[last].GetInt32());
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        Assert.Equal(0, run.StartCombat([472, 131, 472, 131, 30], (int)CombatFactory.ActOneEncounter.Cultists,
            s.Relics.Select(r => r.DefId).ToArray(), 80, 80, s.PotionSlots, s.Gold));
        var c = s.ActiveCombat!;
        Assert.Equal(count, c.UsablePotionSlotCount);
        int action = c.Hand.Count + 1 + last;
        Assert.Throws<InvalidOperationException>(() => session.Apply(action, -1));
        var fork = run.Clone();
        session.Apply(action, 0);
        Assert.Equal(0, fork.Step(action, 0, out _, out _, out _));
        Assert.Equal(0, c.PotionSlots[last]);
        Assert.Equal(c.PotionSlots, fork.State.ActiveCombat!.PotionSlots);
        Assert.Equal(c.Enemies.Select(e => e.Hp), fork.State.ActiveCombat.Enemies.Select(e => e.Hp));
    }
}
