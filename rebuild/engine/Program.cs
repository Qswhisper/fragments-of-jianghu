global using KGame.Runtime;
using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.StaticFiles;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data = Sts2Emulator.GeneratedData;

if (args.FirstOrDefault() == "--balance-snapshot") { BalanceVerification.Snapshot(args[1]); return; }
if (args.FirstOrDefault() == "--balance-sim") { Environment.ExitCode = BalanceSimulation.Run(args.Skip(1).ToArray()); return; }

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls(Environment.GetEnvironmentVariable("KGAME_BIND_URL") ?? "http://127.0.0.1:17658");
builder.Services.ConfigureHttpJsonOptions(o => { o.SerializerOptions.IncludeFields = true; o.SerializerOptions.Converters.Add(new JsonStringEnumConverter()); });
var app = builder.Build();
if (int.TryParse(Environment.GetEnvironmentVariable("KGAME_PARENT_PID"), out var parentPid)) {
    var parent = System.Diagnostics.Process.GetProcessById(parentPid);
    parent.EnableRaisingEvents = true;
    parent.Exited += (_, _) => app.Lifetime.StopApplication();
    if (parent.HasExited) app.Lifetime.StopApplication();
    app.Lifetime.ApplicationStopped.Register(parent.Dispose);
}
var root = Path.GetFullPath(Environment.GetEnvironmentVariable("KGAME_CONTENT_ROOT") ?? Path.Combine(AppContext.BaseDirectory, "../../../../../")).TrimEnd(Path.DirectorySeparatorChar);
if (!File.Exists(Path.Combine(root, "rebuild/product.html"))) throw new InvalidOperationException("Game content root not found");
if(args.Length==2&&args[0] is "--verification-fixtures" or "--verification-wuxia-fixtures") { FixtureExporter.Export(args[1],args[0]=="--verification-wuxia-fixtures");return; }
if(args.Length==2&&args[0]=="--verification-wuxia-validation-fixtures") { ValidationFixtureExporter.Export(args[1]);return; }
if(args.Length==2&&args[0]=="--verification-batch-one-fixtures") { BatchOneFixtureExporter.Export(args[1]);return; }
if(args.Length==2&&args[0]=="--verification-continuity-fixtures") { ContinuityFixtureExporter.Export(args[1]);return; }
var api = new KGame.Runtime.RunApi(SceneSamples.Create);
app.Use(async (ctx, next) => {
    ctx.Response.Headers.CacheControl = "no-store";
    if (ctx.Request.Host.Host is not ("127.0.0.1" or "localhost")) { ctx.Response.StatusCode = 403; return; }
    if (ctx.Request.Method == "POST" && ctx.Request.Headers.Origin is { Count: > 0 } origin && origin != "http://" + ctx.Request.Host) { ctx.Response.StatusCode = 403; return; }
    await next();
});
app.MapMethods("/api/{name}", ["GET", "POST"], async (HttpContext context, string name) => {
    using var reader = new StreamReader(context.Request.Body);
    var reply = api.Handle(context.Request.Method, name, context.Request.Method == "POST" ? await reader.ReadToEndAsync() : null);
    return Results.Content(reply.Json, "application/json", statusCode: reply.Status);
});
app.MapGet("/{**path}", (string? path) => {
    path = string.IsNullOrEmpty(path) ? "rebuild/product.html" : path.Replace('\\','/');
    var allowed = new[] {"assets/", "data/", "render/", "systems/", "scenes/", "art/realistic-combat/", "rebuild/ui/", "rebuild/product.html", "rebuild/play.html"};
    if (!allowed.Any(p => path.StartsWith(p, StringComparison.Ordinal)) || path.Contains("..") || path.Contains(':')) return Results.NotFound();
    var ext=Path.GetExtension(path).ToLowerInvariant();
    if (!new[]{".html",".js",".css",".json",".png",".webp",".jpg",".jpeg",".woff2",".ttf",".mp3",".ogg",".wav",".svg",".txt"}.Contains(ext)) return Results.NotFound();
    var full=Path.GetFullPath(Path.Combine(root,path));
    if (!full.StartsWith(root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase) || !File.Exists(full)) return Results.NotFound();
    new FileExtensionContentTypeProvider().TryGetContentType(full,out var mime);
    return Results.File(full,mime??"application/octet-stream");
});
app.Run();

// Compatibility for retained verification hosts which reflect KGame.Rebuild.Session.
sealed class Session(string character, string seed, string rules=WuxiaRules.LegacyVersion)
    : KGame.Runtime.Session(character, seed, rules);
