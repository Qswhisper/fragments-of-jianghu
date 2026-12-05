using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;

public partial class KGameRegentTests
{
    public static IEnumerable<object[]> RegularCards() => CardPools.Regent.ToArray()
        .Select(Cards.Get).Where(d=>!d.MultiplayerOnly&&d.Rarity is CardRarity.Common or CardRarity.Uncommon or CardRarity.Rare)
        .SelectMany(d=>new[]{new object[]{d.Entry,false},new object[]{d.Entry,true}});

    [Theory,MemberData(nameof(RegularCards))]
    public void EveryRegularCardResolvesInR7(string key,bool upgraded)
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));
        var s=Board(20);s.Energy=20;
        s.Hand=[new(Id("STRIKE_REGENT"),false),new(Id("DEFEND_REGENT"),false)];
        s.DrawPile=[new(Id("STRIKE_REGENT"),false),new(Id("DEFEND_REGENT"),false),new(Id("VENERATE"),false)];
        s.DiscardPile=[new(Id("STRIKE_REGENT"),false)];
        Play(s,key,upgraded);
        Assert.True(s.Stars>=0);Assert.True(s.Energy>=0);Assert.Null(s.WuxiaPlay);
        Assert.All(s.Hand.Concat(s.DrawPile).Concat(s.DiscardPile).Concat(s.ExhaustPile),c=>Assert.True(WuxiaRules.CardAllowed(c.DefId)));
        if(Cards.Get(Id(key)).Type==CardType.Power){CombatEngine.Step(s,s.Hand.Count,new Random(9));Assert.True(s.Stars>=0);}
    }

    [Fact] public void PoolsKeepEightyRegularAndOnlyLegalSpecialSources()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));
        Assert.Equal(160,RegularCards().Count());
        var defs=CardPools.Regent.ToArray().Select(Cards.Get).ToArray();Assert.Equal(88,defs.Length);
        Assert.Equal(4,defs.Count(d=>d.Rarity==CardRarity.Basic));Assert.Equal(2,defs.Count(d=>d.Rarity==CardRarity.Ancient));
        Assert.Equal(2,defs.Count(d=>d.MultiplayerOnly));
        Assert.All(defs.Where(d=>!d.MultiplayerOnly),d=>Assert.True(WuxiaRules.CardAllowed(d.Id)));
        Assert.All(defs.Where(d=>d.MultiplayerOnly),d=>Assert.False(WuxiaRules.CardAllowed(d.Id)));
        foreach(string key in new[]{"SOVEREIGN_BLADE","MINION_STRIKE","MINION_SACRIFICE","MINION_DIVE_BOMB","DEBRIS"})Assert.True(WuxiaRules.CardAllowed(Id(key)));
        Assert.All(RelicPools.Regent.ToArray(),id=>Assert.True(WuxiaRules.RelicAllowed(id)));
        Assert.True(WuxiaRules.RelicAllowed(63));Assert.All(PotionPools.Regent.ToArray(),id=>Assert.True(WuxiaRules.PotionAllowed(id)));
        var other=RunProfile.Current.OtherCards.ToArray();Assert.DoesNotContain(Id("ZAP"),other);Assert.Contains(Id("BASH"),other);Assert.Contains(Id("NEUTRALIZE"),other);
    }

    [Fact] public void StarXCapturesPaymentAcrossReplayAndAutomaticPlayStartsAtZero()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));
        var s=Board(4);s.Hand=[new(Id("STARDUST"),false){ReplayCount=1}];
        BuffSystem.Apply(s.PlayerBuffs,BuffId.ChildOfTheStars,2);BuffSystem.Apply(s.PlayerBuffs,BuffId.BlackHole,3);
        int before=s.Enemies.Sum(e=>e.Hp);CombatEngine.Step(s,0,new Random(2));
        Assert.Equal(0,s.Stars);Assert.Equal(8,s.PlayerBlock);Assert.Equal(40+3*s.Enemies.Count,before-s.Enemies.Sum(e=>e.Hp));
        s.PlayedCardStarsSpent=4;before=s.Enemies.Sum(e=>e.Hp);s.AutoPlayQueue.Add(new(Id("STARDUST"),false));Play(s,"DEFEND_REGENT");
        Assert.Equal(before,s.Enemies.Sum(e=>e.Hp));Assert.Equal(0,s.Stars);
    }

    [Fact] public void VoidFormZeroesBothCostsAndDoesNotTriggerPaidStarHooks()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));
        var s=Board(0);s.Energy=0;BuffSystem.Apply(s.PlayerBuffs,BuffId.VoidForm,2);BuffSystem.Apply(s.PlayerBuffs,BuffId.ChildOfTheStars,9);BuffSystem.Apply(s.PlayerBuffs,BuffId.BlackHole,3);
        Play(s,"CRESCENT_SPEAR");Assert.Equal(0,s.Energy);Assert.Equal(0,s.Stars);Assert.Equal(0,s.PlayerBlock);
        var t=Board(4);t.Energy=0;BuffSystem.Apply(t.PlayerBuffs,BuffId.VoidForm,2);int hp=t.Enemies.Sum(e=>e.Hp);Play(t,"STARDUST");Assert.Equal(4,t.Stars);Assert.Equal(hp,t.Enemies.Sum(e=>e.Hp));
    }

    [Fact] public void MainMoveReplaysAndAoeRemainPersonalAttacks()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board();
        Play(s,"SWORD_SAGE");CardEffects.Forge(s,9);var blade=s.Hand.Single(c=>c.DefId==448);Assert.Equal(1,blade.ReplayCount);
        Play(s,"PARRY");Play(s,"SEEKING_EDGE");int hp=s.Enemies[0].Hp;int block=s.PlayerBlock;
        CombatEngine.Step(s,s.Hand.FindIndex(c=>c.DefId==448),new Random(3),0);
        Assert.Equal(52,hp-s.Enemies[0].Hp);Assert.Equal(20,s.PlayerBlock-block);Assert.Equal(2,s.AttackCardsPlayedThisTurn);
    }

    [Fact] public void TransformTokensAndGeneratedCardsKeepHooksAndTags()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board();Play(s,"ARSENAL");s.Hand.Add(new(Id("STRIKE_REGENT"),false));Play(s,"BEGONE");
        var token=s.Hand.Single(c=>c.DefId==Id("MINION_STRIKE"));Assert.True(Cards.Get(token.DefId).StrikeTag);Assert.True(token.IsExhaust());Assert.Equal(0,BuffSystem.Get(s.PlayerBuffs,BuffId.Strength));
        int at=s.Hand.FindIndex(c=>c.DefId==token.DefId);CombatEngine.Step(s,at,new Random(3),0);Assert.Contains(s.ExhaustPile,c=>c.DefId==token.DefId);
        int strength=BuffSystem.Get(s.PlayerBuffs,BuffId.Strength);Play(s,"QUASAR");Assert.True(BuffSystem.Get(s.PlayerBuffs,BuffId.Strength)>strength);Assert.Contains(s.Hand,c=>CardPools.Colorless.Contains(c.DefId));
        Assert.All(s.Hand,c=>Assert.False(Cards.Get(c.DefId).MultiplayerOnly));
    }

    [Fact] public void StarsCarryIntoNextTurnButFreshFightGetsOnlyStartingRelicStars()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board(7);CombatEngine.Step(s,s.Hand.Count,new Random(3));Assert.Equal(7,s.Stars);
        // RunEngine creates a fresh combat state per room; it does not reset the old board.
        var next=new CombatState{AscensionLevel=0};CombatFactory.Reset(next,new Random(4),RunProfile.Current.Starter,(int)CombatFactory.ActOneEncounter.Cultists,[64],75,75,[],99);Assert.Equal(3,next.Stars);
        next=new CombatState{AscensionLevel=0};CombatFactory.Reset(next,new Random(4),RunProfile.Current.Starter,(int)CombatFactory.ActOneEncounter.Cultists,[63],75,75,[],99);Assert.Equal(6,next.Stars);
    }

    [Theory]
    [InlineData("QUASAR",1)] [InlineData("MANIFEST_AUTHORITY",1)]
    [InlineData("REFINE_BLADE",1)] [InlineData("BUNDLE_OF_JOY",3)] [InlineData("COLLISION_COURSE",1)]
    public void RegentGeneratorsNotifyEachNewCardExactlyOnce(string card,int count)
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board();
        BuffSystem.Apply(s.PlayerBuffs,BuffId.Arsenal,1);BuffSystem.Apply(s.PlayerBuffs,BuffId.PillarOfCreation,3);
        Play(s,card);Assert.Equal(count,s.CardsGeneratedThisCombat);Assert.Equal(count,BuffSystem.Get(s.PlayerBuffs,BuffId.Strength));Assert.Equal(count*3+(card=="MANIFEST_AUTHORITY"?7:0),s.PlayerBlock);
    }

    [Fact] public void UnchosenQuasarCandidatesNeverCountAsGenerated()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board();BuffSystem.Apply(s.PlayerBuffs,BuffId.Arsenal,1);
        s.Hand=[new(Id("QUASAR"),false)];CombatEngine.Step(s,0,new Random(3));Assert.NotNull(s.PendingSelection);Assert.Equal(0,s.CardsGeneratedThisCombat);
        CombatEngine.Step(s,s.PendingSelection!.Candidates.Count,new Random(3));Assert.Null(s.PendingSelection);Assert.Equal(0,s.CardsGeneratedThisCombat);Assert.Equal(0,BuffSystem.Get(s.PlayerBuffs,BuffId.Strength));
    }
}
