using Sts2Emulator.Core;

namespace KGame.Runtime;

/// <summary>Project the existing move on an isolated combat, including isolated RNG streams.</summary>
internal static class IntentView
{
    internal sealed record Effect(string Kind, string Id, int Amount, string Target, int? EnemyIndex = null, string? Pile = null);

    internal static (Effect[] Primary, Effect[] Secondary) Effects(CombatState state, int index, CountingRandom? rng)
    {
        var source = state.Enemies[index];
        if (source.Hp <= 0 || BuffSystem.Get(source.Buffs, BuffId.Stunned) > 0
            || BuffSystem.Get(source.Buffs, BuffId.Reviving) > 0) return ([], []);
        var projected = state.Clone();
        // Retain the original clone instances before ExecuteIntent can insert/remove enemies.
        var originals = projected.Enemies.ToArray();
        var observer = CombatEngine.ReferenceObserver;
        try
        {
            // Preview must never enter Session's animation observer or consume live RNG.
            CombatEngine.ReferenceObserver = null;
            EnemyAI.ExecuteIntent(projected.Enemies[index], projected, rng?.Clone() ?? new CountingRandom(0));
        }
        finally { CombatEngine.ReferenceObserver = observer; }
        var effects = new List<Effect>();
        void Powers(List<BuffState> before, List<BuffState> after, string target, int? enemyIndex)
        {
            foreach (var power in after)
            {
                int amount = power.Magnitude - BuffSystem.Get(before, power.Id);
                if (amount > 0 || amount < 0 && BuffSystem.AllowsNegative(power.Id))
                    effects.Add(new("status", power.Id.ToString(), amount, target, enemyIndex));
            }
        }
        Powers(state.PlayerBuffs, projected.PlayerBuffs, "player", null);
        for (int i = 0; i < originals.Length; i++)
            if (projected.Enemies.Contains(originals[i]))
                Powers(state.Enemies[i].Buffs, originals[i].Buffs, "enemy", i);
        foreach (var group in projected.Enemies.Where(e => !originals.Contains(e)).GroupBy(e => e.DefId))
            effects.Add(new("summon", group.Key.ToString(), group.Count(), "enemy"));
        void Cards(List<CardInstance> before, List<CardInstance> after, string pile)
        {
            foreach (var group in after.GroupBy(c => c.DefId))
            {
                int amount = group.Count() - before.Count(c => c.DefId == group.Key);
                if (amount > 0) effects.Add(new("card", Sts2Emulator.GeneratedData.Cards.Get(group.Key).Entry, amount, "player", null, pile));
            }
        }
        Cards(state.Hand, projected.Hand, "hand");
        Cards(state.DrawPile, projected.DrawPile, "draw");
        Cards(state.DiscardPile, projected.DiscardPile, "discard");
        Cards(state.ExhaustPile, projected.ExhaustPile, "exhaust");
        bool Secondary(Effect effect)
        {
            if (source.SecondaryIntent is not {} secondary) return false;
            var type = effect.Kind == "card" || effect.Target == "player" ? IntentType.Debuff : IntentType.Buff;
            return secondary.Type == type && source.CurrentIntent.Type != type;
        }
        return (effects.Where(e => !Secondary(e)).ToArray(), effects.Where(Secondary).ToArray());
    }
}
