using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameContinuityTests
{
    sealed class CoordConverter:JsonConverter<(int,int)>
    {
        public override (int,int) Read(ref Utf8JsonReader r,Type t,JsonSerializerOptions o)=>throw new NotSupportedException();
        public override void Write(Utf8JsonWriter w,(int,int) c,JsonSerializerOptions o)=>w.WriteStringValue(c.ToString());
        public override void WriteAsPropertyName(Utf8JsonWriter w,(int,int) c,JsonSerializerOptions o)=>w.WritePropertyName(c.ToString());
    }
    static RunEngine New(int act=1)
    {
        var e=new RunEngine();e.Reset("CONTINUITY");for(int i=1;i<act;i++)e.EnterNextAct();
        e.State.Gold=999;e.State.Floor=act*10;e.State.PlayerHp=e.State.PlayerMaxHp=80;
        e.State.Deck=[new(IC.StrikeIronclad,false),new(IC.DefendIronclad,false),new(Cards.FindId("Inflame")!.Value,false)];
        e.State.PotionSlots=[1,2,0];return e;
    }
    static void Step(RunEngine e,int a,int target=-1)=>Assert.Equal(0,e.Step(a,target,out _,out _,out _));
    static string Mechanics(RunState s)
    {
        var n=JsonSerializer.SerializeToNode(s,new JsonSerializerOptions{IncludeFields=true,Converters={new CoordConverter()}})!.AsObject();n.Remove("Continuity");return n.ToJsonString();
    }
    static void Eligible(RunState s)
    {
        int x=0;while(JourneyContinuityRules.Hash(s.StringSeed+":people:"+(s.CurrentActIndex+1)+":"+(x,0))%100>=62)x++;
        s.CurrentMapCoord=(x,0);
    }
    [Theory]
    [InlineData(0)] [InlineData(1)] [InlineData(2)] [InlineData(3)] [InlineData(4)] [InlineData(5)]
    public void OldProfilesNeverAcquireNewFacts(int revision)
    {
        using var p=RunProfile.Use(new(false,0,revision));var e=New();
        JourneyContinuityRules.Inherit(e.State,new(17,true,2,3,1,"Power"));
        RunNonCombatEffects.BeginEvent(e.State,RunConstants.EventThisOrThat);Step(e,1);
        Assert.Null(e.State.Continuity);
    }
    [Theory]
    [InlineData(39,0)] [InlineData(39,1)] [InlineData(6,0)] [InlineData(6,1)]
    [InlineData(4,0)] [InlineData(4,1)] [InlineData(30,0)] [InlineData(30,1)]
    public void RootChoicesKeepEveryNativeEffectAndRng(int id,int action)
    {
        string before;using(RunProfile.Use(new(false,0,5))){var old=New(id==30?2:1);RunNonCombatEffects.BeginEvent(old.State,id);Step(old,action);before=Mechanics(old.State);}
        using var p=RunProfile.Use(new(false,0,6));var e=New(id==30?2:1);RunNonCombatEffects.BeginEvent(e.State,id);Step(e,action);
        Assert.Equal(before,Mechanics(e.State));Assert.Single(e.State.Continuity!.Facts);
        var fact=e.State.Continuity.Facts[0];Assert.Equal(id==6?action==0:action==1,fact.Helped);
        JourneyContinuityRules.RecordChoice(e.State,"root:"+fact.Chain,id,0,action);Assert.Single(e.State.Continuity.Facts);
    }
    [Fact]
    public void SkipAndRejectedChoiceDoNotInventRelationships()
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New();RunNonCombatEffects.BeginEvent(e.State,39);
        Assert.Equal(-1,e.Step(2,-1,out _,out _,out _));Assert.Empty(e.State.Continuity!.Facts);Step(e,3);Assert.Empty(e.State.Continuity.Facts);
        RunNonCombatEffects.BeginEvent(e.State,6);Step(e,0);var count=e.State.Continuity.Facts.Count;Step(e,0);Assert.Equal(count,e.State.Continuity.Facts.Count);
    }
    [Theory]
    [InlineData("family",true,0,"shelter")] [InlineData("family",true,1,"watched")] [InlineData("family",false,0,"distance")]
    [InlineData("school",true,0,"fellowship")] [InlineData("school",true,1,"divided")] [InlineData("school",false,0,"closed")]
    [InlineData("transport",true,0,"crossing")] [InlineData("transport",true,2,"joined")] [InlineData("transport",false,0,"bargain")]
    [InlineData("informer",true,0,"allies")] [InlineData("informer",true,1,"tracked")] [InlineData("informer",false,0,"receipt")]
    public void WitnessedCausesSelectTwelveNativeFollowups(string chain,bool helped,int other,string variant)
    {
        using var p=RunProfile.Use(new(false,0,6));var s=New(3).State;Eligible(s);
        s.Continuity!.Facts.Add(new(chain,helped?1:0,helped,chain=="informer"?2:1,5));
        if(other>0)s.Continuity.Facts.Add(new(chain=="family"?"transport":"family",0,other==2,1,6));
        var key="echo:"+chain+":"+variant;int expected=JourneyContinuityRules.EchoCarrier(key);
        Assert.Contains(expected,s.EventSequence);Assert.True(RunNonCombatEffects.IsEventAllowed(s,expected));
        var unchanged=Mechanics(s);Assert.Equal(expected,JourneyContinuityRules.ChooseEvent(s,6));Assert.Equal(key,s.Continuity.PendingStory);Assert.Equal(unchanged,Mechanics(s));
        RunNonCombatEffects.BeginEvent(s,expected);Assert.Equal(key,s.Continuity.ActiveStory);Assert.Empty(s.Continuity.Echoes);
        // Merely displaying the occurrence is not choosing its help or claiming rewards.
        Assert.False(s.Continuity.BlockPreparation);
    }
    [Theory]
    [InlineData("same-act")] [InlineData("close")] [InlineData("visited")] [InlineData("ineligible")] [InlineData("used-chain")] [InlineData("two-echoes")] [InlineData("same-echo-act")]
    public void FollowupLimitsAndEligibilityAreEnforced(string reason)
    {
        using var p=RunProfile.Use(new(false,0,6));var s=New(2).State;Eligible(s);var c=s.Continuity!;
        c.Facts.Add(new("family",0,false,reason=="same-act"?2:1,reason=="close"?s.Floor-2:5));
        if(reason=="visited")s.VisitedEventIds.Add(27);if(reason=="ineligible")s.Gold=0;
        if(reason=="used-chain")c.Echoes.Add(new("echo:family:distance",27,0,1,8,false));
        if(reason=="two-echoes")c.Echoes=[new("echo:school:closed",37,0,1,7,false),new("echo:transport:bargain",27,0,1,8,false)];
        if(reason=="same-echo-act")c.LastEchoAct=2;
        Assert.Equal(6,JourneyContinuityRules.ChooseEvent(s,6));Assert.Empty(c.PendingStory);
    }
    [Fact]
    public void FollowupReplacementUsesNativeVisitedBookkeepingWithoutExtraRoom()
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New(2);var s=e.State;Eligible(s);
        s.EventSequence=[6,30];s.Continuity!.Facts.Add(new("family",1,true,1,5));int floor=s.Floor;
        RunNonCombatEffects.EnterEvent(s);Assert.Equal(30,s.EventId);Assert.Contains(30,s.VisitedEventIds);Assert.DoesNotContain(6,s.VisitedEventIds);Assert.Equal(floor,s.Floor);Assert.Equal(1,s.EventSequenceIndex);
        Step(e,0);Assert.True(s.Continuity.BlockPreparation);Assert.Single(s.Continuity.Echoes);Assert.Equal(0,s.PotionSlots.Count(x=>x==RunNonCombatEffects.NamedPotion("FoulPotion"))); // Offered, never forced.
    }
    [Fact]
    public void TradedPotionIsRecordedBeforeRemovalAndExitCannotGrantSupport()
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New(2);var s=e.State;
        s.Continuity!.Facts.Add(new("school",0,true,1,5));s.Continuity.PendingStory="echo:school:divided";
        RunNonCombatEffects.BeginEvent(s,38);int potion=s.PotionSlots[0];Step(e,0);
        Assert.Equal(potion,s.Continuity.Echoes.Single().Potion);Assert.True(s.Continuity.Echoes.Single().Support);
        var empty=New(2);empty.State.PotionSlots=[0,0,0];empty.State.Continuity!.Facts.Add(new("school",0,true,1,5));empty.State.Continuity.PendingStory="echo:school:divided";RunNonCombatEffects.BeginEvent(empty.State,38);Step(empty,0);Assert.Equal(3,empty.State.Continuity.Echoes.Single().Choice);Assert.False(empty.State.Continuity.BlockPreparation);
    }
    [Theory]
    [InlineData(1,"Attack",68)] [InlineData(1,"Skill",65)] [InlineData(1,"Power",62)]
    [InlineData(2,"Attack",86)] [InlineData(2,"Skill",72)] [InlineData(2,"Power",67)]
    [InlineData(3,"Attack",69)] [InlineData(3,"Skill",64)] [InlineData(3,"Power",63)]
    [InlineData(4,"Attack",70)] [InlineData(4,"Skill",66)] [InlineData(4,"Power",71)]
    public void MemorySelectsWholeAllowedEncounter(int region,string memory,int expected)
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New();var s=e.State;s.Act=region;
        s.EliteEncounterSequence=region switch {2=>[86,72,67],3=>[69,64,63],4=>[70,66,71],_=>[68,65,62]};s.LastResolvedRoomType=RunConstants.NodeElite;
        Assert.Equal(s.EliteEncounterSequence[0],JourneyContinuityRules.ChooseElite(s,s.EliteEncounterSequence[0]));
        s.Continuity!.LastElite=0;s.Continuity.Memory=memory;Assert.Equal(expected,JourneyContinuityRules.ChooseElite(s,s.EliteEncounterSequence[0]));
        int next=JourneyContinuityRules.ChooseElite(s,expected);Assert.NotEqual(expected,next);Assert.Contains(next,s.EliteEncounterSequence);
        s.Continuity.BlockPreparation=true;Assert.Equal(expected,JourneyContinuityRules.ChooseElite(s,expected));Assert.True(s.Continuity.ActiveDisruption);Assert.False(s.Continuity.BlockPreparation);
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void ActualRepeatedAndAutomaticResolutionsBecomeMemory(bool auto)
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New();e.State.LastResolvedRoomType=RunConstants.NodeElite;
        e.StartCombat([IC.StrikeIronclad],68,[],80,80,[],99);var s=e.State.ActiveCombat!;
        s.Enemies.ForEach(x=>{x.Hp=x.MaxHp=500;x.Block=0;x.Buffs.Clear();});s.Hand.Clear();s.Energy=9;
        var card=new CardInstance(IC.StrikeIronclad,false,ReplayCount:2);
        if(auto){s.AutoPlayQueue.Add(card);CombatEngine.ResolvePrePlayPhase(s,new Random(4));}else{s.Hand.Add(card);Step(e,0,0);}
        Assert.Equal(3,s.PursuitCards[IC.StrikeIronclad]);Assert.Equal(IC.StrikeIronclad,s.PursuitLastCard);
        var clone=e.Clone();clone.State.ActiveCombat!.PursuitCards[IC.StrikeIronclad]=99;clone.State.Continuity!.Facts.Add(new("family",1,true,1,1));Assert.Equal(3,s.PursuitCards[IC.StrikeIronclad]);Assert.Empty(e.State.Continuity!.Facts);
        e.State.Phase=RunPhase.RelicReward;e.State.LastPlayerWon=true;
        JourneyContinuityRules.AfterStep(e.State,RunPhase.Combat,s,RunConstants.NodeElite,1);
        Assert.Equal("Attack",e.State.Continuity.Memory);Assert.Single(e.State.Continuity.History);
    }
    [Fact]
    public void ThreeVictoriesRetireIdentityAndCarryDoesNotInventMission()
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New();var s=e.State;s.Phase=RunPhase.RelicReward;s.LastPlayerWon=true;
        var combat=new CombatState{PursuitCards=new(){{IC.DefendIronclad,4}},PursuitLastCard=IC.DefendIronclad};
        for(int i=0;i<3;i++)JourneyContinuityRules.AfterStep(s,RunPhase.Combat,combat,RunConstants.NodeElite,1);
        Assert.Equal(1,s.Continuity!.Generation);Assert.Equal(0,s.Continuity.Defeats);Assert.Equal("Skill",s.Continuity.Memory);
        var next=New();JourneyContinuityRules.Inherit(next.State,s.Continuity.Carry());Assert.Equal(1,next.State.Continuity!.Generation);Assert.Equal(3,next.State.Continuity.History.Count);Assert.Empty(next.State.Continuity.Milestones);Assert.Empty(next.State.Continuity.Facts);
    }
    [Fact]
    public void ActualBossVictoryUnlocksOnlyItsTwoPassagesAndFinalRequiresAllFour()
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New();e.State.LastResolvedRoomType=e.State.CurrentNodeType=RunConstants.NodeBoss;
        e.StartCombat([IC.StrikeIronclad],(int)CombatFactory.ActOneEncounter.Cultists,[],80,80,[],99);var c=e.State.ActiveCombat!;
        c.Enemies.RemoveRange(1,c.Enemies.Count-1);c.Enemies[0].Hp=1;c.Enemies[0].Block=0;c.Enemies[0].Buffs.Clear();c.Hand=[new(IC.StrikeIronclad,false)];c.Energy=9;
        Step(e,0,0);Assert.Equal(new[]{1,2},e.State.Continuity!.Milestones);Assert.Empty(e.State.Continuity.Outcome);
        e.State.Phase=RunPhase.RelicReward;JourneyContinuityRules.AfterStep(e.State,RunPhase.Combat,c,RunConstants.NodeBoss,2);Assert.Equal(new[]{1,2,3,4},e.State.Continuity.Milestones);
        e.State.CurrentActIndex=2;e.State.Phase=RunPhase.Complete;JourneyContinuityRules.AfterStep(e.State,RunPhase.RelicReward,null,RunConstants.NodeBoss,3);
        Assert.Equal("victory",e.State.Continuity.Outcome);Assert.Equal(5,e.State.Continuity.Milestones.Count);Assert.True(e.State.Continuity.Carry().CaseClosed);
        var artificial=New(3);artificial.State.Phase=RunPhase.Complete;artificial.State.LastPlayerWon=true;JourneyContinuityRules.AfterStep(artificial.State,RunPhase.RelicReward,null,RunConstants.NodeBoss,3);Assert.NotEqual("victory",artificial.State.Continuity!.Outcome);Assert.DoesNotContain(5,artificial.State.Continuity.Milestones);
    }
    [Fact]
    public void LethalEventRecordsFailureWithoutDeliveryAndCanBeRetried()
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New();e.State.PlayerHp=3;RunNonCombatEffects.BeginEvent(e.State,39);Step(e,0);
        Assert.Equal(RunPhase.Complete,e.State.Phase);Assert.Equal("defeat",e.State.Continuity!.Outcome);Assert.Empty(e.State.Continuity.Milestones);
        var next=New();JourneyContinuityRules.Inherit(next.State,e.State.Continuity.Carry());Assert.Equal(1,next.State.Continuity!.RetryAct);Assert.Equal(2,next.State.Continuity.Attempt);Assert.False(next.State.Continuity.Replay);
    }
    [Theory]
    [InlineData(RunConstants.EventCrystalSphere)] [InlineData(RunConstants.EventPotionCourier)] [InlineData(RunConstants.EventDollRoom)] [InlineData(RunConstants.EventFakeMerchant)] [InlineData(RunConstants.EventRanwidTheElder)] [InlineData(RunConstants.EventRelicTrader)] [InlineData(RunConstants.EventStoneOfAllTime)] [InlineData(RunConstants.EventSymbiote)] [InlineData(RunConstants.EventWelcomeToWongos)]
    public void LaterActGateIsVersionedAndUsesActualActIndex(int id)
    {
        using(RunProfile.Use(new(false,0,5)))Assert.False(RunNonCombatEffects.IsEventAllowed(New(2).State,id));
        using var p=RunProfile.Use(new(false,0,6));var s=New().State;
        // Pool predicates such as inventory and health still apply; this checks only
        // the corrected act boundary against the established native run predicate.
        Assert.False(RunNonCombatEffects.IsEventAllowed(s,id));s.CurrentActIndex=1;
        Assert.Equal(RunNonCombatEffects.IsEventAllowedForRun(s,id),RunNonCombatEffects.IsEventAllowed(s,id));
    }
    [Theory]
    [InlineData(1,68)] [InlineData(2,86)] [InlineData(3,69)] [InlineData(4,70)]
    public void PreparedEliteUsesUnchangedNativeStatsRosterAndOpening(int region,int selected)
    {
        string Run(int revision)
        {
            using var p=RunProfile.Use(new(false,0,revision));var e=New();e.State.Act=region;e.State.EliteEncounterSequence=[selected];e.State.LastResolvedRoomType=RunConstants.NodeElite;
            if(e.State.Continuity is {} c)c.Memory="Attack";
            e.StartCombat([IC.StrikeIronclad,IC.DefendIronclad],selected,[],80,80,[],99);
            var snapshot=JsonSerializer.SerializeToNode(e.State.ActiveCombat,new JsonSerializerOptions{IncludeFields=true})!.AsObject();snapshot.Remove("PursuitCards");snapshot.Remove("PursuitLastCard");return snapshot.ToJsonString();
        }
        Assert.Equal(Run(5),Run(6));
    }
    [Fact]
    public void DecliningAReunionStillRecordsWitnessedMeetingWithoutSupport()
    {
        using var p=RunProfile.Use(new(false,0,6));var e=New(2);var c=e.State.Continuity!;
        c.Facts.Add(new("family",1,true,1,5));c.PendingStory="echo:family:shelter";
        RunNonCombatEffects.BeginEvent(e.State,30);Step(e,3);
        Assert.Equal(3,c.Echoes.Single().Choice);Assert.False(c.BlockPreparation);Assert.Equal(2,c.LastEchoAct);
    }
}
