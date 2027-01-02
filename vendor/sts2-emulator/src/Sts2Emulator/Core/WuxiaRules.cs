using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
namespace Sts2Emulator.Core;

/// <summary>Project-only rules. Legacy A0 and upstream profiles remain unchanged.</summary>
public static class WuxiaRules
{
    public const string Version = "kgame-wuxia-0.107.1-r17";
    public const string SixteenthVersion = "kgame-wuxia-0.107.1-r16";
    public static bool Revision17 => RunProfile.Current.AdaptationRevision >= 17;
    public const string FifteenthVersion = "kgame-wuxia-0.107.1-r15";
    public static bool Revision16 => RunProfile.Current.AdaptationRevision >= 16;
    public const string FourteenthVersion = "kgame-wuxia-0.107.1-r14";
    public static bool Revision15 => RunProfile.Current.AdaptationRevision >= 15;
    public const string ThirteenthVersion = "kgame-wuxia-0.107.1-r13";
    public static bool Revision14 => RunProfile.Current.AdaptationRevision >= 14;
    public const string TwelfthVersion = "kgame-wuxia-0.107.1-r12";
    public static bool Revision13 => RunProfile.Current.AdaptationRevision >= 13;
    public const string EleventhVersion = "kgame-wuxia-0.107.1-r11";
    public const string TenthVersion = "kgame-wuxia-0.107.1-r10";
    public const string NinthVersion = "kgame-wuxia-0.107.1-r9";
    public const string EighthVersion = "kgame-wuxia-0.107.1-r8";
    public const string SeventhVersion = "kgame-wuxia-0.107.1-r7";
    public const string SixthVersion = "kgame-wuxia-0.107.1-r6";
    public const string FifthVersion = "kgame-wuxia-0.107.1-r5";
    public const string FourthVersion = "kgame-wuxia-0.107.1-r4";
    public const string ThirdVersion = "kgame-wuxia-0.107.1-r3";
    public const string PreviousVersion = "kgame-wuxia-0.107.1-r2";
    public const string FirstVersion = "kgame-wuxia-0.107.1-r1";
    public const string LegacyVersion = "sts2-0.107.1-a0-r1";
    public static bool Active => RunProfile.Current.AdaptationRevision >= 1;
    // Only the synchronous balance laboratory may remove settlement adaptations.
    public static bool Mechanics => Active && !BalanceSimulationProfile.OriginalMechanics;
    public static int Revision(string version) => version == Version ? 17 : version == SixteenthVersion ? 16 : version == FifteenthVersion ? 15 : version == FourteenthVersion ? 14 : version == ThirteenthVersion ? 13 : version == TwelfthVersion ? 12 : version == EleventhVersion ? 11 : version == TenthVersion ? 10 : version == NinthVersion ? 9 : version == EighthVersion ? 8 : version == SeventhVersion ? 7 : version == SixthVersion ? 6 : version == FifthVersion ? 5 : version == FourthVersion ? 4 : version == ThirdVersion ? 3 : version == PreviousVersion ? 2 : version == FirstVersion ? 1 : 0;
    internal static bool SpoilsRedemption => RunProfile.Current.AdaptationRevision >= 10;
    internal static bool EchoAlways => RunProfile.Current.AdaptationRevision >= 9 || BalanceSimulationProfile.EchoAlways;
    internal static bool PhilosophersRestored => RunProfile.Current.AdaptationRevision >= 9 || BalanceSimulationProfile.PhilosophersRestored;
    public static bool Continuity => RunProfile.Current.AdaptationRevision >= 6 && BalanceSimulationProfile.Continuity != false;
    public static bool PlayLifecycle => RunProfile.Current.AdaptationRevision >= 5 || BalanceSimulationProfile.SourceFixes;
    public static bool InstanceResolution => RunProfile.Current.AdaptationRevision >= 4 || BalanceSimulationProfile.SourceFixes;
    // The r1 replay/auto-play paths skipped Corrupted's per-play self cost. Preserve
    // existing action histories, and charge that cost on every resolution in r2.
    public static void PayRepeatedEnchantmentCost(CombatState state, CardInstance card)
    {
        if ((RunProfile.Current.AdaptationRevision >= 2 || BalanceSimulationProfile.SourceFixes) && card.Enchantment == Enchantment.Corrupted)
            CardEffects.LoseHp(state, 2);
    }
    private static readonly HashSet<int> Cards = [1,2,3,4,6,7,9,10,13,14,15,16,17,18,10001,20,21,23,24,25,10021,29,30,31,34,36,42,43,46,45,47,48,50,51,57,58,59,60,61,62,65,66,10009,69,70,72,10022,73,75,77,546,80,87,88,91,10023,95,99,106,107,113,114,10024,116,117,119,121,122,10002,123,128,10025,10026,131,134,136,141,146,10010,147,148,149,150,10027,153,155,157,160,165,166,167,168,169,170,172,173,174,175,176,177,178,180,181,183,184,185,188,189,191,192,193,195,197,199,200,10028,202,205,206,209,217,225,226,10029,10030,235,234,238,239,240,245,246,247,249,250,254,260,261,10008,262,263,264,265,10031,268,270,271,272,273,276,10032,281,284,289,294,295,298,297,299,300,302,303,307,10033,311,313,318,321,323,325,10034,327,328,329,332,333,334,336,337,339,342,343,348,349,350,352,353,355,356,358,10035,359,360,361,363,362,364,365,366,369,372,374,378,381,388,391,10036,393,394,396,397,399,401,404,406,407,411,414,415,416,417,420,421,426,424,10037,430,431,433,436,439,440,10038,442,10039,451,454,455,10020,457,459,461,462,464,465,466,468,469,470,472,475,477,482,483,486,490,493,494,498,500,504,505,506,508,510,511,512,513,516,517,519,521,522,525,526,527,528,529,533,10040,535,10041,537,538,539,541,10012,10011,543,10042];
    private static readonly HashSet<int> Relics = [1,2,3,4,76,5,6,7,8,9,10,11,12,13,14,16,17,18,19,20,21,23,77,22,25,27,29,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,49,50,51,53,54,55,57,58,59,60,61,62,65,66,67,68,69,70,71,72,74,75,87,88,89,90,91,92,93,97,98,99,100,101,102,103,104,105,107,108,109,110,78,111,112,113,114,115,117,118,120,121,122,123,125,126,127,128,129,130,131,132,133,134,135,79,136,137,138,139,140,141,142,144,80,146,147,148,149,150,151,153,154,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,172,82,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,192,191,193,194,195,196,198,199,200,201,202,204,205,206,207,208,209,210,211,212,213,214,215,217,218,220,221,219,222,223,224,225,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,243,83,244,245,246,247,248,249,250,251,252,253,84,254,255,256,258,259,260,261,48,262,81,263,264,265,266,267,268,269,270,271,272,273,274,275,276,278,279,280,281,282,85,283,284,286,287,288,289,290,291,292,293,294,295,296];
    private static readonly HashSet<int> Potions = [1,2,3,4,5,6,8,9,10,12,13,14,15,16,17,18,19,21,22,23,24,26,27,28,29,30,31,32,33,34,36,37,38,39,40,41,42,45,47,48,49,50,51,52,53,54,55,56,57,59,60,61,62,63];
    public static bool CardAllowed(int id) => !Active || BalanceSimulationProfile.OriginalCards || Cards.Contains(id) || RegentContent.CardAllowed(id) || DefectContent.CardAllowed(id);
    public static bool RelicAllowed(int id) => !Active || BalanceSimulationProfile.OriginalRelics || Relics.Contains(id) || RegentContent.RelicAllowed(id) || DefectContent.RelicAllowed(id);
    public static bool PotionAllowed(int id) => !Active || !BalanceSimulationProfile.PotionPoolFilter || Potions.Contains(id) || RegentContent.PotionAllowed(id) || DefectContent.PotionAllowed(id);
    public static bool EncounterAllowed(int id) => !Active || BalanceSimulationProfile.OriginalEncounters || (CombatFactory.ActOneEncounter)id is not (CombatFactory.ActOneEncounter.LivingFog or CombatFactory.ActOneEncounter.WaterfallGiant or CombatFactory.ActOneEncounter.Architect);
    public static void ReplaceMember(EnemyState enemy)
    {
        if (!Mechanics) return;
        enemy.MemberSerial++;
        if (Revision14) enemy.StolenCard = null;
        enemy.Buffs.RemoveAll(b => b.Id is not (BuffId.Illusion or BuffId.Minion or BuffId.Reattach or BuffId.Reviving or BuffId.Stock or BuffId.Adaptable or BuffId.PainfulStabs or BuffId.Enrage));
        enemy.Block = 0;
        enemy.PoweredHitsThisTurn = 0;
        enemy.NemesisIntangibleOn = false;
    }
    public static bool EventAllowed(int id) => !Active || BalanceSimulationProfile.OriginalEvents || id != RunConstants.EventBattlewornDummy;
    public static bool CanReplenish(CombatState s) => !Active || !BalanceSimulationProfile.PotionQuota ||
        s.PotionReserve > 0 && !RelicEffects.Has(s.Relics, RelicEffects.Sozu) && s.PotionSlots.Take(s.UsablePotionSlotCount).Any(id => id == 0);
    public static void Prepare(CombatState s)
    {
        if (Active && BalanceSimulationProfile.PotionQuota && s.PotionReserve < 0)
            s.PotionReserve = Revision13 ? s.UsablePotionSlotCount : s.MaxPotionSlots;
    }
    public static bool CardExecutable(CombatState s, CardDef d) => !Active ||
        CardAllowed(d.Id) && (d.Entry != "ALCHEMIZE" || CanReplenish(s));
    public static void RecordLoss(CombatState s, int actualLoss)
    {
        if (!Mechanics || !s.PlayerTurn || actualLoss <= 0) return;
        int amount = BuffSystem.Get(s.PlayerBuffs, BuffId.Inferno);
        if (amount > 0) s.InfernoReserve.Add(amount);
    }
    public static int DefendEnemyAttack(EnemyState target, int hpLoss)
    {
        hpLoss = BuffSystem.CapIncomingDamage(hpLoss, target.Buffs);
        int cap = BuffSystem.Get(target.Buffs, BuffId.HardToKill);
        if (cap > 0) hpLoss = Math.Min(hpLoss, cap);
        bool shell = target.Buffs.Any(b => b.Id == BuffId.HardenedShell);
        if (shell) hpLoss = Math.Min(hpLoss, Math.Max(0, BuffSystem.Get(target.Buffs, BuffId.HardenedShell)));
        if (hpLoss > 0 && BuffSystem.Get(target.Buffs, BuffId.Slippery) > 0)
        {
            hpLoss = 1;
            BuffSystem.Apply(target.Buffs, BuffId.Slippery, -1);
        }
        if (shell) BuffSystem.Apply(target.Buffs, BuffId.HardenedShell, -hpLoss);
        return hpLoss;
    }
    /// <summary>Post-block incoming weapon/throw/counter hit. Zero never spends Buffer.</summary>
    public static int DefendPlayerAttack(CombatState s, int hpLoss)
    {
        hpLoss = RelicEffects.ModifyHpLost(s, hpLoss);
        if (hpLoss > 0 && BuffSystem.Get(s.PlayerBuffs, BuffId.Buffer) > 0)
        {
            BuffSystem.Apply(s.PlayerBuffs, BuffId.Buffer, -1);
            return 0;
        }
        return hpLoss;
    }
}
