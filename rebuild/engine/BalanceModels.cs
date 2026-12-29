using System.Text.Json;
using System.Text.Json.Serialization;

internal readonly record struct BalanceMove(int Action, int Target = -1);
internal sealed class BalanceFight
{
    public int Act { get; set; }
    public int Floor { get; set; }
    public int Station { get; set; }
    public string Type { get; set; } = "";
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? BossOrdinal { get; set; }
    public int Encounter { get; set; }
    public int ScheduledEncounter { get; set; }
    public string Preparation { get; set; } = "";
    public string MemoryAfter { get; set; } = "";
    public bool Disrupted { get; set; }
    public bool CounterSelected { get; set; }
    public int HpStart { get; set; }
    public int HpEnd { get; set; }
    public int HpLoss { get; set; }
    public int NetHpLoss { get; set; }
    public int Turns { get; set; }
    public bool Won { get; set; }
    public bool Finished { get; set; }
    public int? ScheduledCounterfactualLoss { get; set; }
    public int? ScheduledCounterfactualTurns { get; set; }
    public bool? ScheduledCounterfactualWon { get; set; }
    public string? CounterfactualError { get; set; }
}
internal sealed record BalanceDecision(string Phase, string Context, string[] Options, string Selected);
internal sealed class BalanceRun
{
    public int Schema { get; set; } = 1;
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Rules { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Strategy { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public bool? Started { get; set; }
    public int Ascension { get; set; }
    public string Ablation { get; set; } = "none";
    public bool BroadDeaths { get; set; }
    public int LastBossAction { get; set; }
    public List<Sts2Emulator.Core.Run.BalanceSimulationProfile.DeathRecord> TurnStartDeaths { get; set; } = [];
    public string Character { get; set; } = "";
    public string Seed { get; set; } = "";
    public string Policy { get; set; } = "";
    public string Group { get; set; } = "";
    public string Outcome { get; set; } = "";
    public bool Won { get; set; }
    public object? FailureContext { get; set; }
    public int StopAct { get; set; }
    public int StopFloor { get; set; }
    public int StopStation { get; set; }
    public bool[] ReachedActs { get; set; } = new bool[3];
    public int?[] ActEndHp { get; set; } = new int?[3];
    public int?[] BossEntryHp { get; set; } = new int?[3];
    public int FinalHp { get; set; }
    public int DeckSize { get; set; }
    public int Relics { get; set; }
    public int Gold { get; set; }
    public int[] FinalDeck { get; set; } = [];
    public int[] FinalRelics { get; set; } = [];
    public string[] Echoes { get; set; } = [];
    public List<BalanceFight> Combats { get; set; } = [];
    public List<BalanceDecision> Decisions { get; set; } = [];
    public List<BalanceMove> Actions { get; set; } = [];
    public int RejectedPredictions { get; set; }
    public string? Error { get; set; }
    public object? RngEnd { get; set; }
    public object? GeneratedRooms { get; set; }
    public int[] GeneratedEncounters { get; set; } = [];
    public Dictionary<string,int> EchoCountsByLine { get; set; } = [];
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public List<Sts2Emulator.Core.Run.BalanceSimulationProfile.EchoOpportunity>? EchoOpportunities { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public Sts2Emulator.Core.Run.JourneyEcho[]? EchoDetails { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public List<object>? EchoArrivals { get; set; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public List<object>? PhilosopherObservations { get; set; }
}
internal static class BalanceJson
{
    internal static readonly JsonSerializerOptions Compact = new(JsonSerializerDefaults.Web)
    { Converters = { new JsonStringEnumConverter() } };
    internal static readonly JsonSerializerOptions Pretty = new(Compact) { WriteIndented = true };
    internal static void Write(string path, object value) => File.WriteAllText(path, JsonSerializer.Serialize(value, Pretty), new System.Text.UTF8Encoding(false));
}
