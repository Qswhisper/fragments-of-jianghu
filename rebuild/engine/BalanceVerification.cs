using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Rng;
using Data = Sts2Emulator.GeneratedData;

internal static class BalanceVerification
{
    public static void Snapshot(string output)
    {
        if (File.Exists(output)) throw new IOException("Fresh snapshot path required");
        var runs = new List<object>();
        foreach (var character in new[] { "ironclad", "silent", "regent", "defect" })
        foreach (var seed in new[] { "BALDET0001", "BALDET0002", "BALDET0003" })
        {
            using var profile = RunProfile.Use(RunProfile.For(character, 8));
            var session = new KGame.Runtime.Session(character, seed, WuxiaRules.NinthVersion);
            session.Engine.Reset(seed);
            var rows = new List<object>();
            for (int step = 0; step < 300; step++)
            {
                var view = JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!.AsObject();
                view.Remove("id");
                var clone = session.Engine.Clone().State;
                object Streams(object owner) => owner.GetType().GetProperties().Where(p => p.PropertyType == typeof(GameRng))
                    .Select(p => { var r = (GameRng)p.GetValue(owner)!; return new { name = p.Name, r.RawSeed, r.CallCount, next = r.NextInt() }; }).ToArray();
                var save = new { schema = 1, rules = WuxiaRules.NinthVersion, character, seed, actions = session.Actions.ToArray() };
                rows.Add(new { view, save, rng = Streams(clone.Rng), playerRng = Streams(clone.PlayerRng) });
                if (session.Engine.State.Phase == RunPhase.Complete) break;
                var mask = new int[RunConstants.MaxActions]; session.Engine.WriteActionMask(mask);
                int action = Array.FindIndex(mask, n => n != 0), target = -1;
                var c = session.Engine.State.ActiveCombat;
                if (session.Engine.State.Phase == RunPhase.Combat && c is not null && c.PendingSelection is null)
                {
                    if (action < c.Hand.Count && Data.Cards.Get(c.Hand[action].DefId).Target == CardTarget.AnyEnemy)
                        target = c.Enemies.FindIndex(e => e.Hp > 0);
                    if (action > c.Hand.Count) target = c.Enemies.FindIndex(e => e.Hp > 0);
                }
                session.Apply(action, target);
            }
            runs.Add(new { character, seed, rows });
        }
        File.WriteAllText(output, JsonSerializer.Serialize(runs, RunApi.Json), new UTF8Encoding(false));
        Console.WriteLine(JsonSerializer.Serialize(new { passed = true, runs = runs.Count, sha256 = Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(output))).ToLowerInvariant() }));
    }
}
