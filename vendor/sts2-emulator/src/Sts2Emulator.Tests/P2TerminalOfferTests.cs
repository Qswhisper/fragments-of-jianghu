using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
using K = Sts2Emulator.Core.Run.RunConstants;
using N = Sts2Emulator.Core.Run.RunNonCombatEffects;

namespace Sts2Emulator.Tests;

public sealed partial class P2EconomyTests
{
    // The first fight used one charge. Pin the remaining HP and inventory,
    // then use the same question mark and event cursor as the exit tests.
    private static Session TerminalBookRoute(int hp, bool tail, bool fairy, bool spent = false)
    {
        var game = BookRoute(0, false);
        var s = game.Engine.State;
        s.PlayerMaxHp = 70;
        s.PlayerHp = hp;
        s.Relics.Add(new(K.RelicSilverCrucible, 2));
        s.Relics.Add(new(RelicEffects.WingCharm));
        s.PotionSlots[0] = N.NamedPotion("FruitJuice");
        if (fairy) s.PotionSlots[1] = N.NamedPotion("FairyInABottle");
        if (tail) s.Relics.Add(new(K.RelicLizardTail, spent ? 1 : 0));
        if (spent) s.UsedUpRelics.Add(K.RelicLizardTail);
        return game;
    }

    private static int BookCharges(RunState s) =>
        s.Relics.Single(r => r.DefId == K.RelicSilverCrucible).Counter;

    private static JsonElement BookView(Session game) =>
        JsonSerializer.SerializeToElement(game.View(), RunApi.Json);

    [Theory]
    [InlineData(14, 1, false, false, false)]
    [InlineData(14, 5, false, false, false)]
    [InlineData(14, 5, true, false, true)]
    [InlineData(13, 5, false, false, false)]
    [InlineData(13, 1, true, true, false)]
    public void A15_H05_TerminalBookNeverLetsTheDeadClaimOrDrink(
        int revision, int hp, bool tail, bool fairy, bool spent)
    {
        using var scope = Rules(revision);
        Session Start() => TerminalBookRoute(hp, tail, fairy, spent);
        var game = Start();
        game.Apply(0, -1);
        var s = game.Engine.State;
        Assert.Equal(K.EventBrainLeech, s.EventId);
        Assert.Contains(1, Actions(game));
        int rewards = s.PlayerRng.Rewards.CallCount, niche = s.Rng.Niche.CallCount;
        var deck = s.Deck.ToArray();
        var belt = s.PotionSlots.ToArray();
        if (revision == 14)
        {
            var cost = BookView(game).GetProperty("eventInfo").GetProperty("healthCosts")[1];
            Assert.Equal(5, cost.GetProperty("loss").GetInt32());
            Assert.Equal(0, cost.GetProperty("remaining").GetInt32());
        }

        game.Apply(1, -1);
        Assert.Equal(RunPhase.Complete, s.Phase);
        Assert.False(s.LastPlayerWon);
        Assert.Equal("defeat", s.Continuity!.Outcome);
        Assert.Empty(Actions(game));
        var final = BookView(game);
        Assert.Equal(0, final.GetProperty("potionActions").GetArrayLength());
        int moves = game.Actions.Count;
        // Slot zero contains a usable max-HP potion. No interaction can
        // reopen the offer or bring a finished run back to life.
        foreach (int action in new[] { 0, Skip, 2000, 1000 })
            Assert.Throws<InvalidOperationException>(() => game.Apply(action, -1));
        Assert.Equal(moves, game.Actions.Count);
        Assert.Equal(0, s.PlayerHp);
        Assert.Equal(70, s.PlayerMaxHp);
        Assert.Equal(belt, s.PotionSlots);
        Assert.Equal(deck, s.Deck);
        Assert.Equal(spent, s.UsedUpRelics.Contains(K.RelicLizardTail));
        Assert.Equal(2, BookCharges(s));
        Assert.Equal(niche, s.Rng.Niche.CallCount);
        Assert.False(s.EventAwaitingProceed);
        var offer = final.GetProperty("rewards");
        if (revision == 14)
        {
            Assert.Equal(rewards, s.PlayerRng.Rewards.CallCount);
            CleanRewards(s);
            Assert.False(offer.GetProperty("card").GetBoolean());
            Assert.All(offer.GetProperty("cards").EnumerateArray(), c => Assert.Equal(JsonValueKind.Null, c.ValueKind));
            Assert.Equal(JsonValueKind.Null, offer.GetProperty("fourth").ValueKind);
            Assert.Equal(-1, s.RewardEnchantIndex);
            Assert.False(s.CardRewardRerollAvailable);
            var receipt = Assert.Single(s.Continuity.Facts).Receipt!;
            Assert.True(receipt.Closed);
            Assert.Equal(0, receipt.Taken);
            Assert.Equal(hp, final.GetProperty("defeatEvent").GetProperty("hpBefore").GetInt32());
        }
        else
        {
            // Historical journeys populated the offer before the death
            // check. Preserve their RNG and dormant fields, never a claim.
            Assert.Equal(rewards + 6, s.PlayerRng.Rewards.CallCount);
            Assert.True(offer.GetProperty("card").GetBoolean());
            Assert.All(s.RewardCards, id => Assert.NotEqual(0, id));
            Assert.All(s.RewardUpgraded, up => Assert.False(up));
        }
        var restored = Replay(game, Start);
        Assert.Empty(Actions(restored));
        Assert.Equal(2, BookCharges(restored.Engine.State));
        Assert.False(restored.Engine.State.EventAwaitingProceed);
    }

    [Theory]
    [InlineData(14, 6, false, false, false, 1, 0)]
    [InlineData(14, 6, true, true, false, 1, Skip)]
    [InlineData(14, 5, true, false, false, 35, 0)]
    [InlineData(14, 1, false, true, false, 21, 0)]
    [InlineData(14, 1, true, true, false, 35, LeaveWholeBook)]
    [InlineData(14, 5, true, true, true, 21, Skip)]
    [InlineData(13, 6, true, true, false, 1, 0)]
    public void A15_H05_TerminalBookOnlySurvivorsReceiveTheNormalOffer(
        int revision, int hp, bool tail, bool fairy, bool spent, int remaining, int pick)
    {
        using var scope = Rules(revision);
        Session Start() => TerminalBookRoute(hp, tail, fairy, spent);
        var game = Start();
        game.Apply(0, -1);
        var s = game.Engine.State;
        Assert.Equal(K.EventBrainLeech, s.EventId);
        int rewards = s.PlayerRng.Rewards.CallCount, count = s.Deck.Count;
        game.Apply(1, -1);
        Assert.Equal(remaining, s.PlayerHp);
        Assert.Equal(RunPhase.RelicReward, s.Phase);
        Assert.True(s.RewardCardPending);
        Assert.Equal(revision == 14, s.EventAwaitingProceed);
        Assert.Equal(rewards + 6, s.PlayerRng.Rewards.CallCount);
        Assert.Equal(revision == 14 ? 1 : 2, BookCharges(s));
        Assert.Equal(spent || remaining == 35, s.UsedUpRelics.Contains(K.RelicLizardTail));
        Assert.Equal(fairy && remaining != 21 ? N.NamedPotion("FairyInABottle") : 0, s.PotionSlots[1]);
        Assert.All(s.RewardCards, id => Assert.NotEqual(0, id));
        for (int i = 0; i < s.RewardCards.Length; i++)
            Assert.Equal(revision == 14 && K.IsRunCardUpgradable(new CardInstance(s.RewardCards[i], false)),
                s.RewardUpgraded[i]);
        int offered = s.RewardCards[0];
        game = Replay(game, Start);
        s = game.Engine.State;
        if (pick != LeaveWholeBook) game.Apply(0, -1);
        game.Apply(pick == LeaveWholeBook ? Skip : pick, -1);
        Assert.Equal(K.EventResultPending, s.EventId);
        Assert.Equal(RunPhase.Event, s.Phase);
        Assert.False(s.EventAwaitingProceed);
        CleanRewards(s);
        Assert.Equal(count + (pick == 0 ? 1 : 0), s.Deck.Count);
        if (pick == 0) Assert.Equal(offered, s.Deck[count].DefId);
        if (revision == 14)
        {
            var receipt = Assert.Single(s.Continuity!.Facts).Receipt!;
            Assert.True(receipt.Closed);
            Assert.Equal(pick == 0 ? 1 : 0, receipt.Taken);
        }
        game.Apply(0, -1);
        Assert.Equal(RunPhase.Map, s.Phase);
        Assert.Equal(remaining, s.PlayerHp);
        Assert.Equal(0, s.EventId);
        Assert.Equal(revision == 14 ? 1 : 2, BookCharges(s));
        Assert.Equal(rewards + 6, s.PlayerRng.Rewards.CallCount);
        Replay(game, Start);
    }

    // The same two cards and the same last opponent for both paths. The
    // second action either spends the last energy or ends the turn, leaving
    // Stampede exactly one attack and one target to choose from.
    [Theory]
    [InlineData(14, false, 2, true,  false, false, false)]
    [InlineData(14, true,  2, true,  false, false, false)]
    [InlineData(14, false, 2, false, false, false, false)]
    [InlineData(14, true,  2, false, false, false, false)]
    [InlineData(14, false, 3, true,  false, false, true)]
    [InlineData(14, true,  3, true,  false, false, true)]
    [InlineData(14, false, 2, true,  true,  false, true)]
    [InlineData(14, true,  2, true,  true,  false, true)]
    [InlineData(14, false, 2, true,  false, true,  true)]
    [InlineData(14, true,  2, true,  false, true,  true)]
    [InlineData(14, false, 2, true,  true,  true,  true)]
    [InlineData(14, true,  2, true,  true,  true,  true)]
    [InlineData(13, false, 2, true,  false, false, false)]
    [InlineData(13, true,  2, true,  false, false, true)]
    public void A15_H05_StampedeLastHitChecksBothLivesBeforeVictoryRewards(
        int revision, bool automatic, int hp, bool starter, bool tail, bool fairy, bool won)
    {
        using var scope = Rules(revision);
        int potion = fairy ? N.NamedPotion("FairyInABottle") : 0;
        Session Start()
        {
            var session = NewGame();
            var run = session.Engine.State;
            run.CurrentNodeType = run.LastResolvedRoomType = K.NodeNormal;
            var items = new List<int> { K.RelicSilverCrucible };
            if (starter) items.Add(K.RelicBurningBlood);
            if (tail) items.Add(K.RelicLizardTail);
            Assert.Equal(0, session.Engine.StartCombat([IC.Stampede, IC.Hemokinesis],
                (int)CombatFactory.ActOneEncounter.Cultists, items.ToArray(), hp, 80, [potion], 99));
            var fight = run.ActiveCombat!;
            var hand = fight.Hand;
            LastStrike(run);
            fight.Hand = hand;
            run.Relics[0] = new(K.RelicSilverCrucible, 2);
            int slot = fight.Relics.FindIndex(r => r.DefId == K.RelicSilverCrucible);
            if (slot >= 0) fight.Relics[slot] = run.Relics[0];
            return session;
        }

        var game = Start();
        var s = game.Engine.State;
        var c = s.ActiveCombat!;
        Assert.Equal(2, c.Hand.Count);
        game.Apply(c.Hand.FindIndex(card => card.DefId == IC.Stampede), -1);
        Assert.Equal(1, BuffSystem.Get(c.PlayerBuffs, BuffId.Stampede));
        Assert.Equal(1, c.Energy);
        Assert.Equal(IC.Hemokinesis, Assert.Single(c.Hand).DefId);
        Assert.Equal(hp, c.PlayerHp);
        int rolls = s.PlayerRng.Rewards.CallCount;
        game.Apply(automatic ? c.Hand.Count : 0, automatic ? -1 : 0);
        Assert.Equal(1, c.AttackCardsPlayedThisTurn);
        Assert.DoesNotContain(c.Enemies, enemy => enemy.Hp > 0);
        int atFinish = tail ? 40 : fairy ? 24 : hp - 2;
        Assert.Equal(atFinish, c.PlayerHp);
        Assert.Equal(tail, s.UsedUpRelics.Contains(K.RelicLizardTail));
        Assert.Equal(tail ? potion : 0, s.PotionSlots[0]);
        Assert.Equal(won, s.LastPlayerWon);
        Assert.Equal(99, s.Gold);
        if (won)
        {
            // Only r13's automatic route historically granted Burning Blood
            // and a victory screen even with both combatants at zero.
            Assert.Equal(RunPhase.RelicReward, s.Phase);
            Assert.Equal(atFinish + (starter ? 6 : 0), s.PlayerHp);
            Assert.Equal(1, BookCharges(s));
            Assert.True(s.RewardCardPending);
            Assert.True(s.RewardGold > 0);
            int cash = s.RewardGold;
            game.Apply(0, -1);
            Assert.Equal(99 + cash, s.Gold);
            Assert.Equal(0, s.RewardGold);
            Assert.Equal(1, BookCharges(s));
        }
        else
        {
            Assert.Equal(RunPhase.Complete, s.Phase);
            Assert.Equal("defeat", s.Continuity!.Outcome);
            Assert.Empty(Actions(game));
            var final = BookView(game);
            Assert.Throws<InvalidOperationException>(() => game.Apply(0, -1));
            Assert.Equal(final.GetRawText(), BookView(game).GetRawText());
            Assert.Equal(0, s.PlayerHp);
            Assert.Equal(99, s.Gold);
            Assert.Equal(2, BookCharges(s));
            Assert.Equal(rolls, s.PlayerRng.Rewards.CallCount);
            CleanRewards(s);
        }
        Replay(game, Start);
    }
}
