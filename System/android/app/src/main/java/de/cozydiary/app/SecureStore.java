package de.cozydiary.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

import de.cozydiary.core.SyncClient;

/**
 * Schlüssel im Android-Keystore (verlassen nie den sicheren Speicher des Handys):
 *  - "cozy_store": schützt die Kopplungsdaten (Geräte-Schlüssel) für den Sync
 *  - "cozy_bio":   schützt den Tresor-Schlüssel für das Entsperren per Fingerabdruck
 */
public final class SecureStore {
    private SecureStore() {}

    static final String STORE_ALIAS = "cozy_store";
    static final String BIO_ALIAS = "cozy_bio";

    static SecretKey getOrCreateKey(String alias, boolean requireBiometric) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(alias)) {
            return (SecretKey) ks.getKey(alias, null);
        }
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(alias,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256);
        if (requireBiometric) {
            b.setUserAuthenticationRequired(true);
            b.setInvalidatedByBiometricEnrollment(true);
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(b.build());
        return kg.generateKey();
    }

    static void deleteKey(String alias) {
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(alias)) ks.deleteEntry(alias);
        } catch (Exception ignored) {
            // nichts zu löschen
        }
    }

    /** Kopplungsdaten verschlüsselt in einer Datei. */
    static final class SyncSecretStore implements SyncClient.SecretStore {
        private final File file;

        SyncSecretStore(File file) {
            this.file = file;
        }

        @Override
        public String load() {
            try {
                if (!file.isFile()) return null;
                byte[] all = Files.readAllBytes(file.toPath());
                byte[] iv = new byte[12];
                System.arraycopy(all, 0, iv, 0, 12);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, getOrCreateKey(STORE_ALIAS, false), new GCMParameterSpec(128, iv));
                return new String(c.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
            } catch (Exception e) {
                return null;
            }
        }

        @Override
        public void save(String json) {
            try {
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, getOrCreateKey(STORE_ALIAS, false));
                byte[] ct = c.doFinal(json.getBytes(StandardCharsets.UTF_8));
                byte[] iv = c.getIV();
                byte[] out = new byte[iv.length + ct.length];
                System.arraycopy(iv, 0, out, 0, iv.length);
                System.arraycopy(ct, 0, out, iv.length, ct.length);
                File tmp = new File(file.getPath() + ".tmp");
                Files.write(tmp.toPath(), out);
                if (!tmp.renameTo(file)) throw new IllegalStateException("Kopplungsdaten nicht gespeichert");
            } catch (Exception e) {
                throw new IllegalStateException("Kopplungsdaten konnten nicht sicher gespeichert werden", e);
            }
        }

        @Override
        public void clear() {
            file.delete();
        }
    }

    // ---------- Fingerabdruck: verschlüsselter Tresor-Schlüssel in den Einstellungen ----------
    static boolean bioEnabled(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences("bio", Context.MODE_PRIVATE);
        return p.contains("ct") && p.contains("iv");
    }

    static void saveBio(Context ctx, byte[] iv, byte[] ct) {
        ctx.getSharedPreferences("bio", Context.MODE_PRIVATE).edit()
            .putString("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
            .putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP))
            .apply();
    }

    static byte[] bioIv(Context ctx) {
        return Base64.decode(ctx.getSharedPreferences("bio", Context.MODE_PRIVATE).getString("iv", ""), Base64.NO_WRAP);
    }

    static byte[] bioCt(Context ctx) {
        return Base64.decode(ctx.getSharedPreferences("bio", Context.MODE_PRIVATE).getString("ct", ""), Base64.NO_WRAP);
    }

    static void clearBio(Context ctx) {
        ctx.getSharedPreferences("bio", Context.MODE_PRIVATE).edit().clear().apply();
        deleteKey(BIO_ALIAS);
    }
}
