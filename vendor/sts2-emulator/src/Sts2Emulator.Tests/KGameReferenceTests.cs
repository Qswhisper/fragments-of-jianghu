using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;

public class KGameReferenceTests
{
    [Theory][InlineData(0,17)][InlineData(1,33)][InlineData(2,48)]
    public void OnlyFinalBossEndsTheRunAndEarlierBossesEnterTheNextAct(int act,int floor)
    {
        using var profile=RunProfile.Use(new(false,0));var run=new RunEngine();run.Reset("GATES60");
        for(var i=0;i<act;i++)run.EnterNextAct();
        var r=run.State;var boss=r.MapNodes.Values.Single(n=>n.NodeType==RunConstants.NodeBoss);
        r.CurrentMapCoord=(boss.Col,boss.Row);r.CurrentNodeType=RunConstants.NodeBoss;r.Floor=floor;
        run.StartCombat([IC.Thunderclap,IC.Thunderclap,IC.Thunderclap,IC.Thunderclap,IC.Thunderclap],r.BossEncounterId,[],80,80,[],99);
        // Controlled lethal fixture checks actual reward/transition code, not difficulty.
        run.State.ActiveCombat!.Enemies.ForEach(e=>{e.Hp=1;e.Block=0;e.Buffs.Clear();});
        Assert.Equal(0,run.Step(0,0,out _,out _,out _));
        for(var i=0;i<15&&run.State.Phase is not (RunPhase.Map or RunPhase.Complete);i++){
            var mask=new int[RunConstants.MaxActions];run.WriteActionMask(mask);var a=mask[3]>0?3:Array.FindIndex(mask,x=>x>0);
            Assert.Equal(0,run.Step(a,-1,out _,out _,out _));
        }
        Assert.Equal(act==2?RunPhase.Complete:RunPhase.Map,run.State.Phase);
        Assert.Equal(Math.Min(2,act+1),run.State.CurrentActIndex);
        if(act==2)Assert.True(run.State.LastPlayerWon);
    }
    [Theory][InlineData(0,16)][InlineData(1,15)][InlineData(2,14)]
    public void ReferenceMapsUseActRoomCountsAndForcedRows(int act,int bossRow)
    {
        using var profile=RunProfile.Use(new(false,0));
        for(var seed=0;seed<30;seed++){
            var run=new RunEngine();run.Reset("MAP60"+seed);
            for(var i=0;i<act;i++)Assert.True(run.EnterNextAct());
            var nodes=run.State.MapNodes.Values.ToArray();
            Assert.Equal(bossRow,RunMapGenerator.BossRow(run.State));
            Assert.Equal(bossRow,nodes.Max(n=>n.Row));
            Assert.All(nodes.Where(n=>n.Row==1),n=>Assert.Equal(RunConstants.NodeNormal,n.NodeType));
            Assert.All(nodes.Where(n=>n.Row==bossRow-7),n=>Assert.Equal(RunConstants.NodeRelic,n.NodeType));
            Assert.All(nodes.Where(n=>n.Row==bossRow-1),n=>Assert.Equal(RunConstants.NodeRest,n.NodeType));
            Assert.All(nodes.Where(n=>n.Row>0&&n.Row<6),n=>Assert.DoesNotContain(n.NodeType,new[]{RunConstants.NodeElite,RunConstants.NodeRest}));
            Assert.All(nodes.Where(n=>n.Row<bossRow),n=>Assert.NotEmpty(n.Children));
        }
    }
    [Theory]
    [InlineData(false,80,10,5)]
    [InlineData(true,70,12,7)]
    public void A0StartsWithWholeHealthCorrectDeckAndOpeningDraw(bool silent,int hp,int deck,int hand)
    {
        using var profile=RunProfile.Use(new(silent,0));var run=new RunEngine();run.Reset("REFERENCE60");
        Assert.Equal(hp,run.State.PlayerHp);Assert.Equal(hp,run.State.PlayerMaxHp);Assert.Equal(deck,run.State.Deck.Count);Assert.Equal(3,run.State.MaxPotionSlots);
        Assert.DoesNotContain(run.State.Deck,c=>c.DefId==RunConstants.CardAscendersBane);
        run.StartCombat(run.State.Deck.Select(c=>c.DefId).ToArray(),(int)CombatFactory.ActOneEncounter.Cultists,run.State.Relics.Select(r=>r.DefId).ToArray(),hp,hp,[],99);
        Assert.Equal(hand,run.State.ActiveCombat!.Hand.Count);Assert.Equal(0,run.State.ActiveCombat.AscensionLevel);
    }
    [Theory][InlineData(false)][InlineData(true)]
    public void RewardsStayInTheChosenCharacterPool(bool silent)
    {
        using var profile=RunProfile.Use(new(silent,0));var run=new RunEngine();run.Reset("POOL60");
        var pool=RunProfile.Current.Cards.ToArray();
        for(var i=0;i<120;i++){RunRewardGenerator.PopulateCardReward(run.State);Assert.All(run.State.RewardCards.Take(3),id=>Assert.Contains(id,pool));}
    }
    static CombatState Fight()
    {
        var s=new CombatState{AscensionLevel=0};CombatFactory.Reset(s,new Random(42),new[]{IC.StrikeIronclad,IC.Bash,IC.DefendIronclad,IC.StrikeIronclad,IC.DefendIronclad},(int)CombatFactory.ActOneEncounter.Cultists,[],50,80,[],99);
        return s;
    }
    static int Potion(string name)=>Potions.FindId(name)!.Value;
    [Fact] public void FirePotionTargetsTheChosenEnemyAndCanFinishCombat()
    {
        using var profile=RunProfile.Use(new(false,0));var s=Fight();s.Enemies.ForEach(e=>e.Hp=0);s.Enemies[0].Hp=20;s.PotionSlots[0]=Potion("FirePotion");
        var result=CombatEngine.Step(s,s.Hand.Count+1,new Random(1),0);
        Assert.DoesNotContain(s.Enemies,e=>e.Hp>0);Assert.True(result.Terminal);Assert.True(result.PlayerWon);Assert.Equal(0,s.PotionSlots[0]);
    }
    [Fact] public void BlockPotionIsUnpoweredAndClarityAlsoDrawsImmediately()
    {
        using var profile=RunProfile.Use(new(false,0));var s=Fight();BuffSystem.Apply(s.PlayerBuffs,BuffId.Dexterity,9);BuffSystem.Apply(s.PlayerBuffs,BuffId.Frail,2);
        ReferencePotions.Apply(Potion("BlockPotion"),s,new Random(1));Assert.Equal(12,s.PlayerBlock);
        s.DrawPile.Add(new(IC.Bash,false));var old=s.Hand.Count;ReferencePotions.Apply(Potion("Clarity"),s,new Random(1));Assert.Equal(old+1,s.Hand.Count);Assert.Equal(3,BuffSystem.Get(s.PlayerBuffs,BuffId.Clarity));
    }
    [Fact] public void PotionSelectionPreservesPlayerChoiceAndTemporaryCost()
    {
        using var profile=RunProfile.Use(new(true,0));var s=Fight();s.DiscardPile.Add(new(SI.Survivor,false));s.DiscardPile.Add(new(SI.Neutralize,false));
        ReferencePotions.Apply(Potion("LiquidMemories"),s,new Random(1));Assert.Equal(CardSelectionKind.PotionDiscardToHand,s.PendingSelection!.Kind);
        CombatEngine.Step(s,1,new Random(1));Assert.Equal(SI.Neutralize,s.Hand.Last().DefId);Assert.True(s.Hand.Last().FreeThisTurn);Assert.Single(s.DiscardPile);
    }
    [Theory][InlineData(false)][InlineData(true)]
    public void EveryObtainableManualPotionHasAnEffectImplementation(bool silent)
    {
        using var profile=RunProfile.Use(new(silent,0));
        foreach(var id in RunRewardGenerator.PotionRewardPool.ToArray().Distinct()){
            if(!ReferencePotions.Usable(id))continue;var s=Fight();s.TargetEnemyIndex=0;s.DiscardPile.Add(new(IC.Bash,false));s.DrawPile.Add(new(IC.StrikeIronclad,false));
            var error=Record.Exception(()=>ReferencePotions.Apply(id,s,new Random(11)));Assert.True(error==null,$"{Potions.Get(id).Name}: {error}");
        }
    }
    [Fact] public void AutomaticRevivePotionCannotBeDrunkAsANoOp()
    {
        using var profile=RunProfile.Use(new(false,0));var s=Fight();s.PotionSlots[0]=Potion("FairyInABottle");Assert.DoesNotContain(s.Hand.Count+1,CombatEngine.ValidActions(s));
    }
    [Theory][InlineData(false,13)][InlineData(true,16)]
    public void MementoMoriCountsChosenDiscardsAndResetsNextTurn(bool upgraded,int damage)
    {
        using var profile=RunProfile.Use(new(true,0));var s=Fight();
        s.Hand=[new(SI.Survivor,false),new(SI.StrikeSilent,false),new(SI.MementoMori,upgraded)];s.Energy=3;s.Enemies[0].Hp=200;s.Enemies[0].MaxHp=200;
        CombatEngine.Step(s,0,new Random(1));Assert.NotNull(s.PendingSelection);
        CombatEngine.Step(s,0,new Random(1));Assert.Equal(1,s.CardsDiscardedThisTurn);
        var hp=s.Enemies[0].Hp;CombatEngine.Step(s,0,new Random(1),0);Assert.Equal(damage,hp-s.Enemies[0].Hp);
        CombatEngine.Step(s,s.Hand.Count,new Random(1));Assert.Equal(0,s.CardsDiscardedThisTurn);
    }
    [Theory][InlineData(1)][InlineData(2)]
    public void GlobalFloorCannotFinishAnEarlyRoomInLaterActs(int act)
    {
        using var profile=RunProfile.Use(new(false,0));var run=new RunEngine();run.Reset("JIANGHU60");
        for(var i=0;i<act;i++)Assert.True(run.EnterNextAct());
        run.State.Floor=act*17+2;run.State.CurrentMapCoord=(0,1);run.State.CurrentNodeType=RunConstants.NodeRest;run.State.Phase=RunPhase.Rest;run.State.RestResultPending=true;
        Assert.Equal(0,run.Step(3,-1,out _,out var terminal,out _));Assert.False(terminal);Assert.Equal(RunPhase.Map,run.State.Phase);
    }
    [Fact] public void DollChoiceIsStableAcrossReadsAndMatchesClaim()
    {
        using var profile=RunProfile.Use(new(false,0));var run=new RunEngine();run.Reset("DOLLS60");RunNonCombatEffects.BeginEvent(run.State,RunConstants.EventDollRoom);
        run.Step(1,-1,out _,out _,out _);var a=RunNonCombatEffects.DollRoomOffer(run.State,2).ToArray();Assert.Equal(a,RunNonCombatEffects.DollRoomOffer(run.State,2));
        run.Step(0,-1,out _,out _,out _);Assert.Contains(run.State.Relics,r=>r.DefId==a[0]);
    }
    [Fact] public void EventPotionsHaveTheirActualCombatEffects()
    {
        using var profile=RunProfile.Use(new(false,0));var s=Fight();s.PlayerBlock=5;var hp=s.PlayerHp;var enemy=s.Enemies[0].Hp;
        ReferencePotions.Apply(Potion("FoulPotion"),s,new Random(1));Assert.Equal(hp-7,s.PlayerHp);Assert.Equal(enemy-12,s.Enemies[0].Hp);
        var cards=s.Hand.Count;ReferencePotions.Apply(Potion("GlowwaterPotion"),s,new Random(1));Assert.Equal(cards,s.ExhaustPile.Count);
    }
}
