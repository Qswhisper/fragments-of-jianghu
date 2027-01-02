using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

namespace KGame.Runtime;

public record Move(int Action, int Target = -1);
public record StartRequest(string Character, string Seed, Move[]? Actions = null, string Rules = WuxiaRules.LegacyVersion,
    [property: JsonConverter(typeof(CarryConverter))] JourneyCarry? Continuity = null,
    [property: JsonNumberHandling(JsonNumberHandling.Strict)] int Ascension = 0);

// Keep the older carry defaults (including absent or null history) while
// requiring complete battle records. Do not tighten unrelated web requests.
sealed class CarryConverter : JsonConverter<JourneyCarry>
{
    static readonly JsonSerializerOptions Strict = new(JsonSerializerDefaults.Web)
    {
        NumberHandling = JsonNumberHandling.Strict, RespectNullableAnnotations = true,
        RespectRequiredConstructorParameters = true
    };

    public override JourneyCarry Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
    {
        var carry = JsonSerializer.Deserialize<JourneyCarry>(ref reader, Strict) ?? throw new JsonException();
        if (carry.Attempt < 0 || carry.RetryAct < 0 || carry.Generation < 0 || carry.Defeats < 0 || carry.LastCard < 0 ||
            carry.History?.Any(b => b is null || b.Act is < 1 or > 3 || b.Generation < 0 || b.Floor < 0 ||
                b.Encounter < 0 || b.LastCard < 0 || b.Turns < 0 ||
                b.Station is int station && (station is < 0 or > 17 || station >= b.Floor)) == true)
            throw new JsonException();
        return carry;
    }

    public override void Write(Utf8JsonWriter writer, JourneyCarry value, JsonSerializerOptions options)
        => JsonSerializer.Serialize(writer, value, options);
}
public record StepRequest(string Id, int Revision, int Action, int Target = -1);
public record SampleRequest(string Name, Move[]? Actions = null);
public record ApiReply(int Status, string Json);

// The HTTP host and the Android bridge share replay, validation and session ownership.
// Rules remain in Sts2Emulator; this layer has no platform or filesystem dependencies.
public sealed class RunApi(Func<string, Session>? sampleFactory = null)
{
    const int MaxJourneyActions = 12_000;
    static readonly object Gate = new();
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { IncludeFields = true, Converters = { new JsonStringEnumConverter() } };
    readonly Dictionary<string, Session> sessions = new();
    readonly Dictionary<string, Session> samples = new();
    readonly Dictionary<string, IPractice> practices = new();
    readonly Queue<string> sampleOrder = new();
    static ApiReply Reply(int status, object value) => new(status, JsonSerializer.Serialize(value, Json));

    public ApiReply Handle(string method, string path, string? body = null)
    {
        lock (Gate)
        {
            try
            {
                return (method, path) switch
                {
                    ("GET", "health") => Reply(200, new { game = "KGame", rules = WuxiaRules.LegacyVersion, build = "rebuild61", newRules = WuxiaRules.Version }),
                    ("GET", "catalog") => Reply(200, Catalog.Build()),
                    ("POST", "run") => Start(JsonSerializer.Deserialize<StartRequest>(body ?? "", Json) ?? throw new JsonException()),
                    ("POST", "read-last-exchange") => Start(JsonSerializer.Deserialize<StartRequest>(body ?? "", Json) ?? throw new JsonException(), exchange: new LastExchange()),
                    ("POST", "read-delivery") => Start(JsonSerializer.Deserialize<StartRequest>(body ?? "", Json) ?? throw new JsonException(), reading: true),
                    ("POST", "step") => Step(JsonSerializer.Deserialize<StepRequest>(body ?? "", Json) ?? throw new JsonException()),
                    ("POST", "sample") => Sample(JsonSerializer.Deserialize<SampleRequest>(body ?? "", Json) ?? throw new JsonException()),
                    ("POST", "practice") => Practice(JsonSerializer.Deserialize<PracticeRequest>(body ?? "", Json) ?? throw new JsonException()),
                    ("POST", "practice-step") => PracticeStep(JsonSerializer.Deserialize<PracticeStepRequest>(body ?? "", Json) ?? throw new JsonException()),
                    _ => Reply(404, new { error = "Unknown API" })
                };
            }
            catch (JsonException) { return Reply(400, new { error = "Invalid request" }); }
        }
    }

    ApiReply Practice(PracticeRequest request)
    {
        if (request.Course is not ("basic" or "regent" or "prepared" or "causality")) return Reply(400, new { error = "未知练习课程" });
        if (request.Commands is { Length: > 400 }) return Reply(400, new { error = "练习记录过长，请重新开始。" });
        using var profile = RunProfile.Use(RunProfile.For(request.Course == "regent" ? "regent" : request.Course == "prepared" ? "defect" : "ironclad", 8));
        try {
            IPractice practice = request.Course == "basic" ? new BasicPractice() : new FeaturePractice(request.Course);
            foreach (var command in request.Commands ?? []) practice.Apply(command);
            if (practices.Count >= 8) practices.Remove(practices.Keys.First());
            practices.Add(practice.Id, practice); return Reply(200, practice.View());
        } catch (Exception ex) { return Reply(400, new { error = "无法恢复基础练习", detail = ex.Message }); }
    }

    ApiReply PracticeStep(PracticeStepRequest request)
    {
        if (request.Id is null || !practices.TryGetValue(request.Id, out var practice)) return Reply(404, new { error = "练习已过期，请重新载入。" });
        using var profile = RunProfile.Use(RunProfile.For(practice.Character, 8));
        if (request.Revision != practice.Revision) return Reply(409, new { error = "练习操作已过期", state = practice.View() });
        try { practice.Apply(new(request.Kind, request.Action, request.Target, request.Value)); return Reply(200, practice.View()); }
        catch (Exception ex) { return Reply(400, new { error = "练习操作未执行", detail = ex.Message }); }
    }

    // A chief and a remembered technique can change later in the journey.
    // Record only the context available when each passage first appeared.
    sealed class DeliveryPages
    {
        readonly List<object> pages = [];
        int introAct, seen;

        public void Observe(RunState state)
        {
            if (state.Continuity is not { } c) return;
            int act = state.CurrentActIndex + 1;
            void Page(int passage) => pages.Add(new {
                act, passage, continuity = new { c.Replay, c.RetryAct, c.Generation, c.Memory, history = c.History.ToArray() }
            });
            while (seen < c.Milestones.Count) Page(c.Milestones[seen++]);
            if (state.Phase == RunPhase.Ancient && act > introAct) { introAct = act; Page(0); }
        }

        public ApiReply Read(Session session)
        {
            var state = session.Engine.State;
            if (state.Phase != RunPhase.Complete || !state.LastPlayerWon || state.PlayerHp <= 0 ||
                state.Continuity is not { Outcome: "victory" } c || !c.Milestones.Contains(5))
                return Reply(200, new { delivered = false });
            var view = (System.Text.Json.Nodes.JsonObject)session.View();
            foreach (string key in new[] { "id", "actions", "potionActions", "continuityCarry", "trace" }) view.Remove(key);
            return Reply(200, new { delivered = true, view, pages });
        }
    }

    ApiReply Start(StartRequest request, bool reading = false, LastExchange? exchange = null)
    {
        if (request.Ascension is < 0 or > 10) return Reply(400, new { error = "Ascension must be between 0 and 10" });
        if (request.Character is not ("ironclad" or "silent" or "regent" or "defect") || request.Character == "regent" && WuxiaRules.Revision(request.Rules) < 7 || request.Character == "defect" && WuxiaRules.Revision(request.Rules) < 8 || request.Seed is null || request.Seed.Length is < 1 or > 20 || !Regex.IsMatch(request.Seed, "^[A-Za-z0-9]+$")) return Reply(400, new { error = "Invalid run settings" });
        if (request.Actions is { Length: > MaxJourneyActions }) return Reply(400, new { error = "Save is too large" });
        if (request.Rules is not (WuxiaRules.LegacyVersion or WuxiaRules.FirstVersion or WuxiaRules.PreviousVersion or WuxiaRules.ThirdVersion or WuxiaRules.FourthVersion or WuxiaRules.FifthVersion or WuxiaRules.SixthVersion or WuxiaRules.SeventhVersion or WuxiaRules.EighthVersion or WuxiaRules.NinthVersion or WuxiaRules.TenthVersion or WuxiaRules.EleventhVersion or WuxiaRules.TwelfthVersion or WuxiaRules.ThirteenthVersion or WuxiaRules.FourteenthVersion or WuxiaRules.FifteenthVersion or WuxiaRules.SixteenthVersion or WuxiaRules.Version)) return Reply(400, new { error = "Unsupported rules version" });
        var session = new Session(request.Character, request.Seed, request.Rules, request.Ascension);
        using var profile = RunProfile.Use(session.Profile);
        session.Engine.Reset(request.Seed);
        JourneyContinuityRules.Inherit(session.Engine.State, request.Continuity);
        var pages = reading ? new DeliveryPages() : null;
        pages?.Observe(session.Engine.State);
        try {
            var actions=request.Actions ?? [];
            for (int i=0;i<actions.Length;i++) {
                var move=actions[i];
                // A resumed view exposes the final move's complete trace.
                // Earlier frames are never shown, but their actor order matters.
                if (exchange != null) exchange.Play(session, move);
                else if (!reading && i==actions.Length-1) session.Apply(move.Action, move.Target);
                else session.ApplyHistory(move.Action, move.Target);
                pages?.Observe(session.Engine.State);
            }
        }
        catch (Exception ex) { return Reply(400, new { error = "Save replay rejected", detail = ex.Message }); }
        // Reading never registers an actionable session or evicts a live one.
        if (exchange != null) return Reply(200, new { exchange = exchange.Finish(session) });
        if (pages != null) return pages.Read(session);
        if (sessions.Count >= 24) sessions.Remove(sessions.Keys.First());
        sessions.Add(session.Id, session);
        return Reply(200, session.View());
    }

    ApiReply Step(StepRequest request)
    {
        if (request.Id is null || (!sessions.TryGetValue(request.Id, out var session) && !samples.TryGetValue(request.Id, out session))) return Reply(404, new { error = "Session expired; reload to restore" });
        using var profile = RunProfile.Use(session.Profile);
        if (request.Revision != session.Revision) return Reply(409, new { error = "Stale action", state = session.View() });
        // Never apply a move which cannot be replayed by Start. In particular,
        // leave the last valid view, trace and random streams untouched.
        if (session.Revision >= MaxJourneyActions)
            return Reply(400, new { error = $"行程已达 {MaxJourneyActions} 步上限，这一步未执行。" });
        try { session.Apply(request.Action, request.Target); return Reply(200, session.View()); }
        catch (Exception ex) { return Reply(400, new { error = "Action rejected", detail = ex.Message }); }
    }

    ApiReply Sample(SampleRequest request)
    {
        if ((!DefectSamples.Names.Contains(request.Name) && !RegentSamples.Names.Contains(request.Name) && (sampleFactory is null || request.Name is not ("fire" or "handoff" or "pursuit" or "dossier" or "delivered" or "delivered-silent"))) || request.Actions is { Length: > MaxJourneyActions }) return Reply(400, new { error = "Invalid scene sample" });
        using var profile = RunProfile.Use(DefectSamples.Names.Contains(request.Name) ? RunProfile.For("defect",8) : RegentSamples.Names.Contains(request.Name) ? RunProfile.For("regent",7) : new(request.Name == "delivered-silent",0,6));
        try
        {
            var session = DefectSamples.Names.Contains(request.Name) ? DefectSamples.Create(request.Name) : RegentSamples.Names.Contains(request.Name) ? RegentSamples.Create(request.Name) : sampleFactory!(request.Name);
            foreach (var move in request.Actions ?? []) session.Apply(move.Action, move.Target);
            if (samples.Count >= 8) samples.Remove(sampleOrder.Dequeue());
            samples.Add(session.Id, session); sampleOrder.Enqueue(session.Id);
            return Reply(200, session.View());
        }
        catch (Exception ex) { return Reply(400, new { error = "Sample replay rejected", detail = ex.Message }); }
    }
}
