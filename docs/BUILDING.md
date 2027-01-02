# 构建与运行

要直接游玩，请[下载游戏](https://github.com/Qswhisper/southbound-1911/releases/latest)。以下步骤用于从公开源码运行《江湖残卷》（*Southbound, 1911*）。

## 开发环境

- Node.js 20 或更新版本
- Python 3.11 或更新版本
- .NET 10 SDK
- PowerShell 7（Windows 启动脚本）

构建 Android 版还需要 .NET Android workload、Android SDK 和 JDK。

## 从源码运行

在仓库根目录执行以下命令。

```powershell
npm ci
npm run assets:setup
npm start
```

打开 [本地游戏](http://127.0.0.1:17658/rebuild/product.html)。可用画面区域至少为 1600 × 900 逻辑像素。启动脚本会编译并运行本地规则服务，直接打开 HTML 文件无法启动游戏。

源码不含全部运行资源。第二条命令会从 [2.2.0 正式版](https://github.com/Qswhisper/southbound-1911/releases/tag/v2.2.0) 下载约 2 GB 的 Android 安装包，按 [资源清单](../runtime-assets.json) 校验并提取所需文件。此步骤无需安装 Android 应用。

已有同版 APK 时，可用下面的命令替代第二步。

```powershell
python scripts/setup-assets.py --archive "Southbound1911-2.2.0-Android.apk"
```

只检查资源可运行 `python scripts/setup-assets.py --verify-only`。已有文件与清单不符时，脚本会停止并保留原文件。

## 检查

- `npm test` 检查见闻录存储、游戏规则及界面。浏览器检查使用已安装的 Chrome，采用独立资料目录并静音运行。结果写入 `output/verification/`。
- `npm run test:windows` 检查 Windows 离线文件读取和音频分段请求。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `rebuild/engine` | 本地 HTTP 服务 |
| `rebuild/runtime` | 合法动作、存档回放与规则视图 |
| `rebuild/hosts/pc` | Windows 版 Electron 宿主，入口为 `main.cjs` |
| `rebuild/hosts/android` | Android 版 .NET 与 WebView 宿主 |
| `vendor/sts2-emulator/src` | 两端共用的 C# 规则库与测试工程 |

规则库的来源与版本见[上游清单](../vendor/sts2-emulator/upstream-manifest.json)。Windows 离线协议位于 `desktop/app/game-protocol.cjs`。`desktop/` 中保留的旧客户端包信息不代表当前游戏版本。

打包前须核对两端的运行资源、规则程序集和版本信息。Android 版从 2.1.0 起更换了签名，无法直接覆盖旧签名版本。请在独立环境中验证安装与升级。
