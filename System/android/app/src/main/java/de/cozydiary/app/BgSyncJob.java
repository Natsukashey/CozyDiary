package de.cozydiary.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

import de.cozydiary.core.SyncClient;
import de.cozydiary.core.Vault;

/**
 * Abgleich im Hintergrund: Android startet ihn etwa alle 15 Minuten, nur im WLAN (nicht-getaktetes Netz)
 * und nur, wenn das Handy mit einem PC gekoppelt ist. Es werden nur verschlüsselte Dateien bewegt –
 * das klappt auch bei gesperrtem Tagebuch. Wurde derselbe Tag auf beiden Geräten geändert,
 * bleibt er unangetastet und wird beim nächsten Entsperren zusammengeführt.
 */
public class BgSyncJob extends JobService {
    static final int JOB_ID = 4791;
    private volatile Thread worker;

    static boolean enabled(Context ctx) {
        return ctx.getSharedPreferences("settings", MODE_PRIVATE).getBoolean("bg_sync", true);
    }

    /** Plant den Abgleich ein bzw. entfernt ihn (nicht gekoppelt / ausgeschaltet). */
    static void update(Context ctx) {
        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        boolean want = enabled(ctx) && Shared.sync(ctx).isPaired();
        if (!want) {
            js.cancel(JOB_ID);
            return;
        }
        for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == JOB_ID) return; // schon eingeplant
        JobInfo info = new JobInfo.Builder(JOB_ID, new ComponentName(ctx, BgSyncJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
            .setPeriodic(15 * 60 * 1000L)
            .setPersisted(true)
            .build();
        try {
            js.schedule(info);
        } catch (RuntimeException ignored) {
            // z. B. zu viele Aufträge – dann eben beim nächsten App-Start
        }
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        Context ctx = getApplicationContext();
        SyncClient sync = Shared.sync(ctx);
        if (!enabled(ctx) || !sync.isPaired()) return false;
        Vault vault = Shared.vault(ctx);
        worker = new Thread(() -> {
            try {
                SyncClient.Result r = sync.sync(vault);
                Runnable cb = Shared.onBackgroundChange;
                if (cb != null && r.error == null && (!r.changedDates.isEmpty() || r.merged > 0)) cb.run();
            } catch (Throwable ignored) {
                // nächster Versuch beim nächsten Intervall
            } finally {
                jobFinished(params, false);
            }
        }, "CozyBgSync");
        worker.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        // Android bricht ab (z. B. WLAN weg). Laufende Datei-Schreibvorgänge sind atomar – einfach später weiter.
        Thread t = worker;
        if (t != null) t.interrupt();
        return false;
    }
}
