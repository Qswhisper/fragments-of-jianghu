using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using System.Text.Json;

var output=Path.GetFullPath(args[0]);if(Directory.Exists(output))throw new Exception("Fresh output required");Directory.CreateDirectory(output);
var rows=new List<object>();
string[] echoes=["family:shelter","family:watched","family:distance","school:fellowship","school:divided","school:closed","transport:crossing","transport:joined","transport:bargain","informer:allies","informer:tracked","informer:receipt"];
if(args.Contains("--roots"))echoes=[];
if(args.Contains("--feral"))echoes=[];
foreach(var name in echoes)
{
 using var profile=RunProfile.Use(RunProfile.For("ironclad",8));var session=new Session("ironclad","S6DECLARED",WuxiaRules.Version);session.Engine.Reset(session.Seed);session.Engine.EnterNextAct();
 var r=session.Engine.State;r.Floor=20;r.Gold=300;r.PotionSlots[0]=1;
 var c=r.Continuity!;c.Milestones=[1,2];var parts=name.Split(':');string chain=parts[0],variant=parts[1];bool helped=variant is not("distance" or "closed" or "bargain" or "receipt");
 c.Facts.Add(new(chain,chain=="school"?(helped?0:1):(helped?1:0),helped,1,5));
 if(variant is "watched" or "divided" or "tracked")c.Facts.Add(new("transport",0,false,1,7));
 if(variant=="joined")c.Facts.Add(new("school",0,true,1,7));
 c.Memory="Attack";c.PendingStory="echo:"+name;
 RunNonCombatEffects.BeginEvent(r,JourneyContinuityRules.EchoCarrier(c.PendingStory));
 var before=JsonSerializer.SerializeToElement(session.View(),RunApi.Json);
 session.Apply(0,-1);var after=JsonSerializer.SerializeToElement(session.View(),RunApi.Json);
 var row=new{scope="DECLARED controlled facts and room; before/after is production Session.Apply(0), no natural origin or campaign claim",name,view=before,steps=new[]{new{action=0,target=-1,view=after}}};
 File.WriteAllText(Path.Combine(output,name.Replace(':','-')+".json"),JsonSerializer.Serialize(row,RunApi.Json));rows.Add(new{name,support=r.Continuity!.BlockPreparation,phase=r.Phase.ToString()});
}
if(args.Contains("--roots"))foreach(var (chain,id) in new[]{("family",39),("school",6),("transport",4),("informer",30)})
{
 using var profile=RunProfile.Use(RunProfile.For("ironclad",8));var session=new Session("ironclad","S6ROOT",WuxiaRules.Version);session.Engine.Reset(session.Seed);if(chain=="informer")session.Engine.EnterNextAct();var r=session.Engine.State;r.Floor=chain=="informer"?20:5;r.Gold=300;RunNonCombatEffects.BeginEvent(r,id);
 File.WriteAllText(Path.Combine(output,chain+".json"),JsonSerializer.Serialize(new{scope="Declared root room, no natural campaign",name=chain,view=session.View()},RunApi.Json));rows.Add(new{chain});
}
if(args.Contains("--feral"))
{
 using var profile=RunProfile.Use(RunProfile.For("defect",8));var session=DefectSamples.Create("defect-cycle");var c=session.Engine.State.ActiveCombat!;
 var cardType=typeof(RunEngine).Assembly.GetType("Sts2Emulator.GeneratedData.Cards",true)!;
 int Id(string name)=>(int)cardType.GetMethod("FindId",System.Reflection.BindingFlags.Public|System.Reflection.BindingFlags.Static)!.Invoke(null,[name])!;
 c.Hand=[new(Id("Feral"),false),new(Id("Claw"),false)];
 session.Apply(0,-1);session.Apply(0,0);
 if(BuffSystem.Get(c.PlayerBuffs,BuffId.FeralUsed)!=1||c.PursuitCards.Count!=2)throw new Exception("Feral quota/actual played cards do not match two resolutions");
 File.WriteAllText(Path.Combine(output,"feral.json"),JsonSerializer.Serialize(new{scope="Declared hand, two production Session.Apply actions Feral then zero-cost Claw; actual quota and pursuit count; not natural",view=session.View(),pursuitCards=c.PursuitCards},RunApi.Json));rows.Add(new{quota=1,actualPlayedCards=2});
}
File.WriteAllText(Path.Combine(output,"summary.json"),JsonSerializer.Serialize(new{scope="Declared presentation boundaries; echoes include one native first action; roots readonly; Feral two resolutions",cases=rows},RunApi.Json));Console.WriteLine("S6 fixture export: "+rows.Count);
