using System.Text.Json;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public class Measure17Tests
{
    static RunEngine EchoEngine()
    {
        for(int i=0;;i++)
        {
            var e = new RunEngine(); e.Reset("M17"+i);
            var s = e.State; s.CurrentActIndex = 1; s.Floor = 20; s.Gold = 200;
            s.EventSequence = [RunConstants.EventPotionCourier];
            s.Continuity = new(); s.Continuity.Facts.Add(new("family",1,true,1,2));
            if(JourneyContinuityRules.Hash(s.StringSeed+":people:2:"+s.CurrentMapCoord)%100>=62) return e;
        }
    }
    [Theory]
    [InlineData(27)] [InlineData(28)] [InlineData(29)] [InlineData(30)]
    [InlineData(31)] [InlineData(32)] [InlineData(35)] [InlineData(36)]
    [InlineData(41)] [InlineData(44)] [InlineData(45)]
    public void SourceEligibilityUsesTheActInsteadOfContinuity(int id)
    {
        using var p=RunProfile.Use(RunProfile.For("silent",0));
        var e=new RunEngine();e.Reset("M17SOURCE");var s=e.State;
        s.PlayerHp=70;s.Gold=1000;s.EventSequence=[id];
        using(var lab=BalanceSimulationProfile.Use(new(SourceFixes:true)))
        {
            s.CurrentActIndex=0;s.EventSequence=[];Assert.False(RunNonCombatEffects.IsEventAllowed(s,id));
            s.CurrentActIndex=1;s.EventSequence=[id];
            Assert.Equal(RunNonCombatEffects.IsEventAllowedForRun(s,id),RunNonCombatEffects.IsEventAllowed(s,id));
            if(id is 27 or 44) Assert.True(RunNonCombatEffects.IsEventAllowed(s,id));
        }
        s.CurrentActIndex=1;Assert.False(RunNonCombatEffects.IsEventAllowed(s,id));
    }
    [Fact]
    public void EchoAlwaysRemovesOnlyTheHashGate()
    {
        using var p=RunProfile.Use(RunProfile.For("ironclad",8));
        var s=EchoEngine().State;
        Assert.NotEmpty(JourneyContinuityRules.ObserveEchoOpportunity(s).Combinations);
        Assert.Equal(999,JourneyContinuityRules.ChooseEvent(s,999));Assert.Equal("",s.Continuity!.PendingStory);
        using(var lab=BalanceSimulationProfile.Use(new(EchoAlways:true)))
        {
            Assert.Equal(RunConstants.EventPotionCourier,JourneyContinuityRules.ChooseEvent(s,999));
            Assert.Equal("echo:family:shelter",s.Continuity.PendingStory);
        }
        Assert.Equal(999,JourneyContinuityRules.ChooseEvent(s,999));
        Assert.False(BalanceSimulationProfile.EchoAlways);
    }
    [Theory]
    [InlineData("no-earlier-fact")] [InlineData("fact-too-near")]
    [InlineData("line-already-echoed")] [InlineData("carrier-not-in-sequence")]
    [InlineData("carrier-visited")] [InlineData("carrier-not-allowed")]
    [InlineData("limit-act")] [InlineData("limit-run")]
    public void EchoAlwaysPreservesEveryStructuralGate(string reason)
    {
        using var p=RunProfile.Use(RunProfile.For("ironclad",8));
        using var lab=BalanceSimulationProfile.Use(new(EchoAlways:true));
        var s=EchoEngine().State;var c=s.Continuity!;
        switch(reason)
        {
            case "no-earlier-fact":c.Facts[0]=c.Facts[0] with { Act=2 };break;
            case "fact-too-near":c.Facts[0]=c.Facts[0] with { Floor=18 };break;
            case "line-already-echoed":c.Echoes.Add(new("echo:family:distance",1,0,1,1,false));break;
            case "carrier-not-in-sequence":s.EventSequence=[];break;
            case "carrier-visited":s.VisitedEventIds.Add(RunConstants.EventPotionCourier);break;
            case "carrier-not-allowed":c.Facts[0]=c.Facts[0] with { Helped=false };s.EventSequence=[RunConstants.EventCrystalSphere];s.Gold=0;break;
            case "limit-act":c.LastEchoAct=2;break;
            case "limit-run":c.Echoes.AddRange([new("echo:school:closed",1,0,1,1,false),new("echo:informer:receipt",1,0,1,1,false)]);break;
        }
        Assert.Equal(reason.StartsWith("limit")?"limit":reason,JourneyContinuityRules.ObserveEchoOpportunity(s).Blocker);
        Assert.Equal(999,JourneyContinuityRules.ChooseEvent(s,999));Assert.Equal("",c.PendingStory);
    }
    [Fact]
    public void OpportunityObservationLeavesStateAndEveryRandomStreamAlone()
    {
        using var p=RunProfile.Use(RunProfile.For("ironclad",8));var e=EchoEngine();
        string Fingerprint(RunEngine owner)
        {
            var values=owner.State.GetType().GetFields().Select(f=>new { f.Name, Value=f.GetValue(owner.State) is System.Collections.IDictionary d
                ? d.Keys.Cast<object>().Select(k=>new { Key=k.ToString(), Value=d[k] }).ToArray() : f.GetValue(owner.State) });
            return JsonSerializer.Serialize(values,new JsonSerializerOptions{IncludeFields=true});
        }
        string before=Fingerprint(e);var a=JourneyContinuityRules.ObserveEchoOpportunity(e.State);
        var b=JourneyContinuityRules.ObserveEchoOpportunity(e.State);
        Assert.Equal(JsonSerializer.Serialize(a),JsonSerializer.Serialize(b));Assert.Equal(before,Fingerprint(e));
        var unobserved=e.Clone();RunNonCombatEffects.EnterEvent(unobserved.State);
        var observed=new List<BalanceSimulationProfile.EchoOpportunity>();BalanceSimulationProfile.EchoObserver=observed.Add;
        try { RunNonCombatEffects.EnterEvent(e.State); } finally { BalanceSimulationProfile.EchoObserver=null; }
        Assert.Single(observed);Assert.Equal(Fingerprint(unobserved),Fingerprint(e));
    }
    [Fact]
    public void EveryEventRoomIsObservedEvenWhenNewLeafBypassesTheEchoSelector()
    {
        using var p=RunProfile.Use(RunProfile.For("ironclad",8));
        using var lab=BalanceSimulationProfile.Use(new(EchoAlways:true));
        var s=EchoEngine().State;s.EventSequenceIndex=0;s.Relics.Add(new(RunConstants.RelicNewLeaf));
        var observed=new List<BalanceSimulationProfile.EchoOpportunity>();BalanceSimulationProfile.EchoObserver=observed.Add;
        try { RunNonCombatEffects.EnterEvent(s); } finally { BalanceSimulationProfile.EchoObserver=null; }
        Assert.NotEmpty(Assert.Single(observed).Combinations);
        Assert.Equal(RunConstants.EventTheLegendsWereTrue,s.EventId);
        Assert.Equal("",s.Continuity!.ActiveStory); // priority remains unchanged, only the hash gate was removed
    }
    [Theory]
    [InlineData("ironclad")] [InlineData("silent")] [InlineData("regent")] [InlineData("defect")]
    public void RestoredDoorsAreThreeOtherPlayablePoolsWithNineRarityRewards(string character)
    {
        using var p=RunProfile.Use(RunProfile.For(character,8));
        using var lab=BalanceSimulationProfile.Use(new(PhilosophersRestored:true));
        var e=new RunEngine();e.Reset("M17DOORS");var s=e.State;
        s.Phase=RunPhase.Event;s.EventId=RunConstants.EventColorfulPhilosophers;s.EventPage=0;
        var rng=RunNonCombatEffects.EventStream(s,"COLORFUL_PHILOSOPHERS");int before=rng.CallCount;
        var doors=e.ColorfulPhilosopherOffers();Assert.Equal(3,doors.Length);
        Assert.DoesNotContain(doors,d=>d.Key is "NECROBINDER"||d.Key==character.ToUpperInvariant());
        Assert.All(doors,d=>Assert.True(d.Cards.Count(RunRewardGenerator.IsAllowedSolo)>0));
        Assert.Equal(before,rng.CallCount);var mask=new int[RunConstants.MaxActions];e.WriteActionMask(mask);
        Assert.All(Enumerable.Range(0,3),i=>Assert.Equal(1,mask[i]));
        Assert.Equal(0,e.Step(0,-1,out _,out _,out _));Assert.Equal(RunPhase.CardReward,s.Phase);
        var rewards=new[]{s.RewardCards}.Concat(s.PendingCardOffers).ToArray();Assert.Equal(3,rewards.Length);
        var rarities=new[]{CardRarity.Common,CardRarity.Uncommon,CardRarity.Rare};
        for(int i=0;i<3;i++) { Assert.Equal(3,rewards[i].Length);Assert.All(rewards[i],id=>Assert.Equal(rarities[i],GeneratedData.Cards.Get(id).Rarity)); }
    }
    [Theory]
    [InlineData("ironclad")] [InlineData("silent")] [InlineData("regent")] [InlineData("defect")]
    public void SourceDoorsRemoveExactlyOneCandidateUsingTheSameEventStream(string character)
    {
        using var p=RunProfile.Use(RunProfile.For(character,0));
        using var lab=BalanceSimulationProfile.Use(new(SourceFixes:true));
        var e=new RunEngine();e.Reset("M17SOURCE");var s=e.State;
        var rng=RunNonCombatEffects.EventStream(s,"COLORFUL_PHILOSOPHERS");var clone=rng.Clone();
        var expected=Enumerable.Range(0,5).Where(i=>RunNonCombatEffects.ColorfulPhilosopherPoolKeys[i]!=character.ToUpperInvariant()).ToList();
        expected.RemoveAt(clone.NextInt(expected.Count));var actual=RunNonCombatEffects.ColorfulPhilosopherPools(s);
        Assert.Equal(expected,actual);Assert.Equal(clone.CallCount,rng.CallCount);
        Assert.Equal(actual,RunNonCombatEffects.ColorfulPhilosopherPools(s));Assert.Equal(clone.CallCount,rng.CallCount);
    }
    [Fact]
    public void DisabledDoorSwitchKeepsTheFourOldIndicesAndOneDraw()
    {
        using var p=RunProfile.Use(RunProfile.For("silent",8));var e=new RunEngine();e.Reset("M17OLD");
        var rng=RunNonCombatEffects.EventStream(e.State,"COLORFUL_PHILOSOPHERS");var clone=rng.Clone();
        var expected=Enumerable.Range(0,4).ToList();expected.RemoveAt(clone.NextInt(4));
        Assert.Equal(new[]{"NECROBINDER","REGENT","SILENT","DEFECT"},RunNonCombatEffects.ColorfulPhilosopherPoolKeys);
        Assert.Equal(expected,RunNonCombatEffects.ColorfulPhilosopherPools(e.State));Assert.Equal(clone.CallCount,rng.CallCount);
    }
    [Fact]
    public void RestoredPoolAddsOnlyPhilosophersAndStillExcludesTinkerTime()
    {
        using var p=RunProfile.Use(RunProfile.For("regent",8));
        var old=new RunEngine();old.Reset("M17POOLS");
        Assert.DoesNotContain(RunConstants.EventColorfulPhilosophers,old.State.Acts[1].Events);
        Assert.DoesNotContain(RunConstants.EventTinkerTime,old.State.Acts[2].Events);
        using(var lab=BalanceSimulationProfile.Use(new(PhilosophersRestored:true)))
        {
            var e=new RunEngine();e.Reset("M17POOLS");
            Assert.Contains(RunConstants.EventColorfulPhilosophers,e.State.Acts[1].Events);
            Assert.DoesNotContain(RunConstants.EventTinkerTime,e.State.Acts[2].Events);
            Assert.Equal(old.State.Acts[0].Events,e.State.Acts[0].Events);
            Assert.Equal(old.State.Acts[1].Events.Order(),e.State.Acts[1].Events.Where(n=>n!=RunConstants.EventColorfulPhilosophers).Order());
        }
        Assert.False(BalanceSimulationProfile.PhilosophersRestored);
    }
    [Theory]
    [InlineData(false,95)] [InlineData(true,100)]
    public void MechanicsAblationRestoresSelfLossBufferTiming(bool original,int hp)
    {
        using var p=RunProfile.Use(RunProfile.For("ironclad",8));
        using var lab=BalanceSimulationProfile.Use(new(OriginalMechanics:original));
        var s=Fight.Hand().State;s.PlayerHp=100;s.PlayerMaxHp=100;
        BuffSystem.Apply(s.PlayerBuffs,BuffId.Buffer,1);CardEffects.LoseHp(s,5);
        Assert.Equal(hp,s.PlayerHp);
    }
    [Fact]
    public void MechanicsScopeKeepsContentReferenceAndContinuityIndependent()
    {
        using var p=RunProfile.Use(RunProfile.For("ironclad",8));Assert.True(WuxiaRules.Mechanics);
        using(var lab=BalanceSimulationProfile.Use(new(OriginalMechanics:true)))
        {
            Assert.True(WuxiaRules.Active);Assert.False(WuxiaRules.Mechanics);Assert.True(WuxiaRules.Continuity);
            Assert.True(BalanceSimulationProfile.MapReference);Assert.True(ReferencePotions.Active);
            Assert.False(WuxiaRules.EncounterAllowed((int)CombatFactory.ActOneEncounter.LivingFog));
            var buffs=new List<BuffState>();BuffSystem.Apply(buffs,BuffId.Intangible,1);
            Assert.Equal(1,BuffSystem.Get(buffs,BuffId.Intangible));Assert.Equal(0,BuffSystem.Get(buffs,BuffId.AttackEvasion));
        }
        Assert.True(WuxiaRules.Mechanics);var product=new List<BuffState>();BuffSystem.Apply(product,BuffId.Intangible,1);
        Assert.Equal(1,BuffSystem.Get(product,BuffId.AttackEvasion));
    }
    [Fact]
    public void ReferenceModeAblationCanPreserveSourceOfferCachingWithoutChangingDoorRules()
    {
        using var p=RunProfile.Use(RunProfile.For("silent",8));
        using(var lab=BalanceSimulationProfile.Use(new(ReferenceMode:false,PreserveSourceOffers:true,MapReference:true,PotionReference:true)))
        {
            Assert.False(RunProfile.Current.ReferenceMode);Assert.True(BalanceSimulationProfile.SourceEventOffers);
            Assert.False(BalanceSimulationProfile.SourceFixes);Assert.False(BalanceSimulationProfile.PhilosophersRestored);
            Assert.Equal(new[]{"NECROBINDER","REGENT","SILENT","DEFECT"},RunNonCombatEffects.ColorfulPhilosopherPoolKeys);
            var e=new RunEngine();e.Reset("M17DOLLS");
            var first=RunNonCombatEffects.DollRoomOffer(e.State,3).ToArray();
            int calls=e.State.EventRngStream!.CallCount;
            Assert.Equal(first,RunNonCombatEffects.DollRoomOffer(e.State,3));Assert.Equal(calls,e.State.EventRngStream.CallCount);
        }
        Assert.True(BalanceSimulationProfile.SourceEventOffers);
    }
}
