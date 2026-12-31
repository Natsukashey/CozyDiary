package de.cozydiary.core;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * App-Updates über GitHub-Releases – für alle, die CozyDiary nur am Handy nutzen.
 *
 * Abgefragt wird nur das neueste Release dieses einen Projekts (Versionsnummer, Dateiliste).
 * Es werden keinerlei Tagebuch-Daten gesendet. Die geladene APK wird doppelt geprüft:
 * SHA-256 aus SHA256SUMS.txt und – vor der Installation – derselbe Signier-Schlüssel wie die
 * installierte App (macht MainActivity; Android selbst prüft das beim Drüberinstallieren noch einmal).
 *
 * Release-Dateien (legt „EXE bauen.bat“ → Release → GitHub an):
 *   CozyDiary_&lt;Version&gt;_Android.apk, CozyDiary_Android_version.json, SHA256SUMS.txt
 */
public final class GitHubUpdate {
    /** GitHub-Projekt, aus dem Updates kommen. */
    public static final String REPO = "Natsukashey/CozyDiary";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String DL_PREFIX = "https://github.com/" + REPO + "/releases/download/";
    private static final long MAX_APK = 80L * 1024 * 1024;

    private GitHubUpdate() {
    }

    /** Neuestes Release: {version_code, version_name, apk_url, apk_name, size, sha256, notes, tag} oder null. */
    public static Map<String, Object> latest() throws IOException {
        Map<String, Object> rel = Json.obj(new String(get(API, 512 * 1024), StandardCharsets.UTF_8));
        String apkUrl = "", apkName = "", verUrl = "", sumsUrl = "";
        long size = 0;
        List<Object> assets = Json.list(rel, "assets");
        for (Object o : assets) {
            Map<String, Object> a = Json.map(o);
            String name = Json.str(a, "name");
            String url = Json.str(a, "browser_download_url");
            if (!url.startsWith(DL_PREFIX)) continue; // nur Dateien aus genau diesem Projekt
            if (name.endsWith("_Android.apk")) {
                apkUrl = url;
                apkName = name;
                size = Json.lng(a, "size", 0);
            } else if (name.equals("CozyDiary_Android_version.json")) {
                verUrl = url;
            } else if (name.equals("SHA256SUMS.txt")) {
                sumsUrl = url;
            }
        }
        if (apkUrl.isEmpty() || verUrl.isEmpty() || sumsUrl.isEmpty()) return null;
        Map<String, Object> ver = Json.obj(new String(get(verUrl, 16 * 1024), StandardCharsets.UTF_8));
        String sha = "";
        for (String line : new String(get(sumsUrl, 64 * 1024), StandardCharsets.UTF_8).split("\n")) {
            String[] p = line.trim().split("\\s+");
            if (p.length == 2 && p[1].equals(apkName) && p[0].matches("[0-9a-f]{64}")) sha = p[0];
        }
        if (sha.isEmpty()) return null;
        String notes = Json.str(rel, "body");
        if (notes.length() > 700) notes = notes.substring(0, 700) + " …";
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("version_code", Json.lng(ver, "versionCode", 0));
        m.put("version_name", Json.str(ver, "versionName"));
        m.put("apk_url", apkUrl);
        m.put("apk_name", apkName);
        m.put("size", size);
        m.put("sha256", sha);
        m.put("notes", notes);
        m.put("tag", Json.str(rel, "tag_name"));
        return m;
    }

    /** Lädt die APK und prüft Größe und SHA-256. */
    public static void download(String url, long size, String sha256, File dest) throws IOException {
        if (!url.startsWith(DL_PREFIX)) throw new IOException("Unerwartete Download-Adresse.");
        if (size <= 0 || size > MAX_APK) throw new IOException("Unerwartete Dateigröße.");
        File tmp = new File(dest.getPath() + ".part");
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
            if (c.getResponseCode() != 200) throw new IOException("Download fehlgeschlagen (" + c.getResponseCode() + ").");
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[64 * 1024];
            long total = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > MAX_APK) throw new IOException("Datei zu groß.");
                md.update(buf, 0, n);
                out.write(buf, 0, n);
            }
            out.getFD().sync();
            if (total != size || !Crypto.hex(md.digest()).equals(sha256)) {
                throw new IOException("Die geladene Datei ist beschädigt oder stimmt nicht – bitte später erneut versuchen.");
            }
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        } finally {
            c.disconnect();
        }
        if (!tmp.renameTo(dest)) {
            dest.delete();
            if (!tmp.renameTo(dest)) throw new IOException("Update-Datei konnte nicht gespeichert werden.");
        }
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setUseCaches(false);
        c.setConnectTimeout(8000);
        c.setReadTimeout(20000);
        c.setInstanceFollowRedirects(true); // github.com -> objects.githubusercontent.com (beides https)
        c.setRequestProperty("User-Agent", "CozyDiary-App");
        c.setRequestProperty("Accept", "application/vnd.github+json, application/octet-stream, */*");
        return c;
    }

    private static byte[] get(String url, int max) throws IOException {
        HttpURLConnection c = open(url);
        try {
            int code = c.getResponseCode();
            if (code == 404) throw new IOException("Noch kein Release veröffentlicht.");
            if (code != 200) throw new IOException("GitHub antwortet nicht (" + code + ").");
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    bo.write(buf, 0, n);
                    if (bo.size() > max) throw new IOException("Antwort zu groß.");
                }
                return bo.toByteArray();
            }
        } finally {
            c.disconnect();
        }
    }
}
