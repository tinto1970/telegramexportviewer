// Telegram Export Viewer - tiny local HTTP server (localhost only).
// Compatible with C# 5 (Windows PowerShell 5.1) and .NET 6+ (PowerShell 7).
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

public static class TgViewerServer
{
    static HttpListener listener;
    static string appDir;
    static string root;
    static string configFile;
    static readonly object rootLock = new object();
    public static DateTime LastPing = DateTime.MinValue;

    public static string Root { get { lock (rootLock) { return root; } } }

    public static void Start(string app, string rootDir, string cfg, int port)
    {
        appDir = Path.GetFullPath(app);
        root = rootDir;
        configFile = cfg;
        listener = new HttpListener();
        listener.Prefixes.Add("http://localhost:" + port + "/");
        listener.Start();
        Task.Run(new Func<Task>(Loop));
    }

    public static void Stop()
    {
        try { listener.Stop(); listener.Close(); } catch { }
    }

    static async Task Loop()
    {
        while (listener != null && listener.IsListening)
        {
            HttpListenerContext ctx;
            try { ctx = await listener.GetContextAsync(); }
            catch { break; }
            HttpListenerContext c = ctx;
            System.Threading.ThreadPool.QueueUserWorkItem(delegate { Handle(c); });
        }
    }

    static void Handle(HttpListenerContext ctx)
    {
        HttpListenerResponse res = ctx.Response;
        try
        {
            string path = ctx.Request.Url.AbsolutePath;
            if (path.StartsWith("/api/")) Api(ctx, path);
            else if (path.StartsWith("/media/")) Media(ctx, path);
            else
            {
                string rel = Uri.UnescapeDataString(path).TrimStart('/');
                if (rel == "") rel = "index.html";
                string file = Path.GetFullPath(Path.Combine(appDir, rel));
                if (!file.StartsWith(appDir + Path.DirectorySeparatorChar)) { res.StatusCode = 403; return; }
                res.AddHeader("Cache-Control", "no-cache");
                ServeFile(ctx, file);
            }
        }
        catch (Exception ex)
        {
            try { res.StatusCode = 500; WriteText(res, ex.Message, "text/plain; charset=utf-8"); } catch { }
        }
        finally
        {
            try { res.Close(); } catch { }
        }
    }

    // ---------------------------------------------------------------- API
    static void Api(HttpListenerContext ctx, string path)
    {
        HttpListenerRequest req = ctx.Request;
        HttpListenerResponse res = ctx.Response;
        res.AddHeader("Cache-Control", "no-store");
        if (path == "/api/ping")
        {
            LastPing = DateTime.UtcNow;
            WriteText(res, "{\"ok\":true,\"app\":\"tgviewer\"}", "application/json");
        }
        else if (path == "/api/exports")
        {
            WriteText(res, ExportsJson(), "application/json; charset=utf-8");
        }
        else if (path == "/api/root" && req.HttpMethod == "POST")
        {
            string body;
            using (StreamReader sr = new StreamReader(req.InputStream, Encoding.UTF8)) body = sr.ReadToEnd().Trim().Trim('"');
            if (body.Length == 0 || !Directory.Exists(body))
            {
                res.StatusCode = 400;
                WriteText(res, "{\"error\":\"Folder not found\"}", "application/json; charset=utf-8");
                return;
            }
            lock (rootLock) { root = Path.GetFullPath(body); }
            try { File.WriteAllText(configFile, root, Encoding.UTF8); } catch { }
            WriteText(res, ExportsJson(), "application/json; charset=utf-8");
        }
        else if (path.StartsWith("/api/data/"))
        {
            string dir = ResolveExport(path.Substring("/api/data/".Length));
            if (dir == null) { res.StatusCode = 404; return; }
            ServeFile(ctx, Path.Combine(dir, "result.json"));
        }
        else if (path == "/api/reveal" && req.HttpMethod == "POST")
        {
            // opens Windows Explorer with the file selected
            string body;
            using (StreamReader sr = new StreamReader(req.InputStream, Encoding.UTF8)) body = sr.ReadToEnd();
            int sep = body.IndexOf('|');
            string dir = sep > 0 ? ResolveExport(body.Substring(0, sep)) : null;
            if (dir == null) { res.StatusCode = 404; return; }
            string file = Path.GetFullPath(Path.Combine(dir, body.Substring(sep + 1).Replace('/', Path.DirectorySeparatorChar)));
            if (!file.StartsWith(dir + Path.DirectorySeparatorChar) || !File.Exists(file)) { res.StatusCode = 404; return; }
            System.Diagnostics.Process.Start("explorer.exe", "/select,\"" + file + "\"");
            WriteText(res, "{\"ok\":true}", "application/json");
        }
        else res.StatusCode = 404;
    }

    static void Media(HttpListenerContext ctx, string path)
    {
        string rest = path.Substring("/media/".Length);
        int slash = rest.IndexOf('/');
        if (slash < 0) { ctx.Response.StatusCode = 404; return; }
        string dir = ResolveExport(rest.Substring(0, slash));
        if (dir == null) { ctx.Response.StatusCode = 404; return; }
        string rel = Uri.UnescapeDataString(rest.Substring(slash + 1)).Replace('/', Path.DirectorySeparatorChar);
        string file = Path.GetFullPath(Path.Combine(dir, rel));
        if (!file.StartsWith(dir + Path.DirectorySeparatorChar)) { ctx.Response.StatusCode = 403; return; }
        ctx.Response.AddHeader("Cache-Control", "max-age=86400");
        ServeFile(ctx, file);
    }

    // ---------------------------------------------------------------- exports
    static string ExportsJson()
    {
        string r = Root;
        StringBuilder sb = new StringBuilder();
        sb.Append("{\"root\":").Append(J(r)).Append(",\"rootExists\":").Append(Directory.Exists(r) ? "true" : "false").Append(",\"exports\":[");
        List<string> dirs = new List<string>();
        if (Directory.Exists(r)) Scan(Path.GetFullPath(r), 4, dirs);
        bool first = true;
        foreach (string d in dirs)
        {
            FileInfo fi = new FileInfo(Path.Combine(d, "result.json"));
            string relPath = d.Length > r.Length ? d.Substring(r.Length).TrimStart('\\', '/') : Path.GetFileName(d);
            string top = relPath.Split('\\', '/')[0];
            if (top == "") top = Path.GetFileName(d);
            MatchCollection mc = Regex.Matches(relPath.Length > 0 ? relPath : d, @"(\d{4})-(\d{2})-(\d{2})");
            string date = mc.Count > 0 ? mc[mc.Count - 1].Value : fi.LastWriteTime.ToString("yyyy-MM-dd");
            if (!first) sb.Append(',');
            first = false;
            sb.Append("{\"id\":").Append(J(B64(d)))
              .Append(",\"name\":").Append(J(top))
              .Append(",\"date\":").Append(J(date))
              .Append(",\"path\":").Append(J(d))
              .Append(",\"size\":").Append(fi.Length)
              .Append(",\"mtime\":").Append(J(fi.LastWriteTime.ToString("yyyy-MM-ddTHH:mm:ss")))
              .Append('}');
        }
        sb.Append("]}");
        return sb.ToString();
    }

    static void Scan(string dir, int depth, List<string> acc)
    {
        try
        {
            if (File.Exists(Path.Combine(dir, "result.json"))) { acc.Add(dir.TrimEnd('\\', '/')); return; }
            if (depth <= 0) return;
            string[] subs = Directory.GetDirectories(dir);
            Array.Sort(subs, StringComparer.OrdinalIgnoreCase);
            foreach (string s in subs) Scan(s, depth - 1, acc);
        }
        catch { }
    }

    static string ResolveExport(string id)
    {
        string dir;
        try { dir = Path.GetFullPath(UnB64(id)).TrimEnd('\\', '/'); }
        catch { return null; }
        string r = Path.GetFullPath(Root).TrimEnd('\\', '/');
        if (!dir.StartsWith(r, StringComparison.OrdinalIgnoreCase)) return null;
        if (!File.Exists(Path.Combine(dir, "result.json"))) return null;
        return dir;
    }

    // ---------------------------------------------------------------- helpers
    static void ServeFile(HttpListenerContext ctx, string file)
    {
        HttpListenerRequest req = ctx.Request;
        HttpListenerResponse res = ctx.Response;
        if (!File.Exists(file)) { res.StatusCode = 404; return; }
        long len = new FileInfo(file).Length;
        res.ContentType = Mime(file);
        res.AddHeader("Accept-Ranges", "bytes");
        long start = 0, end = len - 1;
        string range = req.Headers["Range"];
        if (!string.IsNullOrEmpty(range) && range.StartsWith("bytes=") && len > 0)
        {
            string[] p = range.Substring(6).Split(',')[0].Split('-');
            long a, b;
            if (p[0].Trim() == "" && p.Length > 1 && long.TryParse(p[1], out b)) start = Math.Max(0, len - b);
            else if (long.TryParse(p[0], out a))
            {
                start = a;
                if (p.Length > 1 && long.TryParse(p[1], out b)) end = Math.Min(b, len - 1);
            }
            if (start >= len || start > end)
            {
                res.StatusCode = 416;
                res.AddHeader("Content-Range", "bytes */" + len);
                return;
            }
            res.StatusCode = 206;
            res.AddHeader("Content-Range", "bytes " + start + "-" + end + "/" + len);
        }
        long count = len == 0 ? 0 : end - start + 1;
        res.ContentLength64 = count;
        if (req.HttpMethod == "HEAD" || count == 0) return;
        using (FileStream fs = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 65536))
        {
            fs.Seek(start, SeekOrigin.Begin);
            byte[] buf = new byte[65536];
            long remaining = count;
            while (remaining > 0)
            {
                int n = fs.Read(buf, 0, (int)Math.Min(buf.Length, remaining));
                if (n <= 0) break;
                res.OutputStream.Write(buf, 0, n);
                remaining -= n;
            }
        }
    }

    static void WriteText(HttpListenerResponse res, string text, string type)
    {
        byte[] b = Encoding.UTF8.GetBytes(text);
        res.ContentType = type;
        res.ContentLength64 = b.Length;
        res.OutputStream.Write(b, 0, b.Length);
    }

    static string Mime(string f)
    {
        switch (Path.GetExtension(f).ToLowerInvariant())
        {
            case ".html": return "text/html; charset=utf-8";
            case ".js": return "text/javascript; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".json": return "application/json; charset=utf-8";
            case ".svg": return "image/svg+xml";
            case ".jpg": case ".jpeg": return "image/jpeg";
            case ".png": return "image/png";
            case ".gif": return "image/gif";
            case ".webp": return "image/webp";
            case ".webm": return "video/webm";
            case ".mp4": case ".m4v": return "video/mp4";
            case ".mov": return "video/mp4"; // browsers play h264 .mov files as mp4
            case ".ogg": case ".oga": case ".opus": return "audio/ogg";
            case ".mp3": return "audio/mpeg";
            case ".m4a": return "audio/mp4";
            case ".wav": return "audio/wav";
            case ".pdf": return "application/pdf";
            case ".txt": return "text/plain; charset=utf-8";
            case ".ico": return "image/x-icon";
            default: return "application/octet-stream";
        }
    }

    static string B64(string s)
    {
        return Convert.ToBase64String(Encoding.UTF8.GetBytes(s)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    static string UnB64(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        while (s.Length % 4 != 0) s += "=";
        return Encoding.UTF8.GetString(Convert.FromBase64String(s));
    }

    static string J(string s)
    {
        if (s == null) return "null";
        StringBuilder sb = new StringBuilder("\"");
        foreach (char c in s)
        {
            if (c == '"') sb.Append("\\\"");
            else if (c == '\\') sb.Append("\\\\");
            else if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4"));
            else sb.Append(c);
        }
        return sb.Append('"').ToString();
    }
}
