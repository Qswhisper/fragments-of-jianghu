using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed class DepotSearchTests
{
    static Session Visit(string rules, string? story = null, bool doubleCopy = false)
    {
        var session = new Session("silent","BR8000096",rules);
        session.Engine.Reset(session.Seed);
        var s = session.Engine.State;
        s.NeowAwaitingProceed = false;
        s.CurrentActIndex = 2;
        s.Floor = 46;
        s.CurrentNodeType = s.LastResolvedRoomType = F.NodeEvent;
        s.Gold = 207;
        if (story != null) s.Continuity!.PendingStory = story;
        if (doubleCopy) s.Relics.Add(new RelicInstance(RelicEffects.BingBong));
        W.BeginEvent(s,F.EventCrystalSphere);
        return session;
    }

    static JsonElement UI(Session game) => JsonSerializer.SerializeToElement(game.View(),RunApi.Json);
    static JsonElement Grid(Session game) => UI(game).GetProperty("sphere");
    static int[] Legal(Session game) => UI(game).GetProperty("actions").EnumerateArray().Select(v=>v.GetInt32()).ToArray();
    static IDisposable Rules(int n) => RunProfile.Use(RunProfile.For("silent",n));

    [Theory]
    [InlineData(null)]
    [InlineData("echo:family:distance")]
    [InlineData("echo:transport:bargain")]
    [InlineData("echo:informer:receipt")]
    public void EntryAndCreditKeepTheSameBoard(string? echo)
    {
        using var scope = Rules(17);
        var cash = Visit(WuxiaRules.Version,echo);
        var credit = Visit(WuxiaRules.Version,echo);
        var a = cash.Engine.State;
        var b = credit.Engine.State;
        var offer = UI(cash).GetProperty("eventInfo");
        var price = offer.GetProperty("value0").GetInt32();
        Assert.Equal(9,offer.GetProperty("search").GetProperty("cash").GetInt32());
        Assert.Equal(16,offer.GetProperty("search").GetProperty("credit").GetInt32());
        cash.Apply(0,-1); credit.Apply(1,-1);
        Assert.Equal(207-price,a.Gold);
        Assert.Equal(207,b.Gold);
        Assert.Single(b.Deck,c=>c.DefId==W.NamedCard("Debt"));
        Assert.Equal(9,a.CrystalSphere!.Divinations);
        Assert.Equal(16,b.CrystalSphere!.Divinations);
        Assert.Equal(a.CrystalSphere.CellItem,b.CrystalSphere.CellItem);
        Assert.Equal(a.CrystalSphereRng!.CallCount,b.CrystalSphereRng!.CallCount);
        Assert.Equal(0,Grid(cash).GetProperty("goods").GetArrayLength());
        Assert.Equal(0,Grid(credit).GetProperty("goods").GetArrayLength());
        Assert.DoesNotContain(F.CrystalSphereCollect,Legal(cash));
        if(echo!=null) Assert.Equal(echo,Assert.Single(b.Continuity!.Echoes).Key);
    }

    [Theory]
    [InlineData(0,3)]
    [InlineData(1,6)]
    public void R16KeepsOneUsePerClickAndSettlesOnItsLastMove(int option,int uses)
    {
        Assert.Equal(16,WuxiaRules.Revision(WuxiaRules.SixteenthVersion));
        Assert.Equal(17,WuxiaRules.Revision(WuxiaRules.Version));
        using var scope = Rules(16);
        var run = Visit(WuxiaRules.SixteenthVersion);
        Assert.False(UI(run).GetProperty("eventInfo").TryGetProperty("search",out _));
        run.Apply(option,-1);
        var board = run.Engine.State.CrystalSphere!;
        var gold = board.Items.First(i=>i.Kind==CrystalSphereItemKind.Gold && !i.IsBigGold);
        Assert.False(Grid(run).TryGetProperty("total",out _));
        run.Apply(F.CrystalSphereSmallToolAction+CrystalSphereGame.Index(gold.X,gold.Y),-1);
        while(--uses>0)
        {
            Assert.Equal(uses,board.Divinations);
            run.Apply(Legal(run)[0],-1);
        }
        Assert.Null(run.Engine.State.CrystalSphere);
        Assert.Equal(RunPhase.RelicReward,run.Engine.State.Phase);
    }

    [Fact]
    public void OnlyKnownGoodsVisibleAndReceiptReplaysExactlyOnce()
    {
        using var scope = Rules(17);
        var game = Visit(WuxiaRules.Version);
        game.Apply(0,-1);
        var s = game.Engine.State;
        var board = s.CrystalSphere!;
        var chest = board.Items[0];
        int calls = s.CrystalSphereRng!.CallCount;
        int Point(int x,int y) => CrystalSphereGame.Index(chest.X+x,chest.Y+y);
        game.Apply(Point(1,1),-1);
        var first = Grid(game).GetProperty("goods");
        Assert.Equal(1,first.GetArrayLength());
        Assert.Equal(5,first[0].GetProperty("needed").GetInt32());
        game.Apply(Point(2,2),-1);
        Assert.Equal(2,board.WorkToFinish(chest));
        int cell = F.CrystalSphereSmallToolAction+Point(3,0);
        game.Apply(cell,-1);
        Assert.Equal(2,board.Divinations);
        var clone = s.Clone().CrystalSphere!;
        Assert.Equal(9,clone.TotalWork);
        Assert.All(Legal(game),a=>Assert.InRange(a,121,241));
        foreach(var invalid in new[]{cell,Point(0,3),F.CrystalSphereCollect})
            Assert.Throws<InvalidOperationException>(()=>game.Apply(invalid,-1));
        Assert.Equal(2,board.Divinations);
        game.Apply(F.CrystalSphereSmallToolAction+Point(0,3),-1);
        game.Apply(Legal(game)[0],-1);
        Assert.Equal(new[]{F.CrystalSphereCollect},Legal(game));
        Assert.Equal(0,Grid(game).GetProperty("remaining").GetInt32());
        Assert.Equal(calls,s.CrystalSphereRng!.CallCount);
        var reopened = Visit(WuxiaRules.Version);
        foreach(var move in game.Actions) reopened.Apply(move.Action,move.Target);
        Assert.Equal(Grid(game).GetRawText(),Grid(reopened).GetRawText());
        foreach(var live in new[]{game,reopened})
        {
            live.Apply(F.CrystalSphereCollect,-1);
            Assert.Null(live.Engine.State.CrystalSphere);
            Assert.Equal(RunPhase.RelicReward,live.Engine.State.Phase);
            Assert.NotEqual(0,live.Engine.State.RelicReward);
            Assert.Throws<InvalidOperationException>(()=>live.Apply(F.CrystalSphereCollect,-1));
        }
        Assert.Equal(UI(game).GetProperty("rewards").GetRawText(),UI(reopened).GetProperty("rewards").GetRawText());
    }

    [Fact]
    public void EveryChestProgressQuoteMatchesTheCheapestRealSequence()
    {
        var board = CrystalSphereGame.Create(new Sts2Emulator.Core.Rng.GameRng(123456),9,true);
        var box = board.Items[0];
        var squares = (from x in Enumerable.Range(0,4) from y in Enumerable.Range(0,4)
                       select (x:box.X+x, y:box.Y+y)).ToArray();
        // Independent shortest cost over all subsets, considering every possible center.
        var lifts = new List<int>();
        for (int x=0; x<11; x++)
        for (int y=0; y<11; y++)
        {
            int bits=0;
            for(int i=0;i<16;i++)
                if(Math.Abs(squares[i].x-x)<=1 && Math.Abs(squares[i].y-y)<=1) bits|=1<<i;
            if(bits!=0)lifts.Add(bits);
        }
        int[] costs=new int[65536];
        for(int missing=0;missing<costs.Length;missing++)
        {
            int cost=missing==0?0:16;
            for(int i=0;i<16;i++)
            {
                bool hidden=(missing&(1<<i))!=0;
                board.Hidden[CrystalSphereGame.Index(squares[i].x,squares[i].y)]=hidden;
                if(hidden) cost=Math.Min(cost,costs[missing^(1<<i)]+1);
            }
            foreach(int bits in lifts)
                if((missing&bits)!=0)cost=Math.Min(cost,costs[missing&~bits]+3);
            costs[missing]=cost;
            Assert.Equal(cost,board.WorkToFinish(box));
        }
    }

    [Fact]
    public void QueuedMoneyStaysSeparateAndIsNeverCreditedBeforePickup()
    {
        using var scope = Rules(17);
        var game = Visit(WuxiaRules.Version);
        game.Apply(1,-1);
        var state = game.Engine.State;
        var board = state.CrystalSphere!;
        foreach(var g in board.Items.Where(i=>i.Kind==CrystalSphereItemKind.Gold))
            for(int dx=0;dx<g.Width;dx++)
                game.Apply(121+CrystalSphereGame.Index(g.X+dx,g.Y),-1);
        while(!board.IsFinished)
            game.Apply(Enumerable.Range(0,121).First(i=>board.Hidden[i]&&board.CellItem[i]<0)+121,-1);
        Assert.Equal(207,state.Gold);
        game.Apply(F.CrystalSphereCollect,-1);
        Assert.Equal(207,state.Gold);
        for(int pending=7;pending>0;pending--)
        {
            var queue=UI(game).GetProperty("eventInfo").GetProperty("searchQueue");
            Assert.Equal(pending,queue.GetProperty("gold").GetInt32());
            game.Apply(0,-1);
        }
        Assert.Equal(317,state.Gold);
    }

    [Fact]
    public void RestrictionsAreVisibleBeforeCollection()
    {
        using var scope = Rules(17);
        var game = Visit(WuxiaRules.Version);
        var state = game.Engine.State;
        state.Relics.Add(new RelicInstance(RelicEffects.Ectoplasm));
        state.Relics.Add(new RelicInstance(RelicEffects.Sozu));
        game.Apply(1,-1);
        Assert.True(Grid(game).GetProperty("noGold").GetBoolean());
        Assert.True(Grid(game).GetProperty("noMedicine").GetBoolean());
    }

    [Theory]
    [InlineData(false,1)]
    [InlineData(true,2)]
    public void SealTakesEffectOnlyOnLastSquare(bool doubled,int copies)
    {
        using var scope = Rules(17);
        var game = Visit(WuxiaRules.Version,doubleCopy:doubled);
        game.Apply(1,-1);
        var s = game.Engine.State;
        var curse = s.CrystalSphere!.Items.Single(o=>o.Kind==CrystalSphereItemKind.Curse);
        int Count(string name)=>s.Deck.Count(c=>c.DefId==W.NamedCard(name));
        for(int k=0;k<4;k++)
        {
            Assert.Equal(0,Count("Doubt"));
            game.Apply(121+CrystalSphereGame.Index(curse.X+k/2,curse.Y+k%2),-1);
        }
        Assert.Equal(copies,Count("Debt"));
        Assert.Equal(copies,Count("Doubt"));
        Assert.Equal(copies,Grid(game).GetProperty("curseCount").GetInt32());
        Assert.Equal(12,s.CrystalSphere!.Divinations);
    }
}
