using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

// One oracle experiment: the v3 scoring, widths and horizons on faithful run clones.
// Every candidate owns all combat/run RNG streams. Only the returned first action is played.
internal static class RulerPolicyV4
{
    sealed record Node(RunEngine Engine, BalanceMove First, double Score);
    static double Value(RunEngine e) => RulerPolicy.Value(e.State.ActiveCombat!);
    static bool Ended(RunEngine e) => e.State.Phase != RunPhase.Combat;
    static string Key(Node n)
    {
        var s = n.Engine.State.ActiveCombat!;
        return $"{n.Engine.State.Phase}/{s.Turn}/{s.PlayerHp}/{s.PlayerBlock}/{s.Energy}/{s.Stars}/{n.Engine.State.ActiveCombatRng?.CallCount}/{s.CardsPlayedThisTurn}/{s.PendingSelection?.Kind}/"
            + string.Join(',', s.Hand.Select(c => $"{c.DefId}:{c.Upgraded}:{c.CostBump}")) + "/" + string.Join(',', s.PlayerBuffs)
            + "/" + string.Join(';', s.Enemies.Select(e => $"{e.DefId}:{e.Hp}:{e.Block}:" + string.Join(',', e.Buffs)))
            + "/" + string.Join(',', s.Orbs) + "/" + s.DrawPile.Count + "/" + s.ExhaustPile.Count;
    }
    internal static BalanceMove Fight(RunEngine engine, BalanceRun run)
    {
        var root = engine.Clone(); int turn = root.State.ActiveCombat!.Turn;
        var initial = BalancePolicy.CombatMoves(root.State.ActiveCombat).ToArray();
        if (initial.Length == 0) throw new InvalidOperationException("No legal fight move");
        BalanceMove best = initial[0]; double bestScore = double.NegativeInfinity;
        var beam = new List<Node> { new(root, initial[0], RulerPolicy.Partial(root.State.ActiveCombat)) };
        var endings = new List<Node>();
        for (int depth = 0; depth < 14; depth++)
        {
            var next = new List<Node>();
            foreach (var node in beam)
            foreach (var move in BalancePolicy.CombatMoves(node.Engine.State.ActiveCombat!))
            {
                try
                {
                    var e = node.Engine.Clone(); var first = depth == 0 ? move : node.First;
                    bool end = e.State.ActiveCombat!.PendingSelection is null && move.Action == e.State.ActiveCombat.Hand.Count;
                    if (e.Step(move.Action, move.Target, out _, out _, out _) != 0) { run.RejectedPredictions++; continue; }
                    if (Ended(e) || end || e.State.ActiveCombat!.Turn != turn)
                    {
                        double score = Value(e);
                        if (!Ended(e) && e.State.ActiveCombat!.PlayerHp > 0) endings.Add(new(e, first, score));
                        if (Ended(e)) score += e.State.LastPlayerWon ? 10000 : -100000;
                        if (score > bestScore) { bestScore = score; best = first; }
                    }
                    else next.Add(new(e, first, RulerPolicy.Partial(e.State.ActiveCombat!)));
                }
                catch (Exception ex) when (ex is not OutOfMemoryException) { run.RejectedPredictions++; }
            }
            beam = next.OrderByDescending(n => n.Score).DistinctBy(Key).Take(14).ToList();
            if (beam.Count == 0) break;
        }
        if (endings.Count > 0 && bestScore < 10000) bestScore = double.NegativeInfinity;
        foreach (var ending in endings.OrderByDescending(n => n.Score).DistinctBy(n => n.First).Take(4))
        {
            double score = ending.Score * .4 + Future(ending) * .6;
            if (score > bestScore) { bestScore = score; best = ending.First; }
        }
        return double.IsNegativeInfinity(bestScore) ? beam.FirstOrDefault()?.First ?? initial[0] : best;
    }
    static double Future(Node start)
    {
        var beam = new List<Node> { start }; double best = double.NegativeInfinity;
        int turn = start.Engine.State.ActiveCombat!.Turn;
        for (int depth = 0; depth < 8; depth++)
        {
            var next = new List<Node>();
            foreach (var n in beam) foreach (var move in BalancePolicy.CombatMoves(n.Engine.State.ActiveCombat!))
            {
                try
                {
                    var e = n.Engine.Clone();
                    if (e.Step(move.Action, move.Target, out _, out _, out _) != 0) continue;
                    if (Ended(e) || e.State.ActiveCombat!.Turn != turn) best = Math.Max(best, Value(e) + (Ended(e) ? e.State.LastPlayerWon ? 10000 : -100000 : 0));
                    else next.Add(new(e, n.First, RulerPolicy.Partial(e.State.ActiveCombat!)));
                }
                catch (Exception ex) when (ex is not OutOfMemoryException) { }
            }
            beam = next.OrderByDescending(n => n.Score).DistinctBy(Key).Take(4).ToList();
            if (beam.Count == 0) break;
        }
        return double.IsNegativeInfinity(best) ? start.Score : best;
    }
}
