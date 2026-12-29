using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;

// Laboratory only. The two policy changes can be measured independently on
// the same game rules. Retain historical behavior for r8/r9 reproduction.
internal static class BalanceStrategy
{
    [ThreadStatic] private static string? selected;
    internal static string Current => selected ?? (WuxiaRules.Revision14 ? "both" : "legacy");
    internal static bool FixRemoval => Current is "remove" or "both";
    internal static bool FixIncoming => Current is "damage" or "both";

    internal static IDisposable Use(string strategy) => new Scope(strategy);
    private sealed class Scope : IDisposable
    {
        private readonly string? previous = selected;
        internal Scope(string strategy)
        {
            if (strategy is not ("legacy" or "remove" or "damage" or "both"))
                throw new ArgumentException("Unknown simulation strategy " + strategy);
            selected = strategy;
        }
        public void Dispose() => selected = previous;
    }

    internal static double ShopRemovalScore(RunState s, bool ruler)
    {
        int count = 0;
        bool filter = FixRemoval;
        foreach (var card in s.Deck)
        {
            if (filter && !RunNonCombatEffects.Removable(card)) continue;
            if (Data.Cards.Get(card.DefId).Type == CardType.Curse) return ruler ? 1 : 3;
            count++;
        }
        if (filter && count == 0) return double.NegativeInfinity;
        return !ruler ? -.5 : count >= 12 ? .12 : -.1;
    }

    // AnnouncedDamage already includes Hits. Keep the old extra factor
    // explicitly opt-in for a paired measurement with identical shop behavior.
    internal static double Incoming(CombatState c)
    {
        bool once = FixIncoming;
        int total = 0;
        foreach (var e in c.Enemies)
        {
            if (e.Hp <= 0 || !(e.CurrentIntent.Type == IntentType.Attack || e.CurrentIntent.CarriesDamage)) continue;
            int announced = Math.Max(0, e.CurrentIntent.AnnouncedDamage(e.Buffs, c.PlayerBuffs));
            total += once ? announced : announced * e.CurrentIntent.Hits;
        }
        return total;
    }
}
