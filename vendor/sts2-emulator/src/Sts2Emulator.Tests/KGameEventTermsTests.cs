using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Rng;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;

namespace Sts2Emulator.Tests;

/// <summary>
/// Pin the room and inventory only. Use the same views, action masks, moves
/// and replay as the client. These checks cover facts available to the UI.
/// </summary>
public sealed class KGameEventTermsTests
{
    private const int Glass = RunConstants.EventReflections;
    private const int Stone = RunConstants.EventStoneOfAllTime;
    private const string StoneEntry = "STONE_OF_ALL_TIME";
    private const int Curse = RunConstants.CardBadLuck;
    private const int Bomb = 21;   // ExplosiveAmpoule, T18's first item
    private const int Attack = 2;  // AttackPotion, T18's second item
    private const int Blood = 6;   // BloodPotion
    private const int Juice = 28;  // FruitJuice

    private static Session At(int room, string seed = "BR8000047", params int[] belt)
    {
        string rules = $"kgame-wuxia-0.107.1-r{RunProfile.Current.AdaptationRevision}";
        var game = new Session(room == Glass ? "ironclad" : "defect", seed, rules);
        var engine = game.Engine;
        engine.Reset(seed);
        Assert.True(engine.EnterNextAct());
        if (room == Glass)
            Assert.True(engine.EnterNextAct());
        var state = engine.State;
        state.PlayerHp = room == Glass ? 40 : 74;
        state.PlayerMaxHp = room == Glass ? 80 : 86;
        if (belt.Length > state.MaxPotionSlots)
            state.GainPotionSlots(belt.Length - state.MaxPotionSlots);
        belt.CopyTo(state.PotionSlots, 0);
        RunNonCombatEffects.BeginEvent(state, room);
        return game;
    }

    private static JsonElement View(Session game) =>
        JsonSerializer.SerializeToElement(game.View(), RunApi.Json);

    // Captures every non-event stream's seed and draw count.
    private static string Streams(RunState state) =>
        JsonSerializer.Serialize(new { state.Rng, state.PlayerRng }, RunApi.Json);

    private static JsonElement Inspect(Session game, string entry)
    {
        var state = game.Engine.State;
        string streams = Streams(state);
        var before = View(game);
        Assert.Equal(entry, before.GetProperty("eventInfo").GetProperty("key").GetString());
        Assert.Equal(before.GetRawText(), View(game).GetRawText());
        Assert.Equal(streams, Streams(state));
        Assert.Null(state.EventRngStream);
        return before;
    }

    private static Session ReplayResult(Session original, Session fresh)
    {
        static JsonObject Snapshot(Session game)
        {
            var node = JsonSerializer.SerializeToNode(game.View(), RunApi.Json)!.AsObject();
            node.Remove("id");
            return node;
        }
        foreach (var move in original.Actions)
            fresh.Apply(move.Action, move.Target);
        Assert.Equal(RunConstants.EventResultPending, fresh.Engine.State.EventId);
        Assert.True(JsonNode.DeepEquals(Snapshot(original), Snapshot(fresh)));
        Assert.Equal(Streams(original.Engine.State), Streams(fresh.Engine.State));
        Assert.Equal(original.Engine.State.EventRngStream?.CallCount,
                     fresh.Engine.State.EventRngStream?.CallCount);
        return fresh;
    }

    [Theory]
    [InlineData(12)]
    [InlineData(13)]
    public void E02_ShatterCopiesTheEntireDeckInOrderThenAddsOneEternalCurse(int revision)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", revision));
        static Session Room()
        {
            var game = At(Glass);
            var deck = game.Engine.State.Deck;
            deck[0] = deck[0] with { Upgraded = true, Enchantment = Enchantment.Vigorous, EnchantAmount = 8 };
            return game;
        }

        var game = Room();
        var state = game.Engine.State;
        var original = state.Deck.ToArray();
        var before = Inspect(game, "REFLECTIONS");
        Assert.Equal(10, before.GetProperty("deck").GetArrayLength());
        string streams = Streams(state);
        game.Apply(1, -1);
        Assert.Equal(original.Concat(original).Append(new CardInstance(Curse, false)), state.Deck);
        var shown = View(game).GetProperty("deck");
        Assert.Equal(21, shown.GetArrayLength());
        Assert.Equal("BAD_LUCK", shown[20].GetProperty("key").GetString());
        Assert.True(shown[20].GetProperty("eternal").GetBoolean());
        Assert.Equal(40, state.PlayerHp);
        Assert.Equal(streams, Streams(state));
        Assert.Null(state.EventRngStream);
        var resumed = ReplayResult(game, Room());
        resumed.Apply(RunConstants.EventSkipAction, -1);
        Assert.Equal(RunPhase.Map, resumed.Engine.State.Phase);
        Assert.Equal(state.Deck, resumed.Engine.State.Deck);
    }

    [Theory]
    [InlineData(false, 1)]
    [InlineData(true, 2)]
    public void E02_OnlyTheAddedCursesTriggerAcquisitionRelics(bool bell, int added)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = At(Glass);
        var state = game.Engine.State;
        state.Deck.Add(new CardInstance(Curse, false)); // A curse already in the deck is copied too.
        if (bell) state.Relics.Add(new RelicInstance(RelicEffects.BingBong));
        state.Relics.Add(new RelicInstance(RelicEffects.DarkstonePeriapt));
        state.Relics.Add(new RelicInstance(RelicEffects.LuckyFysh));
        state.Relics.Add(new RelicInstance(RelicEffects.BookOfFiveRings, 3));
        var original = state.Deck.ToArray();
        int gold = state.Gold;
        var before = Inspect(game, "REFLECTIONS");
        int count = before.GetProperty("deck").GetArrayLength();
        var offer = before.GetProperty("eventInfo").GetProperty("shatter");
        Assert.Equal(count, offer.GetProperty("copies").GetInt32());
        Assert.Equal(added, offer.GetProperty("curses").GetInt32());
        game.Apply(1, -1);
        var settled = View(game).GetProperty("eventInfo").GetProperty("settlement");
        Assert.Equal(added, settled.GetProperty("curses").GetInt32());
        Assert.Equal(count, settled.GetProperty("copies").GetInt32());
        Assert.Equal(15 * added, settled.GetProperty("gains").GetProperty("gold").GetInt32());
        Assert.Equal(2 * count + added, state.Deck.Count);
        Assert.Equal(original.Concat(original), state.Deck.Take(2 * count));
        Assert.All(state.Deck.Skip(2 * count), card => Assert.Equal(Curse, card.DefId));
        Assert.Equal(80 + 6 * added, state.PlayerMaxHp);
        Assert.Equal(40 + 6 * added + (bell ? 20 : 0), state.PlayerHp);
        Assert.Equal(gold + 15 * added, state.Gold);
        Assert.Equal((3 + added) % 5, state.Relics.Single(r => r.DefId == RelicEffects.BookOfFiveRings).Counter);
        Assert.Null(state.EventRngStream);
    }

    [Theory]
    [InlineData(false, 0)]
    [InlineData(true, 13)]
    public void E02_AddedCurseCostsThirteenOnlyIfInHandAtTurnEnd(bool inHand, int loss)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = At(Glass);
        game.Apply(1, -1);
        var curse = game.Engine.State.Deck[^1];
        var definition = Cards.Get(curse.DefId);
        Assert.True(definition.Unplayable && definition.Eternal && definition.TurnEndInHand);
        var fight = Fight.Hand(curse).Enemy();
        if (!inHand)
        {
            fight.State.Hand.Clear();
            fight.State.DrawPile.Insert(0, curse);
        }
        fight.State.PlayerHp = fight.State.PlayerMaxHp = 80;
        fight.State.PlayerBlock = 50;
        fight.EndTurn();
        Assert.Equal(80 - loss, fight.State.PlayerHp);
    }

    [Fact]
    public void E02_InspectingShatterDoesNotRollTheOtherOption()
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 13));
        var game = At(Glass);
        var state = game.Engine.State;
        Inspect(game, "REFLECTIONS");
        game.Apply(0, -1);
        Assert.Equal(10, state.Deck.Count);
        Assert.Equal(4, state.Deck.Count(c => c.Upgraded));
        Assert.Equal("REFLECTIONS", state.EventRngName);
        Assert.Equal(4, state.EventRngStream?.CallCount);
        ReplayResult(game, At(Glass));
    }

    // Generate only a named event stream, not whole runs or maps, to exercise
    // each possible non-empty slot without pinning a particular random seed.
    private static string SeedFor(int count, int ordinal) =>
        Enumerable.Range(0, 128).Select(i => $"E03SLOT{i}").First(seed =>
            new GameRng(new RunRngSet(seed).Seed, StoneEntry).NextInt(count) == ordinal);

    private static void CheckLift(Session game, Session fresh, int removed, bool random)
    {
        var state = game.Engine.State;
        var before = Inspect(game, StoneEntry);
        var expected = before.GetProperty("potions").EnumerateArray().Select(e => e.GetInt32()).ToArray();
        Assert.NotEqual(0, expected[removed]);
        var payment = expected[removed];
        Assert.Equal(random, before.GetProperty("eventInfo").GetProperty("stoneRandom").GetBoolean());
        Assert.False(before.GetProperty("eventInfo").TryGetProperty("settlement", out _));
        expected[removed] = 0;
        var deck = state.Deck.ToArray();
        string streams = Streams(state);
        int hp = state.PlayerHp, max = state.PlayerMaxHp, gold = state.Gold;
        game.Apply(0, -1);
        var settled = View(game).GetProperty("eventInfo").GetProperty("settlement");
        Assert.Equal(removed, settled.GetProperty("slot").GetInt32());
        Assert.Equal(payment, settled.GetProperty("potion").GetInt32());
        Assert.Equal(10, settled.GetProperty("gains").GetProperty("maxHp").GetInt32());
        Assert.Equal(hp + 10, state.PlayerHp);
        Assert.Equal(max + 10, state.PlayerMaxHp);
        Assert.Equal(gold, state.Gold);
        Assert.Equal(deck, state.Deck);
        Assert.Equal(expected, state.UsablePotionSlots());
        Assert.Equal(expected, View(game).GetProperty("potions").EnumerateArray().Select(e => e.GetInt32()));
        Assert.Equal(streams, Streams(state));
        if (random)
        {
            Assert.Equal(StoneEntry, state.EventRngName);
            Assert.Equal(1, state.EventRngStream?.CallCount);
        }
        else Assert.Null(state.EventRngStream);
        var restored = ReplayResult(game, fresh);
        restored.Apply(RunConstants.EventSkipAction, -1);
        Assert.Equal(RunPhase.Map, restored.Engine.State.Phase);
        Assert.Equal(expected, restored.Engine.State.UsablePotionSlots());
        Assert.Equal(hp + 10, restored.Engine.State.PlayerHp);
        Assert.Equal(max + 10, restored.Engine.State.PlayerMaxHp);
    }

    [Theory]
    [InlineData(0, new int[] { Bomb, Blood, Blood })]
    [InlineData(1, new int[] { Bomb, Blood, Blood })]
    [InlineData(2, new int[] { Bomb, Blood, Blood })]
    [InlineData(1, new int[] { 0, Bomb, Juice })]
    [InlineData(2, new int[] { 0, Bomb, Juice })]
    [InlineData(2, new int[] { Attack, 0, Bomb })]
    [InlineData(1, new int[] { 0, Juice, 0 })]
    [InlineData(0, new int[] { Blood, 0, 0 })]
    [InlineData(6, new int[] { 0, Blood, 0, Bomb, 0, 0, Juice })]
    public void E03_OneDrawAmongOccupiedSlotsEvenIfItemsRepeat(int slot, int[] belt)
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", 13));
        string seed = SeedFor(belt.Count(id => id != 0), belt.Take(slot).Count(id => id != 0));
        CheckLift(At(Stone, seed, belt), At(Stone, seed, belt), slot, true);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void E03_R12KeepsT18FirstOccupiedSlotWithoutConsumingADraw(bool firstEmpty)
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", 12));
        string seed = firstEmpty ? SeedFor(2, 1) : "BR8000047";
        int[] belt = firstEmpty ? [0, Bomb, Attack] : [Bomb, Attack, 0];
        CheckLift(At(Stone, seed, belt), At(Stone, seed, belt), firstEmpty ? 1 : 0, false);
    }

    [Theory]
    [InlineData(1000)]
    [InlineData(2000)]
    public void E03_LiftUsesInventoryAfterDiscardOrUseAtTheDecision(int action)
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", 13));
        string seed = SeedFor(2, 1);
        Session Room() => At(Stone, seed, Juice, Blood, Bomb);
        var game = Room();
        Inspect(game, StoneEntry);
        game.Apply(action, -1);
        Assert.Equal(action == 2000 ? 91 : 86, game.Engine.State.PlayerMaxHp);
        CheckLift(game, Room(), 2, true);
    }

    [Fact]
    public void E03_TheReceiptStaysWithTheActionAfterUsingOtherItems()
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", 13));
        Session Room() => At(Stone, SeedFor(3, 2), Juice, Blood, Bomb);
        var game = Room();
        game.Apply(0, -1);
        var paid = View(game).GetProperty("eventInfo").GetProperty("settlement").GetRawText();
        game.Apply(2000, -1);
        game.Apply(1001, -1);
        Assert.Equal(101, game.Engine.State.PlayerMaxHp);
        Assert.Equal(paid, View(ReplayResult(game, Room())).GetProperty("eventInfo").GetProperty("settlement").GetRawText());
        game.Apply(RunConstants.EventSkipAction, -1);
        Assert.False(View(game).GetProperty("eventInfo").TryGetProperty("settlement", out _));
    }

    [Fact]
    public void E03_LastItemDiscardLocksLiftWithoutAnyDrawOrPayment()
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", 13));
        var game = At(Stone, "EMPTY", 0, Bomb, 0);
        game.Apply(1001, -1);
        var state = game.Engine.State;
        var before = Inspect(game, StoneEntry);
        Assert.DoesNotContain(0, before.GetProperty("actions").EnumerateArray().Select(e => e.GetInt32()));
        string streams = Streams(state);
        Assert.Throws<InvalidOperationException>(() => game.Apply(0, -1));
        Assert.Equal(-1, game.Engine.Step(0, -1, out _, out _, out _));
        Assert.Equal(before.GetRawText(), View(game).GetRawText());
        Assert.Equal(streams, Streams(state));
        Assert.Null(state.EventRngStream);
        Assert.Single(game.Actions);
    }

    [Theory]
    [InlineData(RunConstants.EventSkipAction)]
    [InlineData(1)]
    public void E03_LeaveOrPushDoesNotSacrificeAnItem(int action)
    {
        using var profile = RunProfile.Use(RunProfile.For("defect", 13));
        var game = At(Stone, "OTHER", Bomb, Attack, Blood);
        var state = game.Engine.State;
        var belt = state.PotionSlots.ToArray();
        Inspect(game, StoneEntry);
        game.Apply(action, -1);
        Assert.Equal(belt, state.PotionSlots);
        Assert.Equal(86, state.PlayerMaxHp);
        Assert.Equal(action == 1 ? 68 : 74, state.PlayerHp);
        Assert.Null(state.EventRngStream);
    }
}
