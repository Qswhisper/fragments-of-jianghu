# 构建与运行

## 依赖

- Node.js 20 或更新版本，用 `npm ci` 安装锁定的依赖。
- .NET 10 SDK。
- Windows 源码启动脚本使用 PowerShell 7。
- Android 构建另需对应的 .NET Android workload、Android SDK 与 JDK。

## 源码预览

先运行 `npm ci` 和 `npm run assets:setup`。游戏可用区域至少为 1600 × 900 逻辑像素。

`npm start` 编译并启动 `rebuild/engine`，随后访问 `http://127.0.0.1:17658/rebuild/product.html`。资源通过本地 HTTP 读取，直接打开 HTML 文件不能代替此流程。

若端口已有预览服务，启动器会检查入口并复用可用服务，发现不匹配时会报告，不会自动终止其他服务。

## 运行资源

运行时使用 `assets/` 的图像、字体、音频，以及 `systems/music-library.js` 等资源模块。它们必须与当前源码匹配，只有代码不能完整运行游戏。

从源码仓库下载后，先安装 Python 3.11 或更新版本，再运行 `npm run assets:setup`，按固定哈希下载并恢复 2.1.0 的配套运行资源。已有本版正式APK时可用 `python scripts/setup-assets.py --archive <APK路径>`，检查现有资源用 `python scripts/setup-assets.py --verify-only`。已有文件若不匹配会报告错误，不会覆盖。

请使用 2.1.0 的资源清单和配套 APK。配套资源从本版正式APK中恢复，无需另下载独立资源包，单项素材仍遵守各自许可。

## 检查

`npm run test:windows` 检查离线文件读取和音频分段请求。`npm test` 先查见闻录的存储，再顺序执行 11 组检查。规则宿主编译到独立验证目录，浏览器检查使用系统 Chrome、隔离资料和静音后台模式，输出位于 `output/verification/`。

共享规则库位于 `vendor/sts2-emulator/src/Sts2Emulator`，其测试项目位于同级 `Sts2Emulator.Tests`。项目来源及固定版本见 `vendor/sts2-emulator/upstream-manifest.json`。

## 双端宿主

- Windows：`rebuild/hosts/pc` 是 Electron 宿主，启动 `rebuild/engine` 的规则服务。
- Android：`rebuild/hosts/android` 是 .NET／WebView 宿主，在进程内使用同一规则库。
- `rebuild/runtime` 提供合法动作、保存重放与规则视图。

打包时需明确完整运行资源清单，核对 Windows 与 Android 的资源字节及规则程序集一致，再核对版本身份和 Android 签名。2.1.0 换用新证书，不能覆盖安装旧签名版本。在独立测试环境验证新装和同签名升级，请保留个人设备上的应用和存档。

本版 Windows 宿主入口为 `rebuild/hosts/pc/main.cjs`，离线协议在 `desktop/app/game-protocol.cjs`。`desktop/` 目录下旧版客户端的包信息不代表当前游戏版本。
