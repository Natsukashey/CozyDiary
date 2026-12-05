/* CozyDiary Android – Oberfläche, sichere Speicher-Warteschlange & Abgleich */
(() => {
  "use strict";

  const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
  const MOODS = {
    strahlend: { label: "Strahlend", color: "#f4b4b8", svg: '<path d="M7.5 10c.5-1.2 2-1.2 2.5 0"/><path d="M14 10c.5-1.2 2-1.2 2.5 0"/><path d="M8 14.2c1.2 2 6.8 2 8 0"/>' },
    gluecklich: { label: "Glücklich", color: "#b8d4b0", svg: '<circle cx="9" cy="10" r="1" fill="#4a3a33"/><circle cx="15" cy="10" r="1" fill="#4a3a33"/><path d="M8.5 14.5c1.1 1.4 5.9 1.4 7 0"/>' },
    ruhig: { label: "Ruhig", color: "#c8bce0", svg: '<path d="M7.5 10.5c.7.7 1.8.7 2.5 0"/><path d="M14 10.5c.7.7 1.8.7 2.5 0"/><path d="M9.5 15c1 .7 4 .7 5 0"/>' },
    nachdenklich: { label: "Nachdenklich", color: "#f2cfa2", svg: '<circle cx="9" cy="10" r="1" fill="#4a3a33"/><circle cx="15" cy="10" r="1" fill="#4a3a33"/><path d="M9.5 15.2h5"/>' },
    muede: { label: "Müde", color: "#b7c9d4", svg: '<line x1="7.5" y1="10.5" x2="10.2" y2="10.5"/><line x1="13.8" y1="10.5" x2="16.5" y2="10.5"/><path d="M9.5 15.5c1-.8 4-.8 5 0"/>' },
    traurig: { label: "Traurig", color: "#dfa3a3", svg: '<circle cx="9" cy="10" r="1" fill="#4a3a33"/><circle cx="15" cy="10" r="1" fill="#4a3a33"/><path d="M8.5 16c1.2-1.6 5.8-1.6 7 0"/>' },
  };
  const faceSvg = (k) => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round">${MOODS[k].svg}</svg>`;

  const state = {
    status: null, settings: {}, unlocked: false, today: "", date: "", entry: null, etag: "",
    photos: [], index: {}, view: "today", isDirty: false, saveTimer: null, editSeq: 0, loading: false,
    navSeq: 0, retry: {}, calY: 0, calM: 0, syncing: false, syncTimer: null, lastSyncAt: 0,
    activePhoto: null, searchMood: "", prompts: [], promptIdx: 0, bioAskedThisSession: false,
    tasks: [], updateChecked: false, update: null,
  };
  const $ = (id) => document.getElementById(id);

  // ================= Brücke zu Android =================
  const pending = {};
  let callSeq = 0;
  function native(method, args = {}) {
    return new Promise((resolve) => {
      const id = "c" + (++callSeq);
      pending[id] = resolve;
      try {
        window.CozyNative.call(id, method, JSON.stringify(args));
      } catch (e) {
        delete pending[id];
        resolve({ ok: false, error: "App-Schnittstelle nicht verfügbar" });
      }
    });
  }
  window.__nativeResolve = (id, result) => {
    const r = pending[id];
    delete pending[id];
    if (r) r(result || { ok: false });
  };

  // ================= Hilfen =================
  function esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    $("toast-box").appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 260); }, 2800);
  }
  const parse = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const human = (s) => { const d = parse(s); return `${WEEKDAYS[(d.getDay() + 6) % 7]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`; };
  const short = (s) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
  const hasContent = (m) => !!m && (typeof m.has_content === "boolean" ? m.has_content : !!(m.word_count || m.title || m.mood || m.highlight || m.photo_count));
  function ago(ts) {
    if (!ts) return "noch nie";
    const s = Math.max(0, Math.round(Date.now() / 1000 - ts));
    if (s < 90) return "gerade eben";
    if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
    if (s < 86400) return `vor ${Math.round(s / 3600)} Std.`;
    return `vor ${Math.round(s / 86400)} Tag(en)`;
  }
  function confirmBox(title, html, yes = "Ja", danger = false) {
    return new Promise((resolve) => {
      $("confirm-title").textContent = title;
      $("confirm-text").innerHTML = html;
      $("confirm-yes").textContent = yes;
      $("confirm-yes").className = danger ? "btn-danger" : "btn-primary";
      $("confirm-modal").classList.remove("hidden");
      const done = (v) => { $("confirm-modal").classList.add("hidden"); $("confirm-yes").onclick = $("confirm-no").onclick = null; resolve(v); };
      $("confirm-yes").onclick = () => done(true);
      $("confirm-no").onclick = () => done(false);
    });
  }
  function show(screen) {
    ["screen-setup", "screen-unlock", "screen-app"].forEach((id) => $(id).classList.toggle("hidden", id !== screen));
  }
  function applySettings() {
    const s = state.settings || {};
    document.body.dataset.theme = s.theme || "cream_pastel";
    document.body.dataset.font = s.font_size || "normal";
    document.body.dataset.efont = s.editor_font || "standard";
    document.body.dataset.ink = s.ink_color || "default";
    document.body.dataset.line = s.line_spacing || "normal";
    document.body.dataset.paper = s.paper || "plain";
    $("set-efont").value = s.editor_font || "standard";
    $("set-line").value = s.line_spacing || "normal";
    $("set-paper").value = s.paper || "plain";
    $("set-spell").checked = s.spellcheck !== false;
    $("set-livefmt").checked = s.live_format !== false;
    $("set-online-updates").checked = s.online_updates !== false;
    document.querySelectorAll("#ink-picker .ink-dot").forEach((b) => b.classList.toggle("active", b.dataset.ink === (s.ink_color || "default")));
    ["entry-title", "entry-body"].forEach((id) => {
      const el = $(id);
      const on = s.spellcheck !== false;
      el.setAttribute("spellcheck", on ? "true" : "false");
      el.setAttribute("autocorrect", on ? "on" : "off");
    });
    if (typeof autoGrow === "function" && $("entry-body").value) autoGrow();
    if (typeof renderLayer === "function") renderLayer();
    document.querySelectorAll(".theme").forEach((b) => b.classList.toggle("active", b.dataset.themePick === (s.theme || "cream_pastel")));
    $("set-font").value = s.font_size || "normal";
    $("set-autolock").value = String(s.autolock_minutes ?? 1);
    $("set-prompts").checked = s.show_prompts !== false;
    $("set-bgsync").checked = s.bg_sync !== false;
    $("prompt-bar").classList.toggle("hidden", s.show_prompts === false);
  }
  async function saveSetting(partial) {
    state.settings = { ...state.settings, ...partial };
    applySettings();
    await native("set_settings", partial);
  }

  // ================= Start =================
  async function boot() {
    state.status = await native("status");
    const st = state.status || {};
    state.settings = st.settings || {};
    state.today = st.today || iso(new Date());
    state.prompts = st.prompts || [];
    $("version").textContent = `CozyDiary für Android · Version ${st.version || "?"}`;
    applySettings();
    if (st.has_meta) return showUnlock();
    if (st.sync && st.sync.paired) return showSetup(true); // gekoppelt, aber noch nichts übertragen
    showSetup(false);
  }

  const isPaired = () => !!(state.status && state.status.sync && state.status.sync.paired);

  function setupPane(name) {
    ["setup-choice", "setup-create", "setup-recshow", "setup-pair", "setup-sync"].forEach((id) => $(id).classList.toggle("hidden", id !== "setup-" + name));
    $("setup-error").classList.add("hidden");
  }

  function showSetup(alreadyPaired = false) {
    show("screen-setup");
    setupPane(alreadyPaired ? "sync" : "choice");
    if (alreadyPaired) firstSync();
  }

  function setupError(msg) {
    $("setup-error").textContent = msg;
    $("setup-error").classList.remove("hidden");
  }

  async function afterPaired(res) {
    if (!res || !res.ok) {
      if (res && res.cancelled) return;
      setupError((res && res.error) || "Kopplung fehlgeschlagen.");
      return;
    }
    toast(`📱 Mit ${res.pc_name || "deinem PC"} gekoppelt`);
    state.status = await native("status");
    if (state.unlocked) { // aus „Mehr“ heraus gekoppelt (gleiches Tagebuch wie am PC)
      show("screen-app");
      setView("more");
      runSync(true);
      return;
    }
    $("setup-pair").classList.add("hidden");
    $("setup-sync").classList.remove("hidden");
    firstSync();
  }

  async function firstSync() {
    $("setup-error").classList.add("hidden");
    $("btn-setup-retry").classList.add("hidden");
    $("btn-setup-repair").classList.add("hidden");
    $("setup-sync-text").textContent = "Dein Tagebuch wird vom PC übertragen …";
    const r = await native("sync");
    state.status = await native("status");
    if (state.status.has_meta) {
      toast(`✓ ${r.downloaded || 0} Datei(en) übertragen`);
      return showUnlock();
    }
    $("setup-sync-text").textContent = "Übertragung nicht möglich.";
    $("setup-error").textContent = (r && r.error) || "Unbekannter Fehler.";
    $("setup-error").classList.remove("hidden");
    $("btn-setup-retry").classList.remove("hidden");
    $("btn-setup-repair").classList.remove("hidden");
  }

  function showUnlock() {
    show("screen-unlock");
    const st = state.status || {};
    $("rec-newpw-box").classList.toggle("hidden", isPaired());
    $("rec-paired-note").classList.toggle("hidden", !isPaired());
    $("btn-bio-unlock").classList.toggle("hidden", !st.bio_enabled);
    $("unlock-error").classList.add("hidden");
    $("unlock-pw").value = "";
    if (st.bio_enabled) setTimeout(bioUnlock, 250);
  }

  function unlockError(msg) {
    $("unlock-error").textContent = msg;
    $("unlock-error").classList.remove("hidden");
  }

  async function bioUnlock() {
    const r = await native("unlock_bio");
    if (r.ok) return enterApp(false);
    if (!r.cancelled) unlockError(r.error || "Fingerabdruck fehlgeschlagen");
    state.status = await native("status");
    $("btn-bio-unlock").classList.toggle("hidden", !state.status.bio_enabled);
  }

  async function enterApp(viaPassword) {
    state.unlocked = true;
    state.status = await native("status");
    state.today = state.status.today || iso(new Date());
    show("screen-app");
    $("btn-sync").classList.toggle("hidden", !isPaired());
    await loadIndex();
    await loadTasks();
    await openDate(state.today);
    setView("today");
    runSync(false);
    setTimeout(adoptProbe, 1500);
    setTimeout(() => { if (!state.updateChecked) checkUpdate(false); }, 4000); // auch ohne PC: online nachsehen
    if (viaPassword) maybeAskBio();
    backupReminder(true);
  }

  // ================= Backup (Solo-Modus) =================
  function daysSinceBackup() {
    const t = (state.status && state.status.last_backup) || 0;
    return t ? Math.floor((Date.now() / 1000 - t) / 86400) : null;
  }
  function backupReminder(asToast) {
    const d = daysSinceBackup();
    const due = !isPaired() && Object.keys(state.index).length > 0 && (d === null || d >= 14);
    $("backup-info").textContent = d === null ? "Noch kein Backup erstellt." : `Letztes Backup: ${d === 0 ? "heute" : "vor " + d + " Tag(en)"}.`;
    $("backup-warn").classList.toggle("hidden", !due);
    $("backup-warn").textContent = "Ohne PC gibt es nur diese eine Kopie deines Tagebuchs. Speichere ab und zu ein Backup, z. B. in Google Drive – es ist verschlüsselt.";
    if (due && asToast) setTimeout(() => toast("💾 Denk an ein Backup – unter „Mehr“"), 1500);
  }
  async function exportBackup() {
    const r = await native("export_backup");
    if (r.ok) { toast(`💾 Backup gespeichert (${r.files} Dateien, verschlüsselt)`); state.status = await native("status"); backupReminder(false); }
    else if (!r.cancelled) toast("⚠️ " + (r.error || "Backup fehlgeschlagen"));
  }
  async function importBackup(hasVault) {
    if (hasVault && !(await confirmBox("Backup einspielen?",
      "Das Tagebuch auf diesem Handy wird durch das Backup <b>ersetzt</b>. Der bisherige Stand wird vorher intern gesichert.<br><br>Entsperren musst du danach mit dem Passwort, das im Backup gilt.", "Backup auswählen", true))) return;
    if (hasVault) await saveAll();
    const r = await native("import_backup");
    if (!r.ok) { if (!r.cancelled) (state.unlocked ? toast : setupError)("⚠️ " + (r.error || "Import fehlgeschlagen")); return; }
    state.unlocked = false;
    wipe();
    state.status = await native("status");
    showUnlock();
    toast(`📥 Backup eingespielt (${r.files} Dateien) – bitte mit dem Backup-Passwort entsperren` + (r.unpaired ? ". Die PC-Kopplung wurde aufgehoben." : ""));
  }

  // ================= Routinen =================
  const FREQ = { daily: "Täglich", weekdays: "Mo–Fr", weekends: "Sa–So", weekly: "Wöchentlich" };
  let recurring = [];
  async function loadRecurring() {
    const r = await native("get_recurring");
    recurring = (r && r.recurring) || [];
    $("rec-list").innerHTML = recurring.map((x, i) => `<div class="rec-row"><span>${esc(x.text)}<br><small>${x.freq === "weekly" ? "Jeden " + WEEKDAYS[x.weekday || 0] : FREQ[x.freq] || x.freq}</small></span><button class="del" data-rec-del="${i}">✕</button></div>`).join("")
      || `<p class="muted">Noch keine Routinen.</p>`;
  }
  async function saveRecurring(list) {
    const r = await native("save_recurring", { items: list });
    if (!r.ok) return toast("⚠️ " + (r.error || "Fehler"));
    await loadRecurring();
    scheduleSyncAfterSave();
    if (state.date >= state.today && !state.isDirty) openDate(state.date); // neue Routine gleich anzeigen
  }

  async function maybeAskBio() {
    const st = state.status || {};
    if (!st.bio_available || st.bio_enabled || state.settings.bio_ask === false || state.bioAskedThisSession) return;
    state.bioAskedThisSession = true;
    const yes = await confirmBox("👆 Mit Fingerabdruck entsperren?",
      "Dann musst du dein Passwort auf diesem Handy nicht mehr eintippen. Der Schlüssel bleibt im gesicherten Speicher des Handys.",
      "Einrichten");
    if (!yes) { saveSetting({ bio_ask: false }); return; }
    const r = await native("enable_bio");
    if (r.ok) toast("👆 Fingerabdruck eingerichtet");
    else if (!r.cancelled) toast("⚠️ " + (r.error || "Nicht möglich"));
    state.status = await native("status");
    $("set-bio").checked = !!state.status.bio_enabled;
  }

  // ================= Sperren =================
  function wipe() {
    ["entry-title", "entry-body", "entry-highlight", "tag-input", "todo-input", "search-input", "photo-caption", "chg-old", "chg-new1", "chg-new2", "regen-pw", "rec-text"].forEach((id) => { $(id).value = ""; });
    ["photo-strip", "tag-list", "todo-list", "routine-list", "task-groups", "task-done-list", "memory-card", "cal-grid", "cal-stats", "search-results"].forEach((id) => { $(id).innerHTML = ""; });
    $("photo-full").removeAttribute("src");
    ["photo-modal", "confirm-modal"].forEach((id) => $(id).classList.add("hidden"));
    state.entry = null; state.photos = []; state.index = {}; state.isDirty = false; state.retry = {}; state.tasks = [];
  }

  async function lockNow(msg) {
    await saveAll();
    await native("lock");
    state.unlocked = false;
    wipe();
    state.status = await native("status");
    showUnlock();
    if (msg) toast("🔒 " + msg);
  }

  window.__cozyLocked = (msg) => {
    state.unlocked = false;
    wipe();
    native("status").then((st) => { state.status = st; showUnlock(); if (msg) toast("🔒 " + msg); });
  };
  window.__cozyPause = () => { if (state.unlocked && state.isDirty) flushSave(); };
  window.__cozyResume = () => {
    if (!state.unlocked) return;
    const now = iso(new Date());
    if (now !== state.today) { state.today = now; $("btn-today").classList.toggle("hidden", state.date === state.today); }
    runSync(false);
    setTimeout(adoptProbe, 800);
  };
  window.__cozyBack = () => {
    if (!$("rec-modal").classList.contains("hidden")) return true;
    if (state.unlocked && !$("screen-setup").classList.contains("hidden")) { show("screen-app"); return true; }
    if (!$("photo-modal").classList.contains("hidden")) { $("photo-modal").classList.add("hidden"); return true; }
    if (!$("confirm-modal").classList.contains("hidden")) { $("confirm-no").click(); return true; }
    if (state.unlocked && state.view !== "today") { setView("today"); return true; }
    return false;
  };

  // ================= Speichern (gleiche Regeln wie am PC) =================
  function payload() {
    if (!state.entry) return null;
    return {
      title: $("entry-title").value, body: $("entry-body").value, mood: state.entry.mood || "",
      highlight: $("entry-highlight").value, tags: state.entry.tags || [], favorite: !!state.entry.favorite,
      todos: state.entry.todos || [], prompt: state.entry.prompt || "", dismissed_recurring: state.entry.dismissed_recurring || [],
    };
  }
  function saveState(mode, text) {
    const el = $("save-state");
    el.className = "save-state" + (mode === "saved" ? "" : " " + mode);
    el.textContent = text;
  }
  function markDirty(now = false) {
    if (!state.unlocked || !state.entry || state.loading) return;
    state.isDirty = true;
    state.editSeq++;
    saveState("dirty", "Ungespeichert …");
    clearTimeout(state.saveTimer);
    state.saveTimer = now ? null : setTimeout(() => { state.saveTimer = null; flushSave(); }, 700);
    if (now) flushSave();
  }
  let savePromise = null;
  async function doSave(date, pl, base) {
    const r = await native("save_entry", { date, payload: pl, base_etag: base });
    if (r && r.ok) {
      delete state.retry[date];
      if (r.index_entry) state.index[date] = r.index_entry; else delete state.index[date];
      if (date === state.date) {
        if (r.merged) {
          if (!state.isDirty) applyMerged(r);
          else state.etag = r.ours_token || r.etag || state.etag;
        } else if (r.etag !== undefined) {
          state.etag = r.etag;
        }
        if (!state.isDirty) saveState("saved", "Gespeichert " + (r.saved_time || "").slice(0, 5));
      }
      scheduleSyncAfterSave();
      return true;
    }
    if (r && r.locked) { state.retry[date] = { pl, base }; return false; }
    state.retry[date] = { pl, base };
    saveState("error", "Speicherfehler");
    toast("⚠️ " + ((r && r.error) || "Speichern fehlgeschlagen") + " – wird erneut versucht");
    return false;
  }
  async function flushSave() {
    clearTimeout(state.saveTimer);
    state.saveTimer = null;
    while (savePromise) { try { await savePromise; } catch (e) {} }
    if (!state.unlocked || !state.entry || !state.isDirty) return Object.keys(state.retry).length === 0;
    const date = state.date, pl = payload(), base = state.etag;
    state.isDirty = false;
    saveState("dirty", "Speichert …");
    savePromise = doSave(date, pl, base);
    let ok = false;
    try { ok = await savePromise; } finally { savePromise = null; }
    if (state.isDirty && !state.saveTimer) state.saveTimer = setTimeout(() => { state.saveTimer = null; flushSave(); }, 300);
    return ok;
  }
  async function saveAll() {
    await flushSave();
    for (const d of Object.keys(state.retry)) {
      const it = state.retry[d];
      while (savePromise) { try { await savePromise; } catch (e) {} }
      savePromise = doSave(d, it.pl, it.base);
      try { await savePromise; } finally { savePromise = null; }
    }
  }
  setInterval(() => {
    if (!state.unlocked) return;
    if (state.isDirty && !savePromise) flushSave();
    else if (Object.keys(state.retry).length && !savePromise) saveAll();
  }, 5000);

  function applyMerged(r) {
    const e = r.entry;
    if (!e) return;
    if (!Array.isArray(e.dismissed_recurring)) e.dismissed_recurring = [];
    state.entry = e;
    state.etag = r.etag || e.etag || "";
    state.photos = Array.isArray(r.photos) ? r.photos : (e.photos || []);
    fillEditor();
    toast("💻 Änderungen vom PC wurden übernommen");
  }

  // ================= Tag öffnen & anzeigen =================
  function setBusy(b) {
    state.loading = b;
    ["entry-title", "entry-body", "entry-highlight"].forEach((id) => { $(id).readOnly = b; });
  }
  function setEnabled(on) {
    ["entry-title", "entry-body", "entry-highlight", "tag-input", "todo-input", "btn-photo", "btn-fav", "btn-use-prompt"].forEach((id) => { $(id).disabled = !on; });
  }
  async function loadIndex() {
    const r = await native("get_index");
    if (r && r.ok) state.index = r.index || {};
  }
  async function openDate(date) {
    const nav = ++state.navSeq;
    setBusy(true);
    try {
      if (state.date && state.date !== date) await flushSave();
      if (nav !== state.navSeq) return;
      const r = await native("get_entry", { date });
      if (nav !== state.navSeq) return;
      state.date = date;
      $("date-label").textContent = human(date);
      $("btn-today").classList.toggle("hidden", date === state.today);
      if (!r || !r.ok) {
        if (r && r.locked) return window.__cozyLocked("Gesperrt");
        state.entry = null;
        $("corrupt-banner").textContent = "⚠️ " + ((r && r.error) || "Dieser Tag konnte nicht geladen werden.");
        $("corrupt-banner").classList.remove("hidden");
        ["entry-title", "entry-body", "entry-highlight"].forEach((id) => { $(id).value = ""; });
        setEnabled(false);
        saveState("error", "Nicht bearbeitbar");
        return;
      }
      $("corrupt-banner").classList.add("hidden");
      setEnabled(true);
      state.entry = r.entry;
      if (!Array.isArray(state.entry.dismissed_recurring)) state.entry.dismissed_recurring = [];
      state.etag = r.entry.etag || "";
      state.photos = r.photos || [];
      // Tages-Impuls als Startpunkt; mit ↻ (oder Tippen auf den Text) zum nächsten wechseln
      const sugg = r.prompt_suggestion || "";
      state.promptIdx = Math.max(0, state.prompts.indexOf(sugg));
      $("prompt-text").textContent = sugg || state.prompts[0] || "";
      renderMemory(r.memories || []);
      fillEditor();
      state.isDirty = false;
      saveState("saved", r.entry.updated_at ? "Gespeichert " + r.entry.updated_at.slice(11, 16) : "Bereit");
    } finally {
      if (nav === state.navSeq) setBusy(false);
    }
  }

  function fillEditor() {
    const e = state.entry;
    $("entry-title").value = e.title || "";
    $("entry-body").value = e.body || "";
    $("entry-highlight").value = e.highlight || "";
    renderLayer();
    $("btn-fav").textContent = e.favorite ? "★" : "☆";
    renderMoods();
    renderPhotos();
    renderTags();
    renderTodos();
    autoGrow();
    wordCount();
  }

  // ================= Formatierung beim Schreiben sichtbar =================
  // Gespeichert wird weiter reiner Text (**fett**, *kursiv*, ## Überschrift, > Zitat, • Liste) –
  // so bleibt das Zusammenführen beim Abgleich sicher. Eine Ebene hinter dem Schreibfeld zeigt den
  // Text formatiert, die Zeichen werden blass. Breiten bleiben exakt gleich (fett = Kontur statt
  // breiterer Schrift, kursiv = geneigt), damit Cursor und Text genau übereinander liegen.
  const escHtml = (t) => esc(t);

  function mdClasses(text) {
    const cls = new Array(text.length).fill("");
    const add = (a, b, c) => { for (let i = a; i < b; i++) cls[i] = cls[i] ? cls[i] + " " + c : c; };
    let pos = 0;
    for (const line of text.split("\n")) {
      const L = line.length;
      let body = 0;
      let m;
      if ((m = /^(#{1,3} )/.exec(line))) { add(pos, pos + m[1].length, "md-m"); add(pos + m[1].length, pos + L, "md-h"); body = m[1].length; }
      else if ((m = /^(> ?)/.exec(line))) { add(pos, pos + m[1].length, "md-m"); add(pos + m[1].length, pos + L, "md-q"); body = m[1].length; }
      else if ((m = /^(\s*)([•\-] )/.exec(line))) { add(pos + m[1].length, pos + m[0].length, "md-l"); body = m[0].length; }
      const seg = line.slice(body);
      const base = pos + body;
      const taken = new Array(seg.length).fill(false);
      const reB = /\*\*(?=\S)([^\n]*?\S)\*\*/g;
      while ((m = reB.exec(seg))) {
        const a = base + m.index, e = a + m[0].length;
        add(a, a + 2, "md-m"); add(a + 2, e - 2, "md-b"); add(e - 2, e, "md-m");
        for (let i = m.index; i < m.index + m[0].length; i++) taken[i] = true;
      }
      const reI = /(?<![*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![*\w])|(?<![_\w])_(?=\S)([^_\n]*?\S)_(?![_\w])/g;
      while ((m = reI.exec(seg))) {
        if (taken[m.index]) continue;
        const a = base + m.index, e = a + m[0].length;
        add(a, a + 1, "md-m"); add(a + 1, e - 1, "md-i"); add(e - 1, e, "md-m");
      }
      pos += L + 1;
    }
    return cls;
  }

  function mdRenderHtml(text, errors, withFormat) {
    const cls = withFormat ? mdClasses(text) : new Array(text.length).fill("");
    for (const [s, l] of errors || []) {
      for (let i = s; i < s + l && i < cls.length; i++) cls[i] = cls[i] ? cls[i] + " sp" : "sp";
    }
    let html = "";
    let i = 0;
    while (i < text.length) {
      let j = i + 1;
      while (j < text.length && cls[j] === cls[i]) j++;
      const part = text.slice(i, j);
      const c = cls[i];
      if (!c) html += escHtml(part);
      else if (/\bmd-i\b/.test(c)) {
        const rest = c.replace(/\bmd-i\b/, "").trim();
        html += part.split(/(\s+)/).map((w) => {
          if (!w) return "";
          if (/^\s+$/.test(w)) return rest ? `<span class="${rest}">${escHtml(w)}</span>` : escHtml(w);
          return `<span class="${c} md-iw">${escHtml(w)}</span>`;
        }).join("");
      } else html += `<span class="${c}">${escHtml(part)}</span>`;
      i = j;
    }
    return html + "\n";
  }

  function renderLayer() {
    const ta = $("entry-body");
    const layer = $("body-layer");
    const wrap = $("fmt-wrap");
    if (!ta || !layer || !wrap) return;
    state.layerText = ta.value;
    const live = state.unlocked && ((state.settings || {}).live_format !== false);
    if (!live) { layer.innerHTML = ""; wrap.classList.remove("live-fmt"); return; }
    try {
      layer.innerHTML = mdRenderHtml(ta.value, null, true);
      wrap.classList.add("live-fmt");
    } catch (e) {
      layer.innerHTML = ""; // lieber ohne Formatierung als unsichtbarer Text
      wrap.classList.remove("live-fmt");
    }
  }

  // Formatierung wie am PC: als Text-Zeichen (**fett**, *kursiv*, ## Überschrift) – bleibt beim Abgleich zusammenführbar
  function applyFormat(kind) {
    const ta = $("entry-body");
    if (ta.readOnly || ta.disabled) return;
    const start = ta.selectionStart, end = ta.selectionEnd;
    const sel = ta.value.slice(start, end);
    let rep = sel;
    if (kind === "bold") rep = `**${sel || "fetter Text"}**`;
    else if (kind === "italic") rep = `*${sel || "kursiver Text"}*`;
    else if (kind === "list") rep = sel ? sel.split("\n").map((l) => `• ${l}`).join("\n") : "• ";
    else if (kind === "quote") rep = `> ${sel || "Zitat oder Gedanke"}`;
    else if (kind === "heading") rep = `## ${sel || "Überschrift"}`;
    ta.setRangeText(rep, start, end, "end");
    ta.focus();
    autoGrow(); wordCount(); markDirty(); renderLayer();
  }

  function autoGrow() {
    const ta = $("entry-body");
    ta.style.height = "auto";
    ta.style.height = Math.max(220, ta.scrollHeight + 4) + "px";
  }
  function wordCount() {
    const t = $("entry-body").value.trim();
    const n = t ? t.split(/\s+/).length : 0;
    $("word-count").textContent = n === 1 ? "1 Wort" : `${n} Wörter`;
  }
  function renderMoods() {
    const cur = state.entry ? state.entry.mood : "";
    $("mood-row").innerHTML = Object.keys(MOODS).map((k) => `
      <button class="mood-btn ${cur === k ? "selected" : ""}" data-mood="${k}">
        <span class="mood-face" style="background:${MOODS[k].color}">${faceSvg(k)}</span>${MOODS[k].label}
      </button>`).join("");
  }
  function renderMemory(mem) {
    const box = $("memory-card");
    if (!mem.length) { box.classList.add("hidden"); return; }
    const m = mem[0];
    box.innerHTML = `<b>🕰️ Heute vor ${m.years_ago === 1 ? "1 Jahr" : m.years_ago + " Jahren"}:</b> ${esc(m.highlight || m.title || m.preview || "")}
      <br><button class="pill" data-open="${esc(m.date)}">Öffnen</button>`;
    box.classList.remove("hidden");
  }
  function renderPhotos() {
    $("photo-strip").innerHTML = state.photos.map((p) => `
      <button class="polaroid" data-photo="${esc(p.id)}"><img src="/photo/thumb/${encodeURIComponent(p.id)}" alt="" loading="lazy" />${esc(p.caption || "Erinnerung")}</button>`).join("");
  }
  function renderTags() {
    $("tag-list").innerHTML = (state.entry.tags || []).map((t, i) => `<button class="chip" data-tag="${i}">#${esc(t)} <b>×</b></button>`).join("");
  }
  function dueChip(t) {
    if (!t.due) return "";
    const over = !t.done && t.due < state.today;
    const cls = over ? "overdue" : (t.due === state.today ? "today" : "");
    const label = t.due === state.today ? "Heute" : (t.due === addDays(state.today, 1) ? "Morgen" : short(t.due).slice(0, 6));
    return `<span class="due ${cls}">${over ? "überfällig · " : ""}${label}</span>`;
  }
  function taskRow(t, dateEdit) {
    return `<div class="todo ${t.done ? "done" : ""}">
        <input type="checkbox" data-task="${esc(t.id)}" ${t.done ? "checked" : ""} />
        <span>${esc(t.text)}</span>
        ${dateEdit ? `<input type="date" data-task-due="${esc(t.id)}" value="${esc(t.due || "")}" />` : dueChip(t)}
        <button class="del" data-task-del="${esc(t.id)}">✕</button>
      </div>`;
  }
  function tasksForDay(d) {
    return state.tasks.filter((t) => t.due === d || (d === state.today && !t.done && t.due && t.due < state.today))
      .sort((a, b) => (a.done - b.done) || (a.due || "").localeCompare(b.due || ""));
  }
  function renderTodos() {
    const routines = state.entry ? state.entry.todos || [] : [];
    const tasks = state.entry ? tasksForDay(state.date) : [];
    const all = routines.length + tasks.length;
    const done = routines.filter((t) => t.done).length + tasks.filter((t) => t.done).length;
    $("todo-count").textContent = all ? `${done}/${all}` : "";
    $("routine-list").innerHTML = routines.length ? `<div class="todo-sub">🔁 Routinen</div>` + routines.map((t, i) => `
      <div class="todo ${t.done ? "done" : ""}">
        <input type="checkbox" data-todo="${i}" ${t.done ? "checked" : ""} />
        <span>${esc(t.text)}</span>
        <button class="del" data-todo-del="${i}">✕</button>
      </div>`).join("") : "";
    $("todo-list").innerHTML = tasks.length ? `<div class="todo-sub">📌 Aufgaben</div>` + tasks.map((t) => taskRow(t, false)).join("")
      : (routines.length ? "" : `<p class="muted">Keine Aufgaben für diesen Tag.</p>`);
  }
  function renderTaskView() {
    const open = state.tasks.filter((t) => !t.done);
    const done = state.tasks.filter((t) => t.done).sort((a, b) => (b.done_at || "").localeCompare(a.done_at || ""));
    const groups = [
      ["⚠️ Überfällig", "overdue", open.filter((t) => t.due && t.due < state.today)],
      ["Heute", "", open.filter((t) => t.due === state.today)],
      ["Demnächst", "", open.filter((t) => t.due && t.due > state.today)],
      ["Ohne Datum", "", open.filter((t) => !t.due)],
    ];
    $("task-groups").innerHTML = groups.filter((g) => g[2].length).map(([title, cls, items]) =>
      `<div class="group-title ${cls}">${title}</div><div class="card">` +
      items.sort((a, b) => (a.due || "").localeCompare(b.due || "")).map((t) => taskRow(t, true)).join("") + `</div>`).join("")
      || `<p class="muted center" style="margin:18px 0">Keine offenen Aufgaben. 🎉</p>`;
    $("task-done-count").textContent = String(done.length);
    $("task-done-list").innerHTML = done.slice(0, 100).map((t) => taskRow(t, false)).join("");
  }
  function refreshTasks(list) {
    if (Array.isArray(list)) state.tasks = list;
    if (state.entry) renderTodos();
    if (state.view === "tasks") renderTaskView();
  }
  async function loadTasks() {
    const r = await native("get_tasks");
    if (r && r.ok) state.tasks = r.tasks || [];
  }
  async function taskCall(method, args) {
    const r = await native(method, args);
    if (r && r.ok) { refreshTasks(r.tasks); scheduleSyncAfterSave(); return true; }
    toast("⚠️ " + ((r && r.error) || "Aktion fehlgeschlagen"));
    return false;
  }

  // ================= Kalender =================
  function renderCalendar() {
    const y = state.calY, m = state.calM;
    $("cal-label").textContent = `${MONTHS[m - 1]} ${y}`;
    const first = new Date(y, m - 1, 1), off = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
    let html = "";
    for (let i = 0; i < off; i++) html += `<div class="cal-day empty"></div>`;
    let entries = 0;
    for (let d = 1; d <= days; d++) {
      const ds = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const meta = state.index[ds];
      const mood = meta && MOODS[meta.mood];
      if (hasContent(meta)) entries++;
      html += `<button class="cal-day ${ds === state.today ? "today" : ""} ${meta && meta.favorite ? "fav" : ""}" data-open="${ds}"
        style="${mood ? `background:${mood.color};color:#3d312c` : ""}">${d}${hasContent(meta) && !mood ? '<span class="dot"></span>' : ""}</button>`;
    }
    $("cal-grid").innerHTML = html;
    let streak = 0, cur = state.today;
    if (!hasContent(state.index[cur])) cur = addDays(cur, -1);
    while (hasContent(state.index[cur])) { streak++; cur = addDays(cur, -1); }
    const total = Object.values(state.index).filter(hasContent).length;
    $("cal-stats").innerHTML = `
      <div class="stat"><b>${entries}</b><span>im ${MONTHS[m - 1]}</span></div>
      <div class="stat"><b>🔥 ${streak}</b><span>Tage am Stück</span></div>
      <div class="stat"><b>${total}</b><span>Einträge gesamt</span></div>`;
  }

  // ================= Suche =================
  let searchTimer = null;
  async function runSearch() {
    const r = await native("search", { query: $("search-input").value, mood: state.searchMood });
    const list = (r && r.results) || [];
    $("search-results").innerHTML = list.length ? list.map((x) => {
      const mood = MOODS[x.mood];
      return `<button class="result" data-open="${esc(x.date)}" style="display:block;width:100%;text-align:left">
        <div class="r-head"><span>${esc(short(x.date))} ${x.favorite ? "★" : ""}</span>${mood ? `<span class="mood-tag" style="background:${mood.color}">${mood.label}</span>` : ""}</div>
        ${x.title ? `<div class="r-title">${esc(x.title)}</div>` : ""}
        <div class="r-snip">${esc(x.snippet || x.highlight || "")}</div></button>`;
    }).join("") : `<p class="muted center" style="margin-top:20px">Keine passenden Einträge.</p>`;
  }
  function renderSearchMoods() {
    $("search-moods").innerHTML = [`<button class="chip ${state.searchMood ? "" : "active"}" data-smood="">Alle</button>`]
      .concat(Object.keys(MOODS).map((k) => `<button class="chip ${state.searchMood === k ? "active" : ""}" data-smood="${k}">${MOODS[k].label}</button>`)).join("");
  }

  // ================= Abgleich =================
  function scheduleSyncAfterSave() {
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(() => runSync(false), 5000);
  }
  async function runSync(manual) {
    if (state.syncing || !state.unlocked || !isPaired()) return;
    state.syncing = true;
    $("btn-sync").classList.add("spin");
    $("sync-icon").textContent = "⟳";
    try {
      await flushSave();
      const r = await native("sync");
      state.lastSyncAt = Date.now();
      if (r && r.ok) {
        $("sync-icon").textContent = "☁️";
        if (r.adopted) toast("✅ Tagebuch zum PC übertragen – dort jetzt mit deinem Passwort entsperren");
        else if (manual) toast(`✓ Abgeglichen (${(r.downloaded || 0) + (r.merged || 0)} neu, ${r.uploaded || 0} gesendet)`);
        const changed = r.changed_dates || [];
        if (changed.includes("__tasks__")) { await loadTasks(); refreshTasks(); }
        if (!state.updateChecked || manual) checkUpdate(manual);
        if (changed.length) {
          await loadIndex();
          if (state.view === "calendar") renderCalendar();
          if (changed.includes(state.date) && state.entry) {
            // Offenen Tag übernehmen – Editor kurz einfrieren, damit kein Tastendruck verloren geht
            setBusy(true);
            try {
              if (state.isDirty) {
                await flushSave();
              } else {
                const rr = await native("get_entry", { date: state.date });
                if (rr && rr.ok && !state.isDirty) {
                  state.entry = rr.entry; state.etag = rr.entry.etag || ""; state.photos = rr.photos || [];
                  fillEditor();
                  toast("💻 Änderungen vom PC wurden übernommen");
                }
              }
            } finally {
              setBusy(false);
            }
          }
        }
      } else {
        $("sync-icon").textContent = "⚠️";
        if (manual) toast("⚠️ " + ((r && r.error) || "Abgleich nicht möglich"));
      }
      renderSyncInfo(r);
    } finally {
      state.syncing = false;
      $("btn-sync").classList.remove("spin");
    }
  }
  setInterval(() => { if (state.unlocked && !document.hidden) runSync(false); }, 90000);
  // Hintergrund-Abgleich hat etwas geändert, während die App offen ist
  window.__cozyBgChanged = () => { if (state.unlocked && !document.hidden) runSync(false); };

  // ================= Übernahme durch einen neuen PC =================
  async function adoptProbe() {
    if (state.adoptBusy || !state.unlocked || document.hidden || isPaired()) return;
    if (!$("confirm-modal").classList.contains("hidden")) return;
    state.adoptBusy = true;
    try {
      const r = await native("adopt_probe");
      if (!r || !r.found) return;
      const yes = await confirmBox(`PC „${r.pc_name || "PC"}“ gefunden`,
        "Dieser PC möchte dein Tagebuch übernehmen und hat bewiesen, dass er deinen <b>Notfall-Schlüssel</b> kennt.<br><br>" +
        "Übertragen wird nur <b>verschlüsselt</b>. Danach gleichen sich Handy und PC automatisch ab, sobald beide im selben WLAN sind.",
        "Erlauben");
      if (!yes) { await native("adopt_decline"); toast("Übernahme abgelehnt"); return; }
      await flushSave();
      toast("⏳ Übertrage dein Tagebuch zum PC …");
      const res = await native("adopt_accept");
      state.status = await native("status");
      $("btn-sync").classList.toggle("hidden", !isPaired());
      if (res && res.ok) toast(res.adopted ? "✅ Übertragen – am PC jetzt mit deinem Passwort entsperren" : "✅ Übertragen");
      else toast("⚠️ " + ((res && res.error) || "Übertragung unterbrochen") + " – geht beim nächsten Abgleich weiter");
      if (state.view === "more") renderSyncInfo(res);
    } finally {
      state.adoptBusy = false;
    }
  }
  setInterval(adoptProbe, 20000);

  // ================= App-Update vom PC =================
  async function checkUpdate(manual) {
    const r = await native("check_update", { manual: !!manual });
    state.updateChecked = true;
    if (!r || !r.ok) return;
    const info = $("online-update-info");
    if (info && manual) {
      info.textContent = r.available ? `Version ${r.version_name} ist verfügbar.`
        : r.online_error ? `⚠️ ${r.online_error}` : `✓ Du hast die neueste Version (${r.current}).`;
    }
    const was = state.update && state.update.available;
    state.update = r;
    renderUpdate();
    if (r.available && !was) toast(`⬆️ Update auf Version ${r.version_name} verfügbar – siehe „Mehr“`);
    else if (manual && !r.available) { /* nichts zu melden */ }
  }
  function renderUpdate() {
    const u = state.update;
    const on = !!(u && u.available);
    $("update-card").classList.toggle("hidden", !on);
    $("update-dot").classList.toggle("hidden", !on);
    if (on) {
      const where = u.source === "github" ? "ist online verfügbar" : "liegt auf deinem PC bereit";
      $("update-text").textContent = `Version ${u.version_name} ${where} (du hast ${u.current}, ${(u.size / 1048576).toFixed(1)} MB). Deine Einträge bleiben erhalten.`
        + (u.notes ? `\n\nNeu: ${u.notes.replace(/[#*`>]/g, "").trim()}` : "");
    }
  }

  async function renderSyncInfo(lastResult) {
    const st = await native("status");
    state.status = st;
    const s = st.sync || {};
    $("btn-sync").classList.toggle("hidden", !s.paired);
    $("pair-card").classList.toggle("hidden", !!s.paired);
    $("sync-card").classList.toggle("hidden", !s.paired);
    $("pw-section").classList.toggle("hidden", !!s.paired);
    $("pw-paired-note").classList.toggle("hidden", !s.paired);
    backupReminder(false);
    let txt = s.paired ? `Gekoppelt mit <b>${esc(s.pc_name || "PC")}</b> · zuletzt abgeglichen ${ago(s.last_sync)}` : "Nicht gekoppelt.";
    if (lastResult && !lastResult.ok && lastResult.error) txt += `<br>⚠️ ${esc(lastResult.error)}`;
    $("sync-info").innerHTML = txt;
    $("set-bio").checked = !!st.bio_enabled;
    $("bio-row").classList.toggle("hidden", !st.bio_available);
  }

  // ================= Ansichten =================
  const TITLES = { today: "Heute", tasks: "Aufgaben", calendar: "Kalender", search: "Suche", more: "Mehr" };
  function setView(v) {
    if (state.view === "today" && v !== "today") flushSave();
    state.view = v;
    document.querySelectorAll(".view").forEach((el) => el.classList.toggle("active", el.id === "view-" + v));
    document.querySelectorAll(".nav").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
    $("top-title").textContent = TITLES[v];
    document.querySelector(".content").scrollTop = 0;
    if (v === "calendar") {
      const d = parse(state.date || state.today);
      if (!state.calY) { state.calY = d.getFullYear(); state.calM = d.getMonth() + 1; }
      renderCalendar();
    } else if (v === "search") { renderSearchMoods(); runSearch(); }
    else if (v === "more") { renderSyncInfo(); renderUpdate(); loadRecurring(); }
    else if (v === "tasks") renderTaskView();
  }

  // ================= Ereignisse =================
  function bind() {
    $("btn-scan").onclick = async () => afterPaired(await native("pair_scan"));
    $("btn-show-manual").onclick = () => $("manual-form").classList.toggle("hidden");
    $("btn-manual-pair").onclick = async () => {
      const raw = $("man-host").value.trim();
      const [host, port] = raw.includes(":") ? raw.split(":") : [raw, "47913"];
      if (!host || !$("man-code").value.trim()) return toast("Bitte Adresse und Code eingeben");
      afterPaired(await native("pair_manual", { host, port: Number(port) || 47913, code: $("man-code").value.trim() }));
    };
    $("btn-setup-retry").onclick = firstSync;
    $("btn-setup-repair").onclick = async () => { await native("unpair"); showSetup(false); };

    const doUnlock = async () => {
      const pw = $("unlock-pw").value;
      if (!pw) return unlockError("Bitte Passwort eingeben.");
      $("btn-unlock").disabled = true;
      $("btn-unlock").textContent = "⏳ Entschlüssele …";
      const r = await native("unlock", { password: pw });
      $("btn-unlock").disabled = false;
      $("btn-unlock").textContent = "🔓 Entsperren";
      if (!r.ok) return unlockError(r.error || "Passwort stimmt nicht.");
      $("unlock-pw").value = "";
      enterApp(true);
    };
    $("btn-unlock").onclick = doUnlock;
    $("unlock-pw").addEventListener("keydown", (e) => { if (e.key === "Enter") doUnlock(); });
    $("btn-bio-unlock").onclick = bioUnlock;
    $("btn-toggle-rec").onclick = () => { $("rec-box").classList.toggle("hidden"); $("pw-box").classList.toggle("hidden"); };
    $("btn-unlock-rec").onclick = async () => {
      if (isPaired()) {
        const r = await native("unlock_recovery", { key: $("unlock-rec").value });
        if (!r.ok) return unlockError(r.error || "Notfall-Schlüssel ungültig.");
        $("unlock-rec").value = "";
        toast("🔑 Geöffnet – bitte am PC ein neues Passwort vergeben");
        return enterApp(false);
      }
      const p1 = $("unlock-rec-pw1").value, p2 = $("unlock-rec-pw2").value;
      if (p1.length < 8) return unlockError("Das neue Passwort braucht mindestens 8 Zeichen.");
      if (p1 !== p2) return unlockError("Die neuen Passwörter stimmen nicht überein.");
      $("btn-unlock-rec").disabled = true;
      const r = await native("reset_recovery", { key: $("unlock-rec").value, new: p1 });
      $("btn-unlock-rec").disabled = false;
      if (!r.ok) return unlockError(r.error || "Notfall-Schlüssel ungültig.");
      ["unlock-rec", "unlock-rec-pw1", "unlock-rec-pw2"].forEach((id) => { $(id).value = ""; });
      await enterApp(false);
      showRecModal(r.recovery_key);
    };

    // ---------- Einrichtung ohne PC ----------
    $("btn-choose-new").onclick = () => setupPane("create");
    $("btn-choose-pair").onclick = () => setupPane("pair");
    $("btn-choose-restore").onclick = () => importBackup(false);
    document.querySelectorAll("[data-setup-back]").forEach((b) => { b.onclick = () => (state.unlocked ? show("screen-app") : setupPane("choice")); });
    $("btn-create").onclick = async () => {
      const p1 = $("create-pw1").value, p2 = $("create-pw2").value;
      if (p1.length < 8) return setupError("Bitte mindestens 8 Zeichen wählen.");
      if (p1 !== p2) return setupError("Die Passwörter stimmen nicht überein.");
      $("btn-create").disabled = true;
      $("btn-create").textContent = "⏳ Verschlüssele …";
      const r = await native("create_vault", { password: p1 });
      $("btn-create").disabled = false;
      $("btn-create").textContent = "🔒 Tagebuch erstellen";
      if (!r.ok) return setupError(r.error || "Fehler beim Erstellen.");
      $("create-pw1").value = $("create-pw2").value = "";
      $("setup-rec-key").textContent = r.recovery_key;
      $("chk-rec-noted").checked = false;
      $("btn-rec-continue").disabled = true;
      setupPane("recshow");
    };
    $("chk-rec-noted").onchange = (e) => { $("btn-rec-continue").disabled = !e.target.checked; };
    $("btn-rec-continue").onclick = () => { $("setup-rec-key").textContent = ""; enterApp(true); };
    $("set-bgsync").onchange = (e) => saveSetting({ bg_sync: e.target.checked });
    $("btn-pair-later").onclick = () => { show("screen-setup"); setupPane("pair"); };

    // ---------- Passwort & Notfall-Schlüssel ----------
    $("btn-chg-pw").onclick = async () => {
      const n1 = $("chg-new1").value, n2 = $("chg-new2").value;
      if (n1.length < 8) return toast("Das neue Passwort braucht mindestens 8 Zeichen");
      if (n1 !== n2) return toast("Die neuen Passwörter stimmen nicht überein");
      const r = await native("change_password", { current: $("chg-old").value, new: n1 });
      if (!r.ok) return toast("⚠️ " + (r.error || "Fehler"));
      $("chg-old").value = $("chg-new1").value = $("chg-new2").value = "";
      toast("🔒 Passwort geändert – Fingerabdruck bei Bedarf neu einrichten");
      renderSyncInfo();
    };
    $("btn-regen").onclick = async () => {
      const r = await native("regen_recovery", { password: $("regen-pw").value });
      if (!r.ok) return toast("⚠️ " + (r.error || "Fehler"));
      $("regen-pw").value = "";
      showRecModal(r.recovery_key);
    };
    $("btn-rec-modal-ok").onclick = () => { $("rec-modal").classList.add("hidden"); $("modal-rec-key").textContent = ""; };

    // ---------- Routinen & Backup ----------
    $("rec-freq").onchange = (e) => $("rec-weekday").classList.toggle("hidden", e.target.value !== "weekly");
    $("rec-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const t = $("rec-text").value.trim();
      if (!t) return;
      saveRecurring(recurring.concat([{ text: t, freq: $("rec-freq").value, weekday: Number($("rec-weekday").value), active: true }]));
      $("rec-text").value = "";
    });
    $("rec-list").addEventListener("click", (e) => {
      const b = e.target.closest("[data-rec-del]");
      if (b) saveRecurring(recurring.filter((_, i) => i !== Number(b.dataset.recDel)));
    });
    $("btn-backup-export").onclick = exportBackup;
    $("btn-backup-import").onclick = () => importBackup(true);

    document.querySelectorAll(".nav").forEach((b) => { b.onclick = () => setView(b.dataset.view); });
    $("btn-sync").onclick = () => runSync(true);
    $("btn-sync-now").onclick = () => runSync(true);
    $("btn-prev").onclick = () => openDate(addDays(state.date, -1));
    $("btn-next").onclick = () => openDate(addDays(state.date, 1));
    $("btn-today").onclick = () => openDate(state.today);

    document.addEventListener("click", (e) => {
      const open = e.target.closest("[data-open]");
      if (open) { openDate(open.dataset.open).then(() => setView("today")); return; }
      const mood = e.target.closest("[data-mood]");
      if (mood && state.entry && !mood.disabled) {
        state.entry.mood = state.entry.mood === mood.dataset.mood ? "" : mood.dataset.mood;
        renderMoods();
        markDirty(true);
        return;
      }
      const tag = e.target.closest("[data-tag]");
      if (tag && state.entry) { state.entry.tags.splice(Number(tag.dataset.tag), 1); renderTags(); markDirty(true); return; }
      const del = e.target.closest("[data-todo-del]");
      if (del && state.entry) {
        const t = state.entry.todos.splice(Number(del.dataset.todoDel), 1)[0];
        if (t && t.recurring_id && !state.entry.dismissed_recurring.includes(t.recurring_id)) state.entry.dismissed_recurring.push(t.recurring_id);
        renderTodos(); markDirty(true); return;
      }
      const tdel = e.target.closest("[data-task-del]");
      if (tdel) { taskCall("delete_task", { id: tdel.dataset.taskDel }); return; }
      const ph = e.target.closest("[data-photo]");
      if (ph) {
        const p = state.photos.find((x) => x.id === ph.dataset.photo);
        if (!p) return;
        state.activePhoto = p.id;
        $("photo-full").src = `/photo/full/${encodeURIComponent(p.id)}`;
        $("photo-caption").value = p.caption || "";
        $("photo-modal").classList.remove("hidden");
        return;
      }
      const sm = e.target.closest("[data-smood]");
      if (sm) { state.searchMood = sm.dataset.smood; renderSearchMoods(); runSearch(); return; }
      const th = e.target.closest("[data-theme-pick]");
      if (th) saveSetting({ theme: th.dataset.themePick });
    });
    document.addEventListener("change", (e) => {
      const tc = e.target.closest("[data-task]");
      if (tc) { taskCall("update_task", { id: tc.dataset.task, fields: { done: tc.checked } }); return; }
      const td = e.target.closest("[data-task-due]");
      if (td) { taskCall("update_task", { id: td.dataset.taskDue, fields: { due: td.value || "" } }); return; }
      const cb = e.target.closest("[data-todo]");
      if (cb && state.entry) { state.entry.todos[Number(cb.dataset.todo)].done = cb.checked; renderTodos(); markDirty(true); }
    });

    $("entry-title").addEventListener("input", () => markDirty());
    $("entry-body").addEventListener("input", () => { renderLayer(); autoGrow(); wordCount(); markDirty(); });
    // Wächter: Text auf anderem Weg geändert (Abgleich, Sperren …) -> Ebene sofort nachziehen
    setInterval(() => { const ta = $("entry-body"); if (ta.value !== state.layerText) renderLayer(); }, 250);
    $("entry-highlight").addEventListener("input", () => markDirty());
    $("btn-fav").onclick = () => { if (!state.entry) return; state.entry.favorite = !state.entry.favorite; $("btn-fav").textContent = state.entry.favorite ? "★" : "☆"; markDirty(true); };
    const nextPrompt = () => {
      if (!state.prompts.length) return;
      state.promptIdx = (state.promptIdx + 1) % state.prompts.length;
      $("prompt-text").textContent = state.prompts[state.promptIdx];
    };
    $("btn-next-prompt").onclick = nextPrompt;
    $("prompt-text").onclick = nextPrompt;
    $("btn-use-prompt").onclick = () => {
      const ta = $("entry-body");
      ta.value = (ta.value ? ta.value + "\n\n" : "") + "💭 " + $("prompt-text").textContent + "\n";
      autoGrow(); wordCount(); markDirty(); ta.focus();
    };
    $("tag-input").addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== ",") return;
      e.preventDefault();
      const t = e.target.value.replace(/^#+/, "").trim();
      if (t && state.entry && !state.entry.tags.some((x) => x.toLowerCase() === t.toLowerCase())) { state.entry.tags.push(t); renderTags(); markDirty(true); }
      e.target.value = "";
    });
    $("todo-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const t = $("todo-input").value.trim();
      if (!t || !state.entry) return;
      if (await taskCall("add_task", { text: t, due: state.date })) $("todo-input").value = "";
    });
    $("task-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const t = $("task-text").value.trim();
      if (!t) return;
      if (await taskCall("add_task", { text: t, due: $("task-due").value || "" })) {
        $("task-text").value = "";
        $("task-due").value = "";
        toast("📌 Aufgabe gespeichert");
      }
    });
    $("task-due-clear").onclick = () => { $("task-due").value = ""; };
    $("btn-install-update").onclick = async () => {
      const b = $("btn-install-update");
      b.disabled = true;
      const gh = state.update && state.update.source === "github";
      b.textContent = gh ? "⏳ Wird geladen und geprüft …" : "⏳ Wird vom PC geladen …";
      const r = await native(gh ? "install_update_github" : "install_update");
      b.disabled = false;
      b.textContent = "Jetzt aktualisieren";
      if (!r.ok) toast((r.need_permission ? "🔐 " : "⚠️ ") + (r.error || "Update nicht möglich"));
    };

    $("btn-photo").onclick = async () => {
      if (!state.entry) return;
      await flushSave();
      const r = await native("add_photo", { date: state.date });
      if (r.ok && r.photo) {
        state.photos.push(r.photo);
        if (r.etag !== undefined) state.etag = r.etag;
        if (r.index_entry) state.index[state.date] = r.index_entry;
        renderPhotos();
        toast("📷 Foto verschlüsselt gespeichert");
        scheduleSyncAfterSave();
      } else if (!r.cancelled) toast("⚠️ " + (r.error || "Foto nicht möglich"));
    };
    $("btn-photo-close").onclick = () => $("photo-modal").classList.add("hidden");
    $("btn-photo-save").onclick = async () => {
      const cap = $("photo-caption").value;
      const r = await native("set_caption", { date: state.date, id: state.activePhoto, caption: cap });
      if (!r.ok) return toast("⚠️ " + (r.error || "Fehler"));
      if (r.etag !== undefined) state.etag = r.etag;
      const p = state.photos.find((x) => x.id === state.activePhoto);
      if (p) p.caption = cap;
      renderPhotos();
      $("photo-modal").classList.add("hidden");
      scheduleSyncAfterSave();
    };
    $("btn-photo-del").onclick = async () => {
      if (!(await confirmBox("Foto löschen?", "Das Foto wird auf allen Geräten entfernt.", "Löschen", true))) return;
      const r = await native("delete_photo", { date: state.date, id: state.activePhoto });
      if (!r.ok) return toast("⚠️ " + (r.error || "Fehler"));
      if (r.etag !== undefined) state.etag = r.etag;
      state.photos = state.photos.filter((x) => x.id !== state.activePhoto);
      renderPhotos();
      $("photo-modal").classList.add("hidden");
      scheduleSyncAfterSave();
    };

    $("cal-prev").onclick = () => { state.calM--; if (state.calM < 1) { state.calM = 12; state.calY--; } renderCalendar(); };
    $("cal-next").onclick = () => { state.calM++; if (state.calM > 12) { state.calM = 1; state.calY++; } renderCalendar(); };
    $("search-input").addEventListener("input", () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 250); });

    $("set-autolock").onchange = (e) => saveSetting({ autolock_minutes: Number(e.target.value) });
    $("set-font").onchange = (e) => saveSetting({ font_size: e.target.value });
    $("set-efont").onchange = (e) => saveSetting({ editor_font: e.target.value });
    $("set-line").onchange = (e) => saveSetting({ line_spacing: e.target.value });
    $("set-paper").onchange = (e) => saveSetting({ paper: e.target.value });
    $("set-spell").onchange = (e) => saveSetting({ spellcheck: e.target.checked });
    $("set-livefmt").onchange = (e) => saveSetting({ live_format: e.target.checked });
    $("set-online-updates").onchange = (e) => saveSetting({ online_updates: e.target.checked });
    $("btn-check-online").onclick = async () => {
      const b = $("btn-check-online");
      b.disabled = true; b.textContent = "⏳ Suche …";
      await checkUpdate(true);
      b.disabled = false; b.textContent = "Jetzt nach Updates suchen";
    };
    document.querySelectorAll("#ink-picker .ink-dot").forEach((b) => { b.onclick = () => saveSetting({ ink_color: b.dataset.ink }); });
    document.querySelectorAll("#fmt-bar button[data-fmt]").forEach((b) => {
      b.addEventListener("mousedown", (e) => e.preventDefault()); // Tastatur bleibt offen, Auswahl bleibt erhalten
      b.onclick = () => applyFormat(b.dataset.fmt);
    });
    $("set-prompts").onchange = (e) => saveSetting({ show_prompts: e.target.checked });
    $("set-bio").onchange = async (e) => {
      if (e.target.checked) {
        const r = await native("enable_bio");
        if (!r.ok && !r.cancelled) toast("⚠️ " + (r.error || "Nicht möglich"));
      } else {
        await native("disable_bio");
        toast("Fingerabdruck-Entsperren ausgeschaltet");
      }
      renderSyncInfo();
    };
    $("btn-lock").onclick = () => lockNow("Gesperrt");
    $("btn-unpair").onclick = async () => {
      if (!(await confirmBox("Kopplung aufheben?", "Dieses Handy gleicht sich danach nicht mehr mit dem PC ab. Deine Einträge auf dem Handy bleiben erhalten.", "Aufheben", true))) return;
      await native("unpair");
      toast("Kopplung aufgehoben");
      renderSyncInfo();
    };
    $("btn-reset").onclick = async () => {
      if (!(await confirmBox("Alles auf diesem Handy löschen?",
        "Das Tagebuch, die Kopplung und der Fingerabdruck werden <b>nur auf diesem Handy</b> gelöscht. Noch nicht abgeglichene Einträge gehen dabei verloren!", "Endgültig löschen", true))) return;
      await saveAll();
      await native("reset_local");
      state.unlocked = false;
      wipe();
      toast("Handy zurückgesetzt");
      boot();
    };
  }

  function showRecModal(key) {
    $("modal-rec-key").textContent = key;
    $("rec-modal").classList.remove("hidden");
  }

  bind();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
