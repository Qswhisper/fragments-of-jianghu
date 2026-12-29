using Sts2Emulator.Core.Effects;

namespace Sts2Emulator.Core;

// A chosen card can suspend at several choices. Keep the card in play until all
// resolutions finish; never replace the first pending choice with the next one.
public sealed class WuxiaPlayFrame
{
    public CardInstance Card;
    public int Plays, Index, Energy, X, Stars, Target, Member, Rebound, HpBefore;
    public bool Auto, Feral, Exhaust, Waiting, TopDeck;
    public int Serpent, Monologue;
    public int[] EnemyHp = [], Oblivion = [], Members = [];
    public WuxiaPlayFrame Copy() { var f=(WuxiaPlayFrame)MemberwiseClone(); f.EnemyHp=[..EnemyHp]; f.Oblivion=[..Oblivion]; f.Members=[..Members]; return f; }
}

public static partial class CombatEngine
{
    private static StepResult BeginWuxiaHandPlay(CombatState s,int index,Random rng,bool auto)
    {
        var card=s.Hand[index];var d=GeneratedData.Cards.Get(card.DefId);
        if (!auto && !CanPlayFromHand(s,card)) return StepResult.Invalid;
        if (auto && (RelicEffects.BlocksFurtherCardPlays(s)||!WuxiaRules.CardExecutable(s,d)))
        { s.Hand.RemoveAt(index); DisposeWuxiaCard(s,card,d,rng,false,0,false); return StepResult.Invalid; }
        int energy=0,stars=0;
        if (!auto)
        {
            ResolveCosts(s,card,d,out energy,out stars);
            s.Energy-=energy;s.Stars=Math.Max(0,s.Stars-stars);s.PlayedCardStarsSpent=stars;
            if (stars>0) { int child=BuffSystem.Get(s.PlayerBuffs,BuffId.ChildOfTheStars);if(child>0)CardEffects.GainBlock(s,child*stars,rng);RelicEffects.ApplyAfterStarsSpent(s,stars,rng); }
            if (d.HasEnergyCostX) energy=s.Energy;
            s.EnergySpentThisTurn+=energy;CardEffects.ApplyAfterEnergySpent(s,energy);
        }
        s.Hand.RemoveAt(index);
        if(auto){BeginWuxiaQueuedPlay(s,card,rng);return StepResult.Invalid;}
        return BeginWuxiaPlay(s,card,d,rng,auto,energy);
    }

    private static void BeginWuxiaQueuedPlay(CombatState s,CardInstance card,Random rng)
    {
        var d=GeneratedData.Cards.Get(card.DefId);
        if (RelicEffects.BlocksFurtherCardPlays(s)||!WuxiaRules.CardExecutable(s,d))
        { DisposeWuxiaCard(s,card,d,rng,false,0,false);return; }
        var range=WuxiaCardResolution.EffectiveTarget(d,s);
        int target=range==d.Target?s.AutoPlayTargetIndex:-1;
        if(target<0 && range==CardTarget.AnyEnemy)
        { var e=CardEffects.RandomLivingEnemy(s,rng);if(e!=null)target=s.Enemies.IndexOf(e); }
        if(range==CardTarget.AnyEnemy && (target<0||target>=s.Enemies.Count||!EnemyAI.IsTargetable(s.Enemies[target])||s.AutoPlayTargetMemberSerial>=0&&s.Enemies[target].MemberSerial!=s.AutoPlayTargetMemberSerial))
        { DisposeWuxiaCard(s,card,d,rng,false,0,false);return; }
        int old=s.TargetEnemyIndex,member=s.TargetMemberSerial;
        s.TargetEnemyIndex=target;s.TargetMemberSerial=target>=0?s.Enemies[target].MemberSerial:-1;
        TurnPlayerTowardTarget(s,card);
        BeginWuxiaPlay(s,card,d,rng,true,0);
        s.TargetEnemyIndex=old;s.TargetMemberSerial=member;
    }

    private static StepResult BeginWuxiaPlay(CombatState s,CardInstance card,CardDef d,Random rng,bool auto,int energy)
    {
        card=TrackReturningCopy(s,card);
        int repeats=card.ReplayCount+WuxiaCardResolution.EnchantedRepeats(card);
        // Modifiers are captured and consumed before any effect, for every entry path.
        foreach(var (buff,eligible) in new[]{(BuffId.Burst,d.Type==CardType.Skill),(BuffId.Duplication,true),(BuffId.OneTwoPunch,d.Type==CardType.Attack),(BuffId.SignalBoost,d.Type==CardType.Power)})
            if(eligible&&BuffSystem.Get(s.PlayerBuffs,buff)>0){repeats++;BuffSystem.Apply(s.PlayerBuffs,buff,-1);}
        if(s.CardPlaysThisTurn<BuffSystem.Get(s.PlayerBuffs,BuffId.EchoForm))repeats++;
        if(RelicEffects.ConsumeThrowingAxePlay(s))repeats++;
        int x=d.HasEnergyCostX?s.Energy:0;
        if(d.HasEnergyCostX&&!auto)s.Energy=0;
        s.WuxiaPlay=new(){Card=card,Plays=1+repeats,Auto=auto,Energy=energy,X=x,Stars=auto?0:s.PlayedCardStarsSpent,
            Target=s.TargetEnemyIndex,Member=s.TargetMemberSerial,HpBefore=s.PlayerHp,
            Rebound=BuffSystem.Get(s.PlayerBuffs,BuffId.Rebound),
            Feral=!auto&&d.Type==CardType.Attack&&energy==0&&BuffSystem.Get(s.PlayerBuffs,BuffId.Feral)>BuffSystem.Get(s.PlayerBuffs,BuffId.FeralUsed),
            Exhaust=ShouldExhaustAfterPlay(d,card)||d.Type==CardType.Skill&&BuffSystem.Get(s.PlayerBuffs,BuffId.Corruption)>0};
        s.WuxiaPlay.TopDeck=d.Type!=CardType.Power&&!s.WuxiaPlay.Exhaust&&!s.WuxiaPlay.Feral&&ShouldPlaceOnDrawPileAfterPlay(s,d,s.WuxiaPlay.Rebound);
        return ContinueWuxiaPlay(s,rng);
    }

    private static StepResult ContinueWuxiaPlay(CombatState s,Random rng)
    {
        var f=s.WuxiaPlay!;var d=GeneratedData.Cards.Get(f.Card.DefId);
        bool oldAuto=s.AutoPlaying;s.AutoPlaying=f.Auto;
        int target=s.TargetEnemyIndex,member=s.TargetMemberSerial;s.TargetEnemyIndex=f.Target;s.TargetMemberSerial=f.Member;
        var aimed=f.Target>=0&&f.Target<s.Enemies.Count?s.Enemies[f.Target]:null;
        try
        {
            while(f.Index<f.Plays)
            {
                if(!f.Waiting)
                {
                    if(PlayerIsDead(s)||f.Index>0&&NoPrimaryEnemyLeft(s))break;
                    f.EnemyHp=s.Enemies.Select(e=>e.Hp).ToArray();
                    f.Members=s.Enemies.Select(e=>e.MemberSerial).ToArray();
                    f.Serpent=BuffSystem.Get(s.PlayerBuffs,BuffId.SerpentForm);
                    f.Monologue=BuffSystem.Get(s.PlayerBuffs,BuffId.Monologue);
                    f.Oblivion=s.Enemies.Select(e=>BuffSystem.Get(e.Buffs,BuffId.Oblivion)).ToArray();
                    CaptureBeforePlayPowers(s);RelicEffects.BeforeCardPlayedRelics(s,d);
                    RelicEffects.ApplyBeforeCardPlayedRares(s,f.Energy,rng);
                    s.CardsPlayedThisTurn++;
                    s.LethalAttackPlay=f.Index==0&&d.Type==CardType.Attack&&s.AttackCardsPlayedThisTurn==0;
                    if(d.Type==CardType.Skill&&BuffSystem.Get(s.PlayerBuffs,BuffId.Smoggy)>0)s.SkillPlayedWhileSmoggy=true;
                    var free=d.Type switch{CardType.Attack=>BuffId.FreeAttackPower,CardType.Skill=>BuffId.FreeSkillPower,_=>BuffId.FreePowerPower};
                    if(BuffSystem.Get(s.PlayerBuffs,free)>0)BuffSystem.Apply(s.PlayerBuffs,free,-1);
                    int danse=BuffSystem.Get(s.PlayerBuffs,BuffId.DanseMacabre);
                    if(f.Energy>=2&&danse>0)CardEffects.GainBlock(s,danse,rng);
                    if(IsEtherealForPowers(s,f.Card))
                    {
                        int spirit=BuffSystem.Get(s.PlayerBuffs,BuffId.SpiritOfAsh);if(spirit>0)CardEffects.GainBlock(s,spirit,rng);
                        if(BuffSystem.Get(s.PlayerBuffs,BuffId.Veilpiercer)>0)BuffSystem.Apply(s.PlayerBuffs,BuffId.Veilpiercer,-1);
                    }
                    int throne=BuffSystem.Get(s.PlayerBuffs,BuffId.TheSealedThrone);if(throne>0)CardEffects.GainStars(s,throne);
                    // The effect implementations consume Energy for X. Supply the captured
                    // value per resolution, preserving energy gained by previous hooks.
                    int held=s.Energy;
                    if(RegentContent.Enabled)s.PlayedCardStarsSpent=f.Stars;
                    if(d.HasEnergyCostX)s.Energy=f.X;
                    f.Card=WuxiaCardResolution.ResolveEffect(s,f.Card,d,rng);
                    if(d.HasEnergyCostX)s.Energy=held+s.Energy;
                    f.Waiting=true;
                    if(s.PendingSelection!=null)return StepResult.Invalid;
                }
                f.Card=WuxiaCardResolution.FinishEnchantment(s,f.Card,d,rng);
                FinishWuxiaResolution(s,f,d,rng);
                f.Waiting=false;f.Index++;
                // Resolve cards queued by this resolution before the next repeat. The
                // parent frame is parked; automatic selections resolve immediately.
                s.WuxiaPlay=null;
                while(!f.Auto&&s.AutoPlayQueue.Count>0&&!PlayerIsDead(s)&&!NoPrimaryEnemyLeft(s))
                {
                    var next=s.AutoPlayQueue[0];s.AutoPlayQueue.RemoveAt(0);AutoPlay(s,next,rng);
                }
                s.WuxiaPlay=f;
                // Death removes roster rows. Preserve the person aimed at, not the
                // vacated array index (which can now belong to another enemy).
                if(f.Target>=0){int at=aimed==null?-1:s.Enemies.IndexOf(aimed);f.Target=at<0?int.MaxValue:at;}
                s.TargetEnemyIndex=f.Target;s.TargetMemberSerial=f.Member;
            }
            DisposeWuxiaCard(s,f.Card,d,rng,f.Exhaust,0,f.Feral,f.TopDeck);
            s.WuxiaPlay=null;s.LethalAttackPlay=false;
            RelicEffects.ApplyAfterHandEmptied(s,rng);
            if(s.EndTurnAfterPlay){s.EndTurnAfterPlay=false;return EndTurn(s,rng);}
            bool dead=PlayerIsDead(s),won=NoPrimaryEnemyLeft(s);
            return new(dead||won,won&&!dead,ComputeReward(s,dead,won,f.HpBefore,f.EnemyHp));
        }
        finally{s.AutoPlaying=oldAuto;s.TargetEnemyIndex=target;s.TargetMemberSerial=member;}
    }

    private static void FinishWuxiaResolution(CombatState s,WuxiaPlayFrame f,CardDef d,Random rng)
    {
        if(WuxiaRules.Continuity){s.PursuitCards[f.Card.DefId]=s.PursuitCards.GetValueOrDefault(f.Card.DefId)+1;s.PursuitLastCard=f.Card.DefId;}
        var beforeRoster=s.Enemies.ToArray();var strangle=s.StrangleBeforePlay.ToArray();
        HandleEnemyDeaths(s,f.EnemyHp,rng);
        var oblivion=f.Oblivion;
        f.Oblivion=s.Enemies.Select(e=>{int i=Array.IndexOf(beforeRoster,e);return i>=0&&i<oblivion.Length&&i<f.Members.Length&&e.MemberSerial==f.Members[i]?oblivion[i]:0;}).ToArray();
        s.StrangleBeforePlay.Clear();
        foreach(var e in s.Enemies){int i=Array.IndexOf(beforeRoster,e);s.StrangleBeforePlay.Add(i>=0&&i<strangle.Length&&i<f.Members.Length&&e.MemberSerial==f.Members[i]?strangle[i]:0);}
        var beforeHooks=s.Enemies.Select(e=>e.Hp).ToArray();
        if(d.Type==CardType.Attack)
        {
            QueueAttackPlayLifecycleEffects(s,f.Card);BuffSystem.Remove(s.PlayerBuffs,BuffId.Vigor);
            if(BuffSystem.Get(s.PlayerBuffs,BuffId.Gigantification)>0)BuffSystem.Apply(s.PlayerBuffs,BuffId.Gigantification,-1);
            s.AttackCardsPlayedThisTurn++;
            if(s.AttackCardsPlayedThisTurn==3)
                for (int i = 0; i < BuffSystem.Get(s.PlayerBuffs, BuffId.Juggling) && !s.AtHardHandLimit; i++)
                    s.Hand.Add(new(f.Card.DefId, f.Card.Upgraded));
            int rage=BuffSystem.Get(s.PlayerBuffs,BuffId.Rage);if(rage>0)CardEffects.GainBlock(s,rage,rng);
            int calamity=BuffSystem.Get(s.PlayerBuffs,BuffId.CalamityPower);if(calamity>0)CardEffects.AddRandomAttackCardsToHand(s,calamity,rng);
        }
        f.Card=f.Card with{PlayedThisTurn=true};
        if(!f.Card.Upgraded&&Run.RunConstants.IsRunCardUpgradable(f.Card)&&RelicEffects.UpgradesPlayedCard(s,d))f.Card=f.Card with{Upgraded=true};
        if(d.Name=="Shiv")s.ShivsPlayedThisTurn++;
        if(f.Serpent>0){var t=CardEffects.RandomLivingEnemyFor(s,rng);if(t!=null)CardEffects.DealUnpoweredDamage(s,t,f.Serpent);}
        if(f.Energy>=2)CardEffects.ReturnRightHandHandsFromDiscard(s);
        if(IsEtherealForPowers(s,f.Card))s.EtherealCardPlaysThisCombat++;
        for(int i=0;i<f.Oblivion.Length&&i<s.Enemies.Count;i++)if(f.Oblivion[i]>0&&s.Enemies[i].Hp>0)BuffSystem.Apply(s.Enemies[i].Buffs,BuffId.Doom,f.Oblivion[i]);
        if(f.Monologue>0){RelicEffects.GainPlayerStrength(s,f.Monologue);BuffSystem.Apply(s.PlayerBuffs,BuffId.MonologueApplied,f.Monologue);}
        if(!f.Auto&&f.Index==0&&BuffSystem.Get(s.PlayerBuffs,BuffId.VoidForm)>0)s.VoidFormCardsPlayedThisTurn++;
        IncrementPlayedCardTypeCounters(s,d,f.Card);
        if(d.Type==CardType.Skill&&s.SkillCardsPlayedThisTurn%3==0)CardEffects.ReturnMakeItSosToHand(s);
        if(f.Card.Bound)s.BoundCardPlayedThisTurn=true;
        RelicEffects.ApplyMusicBox(s,f.Card,d);
        ApplyAfterCardPlayedPowers(s,d,rng,f.Energy);RelicEffects.ApplyAfterCardPlayedRares(s,d,rng);
        if(RegentContent.Enabled&&f.Index==0&&f.Stars>0)CardEffects.TriggerBlackHole(s);
        RelicEffects.FinishUnsettlingLampCard(s);RelicEffects.ApplyAfterPlayerHpChanged(s);
        HandleEnemyDeaths(s,beforeHooks,rng);
        FinishWuxiaAttack(s,d,rng);
    }

    private static void DisposeWuxiaCard(CombatState s,CardInstance card,CardDef d,Random rng,bool exhaust,int rebound,bool feral,bool top=false)
    {
        card=card with{FreeUntilPlayed=false,FreeThisTurn=false};
        if(d.Type==CardType.Power)return;
        if(exhaust||ShouldExhaustAfterPlay(d,card)){CardEffects.ExhaustCard(s,card,rng:rng);return;}
        if (feral)
        {
            // The first qualifying play spends the trigger even if its other effects filled the hand.
            BuffSystem.Apply(s.PlayerBuffs, BuffId.FeralUsed, 1);
            if (!s.AtHardHandLimit) { s.Hand.Add(card); return; }
            // Fall through to normal disposal. The played original must not disappear.
        }
        if(top){s.TopDeck(card);return;}
        if(ReturnsToHandAfterPlay(d)&&s.Hand.Count<CardEffects.MaxCardsInHand){s.Hand.Add(card);return;}
        s.DiscardPile.Add(card with{SlyForCombat=card.SlyForCombat||MasterPlannerMarks(s,d)});
    }
}
