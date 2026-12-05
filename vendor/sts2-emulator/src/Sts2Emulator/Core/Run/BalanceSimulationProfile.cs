namespace Sts2Emulator.Core.Run;

/// <summary>Opt-in, synchronous laboratory scope. Never entered by RunApi or a game host.</summary>
internal static class BalanceSimulationProfile
{
    [ThreadStatic] private static Settings? current;
    internal sealed record Settings(bool? ReferenceMode = null, bool? Continuity = null, int ContentRevision = 0);
    internal static bool? ReferenceMode => current?.ReferenceMode;
    internal static bool? Continuity => current?.Continuity;
    internal static int ContentRevision => current?.ContentRevision ?? 0;
    internal static IDisposable Use(Settings settings) => new Scope(settings);
    private sealed class Scope : IDisposable
    {
        private readonly Settings? previous = current;
        internal Scope(Settings settings) => current = settings;
        public void Dispose() => current = previous;
    }
}
