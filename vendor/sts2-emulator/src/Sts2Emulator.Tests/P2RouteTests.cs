using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;
using W = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed class P2RouteTests
{
    private static Session Start(int revision=14, int level=0)
    {
        var game = new Session("ironclad","BR8000019",$"kgame-wuxia-0.107.1-r{revision}",level);
        game.Engine.Reset(game.Seed);
        return game;
    }

    [Theory]
    [InlineData(0,75,14)]
    [InlineData(7,75,14)]
    [InlineData(8,80,14)]
    [InlineData(9,80,16)]
    public void D07_FirstMovesStayIntact(int level, int hp, int damage)
    {
        foreach(int revision in new[]{13,14})
        {
            using var scope=RunProfile.Use(RunProfile.For("ironclad",revision,level));
            foreach(int encounter in new[]{86,69})
            {
                var game=Start(revision,level);
                var s=game.Engine.State;
                Assert.Equal(0,game.Engine.StartCombat(s.Deck.Select(d=>d.DefId).ToArray(),
                    encounter,[],80,80,[],99));
                var combat=s.ActiveCombat!;
                if(encounter==86)
                {
                    var actor=Assert.Single(combat.Enemies);
                    Assert.Equal(72,actor.DefId);
                    Assert.Equal(revision==13?80:hp,actor.MaxHp);
                    Assert.Equal(actor.MaxHp,actor.Hp);
                    Assert.Equal(damage,actor.CurrentIntent.Magnitude);
                    Assert.Equal(20,BuffSystem.Get(actor.Buffs,BuffId.HardenedShell));
                }
                else
                {
                    Assert.Equal(3,combat.Enemies.Count);
                    Assert.Equal(3,combat.Enemies.Select(e=>e.MaxHp).Distinct().Count());
                    foreach(var actor in combat.Enemies)
                    {
                        if(revision==14)Assert.InRange(actor.Hp,level<8?40:46,level<8?46:52);
                        Assert.Equal(actor.Hp,actor.MaxHp);
                        Assert.Equal(0,actor.Hp%2);
                        Assert.Equal(F.DecimillipedeReattachHeal,BuffSystem.Get(actor.Buffs,BuffId.Reattach));
                    }
                }
            }
        }
    }

    [Theory]
    [InlineData(0,40)]
    [InlineData(8,46)]
    public void D07_AllDistinctOrderedInputsPreserveOriginalLegalSlots(int level,int lo)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14,level));
        int checkedCount=0;
        foreach(int a in Enumerable.Range(lo,7))
        foreach(int b in Enumerable.Range(lo,7))
        foreach(int c in Enumerable.Range(lo,7))
        {
            if(a==b || b==c || a==c)continue;
            int[] values=[a,b,c];
            var group=values.Select(x=>new EnemyState{Hp=x,MaxHp=x}).ToList();
            CombatFactory.FitDecimillipedeHp(group,level);
            Assert.Equal(3,group.Select(x=>x.Hp).Distinct().Count());
            for(int i=0;i<3;++i)
            {
                Assert.Equal(group[i].Hp,group[i].MaxHp);
                Assert.Equal(0,group[i].Hp%2);
                Assert.InRange(group[i].Hp,lo,lo+6);
                if(values[i]%2==0)Assert.Equal(values[i],group[i].Hp);
            }
            ++checkedCount;
        }
        Assert.Equal(210,checkedCount);
    }

    private static Session Door(int room,int floor,int region,bool beads,int revision=14)
    {
        var game=Start(revision);
        var s=game.Engine.State;
        s.Phase=RunPhase.Map;
        s.Act=region;
        s.Floor=floor-1;
        s.CurrentMapCoord=(F.MapStartCol,0);
        s.MapNodes.Clear();
        var a=new RunMapNode(F.MapStartCol,0){NodeType=F.NodeAncient};
        var b=new RunMapNode(F.MapStartCol,1){NodeType=F.NodeEvent};
        var c=new RunMapNode(F.MapStartCol,2){NodeType=F.NodeNormal};
        a.Children.Add((b.Col,b.Row)); b.Parents.Add((a.Col,a.Row));
        b.Children.Add((c.Col,c.Row)); c.Parents.Add((b.Col,b.Row));
        foreach(var n in new[]{a,b,c})s.MapNodes.Add((n.Col,n.Row),n);
        s.EventSequence=[F.EventBrainLeech];
        s.EventSequenceIndex=0;
        s.NormalEncountersVisited=3;
        s.Relics.Add(new(RelicEffects.MawBank));
        if(beads)s.Relics.Add(new(123));
        s.UnknownMapPointMonsterOdds=room==F.NodeNormal?1:-1;
        s.UnknownMapPointShopOdds=room==F.NodeShop?1:-1;
        s.UnknownMapPointTreasureOdds=room==F.NodeRelic?1:-1;
        s.UnknownMapPointEliteOdds=-1;
        RunMapGenerator.RefreshMapOptions(s);
        return game;
    }

    [Theory]
    [InlineData(F.NodeNormal,false)]
    [InlineData(F.NodeNormal,true)]
    [InlineData(F.NodeEvent,false)]
    [InlineData(F.NodeEvent,true)]
    [InlineData(F.NodeRelic,false)]
    [InlineData(F.NodeRelic,true)]
    [InlineData(F.NodeShop,false)]
    [InlineData(F.NodeShop,true)]
    public void D05_RealEdgesRespectUnknownOutcomeAndCounter(int room,bool beads)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        foreach(int region in new[]{F.ActUnderdocks,F.ActOvergrowth})
        foreach(int floor in new[]{12,13,14})
        {
            var game=Door(room,floor,region,beads);
            var s=game.Engine.State;
            int expected=room==F.NodeNormal&&beads?F.NodeEvent:room;
            int next=RunMapGenerator.NextNormalEncounter(s);
            int draws=s.Rng.UnknownMapPoint.CallCount, money=s.Gold;
            int chest=expected==F.NodeRelic ? game.Engine.Clone().State.PlayerRng.Rewards.NextInt(42,53) : 0;
            game.Apply(0,-1);
            Assert.Equal(floor,s.Floor);
            Assert.Equal(draws+1,s.Rng.UnknownMapPoint.CallCount);
            Assert.Equal(expected,s.LastResolvedRoomType);
            Assert.Equal(expected==F.NodeNormal?4:3,s.NormalEncountersVisited);
            Assert.Equal(money+12+chest,s.Gold);
            if(expected==F.NodeNormal)Assert.Equal(next,s.ActiveCombat!.EncounterId);
            if(expected==F.NodeEvent)
            {
                Assert.Equal(F.EventBrainLeech,s.EventId);
                Assert.Equal(next,RunMapGenerator.NextNormalEncounter(s));
            }
            var fresh=Door(room,floor,region,beads);
            fresh.Apply(0,-1);
            Assert.Equal(s.LastResolvedRoomType,fresh.Engine.State.LastResolvedRoomType);
            Assert.Equal(s.Rng.UnknownMapPoint.CallCount,fresh.Engine.State.Rng.UnknownMapPoint.CallCount);
            var before=JsonSerializer.Serialize(s.Rng,RunApi.Json);
            _=JsonSerializer.Serialize(game.View(),RunApi.Json);
            Assert.Equal(before,JsonSerializer.Serialize(s.Rng,RunApi.Json));
        }
    }

    [Fact]
    public void D05_R13StillReconstructsItsForcedFight()
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",13));
        var game=Door(F.NodeEvent,13,F.ActUnderdocks,true,13);
        game.Apply(0,-1);
        Assert.Equal(9,game.Engine.State.ActiveCombat!.EncounterId);
        Assert.Equal(4,game.Engine.State.NormalEncountersVisited);
    }
    private static Session Leaf(bool add,int chosen=F.EventBrainLeech,bool echo=false,int hp=60,int revision=14)
    {
        var game=Start(revision);
        Assert.True(game.Engine.EnterNextAct());
        var s=game.Engine.State;
        s.Phase=RunPhase.Map;
        s.CurrentNodeType=F.NodeEvent;
        s.Floor=20;
        s.PlayerHp=hp;
        s.EventSequence=[chosen,F.EventPotionCourier,F.EventTheLegendsWereTrue,F.EventAromaOfChaos];
        s.EventSequenceIndex=0;
        if(add)s.Relics.Add(new(F.RelicNewLeaf));
        if(echo)s.Continuity!.Facts.Add(new("family",0,true,1,2));
        return game;
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void D06_LeafNeverPreemptsTheNextRoomOrEcho(bool echo)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        foreach(bool leaf in new[]{false,true})
        {
            var game=Leaf(leaf,echo:echo);
            var s=game.Engine.State;
            W.EnterEvent(s);
            Assert.Equal(echo?F.EventPotionCourier:F.EventBrainLeech,s.EventId);
            if(echo)Assert.Equal("echo:family:shelter",s.Continuity!.ActiveStory);
            Assert.Contains(s.EventId,s.VisitedEventIds);
            Assert.Equal(1,s.EventSequenceIndex);
            Assert.DoesNotContain(F.EventTheLegendsWereTrue,s.VisitedEventIds);
        }
    }

    [Theory]
    [InlineData(0)]
    [InlineData(3)]
    public void D06_NaturalMapIsVisitedOnceAndRedeemedInItsOwnAct(int choice)
    {
        using var scope=RunProfile.Use(RunProfile.For("ironclad",14));
        var game=Leaf(true,F.EventTheLegendsWereTrue);
        var s=game.Engine.State;
        W.EnterEvent(s);
        Assert.Equal(F.EventTheLegendsWereTrue,s.EventId);
        game.Apply(choice,-1);
        Assert.Contains(F.EventTheLegendsWereTrue,s.VisitedEventIds);
        Assert.Equal(choice==0?1:0,s.Deck.Count(c=>c.DefId==F.SpoilsMapCard));
        var again=game.Engine.Clone().State;
        W.EnterEvent(again);
        Assert.NotEqual(F.EventTheLegendsWereTrue,again.EventId);
        Assert.True(game.Engine.EnterNextAct());
        var map=JsonSerializer.SerializeToElement(game.View(),RunApi.Json).GetProperty("map");
        var marks=map.EnumerateArray().Where(n=>n.TryGetProperty("spoilsMark",out var m)&&m.GetBoolean()).ToArray();
        if(choice!=0){Assert.Empty(marks);return;}
        var mark=Assert.Single(marks);
        var destination=(mark.GetProperty("x").GetInt32(),mark.GetProperty("y").GetInt32());
        s.CurrentMapCoord=s.MapNodes[destination].Parents.First();
        s.Phase=RunPhase.Map;
        s.AwaitingActStartNode=false;
        RunMapGenerator.RefreshMapOptions(s);
        int prior=s.Gold;
        game.Apply(Array.FindIndex(s.MapOptionCoords,p=>p==destination),-1);
        Assert.Equal(prior+600,s.Gold);
        Assert.DoesNotContain(s.Deck,c=>c.DefId==F.SpoilsMapCard);
        SpoilsMapRules.AfterRoomEntered(s);
        Assert.Equal(prior+600,s.Gold);
    }

    [Theory]
    [InlineData(14, 0, 600, 12)]
    [InlineData(14, RelicEffects.BowlerHat, 750, 15)]
    [InlineData(14, RelicEffects.Ectoplasm, 0, 0)]
    // A pre-r14 unknown shop still pays the bank twice. The cache pays once.
    [InlineData(13, RelicEffects.BowlerHat, 750, 30)]
    public void D06_MapPaymentIsDistinctFromTheSameStationsMawBank(int revision, int relic, int cache, int bank)
    {
        using var scope = RunProfile.Use(RunProfile.For("ironclad",revision));
        var game = Door(F.NodeShop,12,F.ActOvergrowth,false,revision);
        var s = game.Engine.State;
        s.Deck.Add(new(F.SpoilsMapCard,false));
        s.SpoilsMaps.Add(new(s.CurrentActIndex,F.MapStartCol,1));
        if (relic != 0) s.Relics.Add(new(relic));
        int coins = s.Gold;
        for (int i=0;i<2;i++)
        {
            var map = JsonSerializer.SerializeToElement(game.View(),RunApi.Json).GetProperty("map");
            var marked = Assert.Single(map.EnumerateArray().Where(n => n.TryGetProperty("spoilsMark",out _)));
            Assert.Equal(revision == 14,marked.TryGetProperty("spoilsGold",out var amount));
            if (revision == 14) Assert.Equal(cache,amount.GetInt32());
            Assert.All(map.EnumerateArray().Where(n => !n.TryGetProperty("spoilsMark",out _)),
                n => Assert.False(n.TryGetProperty("spoilsGold",out _)));
            Assert.Equal(coins,s.Gold);
            Assert.Single(s.SpoilsMaps);
        }
        game.Apply(0,-1);
        Assert.Equal(RunPhase.Shop,s.Phase);
        Assert.Equal(coins+cache+bank,s.Gold);
        Assert.Empty(s.SpoilsMaps);
        Assert.DoesNotContain(s.Deck,c=>c.DefId==F.SpoilsMapCard);
        SpoilsMapRules.AfterRoomEntered(s);
        Assert.Equal(coins+cache+bank,s.Gold);
    }

    [Fact]
    public void D06_EligibilityAndLegacyRemainSeparate()
    {
        using(var scope=RunProfile.Use(RunProfile.For("ironclad",14)))
        {
            var low=Leaf(true,F.EventTheLegendsWereTrue,hp:9).Engine.State;
            W.EnterEvent(low);
            Assert.NotEqual(F.EventTheLegendsWereTrue,low.EventId);
            var spent=Leaf(true,F.EventTheLegendsWereTrue).Engine.State;
            spent.VisitedEventIds.Add(F.EventTheLegendsWereTrue);
            spent.EventSequence=[F.EventTheLegendsWereTrue];
            W.EnterEvent(spent);
            Assert.NotEqual(F.EventTheLegendsWereTrue,spent.EventId);
            Assert.Contains(spent.EventId,spent.VisitedEventIds);
        }
        using(var scope=RunProfile.Use(RunProfile.For("ironclad",13)))
        {
            var old=Leaf(true,revision:13).Engine.State;
            W.EnterEvent(old);
            Assert.Equal(F.EventTheLegendsWereTrue,old.EventId);
            Assert.Equal(0,old.EventSequenceIndex);
        }
    }
}

