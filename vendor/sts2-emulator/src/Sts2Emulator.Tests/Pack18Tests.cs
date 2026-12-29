using System.Text.Json;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Xunit;
using Xunit.Abstractions;
namespace Sts2Emulator.Tests;
public class Pack18Tests(ITestOutputHelper output)
{
    [Fact]
    public void BR8000033FlakCannonReproduction()
    {
        using var p=RunProfile.Use(RunProfile.For("defect",8,9));
        using var lab=BalanceSimulationProfile.Use(new(Continuity:false,ActEventEligibility:true,AuditTurnDeaths:true));
        var e=new RunEngine();e.Reset("BR8000033");
        (int Action,int Target)[] moves=[new(2,-1),new(0,-1),new(0,-1),new(1,-1),new(0,0),new(1,0),new(2,-1),new(3,-1),new(1,-1),new(0,-1),new(5,-1),new(0,0),new(4,-1),new(0,-1),new(0,-1),new(0,-1),new(2,-1),new(3,-1),new(1,-1),new(3,-1),new(0,-1),new(0,-1),new(0,-1),new(1,0),new(0,0),new(2,-1),new(2,-1),new(3,-1),new(1,-1),new(6,-1),new(5,-1),new(0,-1),new(0,-1),new(0,-1),new(3,-1),new(0,-1),new(2,-1),new(2,0),new(1,0),new(2,-1),new(2,-1),new(1,0),new(1,0),new(0,-1),new(0,-1),new(0,-1),new(1,-1),new(3,-1),new(1,-1),new(0,-1),new(0,-1),new(0,-1),new(3,0),new(0,-1),new(1,-1),new(3,-1),new(0,-1),new(2,0),new(2,-1),new(5,0),new(6,0),new(2,0),new(0,-1),new(0,-1),new(3,-1),new(3,-1),new(1,-1),new(1,-1),new(15,-1),new(1,-1),new(0,-1),new(3,-1),new(2,0),new(2,0),new(2,-1),new(2,-1),new(3,-1),new(3,-1),new(5,-1),new(2,0),new(0,0),new(0,-1),new(2,-1),new(1,-1),new(3,0),new(0,0),new(2,-1),new(0,0),new(2,0),new(3,-1),new(3,0),new(2,-1),new(1,0),new(2,-1),new(0,-1),new(0,-1),new(0,-1),new(0,-1),new(3,-1),new(3,-1),new(0,-1),new(3,-1),new(0,-1),new(0,-1),new(1,-1),new(0,-1),new(2,-1),new(5,-1),new(5,-1),new(2,0),new(2,-1),new(4,-1),new(1,-1),new(2,-1),new(2,-1),new(0,-1),new(1,-1),new(3,-1),new(6,-1),new(1,0),new(5,-1),new(3,-1),new(2,-1),new(1,-1),new(2,-1),new(3,0),new(0,-1),new(0,-1),new(0,-1),new(3,-1),new(3,-1),new(1,-1),new(0,-1),new(1,-1),new(1,-1),new(3,-1),new(0,-1),new(0,-1),new(1,-1),new(0,0),new(1,3),new(2,-1),new(3,-1),new(6,-1),new(5,2),new(5,-1),new(0,-1),new(2,-1),new(2,0),new(2,-1),new(0,-1),new(3,0),new(0,0),new(2,-1),new(1,-1),new(2,-1),new(2,-1),new(2,-1),new(3,-1),new(0,-1),new(0,-1),new(0,-1),new(0,-1),new(3,-1),new(0,-1),new(0,-1),new(1,-1),new(0,-1),new(3,0),new(0,-1),new(1,0),new(1,0),new(1,-1),new(2,0),new(3,0),new(0,-1),new(2,-1),new(0,-1),new(0,-1),new(1,-1),new(5,-1),new(1,0),new(0,-1),new(0,-1),new(2,-1),new(0,-1),new(3,-1),new(1,-1),new(2,-1),new(1,0),new(3,0),new(0,0),new(0,-1),new(1,-1),new(0,-1),new(0,0),new(1,-1),new(2,-1),new(2,-1),new(2,-1),new(0,-1),new(2,-1),new(0,-1),new(2,0),new(2,0),new(0,-1),new(1,-1),new(3,-1),new(2,-1),new(2,-1),new(2,-1),new(3,0),new(0,0),new(1,-1),new(2,-1),new(0,-1),new(0,-1),new(0,-1),new(1,-1),new(3,-1),new(0,-1),new(2,-1),new(0,-1),new(1,-1),new(3,-1),new(0,-1),new(2,0),new(2,-1),new(1,0),new(1,0),new(1,1),new(2,-1),new(4,-1),new(7,-1),new(4,0),new(0,-1),new(1,-1),new(2,-1),new(0,-1),new(2,1),new(2,1),new(2,-1),new(1,0),new(2,1),new(1,-1),new(0,-1),new(0,-1),new(0,-1),new(3,-1),new(3,-1),new(0,-1),new(13,-1),new(8,-1),new(8,-1),new(10,-1),new(14,-1),new(0,-1),new(3,-1),new(0,-1),new(1,0),new(4,-1),new(0,-1),new(2,-1),new(3,0),new(2,-1),new(2,0),new(3,-1),new(0,0),new(2,-1),new(0,-1),new(1,-1),new(1,0),new(2,-1),new(2,-1),new(2,0),new(0,0),new(5,-1),new(0,-1),new(0,-1),new(0,-1),new(0,-1),new(3,-1),new(1,-1),new(0,-1),new(0,-1),new(1,-1),new(0,-1),new(2,-1),new(3,-1),new(5,1),new(7,-1),new(4,0),new(0,-1),new(4,-1),new(2,-1),new(0,-1),new(3,0),new(7,-1),new(5,-1),new(0,-1),new(0,-1),new(3,-1),new(3,-1),new(0,-1),new(0,-1),new(14,-1),new(0,-1),new(0,-1),new(1,-1),new(15,-1),new(1,-1),new(0,-1),new(3,-1),new(0,-1),new(4,-1),new(0,-1),new(1,0),new(0,0),new(1,-1),new(1,-1),new(6,-1),new(3,0),new(5,-1),new(0,-1),new(0,0),new(2,0),new(2,-1),new(2,-1),new(0,-1),new(4,-1),new(2,0)];
        foreach(var m in moves) Assert.Equal(0,e.Step(m.Action,m.Target,out _,out _,out _));
        Assert.Equal(27,e.State.Floor);Assert.Equal(1,e.State.CurrentActIndex);
        var s=e.State.ActiveCombat!;
        output.WriteLine($"Joss Paper counter {s.Relics.Single(r=>r.DefId==RelicEffects.JossPaper).Counter}; Dark Embrace {BuffSystem.Get(s.PlayerBuffs,BuffId.DarkEmbrace)}");
        int before=s.CardsExhaustedThisTurn, hits=0;
        CombatEngine.ReferenceObserver=(kind,combat,enemy)=>{if(kind=="player-attack-before" && enemy is not null)hits++;};
        try { Assert.Equal(0,e.Step(0,-1,out _,out _,out _)); }
        finally {CombatEngine.ReferenceObserver=null;}
        output.WriteLine($"Exhausted {s.CardsExhaustedThisTurn-before}; damage events {hits}");
        Assert.True(s.CardsExhaustedThisTurn>before);
        Assert.Equal(s.CardsExhaustedThisTurn-before,hits);
    }

    [Theory]
    [InlineData("ironclad")] [InlineData("silent")] [InlineData("regent")] [InlineData("defect")]
    public void R9DoorsUseThreeOtherPlayablePoolsWithoutDrawing(string character)
    {
        using var p=RunProfile.Use(RunProfile.For(character,9));
        var e=new RunEngine();e.Reset("PACK18DOORS");
        Assert.Contains(RunConstants.EventColorfulPhilosophers,e.State.Acts[1].Events);
        Assert.DoesNotContain(RunConstants.EventTinkerTime,e.State.Acts[2].Events);
        var rng=RunNonCombatEffects.EventStream(e.State,"COLORFUL_PHILOSOPHERS");int before=rng.CallCount;
        string[] expected=new[]{"IRONCLAD","REGENT","SILENT","DEFECT"}.Where(k=>k!=character.ToUpperInvariant()).ToArray();
        Assert.Equal(expected,e.ColorfulPhilosopherOffers().Select(o=>o.Key));
        Assert.Equal(before,rng.CallCount);
        e.State.EventId=RunConstants.EventColorfulPhilosophers;e.State.Phase=RunPhase.Event;
        Assert.Equal(0,e.Step(0,-1,out _,out _,out _));
        Assert.Equal(RunPhase.CardReward,e.State.Phase);
        Assert.All(e.State.RewardCards,id=>Assert.Contains(id,e.ColorfulPhilosopherOffers()[0].Cards));
    }
    [Theory]
    [InlineData(8,false)] [InlineData(9,true)]
    public void VersionGatesPreserveR8AndOnlySkipTheEchoHashInR9(int revision,bool restored)
    {
        using var p=RunProfile.Use(RunProfile.For("ironclad",revision));
        var e=new RunEngine();
        for(int i=0;;i++) { e=new RunEngine();e.Reset("M17"+i);if(JourneyContinuityRules.Hash(e.State.StringSeed+":people:2:"+e.State.CurrentMapCoord)%100>=62)break; }
        var s=e.State;Assert.Equal(restored,s.Acts[1].Events.Contains(RunConstants.EventColorfulPhilosophers));
        s.CurrentActIndex=1;s.Floor=20;s.Gold=200;
        s.EventSequence=[RunConstants.EventPotionCourier];s.Continuity=new();s.Continuity.Facts.Add(new("family",1,true,1,2));
        Assert.NotEmpty(JourneyContinuityRules.ObserveEchoOpportunity(s).Combinations);
        Assert.Equal(restored?RunConstants.EventPotionCourier:999,JourneyContinuityRules.ChooseEvent(s,999));
        s.Continuity.Facts.Clear();Assert.Equal(999,JourneyContinuityRules.ChooseEvent(s,999));
    }
    [Theory]
    [InlineData("kgame-wuxia-0.107.1-r8")] [InlineData("kgame-wuxia-0.107.1-r9")]
    [InlineData(WuxiaRules.TenthVersion)] [InlineData(WuxiaRules.Version)]
    public void ApiRetainsRulesOnSaveReplay(string rules)
    {
        var api=new KGame.Runtime.RunApi();
        var request=JsonSerializer.Serialize(new {character="defect",seed="PACK18SAVE",rules});
        var first=api.Handle("POST","run",request);Assert.Equal(200,first.Status);
        using var a=JsonDocument.Parse(first.Json);Assert.Equal(rules,a.RootElement.GetProperty("rules").GetString());
        var again=api.Handle("POST","run",request);Assert.Equal(200,again.Status);
        var x=System.Text.Json.Nodes.JsonNode.Parse(first.Json)!.AsObject();var y=System.Text.Json.Nodes.JsonNode.Parse(again.Json)!.AsObject();
        x.Remove("id");y.Remove("id");Assert.Equal(x.ToJsonString(),y.ToJsonString());
        Assert.Equal(400,api.Handle("POST","run",request.Replace(rules,$"kgame-wuxia-0.107.1-r{WuxiaRules.Revision(WuxiaRules.Version)+1}")).Status);
    }
}
