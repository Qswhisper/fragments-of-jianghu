using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;
using F = Sts2Emulator.Core.Run.RunConstants;

namespace Sts2Emulator.Tests;

// Records are assertions about this particular encounter. Deliberately
// distinct party sizes, health and generations catch cross-battle leakage.
public sealed class P2AttributionTests
{
    const string R14="kgame-wuxia-0.107.1-r14";
    static JsonObject View(Session game) => JsonSerializer.SerializeToNode(game.View(),RunApi.Json)!.AsObject();

    static void Start(Session game, int kind, int row, int encounter, int hp)
    {
        var s=game.Engine.State;
        while(s.CurrentActIndex<2)RunMapGenerator.AdvanceToNextAct(s);
        s.Floor=33+row;
        s.Phase=RunPhase.Map;
        s.PlayerHp=hp;
        s.PlayerMaxHp=80;
        Array.Clear(s.PotionSlots);
        s.Relics.Clear();
        s.CurrentMapCoord=(3,row-1);
        s.AwaitingActStartNode=true;
        s.MapNodeTypes[0]=kind;
        s.MapChoices[0]=encounter;
        s.MapOptionCoords[0]=(3,row);
        game.Apply(0,-1);
        Assert.Equal(RunPhase.Combat,s.Phase);
    }

    static void Strike(Session game)
    {
        var fight=game.Engine.State.ActiveCombat!;
        // Only the finishing blow is controlled. The roster was recorded on
        // entry, before this set-up and before any defeated foe disappears.
        fight.Enemies=[new EnemyState{ DefId=16,Hp=1,MaxHp=1 }];
        fight.Hand=[new(472,false)];
        fight.Energy=3;
        game.Apply(0,0);
    }

    static void Lose(Session game)
    {
        var s=game.Engine.State;
        for(int i=0;i<12 && s.Phase==RunPhase.Combat;i++)
        {
            var combat=s.ActiveCombat!;
            combat.PlayerHp=1;
            combat.PlayerBlock=0;
            game.Apply(combat.Hand.Count,-1);
        }
        Assert.Equal(RunPhase.Complete,s.Phase);
        Assert.False(s.LastPlayerWon);
    }

    static void AssertRoster(JsonNode opening, int hp, JsonNode[] foes)
    {
        Assert.Equal(hp,opening["hp"]!.GetValue<int>());
        var seen=opening["foes"]!.AsArray();
        Assert.Equal(foes.Length,seen.Count);
        for(int n=0;n<foes.Length;n++)
            foreach(var field in new[]{"id","member","slot"})
                Assert.True(JsonNode.DeepEquals(foes[n][field],seen[n]![field]),field);
    }
    static JsonNode[] Party(Session game) => View(game)["combat"]!["enemies"]!.AsArray().Select(x=>x!).ToArray();

    [Theory]
    [InlineData(0,false)]
    [InlineData(1,true)]
    [InlineData(32,false)]
    [InlineData(40,true)]
    public void ThisRosterIsOnlyForThisJourneyAndDoesNotFollowRetiredChiefs(int oldCount,bool disrupted)
    {
        var game=new Session("ironclad","P2ATTRIBUTION",R14);
        using var profile=RunProfile.Use(game.Profile);
        game.Engine.Reset(game.Seed);
        var s=game.Engine.State;
        var old=new PursuitBattle(0,3,43,9,"","Attack",472,5,41,true,false){Station=9};
        JourneyContinuityRules.Inherit(s,new JourneyCarry(4,false,3,1,2,"Attack",472,
            Enumerable.Repeat(old,oldCount).ToArray()));
        s.Continuity!.BlockPreparation=disrupted;
        Start(game,F.NodeElite,9,9,57);
        var party=Party(game);
        Assert.NotEmpty(party);
        var start=s.ActiveCombat!.PlayerHp;
        int first=s.ActiveCombat.EncounterId;
        Strike(game);
        var view=View(game);
        var record=view["pursuitOpenings"]!.AsArray().Single()!;
        Assert.Equal(Math.Min(32,oldCount),record["index"]!.GetValue<int>());
        Assert.Equal(1,record["generation"]!.GetValue<int>());
        Assert.Equal(3,record["act"]!.GetValue<int>());
        Assert.Equal(43,record["floor"]!.GetValue<int>());
        Assert.Equal(first,record["encounter"]!.GetValue<int>());
        AssertRoster(record["opening"]!,start,party);
        var latest=s.Continuity!.History.Last();
        Assert.Equal(1,latest.Generation);
        Assert.Equal(9,latest.Station);
        Assert.Equal(disrupted,latest.Disrupted);
        Assert.Equal(2,s.Continuity.Generation);
        Assert.Equal(0,s.Continuity.Defeats);
        Assert.DoesNotContain("opening",view["continuityCarry"]!.ToJsonString());
        Assert.Null(view["defeatFight"]);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void LastDefeatUsesTheActualPartyEvenAcrossConsecutiveBosses(bool second)
    {
        var game=new Session("ironclad","P2DOUBLE",R14,10);
        using var profile=RunProfile.Use(game.Profile);
        game.Engine.Reset(game.Seed);
        var s=game.Engine.State;
        s.Continuity!.Milestones=[1,2,3,4];
        Start(game,F.NodeBoss,14,s.Acts[2].BossEncounterId,65);
        var boss1=Party(game);
        if(second)
        {
            s.ActiveCombat!.PlayerHp=17;
            Strike(game);
            Assert.Equal(RunPhase.Combat,s.Phase);
            Assert.True(s.SecondBossStarted);
            Assert.Equal(17,s.ActiveCombat!.PlayerHp);
            Assert.NotEqual(boss1[0]["id"]!.GetValue<int>(),Party(game)[0]["id"]!.GetValue<int>());
        }
        int hp=s.ActiveCombat!.PlayerHp;
        var party=Party(game);
        Lose(game);
        var view=View(game);
        var opening=view["defeatFight"]!["opening"]!;
        Assert.True(opening["isBoss"]!.GetValue<bool>());
        AssertRoster(opening,hp,party);
        Assert.Null(view["pursuitOpenings"]);
        Assert.Null(view["defeatEvent"]);
        Assert.Empty(s.Continuity.History);
        var carry=s.Continuity.Carry();
        Assert.Equal(3,carry.RetryAct);
        Assert.False(carry.CaseClosed);
    }

    [Theory]
    [InlineData(false,0)]
    [InlineData(false,1)]
    [InlineData(false,3)]
    [InlineData(true,0)]
    [InlineData(true,2)]
    public void RestatingTheCasePreservesOnlyMemoryAndDoesNotPresumeTheTrackIsCut(bool sealedCase,int failedAct)
    {
        var game=new Session("ironclad","P2RETELL",R14);
        using var profile=RunProfile.Use(game.Profile);
        game.Engine.Reset(game.Seed);
        var s=game.Engine.State;
        var last=new PursuitBattle(1,2,24,9,"","Attack",472,4,19,false,false);
        JourneyContinuityRules.Inherit(s,new JourneyCarry(4,sealedCase,failedAct,1,0,"Attack",472,[last]));
        var c=s.Continuity!;
        Assert.Equal(1,c.Generation);
        Assert.Equal(sealedCase,c.Replay);
        Assert.Equal(failedAct,c.RetryAct);
        Assert.Equal(last,Assert.Single(c.History));
        Assert.Empty(c.Milestones);
        Assert.Empty(c.Facts);
        Assert.Empty(c.Echoes);
        Assert.Equal("Attack",c.Memory);
        Assert.Equal(0,s.CurrentActIndex);
        Assert.Null(View(game)["pursuitOpenings"]);
    }
}

