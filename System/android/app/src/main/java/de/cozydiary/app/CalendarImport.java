package de.cozydiary.app;

import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Liest lokal auf dem Handy vorhandene Kalender (rein lesend via CalendarContract).
 * Es werden keine Daten ins Internet gesendet und keine Termine im Handy-Kalender verändert.
 */
final class CalendarImport {
    private CalendarImport() {}

    static List<Object> listCalendars(ContentResolver cr) {
        List<Object> out = new ArrayList<>();
        String[] proj = {
            CalendarContract.Calendars._ID,
            CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,
            CalendarContract.Calendars.ACCOUNT_NAME,
            CalendarContract.Calendars.CALENDAR_COLOR,
            CalendarContract.Calendars.VISIBLE,
        };
        try (Cursor c = cr.query(CalendarContract.Calendars.CONTENT_URI, proj, null, null,
            CalendarContract.Calendars.CALENDAR_DISPLAY_NAME + " ASC")) {
            if (c == null) return out;
            while (c.moveToNext()) {
                long id = c.getLong(0);
                String name = c.getString(1);
                String acc = c.getString(2);
                int color = c.getInt(3);
                int vis = c.getInt(4);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", id);
                m.put("name", (name == null || name.trim().isEmpty()) ? ("Kalender #" + id) : name.trim());
                m.put("account", acc == null ? "" : acc.trim());
                m.put("color", String.format(Locale.ROOT, "#%06X", (0xFFFFFF & color)));
                m.put("visible", vis != 0);
                out.add(m);
            }
        } catch (SecurityException e) {
            throw e;
        } catch (Exception ignored) {
            // leere Liste zurückgeben
        }
        return out;
    }

    static List<Map<String, Object>> readEvents(ContentResolver cr, List<Long> calIds) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (calIds == null || calIds.isEmpty()) return out;

        Map<Long, String> calNames = new HashMap<>();
        for (Object o : listCalendars(cr)) {
            if (o instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> m = (Map<String, Object>) o;
                Object idObj = m.get("id");
                if (idObj instanceof Number) calNames.put(((Number) idObj).longValue(), String.valueOf(m.get("name")));
            }
        }

        StringBuilder placeholders = new StringBuilder();
        String[] args = new String[calIds.size()];
        for (int i = 0; i < calIds.size(); i++) {
            if (i > 0) placeholders.append(',');
            placeholders.append('?');
            args[i] = String.valueOf(calIds.get(i));
        }

        String sel = CalendarContract.Events.DELETED + "=0 AND "
            + CalendarContract.Events.CALENDAR_ID + " IN (" + placeholders + ")";
        String[] proj = {
            CalendarContract.Events._ID,
            CalendarContract.Events.CALENDAR_ID,
            CalendarContract.Events.TITLE,
            CalendarContract.Events.DTSTART,
            CalendarContract.Events.DTEND,
            CalendarContract.Events.ALL_DAY,
            CalendarContract.Events.RRULE,
            CalendarContract.Events.DESCRIPTION,
            CalendarContract.Events._SYNC_ID,
            CalendarContract.Events.UID_2445,
        };

        Uri uri = CalendarContract.Events.CONTENT_URI;
        SimpleDateFormat fmtLocal = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        SimpleDateFormat fmtUtc = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        fmtUtc.setTimeZone(TimeZone.getTimeZone("UTC"));

        try (Cursor c = cr.query(uri, proj, sel, args, CalendarContract.Events.DTSTART + " ASC")) {
            if (c == null) return out;
            while (c.moveToNext() && out.size() < 2000) {
                long evId = c.getLong(0);
                long calId = c.getLong(1);
                String title = c.getString(2);
                if (title == null || title.trim().isEmpty()) continue;
                title = title.trim();
                long dtStart = c.getLong(3);
                if (dtStart <= 0) continue;
                long dtEnd = c.isNull(4) ? 0L : c.getLong(4);
                boolean allDay = c.getInt(5) != 0;
                String rrule = c.getString(6);
                String desc = c.getString(7);
                String syncId = c.getString(8);
                String uid2445 = c.getString(9);

                SimpleDateFormat fmt = allDay ? fmtUtc : fmtLocal;
                String dateStr = fmt.format(new Date(dtStart));
                String endStr = "";
                if (dtEnd > dtStart) {
                    long adjEnd = allDay ? (dtEnd - 1000L) : dtEnd;
                    if (adjEnd > dtStart) {
                        String cand = fmt.format(new Date(adjEnd));
                        if (cand.compareTo(dateStr) > 0) endStr = cand;
                    }
                }

                String lowTitle = title.toLowerCase(Locale.ROOT);
                String cat = "event";
                if (lowTitle.contains("geburtstag") || lowTitle.contains("birthday") || lowTitle.contains("bday") || lowTitle.contains("b-day")) {
                    cat = "birthday";
                } else if (lowTitle.contains("jahrestag") || lowTitle.contains("hochzeitstag") || lowTitle.contains("anniversary") || lowTitle.contains("jubil")) {
                    cat = "anniversary";
                } else if (lowTitle.contains("urlaub") || lowTitle.contains("ferien") || lowTitle.contains("reise") || lowTitle.contains("feiertag")) {
                    cat = "holiday";
                }

                boolean yearly = (rrule != null && rrule.toUpperCase(Locale.ROOT).contains("FREQ=YEARLY"))
                    || cat.equals("birthday") || cat.equals("anniversary");

                long startYear = 0;
                if (yearly && (cat.equals("birthday") || cat.equals("anniversary"))) {
                    int curYear = Calendar.getInstance().get(Calendar.YEAR);
                    int yr = Integer.parseInt(dateStr.substring(0, 4));
                    if (yr >= 1900 && yr <= curYear) startYear = yr;
                }

                String suid;
                if (uid2445 != null && !uid2445.trim().isEmpty()) {
                    suid = "cal:" + uid2445.trim();
                } else if (syncId != null && !syncId.trim().isEmpty()) {
                    suid = "cal:" + calId + ":" + syncId.trim();
                } else {
                    suid = "cal:" + calId + ":" + evId;
                }

                Map<String, Object> m = new LinkedHashMap<>();
                m.put("title", title.length() > 140 ? title.substring(0, 140) : title);
                m.put("date", dateStr);
                m.put("end_date", endStr);
                m.put("yearly", yearly);
                m.put("category", cat);
                m.put("start_year", startYear);
                m.put("source_uid", suid.length() > 180 ? suid.substring(0, 180) : suid);
                m.put("calendar_name", calNames.containsKey(calId) ? calNames.get(calId) : "");
                String notes = desc == null ? "" : desc.trim();
                m.put("notes", notes.length() > 300 ? notes.substring(0, 300) : notes);
                out.add(m);
            }
        }
        return out;
    }
}
