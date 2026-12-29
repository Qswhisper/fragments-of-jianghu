# 江湖残卷 · 袖镖、交锋与牌桌

本组共 41 条运行音效，原始生成文件、提示词和回执保存在制作目录。游戏只使用经选取的成品，原件不随游戏作为独立音效库分发。

## 出牌和交手

2026-12-21 在有效套餐内使用 ElevenLabs Sound Effects v2 生成 100 条候选，合计 1,232 点。保留 19 条不同的原声，替换 15 条、新增 4 条。原件格式 MP3 44.1 kHz 192 kb/s。每条成品只用一个原件，原速裁切，去低频杂音、按需减轻尖锐高频、处理边缘与增益，导出单声道 44.1 kHz PCM。无叠层或新增混响。详见 art/audio-elevenlabs/feedback-20261221-1315/。

- 发牌、拿牌与目标确认各自动作独立。锁定声仅在确认对敌出牌后使用。
- ward 为自己抵住攻击，stopped 为对方抵住攻击，break 为破防失血。拳击、重击与终结各有独立原声。
- 玩家刀声仍由游戏独立播放，原速、完整尾音。bite 为受力声，down 为击倒铜响，文件开头留 202 毫秒让开命中，victory-gong 系列独立播放。

## 其他素材

下三滥选派和战斗飞针出手来自 art/audio-elevenlabs/dart-20261221-1239/ 的 swoop，4 条取 1 条，计套餐内 49 点。选派为单次掠空，战斗出手较短，命中另算。art/audio-elevenlabs/round-20261221-1108/ 曾用套餐内 70 点生成 6 条，当前仍用 cork。其他三门沿用[原动作](../schools-road-v2/SOURCE.md)，减轻明亮尾音。另有此前 impact、foley、strike 系列拟音和项目内的针镖、钱袋、印和翻牌声。[服务条款](https://elevenlabs.io/creative-terms) · [项目存档](../scene-results-v1/licenses/)

[成品清单](manifest.json) 记录逐条输入、散列值、时长和峰值。完整重建顺序为 baseRecipe、dartRecipe、recipe。Additional Sound FX by Will Leamon · [Fleshy Fight Sounds](https://opengameart.org/content/fleshy-fight-sounds) · [OGA-BY 3.0](../selected-v1/licenses/OGA-BY-3.0.txt)。原件、既有处理及其他署名见 [selected-v1](../selected-v1/ATTRIBUTION.md)。
