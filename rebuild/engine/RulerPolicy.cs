using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;

// Laboratory policy only. BalancePolicy remains available unchanged.
internal static class RulerPolicy
{
    sealed record Node(CombatState State, CountingRandom Rng, BalanceMove First, double Score);
    internal static double CardValue(int id, bool upgraded = false)
    {
        if (id == 0) return -1000;
        var d = Data.Cards.Get(id);
        if (d.Type is CardType.Curse or CardType.Status) return -40;
        double cost = Math.Max(.8, d.Cost + (upgraded ? d.UpgradeCost : 0));
        double value = ((d.BaseDamage + (upgraded ? d.UpgradeDamage : 0)) * 1.25
            + (d.BaseBlock + (upgraded ? d.UpgradeBlock : 0)) * 1.4) / cost;
        if (d.Type == CardType.Power) value += 12;
        value += d.Entry switch {
            "INFLAME" => 17, "DEMON_FORM" => 16, "METALLICIZE" => 13,
            "SHRUG_IT_OFF" => 9, "POMMEL_STRIKE" => 7, "OFFERING" => 28, "BATTLE_TRANCE" => 24,
            "FOOTWORK" => 24, "NOXIOUS_FUMES" => 23, "DEADLY_POISON" => 21, "BACKFLIP" => 15,
            "ADRENALINE" => 30, "BLADE_DANCE" => 19, "AFTER_IMAGE" => 25, "WELL_LAID_PLANS" => 10,
            "ACROBATICS" => 16, "DAGGER_SPRAY" => 9, "POISONED_STAB" => 13,
            "DEFRAGMENT" => 30, "BIASED_COGNITION" => 28, "ECHO_FORM" => 20,
            "ELECTRODYNAMICS" => 22, "BALL_LIGHTNING" => 14, "COLD_SNAP" => 14,
            "GLACIER" => 23, "CAPACITOR" => 13, "COOLHEADED" => 19, "SWEEPING_BEAM" => 11,
            "CHARGE" => 13, "STOKE" => 13, "FALLING_STAR" => 6, "VENERATE" => 5,
            "GENESIS" => 22, "FURNACE" => 24, "GUARDS" => 20, "BIG_BANG" => 16,
            _ => 0 };
        if (d.Target == CardTarget.AllEnemies) value += 5;
        if (d.Cost == 0 && !d.Unplayable) value += 3;
        if (d.Rarity == CardRarity.Basic) value -= 3;
        return value;
    }
    static double Need(RunState s, int id, bool up = false)
    {
        var d = Data.Cards.Get(id); double value = CardValue(id, up);
        int copies = s.Deck.Count(c => c.DefId == id);
        value -= copies * (d.Type == CardType.Power ? 8 : 4);
        int attacks = s.Deck.Count(c => Data.Cards.Get(c.DefId).Type == CardType.Attack);
        int blocks = s.Deck.Count(c => Data.Cards.Get(c.DefId).BaseBlock > 0);
        if (s.CurrentActIndex == 0 && s.Deck.Count < 16 && d.Type == CardType.Attack && d.Rarity != CardRarity.Basic) value += 5;
        if (blocks * 3 < s.Deck.Count && d.BaseBlock > 0) value += 5;
        if (attacks * 2 > s.Deck.Count + 3 && d.Type == CardType.Attack) value -= 5;
        return value;
    }
    internal static double Value(CombatState c)
    {
        double score = c.PlayerHp * 9 - c.Enemies.Sum(e => Math.Max(0, e.Hp)) * 1.65;
        if (c.PlayerHp <= 0) return score - 100000;
        if (c.Enemies.All(e => e.Hp <= 0)) return score + 10000;
        double b(BuffId id) => BuffSystem.Get(c.PlayerBuffs, id);
        score += b(BuffId.Strength) * 17 + b(BuffId.Dexterity) * 20 + b(BuffId.Focus) * 25;
        score += b(BuffId.DemonForm) * 25 + b(BuffId.Metallicize) * 13 + b(BuffId.NoxiousFumes) * 23
            + b(BuffId.Afterimage) * 23
            + b(BuffId.Loop) * 12 + b(BuffId.EchoForm) * 24 + b(BuffId.Furnace) * 5 + b(BuffId.Genesis) * 7;
        score += b(BuffId.Corruption) * 25 + b(BuffId.DarkEmbrace) * 15 + b(BuffId.FeelNoPain) * 9
            + b(BuffId.Juggernaut) * 7 + b(BuffId.ShivDamage) * 6 + b(BuffId.Envenom) * 22
            + b(BuffId.MachineLearning) * 16 + b(BuffId.Storm) * 11 + b(BuffId.Buffer) * 18
            + b(BuffId.Intangible) * 12 + b(BuffId.AttackEvasion) * 12 + b(BuffId.RollingBoulderPower) * 7;
        if (b(BuffId.Barricade) > 0 || b(BuffId.Blur) > 0) score += c.PlayerBlock * 3;
        score += c.Orbs.Sum(o => o.Type == OrbType.Frost ? 11 : o.Type == OrbType.Lightning ? 9 : 8) + c.Stars * 1.1;
        foreach (var e in c.Enemies.Where(e => e.Hp > 0))
            score += BuffSystem.Get(e.Buffs, BuffId.Poison) * 4 + BuffSystem.Get(e.Buffs, BuffId.Weak) * 3
                + BuffSystem.Get(e.Buffs, BuffId.Vulnerable) * 2;
        // A potion has future value. This also prevents spending a full belt on harmless turns.
        score += c.PotionSlots.Count(id => id != 0) * 17;
        return score;
    }
    internal static double Partial(CombatState c)
    {
        double incoming = c.Enemies.Where(e => e.Hp > 0).Sum(e =>
            (e.CurrentIntent.Type == IntentType.Attack || e.CurrentIntent.CarriesDamage)
            ? Math.Max(0, e.CurrentIntent.AnnouncedDamage(e.Buffs, c.PlayerBuffs)) * e.CurrentIntent.Hits : 0);
        return Value(c) + Math.Min(c.PlayerBlock, incoming) * 8 + c.Energy * .5 + c.Hand.Count * .15;
    }
    internal static BalanceMove Fight(RunEngine engine, BalanceRun run)
    {
        int seed = BalancePolicy.Hash(run.Seed + ":decision:" + run.Actions.Count);
        var root = engine.State.ActiveCombat!.Clone(seed);
        var random = new Random(seed ^ 0x3a519);
        for (int i = root.DrawPile.Count - root.KnownBottomCount - 1; i > root.KnownTopCount; i--)
        { int j = random.Next(root.KnownTopCount, i + 1); (root.DrawPile[i], root.DrawPile[j]) = (root.DrawPile[j], root.DrawPile[i]); }
        var initial = BalancePolicy.CombatMoves(root).ToArray();
        if (initial.Length == 0) throw new InvalidOperationException("No legal fight move");
        BalanceMove best = initial[0]; double bestScore = double.NegativeInfinity;
        var beam = new List<Node> { new(root, new(seed), initial[0], Partial(root)) };
        int width = 14, depthLimit = 14;
        var endings = new List<Node>();
        for (int depth = 0; depth < depthLimit; depth++)
        {
            var nextBeam = new List<Node>();
            foreach (var node in beam)
            foreach (var move in BalancePolicy.CombatMoves(node.State))
            {
                try
                {
                    var s = node.State.Clone(); var rng = node.Rng.Clone(); var first = depth == 0 ? move : node.First;
                    bool end = node.State.PendingSelection is null && move.Action == node.State.Hand.Count;
                    var result = CombatEngine.Step(s, move.Action, rng, move.Target);
                    if (result.Terminal || end || s.Turn != root.Turn)
                    {
                        double score = Value(s);
                        if (!result.Terminal && s.PlayerHp > 0) endings.Add(new(s, rng, first, score));
                        if (result.Terminal) score += result.PlayerWon ? 10000 : -100000;
                        if (score > bestScore) { bestScore = score; best = first; }
                    }
                    else nextBeam.Add(new(s, rng, first, Partial(s)));
                }
                catch (Exception ex) when (ex is not OutOfMemoryException) { run.RejectedPredictions++; }
            }
            beam = nextBeam.OrderByDescending(n => n.Score).DistinctBy(Key).Take(width).ToList();
            if (beam.Count == 0) break;
        }
        if (endings.Count > 0 && bestScore < 10000) bestScore = double.NegativeInfinity;
        foreach (var ending in endings.OrderByDescending(n => n.Score).DistinctBy(n => n.First).Take(4))
        {
            double future = Future(ending);
            double score = ending.Score * .4 + future * .6;
            if (score > bestScore) { bestScore = score; best = ending.First; }
        }
        return double.IsNegativeInfinity(bestScore) ? beam.FirstOrDefault()?.First ?? initial[0] : best;
    }
    static string Key(Node n)
    {
        var s = n.State;
        return $"{s.Turn}/{s.PlayerHp}/{s.PlayerBlock}/{s.Energy}/{s.Stars}/{n.Rng.CallCount}/{s.CardsPlayedThisTurn}/{s.PendingSelection?.Kind}/"
            + string.Join(',', s.Hand.Select(c => $"{c.DefId}:{c.Upgraded}:{c.CostBump}")) + "/" + string.Join(',', s.PlayerBuffs)
            + "/" + string.Join(';', s.Enemies.Select(e => $"{e.DefId}:{e.Hp}:{e.Block}:" + string.Join(',', e.Buffs)))
            + "/" + string.Join(',', s.Orbs) + "/" + s.DrawPile.Count + "/" + s.ExhaustPile.Count;
    }
    static double Future(Node start)
    {
        var beam = new List<Node>{start}; double best = double.NegativeInfinity;
        for (int depth = 0; depth < 8; depth++)
        {
            var next = new List<Node>();
            foreach (var n in beam) foreach (var move in BalancePolicy.CombatMoves(n.State))
            {
                try {
                    var s = n.State.Clone(); var rng = n.Rng.Clone();
                    var result = CombatEngine.Step(s, move.Action, rng, move.Target);
                    if (result.Terminal || s.Turn != start.State.Turn) best = Math.Max(best, Value(s) + (result.Terminal ? result.PlayerWon ? 10000 : -100000 : 0));
                    else next.Add(new(s, rng, n.First, Partial(s)));
                } catch (Exception ex) when (ex is not OutOfMemoryException) { }
            }
            beam = next.OrderByDescending(n => n.Score).DistinctBy(Key).Take(4).ToList();
            if (beam.Count == 0) break;
        }
        return double.IsNegativeInfinity(best) ? start.Score : best;
    }
    internal static BalanceMove Choose(RunEngine engine, BalanceRun run)
    {
        if (run.Policy == "ruler1") return RulerPolicyV1.Choose(engine, run);
        if (run.Policy == "ruler2") return RulerPolicyV2.Choose(engine, run);
        var s = engine.State;
        if (s.Phase == RunPhase.Combat) return run.Policy == "ruler4" ? RulerPolicyV4.Fight(engine, run) : Fight(engine, run);
        var legal = BalancePolicy.Legal(engine);
        int Best(Func<int, double> score) => legal.OrderByDescending(score).ThenBy(i => i).First();
        double Quality(int i) => CardValue(s.Deck[i].DefId, s.Deck[i].Upgraded);
        int action;
        switch (s.Phase)
        {
            case RunPhase.CardReward:
                double threshold = s.Deck.Count < 16 ? 8 : s.Deck.Count < 22 ? 15 : 21;
                action = Best(i => i < 3 ? Need(s, s.RewardCards[i], s.RewardUpgraded[i])
                    : i == RunConstants.RewardFourthCardAction ? Need(s, s.LastingCandyRewardCard, s.LastingCandyRewardUpgraded)
                    : i == RunConstants.RewardSkipAction ? threshold : -100); break;
            case RunPhase.TransformSelect:
                action = s.PendingOfferCards.Length > 0 ? Best(i => i < s.PendingOfferCards.Length ? Need(s, s.PendingOfferCards[i]) : s.Deck.Count < 18 ? 12 : 23)
                    : s.PendingSelectionKind is DeckSelection.Remove or DeckSelection.RemoveUpgradable or DeckSelection.RemoveTaggedBasic or DeckSelection.TransformTo or DeckSelection.TransformToCarrying or DeckSelection.TransformToRandom or DeckSelection.TransformToRandomUpgraded ? Best(i => -Quality(i))
                    : (s.PendingRestUpgrade || s.PendingSelectionKind == DeckSelection.Upgrade) ? Best(i => CardValue(s.Deck[i].DefId, true) - Quality(i) + Quality(i) * .2)
                    : Best(Quality); break;
            case RunPhase.Rest:
                action = s.PlayerHp < s.PlayerMaxHp * .64 && legal.Contains(RunConstants.RestHealAction) ? RunConstants.RestHealAction
                    : legal.Contains(RunConstants.RestUpgradeAction) ? RunConstants.RestUpgradeAction : legal[0]; break;
            case RunPhase.Shop:
                action = Best(i => i == RunConstants.ShopSkipAction ? 0
                    : i == RunConstants.ShopRemoveAction ? s.Deck.Any(c => Data.Cards.Get(c.DefId).Type == CardType.Curse) ? 1 : s.Deck.Count >= 12 ? .12 : -.1
                    : i < 7 ? (Need(s, s.ShopCards[i]) - 16) / Math.Max(1, s.ShopCosts[i])
                    : i < 10 ? 25.0 / Math.Max(1, s.ShopCosts[i]) : 6.0 / Math.Max(1, s.ShopCosts[i])); break;
            case RunPhase.Map:
                double hp = (double)s.PlayerHp / s.PlayerMaxHp;
                double quality = s.Deck.Average(c => CardValue(c.DefId, c.Upgraded));
                int elites = run.Combats.Count(f => f.Act == s.CurrentActIndex + 1 && f.Type == "elite");
                double NodeValue(int type) => type switch {
                    RunConstants.NodeRest => hp < .68 ? 10 : 5,
                    RunConstants.NodeElite => hp < .75 || quality < 11 ? -10 : elites < 2 ? 5 : 0,
                    RunConstants.NodeEvent => hp < .4 ? 4 : 2,
                    RunConstants.NodeShop => s.Gold >= 160 ? 7 : -1,
                    RunConstants.NodeRelic => 10, RunConstants.NodeBoss => 0, _ => hp < .4 ? -3 : 1.5 };
                double Route((int Col, int Row) pos, int depth)
                {
                    if (!s.MapNodes.TryGetValue(pos, out var n)) return 0;
                    return NodeValue(n.NodeType) + (depth > 0 && n.Children.Count > 0 ? .65 * n.Children.Max(child => Route(child, depth - 1)) : 0);
                }
                action = Best(i => s.MapOptionCoords[i] is {} pos ? Route(pos, 3) : -100); break;
            case RunPhase.Event:
            case RunPhase.Ancient:
                // Fixed synthetic streams, common to all choices. Never inspect the played run's future RNG.
                double Utility(RunState t)
                {
                    double bad = t.Deck.Count(c => Data.Cards.Get(c.DefId).Type is CardType.Curse or CardType.Status);
                    return t.PlayerHp * 4 + t.PlayerMaxHp * 2 + t.Gold * .12 + t.Relics.Count * 30
                        + t.Deck.Sum(c => Math.Clamp(CardValue(c.DefId, c.Upgraded) - 10, -15, 20)) * .6 - bad * 60
                        - (t.Phase == RunPhase.Combat ? s.PlayerHp < s.PlayerMaxHp * .6 ? 90 : 40 : 0);
                }
                action = Best(i => {
                    double total = 0;
                    for (int sample = 0; sample < (run.Policy == "ruler4" ? 1 : 3); sample++)
                    {
                        try {
                            var e = run.Policy == "ruler4" ? engine.Clone() : engine.Clone(BalancePolicy.Hash(run.Seed + ":event-world:" + s.Floor + ":" + sample)); var t = e.State;
                            string seed = "EV" + ((uint)BalancePolicy.Hash(run.Seed + ":event:" + s.Floor + ":" + sample)).ToString();
                            if (run.Policy != "ruler4") {
                            t.Rng = new Sts2Emulator.Core.Rng.RunRngSet(seed);
                            t.PlayerRng = new Sts2Emulator.Core.Rng.PlayerRngSet(t.Rng);
                            t.EventRngStream = new Sts2Emulator.Core.Rng.GameRng(BalancePolicy.Hash(seed));
                            }
                            if (e.Step(i, -1, out _, out _, out _) != 0) return -100000;
                            total += Utility(t);
                        } catch (Exception ex) when (ex is not OutOfMemoryException) { return -100000; }
                    }
                    return total / (run.Policy == "ruler4" ? 1 : 3);
                }); break;
            default: return BalancePolicy.Choose(engine, run);
        }
        return new(action);
    }
}
