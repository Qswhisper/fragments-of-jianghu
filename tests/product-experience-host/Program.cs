using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

// Test-only host: a declared combat setup, followed exclusively by Session.Apply.
// The fixed setup does not claim that these cards were naturally acquired.
var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://127.0.0.1:0");
var app = builder.Build();
var root = Path.GetFullPath(Environment.GetEnvironmentVariable("KGAME_CONTENT_ROOT")!).TrimEnd(Path.DirectorySeparatorChar);
var api = new RunApi();
Session? fixture = null;
Session PotionChoice()
{
    using var scope = RunProfile.Use(RunProfile.For("ironclad", 8));
    var session = new Session("ironclad", "AUDITPOTION", WuxiaRules.Version);
    session.Engine.Reset(session.Seed);
    for (int i = 0; i < 40 && session.Engine.State.Phase != RunPhase.Combat; i++)
    {
        var mask = new int[RunConstants.MaxActions];
        session.Engine.WriteActionMask(mask);
        var action = session.Engine.State.Phase == RunPhase.BundleSelect && session.Engine.State.SelectedBundle >= 0 ? 2 : Array.FindIndex(mask, x => x != 0);
        session.Engine.Step(action, -1, out _, out _, out _);
    }
    var run = session.Engine.State;
    var combat = run.ActiveCombat ?? throw new Exception("Combat setup failed");
    var cards = System.Text.Json.JsonSerializer.SerializeToElement(Catalog.Build(), RunApi.Json).GetProperty("cards");
    CardInstance Card(string name) => new(cards.EnumerateArray().First(x => x.GetProperty("name").GetString() == name).GetProperty("id").GetInt32(), false);
    combat.Hand = [Card("Headbutt")];
    combat.DiscardPile = [Card("StrikeIronclad"), Card("DefendIronclad"), Card("Bash")];
    combat.DrawPile = []; combat.ExhaustPile = [];
    combat.Relics = []; run.Relics = []; run.Deck = [..combat.Hand, ..combat.DiscardPile];
    combat.PlayerBuffs = []; combat.PlayerBlock = 0; combat.Energy = 3;
    combat.PotionSlots[0] = 5; run.PotionSlots[0] = 5;
    combat.MaxPotionSlots = run.MaxPotionSlots = 3;
    foreach (var enemy in combat.Enemies) enemy.Hp = enemy.MaxHp = 500;
    return session;
}
app.MapMethods("/api/{name}", ["GET", "POST"], async (HttpContext context, string name) =>
{
    using var reader = new StreamReader(context.Request.Body);
    var body = await reader.ReadToEndAsync();
    ApiReply reply;
    if (name == "run" && System.Text.Json.JsonSerializer.Deserialize<StartRequest>(body, RunApi.Json) is { Seed: not null } setup
        && P2Cases.Create(setup) is { } p2)
    {
        fixture = p2;
        using var profile = RunProfile.Use(p2.Profile);
        reply = new(200, System.Text.Json.JsonSerializer.Serialize(p2.View(), RunApi.Json));
    }
    // The chapter fixture starts at the ferry, not at the seed's first room.
    // Validate its moves against that same start. There is no recorded exchange
    // for this constructed journey. Ordinary seed replays still go to RunApi.
    else if (name == "read-last-exchange" &&
        System.Text.Json.JsonSerializer.Deserialize<StartRequest>(body, RunApi.Json) is { Seed: "P2ROAD" } road &&
        P2Cases.Create(road) is { } replay)
    {
        if (fixture is null || replay.Revision != fixture.Revision ||
            replay.Engine.State.Phase != RunPhase.Complete || replay.Engine.State.PlayerHp != fixture.Engine.State.PlayerHp)
            return Results.StatusCode(400);
        reply = new(200, System.Text.Json.JsonSerializer.Serialize(new { exchange = (object?)null }, RunApi.Json));
    }
    else if (name == "run" && System.Text.Json.JsonSerializer.Deserialize<StartRequest>(body, RunApi.Json)?.Seed == "AUDITPOTION")
    {
        fixture = PotionChoice();
        using var scope = RunProfile.Use(RunProfile.For("ironclad", 8));
        reply = new(200, System.Text.Json.JsonSerializer.Serialize(fixture.View(), RunApi.Json));
    }
    else if (name == "step" && fixture is not null && System.Text.Json.JsonSerializer.Deserialize<StepRequest>(body, RunApi.Json) is { } move && move.Id == fixture.Id)
    {
        using var scope = RunProfile.Use(fixture.Seed == "AUDITPOTION" ? RunProfile.For("ironclad", 8) : fixture.Profile);
        if (move.Revision != fixture.Revision) return Results.StatusCode(409);
        fixture.Apply(move.Action, move.Target);
        reply = new(200, System.Text.Json.JsonSerializer.Serialize(fixture.View(), RunApi.Json));
    }
    else reply = api.Handle(context.Request.Method, name, body);
    return Results.Content(reply.Json, "application/json", statusCode:reply.Status);
});
app.MapGet("/{**path}", (string? path) =>
{
    path ??= "rebuild/product.html";
    var allowed = new[] {"rebuild/product.html", "rebuild/ui/", "assets/", "data/", "systems/", "render/", "scenes/", "art/realistic-combat/"};
    if (path.Contains("..") || path.Contains(':') || !allowed.Any(x => path.StartsWith(x, StringComparison.Ordinal))) return Results.NotFound();
    var full = Path.GetFullPath(Path.Combine(root, path));
    if (!full.StartsWith(root + Path.DirectorySeparatorChar) || !File.Exists(full)) return Results.NotFound();
    new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider().TryGetContentType(full, out var mime);
    return Results.File(full, mime ?? "application/octet-stream");
});
app.Run();
