using Sts2Emulator.Core;

namespace KGame.Runtime;

/// <summary>Split one projected move between the primary and secondary labels.</summary>
internal static class IntentView
{
    internal static (EnemyIntentEffect[] Primary, EnemyIntentEffect[] Secondary) Effects(
        EnemyState source, EnemyIntentForecast forecast)
    {
        if (source.SecondaryIntent is not {} secondary || !forecast.Visible)
            return (forecast.Effects, []);
        bool Secondary(EnemyIntentEffect effect)
        {
            var type = effect.Kind == "block" ? IntentType.Defend :
                effect.Kind == "card" || effect.Target == "player" ? IntentType.Debuff : IntentType.Buff;
            return secondary.Type == type && source.CurrentIntent.Type != type;
        }
        return (forecast.Effects.Where(e => !Secondary(e)).ToArray(), forecast.Effects.Where(Secondary).ToArray());
    }
}
