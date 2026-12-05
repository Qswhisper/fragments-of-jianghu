using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;

namespace Sts2Emulator.Tests;

// Re-execute the retained behavioural assertions under the adopted project
// profile, instead of treating the upstream A8 run as wuxia-profile coverage.
public sealed class KGameWuxiaEnchantmentProfileTests : EnchantmentTests, IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
}

public sealed class KGameWuxiaEnchantmentCombatProfileTests : EnchantmentCombatTests, IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
}

public sealed class KGameWuxiaLegacyGoopyProfileTests : GoopyPersistenceTests, IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, 3));
    public void Dispose() => profile.Dispose();
}

public sealed class KGameWuxiaCloneProfileTests : CloneRestSiteTests, IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
}

public sealed class KGameWuxiaPerfectFitProfileTests : PerfectFitTests, IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
}

public sealed class KGameWuxiaInkyProfileTests : BladeOfInkTests, IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
}

public sealed class KGameWuxiaInstinctGlamProfileTests : TranscendenceAndRefinementRelicTests, IDisposable
{
    readonly IDisposable profile = RunProfile.Use(new(false, 0, WuxiaRules.Revision(WuxiaRules.Version)));
    public void Dispose() => profile.Dispose();
}
