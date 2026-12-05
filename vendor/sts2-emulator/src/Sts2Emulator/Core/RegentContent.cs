using Sts2Emulator.Core.Run;
namespace Sts2Emulator.Core;

// S4 opens the adopted Regent source set. Defect remains a later profession.
public static class RegentContent
{
    public static readonly string[] CoreEntries = ["VENERATE","FALLING_STAR","GATHER_LIGHT","COMET","CHILD_OF_THE_STARS","BLACK_HOLE","REFINE_BLADE","BULWARK","SUMMON_FORTH","PARRY","SWORD_SAGE","BEGONE","GUARDS","ARSENAL","QUASAR","SPECTRUM_SHIFT"];
    static readonly HashSet<int> SourceIds = GeneratedData.CardPools.Regent.ToArray().Where(id=>!GeneratedData.Cards.Get(id).MultiplayerOnly).Concat(new[]{448,308,309,310}).ToHashSet();
    public static bool Enabled => Math.Max(RunProfile.Current.AdaptationRevision, Run.BalanceSimulationProfile.ContentRevision) >= 7;
    // The demonstrations limit their hands, not generation's rarity context. Neow and
    // transformations need the complete source pool even while the 16-card probe runs.
    public static bool CardAllowed(int id) => Enabled && SourceIds.Contains(id);
    public static bool RelicAllowed(int id) => Enabled && (GeneratedData.RelicPools.Regent.Contains(id) || id == 63);
    public static bool PotionAllowed(int id) => Enabled && GeneratedData.PotionPools.Regent.Contains(id);
}
