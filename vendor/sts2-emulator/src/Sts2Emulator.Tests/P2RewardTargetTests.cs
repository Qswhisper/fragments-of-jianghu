using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
using G = Sts2Emulator.Core.Run.RunRewardGenerator;
using K = Sts2Emulator.Core.Run.RunConstants;
using N = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed partial class P2EconomyTests
{
    [Theory]
    [InlineData(RelicEffects.PunchDagger)]
    [InlineData(RelicEffects.RoyalStamp)]
    public void A14_CompulsorySingleEnchantRequiresAnActualTargetBeforeSale(int relic)
    {
        using var scope = Rules();
        var game = EnchantShop(relic, 0);
        var s = game.Engine.State;
        Assert.True(Relics.Get(relic).IsAllowedInShops);
        if (relic == RelicEffects.PunchDagger) s.Deck.Add(new(IC.DefendIronclad,false));
        Assert.False(G.HasShopRelicTarget(s, relic));
        Assert.DoesNotContain(Buy, Actions(game));
        Rejected(game, Buy);
        s.ParasolSweepPending = true;
        G.ContinueLordsParasolSweep(s);
        Assert.False(s.ParasolSweepPending);
        Assert.DoesNotContain(s.Relics,r=>r.DefId==relic);
        Assert.Equal(1250,s.Gold);
        Assert.Equal(relic,s.ShopRelics[0]);
        Assert.Equal(0,s.Relics.Single(r=>r.DefId==RelicEffects.MawBank).Counter);
    }

    [Theory]
    [InlineData(RelicEffects.PunchDagger, IC.StrikeIronclad, Enchantment.Momentum,5)]
    [InlineData(RelicEffects.RoyalStamp, IC.StrikeIronclad, Enchantment.RoyallyApproved,1)]
    [InlineData(RelicEffects.RoyalStamp, IC.DefendIronclad, Enchantment.RoyallyApproved,1)]
    public void A14_CompulsorySingleEnchantCannotBeDeclinedAfterPayment(int relic,int card,Enchantment kind,int amount)
    {
        using var scope=Rules();
        Session Start(){
            var game = EnchantShop(relic,0);
            game.Engine.State.Deck.Add(new(card,false));
            return game;
        }
        var play=Start();
        Assert.Contains(Buy,Actions(play));
        play.Apply(Buy,-1);
        play = Replay(play, Start);
        var s=play.Engine.State;
        Assert.False(play.Engine.CanFinishDeckSelection);
        Assert.Equal(new[]{2},Actions(play));
        play.Apply(2,-1);
        Assert.Equal(RunPhase.Shop,s.Phase);
        Assert.Equal(1025,s.Gold);
        Assert.Equal(kind,s.Deck[2].Enchantment);
        Assert.Equal(amount,s.Deck[2].EnchantAmount);
        Assert.Equal(Enchantment.Sharp,s.Deck[1].Enchantment);
    }

    [Theory]
    [InlineData(RelicEffects.PunchDagger)]
    [InlineData(RelicEffects.RoyalStamp)]
    public void A14_R13StillAcceptsTheRecordedNoTargetPurchase(int relic)
    {
        using var scope = Rules(13);
        var game = EnchantShop(relic,0);
        game.Apply(Buy,-1);
        Assert.Equal(1025,game.Engine.State.Gold);
        Assert.Equal(RunPhase.Shop,game.Engine.State.Phase);
    }

    [Theory]
    [InlineData(13)]
    [InlineData(14)]
    public void A14_CallingBellIsNotAShopPurchase(int rev)
    {
        using var scope=Rules(rev);
        var s=NewGame().Engine.State;
        s.Floor=18;
        int[] expected=[3,31,Courier];
        Bag(s,expected);
        var draws=s.PlayerRng.Rewards.CallCount;
        N.ApplyRelicPickup(s,K.RelicCallingBell);
        Assert.Equal(rev==14 ? expected : new[]{Circlet,Circlet,Circlet},s.PendingBonusRelicRewards);
        Assert.Equal(draws,s.PlayerRng.Rewards.CallCount);
        Assert.Equal(rev==14?0:3,s.RelicBag.Remaining.Count());
        Assert.Equal(rev==14?0:3,s.SharedRelicBag.Remaining.Count());
        Assert.Contains(s.Deck,c=>c.DefId==N.NamedCard("CurseOfTheBell"));
    }

    [Theory]
    [InlineData(13,3,1)]
    [InlineData(14,3,1)]
    [InlineData(14,3,3)]
    [InlineData(14,1,1)]
    [InlineData(14,2,2)]
    public void A15_PrioritizeTheOrdinaryDraftBeforeQueuedExecutionRewards(int revision,int available,int extra)
    {
        using var scope=Rules(revision);
        Session Start(){
            var session=FinalTurn(seed:"BR8000081");
            var s=session.Engine.State;
            s.Relics.Add(new(K.RelicSilverCrucible,available));
            s.ActiveCombat!.Relics=[..s.Relics];
            s.ActiveCombat.ExtraCardRewards=extra;
            return session;
        }
        var play=Start();
        play.Apply(0,0);
        play.Apply(0,-1); // take copper
        for (int n=0; n<=extra;n++){
            var s=play.Engine.State;
            Assert.Equal(RunPhase.RelicReward,s.Phase);
            Assert.Equal(Math.Max(0,available-(revision<14?1:Math.Max(n,1))),
                s.Relics.Single(r=>r.DefId==K.RelicSilverCrucible).Counter);
            var offer=n==0?null:s.CardOfferQueue.First();
            play.Apply(0,-1);
            Assert.Equal(RunPhase.CardReward,s.Phase);
            if(offer!=null) Assert.Equal(offer.Select(c=>c.DefId),s.RewardCards);
            Assert.Equal(Math.Max(0,available-(revision<14?1:n+1)),
                s.Relics.Single(r=>r.DefId==K.RelicSilverCrucible).Counter);
            if(n==0||revision>=14&&n<available)
                Assert.All(s.RewardUpgraded,flag=>Assert.True(flag));
            else if(offer!=null)Assert.Equal(offer.Select(c=>c.Upgraded),s.RewardUpgraded);
            play=Replay(play,Start);
            play.Apply(n%2==0?Skip:1,-1);
        }
        Assert.Empty(play.Engine.State.CardOfferQueue);
        Assert.False(G.HasPendingRewards(play.Engine.State));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void A15_LanternKeyDoesNotUseUpACardDraftButTheIndependentRewardDoes(bool takeKey)
    {
        using var scope=Rules();
        var play=BeforeEventVictory(K.EventTheLanternKey,extra:true);
        var s=play.Engine.State;
        s.Relics.Add(new(K.RelicSilverCrucible,3));
        s.ActiveCombat!.Relics=[..s.Relics];
        play.Apply(0,0);
        play.Apply(0,-1);
        play.Apply(0,-1);
        Assert.Equal(N.LanternKeyCard,s.RewardCards[0]);
        Assert.False(s.RewardUpgraded[0]);
        Assert.Equal(3,s.Relics.Single(r=>r.DefId==K.RelicSilverCrucible).Counter);
        play.Apply(takeKey?0:Skip,-1);
        play.Apply(0,-1);
        Assert.All(s.RewardUpgraded,flag=>Assert.True(flag));
        Assert.Equal(2,s.Relics.Single(r=>r.DefId==K.RelicSilverCrucible).Counter);
    }

    [Fact]
    public void A15_OpeningAnExtraDraftIsNotRequiredToSkipTheWholeRewardScreen()
    {
        using var scope=Rules();
        var play=FinalTurn(seed:"BR8000081");
        var s=play.Engine.State;
        s.Relics.Add(new(K.RelicSilverCrucible,3));
        s.ActiveCombat!.Relics=[..s.Relics];
        s.ActiveCombat.ExtraCardRewards=2;
        play.Apply(0,0);
        play.Apply(Skip,-1);
        Assert.Equal(2,s.Relics.Single(r=>r.DefId==K.RelicSilverCrucible).Counter);
        Assert.Empty(s.CardOfferQueue);
    }
}
