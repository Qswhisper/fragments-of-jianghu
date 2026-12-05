using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;

public class KGameWuxiaTests
{
    static IDisposable Profile(int revision = 1) => RunProfile.Use(new(false, 0, revision));
    static int C(string name) => Cards.FindId(name)!.Value;
    static int P(string name) => Potions.FindId(name)!.Value;
    static CombatState Fight(CombatFactory.ActOneEncounter encounter = CombatFactory.ActOneEncounter.Cultists)
    {
        var s = new CombatState { AscensionLevel = 0 };
        CombatFactory.Reset(s, new Random(7), new[] { IC.StrikeIronclad, IC.Bash, IC.DefendIronclad, IC.StrikeIronclad, IC.DefendIronclad }, (int)encounter, [], 80, 80, [], 99);
        WuxiaRules.Prepare(s);
        return s;
    }
    [Fact] public void EvasionHasIndependentIdentityAndDoesNotCapAttrition()
    {
        using var scope = Profile(); var s = Fight();
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Intangible, 2);
        Assert.Contains(s.PlayerBuffs, b => b.Id == BuffId.AttackEvasion && b.Magnitude == 2);
        Assert.Equal(1, BuffSystem.CapIncomingDamage(15, s.PlayerBuffs));
        Assert.Equal(15, BuffSystem.CapIncomingDamage(15, s.PlayerBuffs, false));
        Assert.Equal(9, BuffSystem.CapHpLoss(9, s.PlayerBuffs));
        CardEffects.LoseHp(s, 3); Assert.Equal(77, s.PlayerHp);
        BuffSystem.TickEndOfTurn(s.PlayerBuffs); Assert.Equal(1, BuffSystem.Get(s.PlayerBuffs, BuffId.Intangible));
    }
    [Theory][InlineData(0, 1)][InlineData(1, 12)]
    public void LegacyIntangibleContinuesToCapEnvironmentalDamage(int revision, int expected)
    {
        using var scope = Profile(revision); var s = Fight(); var e = s.Enemies[0]; e.Hp = 100; e.Block = 0;
        BuffSystem.Apply(e.Buffs, BuffId.Intangible, 1);
        CardEffects.DealUnpoweredDamageToAll(s, 12, hostileAttack: false);
        Assert.Equal(expected, 100 - e.Hp);
    }
    [Theory][InlineData("TungstenRod", 9)][InlineData("BeatingRemnant", 10)]
    public void DefensesOnlyModifyIncomingAttacks(string relic, int expected)
    {
        using var scope = Profile(); var s = Fight(); s.Relics.Add(new(Relics.FindId(relic)!.Value));
        CardEffects.DealDamageToPlayer(s, 10, hostileAttack: true); Assert.Equal(expected, 80 - s.PlayerHp);
        var hp = s.PlayerHp; CardEffects.LoseHp(s, 4); Assert.Equal(hp - 4, s.PlayerHp);
        hp = s.PlayerHp; CardEffects.DealDamageToPlayer(s, 7); Assert.Equal(hp - 7, s.PlayerHp);
    }
    [Fact] public void BufferIgnoresZeroBlockedDamageAndSelfCostButStopsRealAttack()
    {
        using var scope = Profile(); var s = Fight(); BuffSystem.Apply(s.PlayerBuffs, BuffId.Buffer, 1);
        s.PlayerBlock = 4; CardEffects.DealDamageToPlayer(s, 4, true);
        CardEffects.LoseHp(s, 3); Assert.Equal(77, s.PlayerHp); Assert.Equal(1, BuffSystem.Get(s.PlayerBuffs, BuffId.Buffer));
        CardEffects.DealDamageToPlayer(s, 8, true); Assert.Equal(77, s.PlayerHp); Assert.Equal(0, BuffSystem.Get(s.PlayerBuffs, BuffId.Buffer));
    }
    [Fact] public void ActualEnemyIntentUsesThePerHitDefensePipeline()
    {
        using var scope = Profile(); var s = Fight(); var e = s.Enemies[0]; e.Buffs.Clear();
        s.Relics.Add(new(RelicEffects.TungstenRod)); BuffSystem.Apply(s.PlayerBuffs, BuffId.Buffer, 1);
        e.CurrentIntent = new Intent(IntentType.Attack, 10); s.PlayerTurn = false;
        EnemyAI.ExecuteIntent(e, s, new Random(3)); Assert.Equal(80, s.PlayerHp); Assert.False(BuffSystem.Has(s.PlayerBuffs, BuffId.Buffer));
        EnemyAI.ExecuteIntent(e, s, new Random(3)); Assert.Equal(71, s.PlayerHp); Assert.Equal(9, s.UnblockedDamageThisTurn);
    }
    [Fact] public void TurnCapDoesNotCountSelfDamage()
    {
        using var scope = Profile(); var s = Fight(); s.Relics.Add(new(RelicEffects.BeatingRemnant));
        CardEffects.LoseHp(s, 6); CardEffects.DealDamageToPlayer(s, 18, true); CardEffects.DealDamageToPlayer(s, 12, true);
        Assert.Equal(54, s.PlayerHp); Assert.Equal(20, s.UnblockedDamageThisTurn);
    }
    [Theory][InlineData(BuffId.HardToKill)][InlineData(BuffId.HardenedShell)][InlineData(BuffId.Slippery)]
    public void EnemyDefenseDoesNotStopPersistentUnblockablePressure(BuffId defense)
    {
        using var scope = Profile(); var s = Fight(); var e = s.Enemies[0]; e.Hp = 100; e.Buffs.Clear();
        BuffSystem.Apply(e.Buffs, defense, 2); CardEffects.DealUnblockableUnpoweredDamageToEnemy(s, e, 9);
        Assert.Equal(91, e.Hp); Assert.Equal(2, BuffSystem.Get(e.Buffs, defense));
        CardEffects.DealUnpoweredDamageToEnemy(s, e, 9); Assert.True(e.Hp >= 89);
    }
    [Fact] public void ExhaustedShellStillBlocksAttacksUntilItsRefresh()
    {
        using var scope = Profile(); var s = Fight(); var e = s.Enemies[0]; e.Hp = e.MaxHp = 100; e.Buffs.Clear();
        BuffSystem.Apply(e.Buffs, BuffId.HardenedShell, 20);
        CardEffects.DealUnpoweredDamageToEnemy(s, e, 30);
        CardEffects.DealUnpoweredDamageToEnemy(s, e, 30);
        Assert.Equal(80, e.Hp); Assert.Contains(e.Buffs, b => b.Id == BuffId.HardenedShell && b.Magnitude == 0);
        CardEffects.DealUnblockableUnpoweredDamageToEnemy(s, e, 8); Assert.Equal(72, e.Hp);
        BuffSystem.Apply(e.Buffs, BuffId.HardenedShell, 20); CardEffects.DealUnpoweredDamageToEnemy(s, e, 6); Assert.Equal(66, e.Hp);
    }
    [Fact] public void PerHitDefenseFollowsBlockAndConsumesOnlyActualShellBudget()
    {
        using var scope = Profile(); var s = Fight(); var e = s.Enemies[0]; e.Hp = 100; e.Block = 10; e.Buffs.Clear();
        BuffSystem.Apply(e.Buffs, BuffId.HardToKill, 2); CardEffects.DealUnpoweredDamageToEnemy(s, e, 12);
        Assert.Equal(98, e.Hp); Assert.Equal(0, e.Block);
        BuffSystem.Apply(e.Buffs, BuffId.HardenedShell, 20); BuffSystem.Apply(e.Buffs, BuffId.Slippery, 2);
        CardEffects.DealUnpoweredDamageToEnemy(s, e, 12); Assert.Equal(97, e.Hp); Assert.Equal(19, BuffSystem.Get(e.Buffs, BuffId.HardenedShell));
    }
    [Fact] public void EvasionCannotBeAmplifiedBySlowOrBoot()
    {
        using var scope = Profile(); var s = Fight(); var e = s.Enemies[0]; e.Hp = 100; e.Buffs.Clear();
        BuffSystem.Apply(e.Buffs, BuffId.Intangible, 1); BuffSystem.Apply(e.Buffs, BuffId.Slow, 1); BuffSystem.Apply(e.Buffs, BuffId.SlowCount, 30);
        s.Relics.Add(new(RelicEffects.TheBoot)); s.Hand = [new(IC.StrikeIronclad, false)]; s.Energy = 3;
        CombatEngine.Step(s, 0, new Random(4), 0); Assert.Equal(99, e.Hp);
    }
    [Theory][InlineData(false, 6)][InlineData(true, 9)]
    public void InfernoCollectsEventsAndReleasesSeparatePacketsAfterAnAttack(bool upgraded, int amount)
    {
        using var scope = Profile(); var s = Fight(); s.Enemies.ForEach(e => { e.Hp = e.MaxHp = 500; e.Buffs.Clear(); });
        CardEffects.Apply(Cards.Get(C("Inferno")), upgraded, s, new Random(3)); CardEffects.LoseHp(s, 3); CardEffects.LoseHp(s, 1);
        Assert.Equal(new[] { amount, amount }, s.InfernoReserve); Assert.All(s.Enemies, e => Assert.Equal(500, e.Hp));
        s.Hand = [new(IC.StrikeIronclad, false)]; s.Energy = 3;
        CombatEngine.Step(s, 0, new Random(8), 0);
        Assert.Equal(500 - 6 - amount * 2, s.Enemies[0].Hp); Assert.Empty(s.InfernoReserve);
        Assert.Equal(1, s.CardPlaysThisTurn);
    }
    [Fact] public void InfernoIncludesAttackRetaliationAndAutomaticAttacks()
    {
        using var scope = Profile(); var s = Fight(); var e = s.Enemies[0]; e.Hp = 500; e.Buffs.Clear();
        s.Enemies.Skip(1).ToList().ForEach(other => other.Hp = 0);
        BuffSystem.Apply(e.Buffs, BuffId.Thorns, 2); BuffSystem.Apply(s.PlayerBuffs, BuffId.Inferno, 6);
        s.AutoPlayQueue.Add(new(IC.StrikeIronclad, false)); s.AutoPlayTargetIndex = 0;
        CombatEngine.ResolvePrePlayPhase(s, new Random(2));
        Assert.Empty(s.InfernoReserve); Assert.Equal(488, e.Hp); Assert.Equal(78, s.PlayerHp);
    }
    [Fact] public void UnspentInfernoExpiresAndCloneDoesNotShareIt()
    {
        using var scope = Profile(); var s = Fight(); BuffSystem.Apply(s.PlayerBuffs, BuffId.Inferno, 6);
        CardEffects.LoseHp(s, 1); var copy = s.Clone(); copy.InfernoReserve.Clear(); Assert.Single(s.InfernoReserve);
        s.Enemies.ForEach(e => { e.CurrentIntent = new Intent(IntentType.Defend, 0); e.Buffs.Clear(); });
        CombatEngine.Step(s, s.Hand.Count, new Random(4)); Assert.Empty(s.InfernoReserve);
    }
    [Fact] public void ImmediateRecoveryRemainsImmediateAndLossStillCounts()
    {
        using var scope = Profile(); var s = Fight(); s.Relics.Add(new(RelicEffects.DemonTongue)); BuffSystem.Apply(s.PlayerBuffs, BuffId.Inferno, 6);
        CardEffects.LoseHp(s, 3); Assert.Equal(80, s.PlayerHp); Assert.Single(s.InfernoReserve);
        var run = new RunEngine(); run.Reset("DRAGON1"); run.State.Relics.Add(new(Relics.FindId("DragonFruit")!.Value));
        var max = run.State.PlayerMaxHp; RunNonCombatEffects.GainGold(run.State, 20);
        Assert.Equal(max + 1, run.State.PlayerMaxHp); Assert.Equal(max + 1, run.State.PlayerHp);
    }
    [Fact] public void ReserveIsSharedFiniteAndNotRefilledByDiscardOrCapacityGrowth()
    {
        using var scope = Profile(); var s = Fight(); Assert.Equal(3, s.PotionReserve);
        s.Hand = [new(C("Alchemize"), false, ReplayCount: 4)]; s.Energy = 3;
        CombatEngine.Step(s, 0, new Random(4)); Assert.Equal(0, s.PotionReserve); Assert.Equal(3, s.PotionSlots.Count(p => p != 0));
        Array.Clear(s.PotionSlots); s.MaxPotionSlots = 4; WuxiaRules.Prepare(s); Assert.Equal(0, s.PotionReserve);
        s.Hand = [new(C("Alchemize"), false)]; Assert.DoesNotContain(0, CombatEngine.ValidActions(s));
        var energy = s.Energy; CombatEngine.Step(s, 0, new Random(4)); Assert.Equal(energy, s.Energy); Assert.Single(s.Hand);
        Assert.False(ReferencePotions.Usable(P("EntropicBrew"), s));
    }
    [Fact] public void EntropicSpendsOnlySuccessfulCreationsAndSozuWins()
    {
        using var scope = Profile(); var s = Fight(); s.PotionReserve = 1;
        ReferencePotions.Apply(P("EntropicBrew"), s, new Random(5)); Assert.Equal(0, s.PotionReserve); Assert.Single(s.PotionSlots.Where(id => id > 0));
        s.PotionReserve = 3; Array.Clear(s.PotionSlots); s.Relics.Add(new(RelicEffects.Sozu));
        ReferencePotions.Apply(P("EntropicBrew"), s, new Random(5)); Assert.Equal(3, s.PotionReserve); Assert.All(s.PotionSlots, id => Assert.Equal(0, id));
    }
    [Fact] public void AnExplicitTargetCannotTransferToAnotherMemberInTheSameSlot()
    {
        using var scope = Profile(); var s = Fight(); var e = s.Enemies[0];
        s.TargetEnemyIndex = 0; s.TargetMemberSerial = e.MemberSerial;
        WuxiaRules.ReplaceMember(e); var hp=e.Hp;
        CardEffects.Apply(Cards.Get(IC.StrikeIronclad),false,s,new Random(1)); Assert.Equal(hp,e.Hp);
        var copy=s.Clone(); Assert.Equal(s.TargetMemberSerial,copy.TargetMemberSerial);
    }
    [Fact] public void ToolboxNeverOffersExcludedOrMultiplayerCards()
    {
        using var scope = Profile(); var s=Fight();
        for(int seed=0;seed<100;seed++){
            CardEffects.OpenToolboxSelection(s,new Random(seed));
            Assert.Equal(3,s.PendingSelection!.GeneratedCandidates.Distinct().Count());
            Assert.All(s.PendingSelection.GeneratedCandidates,id=>Assert.True(WuxiaRules.CardAllowed(id)));
        }
    }
    [Theory][InlineData(false,3)][InlineData(true,4)]
    public void FatalGrowthPreservesImmediateHealingAndMinionException(bool upgrade,int growth)
    {
        using var scope=Profile();var s=Fight();s.PlayerHp=40;s.Enemies[0].Hp=1;
        s.Hand=[new(IC.Feed,upgrade)];s.Energy=3;CombatEngine.Step(s,0,new Random(2),0);
        Assert.Equal(80+growth,s.PlayerMaxHp);Assert.Equal(40+growth,s.PlayerHp);
        s=Fight();s.PlayerHp=40;s.Enemies[0].Hp=1;BuffSystem.Apply(s.Enemies[0].Buffs,BuffId.Minion,1);
        s.Hand=[new(IC.Feed,upgrade)];s.Energy=3;CombatEngine.Step(s,0,new Random(2),0);Assert.Equal(80,s.PlayerMaxHp);Assert.Equal(40,s.PlayerHp);
    }
    [Fact] public void SummonedReplacementNeedsItsLeaderAndGetsANewCleanMember()
    {
        using var scope=Profile();var s=Fight(CombatFactory.ActOneEncounter.Fogmog);
        CombatEngine.Step(s,s.Hand.Count,new Random(3));var i=s.Enemies.FindIndex(e=>BuffSystem.Has(e.Buffs,BuffId.Illusion));Assert.True(i>=0);var e=s.Enemies[i];
        e.Hp=1;BuffSystem.Apply(e.Buffs,BuffId.Poison,5);BuffSystem.Apply(e.Buffs,BuffId.Strength,7);
        s.Hand=[new(IC.Feed,false)];s.Energy=3;CombatEngine.Step(s,0,new Random(3),i);Assert.Equal(80,s.PlayerMaxHp);Assert.Equal(0,e.Hp);
        CombatEngine.Step(s,s.Hand.Count,new Random(3));Assert.Equal(e.MaxHp,e.Hp);Assert.Equal(1,e.MemberSerial);Assert.False(BuffSystem.Has(e.Buffs,BuffId.Poison));Assert.False(BuffSystem.Has(e.Buffs,BuffId.Strength));
        var leader=s.Enemies.FindIndex(x=>!BuffSystem.Has(x.Buffs,BuffId.Minion));s.Enemies[leader].Hp=1;s.Hand=[new(IC.StrikeIronclad,false)];s.Energy=3;
        Assert.True(CombatEngine.Step(s,0,new Random(3),leader).Terminal);
    }
    [Fact] public void ThreePostsWaitTwoTurnsAndOnlyFinalPostPaysFatal()
    {
        using var scope=Profile();var s=Fight(CombatFactory.ActOneEncounter.Decimillipede);var e=s.Enemies[0];e.Hp=1;
        s.PlayerHp=s.PlayerMaxHp=500;BuffSystem.Apply(e.Buffs,BuffId.Poison,6);BuffSystem.Apply(e.Buffs,BuffId.Strength,8);s.Hand=[new(IC.Feed,false)];s.Energy=3;
        CombatEngine.Step(s,0,new Random(4),0);Assert.Equal(500,s.PlayerMaxHp);Assert.Equal(0,e.Hp);
        CombatEngine.Step(s,s.Hand.Count,new Random(4));Assert.Equal(0,e.Hp);Assert.Equal(0,e.MemberSerial);
        CombatEngine.Step(s,s.Hand.Count,new Random(4));Assert.Equal(25,e.Hp);Assert.Equal(1,e.MemberSerial);Assert.False(BuffSystem.Has(e.Buffs,BuffId.Poison));Assert.False(BuffSystem.Has(e.Buffs,BuffId.Strength));
        s.Enemies.ForEach(x=>x.Hp=0);e.Hp=1;s.Hand=[new(IC.Feed,true)];s.Energy=3;
        Assert.True(CombatEngine.Step(s,0,new Random(4),0).Terminal);Assert.Equal(504,s.PlayerMaxHp);
    }
    [Fact] public void TrainingConvertsAllQuestCopiesWithoutAddingAnActor()
    {
        using var scope = Profile(); var run = new RunEngine(); run.Reset("TRAIN1");
        run.State.Deck.Add(new(RunNonCombatEffects.ByrdonisEggCard, false)); run.State.Deck.Add(new(RunNonCombatEffects.ByrdonisEggCard, false));
        var count = run.State.Deck.Count; run.State.Phase = RunPhase.Rest;
        Assert.Equal(0, run.Step(RunConstants.RestHatchAction, -1, out _, out _, out _));
        Assert.Equal(count, run.State.Deck.Count); Assert.Equal(2, run.State.Deck.Count(c => c.DefId == RunNonCombatEffects.ByrdSwoopCard));
        Assert.Null(run.State.ActiveCombat); Assert.Contains(run.State.Relics, r => r.DefId == RelicEffects.Byrdpip);
    }
    [Theory][InlineData((int)CombatFactory.ActOneEncounter.TestSubject)][InlineData((int)CombatFactory.ActOneEncounter.Axebot)]
    public void NewMemberDoesNotInheritPoisonOrStrength(int encounter)
    {
        using var scope = Profile(); var s = Fight((CombatFactory.ActOneEncounter)encounter); var e = s.Enemies[0]; e.Hp = 1;
        BuffSystem.Apply(e.Buffs, BuffId.Poison, 8); BuffSystem.Apply(e.Buffs, BuffId.Strength, 9);
        s.Hand = [new(IC.StrikeIronclad, false)]; s.Energy = 3; CombatEngine.Step(s, 0, new Random(7), 0);
        if (e.Hp == 0) CombatEngine.Step(s, s.Hand.Count, new Random(7));
        Assert.True(e.Hp > 0); Assert.Equal(1, e.MemberSerial); Assert.Equal(0, BuffSystem.Get(e.Buffs, BuffId.Poison)); Assert.Equal(0, BuffSystem.Get(e.Buffs, BuffId.Strength));
    }
    [Theory][InlineData(false)][InlineData(true)]
    public void GeneratedRunsRespectExclusionsAndAncientsHaveThreeRealOptions(bool silent)
    {
        using var profile = RunProfile.Use(new(silent, 0, 1));
        for (var seed = 0; seed < 70; seed++)
        {
            var run = new RunEngine(); run.Reset("WUXIAPOOL" + seed);
            Assert.Equal(3, run.State.NeowOptions.Distinct().Count()); Assert.All(run.State.NeowOptions, id => Assert.True(WuxiaRules.RelicAllowed(id)));
            Assert.All(run.State.Acts, a => { Assert.All(a.NormalEncounters, id => Assert.True(WuxiaRules.EncounterAllowed(id))); Assert.True(WuxiaRules.EncounterAllowed(a.BossEncounterId)); Assert.DoesNotContain(RunConstants.EventBattlewornDummy, a.Events); });
            foreach (var ancient in new[] { RunConstants.AncientDarv, RunConstants.AncientOrobas, RunConstants.AncientPael, RunConstants.AncientTezcatara })
            {
                var options = RunNonCombatEffects.GenerateAncientOptions(run.State, ancient); Assert.Equal(3, options.Distinct().Count()); Assert.All(options, id => Assert.True(WuxiaRules.RelicAllowed(id)));
            }
            RunRewardGenerator.EnterShop(run.State); Assert.All(run.State.ShopCards.Where(id => id != 0), id => Assert.True(WuxiaRules.CardAllowed(id)));
            Assert.All(run.State.ShopRelics.Where(id => id != 0), id => Assert.True(WuxiaRules.RelicAllowed(id)));
        }
    }
    [Fact] public void TabletKeepsFourCostsButCannotBuyTheOneHpBranch()
    {
        using var scope = Profile(); var run = new RunEngine(); run.Reset("TABLET1"); var s = run.State;
        RunNonCombatEffects.BeginEvent(s, RunConstants.EventTabletOfTruth);
        foreach (var cost in new[] { 3, 6, 12, 24 }) { Assert.Equal(cost, RunNonCombatEffects.TabletOfTruthCost(s)); Assert.Equal(0, run.Step(0, -1, out _, out _, out _)); }
        Assert.Equal(4, s.EventPage); var mask = new int[RunConstants.MaxActions]; run.WriteActionMask(mask); Assert.Equal(0, mask[0]); Assert.Equal(1, mask[1]);
        Assert.Throws<InvalidOperationException>(() => RunNonCombatEffects.Decipher(s)); Assert.Equal(0, run.Step(1, -1, out _, out _, out _));
    }
}
