// « Kanibal-Launcher.exe » : installe Kanibal, le met à jour et le lance. C'est le seul fichier que les joueurs téléchargent.
// Il lit version.json dans la dernière « Release » du dépôt GitHub, prend l'application Electron sur le GitHub d'Electron
// (une seule fois) et le jeu dans la Release, vérifie leurs empreintes SHA-256, et range tout dans %LOCALAPPDATA%\Kanibal.
// Compilé par outils/paquet.mjs avec le compilateur C# livré avec Windows : C# 5 (pas de $"…", pas de ?.).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Kanibal Launcher")]
[assembly: AssemblyProduct("Kanibal")]
[assembly: AssemblyVersion("1.0.0.0")]

class Launcher : Form {
  const string RELEASES = "https://github.com/galmichedany7-jpg/Kanibal/releases";
  static readonly Color Ink = Color.FromArgb(8, 5, 5), Blood = Color.FromArgb(196, 36, 15), BloodHot = Color.FromArgb(226, 51, 31),
    Bone = Color.FromArgb(243, 238, 227), Dim = Color.FromArgb(181, 173, 160), Bad = Color.FromArgb(255, 184, 170);

  // Pour essayer une version pas encore publiée : KANIBAL_SOURCE = dossier paquet/, KANIBAL_DIR = dossier d'installation
  static readonly string source = Environment.GetEnvironmentVariable("KANIBAL_SOURCE");
  static readonly string root = Environment.GetEnvironmentVariable("KANIBAL_DIR")
    ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Kanibal");

  readonly float scale;
  readonly Image background;
  readonly PrivateFontCollection fonts = new PrivateFontCollection();
  readonly Font logoFont, playFont, stateFont, smallFont;
  Bitmap scene;
  Rectangle playBox, repairBox, folderBox;
  Point mouse;
  bool pressed;

  enum Mode { Busy, Install, Update, Play, Retry }
  Mode mode = Mode.Busy;
  string stateText = "Recherche de la dernière version…", detail = "", versionText = "";
  bool stateError;
  double progress = -1;          // 0 à 1 ; -1 : pas de barre
  Dictionary<string, object> latest, installed;

  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

  [STAThread]
  static void Main() {
    try { SetProcessDPIAware(); } catch { }
    ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;   // TLS 1.2
    Application.EnableVisualStyles();
    Application.SetCompatibleTextRenderingDefault(false);
    bool first;
    using (new Mutex(true, "KanibalLauncher", out first)) if (first) Application.Run(new Launcher());
  }

  int P(float v) { return (int)Math.Round(v * scale); }

  Launcher() {
    Text = "Kanibal";
    try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
    using (var g = CreateGraphics()) scale = g.DpiX / 96f;
    SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint, true);
    BackColor = Ink;
    FormBorderStyle = FormBorderStyle.FixedSingle;
    MaximizeBox = false;
    background = Image.FromStream(new MemoryStream(Resource("fond.jpg")));
    AddFont("Anton-Regular.ttf"); AddFont("BarlowCondensed-SemiBold.ttf");
    FontFamily anton = Array.Find(fonts.Families, f => f.Name.StartsWith("Anton")) ?? FontFamily.GenericSansSerif;
    FontFamily barlow = Array.Find(fonts.Families, f => f.Name.StartsWith("Barlow")) ?? FontFamily.GenericSansSerif;
    logoFont = new Font(anton, P(76), GraphicsUnit.Pixel);
    playFont = new Font(barlow, P(29), GraphicsUnit.Pixel);
    stateFont = new Font(barlow, P(22), GraphicsUnit.Pixel);
    smallFont = new Font(barlow, P(17), GraphicsUnit.Pixel);

    ClientSize = new Size(P(960), P(540));
    StartPosition = FormStartPosition.CenterScreen;
    int m = P(48), h = ClientSize.Height;
    playBox = new Rectangle(m, h - m - P(66), P(300), P(66));
    repairBox = new Rectangle(playBox.Right + P(28), playBox.Bottom - P(30), P(80), P(30));
    folderBox = new Rectangle(repairBox.Right + P(18), repairBox.Y, P(140), P(30));
    Shown += delegate { Check(); };
  }

  static byte[] Resource(string name) {
    using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name)) { var b = new byte[s.Length]; int n = 0; while (n < b.Length) n += s.Read(b, n, b.Length - n); return b; }
  }
  void AddFont(string name) {
    var b = Resource(name);
    var p = Marshal.AllocCoTaskMem(b.Length);   // doit rester en mémoire tant que la police sert
    Marshal.Copy(b, 0, p, b.Length);
    fonts.AddMemoryFont(p, b.Length);
  }

  // ---------------------------------------------------------------- dessin

  void BuildScene() {
    int w = ClientSize.Width, h = ClientSize.Height;
    scene = new Bitmap(w, h);
    using (var g = Graphics.FromImage(scene)) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.TextRenderingHint = TextRenderingHint.AntiAlias;
      float k = Math.Max((float)w / background.Width, (float)h / background.Height);
      g.DrawImage(background, w - background.Width * k, (h - background.Height * k) / 2, background.Width * k, background.Height * k);
      Shade(g, new Rectangle(0, 0, (int)(w * 0.75), h), 0f, 235, 0);
      Shade(g, new Rectangle(0, h / 2, w, h - h / 2), 90f, 0, 215);
      // le nom, avec le décalage de couleurs d'une vieille bande
      float x = P(46), y = P(34);
      Txt(g, "KANIBAL", logoFont, Color.FromArgb(215, 255, 30, 20), x + P(3), y);
      Txt(g, "KANIBAL", logoFont, Color.FromArgb(130, 30, 110, 255), x - P(3), y);
      Txt(g, "KANIBAL", logoFont, Color.White, x, y);
    }
  }
  static void Shade(Graphics g, Rectangle r, float angle, int a, int b) {
    var grown = new Rectangle(r.X - 1, r.Y - 1, r.Width + 2, r.Height + 2);
    using (var br = new LinearGradientBrush(grown, Color.FromArgb(a, Ink), Color.FromArgb(b, Ink), angle)) g.FillRectangle(br, r);
  }
  static void Txt(Graphics g, string s, Font f, Color c, float x, float y) {
    using (var b = new SolidBrush(c)) g.DrawString(s, f, b, x, y, StringFormat.GenericTypographic);
  }

  protected override void OnPaint(PaintEventArgs e) {
    if (scene == null) BuildScene();
    var g = e.Graphics;
    g.DrawImageUnscaled(scene, 0, 0);
    g.TextRenderingHint = TextRenderingHint.AntiAlias;
    int m = P(48), w = ClientSize.Width, h = ClientSize.Height;

    using (var b = new SolidBrush(stateError ? Bad : Bone)) g.DrawString(stateText, stateFont, b, new RectangleF(m, P(158), P(470), P(120)), StringFormat.GenericTypographic);
    if (mode == Mode.Busy) {
      if (progress >= 0) {
        var bar = new Rectangle(m, playBox.Y + P(34), w - 2 * m, P(5));
        using (var b = new SolidBrush(Color.FromArgb(60, Bone))) g.FillRectangle(b, bar);
        using (var b = new SolidBrush(BloodHot)) g.FillRectangle(b, bar.X, bar.Y, (int)(bar.Width * Math.Min(1, progress)), bar.Height);
        Txt(g, detail, smallFont, Dim, m, bar.Bottom + P(10));
      }
    } else {
      bool hot = playBox.Contains(mouse);
      using (var b = new SolidBrush(hot && !pressed ? BloodHot : Blood)) g.FillRectangle(b, playBox);
      string label = mode == Mode.Install ? "Installer" : mode == Mode.Update ? "Mettre à jour" : mode == Mode.Retry ? "Réessayer" : "Jouer";
      var size = g.MeasureString(label, playFont, PointF.Empty, StringFormat.GenericTypographic);
      Txt(g, label, playFont, Color.White, playBox.X + (playBox.Width - size.Width) / 2, playBox.Y + (playBox.Height - size.Height) / 2);
      if (HasGame) { Link(g, mode == Mode.Play ? "Réparer" : "Jouer", repairBox); Link(g, "Ouvrir le dossier", folderBox); }
    }
    using (var right = new StringFormat(StringFormat.GenericTypographic) { Alignment = StringAlignment.Far })
    using (var b = new SolidBrush(Dim)) g.DrawString(versionText, smallFont, b, w - m, P(48), right);
  }
  void Link(Graphics g, string s, Rectangle r) { Txt(g, s, smallFont, r.Contains(mouse) ? Color.White : Dim, r.X, r.Y + P(4)); }

  protected override void OnMouseMove(MouseEventArgs e) {
    mouse = e.Location;
    bool over = mode != Mode.Busy && (playBox.Contains(mouse) || (HasGame && (repairBox.Contains(mouse) || folderBox.Contains(mouse))));
    Cursor = over ? Cursors.Hand : Cursors.Default;
    Invalidate();
  }
  protected override void OnMouseDown(MouseEventArgs e) { pressed = true; Invalidate(); }
  protected override void OnMouseUp(MouseEventArgs e) { pressed = false; Invalidate(); }
  protected override void OnMouseClick(MouseEventArgs e) {
    if (mode == Mode.Busy || e.Button != MouseButtons.Left) return;
    if (playBox.Contains(e.Location)) Main_();
    else if (HasGame && repairBox.Contains(e.Location)) { if (mode == Mode.Play) Install(true); else Play(); }
    else if (HasGame && folderBox.Contains(e.Location)) Process.Start("explorer.exe", "\"" + root + "\"");
  }
  protected override void OnKeyDown(KeyEventArgs e) { if (e.KeyCode == Keys.Enter && mode != Mode.Busy) Main_(); }
  void Main_() { if (mode == Mode.Play) Play(); else if (mode == Mode.Retry) Check(); else Install(false); }

  // ---------------------------------------------------------------- état

  static string Exe { get { return Path.Combine(root, "Kanibal.exe"); } }
  static string AppDir { get { return Path.Combine(root, "resources", "app"); } }
  static string Record { get { return Path.Combine(root, "version.json"); } }
  bool HasGame { get { return installed != null; } }
  static string S(Dictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) && v != null ? v.ToString() : null; }

  static Dictionary<string, object> ReadInstalled() {
    try {
      if (!File.Exists(Exe) || !Directory.Exists(AppDir)) return null;
      return new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(Record));
    } catch { return null; }
  }

  void Set(Mode m, string text, bool error) {
    mode = m; stateText = text; stateError = error;
    if (m != Mode.Busy) progress = -1;
    versionText = (HasGame ? "Version " + S(installed, "version") : "");
    Invalidate();
  }

  void Check() {
    installed = ReadInstalled();
    Set(Mode.Busy, "Recherche de la dernière version…", false);
    Background(() => {
      string json = null, error = null;
      try {
        if (source != null) json = File.ReadAllText(Path.Combine(source, "version.json"));
        else using (var web = new WebClient { Encoding = Encoding.UTF8 }) { web.Headers[HttpRequestHeader.UserAgent] = "Kanibal-Launcher"; json = web.DownloadString(RELEASES + "/latest/download/version.json"); }
        latest = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(json);
      } catch (Exception e) { latest = null; error = e.Message; }
      Ui(() => {
        if (latest == null) {
          if (HasGame) Set(Mode.Play, "Impossible de vérifier les mises à jour. Vous pouvez jouer avec la version installée.", true);
          else Set(Mode.Retry, "Impossible de joindre GitHub : " + error, true);
        } else if (!HasGame) Set(Mode.Install, "Prêt à installer la version " + S(latest, "version") + ".\nEnviron 200 Mo à télécharger, une seule fois.", false);
        else if (S(installed, "version") != S(latest, "version")) Set(Mode.Update, "La version " + S(latest, "version") + " est disponible.\nPour jouer en ligne, tout le monde doit avoir la même.", false);
        else Set(Mode.Play, "Le jeu est à jour.", false);
      });
    });
  }

  void Play() {
    try { Process.Start(new ProcessStartInfo(Exe) { WorkingDirectory = root, UseShellExecute = false }); Close(); }
    catch (Exception e) { Set(Mode.Retry, "Le jeu ne démarre pas : " + e.Message, true); }
  }

  // ---------------------------------------------------------------- installation

  void Install(bool repair) {
    while (Process.GetProcessesByName("Kanibal").Length > 0)
      if (MessageBox.Show(this, "Kanibal est ouvert : fermez le jeu puis cliquez sur Réessayer.", "Kanibal", MessageBoxButtons.RetryCancel, MessageBoxIcon.Warning) != DialogResult.Retry) return;
    if (latest == null) { Check(); return; }
    var v = latest;
    bool electron = repair || !HasGame || S(installed, "electron") != S(v, "electron");
    Set(Mode.Busy, HasGame ? "Mise à jour…" : "Installation…", false);
    Background(() => {
      string temp = Path.Combine(root, "telechargement"), error = null;
      try {
        if (Directory.Exists(temp)) Directory.Delete(temp, true);
        Directory.CreateDirectory(temp);
        // tout est téléchargé et vérifié avant de toucher à la version en place
        string gameZip = Path.Combine(temp, "kanibal.zip"), engineZip = Path.Combine(temp, "electron.zip"), app = Path.Combine(temp, "app"), engine = Path.Combine(temp, "moteur");
        Download(source != null ? new Uri(Path.Combine(source, "kanibal.zip")).AbsoluteUri : RELEASES + "/download/" + S(v, "tag") + "/kanibal.zip", gameZip, S(v, "sha256"), "Le jeu");
        if (electron) Download(source != null && File.Exists(Path.Combine(source, "electron.zip")) ? new Uri(Path.Combine(source, "electron.zip")).AbsoluteUri : S(v, "electronUrl"), engineZip, S(v, "electronSha256"), "Le moteur");
        Extract(gameZip, app, "Le jeu");
        if (electron) {
          Extract(engineZip, engine, "Le moteur");
          File.Move(Path.Combine(engine, "electron.exe"), Path.Combine(engine, "Kanibal.exe"));
        }
        File.Delete(Record);   // sans ce fichier, une installation interrompue est reprise à zéro
        if (electron) {
          foreach (var f in Directory.GetFiles(root)) File.Delete(f);
          foreach (var d in Directory.GetDirectories(root)) if (d != temp) Directory.Delete(d, true);
          foreach (var f in Directory.GetFiles(engine)) File.Move(f, Path.Combine(root, Path.GetFileName(f)));
          foreach (var d in Directory.GetDirectories(engine)) Directory.Move(d, Path.Combine(root, Path.GetFileName(d)));
        }
        if (Directory.Exists(AppDir)) Directory.Delete(AppDir, true);
        Directory.Move(app, AppDir);
        File.WriteAllText(Record, new JavaScriptSerializer().Serialize(v));
        Directory.Delete(temp, true);
      } catch (Exception e) { error = e.Message; try { Directory.Delete(temp, true); } catch { } }
      Ui(() => {
        installed = ReadInstalled();
        if (error == null) Set(Mode.Play, "Le jeu est à jour.", false);
        else Set(Mode.Retry, "L'installation a échoué : " + error, true);
      });
    });
  }

  void Step(double p, string text) { Ui(() => { progress = p; detail = text; Invalidate(); }); }

  void Download(string url, string file, string sha256, string what) {
    if (!url.StartsWith("https://github.com/") && !(source != null && url.StartsWith("file:"))) throw new Exception("adresse inattendue");
    var request = WebRequest.Create(url);
    var http = request as HttpWebRequest;
    if (http != null) { http.UserAgent = "Kanibal-Launcher"; http.ReadWriteTimeout = 60000; }
    using (var sha = SHA256.Create()) {
      using (var response = request.GetResponse())
      using (var input = response.GetResponseStream())
      using (var output = File.Create(file)) {
        long total = response.ContentLength, done = 0;
        var buffer = new byte[1 << 17];
        int n, last = 0;
        while ((n = input.Read(buffer, 0, buffer.Length)) > 0) {
          output.Write(buffer, 0, n);
          sha.TransformBlock(buffer, 0, n, null, 0);
          done += n;
          if (Environment.TickCount - last < 80) continue;
          last = Environment.TickCount;
          Step(total > 0 ? (double)done / total : 0, what + " : " + done / 1000000 + (total > 0 ? " sur " + total / 1000000 : "") + " Mo");
        }
        sha.TransformFinalBlock(buffer, 0, 0);
      }
      if (BitConverter.ToString(sha.Hash).Replace("-", "").ToLowerInvariant() != sha256) throw new Exception("le fichier reçu est incomplet ou modifié, réessayez.");
    }
  }

  void Extract(string zip, string dir, string what) {
    string full = Path.GetFullPath(dir) + Path.DirectorySeparatorChar;
    using (var archive = new ZipArchive(File.OpenRead(zip))) {
      int i = 0, last = 0;
      foreach (var entry in archive.Entries) {
        i++;
        string target = Path.GetFullPath(Path.Combine(dir, entry.FullName));
        if (!target.StartsWith(full)) throw new Exception("archive invalide");
        if (entry.FullName.EndsWith("/")) { Directory.CreateDirectory(target); continue; }
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        using (var input = entry.Open()) using (var output = File.Create(target)) input.CopyTo(output);
        if (Environment.TickCount - last < 80) continue;
        last = Environment.TickCount;
        Step((double)i / archive.Entries.Count, what + " : installation des fichiers");
      }
    }
  }

  static void Background(ThreadStart run) { new Thread(run) { IsBackground = true }.Start(); }
  void Ui(Action a) { try { if (!IsDisposed) BeginInvoke(a); } catch (InvalidOperationException) { } }

  protected override void OnFormClosing(FormClosingEventArgs e) {
    if (mode == Mode.Busy && progress >= 0 && e.CloseReason == CloseReason.UserClosing &&
        MessageBox.Show(this, "Une installation est en cours. Quitter quand même ?", "Kanibal", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) e.Cancel = true;
    base.OnFormClosing(e);
  }
}
