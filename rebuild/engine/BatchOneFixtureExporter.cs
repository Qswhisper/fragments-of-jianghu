using System.Text.Json;
using System.Text.Json.Serialization;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.GeneratedData;

// CLI-only controlled states and production Session.Apply results.
static class BatchOneFixtureExporter
{
    public static void Export(string directory)
    {
        if(Directory.Exists(directory))throw new Exception("Fresh directory required");Directory.CreateDirectory(directory);
        var j=new JsonSerializerOptions{IncludeFields=true,PropertyNamingPolicy=JsonNamingPolicy.CamelCase,WriteIndented=true,Converters={new JsonStringEnumConverter()}};
        using var p=RunProfile.Use(new(false,0,5));
        int C(string n)=>Cards.FindId(n)!.Value;
        Session New(bool silent=false,int act=1)
        {
            var s=new Session(silent?"silent":"ironclad","BATCHONE",WuxiaRules.Version);s.Engine.Reset("BATCHONE");
            for(int n=1;n<act;n++)s.Engine.EnterNextAct();
            s.Engine.StartCombat([IC.StrikeIronclad,IC.DefendIronclad],(int)CombatFactory.ActOneEncounter.Cultists,[],80,80,[],99);
            var c=s.Engine.State.ActiveCombat!;c.Enemies.ForEach(e=>{e.Hp=e.MaxHp=500;e.Buffs.Clear();});c.Hand.Clear();c.DrawPile.Clear();c.DiscardPile.Clear();c.Energy=9;
            return s;
        }
        void Save(string name,Session s,params Move[] moves)
        {
            var view=JsonSerializer.SerializeToElement(s.View(),j);var steps=new List<object>();
            foreach(var m in moves){s.Apply(m.Action,m.Target);steps.Add(new{m.Action,m.Target,view=JsonSerializer.SerializeToElement(s.View(),j)});}
            File.WriteAllText(Path.Combine(directory,name+".json"),JsonSerializer.Serialize(new{scope="Controlled production engine, not a natural journey",view,steps},j));
        }
        var repeat=New();var c=repeat.Engine.State.ActiveCombat!;c.Hand=[new(IC.StrikeIronclad,false,ReplayCount:2)];
        BuffSystem.Apply(c.PlayerBuffs,BuffId.Rage,3);BuffSystem.Apply(c.PlayerBuffs,BuffId.Afterimage,1);c.Relics.Add(new(RelicEffects.Shuriken));c.Relics.Add(new(RelicEffects.Kunai));Save("repeat-hooks",repeat,new Move(0,0));
        var discard=New(true);c=discard.Engine.State.ActiveCombat!;c.Hand=[new(C("Survivor"),false,ReplayCount:1),new(C("DaggerThrow"),false),new(C("Ricochet"),false),new(IC.DefendIronclad,false)];discard.Apply(0,-1);Save("discard-twice",discard,new Move(2),new Move(0));
        var retain=New(true);c=retain.Engine.State.ActiveCombat!;c.Hand=[new(C("DaggerThrow"),false),new(C("Ricochet"),false),new(C("SwordBoomerang"),false)];BuffSystem.Apply(c.PlayerBuffs,BuffId.WellLaidPlans,2);retain.Apply(c.Hand.Count,-1);Save("retain",retain,new Move(1),new Move(2));
        var exhaust=New();c=exhaust.Engine.State.ActiveCombat!;c.Hand=[new(IC.BurningPact,false),new(IC.StrikeIronclad,false),new(IC.DefendIronclad,false)];c.DrawPile=[new(IC.Bash,false),new(IC.Bash,false)];exhaust.Apply(0,-1);Save("exhaust-draw",exhaust,new Move(0));
        var curse=New(false,3);c=curse.Engine.State.ActiveCombat!;c.PendingSelection=new(){Kind=CardSelectionKind.CurseOfKnowledge,SourceCardDefId=0,Candidates=[0,1],GeneratedCandidates=[ST.Disintegration,ST.Sloth],Amount=7};Save("boss-cost",curse,new Move(0));
        var third=New(false,3);c=third.Engine.State.ActiveCombat!;c.Hand=[new(IC.DefendIronclad,false,ReplayCount:1)];BuffSystem.Apply(c.Enemies[0].Buffs,BuffId.WitheringPresence,2);Save("third-withering",third,new Move(0));
        var shop=New();var r=shop.Engine.State;r.ActiveCombat=null;r.Gold=999;
        var node=r.MapNodes.Values.First(n=>n.NodeType==RunConstants.NodeShop);r.CurrentMapCoord=(node.Col,node.Row);r.CurrentNodeType=RunConstants.NodeShop;RunRewardGenerator.EnterShop(r);
        r.ShopCards[0]=C("Squash");r.ShopCards[1]=C("Colossus");r.ShopRelics=[Relics.FindId("DollysMirror")!.Value,Relics.FindId("Pocketwatch")!.Value,Relics.FindId("TheBoot")!.Value];Save("shop-art",shop,new Move(7));
        var goods=New();r=goods.Engine.State;r.ActiveCombat=null;r.Phase=RunPhase.Ancient;r.NeowAwaitingProceed=false;r.NeowOptions=[128,221,220];Save("unillustrated-labels",goods);
        Console.WriteLine(directory);
    }
}
