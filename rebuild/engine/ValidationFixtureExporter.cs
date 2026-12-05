using System.Text.Json;
using System.Text.Json.Serialization;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.GeneratedData;

// Bounded CLI-only probes. These are constructed states, never normal campaign evidence.
static class ValidationFixtureExporter
{
    public static void Export(string directory)
    {
        directory=Path.GetFullPath(directory);
        if(Directory.Exists(directory))throw new InvalidOperationException("Evidence directory already exists");
        Directory.CreateDirectory(directory);
        var json=new JsonSerializerOptions { IncludeFields=true,PropertyNamingPolicy=JsonNamingPolicy.CamelCase,
            WriteIndented=true,Converters={new JsonStringEnumConverter()} };
        var files=new List<string>();
        void Save(string name,Session session,params Move[] moves)
        {
            var before=JsonSerializer.SerializeToElement(session.View(),json);var steps=new List<object>();
            foreach(var move in moves){session.Apply(move.Action,move.Target);steps.Add(new{move.Action,move.Target,view=JsonSerializer.SerializeToElement(session.View(),json)});}
            File.WriteAllText(Path.Combine(directory,name+".json"),JsonSerializer.Serialize(new{scope="Controlled production engine, not natural play",view=before,steps},json));files.Add(name);
        }
        foreach(var revision in new[]{1,2})
        {
            using var profile=RunProfile.Use(new(false,0,revision));
            var session=new Session("ironclad","CORRUPTEDCHECK",revision==1?WuxiaRules.FirstVersion:WuxiaRules.PreviousVersion);
            session.Engine.Reset("CORRUPTEDCHECK");
            session.Engine.StartCombat([IC.StrikeIronclad,IC.DefendIronclad],(int)CombatFactory.ActOneEncounter.Cultists,[],80,80,[],99);
            var c=session.Engine.State.ActiveCombat!;c.Enemies.ForEach(e=>{e.Hp=e.MaxHp=500;e.Block=0;e.Buffs.Clear();});
            c.Hand=[new(IC.StrikeIronclad,false,Enchantment:Enchantment.Corrupted,EnchantAmount:1,ReplayCount:1)];c.Energy=3;
            BuffSystem.Apply(c.PlayerBuffs,BuffId.Inferno,6);BuffSystem.Apply(c.PlayerBuffs,BuffId.Buffer,1);
            Save("r"+revision+"-corrupted-replay",session,new Move(0,0));
            if(c.PlayerHp!=(revision==1?78:76))throw new Exception("Versioned self cost changed");
        }
        using(var profile=RunProfile.Use(new(false,0,WuxiaRules.Revision(WuxiaRules.Version))))
        {
            foreach(var gold in new[]{40,95,150})
            {
                var session=new Session("ironclad","SCRIPTORIUM",WuxiaRules.Version);session.Engine.Reset("SCRIPTORIUM");
                session.Engine.State.Gold=gold;RunNonCombatEffects.BeginEvent(session.Engine.State,RunConstants.EventWaterloggedScriptorium);
                if(gold==150){Save("scriptorium-150",session,new Move(2));if(session.Engine.State.Gold!=51||session.Engine.State.PendingSelectionCount!=2)throw new Exception("Two-card training cost mismatch");}
                else {Save("scriptorium-"+gold,session,new Move(3));if(session.Engine.State.Gold!=gold)throw new Exception("Leaving charged gold");}
            }
        }
        using(var profile=RunProfile.Use(new(false,0,WuxiaRules.Revision(WuxiaRules.Version))))
        foreach(var character in new[]{"ironclad","silent"})
        foreach(var ancient in new[]{"NONUPEIPE","TANX","VAKUU"})
        foreach(var choice in new[]{0,1,2})
        {
            using var characterProfile=RunProfile.Use(new(character=="silent",0,WuxiaRules.Revision(WuxiaRules.Version)));
            var session=new Session(character,"THIRDENTRY",WuxiaRules.Version);session.Engine.Reset("THIRDENTRY");
            session.Engine.EnterNextAct();session.Engine.EnterNextAct();session.Engine.State.Ancient=ancient;session.Apply(0,-1);
            var probe=session.Engine.Clone();var moves=new List<Move>{new(choice)};
            if(probe.Step(choice,-1,out _,out _,out _)!=0)throw new Exception("Ancient choice rejected");
            for(var i=0;i<24&&probe.State.Phase!=RunPhase.Map;i++)
            {
                var mask=new int[RunConstants.MaxActions];probe.WriteActionMask(mask);var action=Array.FindIndex(mask,x=>x!=0);
                if(action<0||probe.Step(action,-1,out _,out _,out _)!=0)throw new Exception("Ancient continuation stuck");
                moves.Add(new(action));
            }
            if(probe.State.Phase!=RunPhase.Map)throw new Exception("Ancient failed to return to map");
            Save("ancient-"+character+"-"+ancient+"-"+choice,session,moves.ToArray());
        }
        File.WriteAllText(Path.Combine(directory,"index.json"),JsonSerializer.Serialize(new{files},json));
        Console.WriteLine(directory);
    }
}
