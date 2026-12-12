<div align="center">

# 江湖残卷

**Fragments of Jianghu**

晚清武侠 · 单人卡牌构筑 · 离线游玩

[下载已发布版本](https://github.com/Qswhisper/fragments-of-jianghu/releases/latest) · [更新记录](docs/CHANGELOG.md) · [问题反馈](https://github.com/Qswhisper/fragments-of-jianghu/issues)

</div>

![渡口遇敌](docs/media/v1.8-battle.png)

你带着一份残卷，穿过三程险路。挑选招式与旧物，在追兵、旧识和人情之间，走完这趟送卷路。

本作基于《杀戮尖塔 2》的玩法进行开发。

## 版本与安装

当前版本 **1.8.0**。下载完整游戏包即可游玩。

| 平台 | 安装方式 |
| --- | --- |
| [Windows 64位](https://github.com/Qswhisper/fragments-of-jianghu/releases/download/v1.8.0/Jianghu-1.8.0-Windows.exe) | 运行下载包解压，打开文件夹中的“江湖残卷.exe” |
| [Android 8及以上](https://github.com/Qswhisper/fragments-of-jianghu/releases/download/v1.8.0/Jianghu-1.8.0-Android.apk) | 下载APK，安装后横屏游玩 |

两个包各约2 GB，Windows版解压后约2.5 GB，请先留出空间。游戏可离线运行，进度保存在本机。

从1.5.0升级，直接装新版，进度与设置都还在。1.0.x的存档不通用；安卓若无法覆盖安装，需先卸载旧版，卸载会清除旧进度。

## 玩法

- **四种流派**：吹命刀、下三滥、外家横练、贴身短打。同一个送卷人，四种打法。
- **构筑取舍**：收集招式与旧物，升级、舍牌，围绕自己的打法调整行囊。
- **三程行旅**：战斗、奇遇、黑市与歇脚交替推进，一路选择留下人情与旧事。
- **宣统三年**：路上的日子连着当时的时局，沿途有报纸与时局图；帮过谁、误过谁，记进人情簿。
- **追缉调防**：追缉处记下实际交锋，给后面的对手作准备。
- **十道缉令**：逐级挑战更难的行程，各流派分别解锁。

## 游戏画面

| 城根交卷 | 图上藏银 |
| --- | --- |
| ![老陈交出密约原件](docs/media/v1.8-story.png) | ![地图上盖着藏字印](docs/media/v1.8-map.png) |

| 暗巷黑市 | 乱葬岗秘图 |
| --- | --- |
| ![黑市陈列](docs/media/v1.8-shop.png) | ![路上的奇遇](docs/media/v1.8-event.png) |

## 从源码运行

<details>
<summary>展开运行与检查命令</summary>

需要Node.js 20或更新版本、.NET 10 SDK、PowerShell 7及Python 3.11或更新版本。

```powershell
npm ci
npm run assets:setup
npm start
```

打开 `http://127.0.0.1:17658/rebuild/product.html`。检查命令为 `npm test`；详见[构建说明](docs/BUILDING.md)。

</details>

## 许可

原创程序代码采用[MIT](LICENSE)。规则库、美术、音乐、音效与字体的来源和许可见[素材与第三方声明](THIRD_PARTY_NOTICES.md)。
