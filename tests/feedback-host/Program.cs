using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

// Test-only host: a declared combat setup, followed exclusively by Session.Apply.
// The fixed setup does not claim that these cards were naturally acquired.
var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://127.0.0.1:0");
var app = builder.Build();
var root = Path.GetFullPath(Environment.GetEnvironmentVariable("KGAME_CONTENT_ROOT")!).TrimEnd(Path.DirectorySeparatorChar);
var api = new FeedbackApi();
app.MapMethods("/api/{name}", ["GET", "POST"], async (HttpContext context, string name) =>
{
    using var reader = new StreamReader(context.Request.Body);
    var reply = api.Handle(context.Request.Method, name, await reader.ReadToEndAsync());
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
