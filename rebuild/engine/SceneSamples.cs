using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

// Explicitly requested, isolated playable presentation samples. Ordinary /api/run
// and its replay initialization never use these controlled entry conditions.
static class SceneSamples
{
    public static Session Create(string name)
    {
        if (name is not ("fire" or "handoff" or "pursuit" or "dossier" or "delivered" or "delivered-silent")) throw new ArgumentException("Unknown scene sample");
        bool ending = name is "delivered" or "delivered-silent";
        var session = new Session(name == "delivered-silent" ? "silent" : "ironclad", "SCENESAMPLE", WuxiaRules.SixthVersion);
        session.Engine.Reset("SCENESAMPLE");
        if(name is "pursuit" or "dossier" || ending) { session.Engine.EnterNextAct(); session.Engine.EnterNextAct(); }
        var r=session.Engine.State;
        r.Floor=name=="pursuit"?36:12;
        r.PlayerHp=56; r.PlayerMaxHp=80; r.Gold=95;
        if(name=="handoff")
        {
            r.Continuity!.Milestones=[1]; r.Phase=RunPhase.Map;
        }
        else if(ending)
        {
            // Declared ending fixture, not a simulated or naturally won campaign.
            r.Floor=45;r.Phase=RunPhase.Complete;r.LastPlayerWon=true;
            r.Continuity!.Milestones=[1,2,3,4,5];r.Continuity.Resolved=true;r.Continuity.Outcome="victory";
        }
        else if(name=="dossier")
        {
            // Read-only display fixture; these explicit sample records never enter ordinary saves.
            r.Floor=38;r.Phase=RunPhase.Map;
            int strike=(int)typeof(RunEngine).Assembly.GetType("Sts2Emulator.GeneratedData.Cards",true)!.GetMethod("FindId",System.Reflection.BindingFlags.Public|System.Reflection.BindingFlags.Static)!.Invoke(null,["StrikeIronclad"])!;
            var c=r.Continuity!;c.Generation=1;c.Memory="Power";c.LastCard=strike;c.BlockPreparation=true;
            c.History=[new(0,1,8,68,"","Attack",strike,3,56,true,false),
                new(0,2,24,69,"Attack","Skill",strike,5,44,true,false),
                new(0,3,36,66,"Skill","Power",strike,7,28,true,true)];
        }
        else
        {
            if(name=="pursuit")
            {
                r.Continuity!.Facts=[new("family",1,true,1,5),new("transport",0,false,1,6)];
                r.Continuity.PendingStory="echo:family:watched";
            }
            RunNonCombatEffects.BeginEvent(r,39);
        }
        return session;
    }
}
