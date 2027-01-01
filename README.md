<div align="center">

# 江湖残卷

**Fragments of Jianghu**

晚清武侠 · 单人卡牌构筑 · 离线游玩

[下载已发布版本](https://github.com/Qswhisper/fragments-of-jianghu/releases/latest) · [更新记录](docs/CHANGELOG.md) · [问题反馈](https://github.com/Qswhisper/fragments-of-jianghu/issues)

</div>

![左右迎敌](docs/media/v2.1-battle.png)

你带着一份残卷，穿过三程险路。挑选招式与旧物，在追兵、旧识和人情之间，走完这趟送卷路。

本作基于《杀戮尖塔 2》的玩法进行开发。

## 版本与安装

当前版本 **[2.1.0](https://github.com/Qswhisper/fragments-of-jianghu/releases/tag/v2.1.0)** · [这次更新](docs/RELEASE_NOTES.md)

**安卓旧版用户请先看这里。** 2.1.0 更换了应用签名，无法直接覆盖安装 2.0.0 或更早的旧签名版。卸载旧版可能清除本机进度。想保留当前行程，请先在旧版行程菜单中选择「导出本局存档」，确认能在应用目录之外找到备份文件，再决定是否卸载旧版、安装新版。本次未实测安卓跨版本存档导入。

| 平台 | 安装方式 |
| --- | --- |
| [Windows 64 位](https://github.com/Qswhisper/fragments-of-jianghu/releases/download/v2.1.0/Jianghu-2.1.0-Windows.exe) | 将自解压包解压到新文件夹，打开其中的「江湖残卷.exe」。 |
| [Android 8 及以上（64 位）](https://github.com/Qswhisper/fragments-of-jianghu/releases/download/v2.1.0/Jianghu-2.1.0-Android.apk) | 新装可直接使用 APK。已安装旧版的玩家请先阅读上方提示。 |

两个包各约 2 GB，Windows 版解压后约 2.5 GB。游戏可离线游玩，进度保存在本机。游戏画面至少需要 1600 × 900 的可用空间。

Windows 版未做代码签名，首次运行可能收到系统提示。可用 [SHA256SUMS.txt](https://github.com/Qswhisper/fragments-of-jianghu/releases/download/v2.1.0/SHA256SUMS.txt) 核对下载文件。安卓包已验签，尚未在实体设备或模拟器上试装。

Windows 版已验证从 2.0.0 续局。建议先在行程菜单中导出存档。1.0.x 的存档不通用。

## 玩法

- **四种流派**　吹命刀、下三滥、外家横练、贴身短打。同一个送卷人，四种打法。
- **构筑取舍**　收集招式与旧物，升级、舍牌，围绕自己的打法调整行囊。
- **三程行旅**　战斗、奇遇、黑市与歇脚交替推进，一路选择留下人情与旧事。
- **宣统三年**　路上的日子连着当时的时局，沿途有报纸与时局图。帮过谁、误过谁，记进人情簿。
- **追缉调防**　追缉处记下实际交锋，给后面的对手作准备。
- **十道缉令**　逐级挑战更难的行程，各流派分别解锁。

## 游戏画面

| 选门入城 | 驿站报录 |
| --- | --- |
| ![四门杀法与起手招式](docs/media/v2.0-school.png) | ![北城的联络人送来报录](docs/media/v2.1-post.png) |

| 舆图选路 | 末回交手 |
| --- | --- |
| ![首程舆图](docs/media/v2.0-map.png) | ![从账簿回看最后一回合](docs/media/v2.0-exchange.png) |

## 从源码运行

<details>
<summary>展开运行与检查命令</summary>

需要Node.js 20或更新版本、.NET 10 SDK、PowerShell 7及Python 3.11或更新版本。

```powershell
npm ci
npm run assets:setup
npm start
```

打开 `http://127.0.0.1:17658/rebuild/product.html`。检查命令为 `npm test`，详见[构建说明](docs/BUILDING.md)。

</details>

## 许可

原创程序代码采用[MIT](LICENSE)。规则库、美术、音乐、音效与字体的来源和许可见[素材与第三方声明](THIRD_PARTY_NOTICES.md)。
