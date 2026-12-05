using System.Text;
using Sts2Emulator.Core.Run;

internal static class BalanceReport
{
    internal sealed record Distribution(int N, double? Mean, double? Median, double? P90, double? P95, double? Max);
    internal static Distribution Dist(IEnumerable<int> values)
    {
        var v = values.Order().ToArray(); double? Q(double p) => v.Length == 0 ? null : v[(int)Math.Floor((v.Length - 1) * p)];
        return new(v.Length, v.Length == 0 ? null : v.Average(), Q(.5), Q(.9), Q(.95), v.Length == 0 ? null : v[^1]);
    }
    private static object Interval(int k, int n)
    {
        double z = 1.96, p = n == 0 ? 0 : (double)k / n, d = 1 + z * z / Math.Max(1,n), mid = (p + z * z / (2 * Math.Max(1,n))) / d, spread = z * Math.Sqrt(p * (1-p)/Math.Max(1,n) + z*z/(4*Math.Max(1,n)*Math.Max(1,n))) / d;
        return new { low = Math.Max(0, mid - spread), high = Math.Min(1, mid + spread) };
    }
    private static object FightStats(IEnumerable<BalanceFight> fights)
    {
        var f = fights.ToArray(); return new { n = f.Length, finished = f.Count(x => x.Finished), won = f.Count(x => x.Won), loss = Dist(f.Select(x => x.HpLoss)), netLoss = Dist(f.Select(x => x.NetHpLoss)), turns = Dist(f.Select(x => x.Turns)) };
    }
    internal static void Write(string output, BalanceRun[] runs, BalanceSimulation.Options options, double seconds)
    {
        var cohorts = runs.GroupBy(r => new { r.Character, r.Group, r.Policy }).ToArray();
        var summary = cohorts.Select(g => new
        {
            g.Key, n = g.Count(), outcomes = g.GroupBy(r=>r.Outcome).ToDictionary(x=>x.Key,x=>x.Count()), wins = g.Count(r=>r.Won), winRate = g.Average(r=>r.Won?1.0:0), winRate95 = Interval(g.Count(r=>r.Won),g.Count()),
            reachActs = Enumerable.Range(0,3).Select(i=>g.Count(r=>r.ReachedActs[i])).ToArray(),
            clearActs = Enumerable.Range(0,3).Select(i=>g.Count(r=>r.ActEndHp[i].HasValue)).ToArray(),
            actEndHp = Enumerable.Range(0,3).Select(i=>Dist(g.Where(r=>r.ActEndHp[i].HasValue).Select(r=>r.ActEndHp[i]!.Value))).ToArray(),
            bossEntryHp = Enumerable.Range(0,3).Select(i=>Dist(g.Where(r=>r.BossEntryHp[i].HasValue).Select(r=>r.BossEntryHp[i]!.Value))).ToArray(),
            combatsByType = g.SelectMany(r=>r.Combats).GroupBy(f=>new{f.Act,f.Type}).Select(f=>new{f.Key,stats=FightStats(f)}).ToArray(),
            byEncounter = g.SelectMany(r=>r.Combats).GroupBy(f=>new{f.Act,f.Type,f.Encounter}).Select(f=>new{f.Key,stats=FightStats(f)}).ToArray(),
            pursuit = new {
                eliteBattles = g.SelectMany(r=>r.Combats).Count(f=>f.Type=="elite"),
                memories = g.SelectMany(r=>r.Combats).Where(f=>f.Type=="elite").GroupBy(f=>f.MemoryAfter).ToDictionary(x=>x.Key==""?"(none)":x.Key,x=>x.Count()),
                preparations = g.SelectMany(r=>r.Combats).Where(f=>f.Type=="elite").GroupBy(f=>f.Preparation).ToDictionary(x=>x.Key==""?"(none)":x.Key,x=>x.Count()),
                intercepted = g.SelectMany(r=>r.Combats).Count(f=>f.Disrupted),
                counter = FightStats(g.SelectMany(r=>r.Combats).Where(f=>f.CounterSelected)),
                scheduled = FightStats(g.SelectMany(r=>r.Combats).Where(f=>f.Type=="elite"&&!f.CounterSelected)),
                pairs = g.SelectMany(r=>r.Combats).Where(f=>f.ScheduledCounterfactualLoss.HasValue).Select(f=>new{f.Encounter,f.ScheduledEncounter,f.HpLoss,scheduledLoss=f.ScheduledCounterfactualLoss!.Value,delta=f.HpLoss-f.ScheduledCounterfactualLoss.Value,f.Won,scheduledWon=f.ScheduledCounterfactualWon}).ToArray()
            },
            echoesPerRun = Dist(g.Select(r=>r.Echoes.Length)),
            echoLines = g.SelectMany(r=>r.Echoes).GroupBy(x=>x.Split(':')[1]).ToDictionary(x=>x.Key,x=>x.Count()),
            echoLinesPerRun = new[]{"family","school","transport","informer"}.ToDictionary(line=>line,line=>Dist(g.Select(r=>r.EchoCountsByLine.GetValueOrDefault(line)))),
            deckSize = Dist(g.Select(r=>r.DeckSize)), relics = Dist(g.Select(r=>r.Relics)), gold = Dist(g.Select(r=>r.Gold)), rejectedPredictions = g.Sum(r=>r.RejectedPredictions)
        }).ToArray();
        var decisions = runs.SelectMany(r=>r.Decisions).ToArray();
        var choices = decisions.GroupBy(d=>d.Phase).SelectMany(g=>g.SelectMany(d=>d.Options.Distinct()).Distinct().Order().Select(option=>new{
            phase=g.Key,option,offered=g.Count(d=>d.Options.Contains(option)),chosen=g.Count(d=>d.Selected==option),
            competitiveOffers=g.Count(d=>d.Options.Distinct().Count()>1&&d.Options.Contains(option)),competitiveChosen=g.Count(d=>d.Options.Distinct().Count()>1&&d.Selected==option)
        })).ToArray();
        var anomalies = runs.Where(r=>r.Error is not null||r.Outcome=="limit").Select(r=>new{r.Character,r.Group,r.Policy,r.Seed,r.Outcome,r.Error,r.StopAct,r.StopFloor,actions=r.Actions.Count}).ToArray();
        var encounterStats = runs.SelectMany(r=>r.Combats).GroupBy(f=>new{f.Act,f.Type,f.Encounter}).Select(g=>new{g.Key,n=g.Count(),meanLoss=g.Average(f=>f.HpLoss),p90=Dist(g.Select(f=>f.HpLoss)).P90,meanTurns=g.Average(f=>f.Turns)}).ToArray();
        var outliers=encounterStats.Where(x=>x.n>=10).Where(x=>{var others=encounterStats.Where(y=>y.Key.Act==x.Key.Act&&y.Key.Type==x.Key.Type&&y.n>=10).Select(y=>y.meanLoss).Order().ToArray();return others.Length>1&&x.meanLoss>Math.Max(others[others.Length/2]*1.5,others[others.Length/2]+10);}).ToArray();
        var unseen=runs.GroupBy(r=>r.Group).Select(g=>new{group=g.Key,generatedButUnseen=g.SelectMany(r=>r.GeneratedEncounters).Distinct().Except(g.SelectMany(r=>r.Combats).Select(f=>f.Encounter)).Order().ToArray()}).ToArray();
        BalanceJson.Write(Path.Combine(output,"summary.json"),new{schema=1,engine="r8",runs=runs.Length,cohorts=summary,encounters=encounterStats,outliers,choices,anomalies,unseen,pairedErrors=runs.SelectMany(r=>r.Combats).Count(f=>f.CounterfactualError is not null)});
        var b=new StringBuilder("# r8 平衡体检\n\n");
        b.AppendLine($"四流派 × {options.Seeds.Length} 种子 × {options.Policies.Length} 打法 × {options.Groups.Length} 对照组，共 {runs.Length} 局；并发 {options.Jobs}，耗时 {seconds:F1} 秒。只体检，未调整数值、牌池或遭遇表。\n");
        b.AppendLine("A：产品 r8／0 档；B：与 A 相同，只禁用追缉与人情；C：本仓库原作分支／0 档，关闭本作改编、参考地图及本作药，保留四职业原生内容实现。对照开关只在模拟器的同步线程作用域内启用，RunApi 不进入该作用域。C 是本仓库模拟器基线，不能宣称真实《杀戮尖塔2》实测。\n");
        b.AppendLine("## 通关与各程存活\n\n|流派|组|打法|局数|通关|通关率|到第二程|到第三程|完成第一／二／三程|错误／截断|\n|---|---|---|---:|---:|---:|---:|---:|---|---:|");
        string P(double x)=>x.ToString("P1");
        foreach(var g in cohorts)b.AppendLine($"|{g.Key.Character}|{g.Key.Group}|{g.Key.Policy}|{g.Count()}|{g.Count(r=>r.Won)}|{P(g.Average(r=>r.Won?1.0:0))}|{P(g.Average(r=>r.ReachedActs[1]?1.0:0))}|{P(g.Average(r=>r.ReachedActs[2]?1.0:0))}|{string.Join("／",Enumerable.Range(0,3).Select(i=>g.Count(r=>r.ActEndHp[i].HasValue)))}|{g.Count(r=>r.Error is not null||r.Outcome=="limit")}| ");
        b.AppendLine("\n以下差值为百分点；各程存活用‘到达该程’计，已完成各程另列。未完成的限步／错误单列，不伪装成自然败局。95% Wilson 区间、各程末血、进首领前血、牌组／旧物／铜钱分布均在 summary.json。\n\n|流派|打法|A−C 通关／到第二程／到第三程|A−B 通关／到第二程／到第三程|\n|---|---|---|---|");
        foreach(var character in options.Characters)foreach(var policy in options.Policies){var a=runs.Where(r=>r.Character==character&&r.Policy==policy&&r.Group=="A").ToArray();string Delta(string group){var other=runs.Where(r=>r.Character==character&&r.Policy==policy&&r.Group==group).ToArray();if(a.Length==0||other.Length==0)return "未跑";return string.Join(" / ",new[]{a.Average(r=>r.Won?1.0:0)-other.Average(r=>r.Won?1.0:0),a.Average(r=>r.ReachedActs[1]?1.0:0)-other.Average(r=>r.ReachedActs[1]?1.0:0),a.Average(r=>r.ReachedActs[2]?1.0:0)-other.Average(r=>r.ReachedActs[2]?1.0:0)}.Select(x=>(x*100).ToString("+0.0;-0.0;0.0")));}b.AppendLine($"|{character}|{policy}|{Delta("C")}|{Delta("B")}| ");}
        foreach(string otherGroup in new[]{"C","B"})
        {
            var a=runs.Where(r=>r.Group=="A").ToArray();var other=runs.Where(r=>r.Group==otherGroup).ToArray();if(a.Length==0||other.Length==0)continue;
            double delta=a.Average(r=>r.Won?1.0:0)-other.Average(r=>r.Won?1.0:0);
            var losses=Enumerable.Range(0,3).Select(i=>new{act=i+1,delta=a.Average(r=>r.ReachedActs[i]&&!r.ActEndHp[i].HasValue?1.0:0)-other.Average(r=>r.ReachedActs[i]&&!r.ActEndHp[i].HasValue?1.0:0)}).OrderByDescending(x=>Math.Abs(x.delta)).First();
            b.AppendLine($"\nA 对 {otherGroup}：本程序样本合并通关率差 {delta*100:+0.00;-0.00;0.00} 个百分点；{(Math.Abs(delta)<.005?"通关率不足以判定总难度方向":delta>0?"本样本中 A 通关较多（偏易信号）":"本样本中 A 通关较少（偏难信号）")}。止步比例差最大在第 {losses.act} 程，差 {losses.delta*100:+0.00;-0.00;0.00} 个百分点。四流派与两打法的分层结果以上表为准，不把合并值替代各层结论。");
        }
        b.AppendLine("\n## 差异集中在哪程、哪类战斗\n\n每个格子是每场观察掉血均值／平均回合数／场数，按实际遭遇分组，死亡会造成后程幸存者偏差；不要把未配对的均值差直接解释成因果。\n\n|组|程|战斗类型|观察掉血均值|平均回合|场数|\n|---|---:|---|---:|---:|---:|");
        foreach(var g in runs.SelectMany(r=>r.Combats.Select(f=>new{r.Group,f})).GroupBy(x=>new{x.Group,x.f.Act,x.f.Type}).OrderBy(x=>x.Key.Group).ThenBy(x=>x.Key.Act).ThenBy(x=>x.Key.Type))b.AppendLine($"|{g.Key.Group}|{g.Key.Act}|{g.Key.Type}|{g.Average(x=>x.f.HpLoss):F2}|{g.Average(x=>x.f.Turns):F2}|{g.Count()}|");
        b.AppendLine("\n## 追缉、人情与原定组的比较\n");
        foreach(var group in options.Groups){var elites=runs.Where(r=>r.Group==group).SelectMany(r=>r.Combats).Where(f=>f.Type=="elite").ToArray();var memory=elites.Where(f=>f.MemoryAfter!="").ToArray();var pairs=elites.Where(f=>f.ScheduledCounterfactualLoss.HasValue).ToArray();var counter=elites.Where(f=>f.CounterSelected).ToArray();var scheduled=elites.Where(f=>!f.CounterSelected).ToArray();b.AppendLine($"- {group}：强敌 {elites.Length} 场，实际换为克制组 {counter.Length}、保留原定组 {scheduled.Length}、被截 {elites.Count(f=>f.Disrupted)}。记忆分布：{string.Join("，",memory.GroupBy(f=>f.MemoryAfter).Select(g=>g.Key+"="+g.Count()))}；攻占有效记忆 {(memory.Length==0?"无样本":P((double)memory.Count(f=>f.MemoryAfter=="Attack")/memory.Length))}。克制／原定观察掉血均值 {(counter.Length==0?"—":counter.Average(f=>f.HpLoss).ToString("F2"))}／{(scheduled.Length==0?"—":scheduled.Average(f=>f.HpLoss).ToString("F2"))}。成对原定重跑 {pairs.Length} 场，实际减原定掉血均差 {(pairs.Length==0?"—":pairs.Average(f=>f.HpLoss-f.ScheduledCounterfactualLoss!.Value).ToString("+0.00;-0.00;0.00"))}。回声共 {runs.Where(r=>r.Group==group).Sum(r=>r.Echoes.Length)} 次。 ");}
        b.AppendLine("\n成对重跑保持入场前牌组、气血、药、规则与随机流副本，只对该副本禁用连续性并执行同一入场动作，再用同一打法打完原定遭遇；不会影响实际局。它比较的是‘两种敌人面对同一程序打法’，不是同一串出牌。A−B 包含追缉与人情相抵后的总效应；无足够差异或样本时不能断言增难／减难。逐线每局回声及全体强敌明细保留在 runs.jsonl。\n");
        b.AppendLine("## 遭遇离群与选择偏斜\n\n离群阈值：至少10场，均值高于同程同类型各遭遇均值中位数的1.5倍，且至少高10点。只是筛查信号，未控制牌组与策略。\n\n|程|类型|遭遇编号|场数|平均掉血|P90|平均回合|\n|---:|---|---:|---:|---:|---:|---:|");
        foreach(var x in outliers.OrderByDescending(x=>x.meanLoss))b.AppendLine($"|{x.Key.Act}|{x.Key.Type}|{x.Key.Encounter}|{x.n}|{x.meanLoss:F2}|{x.p90}|{x.meanTurns:F2}|");
        if(outliers.Length==0)b.AppendLine("\n没有满足该阈值的遭遇；小样本不代表安全。 ");
        b.AppendLine("\n选择偏斜只对至少20次、同时存在不同选项的决策统计，排除只有一种类型可走的强制路线。完整提供／选择次数见 summary.json；从不选择不代表内容不可出现。\n\n|页面|选项标识|有竞争时可选|被选|比例|\n|---|---|---:|---:|---:|");
        foreach(var x in choices.Where(x=>x.competitiveOffers>=20&&(x.competitiveChosen==0||(double)x.competitiveChosen/x.competitiveOffers>=.95)).OrderByDescending(x=>x.competitiveOffers).Take(60))b.AppendLine($"|{x.phase}|{x.option}|{x.competitiveOffers}|{x.competitiveChosen}|{P((double)x.competitiveChosen/x.competitiveOffers)}|");
        b.AppendLine("\n已生成但本样本从未打到的遭遇（常由止步过早、选路或未知房替换造成，不等于生成失败）：");
        foreach(var row in unseen)b.AppendLine($"- {row.group}：{string.Join(", ",row.generatedButUnseen)}");
        b.AppendLine("\n## 打法、统计边界与异常\n\n- 贪心：对当前合法动作逐个做单动作推演，评分只计当前气血、敌人气血、有效架势和抽牌。前瞻：宽度3、再推演一个动作，并可结算一次敌方回合，额外计体力、余势、劲力／架势强化／专注及招路队列。均只实际执行第一个动作再重算。未知抽牌次序与推演随机流用公开种子、动作编号确定性重采样；不读取实际未来牌序或未来遭遇作选路。\n- 两打法共用选路：血低优先歇脚；血足优先前两场强敌；钱足考虑黑市，其次奇遇。奖励用固定牌面数值／费用评分，牌组达25张后提高弃选门槛；黑市按估值／价格买、优先去咒；歇脚在72%血以下疗伤，否则精进。人情根事件按相同事件编号选帮助项，回声选0，其余事件通常选0，20血以下优先离开。不会推演未知事件得失；古物选第一个，卡球选首个合法格。\n- 评分不等于专家：长线毒、成长、连招和删牌协同可能被低估；单一重采样世界有偏，前瞻很短；事件和选路偏好会影响回声、遭遇与奖励覆盖。程序通关率不是玩家通关率，不替代真人手感。\n- 掉血是既有观察回调之间的正向HP差之和，含自伤；同一区间先掉血后回血可能被抵消，因此同时给出净血差，不能冒称逐击精确敌伤。回合数用引擎 Turn+1。伤害、架势、牌池和敌人数值完全未改。\n- C 使用本仓库原作分支；四职业内容开关单独保留。原有跨职业选择器在非参考分支使用固定池位映射；该上游模拟限制会影响 C 的跨流派事件外推，不在本任务修规则。\n");
        b.AppendLine($"异常局 {anomalies.Length}，成对重跑异常 {runs.SelectMany(r=>r.Combats).Count(f=>f.CounterfactualError is not null)}，候选推演拒绝／异常累计 {runs.Sum(r=>r.RejectedPredictions)}。异常原始上下文和完整实际动作序列在 runs.jsonl；不删失败种子。 ");
        foreach(var a in anomalies.Take(20))b.AppendLine($"- {a.Character}/{a.Group}/{a.Policy}/{a.Seed}：{a.Outcome}，{a.StopAct}程{a.StopFloor}站，{a.Error?.Split('\n')[0]}");
        b.AppendLine("\n## 候选调整（未实施）\n\n只在有效样本出现一致信号时，才考虑改变追缉选组或地图／奖励配置。优先检查策略盲点和离群遭遇的复现，再由用户另单决定；不依据一次低胜率自动调数值。\n\n## 复跑\n\n```powershell\ndotnet run --project rebuild/engine/KGame.Rebuild.csproj -c Release -- --balance-sim --seed-file <本目录>/seeds.txt --characters "+string.Join(',',options.Characters)+" --groups "+string.Join(',',options.Groups)+" --policies "+string.Join(',',options.Policies)+" --jobs "+options.Jobs+" --output <新的输出目录>\n```\n\n输出目录必须新建，避免覆盖真实失败。runs.jsonl 排除计时，应逐字节相同；timings.json 单独记录耗时。实际执行参数在 CONFIG.json。\n\n种子列表：\n```text");
        foreach(var line in options.Seeds.Chunk(10))b.AppendLine(string.Join(' ',line));b.AppendLine("```\n");
        File.WriteAllText(Path.Combine(output,"REPORT.md"),b.ToString(),new UTF8Encoding(false));
    }
}
