using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;
using RelicEffects = Sts2Emulator.Core.Effects.RelicEffects;

namespace Sts2Emulator.Tests;

public sealed class P2EventHealthTests
{
    private const int Tail = F.RelicLizardTail;
    private static readonly int Fairy = W.NamedPotion("FairyInABottle");

    private static Session At(int room, int hp, int loadout, int revision = 14)
    {
        var session = new Session("silent", "BR8000093", $"kgame-wuxia-0.107.1-r{revision}");
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        s.Gold = 101;
        s.PlayerHp = hp;
        s.PlayerMaxHp = 70;
        if ((loadout & 1) != 0) s.PotionSlots[1] = Fairy;
        if ((loadout & 2) != 0) W.ApplyRelicPickup(s, Tail);
        if ((loadout & 4) != 0) s.UsedUpRelics.Add(Tail);
        s.CurrentNodeType = F.NodeEvent;
        W.BeginEvent(s, room);
        return session;
    }

    private static string Stamp(RunState s) => JsonSerializer.Serialize(new {
        s.Phase, s.EventId, s.EventPage, s.PlayerHp, s.PlayerMaxHp, s.Rng, s.PlayerRng,
        n = s.EventRngStream?.CallCount, s.PotionSlots, s.UsedUpRelics, s.Relics, s.Deck
    }, RunApi.Json);
    private static JsonElement View(Session session) => JsonSerializer.SerializeToElement(session.View(), RunApi.Json);

    public static IEnumerable<object[]> Cases()
    {
        foreach (int hp in new[] { 7, 9, 10, 12 })
        foreach (int room in new[] { F.EventWhisperingHollow, F.EventSpiritGrafter })
        // Empty, potion, relic, both, exhausted relic, both with relic exhausted.
        foreach (int loadout in new[] { 0, 1, 2, 3, 6, 7 })
            yield return [room, hp, loadout];
    }

    [Theory, MemberData(nameof(Cases))]
    public void PriceBeforeCommitIsTheOutcomeAfterChoosingOneCard(int room, int hp, int loadout)
    {
        using var scope = RunProfile.Use(RunProfile.For("silent", 14));
        var game = At(room, hp, loadout);
        var s = game.Engine.State;
        var initial = Stamp(s);
        int loss = room == F.EventWhisperingHollow ? 9 : 10;
        bool tail = hp <= loss && (loadout & 6) == 2;
        bool fairy = hp <= loss && !tail && (loadout & 1) != 0;
        int remaining = tail ? 35 : fairy ? 21 : Math.Max(0, hp - loss);
        for (int i = 0; i < 2; i++)
        {
            var quote = View(game).GetProperty("eventInfo").GetProperty("healthCosts")[1];
            Assert.Equal(loss, quote.GetProperty("loss").GetInt32());
            Assert.Equal(remaining, quote.GetProperty("remaining").GetInt32());
            Assert.Equal(tail ? Tail : 0, quote.GetProperty("tail").GetInt32());
            Assert.Equal(fairy ? 1 : -1, quote.GetProperty("potionSlot").GetInt32());
            Assert.Equal(initial, Stamp(s));
            Assert.Empty(game.Actions);
        }
        game.Apply(1, -1);
        Assert.Equal(RunPhase.TransformSelect, s.Phase);
        Assert.Equal(hp, s.PlayerHp);
        Assert.Equal((loadout & 1) != 0 ? Fairy : 0, s.PotionSlots[1]);
        var pending=View(game).GetProperty("eventInfo").GetProperty("pendingHealth");
        Assert.Equal(loss,pending.GetProperty("loss").GetInt32());
        Assert.Equal(remaining,pending.GetProperty("remaining").GetInt32());
        Assert.Equal(fairy?1:-1,pending.GetProperty("potionSlot").GetInt32());
        int choice = View(game).GetProperty("actions")[0].GetInt32();
        game.Apply(choice, -1);
        Assert.Equal(remaining, s.PlayerHp);
        Assert.Equal(remaining == 0, s.Phase == RunPhase.Complete);
        Assert.Equal((loadout & 1) != 0 && !fairy ? Fairy : 0, s.PotionSlots[1]);
        Assert.Equal(tail || (loadout & 4) != 0, s.UsedUpRelics.Contains(Tail));
        Assert.True(s.UsedUpRelics.Count(r => r == Tail) <= 1);
        if (tail) Assert.Equal(1, s.Relics.Single(r => r.DefId == Tail).Counter);
        // Reconstruct the event and replay only the two real moves, without reading any offers.
        var replay = At(room, hp, loadout);
        replay.Apply(1, -1);
        replay.Apply(choice, -1);
        Assert.Equal(Stamp(s), Stamp(replay.Engine.State));
    }

    [Theory]
    [InlineData(F.EventWhisperingHollow,9)]
    [InlineData(F.EventSpiritGrafter,10)]
    public void PickingTracksTheLastAvailableRescueAndAnyHealing(int room,int hp)
    {
        using var scope = RunProfile.Use(RunProfile.For("silent",14));
        var game=At(room,hp,1);
        var s=game.Engine.State;
        s.PotionSlots[0]=Fairy;
        s.PotionSlots[2]=W.NamedPotion("BloodPotion");
        game.Apply(1,-1);
        JsonElement Pending()=>View(game).GetProperty("eventInfo").GetProperty("pendingHealth");
        Assert.Equal(0,Pending().GetProperty("potionSlot").GetInt32());
        game.Apply(1000,-1);
        Assert.Equal(1,Pending().GetProperty("potionSlot").GetInt32());
        Assert.Equal(21,Pending().GetProperty("remaining").GetInt32());
        game.Apply(1001,-1);
        Assert.Equal(-1,Pending().GetProperty("potionSlot").GetInt32());
        Assert.Equal(0,Pending().GetProperty("remaining").GetInt32());
        Assert.Equal(hp,s.PlayerHp);
        game.Apply(2002,-1);
        Assert.Equal(14,Pending().GetProperty("remaining").GetInt32());
        game.Apply(0,-1);
        Assert.Equal(14,s.PlayerHp);
        var result=View(game).GetProperty("eventInfo");
        Assert.False(result.TryGetProperty("pendingHealth",out _));
        Assert.False(result.TryGetProperty("rescues",out _));
    }

    [Fact]
    public void LegacyRemainsLethalEvenWithBothRescues()
    {
        using var scope = RunProfile.Use(RunProfile.For("silent", 13));
        var game = At(F.EventWhisperingHollow, 9, 3, 13);
        Assert.False(View(game).GetProperty("eventInfo").TryGetProperty("healthCosts", out _));
        game.Apply(1, -1);
        Assert.False(View(game).GetProperty("eventInfo").TryGetProperty("pendingHealth",out _));
        game.Apply(0, -1);
        var s = game.Engine.State;
        Assert.Equal(RunPhase.Complete, s.Phase);
        Assert.Equal(0, s.PlayerHp);
        Assert.Equal(Fairy, s.PotionSlots[1]);
        Assert.DoesNotContain(Tail, s.UsedUpRelics);
    }

    [Fact]
    public void ConsecutivePaymentsSpendOneRescueAtATimeAndUseIncreasedMax()
    {
        using var scope = RunProfile.Use(RunProfile.For("silent", 14));
        var game = At(F.EventAbyssalBaths, 1, 3);
        var s = game.Engine.State;
        Assert.Equal(36, EventHealth.Preview(s, 0)!.Value.Remaining);
        game.Apply(0, -1);
        Assert.Equal(36, s.PlayerHp);
        Assert.Contains(Tail, s.UsedUpRelics);
        Assert.Equal(Fairy, s.PotionSlots[1]);
        s.PlayerHp = 2;
        game.Apply(0, -1);
        Assert.Equal(22, s.PlayerHp);
        Assert.Equal(0, s.PotionSlots[1]);
        s.PlayerHp = 1;
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Complete, s.Phase);
    }

    [Theory]
    [InlineData(F.EventSunkenStatue,1,7,true)]
    [InlineData(F.EventThisOrThat,0,6,false)]
    [InlineData(F.EventDenseVegetation,0,8,false)]
    [InlineData(F.EventJungleMazeAdventure,0,18,false)]
    public void PriceRespectsWhichSideOfTheInjuryTheGoldArrivesOn(int room,int action,int cost,bool first)
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        foreach(bool seal in new[]{false,true})
        foreach(bool fairy in new[]{false,true})
        foreach(int hp in new[]{cost-1,cost,cost+1})
        {
            var game=At(room,hp,fairy?1:0);
            var s=game.Engine.State;
            s.Relics.Add(new(RelicEffects.DragonFruit));
            if(seal)s.Relics.Add(new(RelicEffects.Ectoplasm));
            int gain=seal?0:1;
            bool use=fairy && hp+(first?gain:0)<=cost;
            int settled=use?(int)((70+(first?gain:0))*.3m):Math.Max(0,hp+(first?gain:0)-cost);
            int total=settled+(first?0:gain);
            var stamp=Stamp(s);
            var q=View(game).GetProperty("eventInfo").GetProperty("healthCosts")[action];
            Assert.Equal(cost,q.GetProperty("loss").GetInt32());
            Assert.Equal(use?1:-1,q.GetProperty("potionSlot").GetInt32());
            Assert.Equal(first?gain:0,q.GetProperty("beforeGain").GetInt32());
            Assert.Equal(first?0:gain,q.GetProperty("afterGain").GetInt32());
            Assert.Equal(total,q.GetProperty("remaining").GetInt32());
            Assert.Equal(stamp,Stamp(s));
            Assert.Empty(game.Actions);
            game.Apply(action,-1);
            Assert.Equal(total,s.PlayerHp);
            Assert.Equal(70+gain,s.PlayerMaxHp);
            Assert.Equal(total==0,s.Phase==RunPhase.Complete);
            Assert.Equal(fairy&&!use?Fairy:0,s.PotionSlots[1]);
            if(use&&s.Phase==RunPhase.Event)
                Assert.Equal(settled,View(game).GetProperty("eventInfo").GetProperty("rescues")[0].GetProperty("remaining").GetInt32());
        }
    }

    [Theory]
    [InlineData(4,false,false,false,20)]
    [InlineData(3,true,false,false,20)]
    [InlineData(2,false,true,false,1)]
    [InlineData(4,false,true,false,21)]
    [InlineData(2,true,true,false,2)]
    [InlineData(2,false,true,true,0)]
    public void TreeAccountsForCardsEnteringBeforePayment(int book,bool clone,bool coins,bool seal,int gain)
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        Session Start()
        {
            var g=At(F.EventWhisperingHollow,9,1);
            var r=g.Engine.State.Relics;
            r.Add(new(RelicEffects.BookOfFiveRings,book));
            if(clone)r.Add(new(RelicEffects.BingBong));
            if(coins){r.Add(new(RelicEffects.LuckyFysh));r.Add(new(RelicEffects.DragonFruit));}
            if(seal)r.Add(new(RelicEffects.Ectoplasm));
            return g;
        }
        var game=Start();
        var s=game.Engine.State;
        var start=Stamp(s);
        var info=View(game).GetProperty("eventInfo");
        Assert.False(info.TryGetProperty("healthByPick",out _));
        var expected=info.GetProperty("healthCosts")[1];
        Assert.Equal(gain,expected.GetProperty("beforeGain").GetInt32());
        Assert.Equal(gain==0?1:-1,expected.GetProperty("potionSlot").GetInt32());
        Assert.Equal(start,Stamp(s));
        game.Apply(1,-1);
        string pending=Stamp(s);
        for(int i=0;i<3;i++)
        {
            var live=View(game).GetProperty("eventInfo").GetProperty("pendingHealth");
            Assert.Equal(expected.GetRawText(),live.GetRawText());
            Assert.Equal(pending,Stamp(s));
        }
        game.Apply(0,-1);
        Assert.Equal(gain==0?21:gain,s.PlayerHp);
        Assert.Equal(gain==0?0:Fairy,s.PotionSlots[1]);
        Assert.Equal(gain==0,View(game).GetProperty("eventInfo").TryGetProperty("rescues",out _));
        var plain=Start();plain.Apply(1,-1);plain.Apply(0,-1);
        Assert.Equal(Stamp(plain.Engine.State),Stamp(s));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    public void TheSelectedCardCanChangeWhetherTheTreeCostsYourLastPotion(int fairy)
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        foreach(bool curse in new[]{false,true})
        {
            var game=At(F.EventWhisperingHollow,9,fairy);
            var s=game.Engine.State;
            s.Relics.Add(new(RelicEffects.DarkstonePeriapt));
            s.Deck.Add(new(W.NamedCard("Shame"),false));
            int pick=curse?s.Deck.Count-1:0;
            var start=Stamp(s);
            var mixed=View(game).GetProperty("eventInfo").GetProperty("healthByPick");
            Assert.Equal(s.Deck.Count,mixed.GetArrayLength());
            Assert.Equal(start,Stamp(s));
            game.Apply(1,-1);
            var now=View(game).GetProperty("eventInfo").GetProperty("healthByPick");
            Assert.Equal(mixed.GetRawText(),now.GetRawText());
            int expected=curse?6:fairy==1?21:0;
            Assert.Equal(expected,now[pick].GetProperty("remaining").GetInt32());
            Assert.Equal(curse?6:0,now[pick].GetProperty("beforeGain").GetInt32());
            game.Apply(pick,-1);
            Assert.Equal(expected,s.PlayerHp);
            Assert.Equal(curse&&fairy==1?Fairy:0,s.PotionSlots[1]);
            Assert.Equal(curse?76:70,s.PlayerMaxHp);
            Assert.Equal(expected==0,s.Phase==RunPhase.Complete);
        }
    }

    [Fact]
    public void TransformationPoolsDoNotMixCursesWithNonCurses()
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        foreach(var d in Sts2Emulator.GeneratedData.Cards.All)
        {
            if(d.Id<=0)continue;
            var pool=RunRewardGenerator.TransformOptionsFor(d.Id);
            var categories=pool.Select(id=>Sts2Emulator.GeneratedData.Cards.Get(id).Type==CardType.Curse);
            Assert.True(categories.Distinct().Count()<=1,d.Name);
        }
    }

    [Fact]
    public void VerdictIsNotAnOrdinaryLoss()
    {
        using var scope = RunProfile.Use(RunProfile.For("silent", 14));
        var game = At(F.EventTrial, 30, 3);
        var s = game.Engine.State;
        game.Apply(1, -1);
        Assert.Null(EventHealth.Preview(s, 1));
        game.Apply(1, -1);
        Assert.Equal(RunPhase.Complete, s.Phase);
        Assert.False(s.LastPlayerWon);
        Assert.Equal(Fairy, s.PotionSlots[1]);
        Assert.DoesNotContain(Tail, s.UsedUpRelics);
    }
}

