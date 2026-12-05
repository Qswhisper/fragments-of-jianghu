// Review-only declared states. No change to production initialization or rules.
using System.Text.Json;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

string output=Path.GetFullPath(args[0]);
if(Directory.Exists(output))throw new Exception("Fresh output required");
Directory.CreateDirectory(output);
var rows=new List<object>();
JsonElement View(Session s)=>JsonSerializer.SerializeToElement(s.View(),RunApi.Json);
void Require(bool ok,string message){if(!ok)throw new Exception(message);}
void Save(string name,object value)=>File.WriteAllText(Path.Combine(output,name+".json"),JsonSerializer.Serialize(value,RunApi.Json));
Session New(string character){var s=new Session(character,"S7CREVIEW",WuxiaRules.Version);s.Engine.Reset(s.Seed);return s;}
if(args.Contains("--colors-only"))
{
 var cardData=typeof(RunEngine).Assembly.GetType("Sts2Emulator.GeneratedData.Cards",true)!;
 foreach(var (character,names) in new[]{("ironclad",new[]{"Bloodletting","Rupture","Hemokinesis"}),("silent",new[]{"DeadlyPoison","NoxiousFumes","BladeDance"})})
 {
  using var scope=RunProfile.Use(RunProfile.For(character,8));var s=New(character);s.Engine.EnterNextAct();var r=s.Engine.State;
  r.Deck=[..names.Select(n=>new CardInstance((int)cardData.GetMethod("FindId",System.Reflection.BindingFlags.Public|System.Reflection.BindingFlags.Static)!.Invoke(null,[n])!,false))];r.Phase=RunPhase.Map;r.Floor=20;
  Save("colors-"+character,new{scope="Declared three actual card instances solely for current class-color presentation; zero rule actions.",view=View(s)});
 }
 Console.WriteLine("Two read-only class-color libraries exported.");return;
}
foreach(int gold in new[]{99,100,250,350})
{
 using var scope=RunProfile.Use(RunProfile.For("ironclad",8));var s=New("ironclad");var r=s.Engine.State;r.Floor=12;r.Gold=gold;
 RunNonCombatEffects.BeginEvent(r,RunConstants.EventWelcomeToWongos);
 var v=View(s);Save("wongo-"+gold,new{scope="Declared event and purse; read-only display, not natural acquisition.",view=v});
 rows.Add(new{name="wongo-"+gold,actions=v.GetProperty("actions").EnumerateArray().Select(x=>x.GetInt32()).ToArray()});
}
for(int action=0;action<4;action++)
{
 using var scope=RunProfile.Use(RunProfile.For("ironclad",8));var s=New("ironclad");var r=s.Engine.State;r.Floor=12;r.Gold=350;
 RunNonCombatEffects.BeginEvent(r,RunConstants.EventWelcomeToWongos);var before=View(s);
 string deck=JsonSerializer.Serialize(before.GetProperty("deck"));int relics=r.Relics.Count;s.Apply(action,-1);var after=View(s);
 int paid=action<3?100*(action+1):0;Require(r.Gold==350-paid,"Wrong actual price");
 Require(deck==JsonSerializer.Serialize(after.GetProperty("deck")),"Unexpected deck change");
 Require(r.Relics.Count==relics+(action<3?1:0),"Unexpected relic count");
 Save("wongo-step-"+action,new{scope="Declared Wongo event, one production Session.Apply per case. Not a natural encounter.",view=before,steps=new[]{new{action,target=-1,view=after}},paid,deckEqual=true});
 rows.Add(new{name="wongo-step-"+action,ruleActions=1,paid,deckEqual=true});
}
foreach(string character in new[]{"ironclad","silent","regent","defect"})
{
 using var scope=RunProfile.Use(RunProfile.For(character,8));var s=New(character);var r=s.Engine.State;r.Floor=12;r.Phase=RunPhase.Map;
 var before=View(s);RunNonCombatEffects.ApplyRelicPickup(r,RunConstants.RelicPaelsClaw);var after=View(s);
 var deck=after.GetProperty("deck").EnumerateArray().ToArray();
 int tagged=deck.Count(c=>c.GetProperty("defendTag").GetBoolean());
 int enchanted=deck.Count(c=>c.GetProperty("enchantment").GetString()=="Goopy");
 Require(tagged>0&&tagged==enchanted,"Defend tag does not match Goopy recipients");
 Require(deck.Where(c=>!c.GetProperty("defendTag").GetBoolean()).All(c=>c.GetProperty("enchantment").GetString()!="Goopy"),"Enchanted a non-Defend card");
 Save("pael-"+character,new{scope="Declared PaelsClaw pickup on native starter deck; direct fixture setup, zero Session.Apply actions.",before,view=after,tagged,enchanted});
 rows.Add(new{name="pael-"+character,tagged,enchanted,ruleActions=0});
}
// Full actual mapped new-class cards for the production card renderer in the review sheet.
var map=JsonDocument.Parse(File.ReadAllText("rebuild/ui/s6-art.json"));
foreach(string character in new[]{"regent","defect"})
{
 using var scope=RunProfile.Use(RunProfile.For(character,8));var s=New(character);s.Engine.EnterNextAct();var r=s.Engine.State;
 var words=JsonDocument.Parse(File.ReadAllText("rebuild/ui/"+character+"-copy.json")).RootElement.GetProperty("cards");
 r.Deck=[..map.RootElement.GetProperty("cards").EnumerateObject().Where(p=>words.TryGetProperty(p.Value.GetProperty("key").GetString()!,out _)).Select(p=>new CardInstance(int.Parse(p.Name),false))];
 r.Phase=RunPhase.Map;r.Floor=20;
 Save("cards-"+character,new{scope="Declared mapped card library, actual Session.View card fields; no RNG search or rule actions.",view=View(s)});
}
Save("summary",new{passed=true,scope="S7C bounded wording questions and contextual rendering only.",ruleActions=4,cases=rows});
Console.WriteLine(JsonSerializer.Serialize(new{passed=true,cases=rows.Count,ruleActions=4}));
