package de.cozydiary.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** 1:1-Umsetzung von app/sync_merge.py (3-Wege-Merge von Tages-Einträgen, typ-sicher für Zahlen & Scrapbook). */
public final class Merge {
    private Merge() {}

    public static final String CONFLICT_SEPARATOR = "\n\n――― ✍️ Gleichzeitig auf einem anderen Gerät geschrieben ―――\n\n";
    private static final String[] PREFER_OURS = {"title", "mood", "prompt"};
    public static final String[] CONTENT_FIELDS = {"title", "body", "mood", "highlight", "tags", "favorite", "todos",
        "photos", "prompt", "dismissed_recurring", "scrapbook"};

    private static String s(Object v) {
        return v == null ? "" : String.valueOf(v);
    }

    public static boolean deepEquals(Object a, Object b) {
        if (a == b) return true;
        if (a == null || b == null) return false;
        if (a instanceof Number && b instanceof Number) {
            return Math.abs(((Number) a).doubleValue() - ((Number) b).doubleValue()) < 1e-6;
        }
        if (a instanceof Map && b instanceof Map) {
            Map<?, ?> ma = (Map<?, ?>) a, mb = (Map<?, ?>) b;
            if (ma.size() != mb.size()) return false;
            for (Map.Entry<?, ?> e : ma.entrySet()) {
                if (!mb.containsKey(e.getKey())) return false;
                if (!deepEquals(e.getValue(), mb.get(e.getKey()))) return false;
            }
            return true;
        }
        if (a instanceof List && b instanceof List) {
            List<?> la = (List<?>) a, lb = (List<?>) b;
            if (la.size() != lb.size()) return false;
            for (int i = 0; i < la.size(); i++) {
                if (!deepEquals(la.get(i), lb.get(i))) return false;
            }
            return true;
        }
        return a.equals(b);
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
        if (deepEquals(ours, theirs)) return ours;
        if (deepEquals(ours, base)) return theirs;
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
            else if (oi != null) { if (bi == null || !deepEquals(oi, bi)) result.add(oi); }
            else if (ti != null) { if (bi == null || !deepEquals(ti, bi)) result.add(ti); }
        }
        return result;
    }

    private static List<Object> normSbList(Object list, boolean isStroke) {
        List<Object> out = new ArrayList<>();
        if (!(list instanceof List)) return out;
        for (Object x : (List<?>) list) {
            Map<String, Object> m = Json.map(x);
            if (m == null) continue;
            Map<String, Object> cp = new LinkedHashMap<>(m);
            if (isStroke) {
                String tool = s(cp.get("tool"));
                if (tool.isEmpty()) tool = "pen";
                if (s(cp.get("layer")).isEmpty()) cp.put("layer", "marker".equals(tool) ? "under" : "over");
            } else {
                String t = s(cp.get("type"));
                if (t.isEmpty()) t = "sticker";
                if (s(cp.get("layer")).isEmpty()) cp.put("layer", "over");
                if ("note".equals(t)) {
                    if (s(cp.get("pin")).isEmpty()) cp.put("pin", "pin");
                    if (s(cp.get("color")).isEmpty()) cp.put("color", "butter");
                } else if ("photo".equals(t)) {
                    if (s(cp.get("frame")).isEmpty()) cp.put("frame", "polaroid");
                }
            }
            out.add(cp);
        }
        return out;
    }

    private static Map<String, Object> normScrapbookObj(Object raw) {
        Map<String, Object> m = Json.map(raw);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("layout",sDef(m,"layout",""));
        out.put("bg", sDef(m, "bg", "default"));
        out.put("color", m == null ? "" : s(m.get("color")));
        out.put("pattern", sDef(m, "pattern", "none"));
        out.put("draw_layer", sDef(m, "draw_layer", "over"));
        out.put("items", normSbList(m == null ? null : m.get("items"), false));
        out.put("strokes", normSbList(m == null ? null : m.get("strokes"), true));
        return out;
    }

    private static String sDef(Map<String, Object> m, String k, String def) {
        String v = m == null ? "" : s(m.get(k));
        return v.isEmpty() ? def : v;
    }

    public static Map<String, Object> mergeScrapbook(Object base0, Object ours0, Object theirs0) {
        Map<String, Object> b = Json.map(base0), o = Json.map(ours0), t = Json.map(theirs0);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("layout",mergeScalar(sDef(b,"layout",""),sDef(o,"layout",""),sDef(t,"layout","")));
        out.put("bg", mergeScalar(sDef(b, "bg", "default"), sDef(o, "bg", "default"), sDef(t, "bg", "default")));
        out.put("color", mergeScalar(b == null ? "" : s(b.get("color")), o == null ? "" : s(o.get("color")), t == null ? "" : s(t.get("color"))));
        out.put("pattern", mergeScalar(sDef(b, "pattern", "none"), sDef(o, "pattern", "none"), sDef(t, "pattern", "none")));
        out.put("draw_layer", mergeScalar(sDef(b, "draw_layer", "over"), sDef(o, "draw_layer", "over"), sDef(t, "draw_layer", "over")));
        out.put("items", mergeIdList(normSbList(b == null ? null : b.get("items"), false), normSbList(o == null ? null : o.get("items"), false), normSbList(t == null ? null : t.get("items"), false)));
        out.put("strokes", mergeIdList(normSbList(b == null ? null : b.get("strokes"), true), normSbList(o == null ? null : o.get("strokes"), true), normSbList(t == null ? null : t.get("strokes"), true)));
        return out;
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
        out.put("scrapbook", mergeScrapbook(base.get("scrapbook"), ours.get("scrapbook"), theirs.get("scrapbook")));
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
            if ("scrapbook".equals(f)) {
                if (!deepEquals(normScrapbookObj(x), normScrapbookObj(y))) return false;
            } else if (!deepEquals(x, y)) {
                return false;
            }
        }
        return true;
    }
}
