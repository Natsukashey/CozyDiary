package de.cozydiary.app;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.net.Uri;

import androidx.exifinterface.media.ExifInterface;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Fotos wie am PC aufbereiten: max. 1600 px, richtig gedreht, JPEG ohne Standort-/EXIF-Daten + Vorschaubild. */
final class PhotoUtil {
    private PhotoUtil() {}

    static final int FULL = 1600;
    static final int THUMB = 480;

    /** Gibt {jpegVoll, jpegVorschau} zurück. */
    static byte[][] process(ContentResolver cr, Uri uri) throws IOException {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream in = cr.openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, bounds);
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw new IOException("Das Bild konnte nicht gelesen werden.");
        int sample = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= FULL) sample *= 2;
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sample;
        Bitmap bm;
        try (InputStream in = cr.openInputStream(uri)) {
            bm = BitmapFactory.decodeStream(in, null, opts);
        }
        if (bm == null) throw new IOException("Das Bild konnte nicht gelesen werden.");

        int rotate = 0;
        try (InputStream in = cr.openInputStream(uri)) {
            if (in != null) {
                int o = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                if (o == ExifInterface.ORIENTATION_ROTATE_90) rotate = 90;
                else if (o == ExifInterface.ORIENTATION_ROTATE_180) rotate = 180;
                else if (o == ExifInterface.ORIENTATION_ROTATE_270) rotate = 270;
            }
        } catch (Exception ignored) {
            // ohne EXIF einfach so lassen
        }
        Bitmap full = scale(bm, FULL);
        if (rotate != 0) {
            Matrix m = new Matrix();
            m.postRotate(rotate);
            Bitmap r = Bitmap.createBitmap(full, 0, 0, full.getWidth(), full.getHeight(), m, true);
            if (r != full) full.recycle();
            full = r;
        }
        Bitmap thumb = scale(full, THUMB);
        byte[][] out = {jpeg(full, 84), jpeg(thumb, 80)};
        if (thumb != full) thumb.recycle();
        full.recycle();
        return out;
    }

    private static Bitmap scale(Bitmap b, int max) {
        int w = b.getWidth(), h = b.getHeight();
        if (Math.max(w, h) <= max) return b;
        float f = (float) max / Math.max(w, h);
        return Bitmap.createScaledBitmap(b, Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f)), true);
    }

    private static byte[] jpeg(Bitmap b, int q) {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, q, bo);
        return bo.toByteArray();
    }
}
