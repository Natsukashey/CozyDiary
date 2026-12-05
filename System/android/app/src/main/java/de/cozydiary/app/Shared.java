package de.cozydiary.app;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.File;

import de.cozydiary.core.Crypto;
import de.cozydiary.core.SyncClient;
import de.cozydiary.core.Vault;

/**
 * Ein Tagebuch und ein Abgleich pro App-Prozess – gemeinsam für Oberfläche und Hintergrund-Abgleich,
 * damit beide nie gleichzeitig an denselben Dateien arbeiten.
 */
final class Shared {
    private static Vault vault;
    private static SyncClient sync;
    /** Wird von der geöffneten App gesetzt: Hintergrund-Abgleich hat etwas geändert. */
    static volatile Runnable onBackgroundChange;

    private Shared() {
    }

    static synchronized Vault vault(Context ctx) {
        if (vault == null) {
            File appDir = ctx.getApplicationContext().getFilesDir();
            vault = new Vault(new File(appDir, "data"), "android_" + deviceId(ctx));
        }
        return vault;
    }

    static synchronized SyncClient sync(Context ctx) {
        if (sync == null) {
            File appDir = ctx.getApplicationContext().getFilesDir();
            sync = new SyncClient(appDir, new File(appDir, "data"),
                new SecureStore.SyncSecretStore(new File(appDir, "sync_cfg.bin")));
        }
        return sync;
    }

    private static String deviceId(Context ctx) {
        SharedPreferences p = ctx.getApplicationContext().getSharedPreferences("device", Context.MODE_PRIVATE);
        String id = p.getString("id", null);
        if (id == null) {
            id = Crypto.randomHex(6);
            p.edit().putString("id", id).apply();
        }
        return id;
    }
}
