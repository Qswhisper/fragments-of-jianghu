using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;

namespace KGame.Runtime;

// One unregistered replay. Keep only the current turn. No playback frames,
// forecasts or additional journal entries are attached to the live session.
internal sealed class LastExchange
{
    static readonly int Fairy = Data.Potions.FindId("FairyInABottle") ?? -1;
    sealed record Foe(int Id, int Slot, int Member, string Side);
    sealed record Life(int Hp, int Block);
    sealed record Entry(string Kind, object? Subject, List<object> Changes);

    readonly List<Entry> steps = [];
    readonly Dictionary<Foe, Life> enemies = [];
    CombatState? combat;
    object? opening;
    int turn, lost, facing, fairy;
    bool tail;
    Life player = new(0, 0);

    static Foe Who(CombatState c, EnemyState e) => new(e.DefId, e.Slot < 0 ? c.Enemies.IndexOf(e) : e.Slot,
        e.MemberSerial, BuffSystem.Get(e.Buffs, BuffId.BackAttackLeft) > 0 ? "left" :
        BuffSystem.Get(e.Buffs, BuffId.BackAttackRight) > 0 ? "right" : "");
    static object Card(CardInstance card) => new { id = card.DefId, card.Upgraded };

    // Take differences at actual engine boundaries. A rescue can restore the
    // exact starting HP, and the loss counter resets on the next player turn.
    void Record(CombatState c, string kind, object? subject = null, bool keep = false, bool initial = false)
    {
        var changes = new List<object>();
        var other = new List<object>();
        int direction = BuffSystem.Get(c.PlayerBuffs, BuffId.Surrounded);
        int count = c.PotionSlots.Take(c.UsablePotionSlotCount).Count(x => x == Fairy);
        bool used = c.Relics.Any(r => r.DefId == RelicEffects.LizardTail && r.Counter != 0);
        var now = new Life(Math.Max(0, c.PlayerHp), c.PlayerBlock);
        // Only contact frames have a capped loss. Self-damage may add a nominal
        // amount larger than the HP left, so display its HP endpoints alone.
        int loss = kind == "enemy-contact" ? Math.Max(0, c.PlayerHpLostThisTurn - lost) : 0;
        bool rescued = fairy > count && kind != "discardPotion";
        if (!initial && (player != now || loss > 0 || (!tail && used) || rescued || (direction != 0 && facing != direction)))
            changes.Add(new { before = player, after = now, loss, tail = !tail && used ? RelicEffects.LizardTail : 0,
                potion = rescued ? Fairy : 0, facing = facing != direction ? direction : 0 });
        player = now; lost = c.PlayerHpLostThisTurn; facing = direction; tail = used; fairy = count;
        foreach (var e in c.Enemies)
        {
            var foe = Who(c, e);
            var life = new Life(Math.Max(0, e.Hp), e.Block);
            if (!initial && enemies.TryGetValue(foe, out var before) && life != before)
            {
                if (kind == "enemy-poison" && before.Block != life.Block)
                {
                    var guard = before with { Block = life.Block };
                    other.Add(new { foe, before, after = guard });
                    if (guard != life) changes.Add(new { foe, before = guard, after = life });
                }
                else changes.Add(new { foe, before, after = life });
            }
            enemies[foe] = life;
        }
        if (other.Count > 0) steps.Add(new("enemyGuard", null, other));
        if (keep || changes.Count > 0) steps.Add(new(kind, subject, changes));
    }

    void Frame(string kind, CombatState c, EnemyState? e)
    {
        if (c != combat) return;
        var foe = e == null ? null : Who(c, e);
        switch (kind)
        {
            case "enemy-poison": case "player-poison": case "enemy-contact":
                Record(c, kind, foe, keep: kind != "enemy-contact" || player.Hp > 0); break;
            case "enemy-after": Record(c, kind, foe); break;
            case "discard": case "enemy-before": case "end": Record(c, "resolve"); break;
        }
    }

    void Orb(CombatState c, OrbType type, bool evoke, bool before)
    {
        if (c != combat) return; // Detached forecasts must never appear in this record.
        if (before) Record(c, "resolve");
        else Record(c, evoke ? "evoke" : "passive", type, keep: true);
    }

    public void Play(Session session, Move move)
    {
        var state = session.Engine.State;
        if (state.Phase != RunPhase.Combat || state.ActiveCombat is not { } c || session.Profile.AdaptationRevision < 11)
        {
            combat = null;
            session.ApplyHistory(move.Action, move.Target);
            return;
        }
        if (c != combat || turn != c.Turn + 1)
        {
            combat = c; turn = c.Turn + 1; steps.Clear(); enemies.Clear();
            Record(c, "", initial: true);
            opening = new { player.Hp, player.Block, c.Energy, facing, hand = c.Hand.Select(Card).ToArray() };
        }
        var a = move.Action;
        var target = move.Target >= 0 && move.Target < c.Enemies.Count ? Who(c, c.Enemies[move.Target]) : null;
        string kind;
        object? subject;
        if (a is >= 1000 and < 1100) { kind = "discardPotion"; subject = c.PotionSlots[a - 1000]; }
        else if (c.PendingSelection is { } choice)
        {
            kind = "choose";
            subject = Session.SelectionCards(c, choice).ElementAtOrDefault(a);
        }
        else if (a < c.Hand.Count) { kind = "card"; subject = new { card = Card(c.Hand[a]), target }; }
        else if (a > c.Hand.Count) { kind = "potion"; subject = new { id = c.PotionSlots[a - c.Hand.Count - 1], target }; }
        else
        {
            kind = "endTurn";
            subject = EnemyIntentForecast.Project(c).Select((m, i) => new { foe = Who(c, c.Enemies[i]), m.Visible, m.Attacks, m.Damage, m.Hits, m.PerHit })
                .Where(m => m.Visible && m.Attacks).ToArray();
        }
        int first = steps.Count;
        steps.Add(new(kind, subject, []));
        session.ReviewFrame = Frame;
        var previous = CardEffects.ReviewOrb;
        CardEffects.ReviewOrb = Orb;
        try { session.ApplyHistory(a, move.Target); }
        finally { CardEffects.ReviewOrb = previous; session.ReviewFrame = null; }
        Record(c, kind == "discardPotion" ? kind : "resolve");
        // Fold the immediate result into the move, keeping later triggers separate.
        if (steps.Count > first + 1 && steps[first+1].Kind is "resolve" or "discardPotion")
        {
            steps[first].Changes.AddRange(steps[first+1].Changes);
            steps.RemoveAt(first+1);
        }
    }

    public object? Finish(Session session)
    {
        var state = session.Engine.State;
        if (combat == null || opening == null || state.Phase != RunPhase.Complete || state.LastPlayerWon) return null;
        return new { session.Revision, turn, opening, steps, combatHp = player.Hp, hp = state.PlayerHp };
    }
}
