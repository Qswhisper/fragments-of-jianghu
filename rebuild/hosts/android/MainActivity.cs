using Android.App;
using Android.Content;
using Android.Content.PM;
using Android.OS;
using Android.Provider;
using Android.Runtime;
using Android.Views;
using Android.Webkit;
using Android.Widget;
using Android.Window;
using KGame.Runtime;
using Java.Interop;
using System.Text;
using System.Text.Json;

namespace KGame.AndroidHost;

[Activity(Name = "com.kgame.jianghu.MainActivity", Label = "江湖残卷", MainLauncher = true, Exported = true,
    ScreenOrientation = ScreenOrientation.SensorLandscape, ConfigurationChanges = ConfigChanges.Orientation | ConfigChanges.ScreenSize | ConfigChanges.KeyboardHidden | ConfigChanges.SmallestScreenSize | ConfigChanges.ScreenLayout | ConfigChanges.UiMode)]
public sealed class MainActivity : Activity
{
    internal const string Host = "appassets.androidplatform.net";
    internal const string Origin = "https://" + Host;
    internal const string Entry = Origin + "/rebuild/product.html";
    WebView? web;
    IValueCallback? pendingFile;
    IOnBackInvokedCallback? backCallback;
    byte[]? pendingExport;
    const int SavePickerRequest = 4101;
    const int ExportPickerRequest = 4102;
    const int MaxImportBytes = 8 * 1024 * 1024;
    protected override void OnCreate(Bundle? state)
    {
        base.OnCreate(state);
        Window!.AddFlags(WindowManagerFlags.KeepScreenOn);
        Window.DecorView.SystemUiFlags = SystemUiFlags.Fullscreen | SystemUiFlags.HideNavigation | SystemUiFlags.ImmersiveSticky | SystemUiFlags.LayoutFullscreen | SystemUiFlags.LayoutHideNavigation | SystemUiFlags.LayoutStable;
        web = new WebView(this) { SoundEffectsEnabled = false };
        Window.DecorView.SoundEffectsEnabled = false;
        SetContentView(web);
#if DEBUG
        WebView.SetWebContentsDebuggingEnabled(true);
#endif
        var settings = web.Settings;
        settings.JavaScriptEnabled = true;
        settings.DomStorageEnabled = true;
        settings.AllowFileAccess = false;
        settings.AllowContentAccess = true;
        settings.MixedContentMode = MixedContentHandling.NeverAllow;
        // The game opens on its own local title screen. The web mixer applies
        // the saved volume before starting and suspends when the page is hidden.
        settings.MediaPlaybackRequiresUserGesture = false;
        settings.TextZoom = 100;
        web.AddJavascriptInterface(new RuleBridge(
            Path.Combine(FilesDir!.AbsolutePath, "reference-saves.json"),
            () => RunOnUiThread(() =>
            {
                if (pendingExport is not null) ExportNotice("正在导出行程，请稍后再退出。");
                else FinishAndRemoveTask();
            }),
            contents => RunOnUiThread(() => BeginSaveExport(contents))), "KGameNative");
        web.SetWebViewClient(new LocalAssets(this));
        web.SetWebChromeClient(new SaveFilePicker(this));
        web.LoadUrl(Entry);
        if (OperatingSystem.IsAndroidVersionAtLeast(33))
        {
            backCallback = new GameBackCallback(HandleGameBack);
            OnBackInvokedDispatcher?.RegisterOnBackInvokedCallback(IOnBackInvokedDispatcher.PriorityDefault, backCallback);
        }
    }
    internal bool ChooseSaveFile(IValueCallback? callback, WebChromeClient.FileChooserParams? parameters)
    {
        pendingFile?.OnReceiveValue(null);pendingFile = callback;
        try
        {
            var intent = parameters?.CreateIntent() ?? new Intent(Intent.ActionGetContent).SetType("application/json");
            intent!.AddCategory(Intent.CategoryOpenable);
            StartActivityForResult(intent, SavePickerRequest);
        }
        catch (ActivityNotFoundException) { pendingFile?.OnReceiveValue(null);pendingFile = null; }
        return true;
    }
    protected override void OnActivityResult(int requestCode, Result resultCode, Intent? data)
    {
        base.OnActivityResult(requestCode, resultCode, data);
        if (requestCode == ExportPickerRequest)
        {
            if (resultCode != Result.Ok) { pendingExport = null; return; }
            if (data?.Data is { Scheme: "content" } uri && pendingExport is { } contents)
                _ = WriteExport(() =>
                {
                    WriteDocument(uri, contents);
                    return "存档已导出。";
                });
            else
            {
                pendingExport = null;
                ExportNotice("无法写入存档，请重新导出。");
            }
            return;
        }
        if (requestCode != SavePickerRequest) return;
        var callback = pendingFile;pendingFile = null;
        var uris = WebChromeClient.FileChooserParams.ParseResult((int)resultCode, data);
        if (uris?.Any(uri => uri.Scheme != "content") == true) uris = null;
        using var selected = uris is null ? null : Java.Lang.Object.FromArray(uris);
        callback?.OnReceiveValue(selected);
    }
    void BeginSaveExport(string contents)
    {
        if (pendingFile is not null || pendingExport is not null || IsFinishing || IsDestroyed) return;
        if (string.IsNullOrEmpty(contents) || Encoding.UTF8.GetByteCount(contents) > MaxImportBytes)
        {
            ExportNotice("存档为空或超过可导入的大小，无法导出。");
            return;
        }
        var bytes = Encoding.UTF8.GetBytes(contents);
        pendingExport = bytes;
        if (OperatingSystem.IsAndroidVersionAtLeast(29))
        {
            BeginDownloadExport(bytes);
            return;
        }
        try
        {
            using var intent = new Intent(Intent.ActionCreateDocument);
            intent.AddCategory(Intent.CategoryOpenable);
            intent.SetType("application/json");
            intent.PutExtra(Intent.ExtraTitle, "江湖残卷-新行程.json");
            StartActivityForResult(intent, ExportPickerRequest);
        }
        catch (ActivityNotFoundException)
        {
            pendingExport = null;
            ExportNotice("找不到系统文件选择器，无法导出存档。");
        }
    }
    [System.Runtime.Versioning.SupportedOSPlatform("android29.0")]
    void BeginDownloadExport(byte[] contents) => _ = WriteExport(() => SaveToDownloads(contents));
    [System.Runtime.Versioning.SupportedOSPlatform("android29.0")]
    string SaveToDownloads(byte[] contents)
    {
        var resolver = ContentResolver!;
        using var file = new ContentValues();
        file.Put(MediaStore.IMediaColumns.DisplayName, "江湖残卷-行程-" + DateTime.Now.ToString("yyyyMMdd-HHmmss", System.Globalization.CultureInfo.InvariantCulture) + ".json");
        file.Put(MediaStore.IMediaColumns.MimeType, "application/json");
        file.Put(MediaStore.IMediaColumns.RelativePath, global::Android.OS.Environment.DirectoryDownloads + "/");
        file.Put(MediaStore.IMediaColumns.IsPending, 1);
        using var downloads = MediaStore.Downloads.GetContentUri(MediaStore.VolumeExternalPrimary);
        using var uri = resolver.Insert(downloads!, file) ?? throw new IOException();
        try
        {
            WriteDocument(uri, contents);
            using var published = new ContentValues();
            published.Put(MediaStore.IMediaColumns.IsPending, 0);
            if (resolver.Update(uri, published, null, null) != 1) throw new IOException();
        }
        catch (Exception ex) when (IsExportError(ex))
        {
            try { resolver.Delete(uri, null, null); }
            catch (Exception cleanup) when (IsExportError(cleanup))
            {
                global::Android.Util.Log.Warn("KGameExport", $"Incomplete export cleanup failed ({cleanup.GetType().Name}).");
            }
            throw;
        }
        return "存档已保存到「下载」。";
    }
    void WriteDocument(global::Android.Net.Uri uri, byte[] contents)
    {
        using var stream = ContentResolver!.OpenOutputStream(uri) ?? throw new IOException();
        stream.Write(contents);
    }
    static bool IsExportError(Exception error) => error is IOException or UnauthorizedAccessException or Java.Lang.Exception;
    async Task WriteExport(Func<string> save)
    {
        string message;
        try
        {
            message = await Task.Run(save);
        }
        catch (Exception ex) when (IsExportError(ex))
        {
            global::Android.Util.Log.Warn("KGameExport", $"Document write failed ({ex.GetType().Name}).");
            message = "无法写入存档，请重新导出。";
        }
        finally
        {
            pendingExport = null;
        }
        if (!IsDestroyed) ExportNotice(message);
    }
    void ExportNotice(string message) => Toast.MakeText(this, message, ToastLength.Long)?.Show();
    protected override void OnDestroy()
    {
        if (OperatingSystem.IsAndroidVersionAtLeast(33) && backCallback is { } registered)
            OnBackInvokedDispatcher?.UnregisterOnBackInvokedCallback(registered);
        pendingFile?.OnReceiveValue(null);pendingFile = null;
        pendingExport = null;
        web?.Destroy();web = null;
        base.OnDestroy();
    }
    protected override void OnPause()
    {
        if (pendingFile is null && pendingExport is null) web?.EvaluateJavascript("window.KGameHost?.onPause?.()", null);
        CookieManager.Instance?.Flush();
        base.OnPause();
    }
    void HandleGameBack() => web?.EvaluateJavascript("window.KGameHost?.onBack?.()", null);
    public override void OnBackPressed() => HandleGameBack();
}

[System.Runtime.Versioning.SupportedOSPlatform("android33.0")]
sealed class GameBackCallback(Action back) : Java.Lang.Object, IOnBackInvokedCallback
{
    public void OnBackInvoked() => back();
}

sealed class SaveFilePicker(MainActivity owner) : WebChromeClient
{
    public override bool OnShowFileChooser(WebView? webView, IValueCallback? filePathCallback, FileChooserParams? fileChooserParams) => owner.ChooseSaveFile(filePathCallback, fileChooserParams);
}

sealed class RuleBridge(string saveFile, Action exit, Action<string> exportSave) : Java.Lang.Object
{
    readonly RunApi api = new(global::SceneSamples.Create);
    readonly object saveGate = new();
    readonly NativeSaveStore store = new(saveFile);
    [JavascriptInterface, Export("exit")]
    public void Exit() => exit();
    [JavascriptInterface, Export("exportSave")]
    public void ExportSave(string contents) => exportSave(contents);
    [JavascriptInterface, Export("request")]
    public string Request(string method, string path, string body)
    {
        var reply = api.Handle(method, path, body);
        return JsonSerializer.Serialize(new { status = reply.Status, json = reply.Json });
    }
    [JavascriptInterface, Export("storageLoad")]
    public string StorageLoad()
    {
        lock (saveGate)
        {
            try { return store.Load(); }
            catch (Exception ex) { return JsonSerializer.Serialize(new { ok = false, error = ex.Message }); }
        }
    }
    [JavascriptInterface, Export("storageWrite")]
    public string StorageWrite(string key, string? value)
    {
        lock (saveGate)
        {
            try
            {
                return store.Write(key, value);
            }
            catch (Exception ex) { return JsonSerializer.Serialize(new { ok = false, error = ex.Message }); }
        }
    }
}

sealed class LocalAssets(Activity activity) : WebViewClient
{
    // Optional local layout measurement. No remote WebView debugging or game data.
    public override void OnPageFinished(WebView? view, string? url)
    {
        base.OnPageFinished(view, url);
        if (view == null || url != MainActivity.Entry ||
            !global::Android.Util.Log.IsLoggable("KGameViewport", global::Android.Util.LogPriority.Debug)) return;
        view.EvaluateJavascript("""
            (() => {
              const box = document.getElementById('game-canvas')?.getBoundingClientRect();
              const v = window.visualViewport;
              return [innerWidth, innerHeight, v?.width, v?.height, box?.width, box?.height];
            })()
            """, new ViewportSize());
    }

    sealed class ViewportSize : Java.Lang.Object, IValueCallback
    {
        public void OnReceiveValue(Java.Lang.Object? value)
        {
            var sizes = value?.ToString();
            if (sizes != null && sizes.Length < 128 && System.Text.RegularExpressions.Regex.IsMatch(sizes, @"^\[[0-9., ]+\]$"))
                global::Android.Util.Log.Debug("KGameViewport", sizes);
        }
    }

    public override bool ShouldOverrideUrlLoading(WebView? view, IWebResourceRequest? request)
    {
        var uri=request?.Url;
        return request?.Method!="GET" || uri?.Scheme!="https" || uri.Authority!=MainActivity.Host || uri.Path!="/rebuild/product.html";
    }
    public override WebResourceResponse? ShouldInterceptRequest(WebView? view, IWebResourceRequest? request)
    {
        var uri = request?.Url;
        var path = uri?.Path?.TrimStart('/') ?? "";
        if (request?.Method != "GET" || uri?.Scheme != "https" || uri.Authority != MainActivity.Host || path.Contains("..") || path.Contains('\\') || path.Contains(':')) return Error(403, "Forbidden");
        try
        {
            var mime = Path.GetExtension(path).ToLowerInvariant() switch
            {
                ".js" => "application/javascript", ".css" => "text/css", ".html" => "text/html", ".json" => "application/json", ".svg" => "image/svg+xml",
                ".png" => "image/png", ".webp" => "image/webp", ".jpg" or ".jpeg" => "image/jpeg", ".woff2" => "font/woff2", ".ttf" => "font/ttf",
                ".ogg" => "audio/ogg", ".mp3" => "audio/mpeg", ".wav" => "audio/wav", _ => "application/octet-stream"
            };
            return new WebResourceResponse(mime, "UTF-8", 200, "OK", new Dictionary<string, string> { ["Cache-Control"] = "no-store", ["X-Content-Type-Options"] = "nosniff" }, activity.Assets!.Open("game/" + path));
        }
        catch (Java.IO.IOException) { return Error(404, "Not Found"); }
    }
    static WebResourceResponse Error(int status, string reason) => new("text/plain", "UTF-8", status, reason, new Dictionary<string, string>(), new MemoryStream(Encoding.UTF8.GetBytes(reason)));
}
