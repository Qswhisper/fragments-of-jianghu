using System.Text.Json;
using System.Text.Json.Nodes;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public class Pack16Tests
{
    static CombatState Victim(int id, params BuffState[] buffs)
    {
        var s = Fight.Hand().Enemy(hp: 2, defId: id, buffs: buffs).Enemy(hp: 100).State;
        foreach (var e in s.Enemies) e.CurrentIntent = new(IntentType.Defend, 0);
        s.Relics = [new(RelicEffects.MercuryHourglass)]; s.PlayerHp = 200;
        return s;
    }
    [Fact]
    public void ProductTurnStartPaysAxebotDeathHooks()
    {
        var s = Victim(KE.Axebot, new BuffState(BuffId.Stock, 2));
        CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15));
        Assert.True(s.Enemies[0].Hp > 0);
        Assert.Equal(1, BuffSystem.Get(s.Enemies[0].Buffs, BuffId.Stock));
    }
    [Fact]
    public void ProductTurnStartPaysOneGremlinHornEnergyAndDraw()
    {
        var s = Victim(KE.Chomper); s.Relics.Add(new(RelicEffects.GremlinHorn));
        s.DrawPile.AddRange(Enumerable.Repeat(new CardInstance(IC.StrikeIronclad, false), 12));
        CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15));
        Assert.Equal(s.MaxEnergy + 1, s.Energy); Assert.Equal(6, s.Hand.Count);
    }
    [Fact]
    public void ProductTurnStartSegmentReattachesWhileAnotherSegmentLives()
    {
        var s = Victim(KE.DecimillipedeSegment, new BuffState(BuffId.Reattach, 25));
        s.Enemies[1].DefId = KE.DecimillipedeSegment;
        var result = CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15));
        Assert.Contains(s.Enemies, e => e.Hp <= 0 && BuffSystem.Get(e.Buffs, BuffId.Reattach) > 0);
        Assert.False(result.Terminal);
    }
    [Fact]
    public void ProductTurnStartMagiKnightDeathRestoresDampenedUpgrades()
    {
        var s = Victim(KE.MagiKnight);
        s.ExhaustPile.Add(new(IC.StrikeIronclad, Upgraded: true));
        CardEffects.ApplyDampen(s);
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Dampen, 1);
        Assert.False(s.ExhaustPile[0].Upgraded);
        CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15));
        Assert.True(s.ExhaustPile[0].Upgraded);
        Assert.Equal(0, BuffSystem.Get(s.PlayerBuffs, BuffId.Dampen));
    }
    [Fact]
    public void ProductOpeningFestivePopperDeathUsesTheNormalDeathHook()
    {
        var s = Victim(KE.TwigSlimeS); s.Relics = [new(RelicEffects.FestivePopper), new(RelicEffects.GremlinHorn)];
        CombatEngine.BalanceOpeningTurnStart(s, new CountingRandom(15));
        Assert.DoesNotContain(s.Enemies, e => e.DefId == KE.TwigSlimeS);
        Assert.Equal(s.MaxEnergy + 1, s.Energy);
    }
    [Fact]
    public void ObscuraPreviewReportsSummonWithoutBorrowingItsHelpersPowers()
    {
        using var p = RunProfile.Use(RunProfile.For("ironclad", 8));
        var session = new Session("ironclad", "PACK16", WuxiaRules.Version); session.Engine.Reset(session.Seed);
        var fight = Fight.EncounterWithStream((int)CombatFactory.ActOneEncounter.Obscura, 0).State;
        session.Engine.State.Phase = RunPhase.Combat; session.Engine.State.ActiveCombat = fight;
        session.Engine.State.ActiveCombatRng = new CountingRandom(16);
        string before = JsonSerializer.Serialize(fight, new JsonSerializerOptions { IncludeFields = true });
        var view = JsonSerializer.SerializeToNode(session.View(), RunApi.Json)!;
        var intent = view["combat"]!["enemies"]![0]!["intent"]!["effects"]!.AsArray();
        Assert.Contains(intent, e => e!["kind"]!.GetValue<string>() == "summon" && e["amount"]!.GetValue<int>() == 1);
        Assert.DoesNotContain(intent, e => e!["id"]!.GetValue<string>() is "Minion" or "Illusion");
        Assert.Equal(before, JsonSerializer.Serialize(fight, new JsonSerializerOptions { IncludeFields = true }));
        Assert.Equal(0, session.Engine.State.ActiveCombatRng.CallCount);
    }
}
