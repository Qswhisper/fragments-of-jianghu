using Sts2Emulator.Core.Effects;
namespace Sts2Emulator.Core;

/// <summary>r4: one resolved play, including its instance-owned enchantment hooks.</summary>
public static class WuxiaCardResolution
{
    // The attack effects already fanned out in historical runs. r14 also
    // uses this range when accepting input, turning and choosing auto targets.
    internal static bool HitsAllEnemies(CardDef def, CombatState state) => def.Entry switch
    {
        "SHIV" => BuffSystem.Get(state.PlayerBuffs, BuffId.FanOfKnives) > 0,
        "SOVEREIGN_BLADE" => BuffSystem.Get(state.PlayerBuffs, BuffId.SeekingEdge) > 0,
        _ => def.Target == CardTarget.AllEnemies,
    };

    public static CardTarget EffectiveTarget(CardDef def, CombatState? state) =>
        WuxiaRules.Revision14 && state != null && HitsAllEnemies(def, state)
            ? CardTarget.AllEnemies : def.Target;

    public static CardInstance Resolve(CombatState state, CardInstance card, CardDef def, Random rng)
        => FinishEnchantment(state, ResolveEffect(state, card, def, rng), def, rng);

    public static CardInstance ResolveEffect(CombatState state, CardInstance card, CardDef def, Random rng)
    {
        int damage = state.PlayedCardBonusDamage, block = state.PlayedCardBonusBlock;
        int bump = state.PlayedCardCostBump, cost = state.PlayedCardCostForCombat;
        CardEffects.Apply(def, card.Upgraded, state, rng, card);
        card = card with
        {
            BonusDamage = card.BonusDamage + state.PlayedCardBonusDamage - damage,
            BonusBlock = card.BonusBlock + state.PlayedCardBonusBlock - block,
            CostBump = card.CostBump + state.PlayedCardCostBump - bump,
            CostForCombat = state.PlayedCardCostForCombat != int.MinValue ? state.PlayedCardCostForCombat : card.CostForCombat,
        };
        state.PlayedCardBonusDamage = damage; state.PlayedCardBonusBlock = block;
        state.PlayedCardCostBump = bump; state.PlayedCardCostForCombat = cost;
        return card;
    }

    public static CardInstance FinishEnchantment(CombatState state, CardInstance card, CardDef def, Random rng)
    {
        // CardModel.Play resolves the card before Enchantment.OnPlay/AfterCardPlayed.
        // Every repeat carries the resulting instance into the next resolution.
        switch (card.Enchantment)
        {
            case Enchantment.Sown when !card.EnchantSpent:
                CardEffects.GainEnergy(state, card.EnchantAmount); card = card with { EnchantSpent = true }; break;
            case Enchantment.Swift when !card.EnchantSpent:
                CardEffects.DrawCards(state, card.EnchantAmount, rng); card = card with { EnchantSpent = true }; break;
            case Enchantment.Glam:
            case Enchantment.Vigorous:
                card = card with { EnchantSpent = true }; break;
            case Enchantment.Corrupted:
                CardEffects.LoseHp(state, 2); break;
            case Enchantment.Adroit:
                CardEffects.GainBlock(state, card.EnchantAmount, rng); break;
            case Enchantment.Momentum:
                card = card with { BonusDamage = card.BonusDamage + card.EnchantAmount }; break;
            case Enchantment.Inky:
                CardEffects.ApplyInkyOnPlay(state, def, rng); break;
            case Enchantment.Goopy:
                if (card.DeckOrigin >= 0)
                    state.GoopyGrowth[card.DeckOrigin] = state.GoopyGrowth.GetValueOrDefault(card.DeckOrigin) + 1;
                card = card with { EnchantAmount = card.EnchantAmount + 1 }; break;
        }
        return card;
    }

    public static int EnchantedRepeats(CardInstance card) => card.EnchantedWith(Enchantment.Spiral)
        + (card.Enchantment == Enchantment.Glam && !card.EnchantSpent ? card.EnchantAmount : 0);
}
