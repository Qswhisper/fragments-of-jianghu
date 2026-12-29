namespace Sts2Emulator.Core.Run;

/// <summary>Unblockable HP costs away from combat. Explicit losses of the run
/// (the Trial verdict and an unaffordable Tablet) never use this path.</summary>
public static class EventHealth
{
    public readonly record struct Consequence(int Loss, int Remaining, int Tail, int PotionSlot);
    private static readonly int Fairy = RunNonCombatEffects.NamedPotion("FairyInABottle");

    // The battle hooks spend the Tail first, then an automatic potion. Neither
    // the forecast nor inspecting an option is allowed to consume either.
    private static Consequence Quote(RunState state, int loss, int maxGain = 0)
    {
        int remaining = Math.Max(0, state.PlayerHp + maxGain - loss);
        if (!WuxiaRules.Revision14 || remaining > 0 || loss <= 0 || state.PlayerHp <= 0)
            return new(loss, remaining, 0, -1);

        int cap = state.PlayerMaxHp + maxGain;
        int tail = RunConstants.RelicLizardTail;
        if (!state.UsedUpRelics.Contains(tail)
            && state.Relics.Any(r => r.DefId == tail && r.Counter == 0))
            return new(loss, Math.Max(1, cap / 2), tail, -1);

        int slot = Array.IndexOf(state.PotionSlots, Fairy, 0, state.UsablePotionSlotCount);
        return slot >= 0
            ? new(loss, Math.Max(1, (int)(cap * 0.3m)), 0, slot)
            : new(loss, 0, 0, -1);
    }

    public static Consequence? Pending(RunState state) =>
        state.Phase == RunPhase.TransformSelect && state.PendingSelectionFollowUpHpLoss > 0
            ? Quote(state, state.PendingSelectionFollowUpHpLoss) : null;

    public static void Lose(RunState state, int loss)
    {
        var outcome = Quote(state, loss);
        if (outcome.Tail != 0)
        {
            int index = state.Relics.FindIndex(r => r.DefId == outcome.Tail && r.Counter == 0);
            state.Relics[index] = state.Relics[index] with { Counter = 1 };
            state.UsedUpRelics.Add(outcome.Tail);
        }
        else if (outcome.PotionSlot >= 0)
            state.PotionSlots[outcome.PotionSlot] = 0;
        state.PlayerHp = outcome.Remaining;
    }

    public static Consequence? Preview(RunState state, int action)
    {
        if (state.Phase != RunPhase.Event) return null;
        int page = state.EventPage;
        int cost = (state.EventId, page, action) switch
        {
            (RunConstants.EventSlipperyBridge, _, 1) => RunNonCombatEffects.SlipperyBridgeHpLoss(state),
            (RunConstants.EventAbyssalBaths, _, 0) => RunNonCombatEffects.AbyssalBathsDamage(state),
            (RunConstants.EventColossalFlower, >= 0 and < 3, 1) => RunConstants.ColossalFlowerDigDamage[page],
            (RunConstants.EventRoundTeaParty, 1, 0) => 11,
            (RunConstants.EventThisOrThat, 0, 0) => 6,
            (RunConstants.EventJungleMazeAdventure, 0, 0) => 18,
            (RunConstants.EventBrainLeech, 0, 1) => 5,
            (RunConstants.EventDollRoom, 0, 1) => 5,
            (RunConstants.EventDollRoom, 0, 2) => 15,
            (RunConstants.EventHungryForMushrooms, 0, 1) => 15,
            (RunConstants.EventDenseVegetation, 0, 0) => 8,
            (RunConstants.EventStoneOfAllTime, 0, 1) => 6,
            (RunConstants.EventRoomFullOfCheese, 0, 1) => 14,
            (RunConstants.EventTrashHeap, 0, 0) => 8,
            (RunConstants.EventSunkenStatue, 0, 1) => 7,
            (RunConstants.EventSpiritGrafter, 0, 1) => 10,
            (RunConstants.EventTheLegendsWereTrue, 0, 1) => 8,
            (RunConstants.EventWhisperingHollow, 0, 1) => 9,
            _ => 0,
        };
        if (cost == 0) return null;
        return Quote(state, cost, state.EventId == RunConstants.EventAbyssalBaths ? 2 : 0);
    }
}

