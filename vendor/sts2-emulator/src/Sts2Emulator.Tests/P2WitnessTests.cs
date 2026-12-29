using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;
using J = Sts2Emulator.Core.Run.JourneyContinuityRules;

namespace Sts2Emulator.Tests;

public sealed class P2WitnessTests
{
    static Session Start(int room, string story, int revision=14, bool full=false)
    {
        var game=new Session("silent","BR8000093",$"kgame-wuxia-0.107.1-r{revision}");
        using var scope=RunProfile.Use(game.Profile);
        game.Engine.Reset(game.Seed);
        var s=game.Engine.State;
        s.NeowAwaitingProceed=false;
        s.CurrentActIndex=story=="root:school"?0:story=="root:informer"?1:2;
        s.Floor=new[]{6,21,38}[s.CurrentActIndex];
        s.CurrentNodeType=s.LastResolvedRoomType=F.NodeEvent;
        var c=s.Continuity!;
        if (story.StartsWith("echo:",StringComparison.Ordinal))
        {
            string chain=story.Split(':')[1];
            c.PendingStory=story;
            c.Facts.Add(new(chain,chain=="school"?0:1,true,chain=="informer"?2:1,chain=="informer"?21:6));
        }
        if(room==F.EventSelfHelpBook)
        {
            s.Deck.Add(new(W.NamedCard("DaggerSpray"),true));
            s.Deck.Add(new(W.NamedCard("DefendIronclad"),false));
            s.Deck.Add(new(W.NamedCard("Inflame"),false));
        }
        if(full)for(int i=0;i<s.UsablePotionSlotCount;i++)s.PotionSlots[i]=W.NamedPotion("BloodPotion");
        W.BeginEvent(s,room);
        Assert.Equal(story,c.ActiveStory);
        return game;
    }

    static JourneyReceipt? Bill(Session game)
    {
        var c=game.Engine.State.Continuity!;
        return c.ActiveStory.StartsWith("echo:",StringComparison.Ordinal)?
            Assert.Single(c.Echoes).Receipt:Assert.Single(c.Facts).Receipt;
    }

    static void Replay(Session game,int room,string story,bool full=false)
    {
        var copy=Start(room,story,full:full);
        foreach (var move in game.Actions)copy.Apply(move.Action,move.Target);
        Assert.Equal(Bill(game),Bill(copy));
        var a=game.Engine.State;var b=copy.Engine.State;
        Assert.Equal(a.PotionSlots,b.PotionSlots);
        Assert.Equal(a.Deck.ToArray(),b.Deck.ToArray());
        Assert.Equal(a.Phase,b.Phase);
        Assert.Equal(a.Continuity!.BlockPreparation,b.Continuity!.BlockPreparation);
        Assert.Equal(a.Continuity.Echoes.ToArray(),b.Continuity.Echoes.ToArray());
    }

    public static IEnumerable<object[]> Bottles()
    {
        foreach(var story in new[]{"root:informer","echo:family:shelter","echo:transport:joined"})
            foreach(int n in new[]{0,1,2,3})
                foreach(bool full in new[]{false,true}) yield return new object[]{story,n,full};
    }

    [Theory,MemberData(nameof(Bottles))]
    public void CourierSeparatesGivingUpTheInformantFromTakingMedicine(string story,int take,bool full)
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        var game=Start(F.EventPotionCourier,story,full:full);
        var s=game.Engine.State;
        game.Apply(0,-1);
        var c=s.Continuity!;
        bool block=story!="root:informer";
        Assert.Equal(block,c.BlockPreparation);
        Assert.Equal(3,Bill(game)!.Offered);
        Assert.False(Bill(game)!.Closed);
        if(full)
        {
            Assert.Throws<InvalidOperationException>(()=>game.Apply(0,-1));
            Assert.Equal(0,Bill(game)!.Taken);
        }
        var fork=game.Engine.Clone().State.Continuity!;
        for(int i=0;i<take;i++)
        {
            if(full)game.Apply(1000+i,-1);
            Assert.Equal(i,Bill(game)!.Taken);
            game.Apply(0,-1);
            Assert.Equal(i+1,Bill(game)!.Taken);
            if(i==0)Replay(game,F.EventPotionCourier,story,full);
        }
        if(take<3)game.Apply(F.RewardSkipAction,-1);
        var bill=Bill(game)!;
        Assert.True(bill.Closed);
        Assert.Equal(take,bill.Taken);
        Assert.Equal(take>0?W.NamedPotion("FoulPotion"):0,bill.Item);
        Assert.Equal(0,block?fork.Echoes.Single().Receipt!.Taken:fork.Facts.Single().Receipt!.Taken);
        Assert.Equal(RunPhase.Event,s.Phase);
        Assert.Equal(F.EventResultPending,s.EventId);
        if(take>0)game.Apply(1000,-1);
        Assert.Equal(bill,Bill(game));
        Replay(game,F.EventPotionCourier,story,full);
        Assert.Equal(block,c.BlockPreparation);
        if(block)
        {
            s.LastResolvedRoomType=F.NodeElite;
            J.ChooseElite(s,37);
            Assert.True(c.ActiveDisruption);
            Assert.False(c.BlockPreparation);
            J.ChooseElite(s,37);
            Assert.False(c.ActiveDisruption);
        }
        else Assert.False(Assert.Single(c.Facts).Helped);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void OneGiftMayBeLeftBehind(bool take)
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        var game=Start(F.EventPotionCourier,"root:informer");
        game.Apply(1,-1);
        var s=game.Engine.State;
        int id=s.RewardPotion;
        game.Apply(take?0:3,-1);
        Assert.True(s.Continuity!.Facts.Single().Helped);
        Assert.Equal(1,Bill(game)!.Offered);
        Assert.Equal(take?id:0,Bill(game)!.Item);
        Assert.Equal(take?1:0,Bill(game)!.Taken);
        Assert.True(Bill(game)!.Closed);
    }

    [Theory]
    [InlineData(0,"Sharp")]
    [InlineData(1,"Nimble")]
    [InlineData(2,"Swift")]
    public void BookRecordsTheSelectedInstance(int choice,string skill)
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        foreach (string story in new[]{"echo:school:fellowship","echo:informer:allies"})
        {
            var game=Start(F.EventSelfHelpBook,story);
            var s=game.Engine.State;
            int index=s.Deck.Count-3+choice;
            game.Apply(choice,-1);
            Assert.Equal(choice==0,s.Continuity!.BlockPreparation);
            Assert.False(Bill(game)!.Closed);
            Replay(game,F.EventSelfHelpBook,story);
            game.Apply(index,-1);
            var bill=Bill(game)!;
            Assert.True(bill.Closed);
            Assert.Equal(s.Deck[index].DefId,bill.Item);
            Assert.Equal(choice==0,bill.Upgraded);
            Assert.Equal(2,bill.Amount);
            Assert.Equal(skill,bill.Enchantment);
            Assert.Equal(s.Deck[index].Enchantment.ToString(),bill.Enchantment);
            Replay(game,F.EventSelfHelpBook,story);
        }
    }

    [Theory]
    [InlineData("root:school",0,0)]
    [InlineData("root:school",1,0)]
    [InlineData("root:school",1,3)]
    [InlineData("root:school",1,-1)]
    [InlineData("echo:school:divided",0,0)]
    [InlineData("echo:school:divided",0,3)]
    public void BookOrPotionOfferRecordsOnlyTheActualNewCard(string story,int action,int pick)
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",14));
        int room=story=="root:school"?F.EventBrainLeech:F.EventTheFutureOfPotions;
        var game=Start(room,story,full:true);
        var s=game.Engine.State;
        int original=s.Deck.Count;
        game.Apply(action,-1);
        Assert.False(Bill(game)!.Closed);
        if(s.Phase==RunPhase.RelicReward && pick!=-1)
        {
            game.Apply(0,-1);
            Assert.Equal(RunPhase.CardReward,s.Phase);
            Assert.False(Bill(game)!.Closed);
        }
        game.Apply(pick==-1?3:pick,-1);
        var r=Bill(game)!;
        Assert.True(r.Closed);
        Assert.Equal(pick==0?1:0,r.Taken);
        if(pick==0)
        {
            Assert.Equal(s.Deck[original].DefId,r.Item);
            Assert.Equal(s.Deck[original].Upgraded,r.Upgraded);
            if(room==F.EventTheFutureOfPotions)Assert.True(r.Upgraded);
        }
        Replay(game,room,story,true);
    }

    [Fact]
    public void LegacyChoiceCannotAssertAPickup()
    {
        using var scope=RunProfile.Use(RunProfile.For("silent",13));
        var game=Start(F.EventPotionCourier,"root:informer",13);
        game.Apply(0,-1);game.Apply(3,-1);
        Assert.Null(Bill(game));
        var json=JsonSerializer.Serialize(game.Engine.State.Continuity!.Facts,RunApi.Json);
        Assert.DoesNotContain("receipt",json);
    }
}

