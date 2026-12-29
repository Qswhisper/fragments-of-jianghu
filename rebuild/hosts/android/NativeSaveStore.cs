using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace KGame.AndroidHost;

sealed class NativeSaveStore(string file)
{
    const int MaxValue = 8 * 1024 * 1024, MaxFile = 64 * 1024 * 1024;
    Dictionary<string, string>? values;
    bool loaded;
    string? recovery;
    static bool ValidKey(string key) => System.Text.RegularExpressions.Regex.IsMatch(key, "^kgame-reference-(?:v1|sample-v2-[a-z-]+)(?:-[a-z-]+)?$");
    void Read()
    {
        if (loaded) return;
        bool partial = false;
        // File.Exists also returns false on permission and I/O errors. Read
        // those as faults so a retry can still recover the original file.
        try
        {
            using var stream = File.OpenRead(file);
            if (stream.Length > MaxFile) throw new InvalidDataException("Save file too large");
            using var reader = new StreamReader(stream, Encoding.UTF8);
            using var doc = JsonDocument.Parse(reader.ReadToEnd());
            if (doc.RootElement.ValueKind != JsonValueKind.Object) throw new InvalidDataException("Invalid save dictionary");
            values = new();
            foreach (var field in doc.RootElement.EnumerateObject())
            {
                if (ValidKey(field.Name) && field.Value.ValueKind == JsonValueKind.String &&
                    field.Value.GetString() is { Length: <= MaxValue } text) values[field.Name] = text;
                else partial = true;
            }
            if (partial && values.Count == 0) throw new InvalidDataException("Invalid save dictionary");
        }
        catch (FileNotFoundException) { values = null; }
        catch (Exception ex) when (ex is JsonException or InvalidDataException)
        {
            File.Move(file, file + ".invalid-" + Guid.NewGuid().ToString("N"));
            values = null;
            recovery = "保存文件无法读取，已另存留查。可以开始新行程。";
        }
        if (partial && values is not null)
        {
            File.Copy(file, file + ".invalid-" + Guid.NewGuid().ToString("N"));
            Persist(values);
            recovery = "部分记录无法读取，原件已另存。其余记录仍可使用。";
        }
        loaded = true;
    }
    public string Load()
    {
        Read();Trace("load", "kgame-reference-v1", values?.GetValueOrDefault("kgame-reference-v1"));
        return JsonSerializer.Serialize(new { ok = true, values, recovery });
    }
    public string Write(string key, string? value)
    {
        if (!ValidKey(key) || value?.Length > MaxValue) throw new ArgumentException("Invalid save");
        Read();
        var next = values is null ? new Dictionary<string, string>() : new Dictionary<string, string>(values);
        if (value is null) next.Remove(key); else next[key] = value;
        Persist(next);
        values = next;
        Trace("commit", key, value);
        return "{\"ok\":true}";
    }
    void Persist(Dictionary<string, string> next)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(next);
        if (bytes.Length > MaxFile) throw new InvalidDataException("Save file too large");
        using (var stream = new FileStream(file + ".next", FileMode.Create, FileAccess.Write, FileShare.None)) { stream.Write(bytes); stream.Flush(true); }
        File.Move(file + ".next", file, true);
    }
    // Opt-in native storage diagnostics for isolated upgrade verification. No save
    // contents or seeds are logged, and the shipping WebView has no debug socket.
    static void Trace(string kind, string key, string? value)
    {
        if (!global::Android.Util.Log.IsLoggable("KGameSave", global::Android.Util.LogPriority.Debug)) return;
        try
        {
            using var doc = JsonDocument.Parse(value ?? "null");
            using var output = new MemoryStream();
            using (var writer = new Utf8JsonWriter(output)) Canonical(writer, doc.RootElement);
            var root = doc.RootElement;
            object? Field(string name) => root.ValueKind == JsonValueKind.Object && root.TryGetProperty(name, out var v) ? v.Clone() : null;
            var count = root.ValueKind == JsonValueKind.Object && root.TryGetProperty("actions", out var a) && a.ValueKind == JsonValueKind.Array ? a.GetArrayLength() : 0;
            global::Android.Util.Log.Debug("KGameSave", JsonSerializer.Serialize(new { @event = kind, key, sha256 = Convert.ToHexString(SHA256.HashData(output.ToArray())).ToLowerInvariant(), schema = Field("schema"), rules = Field("rules"), character = Field("character"), actions = count }));
        }
        catch (JsonException) { global::Android.Util.Log.Debug("KGameSave", JsonSerializer.Serialize(new { @event = kind, key, invalidValue = true })); }
    }
    static void Canonical(Utf8JsonWriter writer, JsonElement value)
    {
        if (value.ValueKind == JsonValueKind.Object)
        {
            writer.WriteStartObject();
            foreach (var p in value.EnumerateObject().Where(p => p.Name != "updatedAt").OrderBy(p => p.Name, StringComparer.Ordinal)) { writer.WritePropertyName(p.Name); Canonical(writer, p.Value); }
            writer.WriteEndObject();
        }
        else if (value.ValueKind == JsonValueKind.Array) { writer.WriteStartArray();foreach (var v in value.EnumerateArray()) Canonical(writer, v);writer.WriteEndArray(); }
        else value.WriteTo(writer);
    }
}
