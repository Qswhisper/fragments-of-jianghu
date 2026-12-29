using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

internal static class P2CombatTable
{
    internal static CombatState Board(params CardInstance[] cards) => new()
    {
        AscensionLevel = 0, PlayerMaxHp = 100, PlayerHp = 100, Energy = 30, MaxEnergy = 3,
        PlayerTurn = true, Hand = [.. cards],
        Enemies = [new EnemyState { DefId = 16, Hp = 500, MaxHp = 500, CurrentIntent = new(IntentType.Unknown, 0) }]
    };

    internal static Session WithCombat(CombatState state, int revision = 14)
    {
        var session = new Session("ironclad", "P2-CARDS", $"kgame-wuxia-0.107.1-r{revision}");
        var s = session.Engine.State;
        s.Phase = RunPhase.Combat;
        s.PlayerHp = state.PlayerHp;
        s.PlayerMaxHp = state.PlayerMaxHp;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        s.ActiveCombat = state;
        s.ActiveCombatRng = new CountingRandom(13);
        return session;
    }

    internal static JsonElement CombatView(Session s) =>
        JsonSerializer.SerializeToElement(s.View(), RunApi.Json).GetProperty("combat");
}

public sealed class P2GrowthAndDamageTests
{
    static int Number(JsonElement element, string key = "damage") => element.GetProperty(key).GetInt32();

    static int Hit(CombatState c, int index = 0, int target = 0)
    {
        var enemy = c.Enemies[target];
        int before = enemy.Hp;
        CombatEngine.Step(c, index, new Random(3), target);
        return before - enemy.Hp;
    }

    [Theory]
    [InlineData(14, 381, false, 0, 9, 14, 19)]
    [InlineData(14, 381, false, 5, 9, 19, 29)]
    [InlineData(14, 381, true, 5, 9, 23, 37)]
    [InlineData(14, 472, false, 5, 6, 11, 16)]
    [InlineData(13, 381, false, 5, 9, 29, 49)]
    public void C08_GrowthAndMomentumCountOnce(int revision, int id, bool up, int momentum,
        int first, int second, int third)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var c = P2CombatTable.Board(new CardInstance(id, up,
            Enchantment: momentum > 0 ? Enchantment.Momentum : Enchantment.None, EnchantAmount: momentum));
        c.Enemies.Add(new EnemyState { DefId = 16, Hp = 500, MaxHp = 500 });
        var session = P2CombatTable.WithCombat(c, revision);
        int target = 0;
        foreach (int expected in new[] { first, second, third })
        {
            var shown = P2CombatTable.CombatView(session).GetProperty("hand")[0];
            if (revision >= 14) Assert.Equal(expected, Number(shown));
            Assert.Equal(expected, Hit(c, 0, target));
            c.Hand.Add(Assert.Single(c.DiscardPile));
            c.DiscardPile.Clear();
            target ^= 1;
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void C08_ReplayingOneCopyDoesNotGrowItsTwin(bool automatic)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var card = new CardInstance(IC.Rampage, false, ReplayCount: 1, DeckOrigin: 0,
            Enchantment: Enchantment.Momentum, EnchantAmount: 5);
        var c = P2CombatTable.Board(card with { DeckOrigin = 1 });
        if (automatic)
        {
            c.AutoPlayQueue.Add(card);
            CombatEngine.ResolvePrePlayPhase(c, new Random(2));
        }
        else
        {
            c.Hand.Add(card);
            Hit(c, 1);
        }
        Assert.Equal(500 - 9 - 19, c.Enemies[0].Hp);
        Assert.Equal(20, Assert.Single(c.DiscardPile).BonusDamage);
        Assert.Equal(0, Assert.Single(c.Hand).BonusDamage);
    }

    [Theory]
    [InlineData(14, 66, false, 0, false, 4)]
    [InlineData(14, 66, true, 3, false, 4)]
    [InlineData(14, 66, false, 2, true, 4)]
    [InlineData(14, 472, false, 0, false, 6)]
    [InlineData(14, 472, true, 0, false, 9)]
    [InlineData(13, 66, false, 0, false, 0)]
    public void C08_ThrashTakesTheMealsOwnDamage(int revision, int meal, bool up,
        int vulnerable, bool temporaryMultiplier, int absorbed)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var c = P2CombatTable.Board(new(IC.Thrash, false), new(meal, up));
        var target = c.Enemies[0];
        if (vulnerable > 0) BuffSystem.Apply(target.Buffs, BuffId.Vulnerable, vulnerable);
        if (temporaryMultiplier) BuffSystem.Apply(c.PlayerBuffs, BuffId.Gigantification, 1);
        Hit(c);
        Assert.Equal(meal, Assert.Single(c.ExhaustPile).DefId);
        var grown = Assert.Single(c.DiscardPile);
        Assert.Equal(absorbed, grown.BonusDamage);
        c.Hand.Add(grown);
        c.DiscardPile.Clear();
        target.Buffs.Clear();
        c.PlayerBuffs.Clear();
        var shown = P2CombatTable.CombatView(P2CombatTable.WithCombat(c, revision)).GetProperty("hand")[0];
        Assert.Equal(4 + absorbed, Number(shown));
        if (revision >= 14) Assert.Equal(2, Number(shown, "hits"));
        Assert.Equal(2 * (4 + absorbed), Hit(c));
    }

    [Theory]
    [InlineData(14, false, 0, 1, 3)]
    [InlineData(14, true, 0, 1, 2)]
    [InlineData(14, false, 5, 6, 3)]
    [InlineData(14, true, 5, 6, 2)]
    [InlineData(14, false, 41, 42, 3)]
    [InlineData(14, true, 41, 42, 2)]
    [InlineData(13, true, 5, 7, 2)]
    public void C12_MurderUpgradeChangesOnlyCost(int revision, bool upgraded, int drawn, int damage, int cost)
    {
        using var profile = RunProfile.Use(RunProfile.For("silent", revision));
        foreach (int hp in new[] { damage, damage + 1 })
        {
            var c = P2CombatTable.Board(new CardInstance(SI.Murder, upgraded));
            var opponent = c.Enemies[0];
            opponent.Hp = hp;
            c.CardsDrawnThisCombat = drawn;
            var shown = P2CombatTable.CombatView(P2CombatTable.WithCombat(c, revision)).GetProperty("hand")[0];
            Assert.Equal(cost, Number(shown, "cost"));
            Assert.Equal(revision >= 14 ? damage : 0, Number(shown));
            Assert.Equal(damage, Hit(c));
            Assert.Equal(hp - damage, opponent.Hp);
            if (hp == damage) Assert.DoesNotContain(opponent, c.Enemies);
            else Assert.Same(opponent, Assert.Single(c.Enemies));
            Assert.Equal(30 - cost, c.Energy);
        }
    }

    [Fact]
    public void C10_KinglyPunchFollowsEachDrawAcrossPilesAndHandOrder()
    {
        using var profile = RunProfile.Use(RunProfile.For("regent", 14));
        var c = P2CombatTable.Board();
        c.DrawPile = [new(275, false, DeckOrigin: 0), new(275, false, DeckOrigin: 1)];
        var session = P2CombatTable.WithCombat(c);
        CardEffects.DrawCards(c, 2, new Random(1));
        c.DrawPile.Add(c.Hand[0]);
        c.Hand.RemoveAt(0);
        Assert.Equal(12, Number(P2CombatTable.CombatView(session).GetProperty("draw")[0]));
        CardEffects.DrawCards(c, 1, new Random(2));
        var view = P2CombatTable.CombatView(session);
        Assert.Equal(12, Number(view.GetProperty("hand")[0]));
        Assert.Equal(16, Number(view.GetProperty("hand")[1]));
        c.Hand.Reverse();
        Assert.Equal(16, Number(P2CombatTable.CombatView(session).GetProperty("hand")[0]));
        Assert.Equal(16, Hit(c));
        Assert.Equal(12, Hit(c));
        var after = P2CombatTable.CombatView(session).GetProperty("discard");
        Assert.Equal(16, Number(after[0]));
        Assert.Equal(12, Number(after[1]));
    }

    [Fact]
    public void C10_MaulSharesItsNativeIncreaseButNotTheMomentumOnOneCopy()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var c = P2CombatTable.Board(new(299, true, Enchantment: Enchantment.Momentum, EnchantAmount: 5),
            new(299, false));
        c.ExhaustPile.Add(new(299, false));
        var session = P2CombatTable.WithCombat(c);
        Assert.Equal(12, Hit(c));
        var view = P2CombatTable.CombatView(session);
        Assert.Equal(13, Number(view.GetProperty("discard")[0]));
        Assert.Equal(7, Number(view.GetProperty("hand")[0]));
        Assert.Equal(7, Number(view.GetProperty("exhaust")[0]));
        Assert.Equal(2, Number(view.GetProperty("exhaust")[0], "hits"));
        c.Hand.Insert(0, c.DiscardPile[0]);
        c.DiscardPile.Clear();
        Assert.Equal(26, Hit(c));
        Assert.Equal(18, Hit(c));
    }

    [Theory]
    [InlineData(13, 30)]
    [InlineData(14, 36)]
    public void C10_QueuedMaulsGrowBeforeTheNextAutomaticPlay(int revision, int total)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        var c = P2CombatTable.Board();
        c.PotionSlots[0] = 15; // Distilled Chaos
        for (int i=0; i<3; i++) c.DrawPile.Add(new(299, false, DeckOrigin:i));
        var session = P2CombatTable.WithCombat(c, revision);
        session.Apply(c.Hand.Count + 1, -1);
        Assert.Empty(c.AutoPlayQueue);
        Assert.Equal(total, 500 - c.Enemies[0].Hp);
        Assert.Equal(new[]{0,1,2},c.DiscardPile.Select(a=>a.DeckOrigin));
        Assert.Equal(revision==14 ? new[]{3,3,3} : new[]{3,2,1},c.DiscardPile.Select(a=>a.BonusDamage));
    }

    [Theory]
    [InlineData(13, 10, 1)]
    [InlineData(14, 15, 0)]
    public void C10_QueuedBladeGrowsWithoutReceivingAnotherCopy(int revision,int damage,int extra)
    {
        using var profile = RunProfile.Use(RunProfile.For("regent",revision));
        var c = P2CombatTable.Board();
        c.PotionSlots[0] = 15;
        c.DrawPile.Add(new(Cards.FindId("BigBang")!.Value, false));
        c.DrawPile.Add(new(448, false));
        c.DrawPile.Add(new(131, false));
        c.DrawPile.Add(new(131, false)); // Big Bang's draw
        c.ExhaustPile.Add(new(448, false));
        var session = P2CombatTable.WithCombat(c, revision);
        session.Apply(c.Hand.Count + 1, -1);
        Assert.Empty(c.AutoPlayQueue);
        Assert.Equal(damage, 500 - c.Enemies[0].Hp);
        Assert.Equal(extra,c.Hand.Count(x=>x.DefId==448));
        Assert.Equal(damage-10,Assert.Single(c.DiscardPile,x=>x.DefId==448).BonusDamage);
        Assert.Equal(5,Assert.Single(c.ExhaustPile,x=>x.DefId==448).BonusDamage);
    }

    [Theory]
    [InlineData(13,0,8,0,3)]
    [InlineData(14,0,8,0,3)]
    [InlineData(14,1,8,0,6)]
    [InlineData(14,1,9,0,6)]
    [InlineData(14,0,9,2,9)]
    public void C10_PresentWitherAndNewlyInflictedWitherCanHaveDifferentValues(
        int revision,int intensity,int ascension,int other,int current)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad",revision));
        var c = P2CombatTable.Board(new CardInstance(ST.Wither,false));
        c.AscensionLevel=ascension;
        var e=c.Enemies[0];
        e.DefId=KE.Aeonglass;
        e.MoveIndex=2+3*intensity;
        if(intensity>0) BuffSystem.Apply(e.Buffs,BuffId.WitherIntensity,intensity);
        EnemyAI.ChooseIntents(c.Enemies,e.MoveIndex+1,new Random(7),ascension:ascension);
        Assert.Equal(IntentType.Debuff,e.CurrentIntent.Type);
        if(other>0){
            var ally=new EnemyState { DefId=16,Hp=112,MaxHp=112 };
            BuffSystem.Apply(ally.Buffs,BuffId.WitherIntensity,other);
            c.Enemies.Add(ally);
        }
        var s=P2CombatTable.WithCombat(c,revision);
        var v=P2CombatTable.CombatView(s);
        var cards=v.GetProperty("enemies")[0].GetProperty("intent").GetProperty("effects").EnumerateArray();
        var card=Assert.Single(cards,x=>x.GetProperty("kind").GetString()=="card");
        Assert.Equal("WITHER",card.GetProperty("id").GetString());
        Assert.Equal(ascension>=9?2:1,Number(card,"amount"));
        Assert.Equal("discard",card.GetProperty("pile").GetString());
        Assert.Equal(intensity,BuffSystem.Get(e.Buffs,BuffId.WitherIntensity));
        Assert.Empty(c.DiscardPile);
        int next=3+3*Math.Max(other,intensity+1);
        if(revision==14){
            Assert.Equal(current,Number(v.GetProperty("hand")[0]));
            Assert.Equal(next,Number(card,"cardDamage"));
        }else Assert.False(card.TryGetProperty("cardDamage",out _));
        EnemyAI.ExecuteIntent(e,c,new Random(7));
        Assert.Equal(ascension>=9?2:1,c.DiscardPile.Count);
        Assert.Equal(next,CardEffects.WitherDamage(c));
        if(revision==14){
            var settled=P2CombatTable.CombatView(s);
            Assert.Equal(next,Number(settled.GetProperty("hand")[0]));
            Assert.All(settled.GetProperty("discard").EnumerateArray(),x=>Assert.Equal(next,Number(x)));
        }
    }

    [Theory]
    [InlineData(0, 0, 3)]
    [InlineData(1, 0, 6)]
    [InlineData(2, 0, 9)]
    [InlineData(0, 3, 0)]
    [InlineData(1, 3, 3)]
    [InlineData(2, 3, 6)]
    public void C10_WitherShowsStrengthBeforeBlockInEveryPile(int intensity, int block, int loss)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        var card = new CardInstance(ST.Wither, false);
        var c = P2CombatTable.Board(card);
        c.PlayerBlock = block;
        c.DrawPile.Add(card);
        c.DiscardPile.Add(card);
        c.ExhaustPile.Add(card);
        c.Enemies[0].DefId = KE.Aeonglass;
        if (intensity > 0)
            BuffSystem.Apply(c.Enemies[0].Buffs, BuffId.WitherIntensity, intensity);
        var view = P2CombatTable.CombatView(P2CombatTable.WithCombat(c));
        Assert.Equal(3 + 3 * intensity, Number(view, "witherDamage"));
        foreach (var pile in new[] { "hand", "draw", "discard", "exhaust" })
            Assert.Equal(3 + 3 * intensity, Number(view.GetProperty(pile)[0]));
        CardEffects.ApplyTurnEndInHand(c, Cards.Get(ST.Wither), 1, new Random(1));
        Assert.Equal(100 - loss, c.PlayerHp);
        Assert.Equal(0, c.PlayerBlock);
    }
}
