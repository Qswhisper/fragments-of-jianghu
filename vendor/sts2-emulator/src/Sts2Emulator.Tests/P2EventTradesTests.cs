using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed class P2EventTradesTests
{
    static Session At(int room, int cash = 100, int revision = 14, int items = 6)
    {
        var game = new Session("ironclad","BR8000093",$"kgame-wuxia-0.107.1-r{revision}");
        game.Engine.Reset(game.Seed);
        var s = game.Engine.State;
        s.NeowAwaitingProceed = false;
        s.CurrentActIndex = room == F.EventTrial ? 2 : 1;
        s.Floor = room == F.EventTrial ? 38 : 20;
        s.Gold = cash;
        s.PlayerHp = 56;
        s.PotionSlots[1] = 5;
        s.PotionSlots[2] = 4;
        s.LastResolvedRoomType = s.CurrentNodeType = F.NodeEvent;
        if (room == F.EventTrial && s.Continuity != null)
            s.Continuity.Milestones.AddRange([1,2,3,4]);
        foreach (int id in new[]{3,67,92,93,103,142}.Take(items))
            s.Relics.Add(new RelicInstance(id));
        W.BeginEvent(s, room);
        return game;
    }

    static string Mark(RunState s) => JsonSerializer.Serialize(new {
        s.RelicBag, s.SharedRelicBag, s.EventRelicStock, s.PlayerHp, s.EventPage, s.EventId,
        s.Rng, s.PlayerRng, n=s.EventRngStream?.CallCount,s.PotionSlots,s.Relics,s.Deck
    }, RunApi.Json);
    static JsonElement View(Session game) => JsonSerializer.SerializeToElement(game.View(),RunApi.Json);
    static JsonElement Info(Session game) => View(game).GetProperty("eventInfo");
    static int[] Numbers(JsonElement node, string key) =>
        node.GetProperty(key).EnumerateArray().Select(x=>x.GetInt32()).ToArray();
    static int[] Relics(Session game) => game.Engine.State.Relics.Select(x=>x.DefId).ToArray();

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    public void GhostQuotesRealPaymentAndHidesReplacement(int index)
    {
        using var active = RunProfile.Use(RunProfile.For("ironclad",14));
        var game = At(F.EventRelicTrader);
        var s=game.Engine.State;
        int[] held=Relics(game);
        int[] stock=s.EventRelicStock!.Select(i=>held[i]).ToArray();
        Assert.Equal(3,stock.Distinct().Count());
        var mark=Mark(s);
        for(int i=0;i<8;i++)
        {
            var trade=Info(game).GetProperty("trade");
            Assert.Equal(stock,Numbers(trade,"relics"));
            Assert.Single(trade.EnumerateObject());
            Assert.Equal(mark,Mark(s));
        }
        var again=At(F.EventRelicTrader);
        Assert.Equal(stock,Numbers(Info(again).GetProperty("trade"),"relics"));
        game.Apply(index,-1);
        again.Apply(index,-1);
        Assert.Equal(Relics(again),Relics(game));
        var paid=Info(game).GetProperty("settlement");
        Assert.Equal(stock[index],paid.GetProperty("relic").GetInt32());
        Assert.Equal(held.Where((_,i)=>i!=s.EventRelicStock![index]),Relics(game).SkipLast(1));
        Assert.Equal(Relics(game)[^1],Assert.Single(Numbers(paid,"received")));
        using var old=RunProfile.Use(RunProfile.For("ironclad",13));
        var legacy=At(F.EventRelicTrader,revision:13);
        Assert.False(Info(legacy).TryGetProperty("trade",out _));
        legacy.Apply(index,-1);
        Assert.Equal(Relics(legacy),Relics(game));
    }

    [Fact]
    public void EmptyShelfDoesNotGiveOrTakeAnything()
    {
        using var active=RunProfile.Use(RunProfile.For("ironclad",14));
        var game=At(F.EventRelicTrader,items:0);
        var held=Relics(game);
        Assert.Empty(Numbers(Info(game).GetProperty("trade"),"relics"));
        Assert.Equal(new[]{0,3},Numbers(View(game),"actions"));
        game.Apply(0,-1);
        Assert.Equal(held,Relics(game));
        Assert.False(Info(game).TryGetProperty("settlement",out _));
    }

    [Theory]
    [InlineData(0,0)]
    [InlineData(37,37)]
    [InlineData(100,100)]
    [InlineData(101,100)]
    public void ElderTakesNoMoreThanQuoted(int gold,int price)
    {
        using var active=RunProfile.Use(RunProfile.For("ironclad",14));
        var game=At(F.EventRanwidTheElder,gold);
        var s=game.Engine.State;
        var held=Relics(game);
        Assert.True(W.IsEventAllowed(s,F.EventRanwidTheElder));
        Assert.Contains(1,Numbers(View(game),"actions"));
        var before=Mark(s);
        Assert.Equal(price,Info(game).GetProperty("trade").GetProperty("price").GetInt32());
        Assert.Equal(before,Mark(s));
        game.Apply(1,-1);
        var bill=Info(game).GetProperty("settlement");
        Assert.Equal(price,bill.GetProperty("paid").GetInt32());
        Assert.Equal(gold-price,s.Gold);
        Assert.Equal(held.Length+1,Relics(game).Length);
        Assert.Equal(Relics(game)[^1],Assert.Single(Numbers(bill,"received")));
        game.Apply(1001,-1);
        Assert.Equal(bill.GetRawText(),Info(game).GetProperty("settlement").GetRawText());
    }

    [Theory]
    [InlineData(0)]
    [InlineData(2)]
    public void ElderGiftsMatchHeldObjects(int choice)
    {
        using var active=RunProfile.Use(RunProfile.For("ironclad",14));
        var game=At(F.EventRanwidTheElder);
        var s=game.Engine.State;
        var trade=Info(game).GetProperty("trade");
        Assert.Equal(1,trade.GetProperty("slot").GetInt32());
        int selected=trade.GetProperty("relic").GetInt32();
        var before=Relics(game);
        game.Apply(choice,-1);
        var paid=Info(game).GetProperty("settlement");
        Assert.Equal(choice==0?5:0,paid.GetProperty("potion").GetInt32());
        Assert.Equal(choice==0?0:selected,paid.GetProperty("relic").GetInt32());
        Assert.Equal(choice==0?0:5,s.PotionSlots[1]);
        Assert.Equal(4,s.PotionSlots[2]);
        var rewards=Numbers(paid,"received");
        Assert.Equal(choice==0?1:2,rewards.Length);
        Assert.Equal(before.Where(id=>choice==0||id!=selected).Concat(rewards),Relics(game));
    }

    [Theory]
    [InlineData(13,0)]
    [InlineData(13,1)]
    [InlineData(13,3)]
    [InlineData(14,0)]
    [InlineData(14,1)]
    [InlineData(14,3)]
    public void TrialRejectIsBindingOnlyForNewJourneys(int revision, int answer)
    {
        using var active=RunProfile.Use(RunProfile.For("ironclad",revision));
        var game=At(F.EventTrial,revision:revision);
        Assert.Contains(3,Numbers(View(game),"actions"));
        game.Apply(1,-1);
        var s=game.Engine.State;
        Assert.Equal(4,s.EventPage);
        Assert.Equal(revision==13,Numbers(View(game),"actions").Contains(3));
        if (revision>=14 && answer==3)
        {
            var mark=Mark(s);
            Assert.Throws<InvalidOperationException>(()=>game.Apply(3,-1));
            Assert.Equal(-1,game.Engine.Step(3,-1,out _,out _,out _));
            Assert.Equal(mark,Mark(s));
            Assert.Single(game.Actions);
            return;
        }
        game.Apply(answer,-1);
        if (answer==1)
        {
            Assert.Equal(RunPhase.Complete,s.Phase);
            Assert.Equal(0,s.PlayerHp);
            if (revision>=14)
            {
                var cause=View(game).GetProperty("defeatEvent");
                Assert.Equal("TRIAL",cause.GetProperty("key").GetString());
                Assert.True(cause.GetProperty("verdict").GetBoolean());
                Assert.False(View(game).TryGetProperty("defeatFight",out _));
            }
            return;
        }
        Assert.Equal(56,s.PlayerHp);
        if(answer==0)
        {
            Assert.InRange(s.EventPage,1,3);
            var direct=At(F.EventTrial,revision:revision);
            direct.Apply(0,-1);
            Assert.Equal(s.EventPage,direct.Engine.State.EventPage);
            foreach (var accepted in new[]{game,direct})
                Assert.Equal(revision==13,Numbers(View(accepted),"actions").Contains(3));
        }
        else Assert.Equal(F.EventResultPending,s.EventId);
    }

    [Theory]
    [InlineData(1,0)]
    [InlineData(1,1)]
    [InlineData(2,0)]
    [InlineData(2,1)]
    [InlineData(3,0)]
    [InlineData(3,1)]
    public void TrialVerdictCannotBeAvoidedByChangingOnesMind(int page,int action)
    {
        using var active=RunProfile.Use(RunProfile.For("ironclad",14));
        foreach (bool changedMind in new[]{false,true})
        {
            var game=At(F.EventTrial);
            if(changedMind)game.Apply(1,-1);
            game.Apply(0,-1);
            var s=game.Engine.State;
            s.EventPage=page;
            var mark=Mark(s);
            Assert.Equal(new[]{0,1},Numbers(View(game),"actions"));
            Assert.Throws<InvalidOperationException>(()=>game.Apply(3,-1));
            Assert.Equal(-1,game.Engine.Step(3,-1,out _,out _,out _));
            Assert.Equal(mark,Mark(s));
            Assert.Equal(changedMind?2:1,game.Actions.Count);
            game.Apply(action,-1);
            Assert.True(s.EventId!=F.EventTrial || s.Phase!=RunPhase.Event);
        }
    }
}

