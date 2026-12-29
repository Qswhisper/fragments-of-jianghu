using System.Text.Json.Serialization;

namespace Sts2Emulator.Core.Run;

public sealed record JourneyReceipt(string Kind, int Offered, int Taken=0, int Item=0,
    bool Upgraded=false, string Enchantment="", int Amount=0, bool Closed=false)
{
    public JourneyReceipt WithCard(CardInstance card, int count) => this with
    {
        Taken=count, Item=card.DefId, Upgraded=card.Upgraded, Closed=true,
        Enchantment=card.Enchantment.ToString(), Amount=card.EnchantAmount
    };
}

public sealed record JourneyFact(string Chain, int Choice, bool Helped, int Act, int Floor)
{
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? Station { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? BossStation { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public JourneyReceipt? Receipt { get; init; }
}
public sealed record JourneyEcho(string Key, int Event, int Choice, int Act, int Floor, bool Support, int Potion = 0)
{
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? Station { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? BossStation { get; init; }
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public JourneyReceipt? Receipt { get; init; }
}
public sealed record PursuitBattle(int Generation, int Act, int Floor, int Encounter, string Preparation,
    string Memory, int LastCard, int Turns, int Hp, bool Won, bool Disrupted)
{
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? Station { get; init; }
}
public sealed record JourneyCarry(int Attempt = 1, bool CaseClosed = false, int RetryAct = 0,
    int Generation = 0, int Defeats = 0, string Memory = "", int LastCard = 0,
    PursuitBattle[]? History = null);

/// <summary>Only witnessed run-local facts; carrying these records consumes no game RNG.</summary>
public sealed class JourneyContinuity
{
    public int Schema = 1, Attempt = 1, RetryAct, Generation, Defeats, LastElite, LastEchoAct;
    public bool Replay, Resolved, BlockPreparation, ActiveDisruption;
    public string Outcome = "", Memory = "", ActivePreparation = "", ActiveStory = "", PendingStory = "";
    public int LastCard, ActiveEvent, StoryFloor = -1;
    public bool ChoiceRecorded;
    public List<int> Milestones = [];
    public List<JourneyFact> Facts = [];
    public List<JourneyEcho> Echoes = [];
    public List<PursuitBattle> History = [];

    public JourneyContinuity Copy() => new()
    {
        Schema=Schema,Attempt=Attempt,RetryAct=RetryAct,Generation=Generation,Defeats=Defeats,
        LastElite=LastElite,LastEchoAct=LastEchoAct,Replay=Replay,Resolved=Resolved,
        BlockPreparation=BlockPreparation,ActiveDisruption=ActiveDisruption,Outcome=Outcome,
        Memory=Memory,ActivePreparation=ActivePreparation,ActiveStory=ActiveStory,PendingStory=PendingStory,
        LastCard=LastCard,ActiveEvent=ActiveEvent,StoryFloor=StoryFloor,ChoiceRecorded=ChoiceRecorded,
        Milestones=[..Milestones],Facts=[..Facts],Echoes=[..Echoes],History=[..History]
    };

    public JourneyCarry Carry() => new(Attempt+1,Replay||Outcome=="victory",
        Outcome=="defeat" ? Math.Clamp(RetryAct,1,3) : 0,Generation,Defeats,Memory,LastCard,History.TakeLast(32).ToArray());
}

public static class JourneyContinuityRules
{
    public static void Inherit(RunState s, JourneyCarry? carry)
    {
        if (!WuxiaRules.Continuity) return;
        var c=s.Continuity ??= new();
        if(carry is null) return;
        c.Attempt=Math.Clamp(carry.Attempt,1,1000000);c.Replay=carry.CaseClosed;
        c.RetryAct=Math.Clamp(carry.RetryAct,0,3);c.Generation=Math.Clamp(carry.Generation,0,1000000);
        c.Defeats=Math.Clamp(carry.Defeats,0,2);c.Memory=carry.Memory is "Attack" or "Skill" or "Power" ? carry.Memory : "";
        c.LastCard=carry.LastCard>0&&GeneratedData.Cards.All.ToArray().Any(d=>d.Id==carry.LastCard)?carry.LastCard:0;
        c.History=carry.History?.TakeLast(32).ToList()??[];
    }

    public static uint Hash(string text)
    {
        uint h=2166136261;
        foreach(char ch in text) h=unchecked((h^ch)*16777619);
        return h;
    }

    // Whole, current-act elite encounters. Never merge moves, units, HP or rewards.
    public static int ChooseElite(RunState s,int scheduled)
    {
        var c=s.Continuity;
        if(!WuxiaRules.Continuity||c is null||s.LastResolvedRoomType!=RunConstants.NodeElite) return scheduled;
        c.ActivePreparation=c.Memory;c.ActiveDisruption=c.BlockPreparation;c.BlockPreparation=false;
        int selected=SelectElite(s,scheduled,c,c.ActiveDisruption);
        c.LastElite=selected;
        return selected;
    }

    // Read the same slot the next elite will consume. Never advance a stream,
    // consume a disruption or let a preview count as the previous encounter.
    public static int NextEliteSize(RunState s)
    {
        if (s.Phase != RunPhase.Map || s.Continuity is not { } c || s.EliteEncounterSequence.Length == 0) return 0;
        int scheduled=s.EliteEncounterSequence[s.EliteEncountersVisited % s.EliteEncounterSequence.Length];
        return (CombatFactory.ActOneEncounter)SelectElite(s,scheduled,c,c.BlockPreparation) switch
        {
            CombatFactory.ActOneEncounter.Decimillipede or CombatFactory.ActOneEncounter.Knights => 3,
            CombatFactory.ActOneEncounter.PhantasmalGardeners => 4,
            CombatFactory.ActOneEncounter.BygoneEffigy or CombatFactory.ActOneEncounter.Entomancer
                or CombatFactory.ActOneEncounter.InfestedPrisms or CombatFactory.ActOneEncounter.PhrogParasite
                or CombatFactory.ActOneEncounter.SoulNexus or CombatFactory.ActOneEncounter.TerrorEel
                or CombatFactory.ActOneEncounter.Byrdonis or CombatFactory.ActOneEncounter.MechaKnight
                or CombatFactory.ActOneEncounter.SkulkingColony => 1,
            _ => 0
        };
    }

    static int SelectElite(RunState s,int scheduled,JourneyContinuity c,bool disrupted)
    {
        int selected=scheduled;
        if(c.Memory!=""&&!disrupted)
        {
            int[] tactics=s.Act switch
            {
                RunConstants.ActUnderdocks=>[86,72,67],
                RunConstants.ActHive=>[69,64,63],
                RunConstants.ActGlory=>[70,66,71],
                _=>[68,65,62]
            };
            int index=c.Memory=="Attack"?0:c.Memory=="Skill"?1:2;
            selected=tactics[index];
            if(selected==c.LastElite) selected=tactics[(index+1)%tactics.Length];
            if(!s.EliteEncounterSequence.Contains(selected)||!WuxiaRules.EncounterAllowed(selected))selected=scheduled;
        }
        return selected;
    }

    static string Variant(JourneyContinuity c,JourneyFact f)
    {
        bool exposed=c.Facts.Any(x=>!x.Helped&&x.Chain!=f.Chain);
        return f.Chain switch
        {
            "family"=>!f.Helped?"distance":exposed?"watched":"shelter",
            "school"=>!f.Helped?"closed":exposed?"divided":"fellowship",
            "informer"=>!f.Helped?"receipt":exposed?"tracked":"allies",
            _=>!f.Helped?"bargain":c.Facts.Any(x=>x.Helped&&x.Chain!="transport")?"joined":"crossing"
        };
    }

    public static int EchoCarrier(string key) => key switch
    {
        "echo:family:shelter" or "echo:transport:joined"=>RunConstants.EventPotionCourier,
        "echo:family:watched" or "echo:transport:crossing" or "echo:informer:tracked"=>RunConstants.EventThisOrThat,
        "echo:family:distance" or "echo:transport:bargain" or "echo:informer:receipt"=>RunConstants.EventCrystalSphere,
        "echo:school:fellowship" or "echo:informer:allies"=>RunConstants.EventSelfHelpBook,
        "echo:school:divided"=>RunConstants.EventTheFutureOfPotions,
        "echo:school:closed"=>RunConstants.EventTeaMaster,
        _=>0
    };

    // The family root and its watched sequel both use ThisOrThat. Only that
    // sequel may reuse its own root, never another echo or a normal event.
    static bool CarrierAvailable(RunState s,string story,int id) =>
        !s.VisitedEventIds.Contains(id) ||
        (RunProfile.Current.AdaptationRevision >= 11 && story=="echo:family:watched"
            && id==RunConstants.EventThisOrThat && !s.Continuity!.Echoes.Any(e=>e.Event==id));

    // Pure, ordered filtering. A blocker names the first stage that eliminates all pairs.
    // Called only by explicit observation, never rolls RNG or changes a run.
    internal static BalanceSimulationProfile.EchoOpportunity ObserveEchoOpportunity(RunState s)
    {
        var c = s.Continuity;
        int act = s.CurrentActIndex + 1;
        BalanceSimulationProfile.EchoOpportunity Result(string reason, BalanceSimulationProfile.EchoCombination[]? pairs = null) =>
            new(act, s.Floor, s.CurrentMapCoord.ToString(), pairs ?? [], reason,
                Hash(s.StringSeed+":people:"+act+":"+s.CurrentMapCoord)%100 < (act==3?76:62));
        if (c is null) return Result("no-earlier-fact");
        if (c.Echoes.Count >= 2 || c.LastEchoAct == act) return Result("limit");
        var facts = c.Facts.OrderBy(f => f.Floor).Where(f => f.Act < act).ToArray();
        if (facts.Length == 0) return Result("no-earlier-fact");
        facts = facts.Where(f => s.Floor-f.Floor >= 3).ToArray();
        if (facts.Length == 0) return Result("fact-too-near");
        facts = facts.Where(f => !c.Echoes.Any(e => e.Key.StartsWith("echo:"+f.Chain+":"))).ToArray();
        if (facts.Length == 0) return Result("line-already-echoed");
        var pairs = facts.Select(f => { string key="echo:"+f.Chain+":"+Variant(c,f); return new BalanceSimulationProfile.EchoCombination(key,EchoCarrier(key)); }).ToArray();
        pairs = pairs.Where(p => s.EventSequence.Contains(p.Carrier)).ToArray();
        if (pairs.Length == 0) return Result("carrier-not-in-sequence");
        pairs = pairs.Where(p => CarrierAvailable(s,p.Key,p.Carrier)).ToArray();
        if (pairs.Length == 0) return Result("carrier-visited");
        pairs = pairs.Where(p => RunNonCombatEffects.IsEventAllowed(s,p.Carrier)).ToArray();
        return pairs.Length == 0 ? Result("carrier-not-allowed") : Result("",pairs);
    }

    public static int ChooseEvent(RunState s,int scheduled)
    {
        var c=s.Continuity;
        if(!WuxiaRules.Continuity||c is null)return scheduled;
        c.PendingStory="";
        int act=s.CurrentActIndex+1;
        if(c.Echoes.Count>=2||c.LastEchoAct==act)return scheduled;
        if(!WuxiaRules.EchoAlways && Hash(s.StringSeed+":people:"+act+":"+s.CurrentMapCoord)%100>=(act==3?76:62))return scheduled;
        foreach(var fact in c.Facts.OrderBy(f=>f.Floor))
        {
            if(fact.Act>=act||s.Floor-fact.Floor<3||c.Echoes.Any(e=>e.Key.StartsWith("echo:"+fact.Chain+":")))continue;
            string key="echo:"+fact.Chain+":"+Variant(c,fact);int carrier=EchoCarrier(key);
            if(!s.EventSequence.Contains(carrier)||!CarrierAvailable(s,key,carrier)||!RunNonCombatEffects.IsEventAllowed(s,carrier))continue;
            c.PendingStory=key;return carrier;
        }
        return scheduled;
    }

    public static void EnterEvent(RunState s,int id)
    {
        var c=s.Continuity;if(!WuxiaRules.Continuity||c is null)return;
        c.ActiveStory=c.PendingStory;c.PendingStory="";c.ActiveEvent=id;c.StoryFloor=s.Floor;c.ChoiceRecorded=false;
        if(c.ActiveStory!="")return;
        string chain=id switch
        {
            RunConstants.EventThisOrThat when s.CurrentActIndex==0=>"family",
            RunConstants.EventBrainLeech when s.CurrentActIndex==0=>"school",
            RunConstants.EventJungleMazeAdventure when s.CurrentActIndex==0=>"transport",
            RunConstants.EventPotionCourier when s.CurrentActIndex==1=>"informer",
            _=>""
        };
        if(chain!=""&&!c.Facts.Any(f=>f.Chain==chain))c.ActiveStory="root:"+chain;
    }

    // Record the map used by the actor at the time. A later act, or the
    // next courier carrying this report, need not have the same map.
    static int? WitnessedStation(RunState s) =>
        WuxiaRules.Revision14 && s.CurrentMapCoord is {} p && p.Row >= 0 && p.Row < s.Floor
            && (p.Row > 0 || (s.CurrentActIndex,s.Floor) is (0,1) or (1,18) or (2,34 or 36))
            && p.Row <= RunMapGenerator.BossRow(s) ? p.Row : null;

    public static void RecordChoice(RunState s,string story,int eventId,int page,int action,int potion=0)
    {
        var c=s.Continuity;
        if(c is null||story==""||c.ChoiceRecorded||c.StoryFloor!=s.Floor||page!=0)return;
        if(eventId==RunConstants.EventTheFutureOfPotions&&potion==0)action=RunConstants.EventSkipAction;
        if(action==RunConstants.EventSkipAction&&story.StartsWith("root:")){c.ChoiceRecorded=true;return;}
        c.ChoiceRecorded=true;
        string chain=story.Split(':')[1];
        int? station=WitnessedStation(s),boss=station.HasValue?RunMapGenerator.BossRow(s):null;
        if(story.StartsWith("root:"))
        {
            bool helped=chain is "family" or "transport" or "informer"?action==1:action==0;
            c.Facts.Add(new(chain,action,helped,s.CurrentActIndex+1,s.Floor){Station=station,BossStation=boss});
        }
        else
        {
            bool support=action==0&&c.Facts.Any(f=>f.Chain==chain&&f.Helped);
            c.Echoes.Add(new(story,eventId,action,s.CurrentActIndex+1,s.Floor,support,potion){Station=station,BossStation=boss});
            c.LastEchoAct=s.CurrentActIndex+1;
            if(support)c.BlockPreparation=true;
        }
    }

    // Follow the particular decision through its mandatory reward pages.
    // The decision and the right to intercept a report are recorded on the
    // event itself. Only a successful pickup / selection can record a gain.
    public static void SettleChoice(RunState s, string story, RunPhase previous, int action,
        int deckBefore, int claimedPotion)
    {
        if (!WuxiaRules.Revision14 || s.Continuity is not { ChoiceRecorded: true } c ||
            c.StoryFloor != s.Floor || string.IsNullOrEmpty(story)) return;
        bool root=story.StartsWith("root:",StringComparison.Ordinal);
        int i=root ? c.Facts.FindLastIndex(f=>f.Floor==s.Floor && "root:"+f.Chain==story) :
            c.Echoes.FindLastIndex(e=>e.Floor==s.Floor && e.Key==story);
        if (i<0) return;
        int choice=root?c.Facts[i].Choice:c.Echoes[i].Choice;
        if (choice==RunConstants.EventSkipAction) return;
        var entry=root?c.Facts[i].Receipt:c.Echoes[i].Receipt;
        if (entry?.Closed==true) return;
        if (previous==RunPhase.Event && entry is null)
        {
            entry=c.ActiveEvent switch
            {
                RunConstants.EventPotionCourier => new("potion",choice==0?3:1),
                RunConstants.EventSelfHelpBook => new("study",1),
                RunConstants.EventTheFutureOfPotions or RunConstants.EventBrainLeech => new("card",1),
                _=>null
            };
            if (entry==null) return;
            if (s.Phase==RunPhase.Complete) entry=entry with { Closed=true };
        }
        else if (entry!=null)
        {
            if (entry.Kind=="potion" && previous==RunPhase.RelicReward)
            {
                // The courier offers either one random bottle, or three of the
                // same kind. Dropping/drinking a bottle later is a separate act.
                if (claimedPotion!=0)
                    entry=entry with { Item=claimedPotion, Taken=entry.Taken+1 };
                if (s.Phase!=RunPhase.RelicReward) entry=entry with { Closed=true };
            }
            else if (entry.Kind=="study" && previous==RunPhase.TransformSelect
                && (uint)action<(uint)s.Deck.Count && s.Phase!=RunPhase.TransformSelect)
                entry=entry.WithCard(s.Deck[action],1);
            // A colourless book reward opens on the loot page. The player
            // can leave the whole offer there without opening the card row.
            else if (entry.Kind=="card" && previous==RunPhase.RelicReward &&
                action==RunConstants.RewardSkipAction)
                entry=entry with { Closed=true };
            else if (entry.Kind=="card" && previous is RunPhase.TransformSelect or RunPhase.CardReward)
            {
                if (s.Deck.Count>deckBefore)
                {
                    var first=s.Deck[deckBefore];
                    int taken=s.Deck.Skip(deckBefore).Count(card=>card.DefId==first.DefId);
                    entry=entry.WithCard(first,taken);
                }
                else if (s.Phase!=previous) entry=entry with { Closed=true };
                else return; // still looking, including rerolls
            }
            else return;
        }
        else return;
        if (root) c.Facts[i]=c.Facts[i] with { Receipt=entry };
        else c.Echoes[i]=c.Echoes[i] with { Receipt=entry };
    }

    public static void AfterStep(RunState s,RunPhase previous,CombatState? fight,int node,int act)
    {
        var c=s.Continuity;if(!WuxiaRules.Continuity||c is null)return;
        if(previous==RunPhase.Combat&&fight is not null&&s.Phase!=RunPhase.Combat)
        {
            bool won=s.LastPlayerWon;
            if(node==RunConstants.NodeBoss&&won)
            {
                if(act is 1 or 2)
                    for(int i=act*2-1;i<=act*2;i++)if(!c.Milestones.Contains(i))c.Milestones.Add(i);
            }
            if(node==RunConstants.NodeElite)
            {
                var counts=fight.PursuitCards.GroupBy(k=>GeneratedData.Cards.Get(k.Key).Type)
                    .Where(g=>g.Key is CardType.Attack or CardType.Skill or CardType.Power)
                    .Select(g=>new {Type=g.Key,Count=g.Sum(k=>k.Value)}).OrderByDescending(x=>x.Count).ThenBy(x=>(int)x.Type).ToArray();
                string memory=counts.Length>0?counts[0].Type.ToString():c.Memory;
                int last=fight.PursuitLastCard;
                c.History.Add(new(c.Generation,act,s.Floor,fight.EncounterId,c.ActivePreparation,memory,last,fight.Turn+1,fight.PlayerHp,won,c.ActiveDisruption)
                    {Station=act==s.CurrentActIndex+1?WitnessedStation(s):null});
                c.Memory=memory;c.LastCard=last;
                if(won&&++c.Defeats>=3){c.Generation++;c.Defeats=0;}
            }
        }
        if(s.Phase==RunPhase.Complete&&!c.Resolved)
        {
            bool delivered=s.LastPlayerWon&&s.CurrentActIndex==2&&Enumerable.Range(1,4).All(c.Milestones.Contains);
            c.Resolved=true;c.Outcome=delivered?"victory":"defeat";
            if(delivered){if(!c.Milestones.Contains(5))c.Milestones.Add(5);}
            else c.RetryAct=s.CurrentActIndex+1;
        }
    }
}
