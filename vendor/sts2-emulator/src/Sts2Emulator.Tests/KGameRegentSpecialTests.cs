using Sts2Emulator.Core;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.Core.Run;
using Sts2Emulator.GeneratedData;
using Xunit;
namespace Sts2Emulator.Tests;
public partial class KGameRegentTests
{
    public static IEnumerable<object[]> SpecialSources()=>new[]{"STRIKE_REGENT","DEFEND_REGENT","VENERATE","FALLING_STAR","METEOR_SHOWER","THE_SEALED_THRONE","SOVEREIGN_BLADE","MINION_STRIKE","MINION_SACRIFICE","MINION_DIVE_BOMB"}.SelectMany(k=>new[]{new object[]{k,false},new object[]{k,true}});
    [Theory,MemberData(nameof(SpecialSources))]
    public void SpecialSourceCardsResolveThroughR7(string key,bool upgraded)
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board(20);s.DrawPile=[new(Id("STRIKE_REGENT"),false)];Play(s,key,upgraded);Assert.Null(s.WuxiaPlay);Assert.True(s.Stars>=0);Assert.True(s.Energy>=0);
    }
    [Fact] public void DebrisCostsOneAndExhausts()
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board();s.Hand=[new(Id("DEBRIS"),false)];Assert.Contains(0,CombatEngine.ValidActions(s));CombatEngine.Step(s,0,new Random(1));Assert.Equal(9,s.Energy);Assert.Equal(Id("DEBRIS"),Assert.Single(s.ExhaustPile).DefId);
    }
    [Theory] [InlineData(58,"StarPotion")] [InlineData(35,"KingsCourage")] [InlineData(11,"CosmicConcoction")]
    public void RegentPotionsApplyFromTheRealA0UsePath(int id,string name)
    {
        using var profile=RunProfile.Use(RunProfile.For("regent",7));var s=Board(0);Assert.Equal(name,Potions.Get(id).Name);
        BuffSystem.Apply(s.PlayerBuffs,BuffId.Arsenal,1);BuffSystem.Apply(s.PlayerBuffs,BuffId.PillarOfCreation,3);BuffSystem.Apply(s.PlayerBuffs,BuffId.BlackHole,3);
        s.PotionSlots[0]=id;int hp=s.Enemies.Sum(e=>e.Hp);int action=s.Hand.Count+1;Assert.Contains(action,CombatEngine.ValidActions(s));CombatEngine.Step(s,action,new Random(13));Assert.Equal(0,s.PotionSlots[0]);
        if(id==58){Assert.Equal(3,s.Stars);Assert.Equal(3*s.Enemies.Count,hp-s.Enemies.Sum(e=>e.Hp));Assert.Equal(0,s.PlayerBlock);}
        if(id==35){var blade=Assert.Single(s.Hand);Assert.Equal(448,blade.DefId);Assert.Equal(15,blade.BonusDamage);Assert.Equal(1,s.CardsGeneratedThisCombat);}
        if(id==11){Assert.Equal(3,s.Hand.Count);Assert.All(s.Hand,c=>{Assert.True(c.Upgraded);Assert.True(CardPools.Colorless.Contains(c.DefId));Assert.False(c.FreeThisTurn);});Assert.Equal(3,s.CardsGeneratedThisCombat);Assert.Equal(9,s.PlayerBlock);}
    }
}
