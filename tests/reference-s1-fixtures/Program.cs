using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.GeneratedData;

// Test host uses the unchanged production Session, without adding HTTP/debug routes.
var output=Path.GetFullPath(args[0]);
if(Directory.Exists(output))throw new Exception("Fresh fixture directory required");
Directory.CreateDirectory(output);
var json=new JsonSerializerOptions{IncludeFields=true,PropertyNamingPolicy=JsonNamingPolicy.CamelCase,WriteIndented=true,Converters={new JsonStringEnumConverter()}};
var sessionType=Assembly.Load("KGame.Rebuild").GetType("Session",true)!;
var cases=new List<string>();
foreach(bool silent in new[]{false,true})
{
    using var profile=RunProfile.Use(new(silent,0,6));
    string character=silent?"silent":"ironclad";
    object session=Activator.CreateInstance(sessionType,BindingFlags.Instance|BindingFlags.Public|BindingFlags.NonPublic,null,[character,"S1CONTROL",WuxiaRules.Version],null)!;
    var engine=(RunEngine)sessionType.GetProperty("Engine")!.GetValue(session)!;
    engine.Reset("S1CONTROL");
    JsonElement View()=>JsonSerializer.SerializeToElement(sessionType.GetMethod("View")!.Invoke(session,null),json);
    void Apply(int action,int target=-1)=>sessionType.GetMethod("Apply")!.Invoke(session,[action,target]);
    void Save(string name,Action<List<object>> exercise)
    {
        var before=View();var steps=new List<object>();exercise(steps);
        File.WriteAllText(Path.Combine(output,name+".json"),JsonSerializer.Serialize(new{scope="CONTROLLED boundaries, not a natural campaign. Combat starts with 999HP, 9 energy, +1000 Strength, ten native attacks and a declared map jump. Each recorded transition is production Session.Apply; no between-step combat edits.",view=before,steps},json));cases.Add(name);
    }
    void Step(List<object> steps,int action,int target=-1){Apply(action,target);steps.Add(new{action,target,view=View()});}
    // Both classes: actual native later-act map/ancient, elite memory, event support,
    // then native bosses/rewards/automatic chapter handoff. No random-seed search.
    for(int act=1;act<=3;act++)
    {
        var r=engine.State;
        if(r.CurrentActIndex+1!=act)throw new Exception("Boss reward did not advance act");
        if(act>1)Save(character+"-map-"+act,steps=>Step(steps,0));
        // Explicit event root -> later support fixture, retaining normal event costs.
        if(act==2)
        {
            r.PlayerHp=r.PlayerMaxHp=RunProfile.Current.MaxHp;r.Floor=20;
            r.Continuity!.Facts.Add(new("family",1,true,1,5));r.Continuity.PendingStory="echo:family:watched";
            RunNonCombatEffects.BeginEvent(r,RunConstants.EventThisOrThat);
            Save(character+"-echo",steps=>Step(steps,0));
            if(!r.Continuity.BlockPreparation)throw new Exception("Support not armed");
        }
        r.Floor=act*15;r.CurrentMapCoord=r.MapNodes.Values.Where(n=>n.NodeType==RunConstants.NodeBoss).Select(n=>(n.Col,n.Row)).Single();
        // Strong controlled combat deck and HP isolate boss/reward/mission plumbing.
        // No turn-by-turn enemy edits: all later phases and generated enemies run normally.
        var cardsType=typeof(RunEngine).Assembly.GetType("Sts2Emulator.GeneratedData.Cards",true)!;
        int card=(int)cardsType.GetMethod("FindId",BindingFlags.Public|BindingFlags.Static)!.Invoke(null,[silent?"DaggerSpray":"Thunderclap"])!;
        r.CurrentNodeType=r.LastResolvedRoomType=act==2?RunConstants.NodeElite:RunConstants.NodeBoss;
        if(act==2)
        {
            r.Continuity!.Memory="Attack";
            engine.StartCombat(Enumerable.Repeat(card,10).ToArray(),r.EliteEncounterSequence[0],[],999,999,[],99);
            Prepare();Save(character+"-elite",steps=>FinishCombat(steps));
            if(!r.Continuity.History.Last().Disrupted||r.Continuity.BlockPreparation)throw new Exception("Support not consumed exactly once");
        }
        r.CurrentNodeType=r.LastResolvedRoomType=RunConstants.NodeBoss;
        engine.StartCombat(Enumerable.Repeat(card,10).ToArray(),r.BossEncounterId,[],999,999,[],99);
        Prepare();Save(character+"-boss-"+act,steps=>
        {
            FinishCombat(steps);
            for(int n=0;n<20&&r.Phase is RunPhase.RelicReward or RunPhase.CardReward;n++)Step(steps,3);
            if(act<3&&r.CurrentActIndex+1!=act+1||act==3&&(r.Phase!=RunPhase.Complete||r.Continuity!.Outcome!="victory"))throw new Exception("Boss boundary failed");
        });
        void Prepare()
        {
            var c=r.ActiveCombat!;
            BuffSystem.Apply(c.PlayerBuffs,BuffId.Strength,1000);
            c.Energy=c.MaxEnergy=9;
        }
        void FinishCombat(List<object> steps)
        {
            for(int n=0;r.Phase==RunPhase.Combat&&n<160;n++)
            {
                var c=r.ActiveCombat!;var mask=new int[RunConstants.MaxActions];engine.WriteActionMask(mask);
                int action=Enumerable.Range(0,c.Hand.Count).FirstOrDefault(i=>mask[i]>0,-1);
                if(action<0)action=c.Hand.Count;
                Step(steps,action);
            }
            if(r.Phase==RunPhase.Combat||!r.LastPlayerWon)
            {
                File.WriteAllText(Path.Combine(output,character+"-failure.json"),View().GetRawText());
                throw new Exception("Controlled boss did not resolve: "+character+" act "+act+" phase "+r.Phase+" won "+r.LastPlayerWon);
            }
        }
    }
}
File.WriteAllText(Path.Combine(output,"index.json"),JsonSerializer.Serialize(new{cases},json));
Console.WriteLine(JsonSerializer.Serialize(new{output,cases=cases.Count}));
