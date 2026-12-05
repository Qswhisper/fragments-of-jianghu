// Actual Session.View card fields in declared read-only libraries; no rule actions.
using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
var selection=JsonDocument.Parse(File.ReadAllText(args[0])).RootElement.GetProperty("cards");
string output=Path.GetFullPath(args[1]);if(Directory.Exists(output))throw new Exception("Fresh output required");Directory.CreateDirectory(output);
foreach(string character in new[]{"ironclad","silent","regent","defect"})
{
 var ids=selection.EnumerateArray().Where(x=>x.GetProperty("class").GetString()==character).Select(x=>x.GetProperty("id").GetInt32()).ToArray();
 foreach(int rev in character=="defect"?new[]{8}:new[]{8,character=="regent"?7:6})
 {
  using var scope=RunProfile.Use(RunProfile.For(character,rev));
  var rules=rev==8?WuxiaRules.Version:$"kgame-wuxia-0.107.1-r{rev}";
  var s=new Session(character,"S7C4ARTONLY",rules);s.Engine.Reset(s.Seed);s.Engine.EnterNextAct();
  var r=s.Engine.State;r.Deck=[..ids.Select(id=>new CardInstance(id,false))];r.Phase=RunPhase.Map;r.Floor=20;
  File.WriteAllText(Path.Combine(output,$"cards-{character}-r{rev}.json"),JsonSerializer.Serialize(new{scope="Declared native CardInstances, readonly art library,zero rule actions; not a naturally acquired deck.",view=s.View()},RunApi.Json));
 }
}
Console.WriteLine("Four current and three legal historical native card libraries exported;zero rule actions.");
