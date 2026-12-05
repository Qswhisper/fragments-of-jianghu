using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;

public sealed class KGameWuxiaResolutionTests : IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
    static CombatState Fight()
    {
        var s = CombatFactory.NewCombat(seed: 0);
        s.Hand.Clear(); s.DrawPile.Clear(); s.DiscardPile.Clear(); s.ExhaustPile.Clear();
        s.PlayerHp = s.PlayerMaxHp = 80; s.PlayerBlock = 0; s.Energy = 20;
        s.PlayerBuffs.Clear(); s.Relics.Clear();
        s.Enemies = [new EnemyState { Hp=500, MaxHp=500 }];
        return s;
    }
    [Fact]
    public void AutomaticAdroitPaysItsBlock()
    {
        var s=Fight(); s.AutoPlayQueue.Add(new(IC.StrikeIronclad,false,Enchantment:Enchantment.Adroit,EnchantAmount:3));
        CombatEngine.ResolvePrePlayPhase(s,new Random(2));
        Assert.Equal(3,s.PlayerBlock);
    }
    [Fact]
    public void TemporarilyUpgradedGoopyReturnsGrowthToItsOriginalDeckCard()
    {
        var e=new RunEngine();e.Reset("GOOPYORIGIN");
        e.State.Deck=[new(IC.DefendIronclad,false,Enchantment:Enchantment.Goopy,EnchantAmount:1)];
        var s=Fight();s.Hand=[e.State.Deck[0] with {Upgraded=true,DeckOrigin=0}];e.State.ActiveCombat=s;
        CombatEngine.Step(s,0,new Random(2));e.SyncAfterCombatForTest();
        Assert.Equal(2,e.State.Deck[0].EnchantAmount);Assert.False(e.State.Deck[0].Upgraded);
    }

    [Theory]
    [InlineData(false,Enchantment.Adroit,3,12,6,80)]
    [InlineData(true,Enchantment.Adroit,3,12,6,80)]
    [InlineData(false,Enchantment.Momentum,5,17,0,80)]
    [InlineData(true,Enchantment.Momentum,5,17,0,80)]
    [InlineData(false,Enchantment.Vigorous,8,20,0,80)]
    [InlineData(true,Enchantment.Vigorous,8,20,0,80)]
    [InlineData(false,Enchantment.Inky,1,14,0,80)]
    [InlineData(true,Enchantment.Inky,1,14,0,80)]
    [InlineData(false,Enchantment.Corrupted,1,18,0,76)]
    [InlineData(true,Enchantment.Corrupted,1,18,0,76)]
    public void EachResolutionCarriesItsOwnEnchantmentState(bool auto, Enchantment enchantment,int amount,int damage,int block,int hp)
    {
        var s=Fight();var card=new CardInstance(IC.StrikeIronclad,false,Enchantment:enchantment,EnchantAmount:amount,ReplayCount:1);
        if(auto){s.AutoPlayQueue.Add(card);CombatEngine.ResolvePrePlayPhase(s,new Random(2));}
        else{s.Hand=[card];CombatEngine.Step(s,0,new Random(2),0);}
        Assert.Equal(500-damage,s.Enemies[0].Hp);Assert.Equal(block,s.PlayerBlock);Assert.Equal(hp,s.PlayerHp);
        if(enchantment==Enchantment.Momentum)Assert.Equal(10,Assert.Single(s.DiscardPile).BonusDamage);
        if(enchantment==Enchantment.Inky)Assert.Equal(2,BuffSystem.Get(s.Enemies[0].Buffs,BuffId.Weak));
    }
    [Theory]
    [InlineData(false,Enchantment.Sown)] [InlineData(true,Enchantment.Sown)]
    [InlineData(false,Enchantment.Swift)] [InlineData(true,Enchantment.Swift)]
    public void OncePerCombatEnchantmentRemainsSpentAfterReplayAndRetrieval(bool auto,Enchantment enchantment)
    {
        var s=Fight();s.DrawPile=[new(IC.DefendIronclad,false),new(IC.DefendIronclad,false),new(IC.DefendIronclad,false)];
        var card=new CardInstance(IC.StrikeIronclad,false,Enchantment:enchantment,EnchantAmount:2,ReplayCount:1);
        if(auto){s.AutoPlayQueue.Add(card);CombatEngine.ResolvePrePlayPhase(s,new Random(2));}
        else{s.Hand=[card];CombatEngine.Step(s,0,new Random(2),0);}
        int energy=s.Energy,hand=s.Hand.Count;card=Assert.Single(s.DiscardPile);Assert.True(card.EnchantSpent);
        s.DiscardPile.Clear();s.AutoPlayQueue.Add(card);CombatEngine.ResolvePrePlayPhase(s,new Random(2));
        Assert.Equal(energy,s.Energy);Assert.Equal(hand,s.Hand.Count);
        if(enchantment==Enchantment.Sown)Assert.Equal(auto?22:21,energy);
        if(enchantment==Enchantment.Swift)Assert.Equal(2,hand);
    }
    [Theory]
    [InlineData(false,Enchantment.Glam)] [InlineData(true,Enchantment.Glam)]
    [InlineData(false,Enchantment.Spiral)] [InlineData(true,Enchantment.Spiral)]
    public void EnchantedExtraPlayWorksInBothEntries(bool auto,Enchantment enchantment)
    {
        var s=Fight();var card=new CardInstance(IC.StrikeIronclad,false,Enchantment:enchantment,EnchantAmount:1);
        if(auto){s.AutoPlayQueue.Add(card);CombatEngine.ResolvePrePlayPhase(s,new Random(2));}
        else{s.Hand=[card];CombatEngine.Step(s,0,new Random(2),0);}
        Assert.Equal(488,s.Enemies[0].Hp);card=Assert.Single(s.DiscardPile);s.DiscardPile.Clear();
        s.AutoPlayQueue.Add(card);CombatEngine.ResolvePrePlayPhase(s,new Random(2));
        Assert.Equal(enchantment==Enchantment.Glam?482:476,s.Enemies[0].Hp);
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void GoopyReplayGrowsBetweenPlaysAndOnlyItsOriginalSlotPersists(bool auto)
    {
        var e=new RunEngine();e.Reset("GOOPYTWINS");
        e.State.Deck=[new(IC.DefendIronclad,false,Enchantment:Enchantment.Goopy,EnchantAmount:5),new(IC.DefendIronclad,false,Enchantment:Enchantment.Goopy,EnchantAmount:1)];
        var s=Fight();e.State.ActiveCombat=s;var card=e.State.Deck[1] with {DeckOrigin=1,ReplayCount=1};
        if(auto){s.AutoPlayQueue.Add(card);CombatEngine.ResolvePrePlayPhase(s,new Random(2));}
        else{s.Hand=[card];CombatEngine.Step(s,0,new Random(2));}
        Assert.Equal(11,s.PlayerBlock);Assert.Equal(3,Assert.Single(s.ExhaustPile).EnchantAmount);
        e.SyncAfterCombatForTest();Assert.Equal(new[]{5,3},e.State.Deck.Select(c=>c.EnchantAmount));
        e.SyncAfterCombatForTest();Assert.Equal(new[]{5,3},e.State.Deck.Select(c=>c.EnchantAmount));
    }
    [Fact]
    public void NightmareCopiesKeepTheirGrowthButCannotGrowTheDeckOriginal()
    {
        var e=new RunEngine();e.Reset("GOOPYCOPIES");
        var original=new CardInstance(IC.DefendIronclad,false,Enchantment:Enchantment.Goopy,EnchantAmount:5,DeckOrigin:0);
        e.State.Deck=[original with {DeckOrigin=-1}];var s=Fight();e.State.ActiveCombat=s;
        CardEffects.QueueHandCardCopies(s,original,3);
        Assert.All(s.CopiesToHandBeforeDraw,c=>{Assert.Equal(-1,c.DeckOrigin);Assert.Equal(5,c.EnchantAmount);});
        s.AutoPlayQueue.Add(s.CopiesToHandBeforeDraw[0]);CombatEngine.ResolvePrePlayPhase(s,new Random(2));
        Assert.Equal(6,Assert.Single(s.ExhaustPile).EnchantAmount);e.SyncAfterCombatForTest();Assert.Equal(5,e.State.Deck[0].EnchantAmount);
    }
    [Fact]
    public void ClonedCombatOwnsItsGrowthLedger()
    {
        var s=Fight();s.GoopyGrowth[2]=1;var clone=s.Clone();clone.GoopyGrowth[2]++;
        Assert.Equal(1,s.GoopyGrowth[2]);Assert.Equal(2,clone.GoopyGrowth[2]);
    }
    [Fact]
    public void TransformationDropsTheOldEnchantmentAndOrigin()
    {
        var e=new RunEngine();e.Reset("TRANSFORMORIGIN");
        e.State.Deck=[new(IC.DefendIronclad,true,Enchantment:Enchantment.Goopy,EnchantAmount:8,DeckOrigin:0)];
        RunNonCombatEffects.TransformCardAt(e.State,0,e.State.PlayerRng.Transformations);
        var card=Assert.Single(e.State.Deck);Assert.Equal(Enchantment.None,card.Enchantment);Assert.Equal(-1,card.DeckOrigin);Assert.True(WuxiaRules.CardAllowed(card.DefId));
    }
    [Theory]
    [InlineData(1)] [InlineData(2)] [InlineData(3)]
    public void OldRulesKeepTheirAutomaticEnchantmentBehaviour(int revision)
    {
        using var old=RunProfile.Use(new(false,0,revision));var s=Fight();
        s.AutoPlayQueue.Add(new(IC.StrikeIronclad,false,Enchantment:Enchantment.Adroit,EnchantAmount:3));
        CombatEngine.ResolvePrePlayPhase(s,new Random(2));Assert.Equal(0,s.PlayerBlock);
    }
}
