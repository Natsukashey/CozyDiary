# -*- coding: utf-8 -*-
"""
CozyDiary – Zusammenführen von Tages-Einträgen (3-Wege-Merge)

Wird gebraucht, wenn derselbe Tag auf PC und Handy bearbeitet wurde, bevor beide
abgeglichen waren. Grundsatz: NIE etwas verwerfen, was irgendwo geschrieben wurde.

    base   = gemeinsamer Ausgangsstand (den beide zuletzt kannten)
    ours   = Stand auf diesem Gerät
    theirs = Stand vom anderen Gerät

Die Handy-App verwendet exakt dieselben Regeln (siehe SYNC_PROTOKOLL.md).
"""
from __future__ import annotations

CONFLICT_SEPARATOR = "\n\n――― ✍️ Gleichzeitig auf einem anderen Gerät geschrieben ―――\n\n"

TEXT_FIELDS_PREFER_OURS = ("title", "mood", "prompt")


def _s(v) -> str:
    return "" if v is None else str(v)


def merge_text(base: str, ours: str, theirs: str, separator: str = CONFLICT_SEPARATOR) -> str:
    base, ours, theirs = _s(base), _s(ours), _s(theirs)
    if ours == theirs:
        return ours
    if ours == base:
        return theirs
    if theirs == base:
        return ours
    # Häufigster Fall: Beide haben nur hinten etwas angehängt -> beides anhängen
    if base and ours.startswith(base) and theirs.startswith(base):
        return ours + theirs[len(base):]
    # Einer enthält den anderen komplett -> den längeren nehmen
    if theirs in ours:
        return ours
    if ours in theirs:
        return theirs
    return ours + separator + theirs


def _merge_scalar(base, ours, theirs):
    if ours == theirs:
        return ours
    if ours == base:
        return theirs
    return ours  # bei echtem Konflikt gewinnt dieses Gerät


def _merge_str_list(base: list, ours: list, theirs: list) -> list:
    """Tags: Hinzugefügtes bleibt, Gelöschtes (auf einer Seite) verschwindet."""
    b = {x.lower(): x for x in (base or [])}
    o = {x.lower(): x for x in (ours or [])}
    t = {x.lower(): x for x in (theirs or [])}
    result, seen = [], set()
    for src in (ours or [], theirs or []):
        for x in src:
            k = x.lower()
            if k in seen:
                continue
            in_b, in_o, in_t = k in b, k in o, k in t
            keep = (in_o and in_t) or (not in_b and (in_o or in_t))
            if keep:
                seen.add(k)
                result.append(x)
    return result


def _norm_sb_entry(obj: dict | None, is_stroke: bool = False) -> dict | None:
    if not isinstance(obj, dict):
        return obj
    out = dict(obj)
    if is_stroke:
        tool = str(out.get("tool") or "pen")
        out.setdefault("layer", "under" if tool == "marker" else "over")
    else:
        t = str(out.get("type") or "sticker")
        out.setdefault("layer", "over")
        if t == "note":
            out.setdefault("pin", "pin")
            out.setdefault("color", "butter")
        elif t == "photo":
            out.setdefault("frame", "polaroid")
    return out


def _deep_eq(a, b) -> bool:
    if type(a) is bool or type(b) is bool:
        return type(a) is bool and type(b) is bool and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(float(a) - float(b)) < 1e-6
    if isinstance(a, dict) and isinstance(b, dict):
        if set(a.keys()) != set(b.keys()):
            return False
        return all(_deep_eq(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(_deep_eq(x, y) for x, y in zip(a, b))
    return a == b


def _merge_scalar_deep(base, ours, theirs):
    if _deep_eq(ours, theirs):
        return ours
    if _deep_eq(ours, base):
        return theirs
    return ours


def _merge_item_dict(base: dict | None, ours: dict, theirs: dict) -> dict:
    base = base or {}
    out = {}
    for k in set(ours) | set(theirs):
        if k == "text" or k == "caption":
            out[k] = merge_text(base.get(k), ours.get(k), theirs.get(k), separator=" / ")
        else:
            out[k] = _merge_scalar_deep(base.get(k), ours.get(k), theirs.get(k))
    return out


def _merge_id_list(base: list, ours: list, theirs: list) -> list:
    """To-Do's und Fotos (über ihre id): Neues von beiden Seiten bleibt, Änderungen werden
    feldweise übernommen, gelöscht wird nur, was auf der anderen Seite unverändert war."""
    bmap = {x.get("id"): x for x in (base or []) if isinstance(x, dict) and x.get("id")}
    omap = {x.get("id"): x for x in (ours or []) if isinstance(x, dict) and x.get("id")}
    tmap = {x.get("id"): x for x in (theirs or []) if isinstance(x, dict) and x.get("id")}
    order = []
    for src in (ours or [], theirs or []):
        for x in src:
            if isinstance(x, dict) and x.get("id") and x["id"] not in order:
                order.append(x["id"])
    result = []
    for i in order:
        b, o, t = bmap.get(i), omap.get(i), tmap.get(i)
        if o is not None and t is not None:
            result.append(_merge_item_dict(b, o, t))
        elif o is not None:  # fehlt auf der anderen Seite
            if b is None or not _deep_eq(o, b):
                result.append(o)  # neu hier ODER hier geändert -> behalten
        elif t is not None:
            if b is None or not _deep_eq(t, b):
                result.append(t)
    return result


def _default_scrapbook() -> dict:
    return {"bg": "default", "color": "", "pattern": "none", "draw_layer": "over", "items": [], "strokes": []}


def merge_scrapbook(base, ours, theirs) -> dict:
    b = base if isinstance(base, dict) else _default_scrapbook()
    o = ours if isinstance(ours, dict) else _default_scrapbook()
    t = theirs if isinstance(theirs, dict) else _default_scrapbook()
    return {
        "layout": _merge_scalar(_s(b.get("layout")), _s(o.get("layout")), _s(t.get("layout"))),
        "bg": _merge_scalar(_s(b.get("bg") or "default"), _s(o.get("bg") or "default"), _s(t.get("bg") or "default")),
        "color": _merge_scalar(_s(b.get("color")), _s(o.get("color")), _s(t.get("color"))),
        "pattern": _merge_scalar(_s(b.get("pattern") or "none"), _s(o.get("pattern") or "none"), _s(t.get("pattern") or "none")),
        "draw_layer": _merge_scalar(_s(b.get("draw_layer") or "over"), _s(o.get("draw_layer") or "over"), _s(t.get("draw_layer") or "over")),
        "items": _merge_id_list(
            [_norm_sb_entry(x, False) for x in (b.get("items") or [])],
            [_norm_sb_entry(x, False) for x in (o.get("items") or [])],
            [_norm_sb_entry(x, False) for x in (t.get("items") or [])],
        ),
        "strokes": _merge_id_list(
            [_norm_sb_entry(x, True) for x in (b.get("strokes") or [])],
            [_norm_sb_entry(x, True) for x in (o.get("strokes") or [])],
            [_norm_sb_entry(x, True) for x in (t.get("strokes") or [])],
        ),
    }


def merge_entries(base: dict | None, ours: dict, theirs: dict) -> dict:
    base = base or {}
    out = dict(theirs)
    out.update({k: v for k, v in ours.items() if k not in theirs})
    for f in TEXT_FIELDS_PREFER_OURS:
        out[f] = _merge_scalar(_s(base.get(f)), _s(ours.get(f)), _s(theirs.get(f)))
    out["body"] = merge_text(base.get("body"), ours.get("body"), theirs.get("body"))
    out["highlight"] = merge_text(base.get("highlight"), ours.get("highlight"), theirs.get("highlight"), separator=" · ")
    out["favorite"] = bool(_merge_scalar(bool(base.get("favorite")), bool(ours.get("favorite")), bool(theirs.get("favorite"))))
    out["tags"] = _merge_str_list(base.get("tags") or [], ours.get("tags") or [], theirs.get("tags") or [])
    out["todos"] = _merge_id_list(base.get("todos") or [], ours.get("todos") or [], theirs.get("todos") or [])
    out["photos"] = _merge_id_list(base.get("photos") or [], ours.get("photos") or [], theirs.get("photos") or [])
    out["scrapbook"] = merge_scrapbook(base.get("scrapbook"), ours.get("scrapbook"), theirs.get("scrapbook"))
    out["dismissed_recurring"] = sorted(set(ours.get("dismissed_recurring") or []) | set(theirs.get("dismissed_recurring") or []))
    created = [c for c in (ours.get("created_at"), theirs.get("created_at")) if c]
    out["created_at"] = min(created) if created else ""
    return out


CONTENT_FIELDS = ("title", "body", "mood", "highlight", "tags", "favorite", "todos", "photos",
                  "prompt", "dismissed_recurring", "scrapbook")


def same_content(a: dict, b: dict) -> bool:
    for f in CONTENT_FIELDS:
        va, vb = (a or {}).get(f), (b or {}).get(f)
        if f == "scrapbook" and isinstance(va, dict) and isinstance(vb, dict):
            na = {**va, "items": [_norm_sb_entry(x, False) for x in (va.get("items") or [])], "strokes": [_norm_sb_entry(x, True) for x in (va.get("strokes") or [])]}
            nb = {**vb, "items": [_norm_sb_entry(x, False) for x in (vb.get("items") or [])], "strokes": [_norm_sb_entry(x, True) for x in (vb.get("strokes") or [])]}
            if not _deep_eq(na, nb):
                return False
        elif not _deep_eq(va, vb):
            return False
    return True
