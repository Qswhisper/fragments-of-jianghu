using System.Text.Json;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;
using Sim = BalanceSimulation;

// Isolated mechanism checks. This output is deliberately not simulation JSONL.
internal static class BalanceP2Checks
{
    private static void Require(bool ok, string label)
    {
        if (!ok) throw new InvalidOperationException(label);
    }

    internal static int Run(string[] args)
    {
        int i = Array.IndexOf(args, "--output");
        if (i < 0 || i + 1 >= args.Length) throw new ArgumentException("--p2-check requires a fresh --output file");
        string output = args[i + 1];
        if (File.Exists(output)) throw new IOException("Fresh output required");
        var shops = new List<object>();
        var damage = new List<object>();
        var profiles = new List<object>();
        var common = new List<object>();
        var bosses = new List<object>();
        var product = Sim.Parse(["--rules", Sim.V14, "--policy", "ruler3"]);
        Require(product.Strategy == "both" && product.Groups.SequenceEqual(["A", "R14"]), "Default modern protocol");
        var historical = Sim.Parse(["--rules", WuxiaRules.NinthVersion, "--groups", "A,R"]);
        Require(historical.Strategy == "legacy", "Default historical protocol");
        using (RunProfile.Use(RunProfile.For("ironclad", 0)))
        using (Sim.Laboratory("R", historical))
            Require(!WuxiaRules.Active && BalanceSimulationProfile.SourceFixes, "Historical R is still revision 0");

        foreach (string group in new[] { "A", "R14" })
        {
            using var profile = RunProfile.Use(RunProfile.For("ironclad", 14, 6));
            using var lab = Sim.Laboratory(group, product);
            foreach (string strategy in new[] { "legacy", "remove", "damage", "both" })
            {
                using var version = BalanceStrategy.Use(strategy);
                foreach (int level in new[] { 5, 6 })
                foreach (string policy in new[] { "greedy", "lookahead", "ruler1", "ruler2", "ruler3", "ruler4" })
                foreach (string deck in new[] { "clear", "eternal", "removable", "mixed" })
                    shops.Add(Shop(group, strategy, level, deck, policy));
                foreach (int hits in new[] { 1, 2, 3 }) damage.Add(Damage(group, strategy, hits));
            }
            Require(BalanceStrategy.Current == "both", "Strategy restored after each arm");
            common.Add(SharedValues(group));
            bosses.Add(DoubleBoss(group));
        }

        foreach (string change in new[] { "none", "all" }.Concat(Sim.SingleChanges))
            profiles.Add(Switches(change, product));
        var exports = new List<object>();
        foreach (var rules in new[] { WuxiaRules.EighthVersion, WuxiaRules.NinthVersion })
        foreach (var group in new[] { "A", "B", "C", "R" })
            exports.Add(CheckExport(rules, group, "none"));
        exports.Add(CheckExport(Sim.V14, "A", "none"));
        exports.Add(CheckExport(Sim.V14, "R14", "all"));
        foreach (var change in Sim.SingleChanges)
            exports.Add(CheckExport(Sim.V14, "X", change));
        BalanceJson.Write(output, new { passed = true, controlled = true, shops, damage, profiles, common, bosses, exports });
        Console.WriteLine($"D11 victory exports={exports.Count}");
        Console.WriteLine($"D10 shop={shops.Count} damage={damage.Count}; D11 profiles={profiles.Count} shared={common.Count} doubleBoss={bosses.Count}");
        return 0;
    }

    private static object CheckExport(string rules, string group, string ablation)
    {
        var options = Sim.Parse(["--rules", rules, "--group", group, "--policy", "ruler3", "--ascension", "6",
            "--ablation", group == "X" ? ablation : "none"]);
        var run = new BalanceRun { Character = "ironclad", Seed = "P2EXPORT", Group = group, Ascension = options.Ascension,
            Policy = "ruler3", Strategy = options.Strategy, Ablation = Sim.ActiveAblation(group, options),
            Won = true, Actions = [new(2), new(0, 1)] };
        var raw = JsonSerializer.Serialize(run, BalanceJson.Compact);
        var (folder, contents) = Sim.VictoryExport(run, options);
        var data = JsonSerializer.SerializeToElement(contents, BalanceJson.Pretty);
        bool researchOnly = rules == Sim.V14 && group != "A";
        string label = $"export {rules}/{group}/{ablation}";
        Require(raw == JsonSerializer.Serialize(run, BalanceJson.Compact), "Raw row changed " + label);
        if (researchOnly)
        {
            var info = data.GetProperty("experiment");
            Require(folder == "research-winning-moves" && data.GetProperty("researchOnly").GetBoolean()
                && data.GetProperty("format").GetString() == "kgame-balance-study-v1"
                && new[] { "schema", "character", "rules", "actions", "seed" }.All(k => !data.TryGetProperty(k, out _))
                && info.GetProperty("engine").GetString() == rules && info.GetProperty("group").GetString() == group
                && info.GetProperty("ablation").GetString() == ablation && info.GetProperty("strategy").GetString() == "both"
                && info.GetProperty("policy").GetString() == "ruler3" && info.GetProperty("ascension").GetInt32() == 6
                && info.GetProperty("character").GetString() == run.Character && info.GetProperty("seed").GetString() == run.Seed
                && JsonElement.DeepEquals(JsonSerializer.SerializeToElement(run.Actions, BalanceJson.Compact), data.GetProperty("moves")), label);
        }
        else
        {
            var expected = new { schema = 1, character = "ironclad", seed = "P2EXPORT",
                rules = group is "C" or "R" ? WuxiaRules.LegacyVersion : rules, ascension = 6, actions = run.Actions,
                seenActs = Array.Empty<int>(), routeVisits = Array.Empty<object>(),
                nemesis = new { id = (string?)null, encounters = Array.Empty<object>() }, shopStock = (object?)null,
                eventOrigin = (object?)null, receipt = "", initialContinuity = (object?)null, storyReads = Array.Empty<int>() };
            Require(folder == "winning-actions" && JsonSerializer.Serialize(expected, BalanceJson.Pretty)
                == JsonSerializer.Serialize(contents, BalanceJson.Pretty), label);
        }
        return new { rules, group, ablation, folder, researchOnly };
    }

    private static object Shop(string group, string strategy, int level, string deck, string policy)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14, level));
        var e = new RunEngine();
        e.Reset("P2SHOP");
        var s = e.State;
        const int bane = 10001, injury = 10031, bash = 30, buy = 5, card = 265;
        bool eternal = deck is "eternal" or "mixed", removable = deck is "removable" or "mixed";
        Require(s.Deck.Count(c => c.DefId == bane) == 1, "A5+ starts with one Ascender's Bane");
        if (!eternal) s.Deck.RemoveAll(c => c.DefId == bane);
        if (removable) s.Deck.Add(new(injury, false));
        s.Gold = 320;
        RunRewardGenerator.EnterShop(s);
        // Keep the generated removal price and isolate one worthwhile purchase.
        Array.Clear(s.ShopCards); Array.Clear(s.ShopRelics); Array.Clear(s.ShopPotions);
        s.ShopCards[buy] = card;
        s.ShopBaseCosts[buy] = s.ShopCosts[buy] = 82;
        int cost = s.ShopCosts[RunConstants.ShopRemoveAction];
        var run = new BalanceRun { Policy = policy, Seed = "P2SHOP" };
        BalanceMove Choose() => policy.StartsWith("ruler") ? RulerPolicy.Choose(e, run) : BalancePolicy.Choose(e, run);
        var first = Choose();
        string context = $"{group}/{strategy}/{level}/{deck}/{policy}";
        bool remove = removable || (eternal && (strategy is "legacy" or "damage"));
        Require(cost == (level == 5 ? 75 : 100), "Removal price " + context);
        Require(first.Action == (remove ? RunConstants.ShopRemoveAction : buy), $"Shop {context} first={first.Action}");
        Require(e.Step(first.Action, -1, out _, out _, out _) == 0, "Shop step " + context);
        int? removed = null;
        if (remove)
        {
            Require(s.Gold == 320 && s.ShopRemovalPending, "Fee must wait for confirmation");
            var second = Choose();
            removed = s.Deck[second.Action].DefId;
            Require(removed == (removable ? injury : bash), $"Shop {context} removed={removed}");
            Require(e.Step(second.Action, -1, out _, out _, out _) == 0, "Confirm removal " + context);
        }
        else Require(s.Deck.Any(c => c.DefId == card), "Purchase missing");
        Require(s.Gold == 320 - (remove ? cost : 82) && s.Deck.Any(c => c.DefId == bane) == eternal,
            "After payment " + context);
        return new { group, strategy, level, deck, policy, cost, first, removed, s.Gold };
    }

    private static object Damage(string group, string strategy, int hits)
    {
        var actor = new EnemyState { DefId = 56, Hp = 44, MaxHp = 44,
            CurrentIntent = new(IntentType.Attack, 4, hits) };
        var c = new CombatState { PlayerHp = 80, PlayerMaxHp = 80, Enemies = [actor] };
        int expected = hits * 4;
        int forecast = EnemyIntentForecast.Project(c).Single().Damage;
        double incoming = BalanceStrategy.Incoming(c);
        double start = RulerPolicy.Partial(c);
        c.PlayerBlock = 100;
        double partialCredit = (RulerPolicy.Partial(c) - start) / 8;
        c.PlayerBlock = 0;
        EnemyAI.ExecuteIntent(actor, c, new Random(17));
        int lost = 80 - c.PlayerHp;
        Require(lost == expected && forecast == expected && Math.Abs(partialCredit - incoming) < .0001 &&
            incoming == ((strategy is "legacy" or "remove") ? expected * hits : expected),
            $"Damage {group}/{strategy}/{hits}: lost={lost} forecast={forecast} estimate={incoming} partial={partialCredit}");
        return new { group, strategy, hits, expected, forecast, incoming, partialCredit, lost };
    }

    private static object Switches(string change, Sim.Options basis)
    {
        string group = change == "none" ? "A" : change == "all" ? "R14" : "X";
        var options = basis with { Groups = [group], Ablation = group == "X" ? change : "none" };
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14));
        static int AllowedCards() => Data.Cards.All.ToArray().Count(d => WuxiaRules.CardAllowed(d.Id));
        static int AllowedRelics() => Data.Relics.All.ToArray().Count(d => WuxiaRules.RelicAllowed(d.Id));
        int baseCards = AllowedCards(), baseRelics = AllowedRelics();
        bool Changed(string item) => change == "all" || change == item;
        using var lab = Sim.Laboratory(group, options);
        Require(WuxiaRules.Revision14 && WuxiaRules.PlayLifecycle && WuxiaRules.InstanceResolution &&
            WuxiaRules.PhilosophersRestored && BalanceSimulationProfile.SourceEventOffers &&
            BalanceSimulationProfile.MapReference && BalanceSimulationProfile.PotionReference, "Common rule drift " + change);
        var e = new RunEngine();
        e.Reset("P2SWITCH");
        bool continuity = e.State.Continuity != null;
        var actor = new EnemyState { Block = 9 };
        WuxiaRules.ReplaceMember(actor);
        int cards = AllowedCards(), relics = AllowedRelics();
        bool events = WuxiaRules.EventAllowed(RunConstants.EventBattlewornDummy);
        bool restock = WuxiaRules.CanReplenish(new CombatState { PotionReserve = 0 });
        int encounters = new[] { CombatFactory.ActOneEncounter.LivingFog, CombatFactory.ActOneEncounter.Architect,
            CombatFactory.ActOneEncounter.WaterfallGiant }.Count(k => WuxiaRules.EncounterAllowed((int)k));
        Require(continuity == !Changed("continuity") && actor.Block == (Changed("mechanics") ? 9 : 0) &&
            (cards > baseCards) == Changed("cards") && (relics > baseRelics) == Changed("relics") &&
            events == Changed("events") && restock == Changed("potion-quota") &&
            encounters == (Changed("encounters") ? 3 : 0), "Effective switches " + change);
        var pools = new List<object>();
        foreach (var character in options.Characters)
        {
            using var person = RunProfile.Use(RunProfile.For(character, 14));
            int[] pool = RunRewardGenerator.PotionRewardPool.ToArray();
            int[] baseline;
            using (Sim.Laboratory("A", basis))
                baseline = RunRewardGenerator.PotionRewardPool.ToArray();
            Require(pool.SequenceEqual(baseline), "Filtered potion pool changes actual content " + character);
            pools.Add(new { character, size = pool.Length, samePool = true });
        }
        return new { settings = Sim.Describe(group, options),
            probes = new { continuity, blockAfterReplacement = actor.Block, baseCards, cards, baseRelics, relics,
                events, restockAtZeroReserve = restock, encounters, pools } };
    }

    private static object SharedValues(string group)
    {
        // Frozen 0.107.1 generated definition values, written explicitly here.
        // A shared engine defect cannot pass merely by affecting both arms equally.
        (int id, int cost, int damage, int block, int upCost, int upDamage, int upBlock)[] expected =
        [
            (472,1,6,0,0,3,0), (131,1,0,5,0,0,3), (30,2,8,0,0,2,0),
            (323,0,3,0,0,1,0), (483,1,0,8,0,0,3), (179,0,8,0,0,4,0),
            (532,1,0,0,0,0,0), (156,1,0,0,-1,0,0), (545,1,0,0,-1,0,0),
            (381,1,9,0,0,0,0), (505,1,4,0,0,2,0), (66,0,0,0,0,0,0),
            (275,1,8,0,0,2,0), (299,1,5,0,0,1,0), (318,3,0,0,-1,0,0),
            (10012,-1,3,0,0,3,0)
        ];
        var cards = new List<object>();
        foreach (var row in expected)
        {
            var d = Data.Cards.Get(row.id);
            Require((d.Id, d.Cost, d.BaseDamage, d.BaseBlock, d.UpgradeCost, d.UpgradeDamage, d.UpgradeBlock) == row,
                "Pinned card " + row.id);
            cards.Add(new { d.Id, d.Entry, d.Cost, d.BaseDamage, d.BaseBlock, d.UpgradeCost, d.UpgradeDamage, d.UpgradeBlock });
        }
        var fights = new List<object>();
        foreach (int level in new[] { 0, 6, 7, 8, 9, 10 })
        {
            using var profile = RunProfile.Use(RunProfile.For("ironclad", 14, level));
            var e = new RunEngine();
            e.Reset("P2VALUES");
            Require(e.StartCombat([472], (int)CombatFactory.ActOneEncounter.NibbitsWeak, [], 80, 80, [], 0) == 0, "Start combat");
            var actor = e.State.ActiveCombat!.Enemies.Single();
            var band = Data.Enemies.Get(56).HpBand(level);
            var giant = Data.Enemies.Get(104).HpBand(level);
            Require(band == (level >= 8 ? (44,48) : (42,46)) && giant == (level >= 8 ? (250,250) : (240,240)) &&
                actor.DefId == 56 && actor.Hp >= band.Min && actor.Hp <= band.Max &&
                actor.CurrentIntent.Magnitude == (level >= 9 ? 13 : 12), "HP and intent thresholds " + level);
            fights.Add(new { level, band.Min, band.Max, giant = giant.Min, actor.Hp, actor.CurrentIntent.Magnitude });
        }
        return new { group, cards, fights };
    }

    private static object DoubleBoss(string group)
    {
        using var profile = RunProfile.Use(RunProfile.For("ironclad", 14, 10));
        var e = new RunEngine();
        e.Reset("P2DOUBLE");
        var s = e.State;
        s.CurrentNodeType = s.LastResolvedRoomType = RunConstants.NodeBoss;
        s.CurrentActIndex = 2;
        int first = s.Acts[2].BossEncounterId;
        Require(first != 0 && s.SecondBossEncounterId != 0 && first != s.SecondBossEncounterId, "Two distinct bosses");
        Require(e.StartCombat([472], first, [], 65, 80, [], 99) == 0, "Start final boss");
        var run = new BalanceRun { Rules = Sim.V14 };
        var fight = Sim.RecordFight(run, null, s, RunPhase.Map, null, 2, first, 65, 0, out var opened);
        Require(opened && fight?.BossOrdinal == 1, "First boss");
        for (int ordinal = 1; ordinal <= 2; ordinal++)
        {
            // The real game performs both entries and wins, with one controlled
            // last-hit action per fight. These rows never enter natural win rates.
            var c = s.ActiveCombat!;
            c.Enemies = [new EnemyState { DefId = 16, Hp = 1, MaxHp = 1 }];
            c.Hand = [new(472, false)];
            c.Energy = 3;
            if (ordinal == 1) c.PlayerHp = 52;
            Require(e.Step(0, 0, out _, out _, out _) == 0, "Accept boss last hit");
            run.Actions.Add(new(0, 0));
            fight = Sim.RecordFight(run, fight, s, RunPhase.Combat, c, 2, 0, ordinal == 1 ? 65 : 52, 0, out opened);
            if (ordinal == 1)
                Require(s.SecondBossStarted && s.Phase == RunPhase.Combat && opened && fight?.BossOrdinal == 2 &&
                    run.ActEndHp[2] == null && run.Combats[0].HpEnd == 52 && fight.HpStart == 52,
                    "Split back-to-back fights even with phase unchanged");
        }
        Require(!opened && fight == null && run.Combats.Count == 2 && run.Combats.All(f => f.Finished && f.Won) &&
            run.Combats[0].HpLoss == 13 && run.Combats[1].HpLoss == 0 && run.BossEntryHp[2] == 65 &&
            run.ActEndHp[2] == 52 && run.Combats[1].Encounter == s.SecondBossEncounterId, "Two completed boss rows");
        return new { group, controlled = true, run.Combats, run.BossEntryHp, run.ActEndHp };
    }
}
