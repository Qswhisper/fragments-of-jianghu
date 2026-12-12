using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data=Sts2Emulator.GeneratedData;
namespace KGame.Runtime;

// Declared controlled probes. These are not natural campaign histories.
public static class DefectSamples
{
    public static readonly string[] Names=["defect-queue","defect-cycle","defect-status"];
    public static Session Create(string name)
    {
        if(!Names.Contains(name))throw new ArgumentException("Unknown Defect sample");
        var session=new Session("defect","S5"+name.Replace("defect-","").ToUpperInvariant(),WuxiaRules.EighthVersion);
        session.Engine.Reset(session.Seed);
        for(int i=0;i<40&&session.Engine.State.Phase!=RunPhase.Combat;i++)
        {
            var mask=new int[RunConstants.MaxActions];session.Engine.WriteActionMask(mask);
            int a=session.Engine.State.Phase==RunPhase.BundleSelect&&session.Engine.State.SelectedBundle>=0?2:Array.FindIndex(mask,x=>x!=0);
            if(a<0)throw new InvalidOperationException("Sample opening did not reach combat");
            session.Engine.Step(a,-1,out _,out _,out _);
        }
        var r=session.Engine.State;var c=r.ActiveCombat??throw new InvalidOperationException("Sample combat missing");
        string[] hand=name switch {
            "defect-queue"=>["Capacitor","Defragment","Darkness","Fusion","Glasswork","Coolheaded"],
            "defect-cycle"=>["Claw","Claw","Hologram","AllForOne","MomentumStrike","BeamCell"],
            _=>["Smokestack","Iteration","Turbo","Compact","BoostAway","Dazed"]};
        string[] draw=name switch {
            "defect-queue"=>["StrikeDefect","Dualcast","Zap","DefendDefect","Claw","Claw"],
            "defect-status"=>["Dazed","Claw","Zap","DefendDefect","Claw","Zap"],
            _=>["DefendDefect","Zap","Claw"]};
        CardInstance Card(string key)=>new(Data.Cards.FindId(key)??throw new Exception(key),key is "Hologram" or "Compact");
        c.Hand=hand.Select(Card).ToList();c.DrawPile=draw.Select(Card).ToList();c.ForgetDrawOrder();c.DiscardPile=[];c.ExhaustPile=[];
        r.Deck=[..c.Hand,..c.DrawPile];
        r.Relics=[new(52)];c.Relics=[new(52)];c.BaseOrbSlots=c.OrbCapacity=3;c.Orbs=[new(OrbType.Lightning)];
        c.PlayerHp=r.PlayerHp=75;c.PlayerMaxHp=r.PlayerMaxHp=75;c.Energy=name=="defect-cycle"?5:6;c.MaxEnergy=3;c.PlayerBlock=0;c.PlayerBuffs=[];
        c.PotionSlots=new int[RunConstants.PotionSlotCapacity];r.PotionSlots=new int[RunConstants.PotionSlotCapacity];c.MaxPotionSlots=r.MaxPotionSlots=3;
        if(name=="defect-queue"){c.PotionSlots[0]=25;c.PotionSlots[1]=43;c.PotionSlots[2]=20;r.PotionSlots[0]=25;r.PotionSlots[1]=43;r.PotionSlots[2]=20;}
        foreach(var e in c.Enemies)e.Hp=e.MaxHp=500;
        r.Continuity!.Milestones=[];
        return session;
    }
}
