namespace Sts2Emulator.Core.Run;

public enum Profession { Ironclad, Silent, Regent, Defect }

public static class Professions
{
    public static Profession Parse(string id) => id switch { "ironclad" => Profession.Ironclad, "silent" => Profession.Silent, "regent" => Profession.Regent, "defect" => Profession.Defect, _ => throw new ArgumentException("Unsupported profession") };
    public static string Id(this Profession kind) => kind switch { Profession.Silent => "silent", Profession.Regent => "regent", Profession.Defect => "defect", _ => "ironclad" };
    public static string Style(this Profession kind) => kind switch { Profession.Silent => "dirty", Profession.Regent => "iron", Profession.Defect => "combo", _ => "blade" };
    public static int MaxHp(this Profession kind) => kind switch { Profession.Silent => 70, Profession.Regent => 75, Profession.Defect => 75, _ => 80 };
    public static string Strike(this Profession kind) => kind switch { Profession.Silent => "StrikeSilent", Profession.Regent => "StrikeRegent", Profession.Defect => "StrikeDefect", _ => "StrikeIronclad" };
    public static string Defend(this Profession kind) => kind switch { Profession.Silent => "DefendSilent", Profession.Regent => "DefendRegent", Profession.Defect => "DefendDefect", _ => "DefendIronclad" };
    public static string Relic(this Profession kind) => kind switch { Profession.Silent => "RingOfTheSnake", Profession.Regent => "DivineRight", Profession.Defect => "CrackedCore", _ => "BurningBlood" };
    // Replay contracts: never widen an older revision's ordered generation set.
    public static IReadOnlyList<Profession> Revision7 { get; } = Array.AsReadOnly(new[] { Profession.Ironclad, Profession.Silent, Profession.Regent });
    public static IReadOnlyList<Profession> Available { get; } = Array.AsReadOnly(new[] { Profession.Ironclad, Profession.Silent, Profession.Regent, Profession.Defect });
    public static IReadOnlyList<Profession> ForRevision(int revision) => revision >= 8 ? Available : Revision7;
}
