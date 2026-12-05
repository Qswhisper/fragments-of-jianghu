using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;

var output=Path.GetFullPath(args[0]);if(Directory.Exists(output))throw new Exception("Fresh output required");Directory.CreateDirectory(output);
var json=new JsonSerializerOptions{IncludeFields=true,PropertyNamingPolicy=JsonNamingPolicy.CamelCase,WriteIndented=true,Converters={new JsonStringEnumConverter()}};
var cases=new List<string>();
foreach(string character in new[]{"regent","defect"}){
 using var profile=RunProfile.Use(RunProfile.For(character,8));var s=new Session(character,"S7BCONTROL",WuxiaRules.Version);s.Engine.Reset(s.Seed);var engine=s.Engine;
 JsonElement View()=>JsonSerializer.SerializeToElement(s.View(),json);
 void Save(string name,Action<List<object>> exercise){var view=View();var steps=new List<object>();try{exercise(steps);File.WriteAllText(Path.Combine(output,name+".json"),JsonSerializer.Serialize(new{scope="CONTROLLED missing-flow plumbing only, never natural completion or build/balance evidence. Declared native-map boss jumps, 999HP, 9energy, +1000Strength and ten native AOE attacks per combat. One declared earlier family/transport fact for later support. Production Session.Apply, no between-step combat edits. UI cold replay uses fixture responder, not ordinary-save engine reconstruction.",view,steps},json));cases.Add(name);}catch(Exception e){File.WriteAllText(Path.Combine(output,name+"-failure.json"),JsonSerializer.Serialize(new{view,steps,current=View(),failure=e.ToString()},json));throw;}}
 void Step(List<object> steps,int action,int target=-1){s.Apply(action,target);steps.Add(new{action,target,view=View()});}
 for(int act=1;act<=3;act++){
  var r=engine.State;if(r.CurrentActIndex+1!=act)throw new Exception("Chapter did not advance");
  if(act>1)Save(character+"-map-"+act,m=>Step(m,0));
  if(act==2){r.PlayerHp=r.PlayerMaxHp=RunProfile.Current.MaxHp;r.Floor=20;r.Continuity!.Facts.Add(new("family",1,true,1,5));r.Continuity.Facts.Add(new("transport",0,false,1,7));r.Continuity.PendingStory="echo:family:watched";RunNonCombatEffects.BeginEvent(r,JourneyContinuityRules.EchoCarrier(r.Continuity.PendingStory));Save(character+"-echo",m=>Step(m,0));if(!r.Continuity.BlockPreparation)throw new Exception("Later support not armed");}
  r.Floor=act*15;r.CurrentMapCoord=r.MapNodes.Values.Where(n=>n.NodeType==RunConstants.NodeBoss).Select(n=>(n.Col,n.Row)).Single();
  var cards=typeof(RunEngine).Assembly.GetType("Sts2Emulator.GeneratedData.Cards",true)!;int id=(int)cards.GetMethod("FindId",BindingFlags.Public|BindingFlags.Static)!.Invoke(null,[character=="regent"?"CrushUnder":"SweepingBeam"])!;
  if(act==2){r.CurrentNodeType=r.LastResolvedRoomType=RunConstants.NodeElite;r.Continuity!.Memory="Attack";engine.StartCombat(Enumerable.Repeat(id,10).ToArray(),r.EliteEncounterSequence[0],[],999,999,[],99);Prepare();Save(character+"-elite",Finish);if(!r.Continuity.History.Last().Disrupted||r.Continuity.BlockPreparation)throw new Exception("Support consumption not exact");}
  r.CurrentNodeType=r.LastResolvedRoomType=RunConstants.NodeBoss;engine.StartCombat(Enumerable.Repeat(id,10).ToArray(),r.BossEncounterId,[],999,999,[],99);Prepare();Save(character+"-boss-"+act,m=>{Finish(m);for(int n=0;n<20&&r.Phase is RunPhase.RelicReward or RunPhase.CardReward;n++)Step(m,3);if(act<3&&r.CurrentActIndex+1!=act+1||act==3&&(r.Phase!=RunPhase.Complete||r.Continuity!.Outcome!="victory"))throw new Exception("Boss reward/chapter/ending boundary failed");});
  void Prepare(){var c=r.ActiveCombat!;BuffSystem.Apply(c.PlayerBuffs,BuffId.Strength,1000);c.Energy=c.MaxEnergy=9;}
  void Finish(List<object> m){for(int n=0;r.Phase==RunPhase.Combat&&n<220;n++){var c=r.ActiveCombat!;var mask=new int[RunConstants.MaxActions];engine.WriteActionMask(mask);int action=Enumerable.Range(0,c.Hand.Count).FirstOrDefault(i=>mask[i]>0,-1);if(action<0)action=c.Hand.Count;Step(m,action);}if(r.Phase==RunPhase.Combat||!r.LastPlayerWon)throw new Exception("Controlled combat did not resolve");}
 }
}
File.WriteAllText(Path.Combine(output,"index.json"),JsonSerializer.Serialize(new{cases},json));Console.WriteLine(JsonSerializer.Serialize(new{output,cases=cases.Count}));
