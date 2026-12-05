using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

// Controlled UI fixtures, never compiled into the delivered rule library or host.
public sealed class FeedbackApi(Func<string, Session>? samples = null)
{
    readonly RunApi original = new(samples);
    Session? fixture;
    static ApiReply Reply(Session s) => new(200, JsonSerializer.Serialize(s.View(), RunApi.Json));
    public ApiReply Handle(string method, string path, string? body = null)
    {
        if (method == "POST" && path == "run" && JsonSerializer.Deserialize<StartRequest>(body!, RunApi.Json) is { } request && request.Seed.StartsWith("AUDITRECOVER"))
        {
            using var scope = RunProfile.Use(RunProfile.For("ironclad", 8));
            fixture = Create(request.Seed.EndsWith("UP"));
            foreach (var a in request.Actions ?? []) fixture.Apply(a.Action, a.Target);
            return Reply(fixture);
        }
        if (method == "POST" && path == "step" && fixture is not null && JsonSerializer.Deserialize<StepRequest>(body!, RunApi.Json) is { } move && move.Id == fixture.Id)
        {
            if (move.Revision != fixture.Revision) return new(409, "{\"error\":\"Stale fixture revision\"}");
            using var scope = RunProfile.Use(RunProfile.For("ironclad", 8));
            fixture.Apply(move.Action, move.Target);
            return Reply(fixture);
        }
        return original.Handle(method, path, body);
    }
    static Session Create(bool upgraded)
    {
        var s = new Session("ironclad", upgraded ? "AUDITRECOVERUP" : "AUDITRECOVER", WuxiaRules.Version);
        s.Engine.Reset(s.Seed);
        for (int i = 0; i < 40 && s.Engine.State.Phase != RunPhase.Combat; i++)
        {
            var mask = new int[RunConstants.MaxActions]; s.Engine.WriteActionMask(mask);
            s.Engine.Step(s.Engine.State.Phase == RunPhase.BundleSelect && s.Engine.State.SelectedBundle >= 0 ? 2 : Array.FindIndex(mask, x => x != 0), -1, out _, out _, out _);
        }
        var run = s.Engine.State; var c = run.ActiveCombat ?? throw new Exception("Fixture combat missing");
        var cards = JsonSerializer.SerializeToElement(Catalog.Build(), RunApi.Json).GetProperty("cards");
        CardInstance Card(string name, bool up = false) => new(cards.EnumerateArray().First(x => x.GetProperty("name").GetString() == name).GetProperty("id").GetInt32(), up);
        c.Hand = [Card("NeowsFury", upgraded)];
        // Duplicate definitions deliberately verify selection by current pile index.
        c.DiscardPile = [Card("StrikeIronclad"), Card("DefendIronclad"), Card("StrikeIronclad"), Card("Bash")];
        c.DrawPile = []; c.ExhaustPile = []; c.Energy = 9; c.PlayerBlock = 0; c.PlayerBuffs = [];
        c.Relics = []; run.Relics = []; run.Deck = [..c.Hand, ..c.DiscardPile];
        foreach (var e in c.Enemies) e.Hp = e.MaxHp = 500;
        return s;
    }
}
