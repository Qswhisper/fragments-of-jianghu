using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Xunit;

namespace Sts2Emulator.Tests;

public sealed class KGameJourneyLimitTests
{
    // This opening offers two bundles. Switching between them is a legal move
    // every time, so the test needs neither a fabricated session nor a long run.
    static StartRequest Journey(int count)
    {
        var moves = new Move[count];
        moves[0] = new(2);
        for (int i = 1; i < count; i++) moves[i] = new(i < 4 ? 0 : i % 2);
        return new("ironclad", "BR8000003", moves, "kgame-wuxia-0.107.1-r14");
    }

    static JsonObject Post(RunApi api, string path, object input, int expected = 200)
    {
        var reply = api.Handle("POST", path, JsonSerializer.Serialize(input, RunApi.Json));
        Assert.Equal(expected, reply.Status);
        return JsonNode.Parse(reply.Json)!.AsObject();
    }

    [Fact]
    public void LastSwitchSurvivesRejectedPurchaseAndRestoresOnAnotherHost()
    {
        var api = new RunApi();
        var start = Post(api, "run", Journey(11999));
        Assert.Equal("BundleSelect", (string?)start["phase"]);
        Assert.Equal(11999, (int)start["revision"]!);
        var id = (string)start["id"]!;
        var last = Post(api, "step", new StepRequest(id, 11999, 1));
        Assert.Equal(12000, (int)last["revision"]!);
        Assert.Equal(1, (int)last["bundle"]!["selected"]!);
        Assert.Contains(2, last["actions"]!.Deserialize<int[]>()!);

        Post(api, "step", new StepRequest(id, 12000, 2), 400);
        var stale = Post(api, "step", new StepRequest(id, 11999, 0), 409);
        Assert.True(JsonNode.DeepEquals(last, stale["state"]));
        var cold = Post(new RunApi(), "run", Journey(12000));
        cold.Remove("id");
        last.Remove("id");
        Assert.True(JsonNode.DeepEquals(last, cold));
        Assert.False((bool)Post(api, "read-delivery", Journey(12000))["delivered"]!);
        Post(api, "run", Journey(12001), 400);
        Post(api, "read-delivery", Journey(12001), 400);
    }
}
