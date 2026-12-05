package de.cozydiary.core;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Verschlüsselung im exakt gleichen Format wie crypto_vault.py am PC. */
public final class Crypto {
    private Crypto() {}

    public static final byte[] MAGIC = {'C', 'D', '0', '1'};
    private static final SecureRandom RNG = new SecureRandom();

    public static byte[] random(int n) {
        byte[] b = new byte[n];
        RNG.nextBytes(b);
        return b;
    }

    public static String randomHex(int bytes) {
        return hex(random(bytes));
    }

    /** "CD01" + nonce(12) + AES-256-GCM(ciphertext || tag) */
    public static byte[] encryptBlob(byte[] key, byte[] plain, byte[] aad) {
        try {
            byte[] nonce = random(12);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
            if (aad != null && aad.length > 0) c.updateAAD(aad);
            byte[] ct = c.doFinal(plain);
            byte[] out = new byte[4 + 12 + ct.length];
            System.arraycopy(MAGIC, 0, out, 0, 4);
            System.arraycopy(nonce, 0, out, 4, 12);
            System.arraycopy(ct, 0, out, 16, ct.length);
            return out;
        } catch (Exception e) {
            throw new IllegalStateException("Verschlüsseln fehlgeschlagen", e);
        }
    }

    public static byte[] decryptBlob(byte[] key, byte[] blob, byte[] aad) throws java.security.GeneralSecurityException {
        if (blob == null || blob.length < 32 || blob[0] != 'C' || blob[1] != 'D' || blob[2] != '0' || blob[3] != '1') {
            throw new java.security.GeneralSecurityException("Keine gültige CozyDiary-Datei");
        }
        byte[] nonce = new byte[12];
        System.arraycopy(blob, 4, nonce, 0, 12);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        if (aad != null && aad.length > 0) c.updateAAD(aad);
        return c.doFinal(blob, 16, blob.length - 16);
    }

    public static byte[] aesGcmDecryptRaw(byte[] key, byte[] nonce, byte[] ctWithTag, byte[] aad) throws java.security.GeneralSecurityException {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        if (aad != null && aad.length > 0) c.updateAAD(aad);
        return c.doFinal(ctWithTag);
    }

    /** Leitet den Schlüssel-Schlüssel ab – Argon2id oder (ältere Tresore) PBKDF2-HMAC-SHA256. */
    public static byte[] deriveKek(String secret, byte[] salt, Map<String, Object> block) {
        String kdf = Json.str(block, "kdf");
        byte[] pw = secret.getBytes(StandardCharsets.UTF_8);
        if ("argon2id".equals(kdf)) {
            return Argon2id.derive(pw, salt,
                (int) Json.lng(block, "iterations", 3),
                (int) Json.lng(block, "memory_cost", 131072),
                (int) Json.lng(block, "lanes", 4), 32);
        }
        return pbkdf2Sha256(pw, salt, (int) Json.lng(block, "iterations", 600000), 32);
    }

    /** Entpackt den Tresor-Schlüssel aus vault.meta.json (pw_wrap bzw. rec_wrap). */
    public static byte[] unwrapKey(Map<String, Object> block, String secret, String aad) throws java.security.GeneralSecurityException {
        byte[] salt = b64d(Json.str(block, "salt"));
        byte[] nonce = b64d(Json.str(block, "nonce"));
        byte[] ct = b64d(Json.str(block, "ct"));
        byte[] kek = deriveKek(secret, salt, block);
        return aesGcmDecryptRaw(kek, nonce, ct, aad.getBytes(StandardCharsets.UTF_8));
    }

    /** Gegenstück zu unwrapKey – erzeugt einen pw_wrap/rec_wrap-Block exakt wie crypto_vault.py (Argon2id). */
    public static Map<String, Object> wrapKey(byte[] masterKey, String secret, String aad) {
        try {
            byte[] salt = random(16);
            Map<String, Object> block = new java.util.LinkedHashMap<>();
            block.put("kdf", "argon2id");
            block.put("memory_cost", 131072L);
            block.put("iterations", 3L);
            block.put("lanes", 4L);
            byte[] kek = deriveKek(secret, salt, block);
            byte[] nonce = random(12);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(kek, "AES"), new GCMParameterSpec(128, nonce));
            c.updateAAD(aad.getBytes(StandardCharsets.UTF_8));
            byte[] ct = c.doFinal(masterKey);
            block.put("salt", b64e(salt));
            block.put("nonce", b64e(nonce));
            block.put("ct", b64e(ct));
            return block;
        } catch (Exception e) {
            throw new IllegalStateException("Schlüssel konnte nicht verpackt werden", e);
        }
    }

    /** COZY-XXXX-XXXX-XXXX-XXXX-XXXX (20 Zeichen, gleiches Alphabet wie am PC). */
    public static String newRecoveryKey() {
        String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder b = new StringBuilder("COZY");
        for (int i = 0; i < 20; i++) {
            if (i % 4 == 0) b.append('-');
            b.append(alphabet.charAt(RNG.nextInt(alphabet.length())));
        }
        return b.toString();
    }

    public static String normalizeRecovery(String key) {
        String n = key == null ? "" : key.toUpperCase(java.util.Locale.ROOT).replaceAll("[^A-Z0-9]", "");
        return n.startsWith("COZY") ? n.substring(4) : n;
    }

    public static byte[] pbkdf2Sha256(byte[] password, byte[] salt, int iterations, int dkLen) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(password.length == 0 ? new byte[1] : password, "HmacSHA256"));
            if (password.length == 0) { // HMAC mit leerem Schlüssel
                mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(new byte[64], "HmacSHA256"));
            }
            byte[] out = new byte[dkLen];
            int blocks = (dkLen + 31) / 32;
            for (int i = 1; i <= blocks; i++) {
                mac.update(salt);
                mac.update(new byte[]{(byte) (i >>> 24), (byte) (i >>> 16), (byte) (i >>> 8), (byte) i});
                byte[] u = mac.doFinal();
                byte[] t = u.clone();
                for (int k = 1; k < iterations; k++) {
                    u = mac.doFinal(u);
                    for (int j = 0; j < t.length; j++) t[j] ^= u[j];
                }
                System.arraycopy(t, 0, out, (i - 1) * 32, Math.min(32, dkLen - (i - 1) * 32));
            }
            return out;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public static byte[] hmacSha256(byte[] key, byte[] msg) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(msg);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public static String hmacHex(byte[] key, String msg) {
        return hex(hmacSha256(key, msg.getBytes(StandardCharsets.UTF_8)));
    }

    public static String sha256Hex(byte[] data) {
        try {
            return hex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public static boolean constantTimeEquals(String a, String b) {
        return a != null && b != null && MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    public static String hex(byte[] b) {
        StringBuilder s = new StringBuilder(b.length * 2);
        for (byte x : b) s.append(String.format("%02x", x & 0xff));
        return s.toString();
    }

    public static byte[] b64d(String s) {
        return Base64.getDecoder().decode(s);
    }

    public static String b64e(byte[] b) {
        return Base64.getEncoder().encodeToString(b);
    }
}
