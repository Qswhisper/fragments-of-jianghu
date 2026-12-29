namespace Sts2Emulator.Core;

using Effects;

// One actor on the detached combat. Capture effects that cannot be inferred
// from the before/after state, e.g. a full-health enemy announcing a heal.
internal sealed class IntentCapture
{
    public readonly List<int> Hits = [];
    public int Healing;
    public bool AttemptsTheft;
}

public sealed record EnemyIntentEffect(
    string Kind,
    string Id,
    int Amount,
    string Target,
    int? EnemyIndex = null,
    string? Pile = null
)
{
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public int? CardDamage { get; init; }
}

/// <summary>
/// One already announced action. Damage is the total before player block. Block is
/// granted to the acting enemy by the move itself. Allies have separate block effects.
/// </summary>
public sealed record EnemyIntentForecast(
    bool Visible,
    int Damage,
    int PerHit,
    int Hits,
    int[] HitDamage,
    int Block,
    bool IfEndNow,
    EnemyIntentEffect[] Effects
)
{
    public bool Attacks => Hits > 0;

    private static readonly EnemyIntentForecast Hidden = new(false, 0, 0, 0, [], 0, false, []);

    /// <summary>
    /// Read the announced moves in enemy-turn order. Earlier direct buffs/debuffs
    /// carry forward. Player hand resolution, random targets, passive turn effects
    /// and reactions to HP loss are outside the scope of the announcement.
    /// </summary>
    public static EnemyIntentForecast[] Project(CombatState source)
    {
        // A scratch combat with no run reference, cards, input, queued effects or live
        // random streams. In particular, a plain Random in AiRng cannot be cloned.
        // Only the quantity of summoned enemies or generated cards is taken from
        // random placement. Neither placement nor randomly chosen identities escape.
        var scratch = new CombatState
        {
            Turn = source.Turn,
            AscensionLevel = source.AscensionLevel,
            PlayerHp = source.PlayerHp,
            PlayerMaxHp = source.PlayerMaxHp,
            PlayerGold = source.PlayerGold,
            PlayerBuffs = [.. source.PlayerBuffs],
            Relics = [.. source.Relics],
            Enemies = [.. source.Enemies.Select(e => e.Clone())],
        };
        if (RelicEffects.GrantsDiamondDiadem(source))
            BuffSystem.Apply(scratch.PlayerBuffs, BuffId.DiamondDiadem, 1);

        // CombatEngine iterates a roster snapshot. Insertions cannot move a later
        // actor to another output index or give a newcomer an extra turn.
        var roster = scratch.Enemies.ToArray();
        var result = new EnemyIntentForecast[roster.Length];
        var placement = new Random(0);
        var observer = CombatEngine.ReferenceObserver;
        try
        {
            CombatEngine.ReferenceObserver = null;
            for (int i = 0; i < roster.Length; i++)
            {
                var actor = roster[i];
                if (actor.Hp <= 0 || actor.CurrentIntent.Type == IntentType.Unknown
                    || BuffSystem.Has(actor.Buffs, BuffId.Stunned)
                    || BuffSystem.Has(actor.Buffs, BuffId.Reviving))
                {
                    result[i] = Hidden;
                    continue;
                }

                var playerBefore = new List<BuffState>(scratch.PlayerBuffs);
                var before = roster.Select(e => (e.Block, Buffs: new List<BuffState>(e.Buffs))).ToArray();
                int size = scratch.Enemies.Count;
                int goldBefore = scratch.PlayerGold;
                var capture = scratch.Forecast = new IntentCapture();
                EnemyAI.ExecuteIntent(actor, scratch, placement);
                var hits = capture.Hits;

                var effects = new List<EnemyIntentEffect>();
                if (capture.Healing > 0)
                    effects.Add(new("heal", "Heal", capture.Healing, "enemy", i));
                if (capture.AttemptsTheft)
                    effects.Add(new("stealCard", "", 1, "player"));
                if (goldBefore > scratch.PlayerGold)
                    effects.Add(new("stealGold", "", goldBefore - scratch.PlayerGold, "player"));
                if (scratch.PendingSelection is { Kind: CardSelectionKind.CurseOfKnowledge } choice)
                    effects.Add(new("choice", "CurseOfKnowledge", choice.Candidates.Count, "player"));
                scratch.PendingSelection = null;
                StatusChanges(effects, playerBefore, scratch.PlayerBuffs, null);
                for (int j = 0; j < roster.Length; j++)
                {
                    var recipient = roster[j];
                    if (recipient.Hp <= 0) continue;
                    StatusChanges(effects, before[j].Buffs, recipient.Buffs, j);
                    int granted = recipient.Block - before[j].Block;
                    if (i != j && granted > 0)
                        effects.Add(new("block", "Block", granted, "enemy", j));
                }

                int summoned = scratch.Enemies.Count - size;
                if (summoned > 0) effects.Add(new("summon", "", summoned, "enemy"));
                AddedCards(effects, scratch, scratch.Hand, "hand");
                AddedCards(effects, scratch, scratch.DrawPile, "draw");
                AddedCards(effects, scratch, scratch.DiscardPile, "discard");

                int perHit = hits.Count == 0 ? 0 : hits[0];
                var current = source.Enemies[i];
                bool conditional = hits.Count > 0 &&
                    perHit != EnemyAI.IncomingHit(current, source, current.CurrentIntent.Magnitude);
                result[i] = new(true, hits.Sum(), perHit, hits.Count, hits.ToArray(),
                    Math.Max(0, actor.Block - before[i].Block), conditional, effects.ToArray());
            }
        }
        finally { CombatEngine.ReferenceObserver = observer; }

        return result;
    }

    private static void StatusChanges(List<EnemyIntentEffect> effects,
        List<BuffState> before, List<BuffState> after, int? index)
    {
        string target = index.HasValue ? "enemy" : "player";
        foreach (var power in after)
        {
            int change = power.Magnitude - BuffSystem.Get(before, power.Id);
            if (change > 0 || change < 0 && BuffSystem.AllowsNegative(power.Id))
                effects.Add(new("status", power.Id.ToString(), change, target, index));
        }

        // A point loss that leaves exactly zero removes the entry entirely.
        foreach (var power in before)
            if (power.Id is BuffId.Strength or BuffId.Dexterity or BuffId.Focus
                && power.Magnitude > 0 && BuffSystem.Get(after, power.Id) == 0)
                effects.Add(new("status", power.Id.ToString(), -power.Magnitude, target, index));
    }

    private static void AddedCards(List<EnemyIntentEffect> effects, CombatState projected, List<CardInstance> pile, string name)
    {
        if (pile.Count == 0) return;
        // These piles started empty and contain only cards placed by this action.
        foreach (var group in pile.GroupBy(c => c.DefId))
            effects.Add(new("card", GeneratedData.Cards.Get(group.Key).Entry, group.Count(), "player", null, name)
            {
                // Aeonglass raises intensity before inflicting the card. Use the
                // updated scratch roster without changing the player's current hand.
                CardDamage = WuxiaRules.Revision14 && group.Key == ST.Wither
                    ? CardEffects.WitherDamage(projected) : null
            });
        pile.Clear();
    }
}
