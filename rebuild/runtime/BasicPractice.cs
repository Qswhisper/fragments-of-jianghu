using System.Text.Json;
using System.Text.Json.Nodes;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;

namespace KGame.Runtime;

public record PracticeCommand(string Kind, int Action = -1, int Target = -1, int Value = -1);
public record PracticeRequest(PracticeCommand[]? Commands = null, string Course = "basic");
public record PracticeStepRequest(string Id, int Revision, string Kind, int Action = -1, int Target = -1, int Value = -1);

// A fixed, isolated exercise. Cards, costs, damage, turns, shuffle and rewards all
// execute through Session.Apply. No ordinary run, balance or RNG path is changed.
public interface IPractice
{
    string Id { get; }
    string Character { get; }
    int Revision { get; }
    void Apply(PracticeCommand command);
    object View();
}

public sealed class BasicPractice : IPractice
{
    public string Character => "ironclad";
    public string Id { get; } = Guid.NewGuid().ToString("N");
    public int Revision => history.Count;
    readonly List<PracticeCommand> history = [];
    Session session;
    string stage = "attack";
    int hpBefore = 80, enemyBefore, lost, dealt, beforeDeck = 8, answer = -1;
    string feedback = "";
    static int Card(string name) => Data.Cards.FindId(name) ?? throw new InvalidOperationException(name);
    static CardInstance Make(string name) => new(Card(name), false);

    public BasicPractice() => session = Fight(false);

    static Session Fight(bool challenge, List<CardInstance>? deck = null, int hp = 80)
    {
        var s = new Session("ironclad", "PRACTICEBASIC", WuxiaRules.EighthVersion);
        s.Engine.Reset(s.Seed);
        for (var i = 0; i < 40 && s.Engine.State.Phase != RunPhase.Combat; i++)
        {
            var mask = new int[RunConstants.MaxActions]; s.Engine.WriteActionMask(mask);
            var a = s.Engine.State.Phase == RunPhase.BundleSelect && s.Engine.State.SelectedBundle >= 0 ? 2 : Array.FindIndex(mask, x => x != 0);
            if (a < 0) throw new InvalidOperationException("Practice combat unavailable");
            s.Engine.Step(a, -1, out _, out _, out _);
        }
        var r = s.Engine.State; var c = r.ActiveCombat ?? throw new InvalidOperationException("Practice combat missing");
        r.Continuity = null; r.Relics = []; c.Relics = []; r.PotionSlots = new int[r.PotionSlots.Length]; c.PotionSlots = new int[c.PotionSlots.Length];
        r.PlayerHp = c.PlayerHp = hp; r.PlayerMaxHp = c.PlayerMaxHp = 80; c.PlayerBlock = 0; c.PlayerBuffs = [];
        c.Energy = c.MaxEnergy = 3; c.Stars = 0; c.Orbs = []; c.OrbCapacity = c.BaseOrbSlots = 0;
        r.Deck = deck ?? Enumerable.Range(0, 8).Select(i => Make(i % 2 == 0 ? "StrikeIronclad" : "DefendIronclad")).ToList();
        c.Hand = challenge ? [Make("DefendIronclad"), Make("StrikeIronclad"), Make("DefendIronclad")] : [Make("StrikeIronclad"), Make("DefendIronclad"), Make("StrikeIronclad")];
        c.DrawPile = challenge ? [Make("StrikeIronclad"), Make("StrikeIronclad"), Make("DefendIronclad"), Make("DefendIronclad"), Make("StrikeIronclad")] : [Make("DefendIronclad"), Make("StrikeIronclad"), Make("DefendIronclad"), Make("StrikeIronclad"), Make("DefendIronclad")];
        c.DiscardPile = []; c.ExhaustPile = []; c.ForgetDrawOrder();
        c.Enemies = [new EnemyState { DefId = 34, Hp = challenge ? 12 : 30, MaxHp = challenge ? 12 : 30, Slot = 0, CurrentIntent = new(IntentType.Attack, challenge ? 9 : 8) }];
        return s;
    }

    int[] Allowed()
    {
        var c = session.Engine.State.ActiveCombat;
        var mask = new int[RunConstants.MaxActions]; session.Engine.WriteActionMask(mask);
        var legal = Enumerable.Range(0, mask.Length).Where(i => mask[i] != 0);
        return stage switch
        {
            "attack" => legal.Where(i => i < c!.Hand.Count && Data.Cards.Get(c.Hand[i].DefId).StrikeTag).Take(1).ToArray(),
            "block" => legal.Where(i => i < c!.Hand.Count && Data.Cards.Get(c.Hand[i].DefId).DefendTag).ToArray(),
            "end" or "cycle" => legal.Where(i => i == c!.Hand.Count).ToArray(),
            "challenge" => legal.ToArray(),
            "finish" => legal.Where(i => i < c!.Hand.Count && Data.Cards.Get(c.Hand[i].DefId).StrikeTag).ToArray(),
            "loot" => legal.Where(i => i == 0).ToArray(),
            "reward" => [0],
            "newcard" => legal.Where(i => i < c!.Hand.Count && c.Hand[i].DefId == Card("IronWave")).ToArray(),
            _ => []
        };
    }

    public void Apply(PracticeCommand command)
    {
        if (history.Count >= 400) throw new InvalidOperationException("练习记录已满，请重新开始基础练习。");
        switch (command.Kind)
        {
            case "answer" when stage == "predict" && command.Value is 0 or 3 or 8:
                answer = command.Value;
                feedback = answer == 3 ? "预测正确。现在结束回合，看看实际结算。" : "架势先挡住 5 点，余下的 3 点才会扣气血。请再选一次。";
                if (answer == 3) stage = "end";
                break;
            case "continue" when stage == "settled": stage = "cycle"; break;
            case "continue" when stage == "recycled":
                session = Fight(true); stage = "challenge"; hpBefore = session.Engine.State.ActiveCombat!.PlayerHp; enemyBefore = 12; lost = dealt = 0; break;
            case "retry" when stage == "failed":
                session = Fight(true); stage = "challenge"; hpBefore = 80; enemyBefore = 12; lost = dealt = 0; break;
            case "continue" when stage == "passed": stage = "finish"; break;
            case "continue" when stage == "next":
                var deck = session.Engine.State.Deck.ToList(); var hp = session.Engine.State.PlayerHp;
                session = Fight(false, deck, hp);
                var fight = session.Engine.State.ActiveCombat!;
                // The newly acquired card is put in this lesson's opening hand. The
                // complete nine-card deck is partitioned exactly once across piles.
                var remaining = deck.ToList(); var newIndex = remaining.FindIndex(c => c.DefId == Card("IronWave"));
                var acquired = remaining[newIndex]; remaining.RemoveAt(newIndex);
                fight.Hand = [acquired, remaining[0], remaining[1]]; remaining.RemoveRange(0, 2);
                fight.DrawPile = remaining; fight.ForgetDrawOrder(); stage = "newcard"; break;
            case "move":
                if (!Allowed().Contains(command.Action)) throw new InvalidOperationException("请先完成上方的练习目标。");
                var before = session.Engine.State.ActiveCombat;
                var wasEnd = before != null && command.Action == before.Hand.Count;
                var oldStage = stage;
                session.Apply(command.Action, command.Target);
                var r = session.Engine.State; var c = r.ActiveCombat;
                switch (oldStage)
                {
                    case "attack": dealt = 30 - c!.Enemies[0].Hp; stage = "block"; break;
                    case "block": stage = "predict"; break;
                    case "end": lost = hpBefore - c!.PlayerHp; stage = "settled"; break;
                    case "cycle": stage = "recycled"; break;
                    case "challenge" when wasEnd:
                        lost = hpBefore - c!.PlayerHp; dealt = enemyBefore - c.Enemies[0].Hp;
                        stage = lost == 0 && dealt > 0 ? "passed" : "failed"; break;
                    case "finish" when r.Phase != RunPhase.Combat:
                        stage = r.Phase == RunPhase.CardReward ? "reward" : "loot"; break;
                    case "loot": stage = r.Phase == RunPhase.CardReward ? "reward" : "loot"; break;
                    case "reward": stage = "next"; break;
                    case "newcard": stage = "done"; break;
                }
                if (stage == "reward")
                {
                    // One simple combined attack/block reward, before any keyword lesson.
                    Array.Clear(r.RewardCards); Array.Clear(r.RewardUpgraded); r.RewardCards[0] = Card("IronWave");
                    r.CardRewardRerollAvailable = false; beforeDeck = r.Deck.Count;
                }
                break;
            default: throw new InvalidOperationException("此练习操作当前不可用。");
        }
        history.Add(command);
    }

    public object View()
    {
        var result = JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!.AsObject();
        result["id"] = Id; result["revision"] = Revision; result["actions"] = JsonSerializer.SerializeToNode(Allowed()); result["potionActions"] = new JsonArray();
        result["practice"] = JsonSerializer.SerializeToNode(new { schema = 1, stage, lost, dealt, beforeDeck, answer, feedback, history }, RunApi.Json);
        return result;
    }
}
