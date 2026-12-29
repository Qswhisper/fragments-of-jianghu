namespace Sts2Emulator.Core.Run;

/// <summary>KGame adapter: explicit, synchronous scope; upstream tests keep their A8 default.</summary>
public sealed record RunProfile(bool Silent = false, int AscensionLevel = 8, int AdaptationRevision = 0, Profession? Character = null)
{
    [ThreadStatic] private static RunProfile? _current;
    public static RunProfile Current => _current ?? new();
    public static IDisposable Use(RunProfile profile) => new Scope(profile);
    public Profession Kind => Character ?? (Silent ? Profession.Silent : Profession.Ironclad);
    public static RunProfile For(string character, int revision, int ascension = 0) => new(character == "silent", ascension, revision, Professions.Parse(character)) { Reference = true };
    // Infer once for retained positional A0 callers; thereafter difficulty and
    // adaptation are independent. The upstream default constructor remains A8/off.
    public bool Reference { get; init; } = AscensionLevel == 0;
    public bool Has(int level) => AscensionLevel >= level;
    public bool ReferenceMode => BalanceSimulationProfile.ReferenceMode ?? Reference;
    public ReadOnlySpan<int> OtherCards => AdaptationRevision >= 7 ? Professions.ForRevision(AdaptationRevision).Where(p=>p!=Kind).SelectMany(p=>Pool(p)).ToArray() : Silent ? GeneratedData.CardPools.Ironclad : GeneratedData.CardPools.Silent;
    public int OtherProfessionCount => AdaptationRevision >= 7 ? Professions.ForRevision(AdaptationRevision).Count-1 : 1;
    public ReadOnlySpan<int> OtherPool(int index) => Pool(Professions.ForRevision(AdaptationRevision).Where(p=>p!=Kind).ElementAt(index));
    private static int[] Pool(Profession p) => p switch { Profession.Silent=>GeneratedData.CardPools.Silent.ToArray(), Profession.Regent=>GeneratedData.CardPools.Regent.ToArray(), Profession.Defect=>GeneratedData.CardPools.Defect.ToArray(), _=>GeneratedData.CardPools.Ironclad.ToArray() };
    public int MaxHp => Kind.MaxHp();
    // Both the actual first room and the read-only style preview use these values.
    public int StartingHp => (int)(MaxHp * (Has(Ascension.WearyTraveler) ? 0.8 : 1));
    public int StartingPotionSlots => Has(Ascension.TightBelt) ? 2 : 3;
    public int StartingRelic => GeneratedData.Relics.FindId(Kind.Relic()) ?? throw new InvalidOperationException("Missing starter relic");
    public ReadOnlySpan<int> Cards => Pool(Kind);
    public ReadOnlySpan<int> Relics => Kind switch { Profession.Silent=>GeneratedData.RelicPools.Silent, Profession.Regent=>GeneratedData.RelicPools.Regent, Profession.Defect=>GeneratedData.RelicPools.Defect, _=>GeneratedData.RelicPools.Ironclad };
    public ReadOnlySpan<int> Potions => Kind switch { Profession.Silent=>GeneratedData.PotionPools.Silent, Profession.Regent=>GeneratedData.PotionPools.Regent, Profession.Defect=>GeneratedData.PotionPools.Defect, _=>GeneratedData.PotionPools.Ironclad };
    public int[] Starter => Kind == Profession.Defect
        ? [.. Enumerable.Repeat(GeneratedData.Cards.FindId("StrikeDefect")!.Value,4), .. Enumerable.Repeat(GeneratedData.Cards.FindId("DefendDefect")!.Value,4), GeneratedData.Cards.FindId("Zap")!.Value,GeneratedData.Cards.FindId("Dualcast")!.Value, .. (Has(Ascension.AscendersBane)?new[]{RunConstants.CardAscendersBane}:Array.Empty<int>())]
        : Kind == Profession.Regent
        ? [.. Enumerable.Repeat(GeneratedData.Cards.FindId("StrikeRegent")!.Value,4), .. Enumerable.Repeat(GeneratedData.Cards.FindId("DefendRegent")!.Value,4), GeneratedData.Cards.FindId("FallingStar")!.Value,GeneratedData.Cards.FindId("Venerate")!.Value, .. (Has(Ascension.AscendersBane)?new[]{RunConstants.CardAscendersBane}:Array.Empty<int>())]
        : Silent
        ? [.. Enumerable.Repeat(GeneratedData.Cards.FindId("StrikeSilent")!.Value, 5), .. Enumerable.Repeat(GeneratedData.Cards.FindId("DefendSilent")!.Value, 5), GeneratedData.Cards.FindId("Neutralize")!.Value, GeneratedData.Cards.FindId("Survivor")!.Value, .. (Has(Ascension.AscendersBane)?new[]{RunConstants.CardAscendersBane}:Array.Empty<int>())]
        : RunConstants.StarterDeckIds.ToArray().Where(id => Has(Ascension.AscendersBane) || id != RunConstants.CardAscendersBane).ToArray();
    private sealed class Scope : IDisposable
    {
        private readonly RunProfile? previous = _current;
        public Scope(RunProfile profile) { _current = profile; }
        public void Dispose() { _current = previous; }
    }
}
