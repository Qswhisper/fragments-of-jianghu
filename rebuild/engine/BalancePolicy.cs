using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Rng;
using Data = Sts2Emulator.GeneratedData;

internal static class BalancePolicy
{
    internal static int Hash(string text) => unchecked((int)JourneyContinuityRules.Hash(text));
    internal static int[] Legal(RunEngine e) { var m = new int[RunConstants.MaxActions]; e.WriteActionMask(m); return Enumerable.Range(0, m.Length).Where(i => m[i] != 0).ToArray(); }
    internal static double CardValue(int id, bool upgraded = false)
    {
        if (id == 0) return -1000;
        var d = Data.Cards.Get(id);
        if (d.Type is CardType.Curse or CardType.Status) return -40;
        double cost = Math.Max(.7, upgraded ? d.UpgradeCost : d.Cost);
        double value = ((upgraded ? d.UpgradeDamage : d.BaseDamage) * 1.15 + (upgraded ? d.UpgradeBlock : d.BaseBlock)) / cost;
        if (d.Type == CardType.Power) value += 8;
        if (d.Cost == 0 && !d.Unplayable) value += 3;
        if (d.Rarity == CardRarity.Rare) value += 2;
        if (d.Rarity == CardRarity.Basic) value -= 1;
        return value + (upgraded ? 1 : 0);
    }
    internal static IEnumerable<BalanceMove> CombatMoves(CombatState c)
    {
        foreach (int action in CombatEngine.ValidActions(c).Order())
        {
            bool target = c.PendingSelection is null && (action < c.Hand.Count
                ? Data.Cards.Get(c.Hand[action].DefId).Target == CardTarget.AnyEnemy
                : action > c.Hand.Count && Sts2Emulator.Core.Effects.ReferencePotions.Targeted(c.PotionSlots[action - c.Hand.Count - 1]));
            if (target) { for (int i = 0; i < c.Enemies.Count; i++) if (c.Enemies[i].Hp > 0) yield return new(action, i); }
            else yield return new(action);
        }
    }
    private static double Incoming(CombatState c) => c.Enemies.Where(e => e.Hp > 0).Sum(e =>
        (e.CurrentIntent.Type == IntentType.Attack || e.CurrentIntent.CarriesDamage) ? Math.Max(0, e.CurrentIntent.AnnouncedDamage(e.Buffs, c.PlayerBuffs)) * e.CurrentIntent.Hits : 0);
    private static double Position(CombatState c, bool strategic)
    {
        double score = c.PlayerHp * 6 - c.Enemies.Sum(e => Math.Max(0, e.Hp)) * 1.6
            + c.Enemies.Count(e => e.Hp <= 0) * 20 + Math.Min(c.PlayerBlock, Incoming(c)) * 1.9;
        if (c.PlayerHp <= 0) score -= 10000;
        if (strategic) score += c.Energy * .8 + c.Stars * .7 + c.Orbs.Count * 2.5
            + BuffSystem.Get(c.PlayerBuffs, BuffId.Strength) * 2 + BuffSystem.Get(c.PlayerBuffs, BuffId.Dexterity) * 2
            + BuffSystem.Get(c.PlayerBuffs, BuffId.Focus) * 3;
        return score;
    }
    private sealed record Candidate(BalanceMove Move, CombatState State, CountingRandom Rng, double Score, bool End);
    internal static BalanceMove Fight(RunEngine e, string policy, int worldSeed, ref int rejected)
    {
        var original = e.State.ActiveCombat!;
        var root = original.Clone(worldSeed);
        // Preserve only known top/bottom cards. Neither policy sees the real unknown draw order.
        var shuffle = new Random(worldSeed ^ 0x3a519);
        for (int i = root.DrawPile.Count - root.KnownBottomCount - 1; i > root.KnownTopCount; i--)
        { int j = shuffle.Next(root.KnownTopCount, i + 1); (root.DrawPile[i], root.DrawPile[j]) = (root.DrawPile[j], root.DrawPile[i]); }
        bool strategic = policy == "lookahead";
        var candidates = new List<Candidate>();
        foreach (var move in CombatMoves(root))
        {
            try
            {
                var next = root.Clone(); var rng = new CountingRandom(worldSeed);
                bool end = root.PendingSelection is null && move.Action == root.Hand.Count;
                var result = CombatEngine.Step(next, move.Action, rng, move.Target);
                double draws = end ? 0 : Math.Max(0, next.Hand.Count - root.Hand.Count + (root.PendingSelection is null && move.Action < root.Hand.Count ? 1 : 0));
                double score = Position(next, strategic) + draws * 3;
                if (result.Terminal && result.PlayerWon) score += 2000;
                // A pending selection must always receive an answer, even when it only discards.
                candidates.Add(new(move, next, rng, score, end));
            }
            catch (Exception ex) when (ex is not OutOfMemoryException) { rejected++; }
        }
        if (candidates.Count == 0) return CombatMoves(original).First();
        var ordered = candidates.OrderByDescending(x => x.Score).ThenBy(x => x.Move.Action).ThenBy(x => x.Move.Target).ToArray();
        if (!strategic) return ordered[0].Move;
        BalanceMove best = ordered[0].Move; double bestScore = double.NegativeInfinity;
        // Width three, one additional action, plus the opponent's announced turn.
        foreach (var first in ordered.Take(3))
        {
            double value = first.End ? first.Score : double.NegativeInfinity;
            if (!first.End && first.State.PlayerHp > 0 && first.State.Enemies.Any(x => x.Hp > 0))
            {
                foreach (var second in CombatMoves(first.State).Take(24))
                {
                    try
                    {
                        var next = first.State.Clone(); var rng = first.Rng.Clone();
                        var result = CombatEngine.Step(next, second.Action, rng, second.Target);
                        double score = Position(next, true);
                        if (!result.Terminal && next.PendingSelection is null && next.Turn == root.Turn)
                        { var finish = next.Clone(); var endRng = rng.Clone(); CombatEngine.Step(finish, finish.Hand.Count, endRng); score = Position(finish, true); }
                        if (result.Terminal && result.PlayerWon) score += 2000;
                        value = Math.Max(value, score);
                    }
                    catch (Exception ex) when (ex is not OutOfMemoryException) { rejected++; }
                }
            }
            if (double.IsNegativeInfinity(value)) value = first.Score;
            if (value > bestScore) { bestScore = value; best = first.Move; }
        }
        return best;
    }
    internal static BalanceMove Choose(RunEngine e, BalanceRun run)
    {
        var s = e.State; var legal = Legal(e); if (legal.Length == 0) throw new InvalidOperationException("Empty legal action set");
        if (s.Phase == RunPhase.Combat) { int n = run.RejectedPredictions; var move = Fight(e, run.Policy, Hash(run.Seed + ":decision:" + run.Actions.Count), ref n); run.RejectedPredictions = n; return move; }
        int Best(Func<int, double> score) => legal.OrderByDescending(score).ThenBy(x => x).First();
        double Quality(int i) => CardValue(s.Deck[i].DefId, s.Deck[i].Upgraded);
        int action = legal[0];
        switch (s.Phase)
        {
            case RunPhase.Map:
                action = Best(i =>
                {
                    double hp = (double)s.PlayerHp / s.PlayerMaxHp;
                    int elites = run.Combats.Count(f => f.Act == s.CurrentActIndex + 1 && f.Type == "elite");
                    double score = s.MapNodeTypes[i] switch {
                        RunConstants.NodeRest => hp < .72 ? 8 : 1.5,
                        RunConstants.NodeElite => hp < .65 ? -8 : elites < 2 ? 3.1 : .4,
                        RunConstants.NodeEvent => 2.2,
                        RunConstants.NodeShop => s.Gold >= 150 ? 3 : .1,
                        RunConstants.NodeRelic => 6, RunConstants.NodeBoss => 5, _ => 1.2 };
                    return score + (uint)Hash(run.Seed + ":route:" + s.Floor + ":" + s.MapOptionCoords[i]) % 101 / 1000.0;
                }); break;
            case RunPhase.CardReward:
                action = Best(i => i < 3 ? CardValue(s.RewardCards[i], s.RewardUpgraded[i]) : i == RunConstants.RewardFourthCardAction ? CardValue(s.LastingCandyRewardCard, s.LastingCandyRewardUpgraded) : i == RunConstants.RewardSkipAction ? (s.Deck.Count >= 25 ? 12 : 0) : -100); break;
            case RunPhase.TransformSelect:
                if (s.PendingOfferCards.Length > 0) action = Best(i => i < s.PendingOfferCards.Length ? CardValue(s.PendingOfferCards[i]) : -10);
                else if (s.PendingSelectionKind is DeckSelection.Remove or DeckSelection.RemoveUpgradable or DeckSelection.RemoveTaggedBasic || s.Phase == RunPhase.Shop) action = Best(i => -Quality(i));
                else action = Best(Quality); break;
            case RunPhase.Rest:
                action = legal.Contains(RunConstants.RestHealAction) && s.PlayerHp < s.PlayerMaxHp * .72 ? RunConstants.RestHealAction : legal.Contains(RunConstants.RestUpgradeAction) ? RunConstants.RestUpgradeAction : legal.First(); break;
            case RunPhase.Shop:
                action = Best(i => i == RunConstants.ShopSkipAction ? 0 : i == RunConstants.ShopRemoveAction ? s.Deck.Any(c => Data.Cards.Get(c.DefId).Type == CardType.Curse) ? 3 : -.5 : i < 7 ? (CardValue(s.ShopCards[i]) - (s.Deck.Count > 25 ? 10 : 2)) / Math.Max(1, s.ShopCosts[i]) : i < 10 ? 12.0 / Math.Max(1, s.ShopCosts[i]) : 4.0 / Math.Max(1, s.ShopCosts[i])); break;
            case RunPhase.FakeMerchant: action = legal.FirstOrDefault(i => i < 6, RunConstants.FakeMerchantLeaveAction); break;
            case RunPhase.RelicReward: action = legal.FirstOrDefault(i => i < RunConstants.RewardSkipAction, RunConstants.RewardSkipAction); break;
            case RunPhase.Event:
                int preferred = (s.CurrentActIndex == 0 && s.EventId is RunConstants.EventThisOrThat or RunConstants.EventJungleMazeAdventure)
                    || (s.CurrentActIndex == 1 && s.EventId == RunConstants.EventPotionCourier) ? 1 : 0;
                if (s.PlayerHp < 20 && legal.Contains(RunConstants.EventSkipAction)) preferred = RunConstants.EventSkipAction;
                action = legal.Contains(preferred) ? preferred : legal[0]; break;
            case RunPhase.BundleSelect: action = s.SelectedBundle >= 0 ? RunConstants.BundleConfirmAction : 0; break;
            case RunPhase.CrystalSphere: action = legal[0]; break;
        }
        return new(action);
    }
    internal static string Label(RunState s, int action) => s.Phase switch
    {
        RunPhase.Map => "node:" + s.MapNodeTypes[action],
        RunPhase.CardReward => action < 3 ? "card:" + s.RewardCards[action] : action == RunConstants.RewardFourthCardAction ? "card:" + s.LastingCandyRewardCard : "action:" + action,
        RunPhase.TransformSelect => s.PendingOfferCards.Length > action ? "card:" + s.PendingOfferCards[action] : action < s.Deck.Count ? "deck:" + s.Deck[action].DefId : "done",
        RunPhase.Ancient => "relic:" + s.NeowOptions.ElementAtOrDefault(action),
        RunPhase.Shop => action < 7 ? "card:" + s.ShopCards[action] : action < 10 ? "relic:" + s.ShopRelics[action - 7] : "action:" + action,
        _ => "action:" + action
    };
}
