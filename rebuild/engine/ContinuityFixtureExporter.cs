using System.Text.Json;
using System.Text.Json.Serialization;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.GeneratedData;

// CLI-only production snapshots; never an HTTP fixture or player-save mutation.
static class ContinuityFixtureExporter
{
    public static void Export(string directory)
    {
        if(Directory.Exists(directory))throw new Exception("Fresh directory required");Directory.CreateDirectory(directory);
        var j=new JsonSerializerOptions{IncludeFields=true,PropertyNamingPolicy=JsonNamingPolicy.CamelCase,WriteIndented=true,Converters={new JsonStringEnumConverter()}};
        using var p=RunProfile.Use(new(false,0,6));
        Session New(int act=1)
        {
            var s=new Session("ironclad","CONTINUITY",WuxiaRules.Version);s.Engine.Reset("CONTINUITY");
            for(int i=1;i<act;i++)s.Engine.EnterNextAct();var r=s.Engine.State;
            r.Floor=act*12;r.PlayerHp=r.PlayerMaxHp=80;r.Gold=999;
            r.Deck=[new(IC.StrikeIronclad,false),new(IC.DefendIronclad,false),new(Cards.FindId("Inflame")!.Value,false)];r.PotionSlots=[1,2,0];return s;
        }
        JsonElement View(Session s)=>JsonSerializer.SerializeToElement(s.View(),j);
        void Save(string name,Session s,params Move[] moves)
        {
            var view=View(s);var steps=new List<object>();foreach(var m in moves){s.Apply(m.Action,m.Target);steps.Add(new{m.Action,m.Target,view=View(s)});}
            File.WriteAllText(Path.Combine(directory,name+".json"),JsonSerializer.Serialize(new{scope="Controlled production Session.Apply, not a natural journey",view,steps},j));
        }
        Save("intro",New());var retry=New();JourneyContinuityRules.Inherit(retry.Engine.State,new(2,false,2,1,0,"Skill",IC.DefendIronclad));Save("retry",retry);
        var replay=New();JourneyContinuityRules.Inherit(replay.Engine.State,new(3,true,0,2,1,"Attack",IC.StrikeIronclad));Save("replay",replay);
        var replayHandoff=New();JourneyContinuityRules.Inherit(replayHandoff.Engine.State,new(4,true,2,2,1,"Attack",IC.StrikeIronclad));replayHandoff.Engine.State.Continuity!.Milestones=[1,2];Save("replay-handoff",replayHandoff);
        var decline=New(2);decline.Engine.State.Continuity!.Facts.Add(new("family",1,true,1,5));decline.Engine.State.Continuity.PendingStory="echo:family:shelter";RunNonCombatEffects.BeginEvent(decline.Engine.State,30);Save("decline-reunion",decline,new Move(3));
        foreach(var (chain,id) in new[]{("family",39),("school",6),("transport",4),("informer",30)})
            for(int a=0;a<2;a++){var s=New(chain=="informer"?2:1);RunNonCombatEffects.BeginEvent(s.Engine.State,id);Save("root-"+chain+"-"+a,s,new Move(a));}
        var variants=new[]{("family",true,0,"shelter"),("family",true,1,"watched"),("family",false,0,"distance"),
            ("school",true,0,"fellowship"),("school",true,1,"divided"),("school",false,0,"closed"),
            ("transport",true,0,"crossing"),("transport",true,2,"joined"),("transport",false,0,"bargain"),
            ("informer",true,0,"allies"),("informer",true,1,"tracked"),("informer",false,0,"receipt")};
        foreach(var (chain,helped,other,variant) in variants)
        {
            string key="echo:"+chain+":"+variant;int id=JourneyContinuityRules.EchoCarrier(key);
            for(int a=0;a<(id is 11 or 37?3:2);a++)
            {
                var s=New(3);var r=s.Engine.State;var c=r.Continuity!;
                c.Facts.Add(new(chain,chain=="school"?(helped?0:1):(helped?1:0),helped,chain=="informer"?2:1,5));
                if(other>0)c.Facts.Add(new(chain=="family"?"transport":"family",other==2?1:0,other==2,1,6));
                int x=0;while(JourneyContinuityRules.Hash(r.StringSeed+":people:3:"+(x,0))%100>=76)x++;r.CurrentMapCoord=(x,0);
                int selected=JourneyContinuityRules.ChooseEvent(r,6);if(selected!=id||c.PendingStory!=key)throw new Exception("Echo mismatch "+key);
                RunNonCombatEffects.BeginEvent(r,selected);Save(key.Replace(':','-')+"-"+a,s,new Move(a));
            }
        }
        var mission=New();
        for(int act=1;act<=3;act++)
        {
            if(act>1)mission.Engine.EnterNextAct();var r=mission.Engine.State;
            r.LastResolvedRoomType=r.CurrentNodeType=RunConstants.NodeBoss;r.Floor=act*15;
            mission.Engine.StartCombat(r.Deck.Select(c=>c.DefId).ToArray(),r.BossEncounterId,[],80,80,[],99);
            int actions=0;
            while(r.Phase==RunPhase.Combat&&actions++<20)
            {
                var c=r.ActiveCombat!;foreach(var e in c.Enemies){e.Hp=1;e.Block=0;e.Buffs.Clear();}
                c.Hand=[new(Cards.FindId("Whirlwind")!.Value,false)];c.Energy=9;c.PlayerBuffs.Clear();mission.Apply(0,0);
            }
            if(!r.LastPlayerWon)throw new Exception("Boss fixture did not win");
            Save("boss-"+act,mission);
            if(act==3){for(int n=0;n<15&&r.Phase!=RunPhase.Complete;n++)mission.Apply(3,-1);Save("delivered",mission);if(r.Continuity!.Outcome!="victory")throw new Exception("Missing delivery");}
        }
        var failed=New(2);failed.Engine.State.PlayerHp=3;RunNonCombatEffects.BeginEvent(failed.Engine.State,39);failed.Engine.State.Continuity!.Milestones=[1,2];failed.Apply(0,-1);Save("failed-carrying",failed);
        var pursuit=New(3);var ps=pursuit.Engine.State;ps.Continuity!.Generation=2;ps.Continuity.Memory="Attack";ps.Continuity.LastCard=IC.StrikeIronclad;
        ps.Continuity.History=[new(1,2,28,69,"Skill","Attack",IC.StrikeIronclad,4,32,true,true)];ps.Continuity.BlockPreparation=true;
        ps.LastResolvedRoomType=ps.CurrentNodeType=RunConstants.NodeElite;
        pursuit.Engine.StartCombat(ps.Deck.Select(c=>c.DefId).ToArray(),ps.EliteEncounterSequence[0],[],80,80,[],99);Save("pursuit",pursuit);
        Console.WriteLine(directory);
    }
}
