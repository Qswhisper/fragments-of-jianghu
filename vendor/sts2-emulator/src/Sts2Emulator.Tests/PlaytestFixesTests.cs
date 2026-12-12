using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public class PlaytestFixesTests
{
    const string Rules = "kgame-wuxia-0.107.1-r8";
    static JsonNode View(Session session) => JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!;
    static int Card(string entry) => GeneratedData.Cards.All.ToArray().First(c => c.Entry == entry).Id;
    static Session Combat(params CardInstance[] hand)
    {
        var session = new Session("regent", "PT12", Rules);
        session.Engine.Reset("PT12");
        session.Engine.State.Phase = RunPhase.Combat;
        session.Engine.State.ActiveCombat = Fight.Hand(hand).Energy(9).Enemy(hp: 500).State;
        session.Engine.State.ActiveCombatRng = new CountingRandom(0);
        return session;
    }

    [Theory]
    [InlineData(1, 4)]
    [InlineData(4, 2)]
    public void DrawSelectionsShowTheActualCandidatesRegardlessOfHandSize(int handCount, int drawCount)
    {
        using var profile = RunProfile.Use(RunProfile.For("regent", 8));
        var session = Combat(Enumerable.Repeat(new CardInstance(Card("STRIKE_REGENT"), false), handCount).ToArray());
        var fight = session.Engine.State.ActiveCombat!;
        fight.DrawPile = Enumerable.Range(0, drawCount).Select(i => new CardInstance(Card(i % 2 == 0 ? "DEFEND_REGENT" : "MINION_DIVE_BOMB"), i % 2 == 1)).ToList();
        foreach (var kind in new[] { CardSelectionKind.DrawPileToHand, CardSelectionKind.TransformDrawToMinionDiveBomb, CardSelectionKind.TransformDrawPileToSoul, CardSelectionKind.ExhaustFromDrawPile })
        {
            fight.PendingSelection = new() { Kind = kind, Candidates = Enumerable.Range(0, drawCount).Reverse().ToList(), SourceCardDefId = Card("CHARGE") };
            var cards = View(session)["combat"]!["selection"]!["cards"]!.AsArray();
            Assert.Equal(fight.PendingSelection.Candidates.Select(i => fight.DrawPile[i].DefId), cards.Select(c => c!["id"]!.GetValue<int>()));
            Assert.Equal(fight.PendingSelection.Candidates.Select(i => fight.DrawPile[i].Upgraded), cards.Select(c => c!["upgraded"]!.GetValue<bool>()));
        }
    }

    [Theory]
    [InlineData("SEANCE", CardSelectionKind.TransformDrawPileToSoul)]
    [InlineData("CLEANSE", CardSelectionKind.ExhaustFromDrawPile)]
    public void RareDrawSelectionsSurviveTheSessionObserverAndResolveTheChosenCard(string entry, CardSelectionKind kind)
    {
        // These two source-game cards are outside KGame's four profession pools.
        using var profile = RunProfile.Use(new RunProfile());
        var session = Combat(new CardInstance(Card(entry), false));
        var fight = session.Engine.State.ActiveCombat!;
        fight.DrawPile = [new(Card("STRIKE_REGENT"), false), new(Card("DEFEND_REGENT"), true)];
        session.Apply(0, -1);
        Assert.Equal(kind, fight.PendingSelection!.Kind);
        Assert.Equal(Card("DEFEND_REGENT"), View(session)["combat"]!["selection"]!["cards"]![1]!["id"]!.GetValue<int>());
        session.Apply(1, -1);
        Assert.Null(fight.PendingSelection);
        if (entry == "SEANCE") Assert.Equal(Card("SOUL"), fight.DrawPile[1].DefId);
        else Assert.Contains(fight.ExhaustPile, c => c.DefId == Card("DEFEND_REGENT") && c.Upgraded);
    }

    static JsonObject Saved(string filename, int? prefix = null)
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (folder != null && !File.Exists(Path.Combine(folder.FullName, "rebuild/runtime/Session.cs"))) folder = folder.Parent;
        Assert.NotNull(folder);
        var json = JsonNode.Parse(File.ReadAllText(Path.Combine(folder!.FullName, "vendor/sts2-emulator/src/Sts2Emulator.Tests/Fixtures", filename)))!;
        var save = (json["save"] ?? json).DeepClone().AsObject();
        save["continuity"] = save["initialContinuity"]?.DeepClone();
        if (prefix is int n) save["actions"] = new JsonArray(save["actions"]!.AsArray().Take(n).Select(x => x!.DeepClone()).ToArray());
        return save;
    }
    static JsonNode Api(RunApi api, string path, object body)
    {
        var reply = api.Handle("POST", path, JsonSerializer.Serialize(body, RunApi.Json));
        Assert.True(reply.Status == 200, reply.Json);
        return JsonNode.Parse(reply.Json)!;
    }
    static JsonNode Step(RunApi api, JsonNode view, int action) => Api(api, "step", new { id = view["id"]!.GetValue<string>(), revision = view["revision"]!.GetValue<int>(), action, target = -1 });

    [Fact]
    public void NaturalChargeSavePlaysThroughApiAndTransformsTwoDrawCardsAtThePrintedCost()
    {
        var api = new RunApi();
        var view = Api(api, "run", Saved("charge-error-natural-save.json"));
        var hand = view["combat"]!["hand"]!.AsArray();
        int index = hand.Select((c, i) => (c, i)).Single(x => x.c!["key"]!.GetValue<string>() == "CHARGE").i;
        int energy = view["combat"]!["energy"]!.GetValue<int>(), cost = hand[index]!["cost"]!.GetValue<int>();
        int before = view["combat"]!["draw"]!.AsArray().Count(c => c!["key"]!.GetValue<string>() == "MINION_DIVE_BOMB");
        view = Step(api, view, index);
        Assert.Equal("TransformDrawToMinionDiveBomb", view["combat"]!["selection"]!["kind"]!.GetValue<string>());
        Assert.Equal(energy - cost, view["combat"]!["energy"]!.GetValue<int>());
        var options = view["combat"]!["selection"]!["cards"]!.AsArray();
        int first = options.Select((c, i) => (c, i)).First(x => x.c!["key"]!.GetValue<string>() != "MINION_DIVE_BOMB").i;
        view = Step(api, view, first);
        options = view["combat"]!["selection"]!["cards"]!.AsArray();
        int second = options.Select((c, i) => (c, i)).First(x => x.c!["key"]!.GetValue<string>() != "MINION_DIVE_BOMB").i;
        view = Step(api, view, second);
        Assert.Null(view["combat"]!["selection"]);
        Assert.Equal(before + 2, view["combat"]!["draw"]!.AsArray().Count(c => c!["key"]!.GetValue<string>() == "MINION_DIVE_BOMB"));
        Assert.Equal(energy - cost, view["combat"]!["energy"]!.GetValue<int>());
    }

    [Fact]
    public void FirstCampaignPrefix408OffersOnlyTheCourierPotion()
    {
        var view = Api(new RunApi(), "run", Saved("first-final.json", 408));
        Assert.Equal("RelicReward", view["phase"]!.GetValue<string>());
        Assert.Equal(61, view["rewards"]!["potion"]!.GetValue<int>());
        Assert.False(view["rewards"]!["card"]!.GetValue<bool>());
        Assert.All(view["rewards"]!["cards"]!.AsArray(), c => Assert.Null(c));
        Assert.Equal(new[] { 0, 3 }, view["actions"]!.AsArray().Select(x => x!.GetValue<int>()));
    }

    static RunEngine Rewards()
    {
        var engine = new RunEngine(); engine.Reset("PT12REWARDS");
        engine.State.NeowAwaitingProceed = false;
        engine.State.CurrentNodeType = RunConstants.NodeNormal;
        engine.State.Phase = RunPhase.RelicReward;
        engine.State.RewardGold = 10;
        engine.State.RewardCards = [13, 20, 50];
        engine.State.RewardUpgraded = [false, true, false];
        engine.State.RewardCardPending = true;
        return engine;
    }
    static void Act(RunEngine engine, int action) => Assert.Equal(0, engine.Step(action, -1, out _, out _, out _));

    [Theory]
    [InlineData(RunConstants.EventPotionCourier, 1)]
    [InlineData(RunConstants.EventLostWisp, 1)]
    [InlineData(RunConstants.EventPunchOff, 0)]
    [InlineData(RunConstants.EventBrainLeech, 1)]
    public void AbandonedCombatCardsCannotReappearInPotionGoldRelicOrCardEvents(int eventId, int choice)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 8));
        var engine = Rewards(); int gold = engine.State.Gold;
        Act(engine, RunConstants.RewardSkipAction);
        Assert.False(engine.State.RewardCardPending);
        Assert.All(engine.State.RewardCards, id => Assert.Equal(0, id));
        engine.State.Phase = RunPhase.Event; engine.State.EventId = eventId;
        Act(engine, choice);
        if (eventId == RunConstants.EventPotionCourier) Assert.NotEqual(0, engine.State.RewardPotion);
        else if (eventId == RunConstants.EventLostWisp) Assert.True(engine.State.Gold > gold);
        else if (eventId == RunConstants.EventPunchOff) Assert.NotEqual(0, engine.State.RelicReward);
        else Assert.True(engine.State.RewardCardPending);
        if (eventId != RunConstants.EventBrainLeech) Assert.False(engine.State.RewardCardPending);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void ClaimingOrSkippingTheCardOfferKeepsTheNormalRewardFlow(bool skip)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 8));
        var engine = Rewards(); int size = engine.State.Deck.Count, gold = engine.State.Gold;
        Act(engine, 0); Assert.Equal(gold + 10, engine.State.Gold);
        Act(engine, 0); Assert.Equal(RunPhase.CardReward, engine.State.Phase);
        Act(engine, skip ? RunConstants.RewardSkipAction : 1);
        Assert.Equal(size + (skip ? 0 : 1), engine.State.Deck.Count);
        if (!skip) Assert.Contains(new CardInstance(20, true), engine.State.Deck);
        Assert.Equal(RunPhase.RelicReward, engine.State.Phase);
        Act(engine, RunConstants.RewardSkipAction);
        Assert.Equal(RunPhase.Map, engine.State.Phase);
    }
}
