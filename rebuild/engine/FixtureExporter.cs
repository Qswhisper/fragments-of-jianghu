using System.Text.Json;
using System.Text.Json.Serialization;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Sts2Emulator.Core.Effects;
using Sts2Emulator.GeneratedData;

// CLI-only controlled verification. Never exposed as an HTTP endpoint or counted as natural play.
static class FixtureExporter
{
    static readonly JsonSerializerOptions Json=new(){IncludeFields=true,PropertyNamingPolicy=JsonNamingPolicy.CamelCase,WriteIndented=true,Converters={new JsonStringEnumConverter()}};
    public static void Export(string directory,bool wuxia=false)
    {
        directory=Path.GetFullPath(directory);
        if(Directory.Exists(directory))throw new InvalidOperationException("Evidence directory already exists");
        Directory.CreateDirectory(directory);
        var files=new List<string>();
        void Save(string name,Session session,params Move[] moves){
            var before=JsonSerializer.SerializeToElement(session.View(),Json);var steps=new List<object>();
            foreach(var move in moves){session.Apply(move.Action,move.Target);steps.Add(new{move.Action,move.Target,view=JsonSerializer.SerializeToElement(session.View(),Json)});}
            File.WriteAllText(Path.Combine(directory,name+".json"),JsonSerializer.Serialize(new{scope="Controlled engine fixture, not natural play",view=before,steps},Json));files.Add(name);
        }
        using var profile=RunProfile.Use(new(false,0,wuxia?WuxiaRules.Revision(WuxiaRules.Version):0));
        Session New(bool silent=false){var s=new Session(silent?"silent":"ironclad","FIXTURE60",wuxia?WuxiaRules.Version:WuxiaRules.LegacyVersion);s.Engine.Reset("FIXTURE60");return s;}
        void AtRoom(Session s,int type){var n=s.Engine.State.MapNodes.Values.First(n=>n.NodeType==type);s.Engine.State.CurrentMapCoord=(n.Col,n.Row);s.Engine.State.CurrentNodeType=type;}
        var maps=New();for(var i=0;i<3;i++){if(i>0)maps.Engine.EnterNextAct();Save("map-act"+(i+1),maps);}
        var shop=New();shop.Engine.State.Gold=300;shop.Engine.State.PotionSlots[0]=Potions.FindId("FoulPotion")!.Value;AtRoom(shop,RunConstants.NodeShop);RunRewardGenerator.EnterShop(shop.Engine.State);Save("shop",shop,new Move(2000));
        if(shop.Engine.State.Gold!=400||shop.Engine.State.PotionSlots[0]!=0)throw new Exception("Foul Potion shop exchange failed");
        var rest=New();rest.Engine.State.Phase=RunPhase.Rest;rest.Engine.State.PlayerHp=30;Save("rest",rest,new Move(0));
        var upgrade=New();upgrade.Engine.State.Phase=RunPhase.Rest;upgrade.Engine.State.PlayerHp=30;Save("rest-upgrade",upgrade,new Move(1),new Move(0),new Move(3));
        var purchase=New();purchase.Engine.State.Gold=9999;AtRoom(purchase,RunConstants.NodeShop);RunRewardGenerator.EnterShop(purchase.Engine.State);Save("shop-purchases",purchase,new Move(0),new Move(6),new Move(7),new Move(12),new Move(13),new Move(0),new Move(14));
        var pendingRemove=New();pendingRemove.Engine.State.Gold=80;AtRoom(pendingRemove,RunConstants.NodeShop);RunRewardGenerator.EnterShop(pendingRemove.Engine.State);pendingRemove.Apply(13,-1);Save("shop-pending-remove",pendingRemove,new Move(0));
        var freeRemove=New();RunRewardGenerator.EnterShop(freeRemove.Engine.State);AtRoom(freeRemove,RunConstants.NodeEvent);freeRemove.Engine.State.Gold=0;RunNonCombatEffects.BeginDeckSelection(freeRemove.Engine.State,DeckSelection.Remove,0);freeRemove.Engine.State.Phase=RunPhase.TransformSelect;Save("event-remove-after-shop",freeRemove,new Move(0));
        var reward=New();RunRewardGenerator.EnterTreasureRoom(reward.Engine.State);reward.Engine.State.RewardGold=20;reward.Engine.State.RewardPotion=Potions.FindId("FirePotion")!.Value;Array.Fill(reward.Engine.State.PotionSlots,Potions.FindId("BlockPotion")!.Value);Save("full-belt-reward",reward,new Move(1000));
        var claim=New();claim.Engine.State.Phase=RunPhase.RelicReward;claim.Engine.State.RewardGold=20;claim.Engine.State.RewardPotion=Potions.FindId("FirePotion")!.Value;Array.Fill(claim.Engine.State.PotionSlots,Potions.FindId("BlockPotion")!.Value);Save("claim-full-belt",claim,new Move(1000),new Move(0),new Move(0));
        var doll=New();RunNonCombatEffects.BeginEvent(doll.Engine.State,RunConstants.EventDollRoom);Save("doll-event",doll,new Move(1));Save("doll-choices",doll,new Move(0));
        var bundle=New();RunNonCombatEffects.ApplyRelicPickup(bundle.Engine.State,RunConstants.RelicScrollBoxes);bundle.Engine.State.Phase=RunPhase.BundleSelect;Save("bundle",bundle,new Move(1),new Move(2));
        var merchant=New();merchant.Engine.State.Gold=300;RunNonCombatEffects.BeginEvent(merchant.Engine.State,RunConstants.EventFakeMerchant);merchant.Apply(0,-1);Save("fake-merchant",merchant,new Move(5),new Move(7));
        var battle=New();battle.Engine.StartCombat([IC.StrikeIronclad,IC.Bash,IC.DefendIronclad,IC.DefendIronclad,IC.StrikeIronclad],(int)CombatFactory.ActOneEncounter.Cultists,[],30,80,[Potions.FindId("FirePotion")!.Value],99);Save("battle-multiple",battle);
        var c=battle.Engine.State.ActiveCombat!;Save("potion-target",battle,new Move(c.Hand.Count+1,1));
        var elite=New();elite.Engine.StartCombat(elite.Engine.State.Deck.Select(x=>x.DefId).ToArray(),elite.Engine.State.EliteEncounterSequence[0],[],80,80,[],99);Save("elite",elite);
        var four=New();four.Engine.EnterNextAct();four.Engine.StartCombat([IC.StrikeIronclad,IC.StrikeIronclad,IC.StrikeIronclad,IC.StrikeIronclad,IC.DefendIronclad],87,[],80,80,[],99);four.Engine.State.ActiveCombat!.Energy=5;Save("four-targets",four);
        // A real five-slot encounter: let the unchanged AI summon its own units.
        // Controlled encounter entry, not a naturally reached campaign battle.
        Session? five=null;
        for(var attempt=0;attempt<24&&five==null;attempt++){
            var candidate=New();candidate.Engine.Reset("FIVE"+attempt);candidate.Engine.EnterNextAct();candidate.Engine.EnterNextAct();
            candidate.Engine.StartCombat([IC.StrikeIronclad,IC.StrikeIronclad,IC.DefendIronclad,IC.DefendIronclad,IC.Bash],(int)CombatFactory.ActOneEncounter.Fabricator,[],80,80,[],99);
            // A pair of two-unit summons reaches five; a one-unit summon can instead
            // stop at four. Preserve the actual AI/RNG and search controlled seeds.
            for(var turn=0;turn<3&&candidate.Engine.State.Phase==RunPhase.Combat&&candidate.Engine.State.ActiveCombat!.Enemies.Count(e=>e.Hp>0)<4;turn++)candidate.Apply(candidate.Engine.State.ActiveCombat!.Hand.Count,-1);
            if(candidate.Engine.State.ActiveCombat!.Enemies.Count(e=>e.Hp>0)==5){five=candidate;Console.WriteLine("five-summoned: engine seed FIVE"+attempt+", real AI summons, HP unmodified");}
        }
        if(five==null)throw new Exception("Fabricator did not fill its five real slots");
        Save("five-summoned",five,new Move(five.Engine.State.ActiveCombat!.Hand.Count));
        var six=New();six.Engine.StartCombat([IC.StrikeIronclad,IC.StrikeIronclad,IC.StrikeIronclad,IC.StrikeIronclad,IC.StrikeIronclad],(int)CombatFactory.ActOneEncounter.Cultists,[],80,80,[],99);
        var sx=six.Engine.State.ActiveCombat!;var enemyId=sx.Enemies[0].DefId;sx.Enemies=Enumerable.Range(0,6).Select(i=>new EnemyState{DefId=enemyId,Hp=40,MaxHp=40,CurrentIntent=new(IntentType.Attack,4,2)}).ToList();sx.Hand=Enumerable.Range(0,6).Select(i=>new CardInstance(IC.StrikeIronclad,false)).ToList();sx.Energy=6;
        Save("six-targets",six,Enumerable.Range(0,6).Select(i=>new Move(0,i)).Append(new Move(0)).ToArray());
        using(var silent=RunProfile.Use(new(true,0,wuxia?WuxiaRules.Revision(WuxiaRules.Version):0))){
            var s=New(true);s.Engine.StartCombat([SI.Survivor,SI.MementoMori,SI.StrikeSilent,SI.DefendSilent,SI.Neutralize],(int)CombatFactory.ActOneEncounter.Cultists,[],40,70,[],99);
            var hand=s.Engine.State.ActiveCombat!.Hand;var ix=hand.FindIndex(x=>x.DefId==SI.Survivor);s.Apply(ix,-1);Save("discard-choice",s,new Move(0));
            var gen=New(true);gen.Engine.StartCombat([SI.StrikeSilent,SI.DefendSilent],(int)CombatFactory.ActOneEncounter.Cultists,[],40,70,[],99);ReferencePotions.Apply(Potions.FindId("SkillPotion")!.Value,gen.Engine.State.ActiveCombat!,new Random(42));Save("generated-choice",gen,new Move(0));
        }
        var bosses=New();
        for(var act=0;act<3;act++){
            if(act>0)bosses.Engine.EnterNextAct();
            var r=bosses.Engine.State;r.CurrentNodeType=RunConstants.NodeBoss;r.Floor=act*17+17;
            var boss=r.MapNodes.Values.Single(n=>n.NodeType==RunConstants.NodeBoss);r.CurrentMapCoord=(boss.Col,boss.Row);
            bosses.Engine.StartCombat([IC.StrikeIronclad,IC.StrikeIronclad,IC.Bash,IC.DefendIronclad,IC.DefendIronclad],r.BossEncounterId,[],80,80,[],99);
            Save("boss-act"+(act+1),bosses);
        }
        var final=bosses.Engine.State.ActiveCombat!;
        // Explicit end-of-combat fixture; all enemies are one hit from defeat, not a claimed campaign.
        final.Enemies.ForEach(e=>{e.Hp=1;e.Block=0;e.Buffs.Clear();});final.Hand=[new(IC.Thunderclap,false)];final.Energy=3;
        Save("final-boss-kill",bosses,new Move(0,0));
        for(var i=0;i<15&&bosses.Engine.State.Phase!=RunPhase.Complete;i++){
            var mask=new int[RunConstants.MaxActions];bosses.Engine.WriteActionMask(mask);var action=mask[3]>0?3:Array.FindIndex(mask,x=>x>0);bosses.Apply(action,-1);
        }
        if(bosses.Engine.State.Phase!=RunPhase.Complete||!bosses.Engine.State.LastPlayerWon)throw new Exception("Final boss ending failed");Save("complete-victory",bosses);
        if(wuxia){
            var chapter2=New();chapter2.Engine.EnterNextAct();chapter2.Apply(0,-1);Save("chapter-two",chapter2);
            var chapter3=New();chapter3.Engine.EnterNextAct();chapter3.Engine.EnterNextAct();chapter3.Apply(0,-1);Save("chapter-three",chapter3);
            Session Battle(CombatFactory.ActOneEncounter encounter){var s=New();s.Engine.StartCombat([IC.StrikeIronclad,IC.StrikeIronclad,IC.DefendIronclad,IC.DefendIronclad,IC.Bash],(int)encounter,[],80,80,[],99);return s;}
            var pincer=Battle(CombatFactory.ActOneEncounter.KaiserCrab);var pc=pincer.Engine.State.ActiveCombat!;pc.Hand=[new(IC.StrikeIronclad,false),new(IC.StrikeIronclad,false)];pc.Energy=3;
            Save("pincer",pincer,new Move(0,0),new Move(0,1));
            var inferno=Battle(CombatFactory.ActOneEncounter.Cultists);var fc=inferno.Engine.State.ActiveCombat!;BuffSystem.Apply(fc.PlayerBuffs,BuffId.Inferno,6);CardEffects.LoseHp(fc,1);CardEffects.LoseHp(fc,1);fc.Hand=[new(IC.StrikeIronclad,false)];fc.Energy=3;Save("inferno-release",inferno,new Move(0,0));
            var reserve=Battle(CombatFactory.ActOneEncounter.Cultists);var rc=reserve.Engine.State.ActiveCombat!;rc.PotionReserve=1;rc.Hand=[new(Cards.FindId("Alchemize")!.Value,false,ReplayCount:3)];rc.Energy=3;Save("finite-reserve",reserve,new Move(0));
            var training=New();RunNonCombatEffects.BeginEvent(training.Engine.State,RunConstants.EventByrdonisNest);Save("training-event",training,new Move(1));training.Engine.State.Phase=RunPhase.Rest;training.Engine.State.PlayerHp=40;Save("training-rest",training,new Move(RunConstants.RestHatchAction));
            foreach(var pair in new[]{("replacement-three",CombatFactory.ActOneEncounter.TestSubject),("replacement-stock",CombatFactory.ActOneEncounter.Axebot)}){
                var r=Battle(pair.Item2);var f=r.Engine.State.ActiveCombat!;f.Enemies[0].Hp=1;BuffSystem.Apply(f.Enemies[0].Buffs,BuffId.Poison,6);BuffSystem.Apply(f.Enemies[0].Buffs,BuffId.Strength,4);f.Hand=[new(IC.StrikeIronclad,false)];f.Energy=3;Save(pair.Item1,r,new Move(0,0));if(r.Engine.State.ActiveCombat?.Enemies[0].Hp==0)Save(pair.Item1+"-wait",r,new Move(r.Engine.State.ActiveCombat.Hand.Count));
            }
            var tablet=New();RunNonCombatEffects.BeginEvent(tablet.Engine.State,RunConstants.EventTabletOfTruth);for(int i=0;i<4;i++)tablet.Apply(0,-1);Save("tablet-limit",tablet);
        }
        File.WriteAllText(Path.Combine(directory,"index.json"),JsonSerializer.Serialize(new{scope="Controlled fixtures with production Session.Apply; no test-state API",files},Json));
        Console.WriteLine(directory);
    }
}
