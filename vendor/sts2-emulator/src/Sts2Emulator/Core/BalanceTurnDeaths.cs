using Sts2Emulator.Core.Run;

namespace Sts2Emulator.Core;

public static partial class CombatEngine
{
    // Track turn-start deaths for the product; detailed observations remain laboratory-only.
    sealed class TurnDeathAudit(CombatState state)
    {
        internal readonly Dictionary<EnemyState, int> Hp = state.Enemies.ToDictionary(e => e, e => e.Hp);
        internal readonly Dictionary<EnemyState, string> Pending = [];
        internal readonly HashSet<EnemyState> Handled = [];
    }
    [ThreadStatic] static TurnDeathAudit? turnDeathAudit;
    static void BeginBalanceTurnDeaths(CombatState state)
    {
        turnDeathAudit = BalanceSimulationProfile.BroadTurnDeaths || BalanceSimulationProfile.AuditTurnDeaths && BalanceSimulationProfile.DeathObserver is not null
            ? new(state) : null;
    }
    internal static void ObserveBalanceTurnDeaths(CombatState state, string source)
    {
        if (turnDeathAudit is not {} audit) return;
        foreach (var e in state.Enemies)
        {
            if (audit.Hp.GetValueOrDefault(e) > 0 && e.Hp <= 0 && !audit.Handled.Contains(e)) audit.Pending.TryAdd(e, source);
            audit.Hp[e] = e.Hp;
        }
    }
    internal static void BalanceOpeningTurnStart(CombatState state, Random rng)
    {
        BeginBalanceTurnDeaths(state);
        Effects.RelicEffects.ApplyStartOfPlayerTurn(state, rng);
        FinishBalanceTurnDeaths(state, rng);
    }
    static void FinishBalanceTurnDeaths(CombatState state, Random rng)
    {
        if (turnDeathAudit is not {} audit) return;
        ObserveBalanceTurnDeaths(state, "turn-start:other");
        var pending = audit.Pending.Where(p => state.Enemies.Contains(p.Key) && p.Key.Hp <= 0 && !audit.Handled.Contains(p.Key)).ToArray();
        bool apply = BalanceSimulationProfile.BroadTurnDeaths;
        var before = pending.Select(p => new { Enemy = p.Key, p.Value,
            Buffs = p.Key.Buffs.ToArray(), state.Energy, Hand = state.Hand.Count, Roster = state.Enemies.Count,
            Gold = state.StolenBackGold, Cards = state.StolenBackCards.Count }).ToArray();
        if (apply && pending.Length > 0)
        {
            var hp = state.Enemies.Select(e => pending.Any(p => ReferenceEquals(p.Key, e)) ? 1 : e.Hp).ToArray();
            HandleEnemyDeaths(state, hp, rng);
        }
        foreach (var b in before)
        {
            var effects = new List<string>();
            if (apply)
            {
                if (b.Enemy.Hp > 0 || BuffSystem.Get(b.Enemy.Buffs, BuffId.Reviving) > 0 || BuffSystem.Get(b.Enemy.Buffs, BuffId.Reattach) > 0) effects.Add("revive-or-reattach");
                if (state.Enemies.Count > b.Roster) effects.Add("summon-or-split");
                if (state.Energy != b.Energy || state.Hand.Count != b.Hand) effects.Add("death-trigger:energy-or-draw");
                if (state.StolenBackGold != b.Gold || state.StolenBackCards.Count != b.Cards) effects.Add("reward:stolen-goods");
                if (NoPrimaryEnemyLeft(state)) effects.Add("combat-end-and-ordinary-reward");
                if (!state.Enemies.Contains(b.Enemy)) effects.Add("remove-corpse");
                if (effects.Count == 0) effects.Add("death-hooks-no-extra-state-change");
            }
            if (BalanceSimulationProfile.AuditTurnDeaths)
                BalanceSimulationProfile.DeathObserver?.Invoke(new(state.EncounterId, state.Turn + 1, b.Enemy.DefId, b.Value, apply, effects.ToArray()));
        }
        turnDeathAudit = null;
    }
}
