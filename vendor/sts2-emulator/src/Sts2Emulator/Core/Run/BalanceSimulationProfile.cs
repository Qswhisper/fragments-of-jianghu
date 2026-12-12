namespace Sts2Emulator.Core.Run;

/// <summary>Opt-in, synchronous laboratory scope. Never entered by RunApi or a game host.</summary>
internal static class BalanceSimulationProfile
{
    [ThreadStatic] private static Settings? current;
    internal sealed record Settings(bool? ReferenceMode = null, bool? Continuity = null, int ContentRevision = 0,
        bool? MapReference = null, bool? PotionReference = null, bool OriginalEncounters = false,
        bool OriginalCards = false, bool OriginalRelics = false, bool OriginalEvents = false,
        bool AuditTurnDeaths = false, bool BroadTurnDeaths = true, bool SourceFixes = false,
        bool? PotionPoolFilter = null, bool? PotionQuota = null, bool OriginalMechanics = false,
        bool EchoAlways = false, bool PhilosophersRestored = false, bool ActEventEligibility = false,
        bool PreserveSourceOffers = false);
    internal static bool? ReferenceMode => current?.ReferenceMode;
    internal static bool? Continuity => current?.Continuity;
    internal static int ContentRevision => current?.ContentRevision ?? 0;
    internal static bool MapReference => current?.MapReference ?? RunProfile.Current.ReferenceMode;
    internal static bool PotionReference => current?.PotionReference ?? RunProfile.Current.ReferenceMode;
    internal static bool OriginalPotions => current?.PotionReference == false;
    internal static bool OriginalMechanics => current?.OriginalMechanics ?? false;
    internal static bool EchoAlways => current?.EchoAlways ?? false;
    internal static bool PhilosophersRestored => current?.PhilosophersRestored ?? false;
    internal static bool ActEventEligibility => current?.ActEventEligibility ?? false;
    internal static bool SourceEventOffers => RunProfile.Current.ReferenceMode || SourceFixes || current?.PreserveSourceOffers == true;
    internal static bool SourceFixes => current?.SourceFixes ?? false;
    internal static bool PotionPoolFilter => current?.PotionPoolFilter ?? !OriginalPotions;
    internal static bool PotionQuota => current?.PotionQuota ?? !OriginalPotions;
    internal static bool OriginalEncounters => current?.OriginalEncounters ?? false;
    internal static bool OriginalCards => current?.OriginalCards ?? false;
    internal static bool OriginalRelics => current?.OriginalRelics ?? false;
    internal static bool OriginalEvents => current?.OriginalEvents ?? false;
    internal static bool AuditTurnDeaths => current?.AuditTurnDeaths ?? false;
    internal static bool BroadTurnDeaths => current?.BroadTurnDeaths ?? true;
    [ThreadStatic] internal static Action<DeathRecord>? DeathObserver;
    [ThreadStatic] internal static Action<EchoOpportunity>? EchoObserver;
    internal sealed record EchoCombination(string Key, int Carrier);
    internal sealed record EchoOpportunity(int Act, int Floor, string Position, EchoCombination[] Combinations, string Blocker, bool HashPassed);
    internal sealed record DeathRecord(int Encounter, int Turn, int Enemy, string Source, bool Applied, string[] Effects);
    internal static IDisposable Use(Settings settings) => new Scope(settings);
    private sealed class Scope : IDisposable
    {
        private readonly Settings? previous = current;
        internal Scope(Settings settings) => current = settings;
        public void Dispose() => current = previous;
    }
}
