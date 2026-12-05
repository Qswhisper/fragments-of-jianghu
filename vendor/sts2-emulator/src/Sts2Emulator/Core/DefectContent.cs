using Sts2Emulator.Core.Run;
namespace Sts2Emulator.Core;

// S5 / r8: prepared-action interpretation; source identities and numbers stay native.
public static class DefectContent
{
    public static readonly string[] CoreEntries = ["ZAP","DUALCAST","COOLHEADED","DARKNESS","FUSION","GLASSWORK","DEFRAGMENT","CAPACITOR","HOTFIX","CLAW","HOLOGRAM","ALL_FOR_ONE","SMOKESTACK","COMPACT","ITERATION","TURBO"];
    static readonly HashSet<int> SourceIds = GeneratedData.CardPools.Defect.ToArray().Where(id=>!GeneratedData.Cards.Get(id).MultiplayerOnly).Concat(new[]{GeneratedData.Cards.FindId("Fuel")!.Value}).ToHashSet();
    public static bool Enabled => Math.Max(RunProfile.Current.AdaptationRevision, Run.BalanceSimulationProfile.ContentRevision) >= 8;
    public static bool CardAllowed(int id) => Enabled && SourceIds.Contains(id);
    public static bool RelicAllowed(int id) => Enabled && (GeneratedData.RelicPools.Defect.Contains(id) || id == 116);
    public static bool PotionAllowed(int id) => Enabled && GeneratedData.PotionPools.Defect.Contains(id);
}
