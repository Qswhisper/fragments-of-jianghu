using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed class P2EventBurdenTests
{
    public static IEnumerable<object[]> Cases()
    {
        (int room, int page, int a, string card)[] cases = [
            (F.EventFieldOfManSizedHoles,0,0,"Normality"), (F.EventLuminousChoir,0,0,"SporeMind"),
            (F.EventGraveOfTheForgotten,0,0,"Decay"), (F.EventLostWisp,0,0,"Decay"),
            (F.EventPunchOff,0,0,"Injury"), (F.EventSunkenTreasury,0,1,"Greed"),
            (F.EventUnrestSite,0,0,"PoorSleep"), (F.EventThisOrThat,0,1,"Clumsy"),
            (F.EventWellspring,0,1,"Guilty"), (F.EventCrystalSphere,0,1,"Debt"),
            (F.EventTrial,1,0,"Regret"), (F.EventTrial,1,1,"Shame"), (F.EventTrial,2,1,"Regret"),
            (F.EventTrial,3,0,"Doubt"), (F.EventTrial,3,1,"Doubt")
        ];
        foreach (var (room,page,a,card) in cases)
            foreach (var copies in new[]{1,2})
                yield return new object[]{room,page,a,card,copies};
    }

    static JsonElement Info(Session game) =>
        JsonSerializer.SerializeToElement(game.View(),RunApi.Json).GetProperty("eventInfo");

    [Theory, MemberData(nameof(Cases))]
    public void ShownCostArrivesWithThePromisedIdentityAndCount(int room,int page,int a,string expected,int copies)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        var game=new Session("ironclad","BR8000093","kgame-wuxia-0.107.1-r14");
        var run=game.Engine;
        run.Reset(game.Seed);
        var s=run.State;
        s.NeowAwaitingProceed=false;
        s.CurrentNodeType=s.LastResolvedRoomType=F.NodeEvent;
        if (copies==2) s.Relics.Add(new RelicInstance(RelicEffects.BingBong));
        if (room==F.EventGraveOfTheForgotten) s.Deck.Add(new(W.NamedCard("Afterlife"),false));
        W.BeginEvent(s,room);
        s.EventPage=page;
        int id=W.NamedCard(expected);
        var rng=s.EventRngStream?.CallCount;
        var offer=Info(game).GetProperty("burdens")[a];
        Assert.Equal(id,offer.GetProperty("card").GetProperty("id").GetInt32());
        Assert.Equal(copies,offer.GetProperty("count").GetInt32());
        Assert.Equal(offer.GetRawText(),Info(game).GetProperty("burdens")[a].GetRawText());
        Assert.Equal(rng,s.EventRngStream?.CallCount);
        Assert.DoesNotContain(s.Deck,c=>c.DefId==id);
        game.Apply(a,-1);
        int remove=offer.GetProperty("remove").GetInt32();
        for(int n=0;n<remove;n++)
        {
            Assert.Equal(RunPhase.TransformSelect,s.Phase);
            Assert.DoesNotContain(s.Deck,c=>c.DefId==id);
            int[] mask=new int[F.MaxActions];
            run.WriteActionMask(mask);
            game.Apply(Array.IndexOf(mask,1),-1);
        }
        Assert.Equal(copies,s.Deck.Count(c=>c.DefId==id));
    }

    [Theory]
    [InlineData("echo:family:distance")]
    [InlineData("echo:transport:bargain")]
    [InlineData("echo:informer:receipt")]
    public void EachSearchEchoChargesOnceAndSurvivesAReopen(string story)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        Session Start(){
            var game=new Session("ironclad","BR8000093","kgame-wuxia-0.107.1-r14");
            game.Engine.Reset(game.Seed);
            var s=game.Engine.State;
            s.CurrentActIndex=2;
            s.Floor=38;
            s.CurrentNodeType=s.LastResolvedRoomType=F.NodeEvent;
            s.Continuity!.PendingStory=story;
            W.BeginEvent(s,F.EventCrystalSphere);
            return game;
        }
        var a=Start();
        Assert.Equal("DEBT",Info(a).GetProperty("burdens")[1].GetProperty("card").GetProperty("key").GetString());
        a.Apply(1,-1);
        var b=Start();
        foreach(var move in a.Actions)b.Apply(move.Action,move.Target);
        var t=b.Engine.State;
        Assert.Equal(6,t.CrystalSphere!.Divinations);
        Assert.Single(t.Deck,c=>c.DefId==W.NamedCard("Debt"));
        Assert.Equal(story,Assert.Single(t.Continuity!.Echoes).Key);
        Assert.Equal(a.Engine.State.Deck.ToArray(),t.Deck.ToArray());
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(2)]
    [InlineData(5)]
    public void TrialQuotesOnlyUpgradesThePlayerCanActuallyUse(int left)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        var game=new Session("ironclad","BR8000093","kgame-wuxia-0.107.1-r14");
        game.Engine.Reset(game.Seed);
        var s=game.Engine.State;
        s.CurrentNodeType=s.LastResolvedRoomType=F.NodeEvent;
        W.BeginEvent(s,F.EventTrial);
        s.EventPage=1;
        for(int i=left;i<s.Deck.Count;i++)s.Deck[i]=s.Deck[i] with { Upgraded=true };
        int count=Info(game).GetProperty("burdens")[1].GetProperty("upgrades").GetInt32();
        Assert.Equal(Math.Min(2,left),count);
        game.Apply(1,-1);
        for(int i=0;i<count;i++)
        {
            Assert.Equal(RunPhase.TransformSelect,s.Phase);
            game.Apply(i,-1);
        }
        Assert.NotEqual(RunPhase.TransformSelect,s.Phase);
        Assert.Equal(Math.Max(0,left-2),s.Deck.Count(c=>F.IsRunCardUpgradable(c)));
        Assert.Contains(s.Deck,c=>c.DefId==W.NamedCard("Shame"));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(RelicEffects.BowlerHat)]
    [InlineData(RelicEffects.Ectoplasm)]
    public void TrialAndTreasureShowActualGoldEvenWithModifiedIncome(int relic)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        foreach(int room in new[]{F.EventTrial,F.EventSunkenTreasury})
        {
            var game=new Session("ironclad","BR8000093","kgame-wuxia-0.107.1-r14");
            game.Engine.Reset(game.Seed);
            var s=game.Engine.State;
            s.CurrentNodeType=s.LastResolvedRoomType=F.NodeEvent;
            if(relic>0)s.Relics.Add(new(relic));
            W.BeginEvent(s,room);
            if(room==F.EventTrial)s.EventPage=2;
            int gold=s.Gold;
            var rng=s.EventRngStream?.CallCount;
            int amount=Info(game).GetProperty("burdens")[1].GetProperty("gold").GetInt32();
            Assert.Equal(rng,s.EventRngStream?.CallCount);
            if(room==F.EventTrial)Assert.Equal(relic==0?300:relic==RelicEffects.BowlerHat?375:0,amount);
            game.Apply(1,-1);
            Assert.Equal(gold+amount,s.Gold);
        }
    }

    [Fact]
    public void NoBurdenOnAcceptingTheFightOrTheOrder()
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        var game=new Session("ironclad","BR8000093","kgame-wuxia-0.107.1-r14");
        game.Engine.Reset(game.Seed);
        var s=game.Engine.State;
        W.BeginEvent(s,F.EventPunchOff);
        game.Apply(1,-1);
        Assert.False(Info(game).TryGetProperty("burdens",out _));
        W.BeginEvent(s,F.EventTrial);
        Assert.False(Info(game).TryGetProperty("burdens",out _));
        game.Apply(1,-1);
        Assert.False(Info(game).TryGetProperty("burdens",out _));
    }
}

