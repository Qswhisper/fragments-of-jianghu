using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Xunit;

namespace Sts2Emulator.Tests;

public class BalanceRulerTests
{
    static CombatState TurnStartVictim(int id, params BuffState[] buffs)
    {
        var s = Fight.Hand().Enemy(hp: 2).State;
        s.Enemies[0].DefId = id;
        s.Enemies[0].Buffs = [.. buffs];
        s.Enemies[0].CurrentIntent = new(IntentType.Defend, 0);
        s.Relics = [new(RelicEffects.MercuryHourglass)];
        s.PlayerHp = 200;
        return s;
    }
    [Fact]
    public void LaboratoryDefaultsAndNestedScopesRestore()
    {
        using var p = RunProfile.Use(RunProfile.For("defect", 8));
        Assert.True(BalanceSimulationProfile.BroadTurnDeaths);
        Assert.True(BalanceSimulationProfile.MapReference);
        using (BalanceSimulationProfile.Use(new(MapReference: false, BroadTurnDeaths: true)))
        {
            Assert.False(BalanceSimulationProfile.MapReference);
            Assert.True(BalanceSimulationProfile.BroadTurnDeaths);
            Assert.True(ReferencePotions.Active);
            using (BalanceSimulationProfile.Use(new(BroadTurnDeaths: false))) Assert.False(BalanceSimulationProfile.BroadTurnDeaths);
            Assert.True(BalanceSimulationProfile.BroadTurnDeaths);
        }
        Assert.True(BalanceSimulationProfile.BroadTurnDeaths);
        Assert.True(BalanceSimulationProfile.MapReference);
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void LaboratorySwitchCanReproduceTheOldAxebotBehavior(bool broad)
    {
        using var p = RunProfile.Use(RunProfile.For("ironclad", 8));
        using var lab = BalanceSimulationProfile.Use(new(AuditTurnDeaths: true, BroadTurnDeaths: broad));
        var s = TurnStartVictim(KE.Axebot, new BuffState(BuffId.Stock, 2));
        var records = new List<BalanceSimulationProfile.DeathRecord>();
        BalanceSimulationProfile.DeathObserver = records.Add;
        StepResult result;
        try { result = CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15)); }
        finally { BalanceSimulationProfile.DeathObserver = null; }
        var record = Assert.Single(records);
        Assert.Equal("relic:151:MercuryHourglass", record.Source);
        Assert.Equal(broad, record.Applied);
        Assert.Equal(!broad, result.Terminal);
        if (broad)
        {
            Assert.True(s.Enemies[0].Hp > 0);
            Assert.Equal(1, BuffSystem.Get(s.Enemies[0].Buffs, BuffId.Stock));
            Assert.Contains("revive-or-reattach", record.Effects);
        }
    }
    [Theory]
    [InlineData(false)] [InlineData(true)]
    public void SubjectUsesExactlyOneReviveAndThenSpendsOneEnemyTurn(bool broad)
    {
        using var p = RunProfile.Use(RunProfile.For("ironclad", 8));
        using var lab = BalanceSimulationProfile.Use(new(BroadTurnDeaths: broad));
        var s = TurnStartVictim(KE.TestSubject, new BuffState(BuffId.Adaptable, 1));
        CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15));
        Assert.Equal(0, s.Enemies[0].Hp);
        Assert.Equal(1, BuffSystem.Get(s.Enemies[0].Buffs, BuffId.Reviving));
        CombatEngine.Step(s, s.Hand.Count, new CountingRandom(16));
        Assert.True(s.Enemies[0].Hp > 0);
        Assert.Equal(0, BuffSystem.Get(s.Enemies[0].Buffs, BuffId.Reviving));
        Assert.Equal(1, BuffSystem.Get(s.Enemies[0].Buffs, BuffId.PainfulStabs));
    }
    [Fact]
    public void BroadDeathsSpawnParasitesBeforeTheWinCheck()
    {
        using var p = RunProfile.Use(RunProfile.For("ironclad", 8));
        var s = TurnStartVictim(KE.PhrogParasite, new BuffState(BuffId.Infested, 4));
        var result = CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15));
        Assert.False(result.Terminal);
        Assert.Equal(4, s.Enemies.Count(e => e.DefId == KE.Wriggler));
    }
    [Fact]
    public void ADeathAlreadyHandledByTheInfernoPathIsNotPaidTwice()
    {
        using var p = RunProfile.Use(RunProfile.For("ironclad", 0));
        var s = TurnStartVictim(16);
        s.Relics = [new(RelicEffects.GremlinHorn)];
        BuffSystem.Apply(s.PlayerBuffs, BuffId.Inferno, 4);
        BuffSystem.Apply(s.PlayerBuffs, BuffId.InfernoSelfDamage, 1);
        CombatEngine.Step(s, s.Hand.Count, new CountingRandom(15));
        Assert.Equal(s.MaxEnergy + 1, s.Energy);
    }
}
