using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
using Data=Sts2Emulator.GeneratedData;
namespace KGame.Runtime;

// Controlled build demonstrations, separate from normal run initialization/history.
public static class RegentSamples
{
    public static readonly string[] Names=["regent-stars","regent-forge","regent-generate"];
    public static Session Create(string name)
    {
        if(!Names.Contains(name))throw new ArgumentException("Unknown Regent sample");
        var session=new Session("regent","S4"+name.Replace("regent-","").ToUpperInvariant(),WuxiaRules.SeventhVersion);
        session.Engine.Reset(session.Seed);
        for(int i=0;i<40&&session.Engine.State.Phase!=RunPhase.Combat;i++)
        {
            var mask=new int[RunConstants.MaxActions];session.Engine.WriteActionMask(mask);int a=session.Engine.State.Phase==RunPhase.BundleSelect&&session.Engine.State.SelectedBundle>=0?2:Array.FindIndex(mask,x=>x!=0);
            if(a<0)throw new InvalidOperationException("Sample opening did not reach combat");
            session.Engine.Step(a,-1,out _,out _,out _);
        }
        var r=session.Engine.State;var c=r.ActiveCombat??throw new InvalidOperationException("Sample combat missing");
        string[] keys=name switch{
            "regent-stars"=>["BlackHole","ChildOfTheStars","Venerate","GatherLight","Comet","FallingStar"],
            "regent-forge"=>["RefineBlade","Bulwark","SummonForth","Parry","SwordSage","Venerate"],
            _=>["Arsenal","Begone","Guards","Quasar","SpectrumShift","StrikeRegent"]};
        var deck=keys.Select(k=>new CardInstance(Data.Cards.FindId(k)??throw new Exception(k),false)).ToArray();
        r.Deck=[..deck];c.Hand=[..deck];c.DrawPile=[];c.DiscardPile=[];c.ExhaustPile=[];
        r.Relics=[new RelicInstance(RunProfile.Current.StartingRelic)];c.Relics=[new RelicInstance(RunProfile.Current.StartingRelic)];
        c.PlayerHp=r.PlayerHp=75;c.PlayerMaxHp=r.PlayerMaxHp=75;c.Energy=c.MaxEnergy=3;c.Stars=3;c.PlayerBlock=0;c.PlayerBuffs=[];
        foreach(var e in c.Enemies){e.Hp=e.MaxHp=500;}
        r.Continuity!.Milestones=[];
        return session;
    }
}
