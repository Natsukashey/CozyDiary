package de.cozydiary.core;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Abgleich mit dem PC – Protokoll siehe SYNC_PROTOKOLL.md.
 * Überträgt ausschließlich verschlüsselte Dateien; jede Anfrage/Antwort ist per HMAC signiert.
 */
public class SyncClient {
    /** Speichert die Kopplungsdaten geschützt (Android: Keystore). */
    public interface SecretStore {
        String load();            // JSON oder null
        void save(String json);
        void clear();
    }

    public static class SyncException extends Exception {
        public SyncException(String m) { super(m); }
    }

    public static class Result {
        public int downloaded, uploaded, merged, deleted, skipped;
        public boolean adopted;
        public final List<String> changedDates = new ArrayList<>();
        public String error;
        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ok", error == null);
            m.put("downloaded", (long) downloaded);
            m.put("uploaded", (long) uploaded);
            m.put("skipped",(long)skipped);
            m.put("merged", (long) merged);
            m.put("deleted", (long) deleted);
            m.put("changed_dates", new ArrayList<Object>(changedDates));
            if (adopted) m.put("adopted", true);
            if (error != null) m.put("error", error);
            return m;
        }
    }

    public static final int DISCOVERY_PORT = 47914;
    private static final Pattern SYNC_PATH = Pattern.compile(
        "^(entries/\\d{4}-\\d{2}-\\d{2}\\.enc|photos/ph_[A-Za-z0-9_]{4,60}(\\.thumb)?\\.enc|recurring\\.enc|todos\\.enc|events\\.enc|vault\\.meta\\.json)$");

    private final File dataDir;
    private final File stateFile;
    private final File baseDir;
    private final SecretStore store;
    private Map<String, Object> cfg;        // pc_id, host, port, device_id, device_name, secret(b64), vault_uid, last_sync
    private Map<String, Object> state;      // known: {rel: hash}, lh: {rel: [size, mtime, hash]}

    public SyncClient(File appDir, File dataDir, SecretStore store) {
        this.dataDir = dataDir;
        this.stateFile = new File(appDir, "sync_state.json");
        this.baseDir = new File(appDir, "sync_base");
        this.store = store;
        String c = store.load();
        cfg = c == null ? null : Json.obj(c);
        state = readState();
    }

    public synchronized boolean isPaired() {
        return cfg != null && !Json.str(cfg, "secret").isEmpty();
    }

    public synchronized Map<String, Object> info() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("paired", isPaired());
        if (cfg != null) {
            m.put("pc_name", Json.str(cfg, "pc_name"));
            m.put("host", Json.str(cfg, "host"));
            m.put("port", Json.lng(cfg, "port", 0));
            m.put("last_sync", Json.lng(cfg, "last_sync", 0));
        }
        return m;
    }

    // ================= Kopplung =================
    /** qr = "cozydiary:1;pc_id;port;code;ip1,ip2;name" (oder manuell zusammengesetzt). */
    public synchronized Map<String, Object> pair(String qr, String deviceName) throws SyncException {
        return pair(qr, deviceName, "");
    }

    /** localVaultUid: Kennung des Tagebuchs, das schon auf dem Handy liegt ("" = noch keins). */
    public synchronized Map<String, Object> pair(String qr, String deviceName, String localVaultUid) throws SyncException {
        String[] p = qr.trim().split(";", 6);
        if (p.length < 5 || !p[0].equals("cozydiary:1")) throw new SyncException("Das ist kein CozyDiary-Kopplungscode.");
        String pcId = p[1], code = p[3].replace("-", "").trim().toUpperCase();
        int port;
        try { port = Integer.parseInt(p[2]); } catch (NumberFormatException e) { throw new SyncException("Ungültiger Port im Code."); }
        List<String> hosts = new ArrayList<>();
        for (String h : p[4].split(",")) if (!h.trim().isEmpty()) hosts.add(h.trim());
        String deviceId = Crypto.randomHex(10);
        String name = deviceName == null || deviceName.isEmpty() ? "Handy" : (deviceName.length() > 40 ? deviceName.substring(0, 40) : deviceName);
        SyncException last = new SyncException("PC nicht erreichbar. Sind Handy und PC im selben WLAN?");
        List<String> candidates = new ArrayList<>(hosts);
        String found = discover(pcId);
        if (found != null) {
            String[] hp = found.split(":");
            if (!candidates.contains(hp[0])) candidates.add(0, hp[0]);
            port = Integer.parseInt(hp[1]);
        }
        for (String host : candidates) {
            try {
                long ts = System.currentTimeMillis() / 1000;
                String proof = Crypto.hex(Crypto.hmacSha256(code.getBytes(StandardCharsets.US_ASCII),
                    ("pair\n" + deviceId + "\n" + name + "\n" + ts).getBytes(StandardCharsets.UTF_8)));
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("device_id", deviceId);
                body.put("device_name", name);
                body.put("ts", ts);
                body.put("proof", proof);
                Resp r = http("POST", host, port, "/api/pair", Json.stringify(body).getBytes(StandardCharsets.UTF_8), null, 4000);
                Map<String, Object> res = Json.obj(new String(r.body, StandardCharsets.UTF_8));
                if (r.code != 200) throw new SyncException(Json.str(res, "error").isEmpty() ? "Kopplung abgelehnt." : Json.str(res, "error"));
                byte[] secret = Crypto.hmacSha256(code.getBytes(StandardCharsets.US_ASCII), ("secret\n" + deviceId).getBytes(StandardCharsets.UTF_8));
                if (!Crypto.constantTimeEquals(Json.str(res, "confirm"), Crypto.hmacHex(secret, "paired\n" + deviceId))) {
                    throw new SyncException("Die Gegenstelle hat sich nicht als dein PC ausgewiesen.");
                }
                String pcUid = Json.str(res, "vault_uid");
                boolean hasLocal = localVaultUid != null && !localVaultUid.isEmpty();
                // Ältere PC-Versionen melden "has_vault" nicht: dann gilt eine Kennung als Zeichen für ein Tagebuch
                boolean pcHasVault = res.containsKey("has_vault") ? Json.bool(res, "has_vault") : !pcUid.isEmpty();
                boolean adopt = !pcHasVault && hasLocal; // PC ist noch leer: er übernimmt das Handy-Tagebuch
                if (!pcHasVault && !hasLocal) { // PC wartet auf ein Handy-Tagebuch, hier ist aber keins
                    Map<String, Object> keep = cfg;
                    cfg = new LinkedHashMap<>();
                    cfg.put("host", host);
                    cfg.put("port", (long) port);
                    cfg.put("device_id", deviceId);
                    cfg.put("secret", Crypto.b64e(secret));
                    try {
                        signed("POST", "/api/adopt/decline", "{\"reason\":\"no_vault\"}".getBytes(StandardCharsets.UTF_8));
                    } catch (Exception ignored) {
                        // egal
                    } finally {
                        cfg = keep;
                    }
                    throw new SyncException("Dieser PC wartet darauf, ein Tagebuch vom Handy zu übernehmen – auf diesem Handy gibt es aber noch keins. Lege hier zuerst eins an („Neu auf diesem Handy starten“) oder am PC ein neues Tagebuch.");
                }
                if (hasLocal && !adopt && !localVaultUid.equals(pcUid)) {
                    throw new SyncException("FOREIGN_VAULT");
                }
                cfg = new LinkedHashMap<>();
                cfg.put("pc_id", pcId);
                cfg.put("pc_name", Json.str(res, "pc_name"));
                cfg.put("host", host);
                cfg.put("port", (long) port);
                cfg.put("device_id", deviceId);
                cfg.put("device_name", name);
                cfg.put("secret", Crypto.b64e(secret));
                cfg.put("vault_uid", adopt ? localVaultUid : pcUid);
                cfg.put("last_sync", 0L);
                if (adopt) cfg.put("adopt_pending", true);
                store.save(Json.stringify(cfg));
                state = emptyState();
                writeState();
                deleteTree(baseDir);
                Map<String, Object> out = new LinkedHashMap<>();
                out.put("ok", true);
                out.put("pc_name", Json.str(res, "pc_name"));
                out.put("adopt", adopt);
                return out;
            } catch (SyncException e) {
                throw e;
            } catch (Exception e) {
                last = new SyncException(unreachableMsg(host, e));
            }
        }
        throw last;
    }

    /** Verständliche Meldung statt „SocketTimeoutException“. */
    static String unreachableMsg(String host, Exception e) {
        if (e instanceof java.net.SocketTimeoutException) {
            return "Der PC (" + host + ") antwortet nicht. Meist blockiert die Windows-Firewall CozyDiary. "
                + "Am PC: Einstellungen → Handy-Sync → „Verbindung prüfen“ → „Jetzt beheben“. "
                + "Außerdem: Handy im selben WLAN, nicht im Gast-WLAN?";
        }
        if (e instanceof java.net.ConnectException) {
            return "Der PC (" + host + ") lehnt die Verbindung ab. Läuft CozyDiary dort und ist der Handy-Sync eingeschaltet?";
        }
        if (e instanceof java.net.NoRouteToHostException || e instanceof java.net.UnknownHostException) {
            return "Der PC (" + host + ") ist von hier aus nicht zu finden. Ist das Handy im selben WLAN wie der PC?";
        }
        return "PC unter " + host + " nicht erreichbar (" + e.getClass().getSimpleName() + ").";
    }

    /** Manuelle Kopplung (Adresse + Code abgetippt): pc_id wird beim PC erfragt. */
    public synchronized Map<String, Object> pairManual(String host, int port, String code, String deviceName) throws SyncException {
        return pairManual(host, port, code, deviceName, "");
    }

    public synchronized Map<String, Object> pairManual(String host, int port, String code, String deviceName, String localVaultUid) throws SyncException {
        String pcId;
        try {
            Resp r = http("GET", host.trim(), port, "/api/hello", null, null, 4000);
            pcId = Json.str(Json.obj(new String(r.body, StandardCharsets.UTF_8)), "pc_id");
        } catch (Exception e) {
            throw new SyncException(unreachableMsg(host + ":" + port, e));
        }
        if (pcId.isEmpty()) throw new SyncException("Unter dieser Adresse läuft kein CozyDiary.");
        return pair("cozydiary:1;" + pcId + ";" + port + ";" + code + ";" + host.trim() + ";PC", deviceName, localVaultUid);
    }

    /** Entkoppeln: Kopplungsdaten und Abgleich-Stand löschen (Tagebuch-Dateien bleiben). */
    public synchronized void unpair() {
        store.clear();
        cfg = null;
        state = emptyState();
        writeState();
        deleteTree(baseDir);
    }

    // ================= Netzwerk =================
    private static class Resp {
        int code;
        byte[] body;
        String sig;
        String hash;
    }

    private Resp http(String method, String host, int port, String pathQuery, byte[] body, Map<String, String> headers, int connectTimeout) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL("http://" + host + ":" + port + pathQuery).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(connectTimeout);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        if (headers != null) for (Map.Entry<String, String> h : headers.entrySet()) c.setRequestProperty(h.getKey(), h.getValue());
        if (body != null && body.length > 0 && !method.equals("GET") && !method.equals("DELETE")) {
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(body.length);
            c.setRequestProperty("Content-Type", "application/octet-stream");
            try (OutputStream os = c.getOutputStream()) { os.write(body); }
        }
        Resp r = new Resp();
        r.code = c.getResponseCode();
        InputStream in = r.code >= 400 ? c.getErrorStream() : c.getInputStream();
        r.body = in == null ? new byte[0] : readAll(in);
        r.sig = c.getHeaderField("X-Cozy-Sig");
        r.hash = c.getHeaderField("X-Cozy-Hash");
        c.disconnect();
        return r;
    }

    private static byte[] readAll(InputStream in) throws IOException {
        try (InputStream i = in) {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = i.read(buf)) > 0) bo.write(buf, 0, n);
            return bo.toByteArray();
        }
    }

    /** Signierte Anfrage; prüft die Signatur der Antwort. */
    private Resp signed(String method, String pathQuery, byte[] body) throws IOException, SyncException {
        byte[] secret = Crypto.b64d(Json.str(cfg, "secret"));
        byte[] b = body == null ? new byte[0] : body;
        long ts = System.currentTimeMillis() / 1000;
        String nonce = Crypto.randomHex(16);
        String sig = Crypto.hmacHex(secret, method + "\n" + pathQuery + "\n" + ts + "\n" + nonce + "\n" + Crypto.sha256Hex(b));
        Map<String, String> h = new LinkedHashMap<>();
        h.put("X-Cozy-Device", Json.str(cfg, "device_id"));
        h.put("X-Cozy-Ts", String.valueOf(ts));
        h.put("X-Cozy-Nonce", nonce);
        h.put("X-Cozy-Sig", sig);
        Resp r = http(method, Json.str(cfg, "host"), (int) Json.lng(cfg, "port", 47913), pathQuery, b, h, 3000);
        if (r.code == 401) throw new SyncException("Der PC kennt dieses Handy nicht mehr – bitte neu koppeln.");
        String expect = Crypto.hmacHex(secret, "resp\n" + nonce + "\n" + r.code + "\n" + Crypto.sha256Hex(r.body));
        if (!Crypto.constantTimeEquals(expect, r.sig)) throw new SyncException("Antwort nicht vom gekoppelten PC (Signatur falsch).");
        return r;
    }

    /** Sucht den PC per UDP-Broadcast im WLAN. Gibt "ip:port" oder null zurück. */
    public static String discover(String pcId) {
        try (DatagramSocket s = new DatagramSocket()) {
            s.setBroadcast(true);
            s.setSoTimeout(1200);
            byte[] q = ("COZYDIARY?" + pcId).getBytes(StandardCharsets.US_ASCII);
            for (String target : new String[]{"255.255.255.255", "127.0.0.1"}) {
                try {
                    s.send(new DatagramPacket(q, q.length, InetAddress.getByName(target), DISCOVERY_PORT));
                } catch (IOException ignored) {
                    // Ziel nicht erreichbar
                }
            }
            byte[] buf = new byte[256];
            long until = System.currentTimeMillis() + 1500;
            while (System.currentTimeMillis() < until) {
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                try {
                    s.receive(p);
                } catch (SocketTimeoutException e) {
                    break;
                }
                String msg = new String(p.getData(), 0, p.getLength(), StandardCharsets.US_ASCII).trim();
                String prefix = "COZYDIARY!" + pcId + "|";
                if (msg.startsWith(prefix)) return p.getAddress().getHostAddress() + ":" + Integer.parseInt(msg.substring(prefix.length()));
            }
        } catch (Exception ignored) {
            // kein WLAN o. Ä.
        }
        return null;
    }

    private boolean reachable() {
        try {
            Resp r = http("GET", Json.str(cfg, "host"), (int) Json.lng(cfg, "port", 47913), "/api/hello", null, null, 1500);
            return r.code == 200 && Json.str(Json.obj(new String(r.body, StandardCharsets.UTF_8)), "pc_id").equals(Json.str(cfg, "pc_id"));
        } catch (Exception e) {
            return false;
        }
    }

    private boolean ensureReachable() {
        if (reachable()) return true;
        String found = discover(Json.str(cfg, "pc_id"));
        if (found == null) return false;
        String[] hp = found.split(":");
        cfg.put("host", hp[0]);
        cfg.put("port", Long.parseLong(hp[1]));
        store.save(Json.stringify(cfg));
        return reachable();
    }

    // ================= Abgleich =================
    private Map<String, Object> emptyState() {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("known", new LinkedHashMap<String, Object>());
        s.put("lh", new LinkedHashMap<String, Object>());
        return s;
    }

    private Map<String, Object> readState() {
        try {
            Map<String, Object> s = Json.obj(new String(Files.readAllBytes(stateFile.toPath()), StandardCharsets.UTF_8));
            if (Json.map(s.get("known")) == null) s.put("known", new LinkedHashMap<String, Object>());
            if (Json.map(s.get("lh")) == null) s.put("lh", new LinkedHashMap<String, Object>());
            return s;
        } catch (Exception e) {
            return emptyState();
        }
    }

    private void writeState() {
        try {
            Vault.atomicWrite(stateFile, Json.stringify(state).getBytes(StandardCharsets.UTF_8));
        } catch (IOException ignored) {
            // nächster Abgleich prüft ohnehin alles
        }
    }

    private Map<String, Object> known() { return Json.map(state.get("known")); }
    private Map<String, Object> lh() { return Json.map(state.get("lh")); }

    private File local(String rel) {
        return new File(dataDir, rel.replace('/', File.separatorChar));
    }

    private File baseCopy(String rel) {
        return new File(baseDir, rel.replace('/', File.separatorChar));
    }

    /** sha256 der lokalen Datei (mit Cache über Größe+Zeitstempel), null wenn nicht vorhanden. */
    private String localHash(String rel) throws IOException {
        File f = local(rel);
        if (!f.isFile()) return null;
        boolean cacheable = rel.startsWith("photos/") && f.length() > 65536;
        if (cacheable) {
            List<Object> c = lh().get(rel) instanceof List ? Json.list(lh(), rel) : null;
            if (c != null && c.size() == 3 && ((Number) c.get(0)).longValue() == f.length() && ((Number) c.get(1)).longValue() == f.lastModified()) {
                return (String) c.get(2);
            }
        }
        String h = Crypto.sha256Hex(Files.readAllBytes(f.toPath()));
        if (cacheable) {
            List<Object> nc = new ArrayList<>();
            nc.add(f.length());
            nc.add(f.lastModified());
            nc.add(h);
            lh().put(rel, nc);
        }
        return h;
    }

    private Set<String> localFiles() throws IOException {
        Set<String> out = new LinkedHashSet<>();
        for (String rel : new String[]{"vault.meta.json", "recurring.enc", "todos.enc", "events.enc"}) if (local(rel).isFile()) out.add(rel);
        for (String sub : new String[]{"entries", "photos"}) {
            File[] fs = new File(dataDir, sub).listFiles();
            if (fs == null) {if(new File(dataDir,sub).exists())throw new IOException("Ordner nicht lesbar");continue;}
            for (File f : fs) {
                String rel = sub + "/" + f.getName();
                if (SYNC_PATH.matcher(rel).matches()) out.add(rel);
            }
        }
        return out;
    }

    private void markSynced(String rel, byte[] blob, String hash) throws IOException {
        known().put(rel, hash);
        if (rel.startsWith("entries/") || rel.equals("recurring.enc") || rel.equals("todos.enc") || rel.equals("events.enc")) Vault.atomicWrite(baseCopy(rel), blob);
    }

    private void markGone(String rel) {
        known().remove(rel);
        lh().remove(rel);
        baseCopy(rel).delete();
    }

    /**
     * Ein kompletter Abgleich. vault darf gesperrt sein – dann werden Konflikte übersprungen
     * und beim nächsten Abgleich im entsperrten Zustand gelöst.
     */
    public synchronized Result sync(Vault vault) {
        Result res = new Result();
        if (!isPaired()) { res.error = "Noch nicht mit dem PC gekoppelt."; return res; }
        try {
            if (!ensureReachable()) { res.error = "PC nicht erreichbar – ist CozyDiary am PC offen und das Handy im selben WLAN? (Klappt es nie: am PC unter Handy-Sync „Verbindung prüfen“.)"; return res; }
            boolean adopting = Json.bool(cfg, "adopt_pending");
            if (adopting) { // Übernahme: zuerst den (verschlüsselten) Tagebuch-Kopf zum leeren PC
                byte[] meta;
                synchronized (vault) { meta = vault.metaBytes(); }
                Resp ar = signed("PUT", "/api/adopt/meta", meta);
                if (ar.code == 422) throw new SyncException(Json.str(Json.obj(new String(ar.body, StandardCharsets.UTF_8)), "error"));
                // 200 = übernommen; 403 = PC hat ihn schon (z. B. zweiter Versuch) -> die Kennungs-Prüfung unten sichert ab
            }
            Resp mr = signed("GET", "/api/manifest", null);
            if (mr.code != 200) throw new SyncException("Manifest-Fehler " + mr.code);
            Map<String, Object> man = Json.obj(new String(mr.body, StandardCharsets.UTF_8));
            String uid = Json.str(man, "vault_uid");
            if (adopting && !uid.equals(vault.vaultUid())) { // nie in ein fremdes PC-Tagebuch hochladen
                throw new SyncException("Auf dem PC liegt ein anderes Tagebuch als auf diesem Handy – zum Schutz wird nichts übertragen.");
            }
            String myUid = Json.str(cfg, "vault_uid");
            String localUid = vault.vaultUid();
            if (!localUid.isEmpty() && !uid.isEmpty() && !uid.equals(localUid)) {
                throw new SyncException("Auf dem PC liegt ein anderes Tagebuch als auf diesem Handy – zum Schutz wird nicht abgeglichen. Bitte unter „Mehr“ die Kopplung aufheben.");
            }
            if (!myUid.isEmpty() && !uid.isEmpty() && !uid.equals(myUid) && vault.hasMeta()) {
                throw new SyncException("Am PC wurde ein anderes Tagebuch eingespielt. Bitte in den Einstellungen „Neu koppeln“ wählen.");
            }
            if (myUid.isEmpty() && !uid.isEmpty()) { cfg.put("vault_uid", uid); store.save(Json.stringify(cfg)); }
            Map<String, Object> files = Json.map(man.get("files"));
            if(files==null || Json.map(files.get("vault.meta.json"))==null ||
               Json.bool(Json.map(files.get("vault.meta.json")),"d"))
                throw new SyncException("Unvollständige PC-Dateiliste. Abgleich pausiert.");
            vault.snapshotBeforeV4();

            Set<String> all = new LinkedHashSet<>(files.keySet());
            all.addAll(localFiles());
            all.addAll(known().keySet());
            // vault.meta.json zuerst, Fotos vor Einträgen hochladen
            List<String> order = new ArrayList<>();
            if (all.remove("vault.meta.json")) order.add("vault.meta.json");
            for (String r : all) if (r.startsWith("photos/")) order.add(r);
            for (String r : all) if (!r.startsWith("photos/")) order.add(r);

            for (String rel : order) {
                if (!SYNC_PATH.matcher(rel).matches()) continue;
                Map<String, Object> srv = Json.map(files.get(rel));
                String srvHash = srv == null || Json.bool(srv, "d") ? null : Json.str(srv, "h");
                String knownHash = known().containsKey(rel) ? Json.str(known(), rel) : null;
                String localH = localHash(rel);
                if(srv==null && knownHash!=null && localH!=null){
                    res.skipped++;continue;
                }
                boolean localChanged = !eq(localH, knownHash);
                boolean srvChanged = !eq(srvHash, knownHash);
                if (!localChanged && !srvChanged) continue;
                if (eq(localH, srvHash)) { // beide gleich
                    if (localH == null) markGone(rel); else markSynced(rel, Files.readAllBytes(local(rel).toPath()), localH);
                    continue;
                }
                if (rel.equals("vault.meta.json")) { // nur PC -> Handy
                    if (srvHash != null) download(vault, rel, res);
                    continue;
                }
                if (srvChanged && !localChanged) {
                    if (srvHash == null) {
                        synchronized (vault) {
                            if (eq(localHash(rel), knownHash)) {
                                Files.deleteIfExists(local(rel).toPath());
                                markGone(rel);
                                noteChange(vault, rel, res);
                                res.deleted++;
                            }
                        }
                    } else {
                        download(vault, rel, res);
                    }
                } else if (localChanged && !srvChanged) {
                    upload(vault, rel, localH, knownHash, res, 0);
                } else {
                    resolveConflict(vault, rel, srvHash, res, 0);
                }
            }
            cfg.put("last_sync", System.currentTimeMillis() / 1000);
            if (adopting && res.skipped == 0) {
                Resp dr = signed("POST", "/api/adopt/done", new byte[0]);
                if (dr.code == 200 || dr.code == 403) { cfg.remove("adopt_pending"); res.adopted = true; }
            }
            store.save(Json.stringify(cfg));
        } catch (SyncException e) {
            res.error = e.getMessage();
        } catch (Exception e) {
            res.error = "Abgleich unterbrochen: " + e.getClass().getSimpleName() + (e.getMessage() == null ? "" : " – " + e.getMessage());
        } finally {
            writeState();
        }
        return res;
    }

    private static boolean eq(String a, String b) {
        return a == null ? b == null : a.equals(b);
    }

    private byte[] fetch(String rel) throws IOException, SyncException {
        Resp r = signed("GET", "/api/file?p=" + rel, null);
        if (r.code == 404) return null;
        if (r.code != 200) throw new SyncException("Download-Fehler " + r.code + " bei " + rel);
        if (!Crypto.sha256Hex(r.body).equals(r.hash)) throw new SyncException("Datei unterwegs beschädigt: " + rel);
        return r.body;
    }

    private void download(Vault vault, String rel, Result res) throws IOException, SyncException {
        byte[] blob = fetch(rel);
        if (blob == null) return;
        String srvHash = Crypto.sha256Hex(blob);
        boolean conflict;
        synchronized (vault) { // während des Schreibens darf die Oberfläche nicht speichern
            String knownHash = known().containsKey(rel) ? Json.str(known(), rel) : null;
            conflict = !eq(localHash(rel), knownHash) && !rel.equals("vault.meta.json");
            if (!conflict) {
                Vault.atomicWrite(local(rel), blob);
                markSynced(rel, blob, srvHash);
                lh().remove(rel);
                noteChange(vault, rel, res);
                res.downloaded++;
            }
        }
        if (conflict) resolveConflict(vault, rel, srvHash, res, 1); // inzwischen hier geändert
    }

    private void noteChange(Vault vault, String rel, Result res) {
        String d = vault.applyExternalChange(rel);
        if (d != null && !res.changedDates.contains(d)) res.changedDates.add(d);
    }

    private void upload(Vault vault, String rel, String localH, String base, Result res, int depth) throws IOException, SyncException {
        Resp r;
        if (localH == null) {
            r = signed("DELETE", "/api/file?p=" + rel + "&base=" + (base == null ? "" : base), null);
            if (r.code == 200) { markGone(rel); res.uploaded++; return; }
        } else {
            byte[] blob;
            synchronized (vault) {
                if (!local(rel).isFile()) return;
                blob = Files.readAllBytes(local(rel).toPath());
            }
            localH = Crypto.sha256Hex(blob);
            r = signed("PUT", "/api/file?p=" + rel + "&base=" + (base == null ? "" : base), blob);
            if (r.code == 200) { markSynced(rel, blob, localH); res.uploaded++; return; }
        }
        Map<String, Object> err = Json.obj(new String(r.body, StandardCharsets.UTF_8));
        if (r.code == 409) {
            String cur = Json.str(err, "current");
            resolveConflict(vault, rel, cur.isEmpty() ? null : cur, res, depth + 1);
            return;
        }
        if (r.code == 422 || r.code == 403) { res.skipped++; return; } // PC lehnt ab (z. B. fremde Datei)
        throw new SyncException("Upload-Fehler " + r.code + ": " + Json.str(err, "error"));
    }

    /** Beide Seiten haben geändert: zusammenführen (Einträge/Routinen) bzw. PC-Stand übernehmen (Fotos). */
    private void resolveConflict(Vault vault, String rel, String srvHash, Result res, int depth) throws IOException, SyncException {
        if (depth > 3) { res.skipped++; return; }
        boolean isEntry = rel.startsWith("entries/");
        boolean isRec = rel.equals("recurring.enc") || rel.equals("todos.enc") || rel.equals("events.enc");
        if ((!isEntry && !isRec) || !vault.isUnlocked()) {
            if (!isEntry && !isRec) { // Foto: PC-Stand gewinnt (Fotos werden nie bearbeitet, nur neu angelegt)
                if (srvHash != null) {
                    byte[] blob = fetch(rel);
                    if (blob != null) {
                        synchronized (vault) {
                            Vault.atomicWrite(local(rel), blob);
                            markSynced(rel, blob, Crypto.sha256Hex(blob));
                            lh().remove(rel);
                        }
                        res.downloaded++;
                    }
                } else {
                    synchronized (vault) { local(rel).delete(); markGone(rel); }
                }
            } else {
                res.skipped++;
            }
            return;
        }
        String aad = isEntry ? "entry:" + rel.substring(8, 18) : (rel.equals("todos.enc") ? "todos" : (rel.equals("events.enc") ? "events" : "recurring"));
        byte[] theirsBlob = srvHash == null ? null : fetch(rel);
        File lf = local(rel);
        File bf = baseCopy(rel);
        byte[] mergedBlob;
        synchronized (vault) {
        try {
            Object theirs = theirsBlob == null ? null : Json.parse(new String(vault.decryptForSync(theirsBlob, aad), StandardCharsets.UTF_8));
            Object ours = lf.isFile() ? Json.parse(new String(vault.decryptForSync(Files.readAllBytes(lf.toPath()), aad), StandardCharsets.UTF_8)) : null;
            Object base = bf.isFile() ? Json.parse(new String(vault.decryptForSync(Files.readAllBytes(bf.toPath()), aad), StandardCharsets.UTF_8)) : null;

            if (theirs == null && ours == null) { markGone(rel); return; }
            if (theirs == null) { mergedBlob = Files.readAllBytes(lf.toPath()); srvHash = null; throw new UploadInstead(); } // am PC gelöscht, hier geändert
            if (ours == null) { // hier gelöscht, am PC geändert -> PC-Stand behalten
                Vault.atomicWrite(lf, theirsBlob);
                markSynced(rel, theirsBlob, srvHash);
                noteChange(vault, rel, res);
                res.downloaded++;
                return;
            }
            if (isEntry) {
                String date = rel.substring(8, 18);
                Map<String, Object> merged = Merge.mergeEntries(Json.map(base), Json.map(ours), Json.map(theirs));
                if (Merge.sameContent(merged, Json.map(theirs))) {
                    Vault.atomicWrite(lf, theirsBlob);
                    markSynced(rel, theirsBlob, srvHash);
                    noteChange(vault, rel, res);
                    res.downloaded++;
                    return;
                }
                merged.put("etag", Crypto.randomHex(8));
                merged.put("rev_by", vault.deviceTag());
                merged.put("date", date);
                mergedBlob = vault.encryptForSync(Json.stringify(merged).getBytes(StandardCharsets.UTF_8), aad);
            } else {
                List<Object> merged = Merge.mergeIdList(base, ours, theirs);
                mergedBlob = vault.encryptForSync(Json.stringify(merged).getBytes(StandardCharsets.UTF_8), aad);
            }
            Vault.atomicWrite(lf, mergedBlob);
            lh().remove(rel);
            noteChange(vault, rel, res);
            res.merged++;
        } catch (UploadInstead u) {
            mergedBlob = null;
        } catch (SyncException | IOException e) {
            throw e;
        } catch (Exception e) {
            res.skipped++; // nicht entschlüsselbar -> nichts anfassen
            return;
        }
        }
        if (mergedBlob == null) { upload(vault, rel, localHash(rel), null, res, depth + 1); return; }
        upload(vault, rel, Crypto.sha256Hex(mergedBlob), srvHash, res, depth + 1);
    }

    // ================= Übernahme durch einen neuen PC (Notfall-Schlüssel) =================
    private Map<String, Object> pendingAdopt;   // Kopplungsdaten, bis der Nutzer am Handy erlaubt

    /** Sucht einen PC, der gerade ein Handy-Tagebuch übernehmen möchte: {host, port, pc_id, pc_name} oder null. */
    public static Map<String, Object> discoverAdopt() {
        try (DatagramSocket s = new DatagramSocket()) {
            s.setBroadcast(true);
            s.setSoTimeout(1200);
            byte[] q = "COZYDIARY?ADOPT".getBytes(StandardCharsets.US_ASCII);
            for (String target : new String[]{"255.255.255.255", "127.0.0.1"}) {
                try {
                    s.send(new DatagramPacket(q, q.length, InetAddress.getByName(target), DISCOVERY_PORT));
                } catch (IOException ignored) {
                    // Ziel nicht erreichbar
                }
            }
            byte[] buf = new byte[512];
            long until = System.currentTimeMillis() + 1500;
            while (System.currentTimeMillis() < until) {
                DatagramPacket p = new DatagramPacket(buf, buf.length);
                try {
                    s.receive(p);
                } catch (SocketTimeoutException e) {
                    break;
                }
                String msg = new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8).trim();
                if (!msg.startsWith("COZYDIARY!")) continue;
                String[] parts = msg.substring(10).split("\\|", 4);
                if (parts.length < 3 || !parts[2].equals("ADOPT")) continue;
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("host", p.getAddress().getHostAddress());
                try { m.put("port", Long.parseLong(parts[1])); } catch (NumberFormatException e) { continue; }
                m.put("pc_id", parts[0]);
                m.put("pc_name", parts.length > 3 ? parts[3] : "PC");
                return m;
            }
        } catch (Exception ignored) {
            // kein WLAN o. Ä.
        }
        return null;
    }

    /**
     * Schritt 1: Der PC bekommt nur den mit dem Notfall-Schlüssel verpackten Schlüssel und muss damit beweisen,
     * dass er den Notfall-Schlüssel kennt. Gibt {pc_name} zurück, oder null, wenn es nicht dein Tagebuch ist.
     */
    public synchronized Map<String, Object> adoptHello(Vault vault, Map<String, Object> pc, String deviceName) throws SyncException {
        if (isPaired()) throw new SyncException("Schon mit einem PC gekoppelt.");
        if (!vault.isUnlocked()) throw new SyncException("Tagebuch ist gesperrt.");
        String host = Json.str(pc, "host"), pcId = Json.str(pc, "pc_id");
        int port = (int) Json.lng(pc, "port", 47913);
        String deviceId = Crypto.randomHex(10);
        String nonce = Crypto.randomHex(16);
        String name = deviceName == null || deviceName.isEmpty() ? "Handy" : (deviceName.length() > 40 ? deviceName.substring(0, 40) : deviceName);
        Map<String, Object> res;
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("device_id", deviceId);
            body.put("device_name", name);
            body.put("ts", System.currentTimeMillis() / 1000);
            body.put("nonce", nonce);
            body.put("rec_wrap", vault.recWrap());
            Resp r = http("POST", host, port, "/api/adopt/hello", Json.stringify(body).getBytes(StandardCharsets.UTF_8), null, 4000);
            res = Json.obj(new String(r.body, StandardCharsets.UTF_8));
            if (r.code == 403) return null; // anderer Notfall-Schlüssel / keine Übernahme aktiv
            if (r.code != 200) throw new SyncException(Json.str(res, "error").isEmpty() ? "Übernahme abgelehnt." : Json.str(res, "error"));
        } catch (IOException e) {
            throw new SyncException("PC nicht erreichbar.");
        }
        String ctx = deviceId + "\n" + nonce + "\n" + Json.str(res, "nonce_pc");
        String expect = Crypto.hex(vault.keyHmac("adopt-pc\n" + ctx + "\n" + pcId));
        if (!pcId.equals(Json.str(res, "pc_id")) || !Crypto.constantTimeEquals(expect, Json.str(res, "proof"))) {
            throw new SyncException("Die Gegenstelle konnte nicht beweisen, dass sie deinen Notfall-Schlüssel kennt.");
        }
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("pc_id", pcId);
        c.put("pc_name", Json.str(res, "pc_name"));
        c.put("host", host);
        c.put("port", (long) port);
        c.put("device_id", deviceId);
        c.put("device_name", name);
        c.put("secret", Crypto.b64e(vault.keyHmac("adopt-secret\n" + ctx)));
        c.put("vault_uid", vault.vaultUid());
        c.put("last_sync", 0L);
        c.put("adopt_pending", true);
        pendingAdopt = c;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pc_name", Json.str(res, "pc_name"));
        return out;
    }

    /** Schritt 2: Nutzer hat erlaubt -> koppeln und alles (verschlüsselt) übertragen. */
    public synchronized Result adoptAccept(Vault vault) throws SyncException {
        if (pendingAdopt == null) throw new SyncException("Keine Übernahme-Anfrage offen.");
        cfg = pendingAdopt;
        pendingAdopt = null;
        store.save(Json.stringify(cfg));
        state = emptyState();
        writeState();
        deleteTree(baseDir);
        return sync(vault);
    }

    /** Nutzer hat abgelehnt: dem PC Bescheid geben, nichts speichern. */
    public synchronized void adoptDecline() {
        if (pendingAdopt == null) return;
        Map<String, Object> keep = cfg;
        cfg = pendingAdopt;
        pendingAdopt = null;
        try {
            signed("POST", "/api/adopt/decline", new byte[0]);
        } catch (Exception ignored) {
            // PC nicht erreichbar – läuft dort ohnehin ab
        } finally {
            cfg = keep;
        }
    }

    public synchronized boolean hasPendingAdopt() {
        return pendingAdopt != null;
    }

    // ================= App-Update vom PC =================
    /** Version der App, die am PC bereitliegt: {available, version_code, version_name, size, sha256}. */
    public synchronized Map<String,Object> design(String uid, String cfg, long stamp) throws IOException, SyncException {
        Map<String,Object> req = new java.util.HashMap<>();
        req.put("uid",uid);req.put("worldConfig",cfg);req.put("worldStamp",stamp);
        Resp r = signed("POST","/api/design",Json.stringify(req).getBytes(StandardCharsets.UTF_8));
        if(r.code!=200) return new java.util.HashMap<>();
        return Json.obj(new String(r.body,StandardCharsets.UTF_8));
    }

    public synchronized Map<String, Object> appInfo() throws IOException, SyncException {
        if (!isPaired()) throw new SyncException("Noch nicht mit dem PC gekoppelt.");
        if (!ensureReachable()) throw new SyncException("PC nicht erreichbar.");
        Resp r = signed("GET", "/api/app", null);
        if (r.code != 200) throw new SyncException("Update-Info nicht verfügbar (" + r.code + ").");
        return Json.obj(new String(r.body, StandardCharsets.UTF_8));
    }

    /** Lädt die neue App vom PC (signierte Antwort) und prüft die Prüfsumme. */
    public synchronized void downloadApp(File dest, String expectedSha256) throws IOException, SyncException {
        if (!ensureReachable()) throw new SyncException("PC nicht erreichbar.");
        Resp r = signed("GET", "/api/app/apk", null);
        if (r.code != 200) throw new SyncException("App-Datei nicht verfügbar (" + r.code + ").");
        String h = Crypto.sha256Hex(r.body);
        if (!h.equals(r.hash) || (expectedSha256 != null && !expectedSha256.isEmpty() && !h.equals(expectedSha256))) {
            throw new SyncException("App-Datei unterwegs beschädigt – bitte erneut versuchen.");
        }
        Vault.atomicWrite(dest, r.body);
    }

    private static class UploadInstead extends RuntimeException {
        UploadInstead() { super(null, null, false, false); }
    }

    private static void deleteTree(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        f.delete();
    }

    public static String relForDate(String date) {
        Matcher m = Vault.DATE_RE.matcher(date);
        return m.matches() ? "entries/" + date + ".enc" : null;
    }
}
