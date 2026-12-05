using System.Text.Json;
using System.Text.Json.Nodes;
using System.Security.Cryptography;
using KGame.Runtime;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Data=Sts2Emulator.GeneratedData;

string output=args[0];
if(File.Exists(output))throw new IOException("Fresh evidence path required");
var checks=new List<string>();var smoke=new List<object>();object? controlledVictory=null;
void Check(bool value,string label){if(!value)throw new Exception(label);checks.Add(label);}
string Canon(object view){var n=JsonSerializer.SerializeToNode(view,RunApi.Json)!.AsObject();n.Remove("id");return n.ToJsonString(RunApi.Json);}
JsonObject Call(RunApi api,string path,object body,int status=200){var r=api.Handle("POST",path,JsonSerializer.Serialize(body,RunApi.Json));if(r.Status!=status)throw new Exception($"{path} expected {status}, actual {r.Status}: {r.Json}");Check(true,$"{path} HTTP {status}");return JsonNode.Parse(r.Json)!.AsObject();}
try{
    Check(RunProfile.Current.AscensionLevel==8&&!RunProfile.Current.ReferenceMode,"Upstream default stays A8/adaptation off");
    var independent=RunProfile.For("defect",8,9);
    Check(independent.ReferenceMode&&(independent with{AscensionLevel=0}).ReferenceMode,"Product adaptation independent of difficulty");
    using(RunProfile.Use(independent with{Reference=false}))Check(!ReferencePotions.Active,"Explicit adaptation off also disables reference potions");
    var api=new RunApi();
    foreach(var invalid in new object[]{-1,11,1.5,"8",null!})Call(api,"run",new{character="ironclad",seed="ASCINVALID",rules=WuxiaRules.Version,ascension=invalid},400);
    foreach(var character in new[]{"ironclad","silent","regent","defect"})
    for(int level=1;level<=10;level++){
        var s=new Session(character,"ASCSMOKE001",WuxiaRules.Version,level);
        using var profile=RunProfile.Use(s.Profile);s.Engine.Reset(s.Seed);
        Check(ReferencePotions.Active&&RunProfile.Current.ReferenceMode,$"{character}/A{level}: adaptation and potions stay on");
        Check(s.Engine.State.PlayerHp==(int)(s.Profile.MaxHp*(level>=2?.8:1)),$"{character}/A{level}: initial HP");
        Check(s.Engine.State.MaxPotionSlots==(level>=4?2:3),$"{character}/A{level}: potion belt");
        Check(s.Engine.State.Deck.Count(c=>c.DefId==RunConstants.CardAscendersBane)==(level>=5?1:0),$"{character}/A{level}: starting curse");
        Check(RunConstants.MapEliteCount==8,$"{character}/A{level}: elite quota");
        if(level==1)Check(s.Engine.State.MapNodes.Values.Count(n=>n.NodeType==RunConstants.NodeElite)==8,$"{character}/A1: actual generated map contains eight elites");
        Check(level<10?s.Engine.State.SecondBossEncounterId==0:s.Engine.State.SecondBossEncounterId!=0&&s.Engine.State.SecondBossEncounterId!=s.Engine.State.Acts[^1].BossEncounterId,$"{character}/A{level}: second boss generation");
        var run=new BalanceRun{Seed=s.Seed,Policy="greedy"};
        for(int i=0;i<60&&s.Engine.State.Phase!=RunPhase.Complete;i++){
            var move=BalancePolicy.Choose(s.Engine,run);s.Apply(move.Action,move.Target);run.Actions.Add(move);
        }
        var expected=Canon(s.View());
        var replay=Call(api,"run",new{character,seed=s.Seed,rules=WuxiaRules.Version,ascension=level,actions=s.Actions});
        Check(Canon(replay)==expected,$"{character}/A{level}: action save replays byte-identical rule view");
        if(s.Engine.State.Phase!=RunPhase.Complete){
            var move=BalancePolicy.Choose(s.Engine,run);s.Apply(move.Action,move.Target);
            var next=Call(api,"step",new{id=replay["id"]!.GetValue<string>(),revision=replay["revision"]!.GetValue<int>(),action=move.Action,target=move.Target});
            Check(Canon(next)==Canon(s.View()),$"{character}/A{level}: next Step keeps difficulty");
        }
        var hash=Convert.ToHexString(SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(Canon(s.View())))).ToLowerInvariant();
        smoke.Add(new{character,level,actions=s.Actions.Count,phase=s.Engine.State.Phase.ToString(),sha256=hash});
    }
    api=new RunApi(); // Independent check; do not reuse the 40-run API's 24-session cache.
    var zero=Call(api,"run",new{character="ironclad",seed="ASCLEGACY",rules=WuxiaRules.Version});
    var explicitZero=Call(api,"run",new{character="ironclad",seed="ASCLEGACY",rules=WuxiaRules.Version,ascension=0});
    Check(Canon(zero)==Canon(explicitZero)&&!zero.ContainsKey("ascension"),"Missing difficulty restores A0 with unchanged view schema");
    Check(zero["map"]!.AsArray().Count(n=>n!["type"]!.GetValue<int>()==RunConstants.NodeElite)==5,"A0 actual generated map contains five elites");
    var high=Call(api,"run",new{character="silent",seed="ASCHIGH",rules=WuxiaRules.Version,ascension=9});
    zero=Call(api,"step",new{id=zero["id"]!.GetValue<string>(),revision=0,action=zero["actions"]![0]!.GetValue<int>()});
    high=Call(api,"step",new{id=high["id"]!.GetValue<string>(),revision=0,action=high["actions"]![0]!.GetValue<int>()});
    Check(!zero.ContainsKey("ascension")&&high["ascension"]!.GetValue<int>()==9,"Interleaved A0/A9 sessions keep separate profiles");
    Call(api,"step",new{id=high["id"]!.GetValue<string>(),revision=0,action=0},409);
    Check(RunProfile.Current.AscensionLevel==8&&!RunProfile.Current.ReferenceMode,"API scopes restore ambient upstream profile");
    foreach(int level in new[]{3,4,6,7}){
        using var p=RunProfile.Use(RunProfile.For("ironclad",8,level));var e=new RunEngine();e.Reset("ASCSHOP001");RunRewardGenerator.EnterShop(e.State);
        Check(e.State.ShopCosts[RunConstants.ShopRemoveAction]==(level>=6?100:75),$"A{level}: Inflation removal price");
        Check(e.State.PotionSlots.Take(e.State.MaxPotionSlots).Count()==(level>=4?2:3),$"A{level}: adapted shop and potion belt coexist");
    }
    foreach(int level in new[]{2,3}){
        using var p=RunProfile.Use(RunProfile.For("ironclad",8,level));var e=new RunEngine();e.Reset("ASCGOLD");e.State.CurrentNodeType=e.State.LastResolvedRoomType=RunConstants.NodeBoss;
        RunRewardGenerator.GenerateCombatRewards(e.State);Check(e.State.RewardGold==(level==2?100:75),$"A{level}: observable Poverty boss gold");
    }
    var rareCounts=new List<int>();
    foreach(int level in new[]{6,7}){
        int count=0;using var p=RunProfile.Use(RunProfile.For("ironclad",8,level));
        for(int seed=1;seed<=20;seed++){var e=new RunEngine();e.Reset("ASCRARE"+seed);e.State.CurrentNodeType=e.State.LastResolvedRoomType=RunConstants.NodeNormal;
            for(int j=0;j<20;j++){RunRewardGenerator.GenerateCombatRewards(e.State);count+=e.State.RewardCards.Count(id=>id!=0&&Data.Cards.Get(id).Rarity==CardRarity.Rare);}}
        rareCounts.Add(count);
    }
    Check(rareCounts[1]<rareCounts[0],$"A7 Scarcity: fixed 400 offers rare cards {rareCounts[0]} -> {rareCounts[1]}");
    var enemiesByLevel=new Dictionary<int,(int hp,int damage)>();
    foreach(int level in new[]{7,8,9}){
        using var p=RunProfile.Use(RunProfile.For("ironclad",8,level));int hp=0,damage=0;
        foreach(int encounter in new[]{1,8,28}){var e=new RunEngine();e.Reset("ASCENEMY");e.StartCombat(e.State.Deck.Select(c=>c.DefId).ToArray(),encounter,[],80,80,[],99);
            hp+=e.State.ActiveCombat!.Enemies.Sum(x=>x.MaxHp);damage+=e.State.ActiveCombat.Enemies.Sum(x=>x.CurrentIntent.AnnouncedDamage(x.Buffs,e.State.ActiveCombat.PlayerBuffs)*x.CurrentIntent.Hits);}
        enemiesByLevel[level]=(hp,damage);
    }
    Check(enemiesByLevel[8].hp>enemiesByLevel[7].hp,$"A8 ToughEnemies HP {enemiesByLevel[7].hp} -> {enemiesByLevel[8].hp}");
    Check(enemiesByLevel[9].damage>enemiesByLevel[8].damage,$"A9 DeadlyEnemies intent damage {enemiesByLevel[8].damage} -> {enemiesByLevel[9].damage}");
    foreach(var character in new[]{"ironclad","silent","regent","defect"}){
        using var p=RunProfile.Use(RunProfile.For(character,8,1));var e=new RunEngine();e.Reset("ASCPURSUIT");var state=e.State;state.LastResolvedRoomType=RunConstants.NodeElite;
        for(int i=0;i<6;i++){
            int prior=state.Continuity!.LastElite,selected=JourneyContinuityRules.ChooseElite(state,state.EliteEncounterSequence[i]);
            if(i>0)Check(selected!=prior,$"{character}: pursuit rotates after memory at elite {i+1}");
            var fight=new CombatState{EncounterId=selected,PlayerHp=30};fight.PursuitCards[Data.Cards.FindId("StrikeIronclad")!.Value]=3;
            state.Phase=RunPhase.CardReward;state.LastPlayerWon=true;JourneyContinuityRules.AfterStep(state,RunPhase.Combat,fight,RunConstants.NodeElite,1);
        }
        Check(state.Continuity!.Generation==2&&state.Continuity.History.Count==6&&state.Continuity.Memory=="Attack",$"{character}: A1 extra elite memory and two replacements");
    }
    foreach(int level in new[]{9,10}){
        using var p=RunProfile.Use(RunProfile.For("ironclad",8,level));var e=new RunEngine();e.Reset("ASCGAUNTLET");e.EnterNextAct();e.EnterNextAct();
        Check(RunMapGenerator.BossRow(e.State)==RunConstants.MapBossRow-2,$"A{level}: final adapted boss row stays compressed");
        if(level==9)continue;
        var r=e.State;r.CurrentNodeType=r.LastResolvedRoomType=RunConstants.NodeBoss;r.PlayerHp=37;r.Continuity!.Milestones=[1,2,3,4];
        r.Relics=[new(RunConstants.RelicBurningBlood),new(RelicEffects.BloodVial),new(RelicEffects.Pantograph)];
        e.StartCombat(r.Deck.Select(c=>c.DefId).ToArray(),r.BossEncounterId,r.Relics.Select(x=>x.DefId).ToArray(),37,r.PlayerMaxHp,r.PotionSlots,r.Gold,0);r.ActiveCombat!.PlayerHp=37;
        int gold=r.Gold,first=r.ActiveCombat.EncounterId,rewardCalls=r.PlayerRng.Rewards.CallCount;
        void FinishFight(){var initial=r.ActiveCombat;for(int i=0;i<30&&r.Phase==RunPhase.Combat&&ReferenceEquals(initial,r.ActiveCombat);i++){
            var c=r.ActiveCombat!;c.PendingSelection=null;c.PlayerBuffs.Clear();c.Energy=100;c.Hand=[new CardInstance(Data.Cards.FindId("StrikeIronclad")!.Value,false){BonusDamage=10000}];
            foreach(var enemy in c.Enemies){enemy.Buffs.Clear();enemy.Block=0;if(enemy.Hp>0)enemy.Hp=1;}
            int target=c.Enemies.FindIndex(x=>x.Hp>0);if(e.Step(0,target,out _,out _,out _)!=0)throw new Exception("Controlled boss kill rejected");
        }}
        FinishFight();
        Check(r.SecondBossStarted&&r.Phase==RunPhase.Combat&&!r.LastPlayerWon&&r.ActiveCombat!.EncounterId==r.SecondBossEncounterId&&r.ActiveCombat.EncounterId!=first,"A10 enters a different second boss, first win is not run victory");
        Check(r.PlayerHp==37&&r.ActiveCombat!.PlayerHp==37&&r.Gold==gold&&r.PlayerRng.Rewards.CallCount==rewardCalls,"A10 seam gives no reward or healing, including boss/start relic heals");
        var clone=e.Clone();Check(clone.State.SecondBossStarted&&clone.State.SecondBossEncounterId==r.SecondBossEncounterId,"A10 state clone preserves gauntlet stage");
        clone.State.ActiveCombat!.PlayerHp=0;
        clone.Step(clone.State.ActiveCombat.Hand.Count,-1,out _,out _,out _);
        Check(clone.State.Phase==RunPhase.Complete&&!clone.State.LastPlayerWon&&clone.State.Continuity!.Outcome=="defeat","A10 death in second boss remains defeat");
        FinishFight();
        for(int i=0;i<30&&r.Phase!=RunPhase.Complete;i++){var legal=BalancePolicy.Legal(e);int action=legal.Contains(3)?3:legal[0];if(e.Step(action,-1,out _,out _,out _)!=0)throw new Exception("Final reward rejected");}
        Check(r.Phase==RunPhase.Complete&&r.LastPlayerWon&&r.Continuity!.Outcome=="victory","A10 completes only after second boss victory and normal final settlement");
        var winner=new Session("ironclad","ASCGAUNTLET",WuxiaRules.Version,10);
        typeof(Session).GetProperty("Engine")!.SetValue(winner,e);
        controlledVictory=winner.View();
    }
    File.WriteAllText(Path.ChangeExtension(output,"controlled-win.json"),JsonSerializer.Serialize(controlledVictory,RunApi.Json));
    File.WriteAllText(output,JsonSerializer.Serialize(new{passed=true,checks,smoke},new JsonSerializerOptions(RunApi.Json){WriteIndented=true}));
    Console.WriteLine(JsonSerializer.Serialize(new{passed=true,checks=checks.Count,smoke=smoke.Count}));
}catch(Exception ex){File.WriteAllText(output,JsonSerializer.Serialize(new{passed=false,error=ex.ToString(),checks,smoke},RunApi.Json));throw;}
