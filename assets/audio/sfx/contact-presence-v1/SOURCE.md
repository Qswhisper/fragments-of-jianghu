# 手机打击声清晰度修订

六段音频均由本项目既有 material-metal-v1 的 contact/heavy WAV 做EQ与响度处理。原WAV、上游原件、提示词、来源/许可记录完整保留；未生成新声音、调用外部服务或消耗积分。吹命刀和发牌A保持原文件与音量。

处理脚本：scripts/prepare-contact-presence.py。90Hz高通、650Hz以上6dB高棚，保留原时长、起音与三种变化；按350–6500Hz诊断频段的40ms响度校准，4倍过采样真峰值不超过-4.5dBFS。运行音量0.74。频段仅供定位，不是实体一加扬声器测量或听感验收。

每项输入/输出SHA及处理参数见manifest.json。上游来源与嵌入游戏授权沿用 [material-metal-v1](../material-metal-v1/manifest.json) 及其保留条款；不作为独立素材库分发。
