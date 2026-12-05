using System.Security.Cryptography;
using System.Text;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Xunit;
namespace Sts2Emulator.Tests;
public class KGameVersionPoolsTests
{
    // Captured from S4's actual r7 source before opening Defect in r8.
    static string Identity(IEnumerable<int> ids)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join(",",ids)))).ToLowerInvariant();
    [Fact] public void Revision7RetainsExactOrderedThreeProfessionGenerationPools()
    {
        Assert.Equal(new[]{Profession.Ironclad,Profession.Silent,Profession.Regent},Professions.ForRevision(7));
        using(var p=RunProfile.Use(RunProfile.For("ironclad",7))) {
            Assert.Equal(2,RunProfile.Current.OtherProfessionCount);Assert.Equal("342764fe12821dafd84b42840d354015ea1cbf0c1b6e11b95f2fbdb161aef6d6",Identity(RunProfile.Current.OtherCards.ToArray()));
            Assert.Equal("23285cb3fdb6a8a4f8bcdbfd8443e751db924752a4770c67138c36227f2273a9",Identity(RunProfile.Current.OtherPool(0).ToArray()));
            Assert.Equal("1cbaf903793ee8da555d94f16740849abea5036d0c06f1ebfadcee80312b0d77",Identity(RunProfile.Current.OtherPool(1).ToArray()));
        }
        using(var p=RunProfile.Use(RunProfile.For("silent",7))) {
            Assert.Equal(2,RunProfile.Current.OtherProfessionCount);Assert.Equal("72a6ffe3469a53e9cef3e4668fbabff8de0674318b86dcd597d8975b755c8a45",Identity(RunProfile.Current.OtherCards.ToArray()));
            Assert.Equal("409169b7f58808b7aea4e729b7dd986cabd705f2235077818422d15b21d720c0",Identity(RunProfile.Current.OtherPool(0).ToArray()));
            Assert.Equal("1cbaf903793ee8da555d94f16740849abea5036d0c06f1ebfadcee80312b0d77",Identity(RunProfile.Current.OtherPool(1).ToArray()));
        }
        using(var p=RunProfile.Use(RunProfile.For("regent",7))) {
            Assert.Equal(2,RunProfile.Current.OtherProfessionCount);Assert.Equal("ff6ebcb520ae93dd235e3b4fc09d3e125203c53f6cf987f882fe23991a54223d",Identity(RunProfile.Current.OtherCards.ToArray()));
            Assert.Equal("409169b7f58808b7aea4e729b7dd986cabd705f2235077818422d15b21d720c0",Identity(RunProfile.Current.OtherPool(0).ToArray()));
            Assert.Equal("23285cb3fdb6a8a4f8bcdbfd8443e751db924752a4770c67138c36227f2273a9",Identity(RunProfile.Current.OtherPool(1).ToArray()));
        }
    }
    [Fact] public void OnlyNewRevisionOpensFourAndLegacyStillHasOneOtherProfession()
    {
        Assert.Equal(4,Professions.ForRevision(8).Count);
        using(var p=RunProfile.Use(RunProfile.For("ironclad",8))) {Assert.Equal(3,RunProfile.Current.OtherProfessionCount);Assert.Contains(545,RunProfile.Current.OtherCards.ToArray());Assert.True(WuxiaRules.CardAllowed(545));}
        using(var p=RunProfile.Use(RunProfile.For("ironclad",7))) {Assert.DoesNotContain(545,RunProfile.Current.OtherCards.ToArray());Assert.False(WuxiaRules.CardAllowed(545));}
        using(var p=RunProfile.Use(RunProfile.For("silent",6))) {Assert.Equal(1,RunProfile.Current.OtherProfessionCount);Assert.Equal(Sts2Emulator.GeneratedData.CardPools.Ironclad.ToArray(),RunProfile.Current.OtherCards.ToArray());}
    }
}
