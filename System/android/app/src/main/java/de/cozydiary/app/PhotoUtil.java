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
    static final int MAX_GIF_BYTES = 12 * 1024 * 1024;

    static boolean isGif(byte[] b) {
        return b != null && b.length >= 6 && b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8'
            && (b[4] == '7' || b[4] == '9') && b[5] == 'a';
    }

    /** Gibt {bildVoll (JPEG oder animiertes GIF), jpegVorschau} zurück. */
    static byte[][] process(ContentResolver cr, Uri uri) throws IOException {
        byte[] head = new byte[6];
        int headRead = 0;
        try (InputStream in = cr.openInputStream(uri)) {
            if (in != null) headRead = in.read(head);
        }
        if (headRead == 6 && isGif(head)) {
            ByteArrayOutputStream rawOut = new ByteArrayOutputStream();
            try (InputStream in = cr.openInputStream(uri)) {
                if (in == null) throw new IOException("GIF konnte nicht gelesen werden.");
                byte[] buf = new byte[32768];
                int r;
                while ((r = in.read(buf)) > 0) {
                    if (rawOut.size() + r > MAX_GIF_BYTES) throw new IOException("Das GIF ist größer als 12 MB.");
                    rawOut.write(buf, 0, r);
                }
            }
            byte[] gifBytes = rawOut.toByteArray();
            Bitmap first = BitmapFactory.decodeByteArray(gifBytes, 0, gifBytes.length);
            byte[] thumbBytes = null;
            if (first != null) {
                Bitmap th = scale(first, THUMB);
                thumbBytes = jpeg(th, 80);
                if (th != first) th.recycle();
                first.recycle();
            }
            return new byte[][]{gifBytes, thumbBytes};
        }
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

    /** Dreht ein entschlüsseltes JPEG um 90/180/270 Grad im Uhrzeigersinn und erzeugt ein neues Vorschaubild. */
    static byte[][] rotateJpeg(byte[] jpegBytes, int degrees) throws IOException {
        int deg = ((degrees % 360) + 360) % 360;
        if (deg != 90 && deg != 180 && deg != 270) throw new IOException("Ungültiger Drehwinkel.");
        if (jpegBytes == null || jpegBytes.length == 0) throw new IOException("Foto nicht gefunden.");
        if (isGif(jpegBytes)) throw new IOException("Animierte GIFs können nicht gedreht werden.");
        Bitmap bm = BitmapFactory.decodeByteArray(jpegBytes, 0, jpegBytes.length);
        if (bm == null) throw new IOException("Das Bild konnte nicht gelesen werden.");
        Matrix m = new Matrix();
        m.postRotate(deg);
        Bitmap rot = Bitmap.createBitmap(bm, 0, 0, bm.getWidth(), bm.getHeight(), m, true);
        if (rot != bm) bm.recycle();
        Bitmap thumb = scale(rot, THUMB);
        byte[][] out = {jpeg(rot, 86), jpeg(thumb, 80)};
        if (thumb != rot) thumb.recycle();
        rot.recycle();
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
