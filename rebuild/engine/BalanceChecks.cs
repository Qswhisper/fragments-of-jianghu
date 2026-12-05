using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

internal static class BalanceChecks
{
    internal static int Run(string[] args)
    {
        string output = args.Contains("--output") ? args[Array.IndexOf(args,"--output")+1] : throw new ArgumentException("Self-test needs output file");
        if(File.Exists(output))throw new IOException("Fresh output required");
        var checks=new List<string>();
        void Assert(bool condition,string label){if(!condition)throw new InvalidOperationException(label);checks.Add(label);}
        using(var p=RunProfile.Use(RunProfile.For("defect",8)))
        {
            Assert(WuxiaRules.Active&&WuxiaRules.Continuity&&RunProfile.Current.ReferenceMode,"Default product r8 stays adaptation/continuity/reference on");
            using(BalanceSimulation.Laboratory("B")) Assert(WuxiaRules.Active&&!WuxiaRules.Continuity&&RunProfile.Current.ReferenceMode,"B changes continuity only");
            Assert(WuxiaRules.Continuity,"B scope restores product profile");
        }
        foreach(var ch in new[]{"ironclad","silent","regent","defect"})
        {
            using var p=RunProfile.Use(RunProfile.For(ch,0));
            using(var laboratory=BalanceSimulation.Laboratory("C"))
            {
                Assert(!WuxiaRules.Active&&!WuxiaRules.Continuity&&!RunProfile.Current.ReferenceMode&&!Sts2Emulator.Core.Effects.ReferencePotions.Active&&RunProfile.Current.AscensionLevel==0&&RegentContent.Enabled&&DefectContent.Enabled,"C original A0, original potions and complete native content: "+ch);
                var e=new RunEngine();e.Reset("CHECK0001");Assert(e.State.Continuity is null&&e.State.PlayerHp==RunProfile.Current.MaxHp,"C initial HP, no continuity: "+ch);
            }
            Assert(RunProfile.Current.ReferenceMode,"C scope restores original ReferenceMode: "+ch);
        }
        using(var p=RunProfile.Use(RunProfile.For("ironclad",8)))
        {
            var a=new RunEngine();a.Reset("CHECK0002");RunEngine b;
            using(BalanceSimulation.Laboratory("B")){b=new();b.Reset("CHECK0002");}
            int[] Observe(RunEngine e){var obs=new int[RunConstants.RunObsSize];e.WriteObservation(obs);return obs;}
            Assert(Observe(a).SequenceEqual(Observe(b)),"A/B reset observations identical outside continuity");
            Assert(JsonSerializer.Serialize(a.State.Rng)==JsonSerializer.Serialize(b.State.Rng),"A/B initial RNG seeds and counters identical");
            var s=a.State;s.LastResolvedRoomType=RunConstants.NodeElite;s.Continuity!.Memory="Attack";
            int scheduled=s.EliteEncounterSequence[0];
            using(BalanceSimulation.Laboratory("B"))Assert(JourneyContinuityRules.ChooseElite(s,scheduled)==scheduled,"B keeps scheduled elite");
            Assert(s.Continuity.ActivePreparation=="","B does not mutate pursuit bookkeeping");
        }
        using(var p=RunProfile.Use(RunProfile.For("ironclad",8)))
        {
            var e=new RunEngine();e.Reset("CHECK0003");
            for(int i=0;i<50&&e.State.Phase!=RunPhase.Combat;i++){var legal=BalancePolicy.Legal(e);int n=legal.First();if(e.Step(n,-1,out _,out _,out _)!=0)throw new Exception("Fixture action failed");}
            Assert(e.State.Phase==RunPhase.Combat,"Natural rule API reaches combat for policy isolation test");
            string Fingerprint()=>JsonSerializer.Serialize(new{obs=Capture(),rng=e.State.Rng,hand=e.State.ActiveCombat!.Hand,draw=e.State.ActiveCombat.DrawPile},RunApi.Json);
            int[] Capture(){var obs=new int[RunConstants.RunObsSize];e.WriteObservation(obs);return obs;}
            var before=Fingerprint();int rejected=0;var x=BalancePolicy.Fight(e,"lookahead",1234,ref rejected);var y=BalancePolicy.Fight(e,"lookahead",1234,ref rejected);
            Assert(x==y,"Lookahead same observation and resampling seed chooses same move");
            Assert(before==Fingerprint(),"Policy prediction leaves played engine, hand, hidden pile and RNG unchanged");
        }
        BalanceJson.Write(output,new{passed=true,checks});Console.WriteLine(JsonSerializer.Serialize(new{passed=true,checks=checks.Count}));return 0;
    }
}
