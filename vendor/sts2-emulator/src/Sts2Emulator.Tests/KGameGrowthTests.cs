using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameGrowthTests
{
    const int Genetic = 216;
    const string Seed = "BR8000022";
    const string Rules = "kgame-wuxia-0.107.1-r13";

    // T12. These are the actual 89 actions from the r12 audit. The two casts are
    // actions 76 and 89. Replaying from actions also checks a clean process's view
    // of the deck without relying on external fixtures or hydrated combat objects.
    static readonly Move[] Route =
    [
        new(0), new(0), new(1), new(4), new(2), new(2), new(2), new(0), new(0), new(1), new(2), new(4),
        new(0, 1), new(0), new(2), new(0, 0), new(0), new(0), new(2), new(3), new(3), new(0), new(0), new(3),
        new(1), new(0), new(1), new(0), new(1), new(0), new(2), new(2), new(0), new(0), new(0), new(3, 0),
        new(2, 0), new(0, 0), new(1), new(1, 1), new(3, 1), new(1), new(2), new(0), new(0), new(0), new(1), new(3),
        new(0), new(2), new(5), new(0), new(2, 0), new(8), new(3), new(7), new(0, 0), new(1), new(3), new(1, 0),
        new(0), new(0), new(0), new(2), new(3), new(0), new(1, 0), new(3, 0), new(0), new(2), new(1), new(4, 0),
        new(3, 0), new(0, 0), new(2), new(1), new(3, 0), new(4), new(3, 0), new(0), new(2, 0), new(3), new(0), new(0),
        new(0), new(3), new(3), new(0), new(2)
    ];

    static int Block(JsonElement card) => card.GetProperty("block").GetInt32();

    static JsonElement OnlyGenetic(JsonElement pile) =>
        Assert.Single(pile.EnumerateArray().Where(c => c.GetProperty("id").GetInt32() == Genetic));

    static JsonElement Post(RunApi api, string path, object body)
    {
        var reply = api.Handle("POST", path, JsonSerializer.Serialize(body, RunApi.Json));
        Assert.True(reply.Status == 200, reply.Json);
        return JsonSerializer.Deserialize<JsonElement>(reply.Json, RunApi.Json);
    }

    [Theory]
    [InlineData(12)]
    [InlineData(13)]
    public void RealRewardAndTwoFightsAgreeWithAnIndependentSaveReplay(int revision)
    {
        string rules = $"kgame-wuxia-0.107.1-r{revision}";
        bool grows = revision >= 13;
        JsonElement Restore(RunApi api, int length) =>
            Post(api, "run", new StartRequest("defect", Seed, Route[..length], rules));

        var api = new RunApi();
        var view = Restore(api, 63);
        var option = view.GetProperty("rewards").GetProperty("cards")[2];
        Assert.Equal(Genetic, option.GetProperty("id").GetInt32());
        if (grows) Assert.Equal(1, Block(option));

        for (int n = 63; n < Route.Length; n++)
        {
            var move = Route[n];
            bool cast = n is 75 or 88;
            int expected = n == 88 && grows ? 4 : 1;
            int prior = 0;
            if (cast)
            {
                var combat = view.GetProperty("combat");
                var shown = combat.GetProperty("hand")[move.Action];
                Assert.Equal(Genetic, shown.GetProperty("id").GetInt32());
                Assert.False(shown.GetProperty("upgraded").GetBoolean());
                if (grows) Assert.Equal(expected, Block(shown));
                prior = Block(combat);
            }

            var id = view.GetProperty("id").GetString()!;
            view = Post(api, "step", new StepRequest(id, n, move.Action, move.Target));
            if (n == 63 && grows) Assert.Equal(1, Block(OnlyGenetic(view.GetProperty("deck"))));
            if (!cast) continue;
            var after = view.GetProperty("combat");
            Assert.Equal(expected, Block(after) - prior);
            var exhausted = OnlyGenetic(after.GetProperty("exhaust"));
            var owned = OnlyGenetic(view.GetProperty("deck"));
            if (grows)
            {
                Assert.Equal(expected + 3, Block(exhausted));
                Assert.Equal(expected + 3, Block(owned));
            }

            var restored = Restore(new RunApi(), n + 1);
            Assert.Equal(n + 1, restored.GetProperty("revision").GetInt32());
            Assert.Equal(rules, restored.GetProperty("rules").GetString());
            Assert.Equal(Block(after), Block(restored.GetProperty("combat")));
            Assert.Equal(owned.GetRawText(), OnlyGenetic(restored.GetProperty("deck")).GetRawText());
            Assert.Equal(exhausted.GetRawText(),
                OnlyGenetic(restored.GetProperty("combat").GetProperty("exhaust")).GetRawText());
        }
    }

    static void Step(RunEngine engine, int action) =>
        Assert.Equal(0, engine.Step(action, -1, out _, out _, out _));

    static RunEngine Start(params int[] ids)
    {
        var engine = new RunEngine();
        engine.Reset(Seed);
        var s = engine.State;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeNormal;
        s.NeowAwaitingProceed = false;
        Assert.Equal(0, engine.StartCombat(ids, (int)CombatFactory.ActOneEncounter.Cultists,
            [], 80, 80, [], 99));
        var c = Assert.IsType<CombatState>(s.ActiveCombat);
        c.PlayerBuffs.Clear();
        c.PlayerBlock = 0;
        c.Energy = 20;
        Assert.Equal(ids.Length, c.Hand.Count);
        return engine;
    }

    [Fact]
    public void ShuffledTwinsAndARepeatedSkillUseTheirOwnSlots()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var engine = Start(Genetic, IC.DefendIronclad, Genetic);
        var s = engine.State;
        var c = s.ActiveCombat!;
        BuffSystem.Apply(c.PlayerBuffs, BuffId.Burst, 1);
        Step(engine, c.Hand.FindIndex(x => x.DeckOrigin == 2));
        Assert.Equal(5, c.PlayerBlock); // 1 + 4
        Assert.Equal(new[] { 0, 0, 6 }, s.Deck.Select(x => x.BonusBlock));
        Assert.Equal(6, Assert.Single(c.ExhaustPile).BonusBlock);
        Step(engine, c.Hand.FindIndex(x => x.DeckOrigin == 0));
        Assert.Equal(6, c.PlayerBlock);
        Assert.Equal(new[] { 3, 0, 6 }, s.Deck.Select(x => x.BonusBlock));
        engine.SyncAfterCombatForTest();
        engine.SyncAfterCombatForTest();
        Assert.Equal(new[] { 3, 0, 6 }, s.Deck.Select(x => x.BonusBlock));
        Assert.All(s.Deck, x => Assert.Equal(-1, x.DeckOrigin));
    }

    [Fact]
    public void BurningSticksReturnsAGrownCloneWithoutTheDeckSlot()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var engine = Start(Genetic);
        var s = engine.State;
        var c = s.ActiveCombat!;
        c.Relics.Add(new(RelicEffects.BurningSticks));
        Step(engine, 0);
        var copy = Assert.Single(c.Hand);
        Assert.Equal(0, Assert.Single(c.ExhaustPile).DeckOrigin);
        Assert.Equal(-1, copy.DeckOrigin);
        Assert.Equal(3, copy.BonusBlock);
        Step(engine, 0);
        Assert.Equal(5, c.PlayerBlock);
        Assert.Equal(new[] { 3, 6 }, c.ExhaustPile.Select(x => x.BonusBlock));
        engine.SyncAfterCombatForTest();
        Assert.Equal(3, Assert.Single(s.Deck).BonusBlock);
    }

    [Fact]
    public void MovingTheOriginalOutOfExhaustRetainsItsIdentity()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var engine = Start(Genetic);
        var c = engine.State.ActiveCombat!;
        Step(engine, 0);
        c.Hand.Add(Assert.Single(c.ExhaustPile));
        c.ExhaustPile.Clear();
        Step(engine, 0);
        Assert.Equal(5, c.PlayerBlock);
        Assert.Equal(6, Assert.Single(engine.State.Deck).BonusBlock);
    }

    [Fact]
    public void AutomaticReplayAndAnEngineCloneSettleOnceEach()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var engine = Start(-Genetic);
        var c = engine.State.ActiveCombat!;
        c.AutoPlayQueue.Add(Assert.Single(c.Hand) with { ReplayCount = 1 });
        c.Hand.Clear();
        CombatEngine.ResolvePrePlayPhase(c, new Random(2));
        Assert.Equal(6, c.PlayerBlock); // 1 + 5
        Assert.Equal(8, Assert.Single(c.ExhaustPile).BonusBlock);
        var branch = engine.Clone();
        branch.SyncAfterCombatForTest();
        engine.SyncAfterCombatForTest();
        engine.SyncAfterCombatForTest();
        Assert.Equal(8, Assert.Single(branch.State.Deck).BonusBlock);
        Assert.Equal(8, Assert.Single(engine.State.Deck).BonusBlock);
    }

    [Fact]
    public void QueuedClonesInheritCurrentBlockButDoNotOwnTheOriginal()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var engine = Start(Genetic);
        var c = engine.State.ActiveCombat!;
        Step(engine, 0);
        CardEffects.QueueHandCardCopies(c, Assert.Single(c.ExhaustPile), 2);
        Assert.Equal(2, c.CopiesToHandBeforeDraw.Count);
        Assert.All(c.CopiesToHandBeforeDraw, x =>
        {
            Assert.Equal(-1, x.DeckOrigin);
            Assert.Equal(3, x.BonusBlock);
        });
        c.Hand.AddRange(c.CopiesToHandBeforeDraw);
        c.CopiesToHandBeforeDraw.Clear();
        Step(engine, 0);
        Step(engine, 0);
        Assert.Equal(9, c.PlayerBlock); // 1 + 4 + 4
        Assert.Equal(3, Assert.Single(engine.State.Deck).BonusBlock);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(1)]
    [InlineData(99)]
    public void MissingWrongAndOutOfRangeOriginsNeverWriteToALookalike(int origin)
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var engine = Start(Genetic, IC.DefendIronclad);
        var c = engine.State.ActiveCombat!;
        c.Hand.Add(new(Genetic, false, DeckOrigin: origin));
        Step(engine, c.Hand.Count - 1);
        Assert.Equal(1, c.PlayerBlock);
        Assert.Equal(3, Assert.Single(c.ExhaustPile).BonusBlock);
        engine.SyncAfterCombatForTest();
        Assert.All(engine.State.Deck, card => Assert.Equal(0, card.BonusBlock));
    }

    [Fact]
    public void CombatUpgradeUsesTheLargerIncrementButOnlyGrowthPersists()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var engine = Start(Genetic);
        var c = engine.State.ActiveCombat!;
        c.Hand.Insert(0, new(IC.Armaments, true));
        Step(engine, 0);
        var upgraded = Assert.Single(c.Hand);
        Assert.True(upgraded.Upgraded);
        Assert.Equal(0, upgraded.DeckOrigin);
        int prior = c.PlayerBlock;
        Step(engine, 0);
        Assert.Equal(prior + 1, c.PlayerBlock);
        var owned = Assert.Single(engine.State.Deck);
        Assert.False(owned.Upgraded);
        Assert.Equal(4, owned.BonusBlock);
    }

    [Fact]
    public void ADeckDuplicateAndPermanentUpgradeKeepPastGrowthThenGrowIndependently()
    {
        using var scope = RunProfile.Use(RunProfile.For("defect", 13));
        var prior = Start(Genetic);
        Step(prior, 0);
        prior.SyncAfterCombatForTest();
        var grown = Assert.Single(prior.State.Deck);
        Assert.Equal(3, grown.BonusBlock);

        // The direct StartCombat fixture accepts only card IDs. Enter through the map
        // so the actual deck instances, including their earned bonuses, are shuffled.
        var session = new Session("defect", Seed, Rules);
        session.Engine.Reset(Seed);
        var s = session.Engine.State;
        foreach (var move in Route.Take(6))
        {
            if (s.Phase == RunPhase.Map) break;
            session.Apply(move.Action, move.Target);
        }
        Assert.Equal(RunPhase.Map, s.Phase);
        s.Deck = [grown];
        s.Relics.Clear();
        foreach (var operation in new[] { DeckSelection.Duplicate, DeckSelection.Upgrade })
        {
            Assert.True(RunNonCombatEffects.BeginDeckSelection(s, operation, 0));
            Assert.True(RunNonCombatEffects.ApplyDeckSelection(s, 0));
            RunNonCombatEffects.ClearDeckSelection(s);
        }
        Assert.Equal(new[] { true, false }, s.Deck.Select(x => x.Upgraded));
        Assert.Equal(new[] { 3, 3 }, s.Deck.Select(x => x.BonusBlock));
        s.Phase = RunPhase.Map;
        Step(session.Engine, Array.IndexOf(s.MapNodeTypes, RunConstants.NodeNormal));
        var c = Assert.IsType<CombatState>(s.ActiveCombat);
        c.PlayerBuffs.Clear();
        c.Energy = 20;
        int before = c.PlayerBlock;
        Step(session.Engine, c.Hand.FindIndex(x => x.DeckOrigin == 0));
        Assert.Equal(before + 4, c.PlayerBlock);
        Assert.Equal(new[] { 7, 3 }, s.Deck.Select(x => x.BonusBlock));
        Step(session.Engine, c.Hand.FindIndex(x => x.DeckOrigin == 1));
        Assert.Equal(before + 8, c.PlayerBlock);
        Assert.Equal(new[] { 7, 6 }, s.Deck.Select(x => x.BonusBlock));
    }
}

