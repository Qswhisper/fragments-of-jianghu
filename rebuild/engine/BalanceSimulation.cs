using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Rng;

internal static class BalanceSimulation
{
    // Versioned explicitly so future product revisions cannot silently
    // change a measurement protocol or the identity of R14.
    internal const string V14 = "kgame-wuxia-0.107.1-r14";
    internal static readonly string[] SingleChanges =
        ["encounters", "cards", "continuity", "relics", "events", "potion-quota", "mechanics"];
    internal sealed record Options(string[] Characters, string[] Seeds, string[] Policies, string[] Groups, string Output, int Jobs, bool PairedElites, int MaxActions, int MaxTurns, int Ascension = 0, string Ablation = "none", bool BroadDeaths = true, bool EchoAlways = false, bool PhilosophersRestored = false, bool ObserveEcho = false, bool ObservePhilosophers = false, string Rules = WuxiaRules.EighthVersion, string Strategy = "legacy");
    internal static Options Parse(string[] args)
    {
        string Get(string key, string value) { int i = Array.IndexOf(args, key); return i >= 0 && i + 1 < args.Length ? args[i + 1] : value; }
        string[] List(string text) => text.Split([',', ';', ' ', '\r', '\n', '\t'], StringSplitOptions.RemoveEmptyEntries);
        var chars = List(Get("--characters", Get("--character", "ironclad,silent,regent,defect")));
        var policies = List(Get("--policies", Get("--policy", "greedy,lookahead")));
        string rules = Get("--rules", WuxiaRules.EighthVersion);
        if (rules is not (WuxiaRules.EighthVersion or WuxiaRules.NinthVersion or V14))
            throw new ArgumentException("Balance simulation requires r8, r9 or r14");
        bool modern = rules == V14;
        var groups = List(Get("--groups", Get("--group", modern ? "A,R14" : "A,B,C")));
        var allowed = modern ? new[] { "A", "R14", "X" } : new[] { "A", "B", "C", "R" };
        string strategy = Get("--strategy", modern ? "both" : "legacy");
        if (strategy is not ("legacy" or "remove" or "damage" or "both") || (!modern && strategy != "legacy"))
            throw new ArgumentException("Choose legacy, remove, damage or both on r14. Earlier protocols retain legacy.");
        string ablation = Get("--ablation", "none");
        if (modern && (groups.Contains("X") ? !SingleChanges.Contains(ablation) : ablation != "none"))
            throw new ArgumentException("For one r14 change use group X with --ablation " + string.Join("/", SingleChanges));
        if (modern && (Get("--broad-deaths", "true") != "true" || Get("--echo-always", "false") != "false" ||
            Get("--philosophers-restored", "false") != "false"))
            throw new ArgumentException("Historical r8/r9 experimental overrides do not belong in the r14 protocol.");
        if (modern && new[] { chars, policies, groups }.Any(a => a.Length == 0 || a.Distinct().Count() != a.Length))
            throw new ArgumentException("A non-empty unique list of characters, groups and policies is required.");
        var seeds = Array.IndexOf(args, "--seed-file") >= 0 ? List(File.ReadAllText(Get("--seed-file", ""))) : Array.IndexOf(args, "--seeds") >= 0 ? List(Get("--seeds", "")) : Enumerable.Range(1, int.Parse(Get("--count", "200"))).Select(i => "BR8" + i.ToString("D6")).ToArray();
        if (chars.Any(x => !new[] { "ironclad", "silent", "regent", "defect" }.Contains(x)) || policies.Any(x => !new[] { "greedy", "lookahead", "ruler1", "ruler2", "ruler3", "ruler4" }.Contains(x)) || groups.Any(x => !allowed.Contains(x))) throw new ArgumentException("Unknown character, policy or group");
        if (seeds.Length == 0 || seeds.Any(s => !System.Text.RegularExpressions.Regex.IsMatch(s, "^[A-Za-z0-9]{1,20}$")) || seeds.Select(SeedHelper.Canonicalize).Distinct().Count() != seeds.Length) throw new ArgumentException("Unique canonical seed list required");
        int ascension = int.Parse(Get("--ascension", "0"));
        if (modern && ascension is < 0 or > 10) throw new ArgumentException("Expected ascension 0 to 10.");
        int jobs = int.Parse(Get("--jobs", "1"));
        if (jobs != 1) throw new ArgumentException("Use --jobs 1: upstream CombatFactory uses process-wide scratch state; thread-parallel rules calls are not safe.");
        return new(chars, seeds, policies, groups, Path.GetFullPath(Get("--output", (modern ? "output/verification/balance-r14-" : "output/verification/balance-r8-") + DateTime.Now.ToString("yyyyMMdd"))), jobs, Get("--paired-elites", modern ? "false" : "true") == "true", int.Parse(Get("--max-actions", "5000")), int.Parse(Get("--max-turns", "150")), ascension, ablation, Get("--broad-deaths", "true") == "true", Get("--echo-always", "false") == "true", Get("--philosophers-restored", "false") == "true", Get("--observe-echo", "false") == "true", Get("--observe-philosophers", "false") == "true", rules, strategy);
    }
    internal static string ActiveAblation(string group, Options? options) =>
        options?.Rules != V14 ? options?.Ablation ?? "none" : group switch
        {
            "A" => "none",
            "R14" => "all",
            "X" when SingleChanges.Contains(options.Ablation) => options.Ablation,
            _ => throw new ArgumentException("Mixed or invalid r14 group")
        };
    internal static IDisposable? Laboratory(string group, Options? options = null)
    {
        string ablation = ActiveAblation(group, options);
        if (!new[]{"none","map","potions","encounters","cards","continuity","relics","events","potion-pool","potion-quota","reference-mode","mechanics","all"}.Contains(ablation)) throw new ArgumentException("Unknown ablation");
        bool Is(string name) => ablation == name || ablation == "all";
        return BalanceSimulationProfile.Use(group == "C"
            ? new(ReferenceMode: false, Continuity: false, ContentRevision: 8, AuditTurnDeaths: options?.Policies.Any(p => p.StartsWith("ruler")) ?? false, BroadTurnDeaths: options?.BroadDeaths ?? true)
            : group == "R" ? new(ReferenceMode: false, Continuity: false, ContentRevision: 8, MapReference: true, PotionReference: true, SourceFixes: true, PotionPoolFilter: false, PotionQuota: false, AuditTurnDeaths: true, BroadTurnDeaths: options?.BroadDeaths ?? true)
            : new(ReferenceMode: Is("reference-mode") ? false : null,
                Continuity: group == "B" || Is("continuity") ? false : null,
                ActEventEligibility: Is("continuity"), SourceFixes: ablation == "all",
                PreserveSourceOffers: Is("reference-mode"),
                OriginalMechanics: Is("mechanics"), EchoAlways: options?.EchoAlways ?? false,
                PhilosophersRestored: options?.PhilosophersRestored ?? false,
                MapReference: ablation == "map" ? false : Is("reference-mode") ? true : null, PotionReference: ablation == "potions" ? false : Is("reference-mode") ? true : null,
                OriginalEncounters: Is("encounters"), OriginalCards: Is("cards"),
                OriginalRelics: Is("relics"), OriginalEvents: Is("events"),
                PotionPoolFilter: Is("potion-pool") ? false : null, PotionQuota: Is("potion-quota") ? false : null,
                AuditTurnDeaths: options?.Policies.Any(p => p.StartsWith("ruler")) ?? false, BroadTurnDeaths: options?.BroadDeaths ?? true));
    }
    public static int Run(string[] args)
    {
        if (args.Contains("--self-test")) return BalanceChecks.Run(args);
        if (args.Contains("--p2-check")) return BalanceP2Checks.Run(args);
        var options = Parse(args);
        if (Directory.Exists(options.Output)) throw new IOException("Fresh output directory required: " + options.Output);
        Directory.CreateDirectory(options.Output);
        File.WriteAllLines(Path.Combine(options.Output, "seeds.txt"), options.Seeds, new UTF8Encoding(false));
        var cases = (from character in options.Characters from cohort in options.Groups from policy in options.Policies from seed in options.Seeds select (character, cohort, policy, seed)).ToArray();
        var results = new BalanceRun[cases.Length]; var timings = new double[cases.Length];
        int done = 0; var watch = Stopwatch.StartNew();
        BalanceJson.Write(Path.Combine(options.Output, "CONFIG.json"), new { schema = options.Rules == V14 ? 2 : 1, options, commandArguments = args, engine = options.Rules == V14 ? V14 : WuxiaRules.NinthVersion, framework = System.Runtime.InteropServices.RuntimeInformation.FrameworkDescription, policies = "greedy one-action; lookahead width=3 depth=2 plus one opponent turn; ruler1-3: public-derived resampled RNG; ruler4: faithful engine clones and actual isolated RNG", damageMetric = "sum of positive player HP decreases at existing engine observer boundaries, includes self-damage; per-combat net HP loss also reported", deterministicData = "runs.jsonl excludes wall-clock timing; execution metadata is separate" });
        if (options.Rules == V14)
            BalanceJson.Write(Path.Combine(options.Output, "profiles.json"), options.Groups.Select(g => Describe(g, options)));
        using var raw = new StreamWriter(Path.Combine(options.Output, "runs.jsonl"), false, new UTF8Encoding(false));
        for (int i = 0; i < cases.Length; i++)
        {
            var task = cases[i]; var timer = Stopwatch.StartNew();
            results[i] = Simulate(task.character, task.cohort, task.policy, task.seed, options);
            raw.WriteLine(JsonSerializer.Serialize(results[i], BalanceJson.Compact)); raw.Flush();
            timings[i] = timer.Elapsed.TotalSeconds;
            int count = Interlocked.Increment(ref done);
            if (count % 20 == 0 || count == cases.Length) Console.WriteLine($"{count}/{cases.Length} runs; elapsed {watch.Elapsed.TotalSeconds:F1}s; last {task.character}/{task.cohort}/{task.policy}/{task.seed}: {results[i].Outcome}");
        }
        raw.Dispose();
        BalanceJson.Write(Path.Combine(options.Output, "timings.json"), new { elapsedSeconds = watch.Elapsed.TotalSeconds, jobs = options.Jobs, secondsByRun = timings, groups = cases.Select((x,i) => new { x.character, x.cohort, x.policy, seconds = timings[i] }).GroupBy(x => new { x.character, x.cohort, x.policy }).Select(g => new { g.Key, totalWorkerSeconds = g.Sum(x => x.seconds), maxRunSeconds = g.Max(x => x.seconds) }) });
        if (options.Rules == V14)
            BalanceJson.Write(Path.Combine(options.Output, "outcomes.json"), results.Select((r,i) => new { run = r, seconds = timings[i] })
                .GroupBy(x => new { x.run.Character, x.run.Group, x.run.Policy, x.run.Ascension, x.run.Ablation, x.run.Strategy })
                .Select(g => new { g.Key, attempted = g.Count(), started = g.Count(x => x.run.Started == true),
                    completed = g.Count(x => x.run.Outcome is "victory" or "defeat"), errors = g.Count(x => x.run.Outcome == "error"),
                    limits = g.Count(x => x.run.Outcome == "limit"), totalWorkerSeconds = g.Sum(x => x.seconds) }));
        else BalanceReport.Write(options.Output, results, options, watch.Elapsed.TotalSeconds);
        Console.WriteLine(JsonSerializer.Serialize(new { passed = results.All(x => x.Error is null && x.Outcome is not "limit"), runs = results.Length, seconds = watch.Elapsed.TotalSeconds, sha256 = Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(Path.Combine(options.Output, "runs.jsonl")))).ToLowerInvariant() }));
        return results.Any(r => r.Error is not null || r.Outcome == "limit") ? 2 : 0;
    }
    internal static object Describe(string group, Options options)
    {
        using var profile = RunProfile.Use(RunProfile.For(options.Characters[0], 14, options.Ascension));
        using var laboratory = Laboratory(group, options);
        using var strategy = BalanceStrategy.Use(options.Strategy);
        return new
        {
            group, ablation = ActiveAblation(group, options), options.Rules, options.Strategy, options.Ascension,
            BalanceStrategy.FixRemoval, BalanceStrategy.FixIncoming,
            RunProfile.Current.AdaptationRevision, RunProfile.Current.ReferenceMode,
            WuxiaRules.Continuity, WuxiaRules.Mechanics, WuxiaRules.PhilosophersRestored, WuxiaRules.EchoAlways,
            WuxiaRules.PlayLifecycle, WuxiaRules.InstanceResolution, WuxiaRules.SpoilsRedemption,
            BalanceSimulationProfile.SourceFixes, BalanceSimulationProfile.SourceEventOffers,
            BalanceSimulationProfile.ActEventEligibility, BalanceSimulationProfile.MapReference,
            BalanceSimulationProfile.PotionReference, BalanceSimulationProfile.PotionPoolFilter,
            BalanceSimulationProfile.PotionQuota, BalanceSimulationProfile.OriginalEncounters,
            BalanceSimulationProfile.OriginalCards, BalanceSimulationProfile.OriginalRelics,
            BalanceSimulationProfile.OriginalEvents, BalanceSimulationProfile.BroadTurnDeaths,
            BalanceSimulationProfile.AuditTurnDeaths
        };
    }

    internal static BalanceRun Simulate(string character, string group, string policy, string seed, Options options)
    {
        using var profile = RunProfile.Use(RunProfile.For(character, group is "C" or "R" ? 0 : WuxiaRules.Revision(options.Rules), options.Ascension));
        using var laboratory = Laboratory(group, options);
        using var strategy = BalanceStrategy.Use(options.Strategy);
        bool modern = options.Rules == V14;
        var run = new BalanceRun { Character = character, Group = group, Policy = policy, Seed = seed, Ascension = options.Ascension, Ablation = ActiveAblation(group, options), BroadDeaths = options.BroadDeaths };
        if (modern) { run.Schema = 2; run.Rules = options.Rules; run.Strategy = options.Strategy; run.Started = false; }
        if (options.ObserveEcho) { run.EchoOpportunities = []; run.EchoArrivals = []; }
        if (options.ObservePhilosophers) run.PhilosopherObservations = [];
        var engine = new RunEngine(); BalanceFight? fight = null;
        try
        {
            engine.Reset(seed);
            if (modern) run.Started = true;
            run.GeneratedRooms = engine.State.Acts.Select(a => new { a.Act, a.NormalEncounters, a.EliteEncounters, a.BossEncounterId }).ToArray();
            run.GeneratedEncounters = engine.State.Acts.SelectMany(a => a.NormalEncounters.Concat(a.EliteEncounters).Append(a.BossEncounterId)).Distinct().Order().ToArray();
            for (int n = 0; n < options.MaxActions; n++)
            {
                var s = engine.State; run.ReachedActs[s.CurrentActIndex] = true;
                if (s.Phase == RunPhase.Complete) { run.Won = s.LastPlayerWon && s.CurrentActIndex == s.Acts.Count - 1 && (s.Continuity is null || s.Continuity.Outcome == "victory"); run.Outcome = run.Won ? "victory" : "defeat"; break; }
                if (s.Phase == RunPhase.Combat && s.ActiveCombat!.Turn >= options.MaxTurns) { run.Outcome = "limit"; break; }
                var move = policy.StartsWith("ruler") ? RulerPolicy.Choose(engine, run) : BalancePolicy.Choose(engine, run);
                if (s.Phase != RunPhase.Combat)
                {
                    var legal = BalancePolicy.Legal(engine); run.Decisions.Add(new(s.Phase.ToString(), $"act:{s.CurrentActIndex+1};floor:{s.Floor};event:{s.EventId};position:{s.CurrentMapCoord};selected:{(s.Phase==RunPhase.Map?s.MapOptionCoords[move.Action]:null)}", legal.Select(i => BalancePolicy.Label(s, i)).ToArray(), BalancePolicy.Label(s, move.Action)));
                }
                if (options.ObservePhilosophers && s.EventId == RunConstants.EventColorfulPhilosophers && s.Phase is RunPhase.Event or RunPhase.CardReward)
                {
                    var offers = engine.ColorfulPhilosopherOffers();
                    run.PhilosopherObservations!.Add(new { actionIndex = run.Actions.Count, act = s.CurrentActIndex+1, s.Floor, phase = s.Phase.ToString(), s.EventPage,
                        doors = offers.Select(o => new { o.Key, allowedCards = o.Cards.Count(RunRewardGenerator.IsAllowedSolo) }),
                        selectedAction = move.Action, selectedDoor = s.Phase == RunPhase.Event && move.Action < offers.Length ? offers[move.Action].Key : null,
                        rewardCards = s.RewardCards.ToArray(), pendingOffers = s.PendingCardOffers.Select(a=>a.ToArray()).ToArray(),
                        selectedCard = s.Phase == RunPhase.CardReward && move.Action < s.RewardCards.Length ? (int?)s.RewardCards[move.Action] : null });
                }
                var previous = s.Phase; int previousAct = s.CurrentActIndex;
                // A matched original-encounter branch uses an exact pre-entry copy; it
                // never supplies observations or RNG draws back to the played run.
                RunEngine? branch = options.PairedElites && group == "A" && previous == RunPhase.Map ? engine.Clone() : null;
                int scheduled = previous == RunPhase.Map ? s.MapChoices[move.Action] : 0;
                int oldHp = s.ActiveCombat?.PlayerHp ?? s.PlayerHp;
                var before = previous == RunPhase.Combat ? s.ActiveCombat : null;
                int observedHp = oldHp, loss = 0;
                CombatEngine.ReferenceObserver = (_, c, _) =>
                {
                    if (modern && before != null && !ReferenceEquals(before, c)) return;
                    loss += Math.Max(0, observedHp - c.PlayerHp); observedHp = c.PlayerHp;
                };
                BalanceSimulationProfile.DeathObserver = d => run.TurnStartDeaths.Add(d);
                BalanceSimulationProfile.EchoObserver = options.ObserveEcho ? run.EchoOpportunities!.Add : null;
                try { if (engine.Step(move.Action, move.Target, out _, out _, out _) != 0) throw new InvalidOperationException("Legal action rejected: " + move); }
                finally { CombatEngine.ReferenceObserver = null; BalanceSimulationProfile.DeathObserver = null; BalanceSimulationProfile.EchoObserver = null; }
                run.Actions.Add(move);
                s = engine.State;
                if (options.ObserveEcho && previous == RunPhase.Map && s.Phase == RunPhase.Event
                    && s.Continuity?.StoryFloor == s.Floor && s.Continuity.ActiveStory.StartsWith("echo:"))
                    run.EchoArrivals!.Add(new { act = s.CurrentActIndex+1, s.Floor, key = s.Continuity.ActiveStory, s.EventId });
                fight = RecordFight(run, fight, s, previous, before, previousAct, scheduled, observedHp, loss, out bool opened);
                if (opened && fight != null)
                {
                    if (fight.CounterSelected && branch is not null)
                    {
                        try
                        {
                            using var noContinuity = BalanceSimulationProfile.Use(new(Continuity: false));
                            if (branch.Step(move.Action, move.Target, out _, out _, out _) != 0 || branch.State.Phase != RunPhase.Combat) throw new InvalidOperationException("Paired branch did not enter combat");
                            if (branch.State.ActiveCombat!.EncounterId != fight.ScheduledEncounter) throw new InvalidOperationException("Scheduled encounter mismatch");
                            var counterfactual = PlayFight(branch, run, options); fight.ScheduledCounterfactualLoss = counterfactual.loss; fight.ScheduledCounterfactualTurns = counterfactual.turns; fight.ScheduledCounterfactualWon = counterfactual.won;
                        }
                        catch (Exception ex) when (ex is not OutOfMemoryException) { fight.CounterfactualError = ex.ToString(); }
                    }
                }
                if (s.CurrentActIndex != previousAct) run.ActEndHp[previousAct] ??= s.PlayerHp;
            }
            if (run.Outcome == "") { run.Outcome = engine.State.Phase == RunPhase.Complete ? engine.State.LastPlayerWon ? "victory" : "defeat" : "limit"; run.Won = run.Outcome == "victory"; }
        }
        catch (Exception ex) when (ex is not OutOfMemoryException) { run.Outcome = "error"; run.Error = ex.ToString(); }
        finally { CombatEngine.ReferenceObserver = null; BalanceSimulationProfile.DeathObserver = null; BalanceSimulationProfile.EchoObserver = null; }
        var state = engine.State;
        run.FailureContext = new { phase = state.Phase.ToString(), state.EventId, state.EventPage, state.Ancient, state.NeowOptions, state.PendingSelectionKind,
            deck = state.Deck.Select(c => new { c.DefId, c.Upgraded }), hand = state.ActiveCombat?.Hand.Select(c => new { c.DefId, c.Upgraded }),
            enemies = state.ActiveCombat?.Enemies.Select(e => new { e.DefId, e.Hp, e.MaxHp, buffs = e.Buffs.ToArray() }) };
        run.StopAct = state.CurrentActIndex + 1; run.StopFloor = state.Floor; run.StopStation = state.CurrentMapCoord.Row + 1;
        run.FinalHp = state.Phase == RunPhase.Combat ? state.ActiveCombat?.PlayerHp ?? state.PlayerHp : state.PlayerHp;
        run.DeckSize = state.Deck.Count; run.Relics = state.Relics.Count; run.Gold = state.ActiveCombat is not null && state.Phase == RunPhase.Combat ? state.ActiveCombat.PlayerGold : state.Gold;
        run.FinalDeck = state.Deck.Select(c => c.DefId).ToArray(); run.FinalRelics = state.Relics.Select(r => r.DefId).ToArray(); run.Echoes = state.Continuity?.Echoes.Select(e => e.Key).ToArray() ?? [];
        if (options.ObserveEcho) run.EchoDetails = state.Continuity?.Echoes.ToArray() ?? [];
        run.EchoCountsByLine = new[]{"family","school","transport","informer"}.ToDictionary(line=>line,line=>run.Echoes.Count(e=>e.Split(':')[1]==line));
        run.RngEnd = state.Rng.GetType().GetProperties().Where(p => p.PropertyType == typeof(GameRng)).Select(p => { var rng = (GameRng)p.GetValue(state.Rng)!; return new { stream = p.Name, rng.RawSeed, rng.CallCount }; }).ToArray();
        if (run.Won)
        {
            var export = VictoryExport(run, options);
            string folder = Path.Combine(options.Output, export.Folder); Directory.CreateDirectory(folder);
            BalanceJson.Write(Path.Combine(folder, $"{character}-{group}-{policy}-{options.Ascension}-{seed}.json"), export.Contents);
        }
        return run;
    }

    // Experimental switches cannot be replayed by the shipping game. Keep
    // research moves outside save format. Retain historical r8/r9 exports.
    internal static (string Folder, object Contents) VictoryExport(BalanceRun run, Options options)
    {
        if (options.Rules == V14 && (run.Group != "A" || run.Ablation != "none"))
            return ("research-winning-moves", new
            {
                format = "kgame-balance-study-v1", researchOnly = true,
                experiment = new { engine = options.Rules, run.Character, run.Seed, run.Ascension,
                    run.Group, run.Ablation, run.Policy, run.Strategy },
                moves = run.Actions
            });

        return ("winning-actions", new { schema = 1, run.Character, run.Seed,
            rules = run.Group is "C" or "R" ? WuxiaRules.LegacyVersion : options.Rules,
            ascension = options.Ascension, actions = run.Actions, seenActs = Array.Empty<int>(), routeVisits = Array.Empty<object>(), nemesis = new { id = (string?)null, encounters = Array.Empty<object>() }, shopStock = (object?)null,
            eventOrigin = (object?)null, receipt = "", initialContinuity = (object?)null, storyReads = Array.Empty<int>() });
    }
    // A10 enters the second boss inside the same accepted action. Phase
    // remains Combat, so finish the previous instance before opening its successor.
    // The historical protocol keeps its original observations for reproduction.
    internal static BalanceFight? RecordFight(BalanceRun run, BalanceFight? fight, RunState s,
        RunPhase previous, CombatState? before, int previousAct, int scheduled, int observedHp, int loss,
        out bool opened)
    {
        bool modern = run.Rules == V14;
        bool chained = modern && previous == RunPhase.Combat && s.Phase == RunPhase.Combat
            && before != null && !ReferenceEquals(before, s.ActiveCombat);
        if (previous == RunPhase.Combat && fight != null)
        {
            var ended = chained ? before! : s.ActiveCombat!;
            loss += Math.Max(0, observedHp - ended.PlayerHp);
            fight.HpLoss += loss;
            fight.HpEnd = ended.PlayerHp;
            fight.NetHpLoss = fight.HpStart - ended.PlayerHp;
            fight.Turns = ended.Turn + 1;
            if (s.Phase != RunPhase.Combat || chained)
            {
                fight.Finished = true;
                fight.Won = chained || s.LastPlayerWon;
                if (fight.Type == "elite") fight.MemoryAfter = s.Continuity?.Memory ?? "";
                if (fight.Type == "boss" && fight.Won && !chained) run.ActEndHp[previousAct] = ended.PlayerHp;
                fight = null;
            }
        }
        opened = (previous != RunPhase.Combat || chained) && s.Phase == RunPhase.Combat;
        if (!opened) return fight;

        var c = s.ActiveCombat!;
        string type = s.LastResolvedRoomType == RunConstants.NodeBoss ? "boss"
            : s.LastResolvedRoomType == RunConstants.NodeElite ? "elite" : "normal";
        if (type == "elite" && scheduled <= 0)
            scheduled = s.EliteEncounterSequence[Math.Max(0, s.EliteEncountersVisited - 1) % s.EliteEncounterSequence.Length];
        fight = new()
        {
            Act = s.CurrentActIndex + 1, Floor = s.Floor, Station = s.CurrentMapCoord.Row + 1,
            Type = type, Encounter = c.EncounterId, ScheduledEncounter = scheduled > 0 ? scheduled : c.EncounterId,
            HpStart = c.PlayerHp, Preparation = type == "elite" ? s.Continuity?.ActivePreparation ?? "" : "",
            Disrupted = type == "elite" && (s.Continuity?.ActiveDisruption ?? false)
        };
        fight.CounterSelected = type == "elite" && fight.Preparation != "" && !fight.Disrupted && fight.Encounter != fight.ScheduledEncounter;
        if (type == "boss")
        {
            if (modern) fight.BossOrdinal = 1 + run.Combats.Count(f => f.Type == "boss" && f.Act == fight.Act);
            if (!modern || fight.BossOrdinal == 1) run.BossEntryHp[s.CurrentActIndex] = c.PlayerHp;
            run.LastBossAction = run.Actions.Count;
        }
        run.Combats.Add(fight);
        return fight;
    }

    private static (int loss, int turns, bool won) PlayFight(RunEngine engine, BalanceRun parent, Options options)
    {
        var fake = new BalanceRun { Seed = parent.Seed, Policy = parent.Policy };
        fake.Actions.AddRange(parent.Actions); int loss = 0;
        for (int i = 0; i < 1200 && engine.State.Phase == RunPhase.Combat; i++)
        {
            var c = engine.State.ActiveCombat!; if (c.Turn >= options.MaxTurns) throw new InvalidOperationException("Paired fight turn limit");
            var move = options.Rules == V14 && fake.Policy.StartsWith("ruler")
                ? RulerPolicy.Choose(engine, fake) : BalancePolicy.Choose(engine, fake);
            int hp = c.PlayerHp;
            CombatEngine.ReferenceObserver = (_, next, _) => { loss += Math.Max(0, hp - next.PlayerHp); hp = next.PlayerHp; };
            
                try { if (engine.Step(move.Action, move.Target, out _, out _, out _) != 0) throw new InvalidOperationException("Paired move rejected"); }
            finally { CombatEngine.ReferenceObserver = null; BalanceSimulationProfile.DeathObserver = null; BalanceSimulationProfile.EchoObserver = null; }
            loss += Math.Max(0, hp - engine.State.ActiveCombat!.PlayerHp); fake.Actions.Add(move);
        }
        if (engine.State.Phase == RunPhase.Combat) throw new InvalidOperationException("Paired action limit");
        return (loss, engine.State.ActiveCombat!.Turn + 1, engine.State.LastPlayerWon);
    }
}
