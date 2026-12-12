using System.Text.Json;
using System.Text.Json.Nodes;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;

namespace KGame.Runtime;

// Fixed exercises over the production engine. Only initial conditions and lesson
// transitions live here; all card, event, memory and support effects use real rules.
public sealed class FeaturePractice : IPractice
{
    public string Id { get; } = Guid.NewGuid().ToString("N");
    public string Course { get; }
    public string Character => Course == "regent" ? "regent" : Course == "prepared" ? "defect" : "ironclad";
    public int Revision => history.Count;
    readonly List<PracticeCommand> history = [];
    readonly Dictionary<string, int> metrics = [];
    Session session;
    string stage;
    int answer = -1, scheduled, selected;
    JourneyCarry? earnedMemory;
    CombatState Fight => session.Engine.State.ActiveCombat!;
    RunState Run => session.Engine.State;
    static int Card(string name) => Data.Cards.FindId(name) ?? throw new InvalidOperationException(name);
    static CardInstance Make(string name, bool upgraded = false) => new(Card(name), upgraded);

    public FeaturePractice(string course)
    {
        if (course is not ("regent" or "prepared" or "causality")) throw new ArgumentException("Unknown practice");
        Course = course; session = Fresh();
        stage = course == "regent" ? "r_gain" : course == "prepared" ? "p_place" : "c_choice";
        if (course == "regent") Setup([Make("Venerate"), Make("GatherLight"), Make("DefendRegent")], [Make("FallingStar"), Make("DefendRegent"), Make("StrikeRegent"), Make("DefendRegent"), Make("StrikeRegent")]);
        if (course == "prepared") Setup([Make("Zap"), Make("Defragment"), Make("DefendDefect")], [Make("Dualcast"), Make("DefendDefect"), Make("StrikeDefect"), Make("DefendDefect"), Make("StrikeDefect")]);
        if (course == "causality") RootEvent();
    }
    Session Fresh()
    {
        var s = new Session(Character, "PRACTICE" + Course.ToUpperInvariant(), WuxiaRules.EighthVersion); s.Engine.Reset(s.Seed); return s;
    }
    void Setup(List<CardInstance> hand, List<CardInstance>? draw = null)
    {
        session = Fresh();
        for (var n = 0; n < 40 && Run.Phase != RunPhase.Combat; n++)
        {
            var mask = new int[RunConstants.MaxActions]; session.Engine.WriteActionMask(mask);
            var a = Run.Phase == RunPhase.BundleSelect && Run.SelectedBundle >= 0 ? 2 : Array.FindIndex(mask, x => x != 0);
            if (a < 0) throw new InvalidOperationException("Practice opening unavailable");
            session.Engine.Step(a, -1, out _, out _, out _);
        }
        Run.Continuity = null; Run.Relics = []; Fight.Relics = []; Fight.PlayerBuffs = [];
        Run.PlayerHp = Fight.PlayerHp = 75; Run.PlayerMaxHp = Fight.PlayerMaxHp = 75;
        Run.PotionSlots = new int[Run.PotionSlots.Length]; Fight.PotionSlots = new int[Fight.PotionSlots.Length];
        Fight.Energy = Fight.MaxEnergy = 3; Fight.Stars = 0; Fight.PlayerBlock = 0;
        Fight.Orbs = []; Fight.BaseOrbSlots = Fight.OrbCapacity = Course == "prepared" ? 3 : 0;
        Fight.Hand = hand; Fight.DrawPile = draw ?? Enumerable.Range(0, 5).Select(_ => Make(Character == "regent" ? "DefendRegent" : "StrikeDefect")).ToList();
        Fight.DiscardPile = []; Fight.ExhaustPile = []; Fight.ForgetDrawOrder(); Run.Deck = [..Fight.Hand, ..Fight.DrawPile];
        Fight.Enemies = [new EnemyState { DefId = 34, Hp = 500, MaxHp = 500, Slot = 0, CurrentIntent = new(IntentType.Attack, 0) }];
    }
    void RootEvent(bool independent = false)
    {
        session = Fresh();
        if (independent) JourneyContinuityRules.Inherit(Run, earnedMemory);
        Run.Floor = 5; RunNonCombatEffects.BeginEvent(Run, RunConstants.EventThisOrThat);
    }
    void EchoEvent()
    {
        if (Run.CurrentActIndex == 0) session.Engine.EnterNextAct(); Run.Floor = 16;
        // A declared time jump guarantees this one reunion for the exercise. Its
        // consequence is still recorded by the actual event/continuity rules.
        Run.Continuity!.PendingStory = "echo:family:shelter";
        RunNonCombatEffects.BeginEvent(Run, JourneyContinuityRules.EchoCarrier("echo:family:shelter"));
    }
    void Elite()
    {
        Run.LastResolvedRoomType = Run.CurrentNodeType = RunConstants.NodeElite; Run.Floor += 2;
        scheduled = Run.EliteEncounterSequence.First();
        var deck = Enumerable.Range(0, 8).Select(_ => Card("StrikeIronclad")).ToArray();
        session.Engine.StartCombat(deck, scheduled, [], 75, 75, new int[RunConstants.PotionSlotCapacity], 99);
        selected = Fight.EncounterId;
        Fight.Hand = Enumerable.Range(0, 6).Select(_ => Make("StrikeIronclad")).ToList();
        Fight.DrawPile = Enumerable.Range(0, 2).Select(_ => Make("StrikeIronclad")).ToList(); Fight.DiscardPile = []; Fight.ExhaustPile = []; Fight.ForgetDrawOrder();
        Fight.PlayerBuffs = []; Fight.Relics = []; Fight.Energy = Fight.MaxEnergy = 6;
        foreach (var e in Fight.Enemies) { e.Hp = e.MaxHp = 6; e.Block = 0; e.Buffs = []; }
    }
    int[] Legal()
    {
        var mask = new int[RunConstants.MaxActions]; session.Engine.WriteActionMask(mask); return Enumerable.Range(0, mask.Length).Where(i => mask[i] != 0).ToArray();
    }
    string? FocusCard => stage switch {
        "r_gain" => "VENERATE", "r_spend" => "FALLING_STAR", "r_forge" or "r_forge_again" => "REFINE_BLADE", "r_blade" => "SOVEREIGN_BLADE",
        "p_place" or "p_order_one" or "p_order_three" or "p_focus_place" => "ZAP", "p_evoke" => "DUALCAST", "p_focus" => "DEFRAGMENT", "p_order_two" or "p_overflow" => "COOLHEADED", _ => null };
    int[] Allowed()
    {
        var legal = Legal(); var c = Run.Phase == RunPhase.Combat ? Fight : null;
        if (FocusCard is {} key) return legal.Where(i => i < c!.Hand.Count && Data.Cards.Get(c.Hand[i].DefId).Entry == key).Take(1).ToArray();
        if (stage is "r_hold" or "r_forge_hold" or "p_passive" or "p_focus_end") return legal.Where(i => i == c!.Hand.Count).ToArray();
        if (stage is "r_challenge" or "p_challenge") return legal;
        if (stage is "c_first_fight" or "c_rematch") return legal.Where(i => i < c!.Hand.Count && Data.Cards.Get(c.Hand[i].DefId).StrikeTag).ToArray();
        if (stage == "c_choice") return legal.Where(i => i == 1).ToArray();
        if (stage == "c_reunion") return legal.Where(i => i == 0).ToArray();
        if (stage is "c_try_choice" or "c_try_reunion") return legal;
        return [];
    }
    void Challenge()
    {
        answer = -1;
        if (Course == "regent") { Setup([Make("FallingStar"), Make("Venerate"), Make("GatherLight")]); stage = "r_challenge"; }
        else if (Course == "prepared") { Setup([Make("Coolheaded"), Make("Zap"), Make("Dualcast")]); stage = "p_challenge"; }
        else { RootEvent(true); stage = "c_try_choice"; }
    }
    void Continue()
    {
        switch (stage)
        {
            case "r_held": stage = "r_spend"; break;
            case "r_spent": Setup([Make("RefineBlade"), Make("RefineBlade"), Make("DefendRegent")]); stage = "r_forge"; break;
            case "r_forged": stage = "r_forge_again"; break;
            case "r_grown": stage = "r_forge_hold"; break;
            case "r_blade_ready": stage = "r_blade"; break;
            case "r_hit": Challenge(); break;
            case "p_passive_seen": stage = "p_evoke"; break;
            case "p_evoked": Setup([Make("Zap"), Make("Defragment"), Make("DefendDefect")]); stage = "p_focus_place"; break;
            case "p_focused": stage = "p_focus_end"; break;
            case "p_focus_seen": Setup([Make("Zap", true), Make("Coolheaded"), Make("Zap"), Make("Coolheaded")]); stage = "p_order_one"; break;
            case "p_overflow_seen": Challenge(); break;
            case "c_fact": Elite(); stage = "c_first_fight"; break;
            case "c_memory": session.Engine.EnterNextAct(); Elite(); stage = "c_rematch"; break;
            case "c_prepared": EchoEvent(); stage = "c_reunion"; break;
            case "c_support": Elite(); stage = "c_disrupted"; break;
            case "c_disrupted": earnedMemory = Run.Continuity!.Carry(); Challenge(); break;
            case "c_try_fact": EchoEvent(); stage = "c_try_reunion"; break;
            case "c_try_support": Elite(); stage = Run.Continuity!.ActiveDisruption && selected == scheduled && !Run.Continuity.BlockPreparation ? "c_done" : "c_failed"; break;
            default: throw new InvalidOperationException("请先完成当前操作。");
        }
    }
    public void Apply(PracticeCommand command)
    {
        if (history.Count >= 400) throw new InvalidOperationException("练习记录已满，请重新开始。");
        if (command.Kind == "continue") Continue();
        else if (command.Kind == "retry" && stage is "r_failed" or "p_failed" or "c_failed") Challenge();
        else if (command.Kind == "answer" && stage == "p_order_question" && command.Value is 0 or 1)
        { answer = command.Value; if (answer == 0) stage = "p_overflow"; }
        else if (command.Kind == "move")
        {
            if (!Allowed().Contains(command.Action)) throw new InvalidOperationException("请先完成当前练习目标。");
            var c = Run.Phase == RunPhase.Combat ? Fight : null; var end = c != null && command.Action == c.Hand.Count;
            var card = c != null && command.Action < c.Hand.Count ? Data.Cards.Get(c.Hand[command.Action].DefId).Entry : "";
            var old = stage; var enemyHp = c?.Enemies.Sum(e => e.Hp) ?? 0; var stars = c?.Stars ?? 0;
            session.Apply(command.Action, command.Target);
            if (Run.Phase == RunPhase.Combat && end && Course != "causality") foreach (var e in Fight.Enemies) e.CurrentIntent = new(IntentType.Attack, 0);
            switch (old)
            {
                case "r_gain": metrics["stars"] = Fight.Stars; stage = "r_hold"; break;
                case "r_hold": metrics["held"] = Fight.Stars; stage = "r_held"; break;
                case "r_spend": metrics["paid"] = stars - Fight.Stars; metrics["damage"] = enemyHp - Fight.Enemies.Sum(e => e.Hp); stage = "r_spent"; break;
                case "r_forge": metrics["bladeBefore"] = 10; metrics["blade"] = 10 + Fight.Hand.First(x => x.DefId == Card("SovereignBlade")).BonusDamage; stage = "r_forged"; break;
                case "r_forge_again": metrics["bladeBefore"] = metrics["blade"]; metrics["blade"] = 10 + Fight.Hand.First(x => x.DefId == Card("SovereignBlade")).BonusDamage; stage = "r_grown"; break;
                case "r_forge_hold": stage = "r_blade_ready"; break;
                case "r_blade": metrics["damage"] = enemyHp - Fight.Enemies.Sum(e => e.Hp); stage = "r_hit"; break;
                case "r_challenge" when end: metrics["left"] = Fight.Stars; metrics["damage"] = 500 - Fight.Enemies.Sum(e => e.Hp); stage = metrics["left"] >= 1 && metrics["damage"] > 0 ? "r_done" : "r_failed"; break;
                case "p_place": stage = "p_passive"; break;
                case "p_passive": metrics["passive"] = enemyHp - Fight.Enemies.Sum(e => e.Hp); stage = "p_passive_seen"; break;
                case "p_evoke": metrics["evoked"] = enemyHp - Fight.Enemies.Sum(e => e.Hp); stage = "p_evoked"; break;
                case "p_focus_place": stage = "p_focus"; break;
                case "p_focus": stage = "p_focused"; break;
                case "p_focus_end": metrics["focused"] = enemyHp - Fight.Enemies.Sum(e => e.Hp); stage = "p_focus_seen"; break;
                case "p_order_one": stage = "p_order_two"; break;
                case "p_order_two": stage = "p_order_three"; break;
                case "p_order_three": stage = "p_order_question"; break;
                case "p_overflow": metrics["overflowDamage"] = enemyHp - Fight.Enemies.Sum(e => e.Hp); stage = "p_overflow_seen"; break;
                case "p_challenge" when end || card == "DUALCAST": metrics["block"] = Fight.PlayerBlock; stage = !end && Fight.PlayerBlock > 0 && Fight.Orbs.Count == 1 && Fight.Orbs[0].Type == OrbType.Lightning ? "p_done" : "p_failed"; break;
                case "c_choice": stage = "c_fact"; break;
                case "c_first_fight" when Run.Phase != RunPhase.Combat: stage = "c_memory"; break;
                case "c_rematch" when Run.Phase != RunPhase.Combat: stage = "c_prepared"; break;
                case "c_reunion": stage = "c_support"; break;
                case "c_try_choice": stage = Run.Continuity!.Facts.Any(f => f.Chain == "family" && f.Helped) ? "c_try_fact" : "c_failed"; break;
                case "c_try_reunion": stage = Run.Continuity!.BlockPreparation ? "c_try_support" : "c_failed"; break;
            }
        }
        else throw new InvalidOperationException("此练习操作当前不可用。");
        history.Add(command);
    }
    public object View()
    {
        var v = JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!.AsObject();
        v["id"] = Id; v["revision"] = Revision; v["actions"] = JsonSerializer.SerializeToNode(Allowed()); v["potionActions"] = new JsonArray();
        v["practice"] = JsonSerializer.SerializeToNode(new { schema = 1, course = Course, stage, answer, metrics, scheduled, selected, history }, RunApi.Json);
        return v;
    }
}
