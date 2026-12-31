package de.cozydiary.core;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Der Tresor auf dem Handy – gleiches Dateiformat und gleiche Regeln wie crypto_vault.py am PC.
 * Alle öffentlichen Methoden sind synchronisiert (Oberfläche und Sync laufen in eigenen Threads).
 */
public class Vault {
    public static class WrongPasswordException extends Exception {
        public WrongPasswordException(String m) { super(m); }
    }

    public static class CorruptEntryException extends Exception {
        public final String date;
        public CorruptEntryException(String date) { super("Der Eintrag vom " + date + " ist beschädigt."); this.date = date; }
    }

    public static final Pattern DATE_RE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");
    private static final Pattern ENTRY_FILE = Pattern.compile("^(\\d{4}-\\d{2}-\\d{2})\\.enc$");
    private static final Pattern PHOTO_ID = Pattern.compile("^ph_[A-Za-z0-9_]{4,60}$");

    public static final String[] DAILY_PROMPTS = {
        "Was hat dich heute kurz zum Lächeln gebracht?",
        "Wofür bist du heute besonders dankbar?",
        "Welcher kleine Moment heute verdient es, nicht vergessen zu werden?",
        "Was hat dir heute Energie gegeben – und was hat Kraft gekostet?",
        "Worauf freust du dich in den nächsten Tagen?",
        "Was hast du heute gut gemacht, auch wenn es nur eine Kleinigkeit war?",
        "Wenn heute ein Buchkapitel wäre – wie würde die Überschrift lauten?",
        "Welcher Gedanke begleitet dich heute Abend ins Bett?",
        "Mit wem hattest du heute einen schönen Austausch?",
        "Was möchtest du morgen bewusst anders oder entspannter angehen?",
        "Welcher Duft, welches Geräusch oder welches Licht ist dir heute aufgefallen?",
        "Was hat dich heute überrascht?",
        "Worüber musstest du heute wirklich lachen oder schmunzeln?",
        "Welcher Song, welches Video oder welches Gespräch hat deine Laune heute gehoben?",
        "Was hat sich heute einfach leicht und unbeschwert angefühlt?",
        "Wenn du einen Moment von heute noch einmal erleben könntest – welcher wäre es?",
        "Was war heute dein gemütlichster Augenblick?",
        "Welches kleine Detail hat deinen Tag heute ein Stück schöner gemacht?",
        "Was hat dir heute besonders gut geschmeckt oder gutgetan?",
        "Wobei hast du heute kurz die Zeit vergessen?",
        "Was würdest du deinem Ich von vor einem Jahr gerne über heute erzählen?",
        "Welche drei Wörter beschreiben das Beste an deinem heutigen Tag?",
        "Welche Person hat deinen Tag heute – vielleicht sogar unbewusst – besser gemacht?",
        "Welche Selbstverständlichkeit im Alltag verdient heute mal bewusst Wertschätzung?",
        "Was hat heute einfach funktioniert, ohne dass du dir Sorgen machen musstest?",
        "Für welche Eigenschaft an dir selbst bist du heute dankbar?",
        "Welcher kleine Komfort (warmes Bett, Kaffee, Ruhe …) hat dir heute besonders gutgetan?",
        "Wem würdest du heute gerne einfach mal „Danke“ sagen – und wofür?",
        "Welche Erfahrung aus der Vergangenheit hilft dir heute noch weiter?",
        "Was in deinem Leben fühlt sich gerade richtig und gut an?",
        "Welches unerwartete Glück oder kleine Entgegenkommen hattest du heute?",
        "Wofür wird dein zukünftiges Ich dir heute dankbar sein?",
        "Welches Gefühl war heute am stärksten – und woher kam es?",
        "Was beschäftigt dich gerade im Hinterkopf, das du noch nicht ausgesprochen hast?",
        "Wann hast du dich heute wirklich wie du selbst gefühlt?",
        "Was brauchst du gerade eigentlich am meisten (Ruhe, Nähe, Klarheit, Abwechslung)?",
        "Worüber machst du dir gerade Gedanken, das in einem Jahr wahrscheinlich egal ist?",
        "Gab es heute einen Moment, in dem du dich selbst zurückgehalten hast? Warum?",
        "Was möchtest du aus dieser Woche unbedingt loslassen?",
        "Welche Frage an dich selbst stellst du dir in letzter Zeit immer wieder?",
        "Was hat dich heute mehr berührt, als du erwartet hättest?",
        "Wenn heute niemand urteilen würde – was würdest du gerade am liebsten tun oder sagen?",
        "Was war heute unangenehm oder schwer – und du hast es trotzdem gemacht?",
        "Welcher kleine Schritt bringt dich gerade näher an etwas, das dir wichtig ist?",
        "Worauf darfst du heute heimlich ein bisschen stolz sein?",
        "Wo hast du heute eine klare Grenze gesetzt oder gut auf dich geachtet?",
        "Was würdest du diese Woche anpacken, wenn du ein Stück mutiger wärst?",
        "Was hast du heute gelernt – über die Welt oder über dich selbst?",
        "Welchen Fehler oder Rückschlag kannst du heute mit etwas mehr Nachsicht betrachten?",
        "Wovor drückst du dich gerade noch – und was wäre der allerkleinste erste Schritt?",
        "Was hast du vor einiger Zeit noch als schwer empfunden, das dir heute leichter fällt?",
        "Welchen freundlichen Satz würdest du einem guten Freund in deiner heutigen Lage sagen?",
    };

    public final File dataDir;
    public final File entriesDir;
    public final File photosDir;
    private final String deviceTag;
    private byte[] key;
    private final TreeMap<String, Map<String, Object>> index = new TreeMap<>();
    private final Map<String, Map<String, Object>> cache = new LinkedHashMap<>();
    private List<Object> recurring = new ArrayList<>();
    private List<Object> tasks = new ArrayList<>();
    private List<Object> events = new ArrayList<>();
    /** Zuletzt an die Oberfläche gegebene Stände je Tag (etag -> Kopie) für den 3-Wege-Merge. */
    private final Map<String, LinkedHashMap<String, Map<String, Object>>> bases = new LinkedHashMap<>();

    public Vault(File dataDir, String deviceTag) {
        this.dataDir = dataDir;
        this.entriesDir = new File(dataDir, "entries");
        this.photosDir = new File(dataDir, "photos");
        this.deviceTag = deviceTag;
        entriesDir.mkdirs();
        photosDir.mkdirs();
    }

    // ================= Zustand =================
    public synchronized boolean hasMeta() {
        return new File(dataDir, "vault.meta.json").isFile();
    }

    public synchronized boolean isUnlocked() {
        return key != null;
    }

    public synchronized String vaultUid() {
        try {
            return Json.str(readMeta(), "vault_uid");
        } catch (Exception e) {
            return "";
        }
    }

    // ================= Übernahme durch einen neuen PC =================
    /** Der mit dem Notfall-Schlüssel verpackte Tresor-Schlüssel (ohne den Schlüssel selbst nutzlos). */
    public synchronized Map<String, Object> recWrap() throws IOException {
        return Json.map(readMeta().get("rec_wrap"));
    }

    public synchronized byte[] metaBytes() throws IOException {
        return Files.readAllBytes(new File(dataDir, "vault.meta.json").toPath());
    }

    /** HMAC mit dem Tresor-Schlüssel (nur entsperrt) – damit beweisen sich Handy und PC gegenseitig. */
    public synchronized byte[] keyHmac(String msg) {
        if (key == null) throw new IllegalStateException("Tagebuch ist gesperrt.");
        return Crypto.hmacSha256(key, msg.getBytes(StandardCharsets.UTF_8));
    }

    private Map<String, Object> readMeta() throws IOException {
        return Json.obj(new String(Files.readAllBytes(new File(dataDir, "vault.meta.json").toPath()), StandardCharsets.UTF_8));
    }

    /** Entsperren mit dem normalen Passwort. Gibt den Tresor-Schlüssel zurück (für den Fingerabdruck). */
    public byte[] unlockWithPassword(String password) throws WrongPasswordException, IOException {
        Map<String, Object> meta;
        synchronized (this) {
            if (!hasMeta()) throw new IOException("Noch kein Tagebuch vom PC übertragen.");
            meta = readMeta();
        }
        byte[] mk;
        try {
            mk = Crypto.unwrapKey(Json.map(meta.get("pw_wrap")), password, "cozydiary-pw-wrap");
        } catch (Exception e) {
            throw new WrongPasswordException("Passwort stimmt nicht.");
        }
        unlockWithKey(mk);
        return mk.clone();
    }

    /** Entsperren mit dem Notfall-Schlüssel (COZY-XXXX-…). */
    public byte[] unlockWithRecovery(String recoveryKey) throws WrongPasswordException, IOException {
        Map<String, Object> meta;
        synchronized (this) {
            meta = readMeta();
        }
        String norm = recoveryKey == null ? "" : recoveryKey.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        if (norm.startsWith("COZY")) norm = norm.substring(4);
        byte[] mk;
        try {
            mk = Crypto.unwrapKey(Json.map(meta.get("rec_wrap")), norm, "cozydiary-rec-wrap");
        } catch (Exception e) {
            throw new WrongPasswordException("Notfall-Schlüssel ungültig.");
        }
        unlockWithKey(mk);
        return mk.clone();
    }

    // ================= Tresor direkt am Handy (Solo-Modus) =================
    public static final int MIN_PASSWORD_LEN = 8;

    private void writeMeta(Map<String, Object> meta) throws IOException {
        atomicWrite(new File(dataDir, "vault.meta.json"), Json.stringify(meta).getBytes(StandardCharsets.UTF_8));
    }

    private static void checkNewPassword(String pw) throws WrongPasswordException {
        if (pw == null || pw.length() < MIN_PASSWORD_LEN) {
            throw new WrongPasswordException("Bitte wähle ein Passwort mit mindestens " + MIN_PASSWORD_LEN + " Zeichen.");
        }
    }

    /** Legt ein neues, leeres Tagebuch an (gleiches Format wie am PC). Gibt den Notfall-Schlüssel zurück. */
    public String createVault(String password) throws WrongPasswordException, IOException {
        checkNewPassword(password);
        synchronized (this) {
            if (hasMeta()) throw new IOException("Auf diesem Handy gibt es bereits ein Tagebuch.");
        }
        byte[] mk = Crypto.random(32);
        String rec = Crypto.newRecoveryKey();
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("format_version", 2L);
        meta.put("kdf", "argon2id");
        meta.put("cipher", "AES-256-GCM");
        meta.put("created_at", nowIso());
        meta.put("created_on", "android");
        meta.put("vault_uid", Crypto.randomHex(12));
        meta.put("pw_wrap", Crypto.wrapKey(mk, password, "cozydiary-pw-wrap"));
        meta.put("rec_wrap", Crypto.wrapKey(mk, Crypto.normalizeRecovery(rec), "cozydiary-rec-wrap"));
        synchronized (this) {
            key = mk;
            atomicWrite(new File(dataDir, "recurring.enc"), enc(new ArrayList<>(), "recurring"));
            atomicWrite(new File(dataDir, "todos.enc"), enc(new ArrayList<>(), "todos"));
            atomicWrite(new File(dataDir, "events.enc"), enc(new ArrayList<>(), "events"));
            writeMeta(meta); // zuletzt: erst danach gilt das Tagebuch als eingerichtet
            cache.clear();
            recurring = new ArrayList<>();
            tasks = new ArrayList<>();
            events = new ArrayList<>();
            index.clear();
        }
        return rec;
    }

    /** Passwort ändern (Tresor-Schlüssel bleibt gleich, nur die Verpackung ändert sich). */
    public void changePassword(String current, String newPw) throws WrongPasswordException, IOException {
        checkNewPassword(newPw);
        Map<String, Object> meta;
        synchronized (this) { meta = readMeta(); }
        byte[] mk;
        try {
            mk = Crypto.unwrapKey(Json.map(meta.get("pw_wrap")), current, "cozydiary-pw-wrap");
        } catch (Exception e) {
            throw new WrongPasswordException("Aktuelles Passwort ist nicht korrekt.");
        }
        meta.put("pw_wrap", Crypto.wrapKey(mk, newPw, "cozydiary-pw-wrap"));
        meta.put("password_changed_at", nowIso());
        synchronized (this) { writeMeta(meta); }
        Arrays.fill(mk, (byte) 0);
    }

    public String regenerateRecovery(String current) throws WrongPasswordException, IOException {
        Map<String, Object> meta;
        synchronized (this) { meta = readMeta(); }
        byte[] mk;
        try {
            mk = Crypto.unwrapKey(Json.map(meta.get("pw_wrap")), current, "cozydiary-pw-wrap");
        } catch (Exception e) {
            throw new WrongPasswordException("Passwort ist nicht korrekt.");
        }
        String rec = Crypto.newRecoveryKey();
        meta.put("rec_wrap", Crypto.wrapKey(mk, Crypto.normalizeRecovery(rec), "cozydiary-rec-wrap"));
        meta.put("recovery_rotated_at", nowIso());
        synchronized (this) { writeMeta(meta); }
        Arrays.fill(mk, (byte) 0);
        return rec;
    }

    /** Passwort vergessen: mit Notfall-Schlüssel entsperren, neues Passwort + neuen Notfall-Schlüssel setzen. */
    public String resetWithRecovery(String recoveryKey, String newPw) throws WrongPasswordException, IOException {
        checkNewPassword(newPw);
        Map<String, Object> meta;
        synchronized (this) { meta = readMeta(); }
        byte[] mk;
        try {
            mk = Crypto.unwrapKey(Json.map(meta.get("rec_wrap")), Crypto.normalizeRecovery(recoveryKey), "cozydiary-rec-wrap");
        } catch (Exception e) {
            throw new WrongPasswordException("Notfall-Schlüssel ungültig.");
        }
        String rec = Crypto.newRecoveryKey();
        meta.put("pw_wrap", Crypto.wrapKey(mk, newPw, "cozydiary-pw-wrap"));
        meta.put("rec_wrap", Crypto.wrapKey(mk, Crypto.normalizeRecovery(rec), "cozydiary-rec-wrap"));
        meta.put("password_reset_at", nowIso());
        synchronized (this) { writeMeta(meta); }
        unlockWithKey(mk);
        Arrays.fill(mk, (byte) 0);
        return rec;
    }

    // ================= Routinen verwalten =================
    public synchronized List<Object> getRecurring() {
        requireUnlocked();
        return Json.copy(recurring);
    }

    public synchronized List<Object> saveRecurring(List<Object> items) throws IOException {
        requireUnlocked();
        List<Object> clean = new ArrayList<>();
        for (Object o : items) {
            Map<String, Object> it = Json.map(o);
            if (it == null) continue;
            String txt = Json.str(it, "text").trim();
            if (txt.isEmpty()) continue;
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("id", Json.str(it, "id").isEmpty() ? "rec_" + Crypto.randomHex(4) : Json.str(it, "id"));
            r.put("text", txt.length() > 140 ? txt.substring(0, 140) : txt);
            String freq = Json.str(it, "freq");
            r.put("freq", Arrays.asList("daily", "weekdays", "weekends", "weekly").contains(freq) ? freq : "daily");
            r.put("weekday", Math.max(0, Math.min(6, Json.lng(it, "weekday", 0))));
            r.put("priority", "normal");
            r.put("active", !it.containsKey("active") || Json.bool(it, "active"));
            clean.add(r);
        }
        atomicWrite(new File(dataDir, "recurring.enc"), enc(clean, "recurring"));
        recurring = clean;
        return Json.copy(recurring);
    }

    // ================= Verschlüsseltes Backup (.cozybackup, gleiches Format wie am PC) =================
    /** Schreibt den kompletten (verschlüsselten) Tresor als ZIP. Gibt die Anzahl der Dateien zurück. */
    public synchronized int exportBackup(java.io.OutputStream out) throws IOException {
        if (!hasMeta()) throw new IOException("Kein Tagebuch vorhanden.");
        int n = 0;
        try (java.util.zip.ZipOutputStream zip = new java.util.zip.ZipOutputStream(out)) {
            zip.setLevel(0); // verschlüsselte Daten lassen sich nicht komprimieren
            for (File f : backupFiles()) {
                String rel = dataDir.toPath().relativize(f.toPath()).toString().replace(File.separatorChar, '/');
                zip.putNextEntry(new java.util.zip.ZipEntry(rel));
                zip.write(Files.readAllBytes(f.toPath()));
                zip.closeEntry();
                n++;
            }
        }
        return n;
    }

    public synchronized void snapshotBeforeV4() throws IOException {
        if(!hasMeta())return;
        String id=vaultUid().replaceAll("[^a-zA-Z0-9_-]","");
        File target=new File(dataDir.getParentFile(),"before-v4-"+id+".cozybackup");
        if(target.isFile())return;
        File tmp=File.createTempFile("v4-preserve-",".tmp",target.getParentFile());
        try {
            int count=exportBackup(new java.io.FileOutputStream(tmp));
            try(java.util.zip.ZipFile z=new java.util.zip.ZipFile(tmp)){
                if(z.size()!=count || z.getEntry("vault.meta.json")==null)throw new IOException("Sicherung unvollständig");
                for(File file:backupFiles()){
                    String name=dataDir.toPath().relativize(file.toPath()).toString().replace(File.separatorChar,'/');
                    java.util.zip.ZipEntry item=z.getEntry(name);
                    if(item==null||item.getSize()!=file.length())throw new IOException("Sicherung unvollständig");
                    java.util.zip.CRC32 crc=new java.util.zip.CRC32();
                    byte[] buf=new byte[32768];
                    try(java.io.InputStream in=z.getInputStream(item)){
                        int n;while((n=in.read(buf))!=-1)crc.update(buf,0,n);
                    }
                    if(crc.getValue()!=item.getCrc())throw new IOException("Sicherung beschädigt");
                }
            }
            Files.move(tmp.toPath(),target.toPath());
        } finally {tmp.delete();}
    }

    private List<File> backupFiles() {
        List<File> out = new ArrayList<>();
        for (String name : new String[]{"vault.meta.json", "recurring.enc", "todos.enc", "events.enc", "settings.enc", "index.enc"}) {
            File f = new File(dataDir, name);
            if (f.isFile()) out.add(f);
        }
        for (File dir : new File[]{entriesDir, photosDir}) {
            File[] fs = dir.listFiles();
            if (fs == null) continue;
            Arrays.sort(fs);
            for (File f : fs) if (f.isFile() && f.getName().endsWith(".enc")) out.add(f);
        }
        return out;
    }

    /**
     * Ersetzt das Tagebuch auf dem Handy durch ein Backup. Vorher wird der bisherige Stand als
     * Sicherung in safetyFile abgelegt (falls vorhanden). Danach ist der Tresor gesperrt.
     */
    public volatile boolean lastImportHadSlimRefs = false;

    public synchronized int importBackup(java.io.InputStream in, File safetyFile) throws IOException {
        lastImportHadSlimRefs = false;
        File parent = dataDir.getParentFile();
        File stage = new File(parent, "restore_tmp");
        deleteTree(stage);
        stage.mkdirs();
        int n = 0;
        boolean hasMeta = false;
        try (java.util.zip.ZipInputStream zip = new java.util.zip.ZipInputStream(in)) {
            java.util.zip.ZipEntry e;
            while ((e = zip.getNextEntry()) != null) {
                String name = e.getName().replace('\\', '/');
                if (e.isDirectory()) continue;
                if ("media_refs.json".equals(name)) { lastImportHadSlimRefs = true; continue; }
                if (name.startsWith("/") || name.contains("..")
                    || !name.matches("^(vault\\.meta\\.json|[a-z]+\\.enc|entries/\\d{4}-\\d{2}-\\d{2}\\.enc|photos/ph_[A-Za-z0-9_]{4,60}(\\.thumb)?\\.enc)$")) {
                    continue; // nur bekannte Tagebuch-Dateien übernehmen
                }
                File dest = new File(stage, name.replace('/', File.separatorChar));
                dest.getParentFile().mkdirs();
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                int r;
                while ((r = zip.read(buf)) > 0) bo.write(buf, 0, r);
                Files.write(dest.toPath(), bo.toByteArray());
                if (name.equals("vault.meta.json")) hasMeta = true;
                n++;
            }
        }
        if (!hasMeta) {
            deleteTree(stage);
            throw new IOException("Das ist keine gültige CozyDiary-Backup-Datei.");
        }
        try {
            Map<String, Object> m = Json.obj(new String(Files.readAllBytes(new File(stage, "vault.meta.json").toPath()), StandardCharsets.UTF_8));
            if (Json.map(m.get("pw_wrap")) == null || Json.map(m.get("rec_wrap")) == null) throw new IOException("x");
        } catch (Exception ex) {
            deleteTree(stage);
            throw new IOException("Die Backup-Datei ist beschädigt (vault.meta.json unlesbar).");
        }
        if (hasMeta() && safetyFile != null) {
            safetyFile.getParentFile().mkdirs();
            try (java.io.OutputStream os = Files.newOutputStream(safetyFile.toPath())) {
                exportBackup(os);
            }
        }
        lock();
        File old = new File(parent, "data_old");
        deleteTree(old);
        if (dataDir.exists() && !dataDir.renameTo(old)) { deleteTree(stage); throw new IOException("Altes Tagebuch konnte nicht ersetzt werden."); }
        if (!stage.renameTo(dataDir)) {
            old.renameTo(dataDir);
            throw new IOException("Backup konnte nicht eingespielt werden.");
        }
        deleteTree(old);
        entriesDir.mkdirs();
        photosDir.mkdirs();
        return n;
    }

    static void deleteTree(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }

    public synchronized void unlockWithKey(byte[] mk) throws WrongPasswordException {
        if (mk == null || mk.length != 32) throw new WrongPasswordException("Ungültiger Schlüssel.");
        if (!verifyKey(mk)) throw new WrongPasswordException("Der Schlüssel passt nicht zu diesem Tagebuch.");
        key = mk.clone();
        cache.clear();
        loadRecurring();
        loadTasks();
        loadEvents();
        rebuildIndex();
    }

    private boolean verifyKey(byte[] mk) {
        File rec = new File(dataDir, "recurring.enc");
        try {
            if (rec.isFile()) {
                Crypto.decryptBlob(mk, Files.readAllBytes(rec.toPath()), "recurring".getBytes(StandardCharsets.UTF_8));
                return true;
            }
            File[] files = entriesDir.listFiles();
            if (files != null) {
                for (File f : files) {
                    Matcher m = ENTRY_FILE.matcher(f.getName());
                    if (m.matches()) {
                        Crypto.decryptBlob(mk, Files.readAllBytes(f.toPath()), ("entry:" + m.group(1)).getBytes(StandardCharsets.UTF_8));
                        return true;
                    }
                }
            }
            return !rec.isFile(); // leeres Tagebuch: nichts zu prüfen
        } catch (Exception e) {
            return false;
        }
    }

    public synchronized byte[] keyForBiometrics() {
        return key == null ? null : key.clone();
    }

    public synchronized void lock() {
        if (key != null) Arrays.fill(key, (byte) 0);
        key = null;
        index.clear();
        cache.clear();
        bases.clear();
        recurring = new ArrayList<>();
        tasks = new ArrayList<>();
        events = new ArrayList<>();
    }

    private void registerBase(String date, Map<String, Object> e, String token) {
        LinkedHashMap<String, Map<String, Object>> b = bases.computeIfAbsent(date, k -> new LinkedHashMap<>());
        b.put(token == null ? Json.str(e, "etag") : token, Json.copy(e));
        while (b.size() > 8) b.remove(b.keySet().iterator().next());
    }

    private void requireUnlocked() {
        if (key == null) throw new IllegalStateException("Tagebuch ist gesperrt.");
    }

    // ================= Dateien =================
    static void atomicWrite(File f, byte[] data) throws IOException {
        f.getParentFile().mkdirs();
        File tmp = new File(f.getParentFile(), f.getName() + "." + Crypto.randomHex(4) + ".tmp");
        Files.write(tmp.toPath(), data);
        try {
            Files.move(tmp.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            Files.move(tmp.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private File entryFile(String date) {
        return new File(entriesDir, date + ".enc");
    }

    private File photoFile(String id, boolean thumb) {
        return new File(photosDir, id + (thumb ? ".thumb.enc" : ".enc"));
    }

    private byte[] enc(Object obj, String aad) {
        return Crypto.encryptBlob(key, Json.stringify(obj).getBytes(StandardCharsets.UTF_8), aad.getBytes(StandardCharsets.UTF_8));
    }

    private Object dec(File f, String aad) throws Exception {
        byte[] plain = Crypto.decryptBlob(key, Files.readAllBytes(f.toPath()), aad.getBytes(StandardCharsets.UTF_8));
        return Json.parse(new String(plain, StandardCharsets.UTF_8));
    }

    // ================= Einträge =================
    public static Map<String, Object> defaultScrapbook() {
        Map<String, Object> sb = new LinkedHashMap<>();
        sb.put("bg", "default");
        sb.put("color", "");
        sb.put("pattern", "none");
        sb.put("draw_layer", "over");
        sb.put("items", new ArrayList<>());
        sb.put("strokes", new ArrayList<>());
        return sb;
    }

    public static boolean hasScrapbook(Map<String, Object> e) {
        Map<String, Object> sb = Json.map(e == null ? null : e.get("scrapbook"));
        if (sb == null) return false;
        String bg = Json.str(sb, "bg").trim();
        String pat = Json.str(sb, "pattern").trim();
        String col = Json.str(sb, "color").trim();
        return !Json.list(sb, "items").isEmpty() || !Json.list(sb, "strokes").isEmpty()
            || (!bg.isEmpty() && !bg.equals("default"))
            || (!pat.isEmpty() && !pat.equals("none")) || !col.isEmpty();
    }

    private static double numVal(Object v, double def) {
        if (v instanceof Number) return ((Number) v).doubleValue();
        try { return Double.parseDouble(String.valueOf(v)); } catch (Exception ex) { return def; }
    }

    public static Map<String, Object> sanitizeScrapbook(Object rawObj) {
        Map<String, Object> raw = Json.map(rawObj);
        if (raw == null) return defaultScrapbook();
        List<String> allowedBg = Arrays.asList("default", "cream", "blush", "sage", "lavender", "sky",
            "peach", "butter", "sunset", "aurora", "night", "forest", "custom");
        List<String> allowedPat = Arrays.asList("none", "dots", "lined", "grid", "stars");
        List<String> allowedFrames = Arrays.asList("polaroid", "soft", "tape", "plain");
        List<String> allowedNoteColors = Arrays.asList("butter", "blush", "sage", "lavender", "sky", "cream");
        List<String> allowedPins = Arrays.asList("pin", "tape", "none");
        String bg = Json.str(raw, "bg").trim();
        if (!allowedBg.contains(bg)) bg = "default";
        String pat = Json.str(raw, "pattern").trim();
        if (!allowedPat.contains(pat)) pat = "none";
        String col = Json.str(raw, "color").trim();
        if (!col.matches("^#[0-9a-fA-F]{6}$")) col = "";
        String drawLayer = Json.str(raw, "draw_layer").trim();
        if (!drawLayer.equals("under")) drawLayer = "over";

        List<Object> clean = new ArrayList<>();
        List<String> seen = new ArrayList<>();
        for (Object x : Json.list(raw, "items")) {
            if (clean.size() >= 120) break;
            Map<String, Object> it = Json.map(x);
            if (it == null) continue;
            String iid = Json.str(it, "id").replaceAll("[^A-Za-z0-9_-]", "");
            if (iid.length() > 40) iid = iid.substring(0, 40);
            if (iid.isEmpty() || seen.contains(iid)) continue;
            String type = Json.str(it, "type").trim();
            if (type.isEmpty()) type = "sticker";
            if (!type.equals("sticker") && !type.equals("photo") && !type.equals("note")) continue;
            String ilayer = Json.str(it, "layer").trim();
            if (!ilayer.equals("under")) ilayer = "over";
            double xPos = Math.round(Math.max(2.0, Math.min(98.0, numVal(it.get("x"), 50.0))) * 100.0) / 100.0;
            double yPos = Math.round(Math.max(1.0, Math.min(2000.0, numVal(it.get("y"), 35.0))) * 100.0) / 100.0;
            double rotRaw = ((numVal(it.get("rot"), 0.0) + 180.0) % 360.0 + 360.0) % 360.0 - 180.0;
            double rot = Math.round(rotRaw * 10.0) / 10.0;
            long z = Math.max(1L, Math.min(999L, Json.lng(it, "z", clean.size() + 1L)));

            if (type.equals("sticker")) {
                String sticker = Json.str(it, "sticker").trim();
                if (sticker.length() > 48) sticker = sticker.substring(0, 48);
                if (sticker.isEmpty()) continue;
                double size = Math.round(Math.max(5.0, Math.min(48.0, numVal(it.get("size"), 14.0))) * 100.0) / 100.0;
                seen.add(iid);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", iid); m.put("type", "sticker"); m.put("sticker", sticker); m.put("layer", ilayer);
                m.put("x", xPos); m.put("y", yPos); m.put("size", size); m.put("rot", rot); m.put("z", z);
                if(it.get("anchor") instanceof Number){
                    m.put("anchor",Math.max(0L,Math.min(10000000L,Json.lng(it,"anchor",0L))));
                    m.put("offset",Math.max(-20000,Math.min(20000,numVal(it.get("offset"),0))));
                }
                clean.add(m);
            } else if (type.equals("photo")) {
                String pid = Json.str(it, "photo_id").trim();
                if (!PHOTO_ID.matcher(pid).matches()) continue;
                String frame = Json.str(it, "frame").trim();
                if (!allowedFrames.contains(frame)) frame = "polaroid";
                double size = Math.round(Math.max(18.0, Math.min(95.0, numVal(it.get("size"), 42.0))) * 100.0) / 100.0;
                seen.add(iid);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", iid); m.put("type", "photo"); m.put("photo_id", pid); m.put("frame", frame); m.put("layer", ilayer);
                m.put("x", xPos); m.put("y", yPos); m.put("size", size); m.put("rot", rot); m.put("z", z);
                if(it.get("anchor") instanceof Number){
                    m.put("anchor",Math.max(0L,Math.min(10000000L,Json.lng(it,"anchor",0L))));
                    m.put("offset",Math.max(-20000,Math.min(20000,numVal(it.get("offset"),0))));
                }
                clean.add(m);
            } else {
                String txt = Json.str(it, "text").replace("\r\n", "\n").trim();
                if (txt.length() > 180) txt = txt.substring(0, 180);
                if (txt.isEmpty()) txt = "Notiz";
                String ncol = Json.str(it, "color").trim();
                if (!allowedNoteColors.contains(ncol)) ncol = "butter";
                String pin = Json.str(it, "pin").trim();
                if (!allowedPins.contains(pin)) pin = "pin";
                double size = Math.round(Math.max(20.0, Math.min(80.0, numVal(it.get("size"), 34.0))) * 100.0) / 100.0;
                seen.add(iid);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", iid); m.put("type", "note"); m.put("text", txt); m.put("color", ncol); m.put("pin", pin); m.put("layer", ilayer);
                m.put("x", xPos); m.put("y", yPos); m.put("size", size); m.put("rot", rot); m.put("z", z);
                if(it.get("anchor") instanceof Number){
                    m.put("anchor",Math.max(0L,Math.min(10000000L,Json.lng(it,"anchor",0L))));
                    m.put("offset",Math.max(-20000,Math.min(20000,numVal(it.get("offset"),0))));
                }
                clean.add(m);
            }
        }

        List<Object> cleanStrokes = new ArrayList<>();
        List<String> seenSt = new ArrayList<>();
        for (Object x : Json.list(raw, "strokes")) {
            if (cleanStrokes.size() >= 250) break;
            Map<String, Object> st = Json.map(x);
            if (st == null) continue;
            String sid = Json.str(st, "id").replaceAll("[^A-Za-z0-9_-]", "");
            if (sid.length() > 40) sid = sid.substring(0, 40);
            if (sid.isEmpty() || seenSt.contains(sid)) continue;
            String tool = Json.str(st, "tool").trim();
            if (!tool.equals("marker")) tool = "pen";
            String slayer = Json.str(st, "layer").trim();
            if (!slayer.equals("over") && !slayer.equals("under")) slayer = tool.equals("marker") ? "under" : "over";
            String scol = Json.str(st, "color").trim();
            if (!scol.matches("^#[0-9a-fA-F]{6}$")) scol = "#4a3a33";
            double w = Math.round(Math.max(0.4, Math.min(8.0, numVal(st.get("width"), 1.2))) * 100.0) / 100.0;
            List<Object> pts = new ArrayList<>();
            for (Object po : Json.list(st, "pts")) {
                if (pts.size() >= 200) break;
                if (!(po instanceof List<?>)) continue;
                List<?> pl = (List<?>) po;
                if (pl.size() < 2) continue;
                double px = Math.round(Math.max(0.0, Math.min(100.0, numVal(pl.get(0), 0.0))) * 100.0) / 100.0;
                double py = Math.round(Math.max(0.0, Math.min(2000.0, numVal(pl.get(1), 0.0))) * 100.0) / 100.0;
                pts.add(Arrays.asList(px, py));
            }
            if (pts.size() < 2) continue;
            seenSt.add(sid);
            Map<String, Object> sm = new LinkedHashMap<>();
            sm.put("id", sid); sm.put("tool", tool); sm.put("layer", slayer); sm.put("color", scol); sm.put("width", w); sm.put("pts", pts);
            cleanStrokes.add(sm);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        String layout=Json.str(raw,"layout");
        out.put("layout",layout.matches("(?:spread/)?[a-z]{1,12}/[a-z]{1,12}/[a-z]{1,12}")?layout:"");
        out.put("bg", bg); out.put("color", col); out.put("pattern", pat); out.put("draw_layer", drawLayer);
        out.put("items", clean); out.put("strokes", cleanStrokes);
        return out;
    }

    public static Map<String, Object> defaultEntry(String date) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("date", date);
        e.put("title", "");
        e.put("body", "");
        e.put("mood", "");
        e.put("highlight", "");
        e.put("tags", new ArrayList<>());
        e.put("favorite", false);
        e.put("todos", new ArrayList<>());
        e.put("photos", new ArrayList<>());
        e.put("prompt", "");
        e.put("dismissed_recurring", new ArrayList<>());
        e.put("scrapbook", defaultScrapbook());
        e.put("created_at", "");
        e.put("updated_at", "");
        return e;
    }

    public synchronized Map<String, Object> loadEntry(String date) throws CorruptEntryException {
        requireUnlocked();
        Map<String, Object> c = cache.get(date);
        if (c != null) return Json.copy(c);
        File f = entryFile(date);
        if (!f.isFile()) return defaultEntry(date);
        Map<String, Object> data;
        try {
            data = Json.map(dec(f, "entry:" + date));
        } catch (Exception e) {
            throw new CorruptEntryException(date);
        }
        if (data == null) throw new CorruptEntryException(date);
        Map<String, Object> merged = defaultEntry(date);
        merged.putAll(data);
        merged.put("date", date);
        cache.put(date, Json.copy(merged));
        return merged;
    }

    /** Für die Oberfläche: Eintrag inkl. eingeblendeter Routinen, Fotos und Rückblick. */
    private File draftFile(String date) {
        if(!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))throw new IllegalArgumentException();
        return new File(dataDir.getParentFile(),"draft-"+vaultUid().replaceAll("[^a-zA-Z0-9_-]","")+"-"+date+".enc");
    }
    public synchronized Map<String,Object> saveFromEditor(String date,Map<String,Object> payload,String base) throws Exception {
        snapshotBeforeV4();
        File draft=draftFile(date);
        try {
            Map<String,Object> result=saveEntry(date,payload,base);
            if(Boolean.TRUE.equals(result.get("ok")))draft.delete();
            else atomicWrite(draft,enc(payload,"draft:"+date));
            return result;
        } catch(Exception failure){
            if(isUnlocked())atomicWrite(draft,enc(payload,"draft:"+date));
            throw failure;
        }
    }

    public synchronized Map<String, Object> getEntryForUi(String date) {

        requireUnlocked();
        Map<String, Object> res = new LinkedHashMap<>();
        Map<String, Object> e;
        try {
            e = loadEntry(date);
        } catch (CorruptEntryException ex) {
            res.put("ok", false);
            res.put("corrupt", true);
            res.put("error", ex.getMessage() + " Am PC kannst du ihn aus einem Backup retten.");
            return res;
        }
        try {
            snapshotBeforeV4();
        File draft=draftFile(date);
            if(draft.exists())res.put("recoveryDraft",dec(draft,"draft:"+date));
        } catch(Exception ex){res.put("draftError",true);}
        registerBase(date, e, null);
        if (!e.containsKey("etag")) e.put("etag", "");
        materializeRecurring(date, e);
        List<Object> photos = new ArrayList<>();
        for (Object p0 : Json.list(e, "photos")) {
            Map<String, Object> p = Json.map(p0);
            if (p != null && photoFile(Json.str(p, "id"), false).isFile()) photos.add(p);
        }
        res.put("ok", true);
        res.put("entry", e);
        res.put("photos", photos);
        res.put("memories", memoriesFor(date));
        res.put("prompt_suggestion", DAILY_PROMPTS[ThreadLocalRandom.current().nextInt(DAILY_PROMPTS.length)]);
        return res;
    }

    private static String nowIso() {
        return new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT).format(new Date());
    }

    public static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
    }

    @SuppressWarnings("unchecked")
    private static void applyPayload(Map<String, Object> cur, Map<String, Object> p) {
        String[][] fields = {{"title", "120"}, {"body", "2000000"}, {"mood", "40"}, {"highlight", "4000"}, {"prompt", "400"}};
        for (String[] f : fields) {
            if (p.containsKey(f[0])) {
                String v = Json.str(p, f[0]);
                int lim = Integer.parseInt(f[1]);
                cur.put(f[0], v.length() > lim ? v.substring(0, lim) : v);
            }
        }
        if (p.containsKey("favorite")) cur.put("favorite", Json.bool(p, "favorite"));
        if (p.get("tags") instanceof List) {
            List<Object> t = new ArrayList<>();
            for (Object x : (List<Object>) p.get("tags")) if (x != null && t.size() < 50) t.add(String.valueOf(x));
            cur.put("tags", t);
        }
        if (p.get("todos") instanceof List) {
            List<Object> t = new ArrayList<>();
            for (Object x : (List<Object>) p.get("todos")) {
                Map<String, Object> m = Json.map(x);
                if (m != null && !Json.str(m, "id").isEmpty() && t.size() < 300) t.add(m);
            }
            cur.put("todos", t);
        }
        if (p.get("dismissed_recurring") instanceof List) cur.put("dismissed_recurring", p.get("dismissed_recurring"));
        if (p.containsKey("scrapbook")) cur.put("scrapbook", sanitizeScrapbook(p.get("scrapbook")));
    }

    public static boolean isMeaningful(Map<String, Object> e) {
        return !Json.str(e, "title").trim().isEmpty() || !Json.str(e, "body").trim().isEmpty()
            || !Json.str(e, "mood").trim().isEmpty() || !Json.str(e, "highlight").trim().isEmpty()
            || !Json.list(e, "tags").isEmpty() || Json.bool(e, "favorite")
            || !Json.list(e, "todos").isEmpty() || !Json.list(e, "photos").isEmpty() || hasScrapbook(e);
    }

    public synchronized Map<String, Object> saveEntry(String date, Map<String, Object> payload) throws CorruptEntryException, IOException {
        return saveEntry(date, payload, null);
    }

    /**
     * Speichert lokal. baseEtag = Version, auf der die Oberfläche aufbaut. Hat der Abgleich den Tag
     * inzwischen geändert, wird zusammengeführt statt überschrieben (gleiche Logik wie am PC).
     */
    public synchronized Map<String, Object> saveEntry(String date, Map<String, Object> payload, String baseEtag) throws CorruptEntryException, IOException {
        requireUnlocked();
        if (payload == null) payload = new LinkedHashMap<>();
        Map<String, Object> cur = loadEntry(date);
        String diskEtag = Json.str(cur, "etag");
        if (baseEtag != null && !baseEtag.equals(diskEtag)) {
            Map<String, Object> base = bases.containsKey(date) ? bases.get(date).get(baseEtag) : null;
            Map<String, Object> ours = Json.copy(base != null ? base : defaultEntry(date));
            applyPayload(ours, payload);
            if (base == null) ours.put("photos", Json.list(cur, "photos"));
            Map<String, Object> merged = Merge.mergeEntries(base, ours, cur);
            merged.put("date", date);
            String newEtag, oursToken;
            Map<String, Object> resultEntry;
            if (Merge.sameContent(merged, cur)) {
                registerBase(date, cur, null);
                newEtag = diskEtag;
                oursToken = diskEtag;
                resultEntry = cur;
            } else {
                persist(date, merged);
                newEtag = Json.str(merged, "etag");
                oursToken = "o" + newEtag;
                registerBase(date, ours, oursToken);
                resultEntry = merged;
            }
            Map<String, Object> ui = Json.copy(resultEntry);
            materializeRecurring(date, ui);
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("ok", true);
            r.put("merged", true);
            r.put("entry", ui);
            r.put("etag", newEtag);
            r.put("ours_token", oursToken);
            r.put("saved_time", Json.str(resultEntry, "updated_at").length() >= 19 ? Json.str(resultEntry, "updated_at").substring(11, 19) : "");
            r.put("index_entry", index.get(date));
            return r;
        }
        applyPayload(cur, payload);
        persist(date, cur);
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("ok", true);
        r.put("etag", Json.str(cur, "etag"));
        r.put("saved_time", Json.str(cur, "updated_at").length() >= 19 ? Json.str(cur, "updated_at").substring(11, 19) : "");
        r.put("index_entry", index.get(date));
        return r;
    }

    /** Schreibt einen Eintrag (neue Versionsmarke) oder löscht ihn, wenn er leer ist. */
    public synchronized void persist(String date, Map<String, Object> e) throws IOException {
        requireUnlocked();
        String now = nowIso();
        if (Json.str(e, "created_at").isEmpty()) e.put("created_at", now);
        e.put("updated_at", now);
        e.put("date", date);
        e.put("etag", Crypto.randomHex(8));
        e.put("rev_by", deviceTag);
        List<Object> tags = new ArrayList<>();
        List<String> seen = new ArrayList<>();
        for (Object t : Json.list(e, "tags")) {
            String s = String.valueOf(t).trim().replaceAll("^#+", "").trim();
            if (s.length() > 30) s = s.substring(0, 30);
            if (!s.isEmpty() && !seen.contains(s.toLowerCase())) { seen.add(s.toLowerCase()); tags.add(s); }
        }
        e.put("tags", tags);
        File f = entryFile(date);
        if (isMeaningful(e)) {
            atomicWrite(f, enc(e, "entry:" + date));
            cache.put(date, Json.copy(e));
            registerBase(date, e, null);
        } else {
            if (f.isFile() && !f.delete()) throw new IOException("Leerer Eintrag konnte nicht entfernt werden.");
            cache.remove(date);
        }
        updateIndex(date, e);
    }

    /** Nach dem Herunterladen/Löschen durch den Sync. */
    public synchronized String applyExternalChange(String rel) {
        Matcher m = Pattern.compile("^entries/(\\d{4}-\\d{2}-\\d{2})\\.enc$").matcher(rel);
        if (m.matches()) {
            String d = m.group(1);
            cache.remove(d);
            if (key != null) {
                try {
                    Map<String, Object> loaded = entryFile(d).isFile() ? loadEntry(d) : defaultEntry(d);
                    registerBase(d, loaded, null);
                    updateIndex(d, loaded);
                } catch (CorruptEntryException ignored) {
                    // beschädigt -> bleibt aus dem Index
                }
            }
            return d;
        }
        if (rel.equals("recurring.enc") && key != null) loadRecurring();
        if (rel.equals("todos.enc") && key != null) { loadTasks(); return "__tasks__"; }
        if (rel.equals("events.enc") && key != null) { loadEvents(); return "__events__"; }
        return null;
    }

    // ================= Index (nur im Speicher; wird beim Entsperren neu aufgebaut) =================
    private void rebuildIndex() {
        index.clear();
        File[] files = entriesDir.listFiles();
        if (files == null) return;
        for (File f : files) {
            Matcher m = ENTRY_FILE.matcher(f.getName());
            if (!m.matches()) continue;
            try {
                updateIndex(m.group(1), loadEntry(m.group(1)));
            } catch (CorruptEntryException ignored) {
                // überspringen
            }
        }
    }

    private void updateIndex(String date, Map<String, Object> e) {
        if (!isMeaningful(e)) {
            index.remove(date);
            return;
        }
        List<Object> todos = Json.list(e, "todos");
        int done = 0;
        for (Object t : todos) if (Json.bool(Json.map(t), "done")) done++;
        String body = Json.str(e, "body").trim().replaceAll("\\s+", " ");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("date", date);
        m.put("title", cut(Json.str(e, "title").trim(), 120));
        m.put("mood", Json.str(e, "mood"));
        m.put("highlight", cut(Json.str(e, "highlight").trim(), 180));
        m.put("tags", new ArrayList<>(Json.list(e, "tags")));
        m.put("favorite", Json.bool(e, "favorite"));
        m.put("word_count", (long) (body.isEmpty() ? 0 : body.split("\\s+").length));
        m.put("photo_count", (long) Json.list(e, "photos").size());
        m.put("todo_total", (long) todos.size());
        m.put("todo_done", (long) done);
        m.put("preview", cut(body, 160));
        m.put("updated_at", Json.str(e, "updated_at"));
        m.put("has_content", !Json.str(e, "title").trim().isEmpty() || !Json.str(e, "body").trim().isEmpty()
            || !Json.str(e, "mood").trim().isEmpty() || !Json.str(e, "highlight").trim().isEmpty() || !Json.list(e, "photos").isEmpty() || hasScrapbook(e));
        index.put(date, m);
    }

    private static String cut(String s, int n) {
        return s.length() > n ? s.substring(0, n) : s;
    }

    public synchronized Map<String, Object> getIndex() {
        requireUnlocked();
        return Json.copy(new LinkedHashMap<String, Object>(index));
    }

    private List<Object> memoriesFor(String date) {
        List<Object> out = new ArrayList<>();
        String mmdd = date.substring(5), year = date.substring(0, 4);
        for (String d : index.descendingKeySet()) {
            if (d.substring(5).equals(mmdd) && d.substring(0, 4).compareTo(year) < 0) {
                Map<String, Object> meta = index.get(d);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("date", d);
                m.put("years_ago", (long) (Integer.parseInt(year) - Integer.parseInt(d.substring(0, 4))));
                m.put("title", meta.get("title"));
                m.put("highlight", meta.get("highlight"));
                m.put("preview", meta.get("preview"));
                out.add(m);
            }
        }
        return out;
    }

    // ================= Suche =================
    public synchronized List<Object> search(String query, String mood) {
        requireUnlocked();
        String q = query == null ? "" : query.trim().toLowerCase();
        List<Object> results = new ArrayList<>();
        for (String d : index.descendingKeySet()) {
            Map<String, Object> meta = index.get(d);
            if (mood != null && !mood.isEmpty() && !mood.equals(Json.str(meta, "mood"))) continue;
            String snippet = Json.str(meta, "preview");
            if (!q.isEmpty()) {
                String hay = (d + " " + Json.str(meta, "title") + " " + Json.str(meta, "highlight") + " "
                    + String.join(" ", stringList(Json.list(meta, "tags")))).toLowerCase();
                boolean matched = hay.contains(q);
                if (!matched) {
                    try {
                        Map<String, Object> e = loadEntry(d);
                        String body = Json.str(e, "body");
                        StringBuilder todo = new StringBuilder();
                        for (Object t : Json.list(e, "todos")) todo.append(' ').append(Json.str(Json.map(t), "text"));
                        if ((body + "\n" + todo).toLowerCase().contains(q)) {
                            matched = true;
                            int pos = body.toLowerCase().indexOf(q);
                            if (pos >= 0) {
                                int s = Math.max(0, pos - 50), en = Math.min(body.length(), pos + q.length() + 80);
                                snippet = (s > 0 ? "…" : "") + body.substring(s, en).replace('\n', ' ') + (en < body.length() ? "…" : "");
                            }
                        }
                    } catch (CorruptEntryException ignored) {
                        // überspringen
                    }
                }
                if (!matched) continue;
            }
            Map<String, Object> r = new LinkedHashMap<>(meta);
            r.put("snippet", snippet);
            results.add(r);
            if (results.size() >= 200) break;
        }
        return results;
    }

    private static List<String> stringList(List<Object> l) {
        List<String> s = new ArrayList<>();
        for (Object o : l) s.add(String.valueOf(o));
        return s;
    }

    // ================= Routinen =================
    @SuppressWarnings("unchecked")
    private void loadRecurring() {
        File f = new File(dataDir, "recurring.enc");
        recurring = new ArrayList<>();
        if (!f.isFile() || key == null) return;
        try {
            Object o = dec(f, "recurring");
            if (o instanceof List) recurring = Json.copy((List<Object>) o);
        } catch (Exception ignored) {
            // beschädigt -> leer lassen
        }
    }

    private void materializeRecurring(String date, Map<String, Object> e) {
        if (recurring.isEmpty() || date.compareTo(today()) < 0) return;
        List<String> existing = new ArrayList<>();
        for (Object t : Json.list(e, "todos")) {
            String rid = Json.str(Json.map(t), "recurring_id");
            if (!rid.isEmpty()) existing.add(rid);
        }
        for (Object r : Json.list(e, "dismissed_recurring")) existing.add(String.valueOf(r));
        Calendar cal = Calendar.getInstance();
        cal.set(Integer.parseInt(date.substring(0, 4)), Integer.parseInt(date.substring(5, 7)) - 1, Integer.parseInt(date.substring(8, 10)));
        int wd = (cal.get(Calendar.DAY_OF_WEEK) + 5) % 7; // Montag = 0 wie in Python
        List<Object> todos = new ArrayList<>(Json.list(e, "todos"));
        for (Object r0 : recurring) {
            Map<String, Object> r = Json.map(r0);
            if (r == null || (r.containsKey("active") && !Json.bool(r, "active"))) continue;
            String rid = Json.str(r, "id");
            if (rid.isEmpty() || existing.contains(rid)) continue;
            String freq = Json.str(r, "freq").isEmpty() ? "daily" : Json.str(r, "freq");
            boolean match = freq.equals("daily") || (freq.equals("weekdays") && wd < 5) || (freq.equals("weekends") && wd >= 5)
                || (freq.equals("weekly") && Json.lng(r, "weekday", 0) == wd);
            if (!match) continue;
            Map<String, Object> t = new LinkedHashMap<>();
            t.put("id", "td_r_" + rid.replaceAll("[^A-Za-z0-9_]", "") + "_" + date.replace("-", ""));
            t.put("text", Json.str(r, "text"));
            t.put("done", false);
            t.put("priority", Json.str(r, "priority").isEmpty() ? "normal" : Json.str(r, "priority"));
            t.put("recurring_id", rid);
            todos.add(t);
        }
        e.put("todos", todos);
    }

    // ================= Aufgaben (eigene To-Dos, optional mit Datum) =================
    @SuppressWarnings("unchecked")
    private void loadTasks() {
        File f = new File(dataDir, "todos.enc");
        tasks = new ArrayList<>();
        if (!f.isFile() || key == null) return;
        try {
            Object o = dec(f, "todos");
            if (o instanceof List) tasks = Json.copy((List<Object>) o);
        } catch (Exception ignored) {
            // beschädigt -> leer lassen (PC hat die Datei ebenfalls)
        }
    }

    private void saveTasks() throws IOException {
        atomicWrite(new File(dataDir, "todos.enc"), enc(tasks, "todos"));
    }

    private static String cleanDue(Object due) {
        String d = due == null ? "" : String.valueOf(due).trim();
        return DATE_RE.matcher(d).matches() ? d : "";
    }

    public synchronized List<Object> getTasks() {
        requireUnlocked();
        return Json.copy(tasks);
    }

    public synchronized List<Object> addTask(String text, String due) throws IOException {
        requireUnlocked();
        String t = text == null ? "" : text.trim();
        if (t.isEmpty()) throw new IOException("Bitte einen Text eingeben.");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", "tk_" + Crypto.randomHex(6));
        m.put("text", t.length() > 200 ? t.substring(0, 200) : t);
        m.put("done", false);
        m.put("due", cleanDue(due));
        m.put("created_at", nowIso());
        m.put("done_at", "");
        tasks.add(m);
        saveTasks();
        return getTasks();
    }

    public synchronized List<Object> updateTask(String id, Map<String, Object> fields) throws IOException {
        requireUnlocked();
        for (Object o : tasks) {
            Map<String, Object> t = Json.map(o);
            if (t == null || !id.equals(Json.str(t, "id"))) continue;
            if (fields.containsKey("text") && !Json.str(fields, "text").trim().isEmpty()) {
                String x = Json.str(fields, "text").trim();
                t.put("text", x.length() > 200 ? x.substring(0, 200) : x);
            }
            if (fields.containsKey("due")) t.put("due", cleanDue(fields.get("due")));
            if (fields.containsKey("done")) {
                boolean d = Json.bool(fields, "done");
                t.put("done", d);
                t.put("done_at", d ? nowIso() : "");
            }
            saveTasks();
            return getTasks();
        }
        throw new IOException("Aufgabe nicht gefunden (evtl. am PC gelöscht).");
    }

    public synchronized List<Object> deleteTask(String id) throws IOException {
        requireUnlocked();
        List<Object> keep = new ArrayList<>();
        for (Object o : tasks) if (!id.equals(Json.str(Json.map(o), "id"))) keep.add(o);
        tasks = keep;
        saveTasks();
        return getTasks();
    }


    // ================= Jährliche Ereignisse & Kalender-Import (events.enc) =================
    @SuppressWarnings("unchecked")
    private void loadEvents() {
        File f = new File(dataDir, "events.enc");
        events = new ArrayList<>();
        if (!f.isFile() || key == null) return;
        try {
            Object o = dec(f, "events");
            if (o instanceof List) events = Json.copy((List<Object>) o);
        } catch (Exception ignored) {
            // beschädigt -> leer lassen
        }
    }

    private void saveEvents() throws IOException {
        atomicWrite(new File(dataDir, "events.enc"), enc(events, "events"));
    }

    private static String cleanEventCat(String cat, String title) {
        String c = cat == null ? "" : cat.trim().toLowerCase(Locale.ROOT);
        if (Arrays.asList("birthday", "anniversary", "holiday", "milestone", "event").contains(c)) return c;
        String low = title == null ? "" : title.toLowerCase(Locale.ROOT);
        if (low.contains("geburtstag") || low.contains("birthday") || low.contains("bday") || low.contains("b-day")) return "birthday";
        if (low.contains("jahrestag") || low.contains("hochzeitstag") || low.contains("anniversary") || low.contains("jubil")) return "anniversary";
        if (low.contains("urlaub") || low.contains("ferien") || low.contains("reise") || low.contains("feiertag")) return "holiday";
        return "event";
    }

    private static Map<String, Object> sanitizeEvent(Map<String, Object> p, String existingId) {
        if (p == null) return null;
        String title = Json.str(p, "title").trim();
        if (title.length() > 140) title = title.substring(0, 140);
        if (title.isEmpty()) return null;
        String date = Json.str(p, "date").trim();
        if (!DATE_RE.matcher(date).matches()) return null;
        String end = Json.str(p, "end_date").trim();
        if (!DATE_RE.matcher(end).matches() || end.compareTo(date) < 0) end = "";
        boolean yearly = Json.bool(p, "yearly");
        String cat = cleanEventCat(Json.str(p, "category"), title);
        long sy = Json.lng(p, "start_year", 0);
        if (sy < 1900 || sy > 2150) sy = 0;
        if (yearly && sy == 0 && (cat.equals("birthday") || cat.equals("anniversary"))) {
            int yr = Integer.parseInt(date.substring(0, 4));
            int curYear = Calendar.getInstance().get(Calendar.YEAR);
            if (yr >= 1900 && yr <= curYear) sy = yr;
        }
        String id = existingId != null && !existingId.isEmpty() ? existingId : Json.str(p, "id").replaceAll("[^A-Za-z0-9_-]", "");
        if (id.length() > 40) id = id.substring(0, 40);
        if (id.isEmpty()) id = "ev_" + Crypto.randomHex(6);
        String suid = Json.str(p, "source_uid").trim();
        if (suid.length() > 180) suid = suid.substring(0, 180);
        String cname = Json.str(p, "calendar_name").trim();
        if (cname.length() > 80) cname = cname.substring(0, 80);
        String notes = Json.str(p, "notes").trim();
        if (notes.length() > 300) notes = notes.substring(0, 300);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("title", title);
        m.put("date", date);
        m.put("end_date", end);
        m.put("yearly", yearly);
        m.put("category", cat);
        m.put("start_year", sy);
        m.put("source_uid", suid);
        m.put("calendar_name", cname);
        m.put("notes", notes);
        return m;
    }

    public synchronized List<Object> getEvents() {
        requireUnlocked();
        return Json.copy(events);
    }

    public synchronized List<Object> addEvent(Map<String, Object> payload) throws IOException {
        requireUnlocked();
        Map<String, Object> ev = sanitizeEvent(payload, null);
        if (ev == null) throw new IOException("Bitte Titel und ein gültiges Datum eingeben.");
        events.add(ev);
        saveEvents();
        return getEvents();
    }

    public synchronized List<Object> updateEvent(String id, Map<String, Object> fields) throws IOException {
        requireUnlocked();
        for (int i = 0; i < events.size(); i++) {
            Map<String, Object> cur = Json.map(events.get(i));
            if (cur == null || !id.equals(Json.str(cur, "id"))) continue;
            Map<String, Object> merged = new LinkedHashMap<>(cur);
            if (fields != null) merged.putAll(fields);
            Map<String, Object> ev = sanitizeEvent(merged, id);
            if (ev == null) throw new IOException("Ungültige Ereignis-Daten.");
            events.set(i, ev);
            saveEvents();
            return getEvents();
        }
        throw new IOException("Ereignis nicht gefunden.");
    }

    public synchronized List<Object> deleteEvent(String id) throws IOException {
        requireUnlocked();
        List<Object> keep = new ArrayList<>();
        for (Object o : events) if (!id.equals(Json.str(Json.map(o), "id"))) keep.add(o);
        events = keep;
        saveEvents();
        return getEvents();
    }

    public synchronized Map<String, Object> importEvents(List<Map<String, Object>> incoming) throws IOException {
        requireUnlocked();
        Map<String, Integer> byUid = new LinkedHashMap<>();
        for (int i = 0; i < events.size(); i++) {
            String su = Json.str(Json.map(events.get(i)), "source_uid");
            if (!su.isEmpty()) byUid.put(su, i);
        }
        int added = 0, updated = 0;
        if (incoming != null) {
            for (Map<String, Object> raw : incoming) {
                String su = Json.str(raw, "source_uid").trim();
                if (!su.isEmpty() && byUid.containsKey(su)) {
                    int idx = byUid.get(su);
                    String existId = Json.str(Json.map(events.get(idx)), "id");
                    Map<String, Object> ev = sanitizeEvent(raw, existId);
                    if (ev != null) { events.set(idx, ev); updated++; }
                } else {
                    Map<String, Object> ev = sanitizeEvent(raw, null);
                    if (ev != null) {
                        events.add(ev);
                        String newSu = Json.str(ev, "source_uid");
                        if (!newSu.isEmpty()) byUid.put(newSu, events.size() - 1);
                        added++;
                    }
                }
            }
        }
        if (added > 0 || updated > 0) saveEvents();
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("ok", true);
        r.put("added", (long) added);
        r.put("updated", (long) updated);
        r.put("total", (long) events.size());
        r.put("events", getEvents());
        return r;
    }

    // ================= Fotos =================
    public synchronized Map<String, Object> addPhoto(String date, byte[] jpeg, byte[] thumbJpeg) throws CorruptEntryException, IOException {
        requireUnlocked();
        Map<String, Object> e = loadEntry(date);
        String id = "ph_" + date.replace("-", "") + "_" + Crypto.randomHex(5);
        atomicWrite(photoFile(id, false), Crypto.encryptBlob(key, jpeg, ("photo:" + id).getBytes(StandardCharsets.UTF_8)));
        if (thumbJpeg != null) {
            atomicWrite(photoFile(id, true), Crypto.encryptBlob(key, thumbJpeg, ("thumb:" + id).getBytes(StandardCharsets.UTF_8)));
        }
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("id", id);
        meta.put("caption", "");
        meta.put("added_at", nowIso());
        if (jpeg != null && jpeg.length >= 6 && jpeg[0] == 'G' && jpeg[1] == 'I' && jpeg[2] == 'F' && jpeg[3] == '8') {
            meta.put("is_gif", true);
        }
        List<Object> photos = new ArrayList<>(Json.list(e, "photos"));
        photos.add(meta);
        e.put("photos", photos);
        persist(date, e);
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("ok", true);
        r.put("photo", meta);
        r.put("etag", Json.str(e, "etag"));
        r.put("index_entry", index.get(date));
        return r;
    }

    public synchronized String deletePhoto(String date, String id) throws CorruptEntryException, IOException {
        requireUnlocked();
        Map<String, Object> e = loadEntry(date);
        List<Object> keep = new ArrayList<>();
        for (Object p : Json.list(e, "photos")) if (!id.equals(Json.str(Json.map(p), "id"))) keep.add(p);
        e.put("photos", keep);
        Map<String, Object> sbMap = Json.map(e.get("scrapbook"));
        if (sbMap != null && sbMap.get("items") instanceof List) {
            List<Object> keptSb = new ArrayList<>();
            for (Object it0 : Json.list(sbMap, "items")) {
                Map<String, Object> it = Json.map(it0);
                if (it != null && "photo".equals(Json.str(it, "type")) && id.equals(Json.str(it, "photo_id"))) continue;
                keptSb.add(it0);
            }
            sbMap.put("items", keptSb);
        }
        persist(date, e);
        photoFile(id, false).delete();
        photoFile(id, true).delete();
        return Json.str(e, "etag");
    }

    public synchronized String replacePhoto(String date, String id, byte[] jpeg, byte[] thumbJpeg) throws CorruptEntryException, IOException {
        requireUnlocked();
        if (!PHOTO_ID.matcher(id).matches()) throw new IOException("Ungültige Foto-ID.");
        Map<String, Object> e = loadEntry(date);
        boolean found = false;
        for (Object p : Json.list(e, "photos")) {
            Map<String, Object> m = Json.map(p);
            if (m != null && id.equals(Json.str(m, "id"))) {
                found = true;
                break;
            }
        }
        if (!found) throw new IOException("Foto gehört nicht zu diesem Tag.");
        atomicWrite(photoFile(id, false), Crypto.encryptBlob(key, jpeg, ("photo:" + id).getBytes(StandardCharsets.UTF_8)));
        if (thumbJpeg != null) {
            atomicWrite(photoFile(id, true), Crypto.encryptBlob(key, thumbJpeg, ("thumb:" + id).getBytes(StandardCharsets.UTF_8)));
        }
        persist(date, e);
        return Json.str(e, "etag");
    }

    public synchronized String setPhotoCaption(String date, String id, String caption) throws CorruptEntryException, IOException {
        requireUnlocked();
        Map<String, Object> e = loadEntry(date);
        for (Object p : Json.list(e, "photos")) {
            Map<String, Object> m = Json.map(p);
            if (m != null && id.equals(Json.str(m, "id"))) m.put("caption", caption.length() > 120 ? caption.substring(0, 120) : caption);
        }
        persist(date, e);
        return Json.str(e, "etag");
    }

    /** Entschlüsseltes Foto (oder Vorschaubild, falls vorhanden) – null, wenn gesperrt/fehlend. */
    public synchronized byte[] photoBytes(String id, boolean thumb) {
        if (key == null || !PHOTO_ID.matcher(id).matches()) return null;
        try {
            if (thumb && photoFile(id, true).isFile()) {
                return Crypto.decryptBlob(key, Files.readAllBytes(photoFile(id, true).toPath()), ("thumb:" + id).getBytes(StandardCharsets.UTF_8));
            }
            File f = photoFile(id, false);
            if (!f.isFile()) return null;
            return Crypto.decryptBlob(key, Files.readAllBytes(f.toPath()), ("photo:" + id).getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }

    // ================= Für den Sync-Client =================
    synchronized byte[] decryptForSync(byte[] blob, String aad) throws Exception {
        requireUnlocked();
        return Crypto.decryptBlob(key, blob, aad.getBytes(StandardCharsets.UTF_8));
    }

    synchronized byte[] encryptForSync(byte[] plain, String aad) {
        requireUnlocked();
        return Crypto.encryptBlob(key, plain, aad.getBytes(StandardCharsets.UTF_8));
    }

    String deviceTag() {
        return deviceTag;
    }
}
