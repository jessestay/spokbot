// WorfApp.cs - the Worf native desktop app (US-DS-30).
//
// A real Windows desktop application (WinForms, .NET Framework,
// compiled with the in-box csc.exe by app\build-worf-app.ps1) that
// configures and runs Worf without a browser. The web GUI (US-DS-21)
// remains available beside it.
//
// The app is a front-end, not a second Worf. It talks to Worf's
// existing localhost stack under the owner token: the steward service
// (127.0.0.1:23911) for health, and the management backend the web GUI
// serves (127.0.0.1:23912) for everything else - the backend whose
// operations already route every write through the vault's own
// scripts, the governed class helper, the registry rebuild, the
// service restart, and the presence proof. The app implements no
// vault logic, reads no vault file, and edits no state file.
//
// Rails (US-DS-30, non-negotiable):
//   * The owner token arrives in this process's environment from the
//     launcher (src\worf-app-open.ps1), which decrypted it from Worf's
//     existing token store. It is held in memory only: never written
//     to disk, never logged, never displayed.
//   * No feature of this app returns or displays a stored password
//     value. There is deliberately NO reveal path here (the web GUI's
//     audited reveal stays the web GUI's alone). Entries are metadata
//     and masked placeholders; value fields exist only for typing a
//     new value in.
//   * A generated one-time code (US-DS-22) is the one display
//     exception, at the owner's own machine: shown in this window
//     only, never written to the app log, the audit log, or any file.
//     TOTP seeds are never displayed, anywhere, ever.
//   * The app log (logs\app.log) records timestamp, action, key name,
//     and receipt only (US-DS-28 log purity). Callers of AppLog.Write
//     must never pass a value, a code, or the token.
//   * Loopback HTTP always sets Proxy = null: proxy auto-detection
//     stalls 127.0.0.1 calls on this machine (root-caused Dec 8, 2026
//     in the web GUI) - the lesson is carried here on purpose.

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Worf - Data Steward")]
[assembly: AssemblyProduct("Worf")]
[assembly: AssemblyCompany("Stay N Alive")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace WorfApp
{
    // ------------------------------------------------------------ config

    static class Cfg
    {
        public static string Root
        {
            get
            {
                string r = Environment.GetEnvironmentVariable("WORF_ROOT");
                if (String.IsNullOrEmpty(r))
                    r = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "data-steward");
                return r;
            }
        }

        public static string BinDir { get { return Path.Combine(Root, "bin"); } }
        public static string LogPath { get { return Path.Combine(Root, "logs", "app.log"); } }
        public static string Token { get { return Environment.GetEnvironmentVariable("WORF_OWNER_TOKEN"); } }
        public static bool HasToken { get { return !String.IsNullOrEmpty(Token); } }
    }

    // ------------------------------------------------------------ app log

    static class AppLog
    {
        static readonly object Gate = new object();

        public static void Write(string message)
        {
            // Metadata only - see the rails in the file header. Nothing
            // in this app ever passes a value, a code, or the token.
            try
            {
                lock (Gate)
                {
                    string dir = Path.GetDirectoryName(Cfg.LogPath);
                    if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                    string line = DateTime.UtcNow.ToString("o") + " app " + message + "\r\n";
                    File.AppendAllText(Cfg.LogPath, line, Encoding.UTF8);
                }
            }
            catch { /* logging must never take the app down */ }
        }
    }

    // ------------------------------------------------------------ JSON helpers

    static class J
    {
        static readonly JavaScriptSerializer Ser = new JavaScriptSerializer();

        public static Dictionary<string, object> Parse(string text)
        {
            if (String.IsNullOrEmpty(text)) return null;
            try { return Ser.Deserialize<Dictionary<string, object>>(text); }
            catch { return null; }
        }

        public static string Stringify(object obj) { return Ser.Serialize(obj); }

        public static string Str(Dictionary<string, object> d, string key)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return null;
            return Convert.ToString(d[key]);
        }

        public static bool Bool(Dictionary<string, object> d, string key)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return false;
            try { return Convert.ToBoolean(d[key]); } catch { return false; }
        }

        public static int Int(Dictionary<string, object> d, string key)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return 0;
            try { return Convert.ToInt32(d[key]); } catch { return 0; }
        }

        public static Dictionary<string, object> Obj(Dictionary<string, object> d, string key)
        {
            if (d == null || !d.ContainsKey(key)) return null;
            return d[key] as Dictionary<string, object>;
        }

        public static List<Dictionary<string, object>> Arr(Dictionary<string, object> d, string key)
        {
            var list = new List<Dictionary<string, object>>();
            if (d == null || !d.ContainsKey(key) || d[key] == null) return list;
            var arr = d[key] as object[];
            if (arr == null)
            {
                var al = d[key] as ArrayList;
                if (al != null) { foreach (object o in al) { var m = o as Dictionary<string, object>; if (m != null) list.Add(m); } }
                return list;
            }
            foreach (object o in arr) { var m = o as Dictionary<string, object>; if (m != null) list.Add(m); }
            return list;
        }
    }

    // ------------------------------------------------------------ Worf client

    class WorfClient
    {
        public const string ServiceBase = "http://127.0.0.1:23911";
        public const string BackendBase = "http://127.0.0.1:23912";

        string Raw(string method, string url, string bodyJson, int timeoutMs)
        {
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = method;
            req.Proxy = null; // Dec 8, 2026 lesson: never auto-detect a proxy for loopback.
            req.Timeout = timeoutMs;
            req.ReadWriteTimeout = timeoutMs;
            if (Cfg.HasToken) req.Headers["X-Worf-Token"] = Cfg.Token;
            if (bodyJson != null)
            {
                byte[] bytes = Encoding.UTF8.GetBytes(bodyJson);
                req.ContentType = "application/json";
                req.ContentLength = bytes.Length;
                using (var s = req.GetRequestStream()) { s.Write(bytes, 0, bytes.Length); }
            }
            try
            {
                using (var resp = (HttpWebResponse)req.GetResponse())
                using (var sr = new StreamReader(resp.GetResponseStream()))
                    return sr.ReadToEnd();
            }
            catch (WebException ex)
            {
                if (ex.Response == null) return null;
                using (var sr = new StreamReader(ex.Response.GetResponseStream()))
                    return sr.ReadToEnd();
            }
        }

        Dictionary<string, object> Call(string method, string url, Dictionary<string, object> body, int timeoutMs)
        {
            string raw = Raw(method, url, body == null ? null : J.Stringify(body), timeoutMs);
            return J.Parse(raw);
        }

        public Dictionary<string, object> Health()
        {
            return Call("GET", ServiceBase + "/health", null, 10000);
        }

        public Dictionary<string, object> Status()
        {
            return Call("GET", BackendBase + "/api/status", null, 30000);
        }

        public Dictionary<string, object> Entries()
        {
            return Call("GET", BackendBase + "/api/entries", null, 60000);
        }

        public Dictionary<string, object> AddEntry(string key, string cls, string value, string name, string account, string location)
        {
            var body = new Dictionary<string, object> {
                { "key", key }, { "class", cls }, { "value", value },
                { "name", name ?? "" }, { "account", account ?? "" }, { "location", location ?? "" } };
            return Call("POST", BackendBase + "/api/entries", body, 240000);
        }

        public Dictionary<string, object> EditValue(string key, string value)
        {
            var body = new Dictionary<string, object> { { "key", key }, { "value", value } };
            return Call("POST", BackendBase + "/api/entries/edit-value", body, 120000);
        }

        public Dictionary<string, object> EditMeta(string key, string cls, string name, string account, string location)
        {
            var body = new Dictionary<string, object> {
                { "key", key }, { "class", cls ?? "" },
                { "name", name ?? "" }, { "account", account ?? "" }, { "location", location ?? "" } };
            return Call("POST", BackendBase + "/api/entries/edit-meta", body, 240000);
        }

        public Dictionary<string, object> DeleteEntry(string key)
        {
            var body = new Dictionary<string, object> { { "key", key }, { "confirm", true } };
            return Call("POST", BackendBase + "/api/entries/delete", body, 240000);
        }

        public Dictionary<string, object> TotpCode(string key)
        {
            var body = new Dictionary<string, object> { { "key", key } };
            return Call("POST", BackendBase + "/api/entries/totp-code", body, 60000);
        }

        public Dictionary<string, object> Import(string path, bool dryRun)
        {
            var body = new Dictionary<string, object> { { "path", path } };
            return Call("POST", BackendBase + (dryRun ? "/api/import/dryrun" : "/api/import/run"), body, 300000);
        }

        public Dictionary<string, object> GuidedExportStart()
        {
            return Call("POST", BackendBase + "/api/import/guided-export", new Dictionary<string, object>(), 60000);
        }

        public Dictionary<string, object> GuidedExportStatus()
        {
            return Call("GET", BackendBase + "/api/import/guided-export/status", null, 30000);
        }

        public Dictionary<string, object> SetFeature(string feature, bool enabled)
        {
            var body = new Dictionary<string, object> { { "feature", feature }, { "enabled", enabled } };
            return Call("POST", BackendBase + "/api/features", body, 30000);
        }

        public Dictionary<string, object> Clients()
        {
            return Call("GET", BackendBase + "/api/clients", null, 30000);
        }

        public Dictionary<string, object> AddClient(string name, string tier)
        {
            var body = new Dictionary<string, object> { { "name", name }, { "tier", tier } };
            return Call("POST", BackendBase + "/api/clients", body, 30000);
        }

        public Dictionary<string, object> RevokeClient(string id)
        {
            var body = new Dictionary<string, object> { { "id", id } };
            return Call("POST", BackendBase + "/api/clients/revoke", body, 30000);
        }
    }

    // ------------------------------------------------------------ posture

    static class PostureRunner
    {
        // Runs bin\worf-posture.ps1 (US-DS-24) as a child process - the
        // pattern the web GUI uses for its child scripts - and parses
        // its one JSON receipt. Findings only; the app changes nothing.
        public static Dictionary<string, object> Run(int timeoutMs)
        {
            string script = Path.Combine(Cfg.BinDir, "worf-posture.ps1");
            if (!File.Exists(script)) return null;
            var psi = new ProcessStartInfo
            {
                FileName = "powershell.exe",
                Arguments = "-NoProfile -ExecutionPolicy Bypass -File \"" + script + "\"",
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            };
            using (var p = Process.Start(psi))
            {
                var outTask = p.StandardOutput.ReadToEndAsync();
                var errTask = p.StandardError.ReadToEndAsync();
                if (!p.WaitForExit(timeoutMs))
                {
                    try { p.Kill(); } catch { }
                    p.WaitForExit();
                    return null;
                }
                string text = outTask.Result;
                if (String.IsNullOrEmpty(text)) return null;
                int a = text.IndexOf('{');
                int b = text.LastIndexOf('}');
                if (a < 0 || b <= a) return null;
                return J.Parse(text.Substring(a, b - a + 1));
            }
        }
    }

    // ------------------------------------------------------------ self-test

    static class SelfTest
    {
        static void Step(List<string> lines, string step, bool ok, string detail)
        {
            var d = new Dictionary<string, object> { { "step", step }, { "ok", ok }, { "detail", detail ?? "" } };
            lines.Add(J.Stringify(d));
        }

        static bool EntryPresent(WorfClient client, string key)
        {
            var resp = client.Entries();
            if (resp == null) return false;
            foreach (var e in J.Arr(resp, "entries"))
                if (J.Str(e, "key") == key) return true;
            return false;
        }

        static string NewFake(string envName)
        {
            string v = Environment.GetEnvironmentVariable(envName);
            if (!String.IsNullOrEmpty(v)) return v;
            return "AppTest!" + Guid.NewGuid().ToString("N").Substring(0, 16);
        }

        public static int Run(string resultPath)
        {
            var lines = new List<string>();
            var client = new WorfClient();
            bool allOk = true;

            if (!Cfg.HasToken)
            {
                Step(lines, "auth", false, "token_missing");
                File.WriteAllLines(resultPath, lines.ToArray());
                return 2;
            }
            Step(lines, "auth", true, "token_present_in_memory");

            var health = client.Health();
            bool healthOk = health != null && J.Str(health, "status") == "ok";
            Step(lines, "health", healthOk, healthOk ? ("version=" + J.Str(health, "version")) : "service_unreachable");
            allOk = allOk && healthOk;

            var status = client.Status();
            bool statusOk = status != null && J.Str(status, "receipt") == "done";
            Step(lines, "status", statusOk, statusOk ? ("keys=" + J.Int(status, "keyCount")) : "status_unavailable");
            allOk = allOk && statusOk;

            var entries = client.Entries();
            bool entriesOk = entries != null && J.Str(entries, "receipt") == "done";
            Step(lines, "entries", entriesOk, entriesOk ? ("count=" + J.Arr(entries, "entries").Count) : "entries_unavailable");
            allOk = allOk && entriesOk;

            string key = Environment.GetEnvironmentVariable("WORF_APP_TEST_KEY");
            if (String.IsNullOrEmpty(key)) key = "APP_TEST_ECHO_PASSWORD";
            string fake1 = NewFake("WORF_APP_TEST_VALUE");
            string fake2 = NewFake("WORF_APP_TEST_VALUE2");

            var add = client.AddEntry(key, "logins", fake1, "", "", "");
            bool addOk = add != null && J.Str(add, "receipt") == "done";
            Step(lines, "add", addOk, addOk ? "added" : ("reason=" + (add == null ? "no_response" : J.Str(add, "reason"))));
            allOk = allOk && addOk;

            bool contains = EntryPresent(client, key);
            Step(lines, "entries_contains", contains, contains ? "present_after_add" : "missing_after_add");
            allOk = allOk && contains;

            var edit = client.EditValue(key, fake2);
            bool editOk = edit != null && J.Str(edit, "receipt") == "done";
            Step(lines, "edit_value", editOk, editOk ? "replaced" : ("reason=" + (edit == null ? "no_response" : J.Str(edit, "reason"))));
            allOk = allOk && editOk;
            fake1 = null; fake2 = null;

            var del = client.DeleteEntry(key);
            bool delOk = del != null && J.Str(del, "receipt") == "done";
            Step(lines, "delete", delOk, delOk ? "deleted" : ("reason=" + (del == null ? "no_response" : J.Str(del, "reason"))));
            allOk = allOk && delOk;

            bool absent = !EntryPresent(client, key);
            Step(lines, "entries_absent", absent, absent ? "absent_after_delete" : "still_present_after_delete");
            allOk = allOk && absent;

            // Feature round-trip: off, prove it in the status read-back,
            // back on - and ALWAYS restore, even on failure.
            bool featureOk = false;
            try
            {
                var off = client.SetFeature("register_at_use", false);
                var stOff = client.Status();
                var featsOff = stOff == null ? null : J.Obj(stOff, "features");
                bool sawOff = featsOff != null && featsOff.ContainsKey("register_at_use") && !J.Bool(featsOff, "register_at_use");
                var on = client.SetFeature("register_at_use", true);
                var stOn = client.Status();
                var featsOn = stOn == null ? null : J.Obj(stOn, "features");
                bool sawOn = featsOn != null && J.Bool(featsOn, "register_at_use");
                featureOk = off != null && J.Str(off, "receipt") == "done" && sawOff && on != null && J.Str(on, "receipt") == "done" && sawOn;
            }
            catch
            {
                try { client.SetFeature("register_at_use", true); } catch { }
                featureOk = false;
            }
            Step(lines, "feature_roundtrip", featureOk, featureOk ? "off_then_on_proven" : "roundtrip_failed_restored");
            allOk = allOk && featureOk;

            // TOTP: metadata only - the code itself is never recorded,
            // only its length and the window's seconds remaining.
            string totpDetail = "no_totp_entry_present";
            bool totpOk = true;
            var fresh = client.Entries();
            string totpKey = null;
            if (fresh != null)
            {
                foreach (var e in J.Arr(fresh, "entries"))
                {
                    if (J.Bool(e, "totp")) { totpKey = J.Str(e, "key"); break; }
                }
            }
            if (totpKey != null)
            {
                var code = client.TotpCode(totpKey);
                if (code != null && J.Str(code, "receipt") == "done")
                {
                    string c = J.Str(code, "code");
                    totpDetail = "code_length=" + (c == null ? 0 : c.Length) + " seconds_remaining=" + J.Int(code, "seconds_remaining");
                    c = null;
                }
                else
                {
                    totpOk = false;
                    totpDetail = "reason=" + (code == null ? "no_response" : J.Str(code, "reason"));
                }
            }
            Step(lines, "totp", totpOk, totpDetail);
            allOk = allOk && totpOk;

            var clients = client.Clients();
            bool clientsOk = clients != null && J.Str(clients, "receipt") == "done";
            Step(lines, "clients", clientsOk, clientsOk ? ("available=" + J.Bool(clients, "available") + " count=" + J.Arr(clients, "clients").Count) : "clients_unavailable");
            allOk = allOk && clientsOk;

            File.WriteAllLines(resultPath, lines.ToArray());
            AppLog.Write("selftest complete ok=" + allOk);
            return allOk ? 0 : 1;
        }

        public static int RunPosture(string resultPath)
        {
            var report = PostureRunner.Run(600000);
            var d = new Dictionary<string, object>();
            if (report == null)
            {
                d["ok"] = false; d["overall"] = null; d["checks"] = 0;
                File.WriteAllText(resultPath, J.Stringify(d));
                return 1;
            }
            d["ok"] = true;
            d["overall"] = J.Str(report, "overall");
            d["checks"] = J.Arr(report, "checks").Count;
            File.WriteAllText(resultPath, J.Stringify(d));
            AppLog.Write("posture run overall=" + J.Str(report, "overall") + " checks=" + J.Arr(report, "checks").Count);
            return 0;
        }
    }

    // ------------------------------------------------------------ entry point

    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            if (args.Length >= 2 && args[0] == "--selftest")
                return SelfTest.Run(args[1]);
            if (args.Length >= 2 && args[0] == "--posture")
                return SelfTest.RunPosture(args[1]);

            AppLog.Write("app started authenticated=" + Cfg.HasToken);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
            AppLog.Write("app closed");
            return 0;
        }
    }
}

namespace WorfApp
{
    static class FormJson
    {
        public static List<string> StrArr(Dictionary<string, object> d, string key)
        {
            var list = new List<string>();
            if (d == null || !d.ContainsKey(key) || d[key] == null) return list;
            var arr = d[key] as object[];
            if (arr != null) { foreach (object o in arr) if (o != null) list.Add(Convert.ToString(o)); }
            return list;
        }
    }

    // ------------------------------------------------------------ dialogs

    class EntryDialog : Form
    {
        public TextBox KeyBox;
        public ComboBox ClassBox;
        public TextBox ValueBox;
        public TextBox NameBox;
        public TextBox AccountBox;
        public TextBox LocationBox;

        public EntryDialog(string title, bool showKey, bool showClass, bool showValue, bool showMeta, string[] classes)
        {
            Text = title;
            Width = 460;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterParent;

            var layout = new TableLayoutPanel { Dock = DockStyle.Top, ColumnCount = 2, AutoSize = true, Padding = new Padding(10) };
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 90));
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            Controls.Add(layout);

            int row = 0;
            Func<string, Control, Control> addRow = delegate(string label, Control ctl)
            {
                layout.Controls.Add(new Label { Text = label, AutoSize = true, Anchor = AnchorStyles.Left }, 0, row);
                ctl.Dock = DockStyle.Fill;
                layout.Controls.Add(ctl, 1, row);
                row++;
                return ctl;
            };

            if (showKey)
            {
                KeyBox = new TextBox();
                addRow("Key", KeyBox);
            }
            if (showClass)
            {
                ClassBox = new ComboBox { DropDownStyle = ComboBoxStyle.DropDown };
                ClassBox.Items.AddRange(classes);
                addRow("Class", ClassBox);
            }
            if (showValue)
            {
                ValueBox = new TextBox { UseSystemPasswordChar = true };
                addRow("Value", ValueBox);
            }
            if (showMeta)
            {
                NameBox = new TextBox();
                addRow("Name", NameBox);
                AccountBox = new TextBox();
                addRow("Account", AccountBox);
                LocationBox = new TextBox();
                addRow("Location", LocationBox);
            }

            var buttons = new FlowLayoutPanel { Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, Height = 44, Padding = new Padding(8) };
            var ok = new Button { Text = "OK", DialogResult = DialogResult.OK, Width = 90 };
            var cancel = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel, Width = 90 };
            buttons.Controls.Add(ok);
            buttons.Controls.Add(cancel);
            Controls.Add(buttons);
            AcceptButton = ok;
            CancelButton = cancel;
            Height = 130 + row * 34;
        }
    }

    // ------------------------------------------------------------ main form

    class MainForm : Form
    {
        readonly WorfClient _client = new WorfClient();
        readonly List<Dictionary<string, object>> _entries = new List<Dictionary<string, object>>();
        bool _loadingFeatures;

        Label _authBanner;
        StatusStrip _statusStrip;
        ToolStripStatusLabel _statusLabel;

        // Status tab
        Label _svcStatus, _svcVersion, _keyCount;
        TextBox _auditBox;
        // Entries tab
        DataGridView _grid;
        Button _btnAdd, _btnEditValue, _btnEditMeta, _btnTotp, _btnDelete;
        Label _codeLabel;
        // Import tab
        TextBox _importPath, _importOut;
        Label _geState;
        System.Windows.Forms.Timer _geTimer;
        int _gePolls;
        // Features tab
        CheckBox _featFill, _featImport, _featRegister;
        // Posture tab
        Label _postureOverall;
        DataGridView _postureGrid;
        // Clients tab
        DataGridView _clientsGrid;
        TextBox _clientName;
        ComboBox _clientTier;

        public MainForm()
        {
            Text = "Worf - Data Steward";
            Width = 880;
            Height = 620;
            StartPosition = FormStartPosition.CenterScreen;

            _authBanner = new Label
            {
                Dock = DockStyle.Top,
                Height = 30,
                TextAlign = ContentAlignment.MiddleLeft,
                Padding = new Padding(8, 0, 0, 0),
                BackColor = Cfg.HasToken ? Color.FromArgb(28, 52, 32) : Color.FromArgb(80, 32, 32),
                ForeColor = Color.White,
                Text = Cfg.HasToken
                    ? "Authenticated as owner (token in memory only). Values are never shown in this app."
                    : "Not authenticated - launch Worf from its shortcut so the launcher can supply the token. All actions are disabled."
            };
            Controls.Add(_authBanner);

            var tabs = new TabControl { Dock = DockStyle.Fill };
            Controls.Add(tabs);
            tabs.BringToFront();

            _statusStrip = new StatusStrip();
            _statusLabel = new ToolStripStatusLabel("Ready.");
            _statusStrip.Items.Add(_statusLabel);
            Controls.Add(_statusStrip);

            tabs.TabPages.Add(BuildStatusTab());
            tabs.TabPages.Add(BuildEntriesTab());
            tabs.TabPages.Add(BuildImportTab());
            tabs.TabPages.Add(BuildFeaturesTab());
            tabs.TabPages.Add(BuildPostureTab());
            tabs.TabPages.Add(BuildClientsTab());

            if (!Cfg.HasToken) SetControlsEnabled(false);
            Shown += delegate { if (Cfg.HasToken) { RefreshStatus(); RefreshEntries(); RefreshClients(); } };
        }

        void SetControlsEnabled(bool enabled)
        {
            foreach (Control c in Controls) SetEnabledRecursive(c, enabled);
            _authBanner.Enabled = true;
        }

        void SetEnabledRecursive(Control c, bool enabled)
        {
            if (c is Button || c is TextBox || c is CheckBox || c is ComboBox || c is DataGridView)
                c.Enabled = enabled;
            foreach (Control child in c.Controls) SetEnabledRecursive(child, enabled);
        }

        void Say(string msg) { _statusLabel.Text = msg; }

        // Run a backend call off the UI thread; marshal the completion back.
        void RunBg(Func<object> work, Action<object> done)
        {
            UseWaitCursor = true;
            ThreadPool.QueueUserWorkItem(delegate
            {
                object result = null;
                try { result = work(); } catch { result = null; }
                BeginInvoke((Action)delegate
                {
                    UseWaitCursor = false;
                    done(result);
                });
            });
        }

        string ReceiptText(Dictionary<string, object> r, string okText)
        {
            if (r == null) return "blocked: no response from Worf's backend";
            string receipt = J.Str(r, "receipt");
            if (receipt == "done") return okText;
            return "blocked: " + (J.Str(r, "reason") ?? receipt ?? "unknown");
        }

        // ---------------------------------------------------------- status tab

        TabPage BuildStatusTab()
        {
            var page = new TabPage("Status");
            var layout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, Padding = new Padding(10) };
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 160));
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 26));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 26));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 26));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 34));
            layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            page.Controls.Add(layout);

            _svcStatus = new Label(); _svcVersion = new Label(); _keyCount = new Label();
            layout.Controls.Add(new Label { Text = "Steward service" }, 0, 0);
            layout.Controls.Add(_svcStatus, 1, 0);
            layout.Controls.Add(new Label { Text = "Version" }, 0, 1);
            layout.Controls.Add(_svcVersion, 1, 1);
            layout.Controls.Add(new Label { Text = "Registered keys" }, 0, 2);
            layout.Controls.Add(_keyCount, 1, 2);
            var refresh = new Button { Text = "Refresh", Width = 110 };
            refresh.Click += delegate { RefreshStatus(); };
            layout.Controls.Add(refresh, 1, 3);
            _auditBox = new TextBox { Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, Dock = DockStyle.Fill, Font = new Font("Consolas", 9) };
            layout.Controls.Add(new Label { Text = "Recent audit events" }, 0, 4);
            layout.Controls.Add(_auditBox, 1, 4);
            return page;
        }

        void RefreshStatus()
        {
            Say("Reading status...");
            RunBg(delegate { return _client.Status(); }, delegate(object o)
            {
                var st = o as Dictionary<string, object>;
                if (st == null) { Say("Status unavailable - is Worf running?"); return; }
                var steward = J.Obj(st, "steward");
                _svcStatus.Text = steward == null ? "unknown" : (J.Str(steward, "status") ?? "unknown");
                _svcVersion.Text = steward == null ? "" : (J.Str(steward, "version") ?? "");
                _keyCount.Text = Convert.ToString(J.Int(st, "keyCount"));
                var tail = FormJson.StrArr(st, "auditTail");
                _auditBox.Text = String.Join("\r\n", tail.ToArray());
                Say("Status updated.");
            });
        }

        // ---------------------------------------------------------- entries tab

        TabPage BuildEntriesTab()
        {
            var page = new TabPage("Entries");
            _grid = new DataGridView
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                AllowUserToAddRows = false,
                SelectionMode = DataGridViewSelectionMode.FullRowSelect,
                MultiSelect = false,
                AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill
            };
            _grid.Columns.Add("key", "Key");
            _grid.Columns.Add("class", "Class");
            _grid.Columns.Add("present", "Present");
            _grid.Columns.Add("account", "Account");
            _grid.Columns.Add("location", "Location");
            _grid.Columns.Add("status", "Status");
            page.Controls.Add(_grid);

            var bar = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 46, Padding = new Padding(6) };
            var refresh = new Button { Text = "Refresh", Width = 90 };
            refresh.Click += delegate { RefreshEntries(); };
            _btnAdd = new Button { Text = "Add...", Width = 90 };
            _btnAdd.Click += delegate { AddEntry(); };
            _btnEditValue = new Button { Text = "Replace value...", Width = 120 };
            _btnEditValue.Click += delegate { EditValue(); };
            _btnEditMeta = new Button { Text = "Edit class / details...", Width = 140 };
            _btnEditMeta.Click += delegate { EditMeta(); };
            _btnTotp = new Button { Text = "Get code", Width = 90 };
            _btnTotp.Click += delegate { GetCode(); };
            _btnDelete = new Button { Text = "Delete...", Width = 90 };
            _btnDelete.Click += delegate { DeleteEntry(); };
            _codeLabel = new Label { AutoSize = true, Padding = new Padding(12, 8, 0, 0), Font = new Font("Consolas", 12, FontStyle.Bold) };
            bar.Controls.AddRange(new Control[] { refresh, _btnAdd, _btnEditValue, _btnEditMeta, _btnTotp, _btnDelete, _codeLabel });
            page.Controls.Add(bar);
            return page;
        }

        Dictionary<string, object> SelectedEntry()
        {
            if (_grid.CurrentRow == null) return null;
            int i = _grid.CurrentRow.Index;
            if (i < 0 || i >= _entries.Count) return null;
            return _entries[i];
        }

        string[] KnownClasses()
        {
            var set = new List<string> { "logins", "general", "totp", "banking", "tax-ids" };
            foreach (var e in _entries)
            {
                string c = J.Str(e, "class");
                if (!String.IsNullOrEmpty(c) && !set.Contains(c)) set.Add(c);
            }
            return set.ToArray();
        }

        void RefreshEntries()
        {
            Say("Reading entries...");
            RunBg(delegate { return _client.Entries(); }, delegate(object o)
            {
                var resp = o as Dictionary<string, object>;
                _entries.Clear();
                _grid.Rows.Clear();
                if (resp == null || J.Str(resp, "receipt") != "done") { Say("Entries unavailable."); return; }
                foreach (var e in J.Arr(resp, "entries"))
                {
                    _entries.Add(e);
                    var meta = J.Obj(e, "metadata");
                    _grid.Rows.Add(
                        J.Str(e, "key"),
                        J.Str(e, "class"),
                        J.Bool(e, "present") ? "yes" : "no",
                        meta == null ? "" : (J.Str(meta, "account") ?? ""),
                        meta == null ? "" : (J.Str(meta, "location") ?? ""),
                        meta == null ? "" : (J.Str(meta, "status") ?? ""));
                }
                Say("Entries updated: " + _entries.Count + " keys (metadata only - values are never shown).");
            });
        }

        void AddEntry()
        {
            using (var dlg = new EntryDialog("Add an entry", true, true, true, true, KnownClasses()))
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                string key = dlg.KeyBox.Text.Trim();
                string cls = dlg.ClassBox.Text.Trim();
                string value = dlg.ValueBox.Text;
                string name = dlg.NameBox.Text.Trim();
                string account = dlg.AccountBox.Text.Trim();
                string location = dlg.LocationBox.Text.Trim();
                if (key.Length == 0 || value.Length == 0) { Say("Add cancelled: a key and a value are required."); return; }
                Say("Adding " + key + " through Worf's backend...");
                RunBg(delegate { return _client.AddEntry(key, cls, value, name, account, location); }, delegate(object o)
                {
                    value = null;
                    var r = o as Dictionary<string, object>;
                    AppLog.Write("gui_add key=" + key + " receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                    Say(ReceiptText(r, "Added " + key + " (stored, registered, presence proven)."));
                    RefreshEntries();
                    RefreshStatus();
                });
            }
        }

        void EditValue()
        {
            var e = SelectedEntry();
            if (e == null) { Say("Select an entry first."); return; }
            string key = J.Str(e, "key");
            using (var dlg = new EntryDialog("Replace the value of " + key, false, false, true, false, KnownClasses()))
            {
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                string value = dlg.ValueBox.Text;
                if (value.Length == 0) { Say("Replace cancelled: the new value is empty."); return; }
                Say("Replacing the value of " + key + "...");
                RunBg(delegate { return _client.EditValue(key, value); }, delegate(object o)
                {
                    value = null;
                    var r = o as Dictionary<string, object>;
                    AppLog.Write("gui_edit_value key=" + key + " receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                    Say(ReceiptText(r, "Value replaced for " + key + " (verified by length-only read-back)."));
                });
            }
        }

        void EditMeta()
        {
            var e = SelectedEntry();
            if (e == null) { Say("Select an entry first."); return; }
            string key = J.Str(e, "key");
            var meta = J.Obj(e, "metadata");
            using (var dlg = new EntryDialog("Edit class / details of " + key, false, true, false, true, KnownClasses()))
            {
                dlg.ClassBox.Text = J.Str(e, "class") ?? "";
                if (meta != null)
                {
                    dlg.NameBox.Text = J.Str(meta, "name") ?? "";
                    dlg.AccountBox.Text = J.Str(meta, "account") ?? "";
                    dlg.LocationBox.Text = J.Str(meta, "location") ?? "";
                }
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
                string cls = dlg.ClassBox.Text.Trim();
                string name = dlg.NameBox.Text.Trim();
                string account = dlg.AccountBox.Text.Trim();
                string location = dlg.LocationBox.Text.Trim();
                if (cls == (J.Str(e, "class") ?? "")) cls = ""; // empty class = no class change, as the backend expects
                Say("Updating " + key + "...");
                RunBg(delegate { return _client.EditMeta(key, cls, name, account, location); }, delegate(object o)
                {
                    var r = o as Dictionary<string, object>;
                    AppLog.Write("gui_edit_meta key=" + key + " receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                    Say(ReceiptText(r, "Updated " + key + "."));
                    RefreshEntries();
                });
            }
        }

        void GetCode()
        {
            var e = SelectedEntry();
            if (e == null) { Say("Select an entry first."); return; }
            if (!J.Bool(e, "totp")) { Say("That entry is not a one-time-code entry."); return; }
            string key = J.Str(e, "key");
            Say("Asking Worf for the current code for " + key + "...");
            RunBg(delegate { return _client.TotpCode(key); }, delegate(object o)
            {
                var r = o as Dictionary<string, object>;
                AppLog.Write("gui_totp_code key=" + key + " receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                if (r != null && J.Str(r, "receipt") == "done")
                {
                    // The code lives in this label and nowhere else: it is
                    // never written to the app log, the audit log, or a file.
                    _codeLabel.Text = J.Str(r, "code") + "  (" + J.Int(r, "seconds_remaining") + "s left)";
                    Say("Code shown for " + key + " - it is displayed here only and stored nowhere.");
                }
                else
                {
                    _codeLabel.Text = "";
                    Say(ReceiptText(r, ""));
                }
            });
        }

        void DeleteEntry()
        {
            var e = SelectedEntry();
            if (e == null) { Say("Select an entry first."); return; }
            string key = J.Str(e, "key");
            var confirm = MessageBox.Show(this,
                "Delete " + key + "?\r\n\r\nThe value is removed from the vault, the key leaves the registry, and Worf proves its absence. This cannot be undone.",
                "Delete entry", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (confirm != DialogResult.Yes) { Say("Delete cancelled."); return; }
            Say("Deleting " + key + " through Worf's backend...");
            RunBg(delegate { return _client.DeleteEntry(key); }, delegate(object o)
            {
                var r = o as Dictionary<string, object>;
                AppLog.Write("gui_delete key=" + key + " receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                Say(ReceiptText(r, "Deleted " + key + " (absence proven)."));
                RefreshEntries();
                RefreshStatus();
            });
        }

        // ---------------------------------------------------------- import tab

        TabPage BuildImportTab()
        {
            var page = new TabPage("Import");
            var layout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, Padding = new Padding(10) };
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 30));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 40));
            layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 40));
            layout.RowStyles.Add(new RowStyle(SizeType.Absolute, 26));
            page.Controls.Add(layout);

            layout.Controls.Add(new Label
            {
                Text = "Import a password export you produced yourself (Brave: Settings, Passwords, Export). Worf verifies every entry and destroys the plaintext file on success.",
                AutoSize = true
            }, 0, 0);

            var row = new FlowLayoutPanel { Dock = DockStyle.Fill };
            _importPath = new TextBox { Width = 480 };
            var dry = new Button { Text = "Dry run", Width = 90 };
            dry.Click += delegate { RunImport(true); };
            var run = new Button { Text = "Import", Width = 90 };
            run.Click += delegate { RunImport(false); };
            row.Controls.AddRange(new Control[] { _importPath, dry, run });
            layout.Controls.Add(row, 0, 1);

            _importOut = new TextBox { Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, Dock = DockStyle.Fill, Font = new Font("Consolas", 9) };
            layout.Controls.Add(_importOut, 0, 2);

            var geRow = new FlowLayoutPanel { Dock = DockStyle.Fill };
            var ge = new Button { Text = "Export from Brave (guided)", Width = 190 };
            ge.Click += delegate { StartGuidedExport(); };
            geRow.Controls.Add(ge);
            layout.Controls.Add(geRow, 0, 3);

            _geState = new Label { AutoSize = true };
            layout.Controls.Add(_geState, 0, 4);

            _geTimer = new System.Windows.Forms.Timer { Interval = 3000 };
            _geTimer.Tick += delegate { PollGuidedExport(); };
            return page;
        }

        void RunImport(bool dryRun)
        {
            string path = _importPath.Text.Trim();
            if (path.Length == 0) { Say("Enter the export file path first."); return; }
            Say(dryRun ? "Running the import dry-run..." : "Running the import...");
            RunBg(delegate { return _client.Import(path, dryRun); }, delegate(object o)
            {
                var r = o as Dictionary<string, object>;
                AppLog.Write((dryRun ? "gui_import_dryrun" : "gui_import_run") + " receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                if (r != null && J.Str(r, "receipt") == "done")
                {
                    _importOut.Text = J.Str(r, "output") ?? "";
                    Say(dryRun ? "Dry run complete - nothing was written and the file is untouched." : "Import complete - see the report above.");
                    RefreshEntries();
                    RefreshStatus();
                }
                else Say(ReceiptText(r, ""));
            });
        }

        void StartGuidedExport()
        {
            Say("Starting the guided Brave export...");
            RunBg(delegate { return _client.GuidedExportStart(); }, delegate(object o)
            {
                var r = o as Dictionary<string, object>;
                AppLog.Write("gui_guided_export receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                if (r != null && J.Str(r, "receipt") == "done")
                {
                    _geState.Text = "Guided export started. Brave will ask for YOUR Windows password - that step is yours alone. Worf imports and destroys the file after.";
                    _gePolls = 0;
                    _geTimer.Start();
                }
                else Say(ReceiptText(r, ""));
            });
        }

        void PollGuidedExport()
        {
            _gePolls++;
            if (_gePolls > 40) { _geTimer.Stop(); return; }
            RunBg(delegate { return _client.GuidedExportStatus(); }, delegate(object o)
            {
                var r = o as Dictionary<string, object>;
                if (r == null) return;
                string state = J.Str(r, "state") ?? "";
                _geState.Text = "Guided export: " + state;
                if (state == "completed" || state == "imported")
                {
                    _geTimer.Stop();
                    RefreshEntries();
                    RefreshStatus();
                }
            });
        }

        // ---------------------------------------------------------- features tab

        TabPage BuildFeaturesTab()
        {
            var page = new TabPage("Features");
            var layout = new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, Padding = new Padding(12) };
            page.Controls.Add(layout);
            layout.Controls.Add(new Label
            {
                Text = "Turn Worf features on or off. Changes persist in Worf's feature state and take effect without a service restart.",
                AutoSize = true,
                Padding = new Padding(0, 0, 0, 10)
            });
            _featFill = AddFeatureToggle(layout, "fill_on_desktop", "Fill on desktop (fill_on_desktop)");
            _featImport = AddFeatureToggle(layout, "export_import", "Export import, including the guided Brave export (export_import)");
            _featRegister = AddFeatureToggle(layout, "register_at_use", "Register at use / add entries (register_at_use)");
            var refresh = new Button { Text = "Refresh", Width = 110 };
            refresh.Click += delegate { LoadFeatures(); };
            layout.Controls.Add(refresh);
            page.Enter += delegate { LoadFeatures(); };
            return page;
        }

        CheckBox AddFeatureToggle(FlowLayoutPanel layout, string feature, string label)
        {
            var cb = new CheckBox { Text = label, AutoSize = true, Padding = new Padding(0, 4, 0, 4), Tag = feature };
            cb.CheckedChanged += delegate
            {
                if (_loadingFeatures) return;
                bool enabled = cb.Checked;
                Say("Setting " + feature + " to " + (enabled ? "on" : "off") + "...");
                RunBg(delegate { return _client.SetFeature(feature, enabled); }, delegate(object o)
                {
                    var r = o as Dictionary<string, object>;
                    AppLog.Write("gui_feature_toggle feature=" + feature + " receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                    Say(ReceiptText(r, feature + (enabled ? " is on." : " is off.")));
                    LoadFeatures();
                });
            };
            layout.Controls.Add(cb);
            return cb;
        }

        void LoadFeatures()
        {
            RunBg(delegate { return _client.Status(); }, delegate(object o)
            {
                var st = o as Dictionary<string, object>;
                if (st == null) return;
                var f = J.Obj(st, "features");
                if (f == null) return;
                _loadingFeatures = true;
                try
                {
                    _featFill.Checked = J.Bool(f, "fill_on_desktop");
                    _featImport.Checked = J.Bool(f, "export_import");
                    _featRegister.Checked = J.Bool(f, "register_at_use");
                }
                finally { _loadingFeatures = false; }
            });
        }

        // ---------------------------------------------------------- posture tab

        TabPage BuildPostureTab()
        {
            var page = new TabPage("Host posture");
            var top = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 44, Padding = new Padding(6) };
            var run = new Button { Text = "Run posture check", Width = 150 };
            run.Click += delegate { RunPosture(); };
            _postureOverall = new Label { AutoSize = true, Padding = new Padding(12, 8, 0, 0), Font = new Font(Font, FontStyle.Bold) };
            top.Controls.AddRange(new Control[] { run, _postureOverall });
            page.Controls.Add(top);

            _postureGrid = new DataGridView
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                AllowUserToAddRows = false,
                SelectionMode = DataGridViewSelectionMode.FullRowSelect,
                AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill
            };
            _postureGrid.Columns.Add("check", "Check");
            _postureGrid.Columns.Add("status", "Status");
            _postureGrid.Columns.Add("evidence", "Evidence");
            page.Controls.Add(_postureGrid);
            _postureGrid.BringToFront();
            return page;
        }

        void RunPosture()
        {
            Say("Running Worf's host posture check (this can take a minute)...");
            _postureOverall.Text = "running...";
            RunBg(delegate { return PostureRunner.Run(600000); }, delegate(object o)
            {
                var report = o as Dictionary<string, object>;
                _postureGrid.Rows.Clear();
                if (report == null) { _postureOverall.Text = "unavailable"; Say("Posture check unavailable."); return; }
                string overall = J.Str(report, "overall") ?? "unknown";
                _postureOverall.Text = "Overall: " + overall.ToUpperInvariant();
                AppLog.Write("posture run overall=" + overall);
                foreach (var c in J.Arr(report, "checks"))
                {
                    string name = J.Str(c, "name") ?? J.Str(c, "check") ?? J.Str(c, "id") ?? "";
                    string evidence = J.Str(c, "evidence") ?? J.Str(c, "detail") ?? "";
                    _postureGrid.Rows.Add(name, J.Str(c, "status") ?? "", evidence);
                }
                Say("Posture check complete: " + overall + " (findings only - nothing was changed).");
            });
        }

        // ---------------------------------------------------------- clients tab

        TabPage BuildClientsTab()
        {
            var page = new TabPage("Authorized AIs");
            _clientsGrid = new DataGridView
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                AllowUserToAddRows = false,
                SelectionMode = DataGridViewSelectionMode.FullRowSelect,
                MultiSelect = false,
                AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill
            };
            _clientsGrid.Columns.Add("name", "Name");
            _clientsGrid.Columns.Add("tier", "Tier");
            _clientsGrid.Columns.Add("status", "Status");
            _clientsGrid.Columns.Add("issued", "Issued");
            _clientsGrid.Columns.Add("used", "Last used");
            page.Controls.Add(_clientsGrid);

            var bar = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 46, Padding = new Padding(6) };
            var refresh = new Button { Text = "Refresh", Width = 90 };
            refresh.Click += delegate { RefreshClients(); };
            _clientName = new TextBox { Width = 200 };
            _clientTier = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 100 };
            _clientTier.Items.AddRange(new object[] { "standard", "owner" });
            _clientTier.SelectedIndex = 0;
            var approve = new Button { Text = "Approve AI", Width = 100 };
            approve.Click += delegate { AddClient(); };
            var revoke = new Button { Text = "Revoke selected", Width = 120 };
            revoke.Click += delegate { RevokeClient(); };
            bar.Controls.AddRange(new Control[] { refresh, _clientName, _clientTier, approve, revoke });
            page.Controls.Add(bar);
            return page;
        }

        void RefreshClients()
        {
            RunBg(delegate { return _client.Clients(); }, delegate(object o)
            {
                var resp = o as Dictionary<string, object>;
                _clientsGrid.Rows.Clear();
                if (resp == null || J.Str(resp, "receipt") != "done") { Say("Authorized AIs unavailable."); return; }
                if (!J.Bool(resp, "available")) { Say("The authorized-clients store is not live yet."); return; }
                foreach (var c in J.Arr(resp, "clients"))
                {
                    int row = _clientsGrid.Rows.Add(
                        J.Str(c, "name") ?? "", J.Str(c, "tier") ?? "", J.Str(c, "status") ?? "",
                        J.Str(c, "issued_at") ?? "", J.Str(c, "last_used") ?? "");
                    _clientsGrid.Rows[row].Tag = J.Str(c, "id");
                }
                Say("Authorized AIs updated (display-safe fields only - credentials are never shown).");
            });
        }

        void AddClient()
        {
            string name = _clientName.Text.Trim();
            string tier = Convert.ToString(_clientTier.SelectedItem);
            if (name.Length == 0) { Say("Enter the AI client's name first."); return; }
            RunBg(delegate { return _client.AddClient(name, tier); }, delegate(object o)
            {
                var r = o as Dictionary<string, object>;
                AppLog.Write("gui_client_add receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                Say(ReceiptText(r, "Approved " + name + " (" + tier + "). Its credential is issued from Worf's token store and never shown here."));
                RefreshClients();
            });
        }

        void RevokeClient()
        {
            if (_clientsGrid.CurrentRow == null) { Say("Select a client first."); return; }
            string id = _clientsGrid.CurrentRow.Tag as string;
            string name = Convert.ToString(_clientsGrid.CurrentRow.Cells[0].Value);
            if (String.IsNullOrEmpty(id)) { Say("That row has no client id."); return; }
            var confirm = MessageBox.Show(this, "Revoke " + name + "? Its credential stops working.", "Revoke AI", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (confirm != DialogResult.Yes) return;
            RunBg(delegate { return _client.RevokeClient(id); }, delegate(object o)
            {
                var r = o as Dictionary<string, object>;
                AppLog.Write("gui_client_revoke receipt=" + (r == null ? "none" : J.Str(r, "receipt")));
                Say(ReceiptText(r, "Revoked " + name + "."));
                RefreshClients();
            });
        }
    }
}
