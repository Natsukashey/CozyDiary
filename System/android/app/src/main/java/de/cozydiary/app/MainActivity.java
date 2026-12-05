package de.cozydiary.app;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.provider.Settings;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.fragment.app.FragmentActivity;
import androidx.webkit.WebViewAssetLoader;

import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;

import de.cozydiary.core.GitHubUpdate;
import de.cozydiary.core.Json;
import de.cozydiary.core.SyncClient;
import de.cozydiary.core.Vault;

public class MainActivity extends FragmentActivity {
    private static final String APP_VERSION = "1.7";
    private static final String FOREIGN_MSG = "Auf dem PC liegt ein anderes Tagebuch als auf diesem Handy – deshalb wurde nicht gekoppelt. "
        + "Ist das PC-Tagebuch noch leer, exportiere hier unter „Mehr“ ein Backup und spiele es am PC über „Aus Backup wiederherstellen“ ein; danach koppeln. "
        + "Zwei volle Tagebücher lassen sich (noch) nicht zusammenführen.";
    private static final String START_URL = "https://appassets.androidplatform.net/assets/www/index.html";
    private static final Object ASYNC = new Object();

    private WebView web;
    private Vault vault;
    private SyncClient sync;
    private SharedPreferences prefs;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final ExecutorService syncExec = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private long pausedAt = 0;
    private boolean externalFlow = false; // Fotoauswahl/Scanner/Fingerabdruck -> nicht automatisch sperren
    private String pendingPhotoId = null;
    private String pendingPhotoDate = null;
    private ActivityResultLauncher<PickVisualMediaRequest> photoPicker;
    private ActivityResultLauncher<String> backupExport;
    private ActivityResultLauncher<String[]> backupImport;
    private String pendingBackupId = null;
    private final Map<String, Long> adoptSkip = new HashMap<>(); // PCs mit anderem Tagebuch: kurz nicht mehr fragen

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Kein Screenshot, kein Vorschaubild im App-Wechsler
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);

        vault = Shared.vault(this);
        sync = Shared.sync(this);
        prefs = getSharedPreferences("settings", MODE_PRIVATE);
        BgSyncJob.update(this);
        Shared.onBackgroundChange = () -> js("window.__cozyBgChanged && window.__cozyBgChanged()");

        photoPicker = registerForActivityResult(new ActivityResultContracts.PickVisualMedia(), this::onPhotoPicked);
        backupExport = registerForActivityResult(new ActivityResultContracts.CreateDocument("application/octet-stream"), this::onExportTarget);
        backupImport = registerForActivityResult(new ActivityResultContracts.OpenDocument(), this::onImportSource);

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/photo/", this::servePhoto)
            .build();

        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setDomStorageEnabled(false);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse r = loader.shouldInterceptRequest(request.getUrl());
                return r != null ? r : notFound(); // nichts aus dem Internet laden
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true; // keine Navigation weg von der App
            }
        });
        web.addJavascriptInterface(new Bridge(), "CozyNative");
        setContentView(web);
        web.loadUrl(START_URL);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                web.evaluateJavascript("window.__cozyBack ? window.__cozyBack() : false", v -> {
                    if (!"true".equals(v)) moveTaskToBack(true);
                });
            }
        });
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    /** /photo/thumb/<id> bzw. /photo/full/<id> – entschlüsselt direkt aus dem Tresor. */
    private WebResourceResponse servePhoto(@NonNull String path) {
        String[] p = path.split("/");
        if (p.length != 2) return notFound();
        byte[] data = vault.photoBytes(p[1], "thumb".equals(p[0]));
        if (data == null) return notFound();
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        return new WebResourceResponse("image/jpeg", null, 200, "OK", h, new ByteArrayInputStream(data));
    }

    // ================= Lebenszyklus & automatische Sperre =================
    @Override
    protected void onPause() {
        super.onPause();
        pausedAt = SystemClock.elapsedRealtime();
        js("window.__cozyPause && window.__cozyPause()");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (externalFlow) {
            externalFlow = false;
            return;
        }
        if (pausedAt == 0) return;
        long mins = prefs.getLong("autolock_minutes", 1);
        long away = SystemClock.elapsedRealtime() - pausedAt;
        if (vault.isUnlocked() && mins >= 0 && away >= mins * 60_000L) {
            io.execute(() -> {
                vault.lock();
                js("window.__cozyLocked && window.__cozyLocked('Automatisch gesperrt')");
            });
        } else {
            js("window.__cozyResume && window.__cozyResume()");
        }
    }

    @Override
    protected void onDestroy() {
        Shared.onBackgroundChange = null;
        vault.lock();
        io.shutdown();
        syncExec.shutdown();
        super.onDestroy();
    }

    private void js(String code) {
        main.post(() -> {
            if (web != null) web.evaluateJavascript(code, null);
        });
    }

    private void resolve(String id, Object result) {
        js("window.__nativeResolve(" + Json.stringify(id) + "," + Json.stringify(result) + ")");
    }

    private static Map<String, Object> ok() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ok", true);
        return m;
    }

    private static Map<String, Object> err(String msg) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ok", false);
        m.put("error", msg);
        return m;
    }

    // ================= Brücke zur Oberfläche =================
    private class Bridge {
        @JavascriptInterface
        public void call(String id, String method, String argsJson) {
            boolean net = "sync".equals(method) || "check_update".equals(method) || "install_update".equals(method)
                || method.startsWith("adopt_") || "install_update_github".equals(method);
            ExecutorService ex = net ? syncExec : io;
            ex.execute(() -> {
                Object res;
                try {
                    Map<String, Object> a = argsJson == null || argsJson.isEmpty() ? new LinkedHashMap<>() : Json.obj(argsJson);
                    res = dispatch(id, method, a);
                } catch (Vault.CorruptEntryException e) {
                    Map<String, Object> m = err(e.getMessage());
                    m.put("corrupt", true);
                    res = m;
                } catch (IllegalStateException e) {
                    Map<String, Object> m = err(e.getMessage() == null ? "Fehler" : e.getMessage());
                    if (!vault.isUnlocked()) m.put("locked", true);
                    res = m;
                } catch (SyncClient.SyncException | java.io.IOException e) {
                    res = err(e.getMessage() == null ? "Fehler" : e.getMessage());
                } catch (Throwable t) {
                    res = err(t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()));
                }
                if (res != ASYNC) resolve(id, res);
            });
        }
    }

    private Object dispatch(String id, String method, Map<String, Object> a) throws Exception {
        switch (method) {
            case "status": {
                Map<String, Object> m = ok();
                m.put("version", APP_VERSION);
                m.put("has_meta", vault.hasMeta());
                m.put("unlocked", vault.isUnlocked());
                m.put("sync", sync.info());
                m.put("bio_available", bioAvailable());
                m.put("bio_enabled", SecureStore.bioEnabled(this));
                m.put("today", Vault.today());
                m.put("prompts", Arrays.asList((Object[]) Vault.DAILY_PROMPTS));
                m.put("settings", settings());
                m.put("min_pw", (long) Vault.MIN_PASSWORD_LEN);
                m.put("last_backup", prefs.getLong("last_backup", 0));
                return m;
            }
            // ---------- Solo-Modus: Tagebuch am Handy ----------
            case "create_vault": {
                try {
                    Map<String, Object> m = ok();
                    m.put("recovery_key", vault.createVault(Json.str(a, "password")));
                    return m;
                } catch (Vault.WrongPasswordException e) {
                    return err(e.getMessage());
                }
            }
            case "change_password": {
                if (sync.isPaired()) return err("Dieses Handy ist mit dem PC gekoppelt – bitte das Passwort am PC ändern.");
                try {
                    vault.changePassword(Json.str(a, "current"), Json.str(a, "new"));
                    SecureStore.clearBio(this); // Fingerabdruck danach einmal neu einrichten
                    return ok();
                } catch (Vault.WrongPasswordException e) {
                    Thread.sleep(600);
                    return err(e.getMessage());
                }
            }
            case "regen_recovery": {
                if (sync.isPaired()) return err("Dieses Handy ist mit dem PC gekoppelt – bitte am PC erneuern.");
                try {
                    Map<String, Object> m = ok();
                    m.put("recovery_key", vault.regenerateRecovery(Json.str(a, "password")));
                    return m;
                } catch (Vault.WrongPasswordException e) {
                    Thread.sleep(600);
                    return err(e.getMessage());
                }
            }
            case "reset_recovery": {
                if (sync.isPaired()) return err("Gekoppelt – bitte das neue Passwort am PC vergeben.");
                try {
                    Map<String, Object> m = ok();
                    m.put("recovery_key", vault.resetWithRecovery(Json.str(a, "key"), Json.str(a, "new")));
                    SecureStore.clearBio(this);
                    return m;
                } catch (Vault.WrongPasswordException e) {
                    Thread.sleep(600);
                    return err(e.getMessage());
                }
            }
            case "get_recurring": {
                Map<String, Object> m = ok();
                m.put("recurring", vault.getRecurring());
                return m;
            }
            case "save_recurring": {
                Map<String, Object> m = ok();
                m.put("recurring", vault.saveRecurring(Json.list(a, "items")));
                return m;
            }
            case "export_backup": {
                if (!vault.hasMeta()) return err("Kein Tagebuch vorhanden.");
                pendingBackupId = id;
                String name = "CozyDiary_Backup_" + Vault.today() + ".cozybackup";
                main.post(() -> { externalFlow = true; backupExport.launch(name); });
                return ASYNC;
            }
            case "import_backup": {
                pendingBackupId = id;
                main.post(() -> { externalFlow = true; backupImport.launch(new String[]{"*/*"}); });
                return ASYNC;
            }
            case "get_settings": {
                Map<String, Object> m = ok();
                m.put("settings", settings());
                return m;
            }
            case "set_settings": {
                SharedPreferences.Editor e = prefs.edit();
                if (a.containsKey("theme")) e.putString("theme", Json.str(a, "theme"));
                if (a.containsKey("font_size")) e.putString("font_size", Json.str(a, "font_size"));
                if (a.containsKey("autolock_minutes")) e.putLong("autolock_minutes", Json.lng(a, "autolock_minutes", 1));
                if (a.containsKey("show_prompts")) e.putBoolean("show_prompts", Json.bool(a, "show_prompts"));
                if (a.containsKey("bio_ask")) e.putBoolean("bio_ask", Json.bool(a, "bio_ask"));
                if (a.containsKey("bg_sync")) e.putBoolean("bg_sync", Json.bool(a, "bg_sync"));
                for (String k : new String[]{"editor_font", "ink_color", "line_spacing", "paper"}) {
                    if (a.containsKey(k)) e.putString(k, Json.str(a, k));
                }
                if (a.containsKey("spellcheck")) e.putBoolean("spellcheck", Json.bool(a, "spellcheck"));
                if (a.containsKey("live_format")) e.putBoolean("live_format", Json.bool(a, "live_format"));
                if (a.containsKey("online_updates")) e.putBoolean("online_updates", Json.bool(a, "online_updates"));
                e.commit();
                BgSyncJob.update(this);
                return ok();
            }
            // ---------- Koppeln & Abgleich ----------
            case "pair_scan": {
                main.post(() -> startScan(id));
                return ASYNC;
            }
            case "pair_manual": {
                try {
                    Map<String, Object> r = sync.pairManual(Json.str(a, "host"), (int) Json.lng(a, "port", 47913), Json.str(a, "code"), deviceName(), vault.vaultUid());
                    BgSyncJob.update(this);
                    return r;
                } catch (SyncClient.SyncException e) {
                    return err("FOREIGN_VAULT".equals(e.getMessage()) ? FOREIGN_MSG : e.getMessage());
                }
            }
            case "sync": {
                if (!sync.isPaired()) return err("Noch nicht mit dem PC gekoppelt.");
                Map<String, Object> r = sync.sync(vault).toMap();
                BgSyncJob.update(this);
                return r;
            }
            // ---------- Übernahme durch einen neuen PC (Notfall-Schlüssel) ----------
            case "adopt_probe": {
                Map<String, Object> m = ok();
                m.put("found", false);
                if (sync.isPaired() || !vault.isUnlocked() || !vault.hasMeta()) return m;
                Map<String, Object> pc = SyncClient.discoverAdopt();
                if (pc == null) return m;
                String pcId = Json.str(pc, "pc_id");
                Long skip = adoptSkip.get(pcId);
                if (skip != null && SystemClock.elapsedRealtime() < skip) return m;
                Map<String, Object> hello;
                try {
                    hello = sync.adoptHello(vault, pc, deviceName());
                } catch (SyncClient.SyncException e) {
                    adoptSkip.put(pcId, SystemClock.elapsedRealtime() + 5 * 60_000L);
                    return m;
                }
                if (hello == null) { // anderes Tagebuch -> diesen PC eine Weile in Ruhe lassen
                    adoptSkip.put(pcId, SystemClock.elapsedRealtime() + 5 * 60_000L);
                    return m;
                }
                m.put("found", true);
                m.put("pc_name", Json.str(hello, "pc_name"));
                return m;
            }
            case "adopt_accept": {
                Map<String, Object> r = sync.adoptAccept(vault).toMap();
                BgSyncJob.update(this);
                return r;
            }
            case "adopt_decline": {
                sync.adoptDecline();
                return ok();
            }
            // ---------- App-Update vom PC ----------
            case "check_update": {
                // Zwei Quellen: der gekoppelte PC (WLAN) und – für Handy-only – GitHub-Releases
                Map<String, Object> m = ok();
                m.put("current", APP_VERSION);
                m.put("available", false);
                long best = currentVersionCode();
                if (sync.isPaired()) {
                    try {
                        Map<String, Object> info = sync.appInfo();
                        long remote = Json.lng(info, "version_code", 0);
                        if (Json.bool(info, "available") && remote > best) {
                            best = remote;
                            m.put("available", true);
                            m.put("source", "pc");
                            m.put("version_name", Json.str(info, "version_name"));
                            m.put("size", Json.lng(info, "size", 0));
                        }
                    } catch (Exception ignored) {
                        // PC gerade nicht erreichbar
                    }
                }
                Map<String, Object> gh = githubInfo(Json.bool(a, "manual"));
                if (gh != null && Json.lng(gh, "version_code", 0) > best) {
                    m.put("available", true);
                    m.put("source", "github");
                    m.put("version_name", Json.str(gh, "version_name"));
                    m.put("size", Json.lng(gh, "size", 0));
                    m.put("notes", Json.str(gh, "notes"));
                }
                if (ghError != null && Json.bool(a, "manual")) m.put("online_error", ghError);
                return m;
            }
            case "install_update_github": {
                Map<String, Object> gh = githubInfo(false);
                if (gh == null || Json.lng(gh, "version_code", 0) <= currentVersionCode()) return err("Kein neueres Update gefunden.");
                File dir = new File(getCacheDir(), "updates");
                dir.mkdirs();
                File apk = new File(dir, "CozyDiary-update.apk");
                try {
                    GitHubUpdate.download(Json.str(gh, "apk_url"), Json.lng(gh, "size", 0), Json.str(gh, "sha256"), apk);
                } catch (java.io.IOException e) {
                    return err("Download fehlgeschlagen: " + e.getMessage());
                }
                if (!sameSigner(apk)) {
                    apk.delete();
                    return err("Diese Datei stammt nicht vom selben Herausgeber wie deine App – aus Sicherheitsgründen nicht installiert.");
                }
                return launchInstaller(apk);
            }
            case "install_update": {
                Map<String, Object> info = sync.appInfo();
                if (!(Json.bool(info, "available") && Json.lng(info, "version_code", 0) > currentVersionCode())) {
                    return err("Kein neueres Update am PC.");
                }
                File dir = new File(getCacheDir(), "updates");
                dir.mkdirs();
                File apk = new File(dir, "CozyDiary-update.apk");
                sync.downloadApp(apk, Json.str(info, "sha256"));
                return launchInstaller(apk);
            }
            case "unpair": {
                sync.unpair();
                BgSyncJob.update(this);
                return ok();
            }
            case "reset_local": {
                vault.lock();
                sync.unpair();
                BgSyncJob.update(this);
                SecureStore.clearBio(this);
                deleteTree(new File(getFilesDir(), "data"));
                return ok();
            }
            // ---------- Entsperren ----------
            case "unlock": {
                try {
                    byte[] k = vault.unlockWithPassword(Json.str(a, "password"));
                    Arrays.fill(k, (byte) 0);
                    return ok();
                } catch (Vault.WrongPasswordException e) {
                    Thread.sleep(600);
                    return err(e.getMessage());
                }
            }
            case "unlock_recovery": {
                try {
                    byte[] k = vault.unlockWithRecovery(Json.str(a, "key"));
                    Arrays.fill(k, (byte) 0);
                    return ok();
                } catch (Vault.WrongPasswordException e) {
                    return err(e.getMessage());
                }
            }
            case "unlock_bio": {
                main.post(() -> startBioUnlock(id));
                return ASYNC;
            }
            case "enable_bio": {
                if (!vault.isUnlocked()) return err("Tagebuch ist gesperrt.");
                main.post(() -> startBioEnroll(id));
                return ASYNC;
            }
            case "disable_bio": {
                SecureStore.clearBio(this);
                return ok();
            }
            case "lock": {
                vault.lock();
                return ok();
            }
            // ---------- Tagebuch ----------
            case "get_index": {
                Map<String, Object> m = ok();
                m.put("index", vault.getIndex());
                return m;
            }
            case "get_entry":
                return vault.getEntryForUi(Json.str(a, "date"));
            case "save_entry": {
                String base = a.get("base_etag") == null ? null : Json.str(a, "base_etag");
                return vault.saveEntry(Json.str(a, "date"), Json.map(a.get("payload")), base);
            }
            case "search": {
                Map<String, Object> m = ok();
                m.put("results", vault.search(Json.str(a, "query"), Json.str(a, "mood")));
                return m;
            }
            case "add_photo": {
                if (!vault.isUnlocked()) return err("Tagebuch ist gesperrt.");
                pendingPhotoId = id;
                pendingPhotoDate = Json.str(a, "date");
                main.post(() -> {
                    externalFlow = true;
                    photoPicker.launch(new PickVisualMediaRequest.Builder()
                        .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                        .build());
                });
                return ASYNC;
            }
            // ---------- Aufgaben ----------
            case "get_tasks": {
                Map<String, Object> m = ok();
                m.put("tasks", vault.getTasks());
                return m;
            }
            case "add_task": {
                Map<String, Object> m = ok();
                m.put("tasks", vault.addTask(Json.str(a, "text"), Json.str(a, "due")));
                return m;
            }
            case "update_task": {
                Map<String, Object> m = ok();
                Map<String, Object> f = Json.map(a.get("fields"));
                m.put("tasks", vault.updateTask(Json.str(a, "id"), f == null ? new LinkedHashMap<>() : f));
                return m;
            }
            case "delete_task": {
                Map<String, Object> m = ok();
                m.put("tasks", vault.deleteTask(Json.str(a, "id")));
                return m;
            }
            case "delete_photo": {
                Map<String, Object> m = ok();
                m.put("etag", vault.deletePhoto(Json.str(a, "date"), Json.str(a, "id")));
                return m;
            }
            case "set_caption": {
                Map<String, Object> m = ok();
                m.put("etag", vault.setPhotoCaption(Json.str(a, "date"), Json.str(a, "id"), Json.str(a, "caption")));
                return m;
            }
            default:
                return err("Unbekannte Aktion: " + method);
        }
    }

    @SuppressWarnings("deprecation")
    // ---------- App-Updates über GitHub ----------
    private volatile String ghError;

    /** Neuestes GitHub-Release (zwischengespeichert, höchstens alle 20 Stunden neu – außer manuell). */
    private Map<String, Object> githubInfo(boolean manual) {
        ghError = null;
        if (!prefs.getBoolean("online_updates", true)) return null;
        long now = System.currentTimeMillis();
        String cached = prefs.getString("gh_cache", "");
        long checked = prefs.getLong("gh_checked", 0);
        if (!manual && !cached.isEmpty() && now - checked < 20L * 3600 * 1000) {
            try {
                return Json.obj(cached);
            } catch (Exception ignored) {
                // neu abfragen
            }
        }
        if (!manual && now - checked < 20L * 3600 * 1000) return null; // letzter Versuch ohne Ergebnis: nicht dauernd fragen
        try {
            Map<String, Object> gh = GitHubUpdate.latest();
            prefs.edit().putString("gh_cache", gh == null ? "" : Json.stringify(gh)).putLong("gh_checked", now).apply();
            return gh;
        } catch (Exception e) {
            ghError = e.getMessage() == null ? "Keine Verbindung." : e.getMessage();
            prefs.edit().putLong("gh_checked", now).apply();
            return null;
        }
    }

    /** Gleicher Paketname und gleicher Signier-Schlüssel wie die installierte App? */
    @SuppressWarnings("deprecation")
    private boolean sameSigner(File apk) {
        try {
            PackageManager pm = getPackageManager();
            int flag = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo theirs = pm.getPackageArchiveInfo(apk.getPath(), flag);
            PackageInfo mine = pm.getPackageInfo(getPackageName(), flag);
            if (theirs == null || !getPackageName().equals(theirs.packageName)) return false;
            Signature[] a, b;
            if (Build.VERSION.SDK_INT >= 28) {
                if (theirs.signingInfo == null || mine.signingInfo == null) return false;
                a = theirs.signingInfo.getApkContentsSigners();
                b = mine.signingInfo.getApkContentsSigners();
            } else {
                a = theirs.signatures;
                b = mine.signatures;
            }
            if (a == null || b == null || a.length == 0) return false;
            java.util.Set<String> sa = new java.util.HashSet<>(), sb = new java.util.HashSet<>();
            for (Signature s : a) sa.add(s.toCharsString());
            for (Signature s : b) sb.add(s.toCharsString());
            return sa.equals(sb);
        } catch (Exception e) {
            return false;
        }
    }

    /** Android-Installer öffnen (Android fragt selbst noch einmal „Installieren?“). */
    private Map<String, Object> launchInstaller(File apk) {
        if (!getPackageManager().canRequestPackageInstalls()) {
            main.post(() -> {
                externalFlow = true;
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            });
            Map<String, Object> m = err("Bitte bei „Apps aus dieser Quelle zulassen“ den Schalter einschalten, dann zurück und erneut auf „Installieren“ tippen.");
            m.put("need_permission", true);
            return m;
        }
        main.post(() -> {
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".files", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            externalFlow = true;
            startActivity(i);
        });
        return ok();
    }

    private long currentVersionCode() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private Map<String, Object> settings() {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("theme", prefs.getString("theme", "cream_pastel"));
        s.put("font_size", prefs.getString("font_size", "normal"));
        s.put("autolock_minutes", prefs.getLong("autolock_minutes", 1));
        s.put("show_prompts", prefs.getBoolean("show_prompts", true));
        s.put("bio_ask", prefs.getBoolean("bio_ask", true));
        s.put("bg_sync", prefs.getBoolean("bg_sync", true));
        s.put("editor_font", prefs.getString("editor_font", "standard"));
        s.put("ink_color", prefs.getString("ink_color", "default"));
        s.put("line_spacing", prefs.getString("line_spacing", "normal"));
        s.put("paper", prefs.getString("paper", "plain"));
        s.put("spellcheck", prefs.getBoolean("spellcheck", true));
        s.put("live_format", prefs.getBoolean("live_format", true));
        s.put("online_updates", prefs.getBoolean("online_updates", true));
        return s;
    }

    private String deviceName() {
        String m = Build.MODEL == null ? "Android" : Build.MODEL;
        return m.length() > 40 ? m.substring(0, 40) : m;
    }

    private static void deleteTree(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }

    // ================= Fotos =================
    private void onPhotoPicked(Uri uri) {
        final String id = pendingPhotoId, date = pendingPhotoDate;
        pendingPhotoId = null;
        if (id == null) return;
        if (uri == null) {
            Map<String, Object> m = err("abgebrochen");
            m.put("cancelled", true);
            resolve(id, m);
            return;
        }
        io.execute(() -> {
            try {
                byte[][] jpg = PhotoUtil.process(getContentResolver(), uri);
                resolve(id, vault.addPhoto(date, jpg[0], jpg[1]));
            } catch (Throwable t) {
                resolve(id, err("Foto konnte nicht hinzugefügt werden: " + t.getMessage()));
            }
        });
    }

    // ================= Backup über den Android-Dateidialog =================
    private void onExportTarget(Uri uri) {
        final String id = pendingBackupId;
        pendingBackupId = null;
        if (id == null) return;
        if (uri == null) { Map<String, Object> m = err("abgebrochen"); m.put("cancelled", true); resolve(id, m); return; }
        io.execute(() -> {
            try (java.io.OutputStream os = getContentResolver().openOutputStream(uri)) {
                if (os == null) throw new java.io.IOException("Ziel nicht beschreibbar");
                int n = vault.exportBackup(os);
                long now = System.currentTimeMillis() / 1000;
                prefs.edit().putLong("last_backup", now).apply();
                Map<String, Object> m = ok();
                m.put("files", (long) n);
                m.put("last_backup", now);
                resolve(id, m);
            } catch (Exception e) {
                resolve(id, err("Backup fehlgeschlagen: " + e.getMessage()));
            }
        });
    }

    private void onImportSource(Uri uri) {
        final String id = pendingBackupId;
        pendingBackupId = null;
        if (id == null) return;
        if (uri == null) { Map<String, Object> m = err("abgebrochen"); m.put("cancelled", true); resolve(id, m); return; }
        io.execute(() -> {
            String before = vault.vaultUid();
            try (java.io.InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new java.io.IOException("Datei nicht lesbar");
                File safety = new File(new File(getFilesDir(), "backups"), "vor_import.cozybackup");
                int n = vault.importBackup(in, safety);
                SecureStore.clearBio(this); // gehörte zum vorherigen Stand
                boolean unpaired = false;
                if (sync.isPaired() && !vault.vaultUid().equals(before)) { sync.unpair(); unpaired = true; BgSyncJob.update(this); }
                Map<String, Object> m = ok();
                m.put("files", (long) n);
                m.put("unpaired", unpaired);
                resolve(id, m);
            } catch (Exception e) {
                resolve(id, err(e.getMessage() == null ? "Import fehlgeschlagen" : e.getMessage()));
            }
        });
    }

    // ================= QR-Code scannen =================
    private void startScan(String id) {
        GmsBarcodeScannerOptions opts = new GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .build();
        GmsBarcodeScanner scanner = GmsBarcodeScanning.getClient(this, opts);
        externalFlow = true;
        scanner.startScan()
            .addOnSuccessListener(code -> {
                String raw = code.getRawValue();
                io.execute(() -> {
                    try {
                        resolve(id, sync.pair(raw == null ? "" : raw, deviceName(), vault.vaultUid()));
                        BgSyncJob.update(this);
                    } catch (SyncClient.SyncException e) {
                        resolve(id, err("FOREIGN_VAULT".equals(e.getMessage()) ? FOREIGN_MSG : e.getMessage()));
                    }
                });
            })
            .addOnCanceledListener(() -> {
                Map<String, Object> m = err("abgebrochen");
                m.put("cancelled", true);
                resolve(id, m);
            })
            .addOnFailureListener(e -> resolve(id, err("Scanner nicht verfügbar (" + e.getMessage() + ") – bitte Code manuell eingeben.")));
    }

    // ================= Fingerabdruck =================
    private boolean bioAvailable() {
        return BiometricManager.from(this).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            == BiometricManager.BIOMETRIC_SUCCESS;
    }

    private BiometricPrompt.PromptInfo promptInfo(String title) {
        return new BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle("CozyDiary")
            .setNegativeButtonText("Passwort verwenden")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .build();
    }

    private void startBioEnroll(String id) {
        try {
            SecureStore.deleteKey(SecureStore.BIO_ALIAS);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, SecureStore.getOrCreateKey(SecureStore.BIO_ALIAS, true));
            externalFlow = true;
            new BiometricPrompt(this, ContextCompat.getMainExecutor(this), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    io.execute(() -> {
                        byte[] mk = vault.keyForBiometrics();
                        try {
                            if (mk == null) { resolve(id, err("Tagebuch ist gesperrt.")); return; }
                            Cipher cc = result.getCryptoObject().getCipher();
                            byte[] ct = cc.doFinal(mk);
                            SecureStore.saveBio(MainActivity.this, cc.getIV(), ct);
                            resolve(id, ok());
                        } catch (Exception e) {
                            resolve(id, err("Fingerabdruck konnte nicht eingerichtet werden."));
                        } finally {
                            if (mk != null) Arrays.fill(mk, (byte) 0);
                        }
                    });
                }

                @Override
                public void onAuthenticationError(int code, @NonNull CharSequence msg) {
                    Map<String, Object> m = err(String.valueOf(msg));
                    m.put("cancelled", true);
                    resolve(id, m);
                }
            }).authenticate(promptInfo("Fingerabdruck einrichten"), new BiometricPrompt.CryptoObject(c));
        } catch (Exception e) {
            resolve(id, err("Fingerabdruck nicht verfügbar: " + e.getMessage()));
        }
    }

    private void startBioUnlock(String id) {
        if (!SecureStore.bioEnabled(this)) {
            resolve(id, err("Fingerabdruck ist nicht eingerichtet."));
            return;
        }
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, SecureStore.getOrCreateKey(SecureStore.BIO_ALIAS, true),
                new GCMParameterSpec(128, SecureStore.bioIv(this)));
            externalFlow = true;
            new BiometricPrompt(this, ContextCompat.getMainExecutor(this), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    io.execute(() -> {
                        byte[] mk = null;
                        try {
                            mk = result.getCryptoObject().getCipher().doFinal(SecureStore.bioCt(MainActivity.this));
                            vault.unlockWithKey(mk);
                            resolve(id, ok());
                        } catch (Exception e) {
                            SecureStore.clearBio(MainActivity.this);
                            resolve(id, err("Fingerabdruck-Entsperren ging nicht – bitte Passwort eingeben."));
                        } finally {
                            if (mk != null) Arrays.fill(mk, (byte) 0);
                        }
                    });
                }

                @Override
                public void onAuthenticationError(int code, @NonNull CharSequence msg) {
                    Map<String, Object> m = err(String.valueOf(msg));
                    m.put("cancelled", true);
                    resolve(id, m);
                }
            }).authenticate(promptInfo("CozyDiary entsperren"), new BiometricPrompt.CryptoObject(c));
        } catch (KeyPermanentlyInvalidatedException e) {
            SecureStore.clearBio(this);
            resolve(id, err("Neue Fingerabdrücke wurden registriert – bitte einmal mit Passwort entsperren und neu einrichten."));
        } catch (Exception e) {
            resolve(id, err("Fingerabdruck nicht verfügbar: " + e.getMessage()));
        }
    }

}
