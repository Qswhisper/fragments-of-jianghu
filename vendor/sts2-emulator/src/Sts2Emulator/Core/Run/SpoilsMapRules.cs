using Sts2Emulator.Core.Rng;

namespace Sts2Emulator.Core.Run;

/// <summary>One next-act quest per map; an unvisited mark never migrates to a later act.</summary>
public readonly record struct SpoilsMapQuest(int ActIndex, int Col = -1, int Row = -1);

/// <summary>
/// r10 restoration of Spoils Map's printed next-act GoldVar(600).
/// Site selection is the task's fallback policy, not a claim of upstream RNG parity:
/// a seed-derived private stream, ordered ordinary sites after the first row, no duplicates.
/// </summary>
public static class SpoilsMapRules
{
    public static void AfterObtained(RunState state)
    {
        if (WuxiaRules.SpoilsRedemption && state.CurrentActIndex + 1 < state.Acts.Count)
            state.SpoilsMaps.Add(new(state.CurrentActIndex + 1));
    }

    public static void AfterMapGenerated(RunState state)
    {
        if (!WuxiaRules.SpoilsRedemption) return;
        var owed = state.SpoilsMaps.Select((quest, index) => (quest, index))
            .Where(q => q.quest.ActIndex == state.CurrentActIndex && q.quest.Row < 0).ToArray();
        if (owed.Length == 0) return;
        var candidates = state.MapNodes.Values.Where(n => n.Row > 1 &&
                n.NodeType is RunConstants.NodeNormal or RunConstants.NodeElite or
                    RunConstants.NodeRest or RunConstants.NodeShop or RunConstants.NodeRelic or RunConstants.NodeEvent)
            .Where(n => !state.SpoilsMaps.Any(q => q.ActIndex == state.CurrentActIndex
                && q.Row >= 0 && q.Col == n.Col && q.Row == n.Row))
            .OrderBy(n => n.Row).ThenBy(n => n.Col).ToList();
        var rng = new GameRng(state.Rng.Seed, $"spoils_map_act_{state.CurrentActIndex + 1}");
        foreach (var (_, index) in owed)
        {
            if (candidates.Count == 0) break;
            int choice = rng.NextInt(candidates.Count);
            var node = candidates[choice]; candidates.RemoveAt(choice);
            state.SpoilsMaps[index] = new(state.CurrentActIndex, node.Col, node.Row);
        }
    }

    private static IEnumerable<int> ActiveMarks(RunState state) => state.SpoilsMaps
        .Select((quest, index) => (quest, index))
        .Where(q => q.quest.ActIndex == state.CurrentActIndex && q.quest.Row >= 0)
        .Take(state.Deck.Count(c => c.DefId == RunConstants.SpoilsMapCard))
        .Select(q => q.index);

    public static bool IsMarked(RunState state, int col, int row) =>
        WuxiaRules.SpoilsRedemption && ActiveMarks(state).Any(i =>
            state.SpoilsMaps[i].Col == col && state.SpoilsMaps[i].Row == row);

    public static void AfterRoomEntered(RunState state)
    {
        if (!WuxiaRules.SpoilsRedemption) return;
        int quest = ActiveMarks(state).FirstOrDefault(i =>
            (state.SpoilsMaps[i].Col, state.SpoilsMaps[i].Row) == state.CurrentMapCoord, -1);
        if (quest < 0) return;
        int card = state.Deck.FindIndex(c => c.DefId == RunConstants.SpoilsMapCard);
        if (card < 0) return;
        // Consume the quest even if Ectoplasm prohibits the gold, just like GainGold's
        // ordinary callers. Do this before combat snapshots the deck and gold.
        state.SpoilsMaps.RemoveAt(quest);
        state.Deck.RemoveAt(card);
        RunNonCombatEffects.GainGold(state, 600);
    }
}
