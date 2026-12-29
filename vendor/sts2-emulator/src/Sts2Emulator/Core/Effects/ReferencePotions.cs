using Sts2Emulator.Core.Run;
namespace Sts2Emulator.Core.Effects;

/// <summary>KGame's missing single-player potion effects, pinned to the reference snapshot.</summary>
public static class ReferencePotions
{
    public static bool Active => BalanceSimulationProfile.PotionReference;
    public static string Name(int id) => GeneratedData.Potions.Get(id).Name;
    public static bool Targeted(int id) => Name(id) is "BeetleJuice" or "FirePotion" or "PoisonPotion" or "PotionShapedRock" or "PowderedDemise" or "VulnerablePotion" or "WeakPotion";
    public static bool Usable(int id, CombatState? state = null) => Name(id) != "FairyInABottle" && (!WuxiaRules.Active || state == null || Name(id) != "EntropicBrew" || WuxiaRules.CanReplenish(state));
    public static int Roll(CombatState s,Random rng)
    {
        var stream=s.PotionGenerationRng??rng;var r=stream.NextDouble();
        var rarity=r<.5?PotionRarity.Common:r<.83?PotionRarity.Uncommon:PotionRarity.Rare;
        var pool=RunRewardGenerator.PotionRewardPool.ToArray().Where(id=>GeneratedData.Potions.Get(id).Rarity==rarity).ToArray();
        return pool[stream.Next(pool.Length)];
    }
    static void Power(CombatState s,BuffId id,int n)=>BuffSystem.Apply(s.PlayerBuffs,id,n);
    static void EnemyPower(CombatState s,BuffId id,int n)
    {
        if(CardEffects.TargetedEnemyFor(s) is not {} e || BuffSystem.TryConsumeArtifact(e.Buffs))return;
        BuffSystem.Apply(e.Buffs,id,n);
        if(id==BuffId.Poison)CardEffects.CountPoisonForOutbreak(s);
    }
    static void Choose(CombatState s,CardSelectionKind kind,int count,bool optional=false)
    {
        if(count==0)return;
        if (s.AtHardHandLimit && kind is CardSelectionKind.DrawPileToHand or CardSelectionKind.PotionDiscardToHand)
            return;
        s.PendingSelection=new(){Kind=kind,Candidates=[..Enumerable.Range(0,count)],SourceCardDefId=0,Amount=kind==CardSelectionKind.ExhaustFromHandRepeated?count:1,Skippable=optional};
    }
    static void Offer(CombatState s,Random rng,CardType? type,bool colorless=false)
    {
        var pool=(colorless?GeneratedData.CardPools.Colorless:RunProfile.Current.Cards).ToArray().Where(id=>{
            var d=GeneratedData.Cards.Get(id);return WuxiaRules.CardAllowed(id)&&!d.MultiplayerOnly&&d.CanBeGeneratedInCombat&&d.Rarity is CardRarity.Common or CardRarity.Uncommon or CardRarity.Rare&&(type==null||d.Type==type);
        }).ToList();
        CardEffects.ShufflePile(pool,s.CardGenerationRng??rng);
        var ids=pool.Take(3).ToList();
        if(ids.Count>0 && !s.AtHardHandLimit)s.PendingSelection=new(){Kind=CardSelectionKind.GeneratedCardToHand,Candidates=[..Enumerable.Range(0,ids.Count)],SourceCardDefId=0,GeneratedCandidates=ids};
    }
    public static void Apply(int id,CombatState s,Random rng)
    {
        switch(Name(id))
        {
            case "FocusPotion" when DefectContent.Enabled:Power(s,BuffId.Focus,2);break;
            case "PotionOfCapacity" when DefectContent.Enabled:s.OrbCapacity=Math.Min(10,s.OrbCapacity+2);break;
            case "EssenceOfDarkness" when DefectContent.Enabled:
                int slots=s.OrbCapacity;for(int i=0;i<slots;i++)CardEffects.ChannelOrb(s,OrbType.Dark,rng);break;
            case "StarPotion" when RegentContent.Enabled:CardEffects.GainStars(s,3);break;
            case "KingsCourage" when RegentContent.Enabled:CardEffects.Forge(s,15);break;
            case "CosmicConcoction" when RegentContent.Enabled:CardEffects.AddColorlessCardsToHand(s,3,rng,upgraded:true);break;
            case "Ashwater": Choose(s,CardSelectionKind.ExhaustFromHandRepeated,s.Hand.Count,true);break;
            case "AttackPotion":Offer(s,rng,CardType.Attack);break;
            case "SkillPotion":Offer(s,rng,CardType.Skill);break;
            case "PowerPotion":Offer(s,rng,CardType.Power);break;
            case "ColorlessPotion":Offer(s,rng,null,true);break;
            case "BeetleJuice":EnemyPower(s,BuffId.Shrink,4);break;
            case "BlessingOfTheForge":for(var i=0;i<s.Hand.Count;i++)if(RunConstants.IsRunCardUpgradable(s.Hand[i]))s.Hand[i]=s.Hand[i] with{Upgraded=true};break;
            case "BlockPotion":CardEffects.GainUnpoweredBlock(s,12,rng);break;
            case "BloodPotion":CardEffects.HealPlayer(s,(int)(s.PlayerMaxHp*.2m));break;
            case "BottledPotential":
                s.DrawPile.AddRange(s.Hand);s.DrawPile.AddRange(s.DiscardPile);s.DrawPile.AddRange(s.ExhaustPile);s.Hand.Clear();s.DiscardPile.Clear();s.ExhaustPile.Clear();s.ForgetDrawOrder();CardEffects.ShufflePile(s.DrawPile,s.ShuffleRng??rng);CardEffects.DrawCards(s,5,rng);break;
            case "Clarity":CardEffects.DrawCards(s,1,rng);Power(s,BuffId.Clarity,3);break;
            case "CunningPotion":
                for (var i = 0; i < 3 && s.Hand.Count < CardEffects.MaxCardsInHand; i++)
                    CardEffects.AddCreatedCardToHand(s, new(GeneratedData.Cards.FindId("Shiv")!.Value, true));
                break;
            case "CureAll":CardEffects.GainEnergy(s,1);CardEffects.DrawCards(s,2,rng);break;
            case "DexterityPotion":Power(s,BuffId.Dexterity,2);break;
            case "DistilledChaos":
                for(var i=0;i<3;i++){if(s.DrawPile.Count==0)CardEffects.ShuffleDiscardIntoDraw(s,rng);if(s.DrawPile.Count==0)break;var c=s.DrawPile[0];s.RemoveFromDrawPileAt(0);s.AutoPlayQueue.Add(c);}break;
            case "DropletOfPrecognition":Choose(s,CardSelectionKind.DrawPileToHand,s.DrawPile.Count);break;
            case "Duplicator":Power(s,BuffId.Duplication,1);break;
            case "EnergyPotion":CardEffects.GainEnergy(s,2);break;
            case "EntropicBrew":
                for (int i = 0; i < s.UsablePotionSlotCount; i++)
                {
                    if (s.PotionSlots[i] != 0) continue;
                    if (!WuxiaRules.CanReplenish(s)) break;
                    s.PotionSlots[i] = Roll(s, rng);
                    if (WuxiaRules.Active && BalanceSimulationProfile.PotionQuota) s.PotionReserve--;
                }
                break;
            case "ExplosiveAmpoule":CardEffects.DealUnpoweredDamageToAll(s,10);break;
            case "FirePotion":if(CardEffects.TargetedEnemyFor(s) is {} fire)CardEffects.DealUnpoweredDamage(s,fire,20);break;
            case "FlexPotion":Power(s,BuffId.Strength,5);Power(s,BuffId.TemporaryStrength,5);break;
            case "Fortifier":CardEffects.GainUnpoweredBlock(s,s.PlayerBlock*2,rng);break;
            case "FoulPotion":CardEffects.DealDamageToPlayer(s,12);CardEffects.DealUnpoweredDamageToAll(s,12);break;
            case "FruitJuice":s.PlayerMaxHp+=5;CardEffects.HealPlayer(s,5);break;
            case "FyshOil":Power(s,BuffId.Strength,1);Power(s,BuffId.Dexterity,1);break;
            case "GamblersBrew":s.GamblingChipDiscarded=0;Choose(s,CardSelectionKind.DiscardAnyThenDraw,s.Hand.Count,true);break;
            case "GhostInAJar":Power(s,BuffId.Intangible,1);break;
            case "GigantificationPotion":Power(s,BuffId.Gigantification,1);break;
            case "GlowwaterPotion":var exhausted=s.Hand.ToArray();s.Hand.Clear();foreach(var card in exhausted)CardEffects.ExhaustCard(s,card,rng:rng);CardEffects.DrawCards(s,10,rng);break;
            case "HeartOfIron":Power(s,BuffId.Plating,7);break;
            case "LiquidBronze":Power(s,BuffId.Thorns,3);break;
            case "LiquidMemories":Choose(s,CardSelectionKind.PotionDiscardToHand,s.DiscardPile.Count);break;
            case "LuckyTonic":Power(s,BuffId.Buffer,1);break;
            case "MazalethsGift":Power(s,BuffId.Ritual,1);break;
            case "OrobicAcid":
                foreach (var type in new[] { CardType.Attack, CardType.Skill, CardType.Power })
                {
                    if (s.Hand.Count >= CardEffects.MaxCardsInHand) break;
                    var pool = RunProfile.Current.Cards.ToArray().Where(n =>
                    {
                        var d = GeneratedData.Cards.Get(n);
                        return WuxiaRules.CardAllowed(n) && d.Type == type && !d.MultiplayerOnly
                            && d.CanBeGeneratedInCombat
                            && d.Rarity is CardRarity.Common or CardRarity.Uncommon or CardRarity.Rare;
                    }).ToArray();
                    if (pool.Length == 0) continue;
                    int cardId = pool[(s.CardGenerationRng ?? rng).Next(pool.Length)];
                    CardEffects.AddCreatedCardToHand(s, new(cardId, false, FreeThisTurn: true));
                }
                break;
            case "PoisonPotion":EnemyPower(s,BuffId.Poison,6);break;
            case "PotionOfBinding":foreach(var e in s.Enemies.Where(e=>e.Hp>0)){if(!BuffSystem.TryConsumeArtifact(e.Buffs))BuffSystem.Apply(e.Buffs,BuffId.Weak,1);if(!BuffSystem.TryConsumeArtifact(e.Buffs))BuffSystem.Apply(e.Buffs,BuffId.Vulnerable,1);}break;
            case "PotionShapedRock":if(CardEffects.TargetedEnemyFor(s) is {} rock)CardEffects.DealUnpoweredDamage(s,rock,15);break;
            case "PowderedDemise":EnemyPower(s,BuffId.Demise,9);break;
            case "RadiantTincture":CardEffects.GainEnergy(s,1);Power(s,BuffId.Radiance,3);break;
            case "RegenPotion":Power(s,BuffId.Regen,5);break;
            case "ShacklingPotion":foreach(var e in s.Enemies.Where(e=>e.Hp>0)){if(!BuffSystem.TryConsumeArtifact(e.Buffs)){BuffSystem.Apply(e.Buffs,BuffId.Strength,-7);BuffSystem.Apply(e.Buffs,BuffId.TemporaryStrength,7);}}break;
            case "ShipInABottle":CardEffects.GainUnpoweredBlock(s,10,rng);Power(s,BuffId.BlockNextTurn,10);break;
            case "SneckoOil":CardEffects.DrawCards(s,7,rng);for(var i=0;i<s.Hand.Count;i++){var c=s.Hand[i];var d=GeneratedData.Cards.Get(c.DefId);if(d.Cost>=0&&!d.HasEnergyCostX)s.Hand[i]=c with{CostThisTurn=(s.EnergyCostRng??rng).Next(4)};}break;
            case "SoldiersStew":foreach(var pile in new[]{s.Hand,s.DrawPile,s.DiscardPile,s.ExhaustPile})for(var i=0;i<pile.Count;i++)if(GeneratedData.Cards.Get(pile[i].DefId).StrikeTag)pile[i]=pile[i] with{ReplayCount=pile[i].ReplayCount+1};break;
            case "SpeedPotion":Power(s,BuffId.Dexterity,5);Power(s,BuffId.TemporaryDexterity,5);break;
            case "StableSerum":Power(s,BuffId.RetainHand,2);break;
            case "StrengthPotion":Power(s,BuffId.Strength,2);break;
            case "SwiftPotion":CardEffects.DrawCards(s,3,rng);break;
            case "TouchOfInsanity":Choose(s,CardSelectionKind.PotionFreeInHand,s.Hand.Count);break;
            case "VulnerablePotion":EnemyPower(s,BuffId.Vulnerable,3);break;
            case "WeakPotion":EnemyPower(s,BuffId.Weak,3);break;
            default:throw new InvalidOperationException("Unsupported manual potion: "+Name(id));
        }
    }
}
