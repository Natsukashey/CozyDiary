package de.cozydiary.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;

/** 1:1-Umsetzung von app/sync_merge.py (3-Wege-Merge von Tages-Einträgen). */
public final class Merge {
    private Merge() {}

    public static final String CONFLICT_SEPARATOR = "\n\n――― ✍️ Gleichzeitig auf einem anderen Gerät geschrieben ―――\n\n";
    private static final String[] PREFER_OURS = {"title", "mood", "prompt"};
    public static final String[] CONTENT_FIELDS = {"title", "body", "mood", "highlight", "tags", "favorite", "todos",
        "photos", "prompt", "dismissed_recurring"};

    private static String s(Object v) {
        return v == null ? "" : String.valueOf(v);
    }

    public static String mergeText(Object base0, Object ours0, Object theirs0, String sep) {
        String base = s(base0), ours = s(ours0), theirs = s(theirs0);
        if (ours.equals(theirs)) return ours;
        if (ours.equals(base)) return theirs;
        if (theirs.equals(base)) return ours;
        if (!base.isEmpty() && ours.startsWith(base) && theirs.startsWith(base)) return ours + theirs.substring(base.length());
        if (ours.contains(theirs)) return ours;
        if (theirs.contains(ours)) return theirs;
        return ours + sep + theirs;
    }

    private static Object mergeScalar(Object base, Object ours, Object theirs) {
        if (Objects.equals(ours, theirs)) return ours;
        if (Objects.equals(ours, base)) return theirs;
        return ours;
    }

    private static List<Object> strList(Object o) {
        List<Object> out = new ArrayList<>();
        if (o instanceof List) for (Object x : (List<?>) o) if (x != null) out.add(String.valueOf(x));
        return out;
    }

    public static List<Object> mergeStrList(Object base, Object ours, Object theirs) {
        Set<String> b = lower(strList(base)), o = lower(strList(ours)), t = lower(strList(theirs));
        List<Object> result = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        for (List<Object> src : java.util.Arrays.asList(strList(ours), strList(theirs))) {
            for (Object x0 : src) {
                String x = (String) x0, k = x.toLowerCase();
                if (seen.contains(k)) continue;
                boolean inB = b.contains(k), inO = o.contains(k), inT = t.contains(k);
                if ((inO && inT) || (!inB && (inO || inT))) {
                    seen.add(k);
                    result.add(x);
                }
            }
        }
        return result;
    }

    private static Set<String> lower(List<Object> l) {
        Set<String> s = new LinkedHashSet<>();
        for (Object x : l) s.add(((String) x).toLowerCase());
        return s;
    }

    private static Map<String, Object> mergeItem(Map<String, Object> base, Map<String, Object> ours, Map<String, Object> theirs) {
        if (base == null) base = new LinkedHashMap<>();
        Map<String, Object> out = new LinkedHashMap<>();
        Set<String> keys = new LinkedHashSet<>(ours.keySet());
        keys.addAll(theirs.keySet());
        for (String k : keys) {
            if (k.equals("text") || k.equals("caption")) out.put(k, mergeText(base.get(k), ours.get(k), theirs.get(k), " / "));
            else out.put(k, mergeScalar(base.get(k), ours.get(k), theirs.get(k)));
        }
        return out;
    }

    private static Map<String, Map<String, Object>> byId(Object list) {
        Map<String, Map<String, Object>> m = new LinkedHashMap<>();
        if (list instanceof List) {
            for (Object x : (List<?>) list) {
                Map<String, Object> d = Json.map(x);
                if (d != null && d.get("id") != null && !s(d.get("id")).isEmpty()) m.put(s(d.get("id")), d);
            }
        }
        return m;
    }

    public static List<Object> mergeIdList(Object base, Object ours, Object theirs) {
        Map<String, Map<String, Object>> b = byId(base), o = byId(ours), t = byId(theirs);
        List<String> order = new ArrayList<>();
        for (String id : o.keySet()) if (!order.contains(id)) order.add(id);
        for (String id : t.keySet()) if (!order.contains(id)) order.add(id);
        List<Object> result = new ArrayList<>();
        for (String id : order) {
            Map<String, Object> bi = b.get(id), oi = o.get(id), ti = t.get(id);
            if (oi != null && ti != null) result.add(mergeItem(bi, oi, ti));
            else if (oi != null) { if (bi == null || !Json.stringify(oi).equals(Json.stringify(bi))) result.add(oi); }
            else if (ti != null) { if (bi == null || !Json.stringify(ti).equals(Json.stringify(bi))) result.add(ti); }
        }
        return result;
    }

    public static Map<String, Object> mergeEntries(Map<String, Object> base, Map<String, Object> ours, Map<String, Object> theirs) {
        if (base == null) base = new LinkedHashMap<>();
        Map<String, Object> out = new LinkedHashMap<>(theirs);
        for (Map.Entry<String, Object> e : ours.entrySet()) if (!theirs.containsKey(e.getKey())) out.put(e.getKey(), e.getValue());
        for (String f : PREFER_OURS) out.put(f, mergeScalar(s(base.get(f)), s(ours.get(f)), s(theirs.get(f))));
        out.put("body", mergeText(base.get("body"), ours.get("body"), theirs.get("body"), CONFLICT_SEPARATOR));
        out.put("highlight", mergeText(base.get("highlight"), ours.get("highlight"), theirs.get("highlight"), " · "));
        out.put("favorite", mergeScalar(Json.bool(base, "favorite"), Json.bool(ours, "favorite"), Json.bool(theirs, "favorite")));
        out.put("tags", mergeStrList(base.get("tags"), ours.get("tags"), theirs.get("tags")));
        out.put("todos", mergeIdList(base.get("todos"), ours.get("todos"), theirs.get("todos")));
        out.put("photos", mergeIdList(base.get("photos"), ours.get("photos"), theirs.get("photos")));
        TreeSet<String> dis = new TreeSet<>();
        for (Object x : strList(ours.get("dismissed_recurring"))) dis.add((String) x);
        for (Object x : strList(theirs.get("dismissed_recurring"))) dis.add((String) x);
        out.put("dismissed_recurring", new ArrayList<Object>(dis));
        String c1 = s(ours.get("created_at")), c2 = s(theirs.get("created_at"));
        String created = c1.isEmpty() ? c2 : (c2.isEmpty() ? c1 : (c1.compareTo(c2) <= 0 ? c1 : c2));
        out.put("created_at", created);
        return out;
    }

    public static boolean sameContent(Map<String, Object> a, Map<String, Object> b) {
        for (String f : CONTENT_FIELDS) {
            Object x = a == null ? null : a.get(f), y = b == null ? null : b.get(f);
            if (!Json.stringify(x).equals(Json.stringify(y))) return false;
        }
        return true;
    }
}
