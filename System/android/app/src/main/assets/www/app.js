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
    dankbar: { label: "Dankbar", color: "#f3c4ce", svg: '<path d="M7.5 10.2c.6-1.1 1.9-1.1 2.5 0"/><path d="M14 10.2c.6-1.1 1.9-1.1 2.5 0"/><path d="M8.8 14.4c1 1.5 5.4 1.5 6.4 0"/><path d="M18.6 7c-.5-.6-1.4-.4-1.6.2-.2-.6-1.1-.8-1.6-.2-.5.6-.3 1.5.4 2.1l1.2 1 1.2-1c.7-.6.9-1.5.4-2.1z" fill="#c45d72" stroke="none"/>' },
    begeistert: { label: "Begeistert", color: "#f5db8b", svg: '<path d="M8.8 7.8l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z" fill="#4a3a33" stroke="none"/><path d="M15.2 7.8l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z" fill="#4a3a33" stroke="none"/><path d="M7.8 14c1.3 2.3 7.1 2.3 8.4 0"/>' },
    muede: { label: "Müde", color: "#b7c9d4", svg: '<line x1="7.5" y1="10.5" x2="10.2" y2="10.5"/><line x1="13.8" y1="10.5" x2="16.5" y2="10.5"/><path d="M9.5 15.5c1-.8 4-.8 5 0"/>' },
    gestresst: { label: "Gestresst", color: "#f0b695", svg: '<path d="M7.2 8.8l2.6 1.2-2.6 1.2"/><path d="M16.8 8.8l-2.6 1.2 2.6 1.2"/><path d="M8.5 15.6c.9-.9 1.8-.9 2.6 0 .8.9 1.7.9 2.5 0 .8-.9 1.7-.9 2.5 0"/>' },
    traurig: { label: "Traurig", color: "#dfa3a3", svg: '<circle cx="9" cy="10" r="1" fill="#4a3a33"/><circle cx="15" cy="10" r="1" fill="#4a3a33"/><path d="M8.5 16c1.2-1.6 5.8-1.6 7 0"/>' },
    wuetend: { label: "Wütend", color: "#e68e8e", svg: '<path d="M7.2 8.2l3.2 1.4"/><path d="M16.8 8.2l-3.2 1.4"/><circle cx="9.2" cy="11.2" r="1" fill="#4a3a33"/><circle cx="14.8" cy="11.2" r="1" fill="#4a3a33"/><path d="M8.8 16.2c1.2-1.5 5.2-1.5 6.4 0"/>' },
  };
  const MOOD_ORDER = Object.keys(MOODS);
  const faceSvg = (k) => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round">${MOODS[k].svg}</svg>`;

  const state = {
    status: null, settings: {}, unlocked: false, today: "", date: "", entry: null, etag: "",
    photos: [], index: {}, view: "today", isDirty: false, saveTimer: null, editSeq: 0, loading: false,
    navSeq: 0, retry: {}, calY: 0, calM: 0, syncing: false, syncTimer: null, lastSyncAt: 0,
    activePhoto: null, photoRev: {}, searchMood: "", prompts: [], promptDeck: [], lastPromptIdx: -1, bioAskedThisSession: false,
    tasks: [], events: [], update: null, moodMoreOpen: false, sensitiveScreen: false,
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
  function nextRandomPrompt() {
    const list = state.prompts || [];
    if (!list.length) return "";
    if (!state.promptDeck || !state.promptDeck.length) {
      state.promptDeck = list.map((_, i) => i);
      for (let i = state.promptDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = state.promptDeck[i];
        state.promptDeck[i] = state.promptDeck[j];
        state.promptDeck[j] = tmp;
      }
      if (state.promptDeck.length > 1 && state.promptDeck[state.promptDeck.length - 1] === state.lastPromptIdx) {
        const swap = Math.floor(Math.random() * (state.promptDeck.length - 1));
        const last = state.promptDeck.length - 1;
        const tmp = state.promptDeck[last];
        state.promptDeck[last] = state.promptDeck[swap];
        state.promptDeck[swap] = tmp;
      }
    }
    const idx = state.promptDeck.pop();
    state.lastPromptIdx = idx;
    return list[idx];
  }
  function photoSrc(id, thumb) {
    const v = state.photoRev[id] || 0;
    return `/photo/${thumb ? "thumb" : "full"}/${encodeURIComponent(id)}${v ? `?v=${v}` : ""}`;
  }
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
  function syncSensitiveScreen() {
    const on = (!$("screen-setup").classList.contains("hidden") && !$("setup-recshow").classList.contains("hidden"))
      || !$("rec-modal").classList.contains("hidden");
    if (on !== state.sensitiveScreen) {
      state.sensitiveScreen = on;
      native("set_sensitive_screen", { sensitive: on });
    }
  }
  function show(screen) {
    ["screen-setup", "screen-unlock", "screen-app"].forEach((id) => $(id).classList.toggle("hidden", id !== screen));
    syncSensitiveScreen();
  }
  function applySettings() {
    const s = state.settings || {};
    document.body.dataset.scene=s.scene||"abendrot";
    document.body.dataset.theme=document.body.dataset.scene==="aus"?(s.theme||"cream_pastel"):"sakura_dusk";
    $("scene-toggle").textContent=s.scene==="nacht"?"☀":"☾";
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
    const shotsOn = !!s.allow_screenshots;
    $("set-allow-shots").checked = shotsOn;
    $("set-allow-shots-rec").checked = !!s.allow_screenshots_recovery;
    $("shots-rec-wrap").classList.toggle("hidden", !shotsOn);
    document.querySelectorAll("#ink-picker .ink-dot").forEach((b) => b.classList.toggle("active", b.dataset.ink === (s.ink_color || "default")));
    ["entry-title", "entry-body"].forEach((id) => {
      const el = $(id);
      const on = s.spellcheck !== false;
      el.setAttribute("spellcheck", on ? "true" : "false");
      el.setAttribute("autocorrect", on ? "on" : "off");
    });
    if (typeof autoGrow === "function" && $("entry-body").value) autoGrow();
    if (typeof renderLayer === "function") renderLayer();
    document.querySelectorAll(".theme").forEach((b) => b.classList.toggle("active", b.dataset.land ? b.dataset.land === document.body.dataset.scene : document.body.dataset.scene==="aus" && b.dataset.themePick === document.body.dataset.theme));
    $("set-font").value = s.font_size || "normal";
    $("set-autolock").value = String(s.autolock_minutes ?? 1);
    $("set-prompts").checked = s.show_prompts !== false;
    Worlds.apply(s,saveSetting,state);
    $("set-bgsync").checked = s.bg_sync !== false;
    $("prompt-bar").classList.toggle("hidden", s.show_prompts === false);
  }
  async function saveSetting(partial) {
    Worlds.changes(partial,state.settings);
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
    syncSensitiveScreen();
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
    await loadEvents();
    await openDate(state.today);
    setView("today");
    sb.pendingRemoteSync=true;
    runSync(false);
    setTimeout(adoptProbe, 1500);
    scheduleUpdate();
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
    if(state.unlocked && !(await saveAll()))return toast("Backup pausiert – Speichern fehlgeschlagen");
    const r = await native("export_backup");
    if (r.ok) { toast(`💾 Backup gespeichert (${r.files} Dateien, verschlüsselt)`); state.status = await native("status"); backupReminder(false); }
    else if (!r.cancelled) toast("⚠️ " + (r.error || "Backup fehlgeschlagen"));
  }
  async function importBackup(hasVault) {
    if (hasVault && !(await confirmBox("Backup einspielen?",
      "Das Tagebuch auf diesem Handy wird durch das Backup <b>ersetzt</b>. Der bisherige Stand wird vorher intern gesichert.<br><br>Entsperren musst du danach mit dem Passwort, das im Backup gilt.", "Backup auswählen", true))) return;
    if (hasVault && !(await saveAll()))return toast("Import pausiert – Speichern fehlgeschlagen");
    const r = await native("import_backup");
    if (!r.ok) { if (!r.cancelled) (state.unlocked ? toast : setupError)("⚠️ " + (r.error || "Import fehlgeschlagen")); return; }
    cancelUpdate();
    state.unlocked = false; Worlds.stop();
    wipe();
    state.status = await native("status");
    showUnlock();
    toast(r.slim_backup_warning ? "ℹ️ Schlankes PC-Auto-Backup geladen (Texte da, Fotos fehlen – für Fotos bitte ein manuelles Backup aus exports/ nutzen)" : (`📥 Backup eingespielt (${r.files} Dateien) – bitte mit dem Backup-Passwort entsperren` + (r.unpaired ? ". Die PC-Kopplung wurde aufgehoben." : "")));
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
    ["photo-strip", "tag-list", "todo-list", "routine-list", "task-groups", "task-done-list", "memory-card", "events-banner", "upcoming-events", "events-list", "events-upcoming-box", "cal-import-list", "cal-grid", "cal-stats", "search-results"].forEach((id) => { $(id).innerHTML = ""; });
    closeLightbox(true);
    wipeScrapbook();
    ["photo-modal", "confirm-modal", "cal-import-modal"].forEach((id) => $(id).classList.add("hidden"));
    state.entry = null; state.photos = []; state.index = {}; state.isDirty = false; state.retry = {}; state.tasks = []; state.events = []; state.moodMoreOpen = false;
    $("mood-more-drawer").classList.add("hidden"); $("mood-more-drawer").innerHTML = "";
    syncSensitiveScreen();
  }

  async function lockNow(msg) {
    await saveAll();
    await native("lock");
    cancelUpdate();
    state.unlocked = false; Worlds.stop();
    wipe();
    state.status = await native("status");
    showUnlock();
    if (msg) toast("🔒 " + msg);
  }

  window.__cozyLocked = (msg) => {
    cancelUpdate();
    state.unlocked = false; Worlds.stop();
    wipe();
    native("status").then((st) => { state.status = st; showUnlock(); if (msg) toast("🔒 " + msg); });
  };
  window.__cozyPause = () => { if (state.unlocked && state.isDirty) flushSave().then(ok=>{if(ok&&state.unlocked)runSync(false)}); };
  window.__cozyResume = () => {
    scheduleUpdate();
    if (!state.unlocked) return;
    const now = iso(new Date());
    if (now !== state.today) { state.today = now; $("btn-today").classList.toggle("hidden", state.date === state.today); }
    sb.pendingRemoteSync=true;
    runSync(false);
    setTimeout(adoptProbe, 800);
  };
  window.__cozyBack = () => {
    if (!$("rec-modal").classList.contains("hidden")) return true;
    if (state.unlocked && !$("screen-setup").classList.contains("hidden")) { show("screen-app"); return true; }
    if (!$("cal-import-modal").classList.contains("hidden")) { $("cal-import-modal").classList.add("hidden"); return true; }
    if (!$("photo-modal").classList.contains("hidden")) { closeLightbox(); return true; }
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
      todos: state.entry.todos || [], prompt: state.entry.prompt || "", dismissed_recurring: state.entry.dismissed_recurring || [], scrapbook: editor.snapshot(ensureSb(state.entry)),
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
    const r = await native("save_entry", { date, payload: pl, base_etag: base }).catch(e=>({ok:false,error:String(e)}));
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
      while (savePromise) { try { await savePromise; } catch (e) {} }
      const it=state.retry[d]; if(!it)continue;
      savePromise = doSave(d, it.pl, it.base);
      try { await savePromise; } finally { savePromise = null; }
    }
    return !state.isDirty && !savePromise && Object.keys(state.retry).length===0;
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
    { const now = Date.now(); state.photos.forEach((p) => { state.photoRev[p.id] = now; }); }
    fillEditor();
    toast("💻 Änderungen vom PC wurden übernommen");
  }

  // ================= Tag öffnen & anzeigen =================
  function setBusy(b) {
    state.loading = b;
    ["entry-title", "entry-body", "entry-highlight"].forEach((id) => { $(id).readOnly = b; });
  }
  function setEnabled(on) {
    ["entry-title", "entry-body", "entry-highlight", "tag-input", "todo-input", "btn-photo", "btn-toggle-sb", "btn-fav", "btn-use-prompt"].forEach((id) => { $(id).disabled = !on; });
  }
  async function loadIndex() {
    const r = await native("get_index");
    if (r && r.ok) state.index = r.index || {};
  }
  async function openDate(date) {
    const nav = ++state.navSeq;
    setBusy(true);
    try {
      if (state.date && !(await saveAll()))return toast("Tag bleibt offen – Speichern fehlgeschlagen");
      if (nav !== state.navSeq) return;
      const r = await native("get_entry", { date });
      if (nav !== state.navSeq) return;
      state.moodMoreOpen = false;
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
      const recovered=r.recoveryDraft;
      if(r.draftError)toast("Ein lokaler Entwurf konnte nicht gelesen werden.");
      if(recovered && await confirmBox("Lokaler Entwurf gefunden","Nach einem Speicherfehler liegt ein Entwurf vor. Den Entwurf in den Editor laden? Bei abweichendem Text bleibt die gespeicherte Fassung darunter erhalten.","Entwurf laden")){
        const saved=r.entry;
        r.entry={...saved,...recovered,etag:saved.etag,body:(recovered.body||"")+(saved.body&&saved.body!==recovered.body?"\n\n── Gespeicherte Fassung ──\n"+saved.body:"")};
        r.didRecover=true;
      }
      if(!state.unlocked||nav!==state.navSeq)return;
      state.entry = r.entry;
      if (!Array.isArray(state.entry.dismissed_recurring)) state.entry.dismissed_recurring = [];
      state.etag = r.entry.etag || "";
      state.photos = r.photos || [];
      // Zufälliger Schreib-Impuls aus gemischtem Stapel; mit ↻ (oder Tippen) zum nächsten wechseln
      $("prompt-text").textContent = nextRandomPrompt() || r.prompt_suggestion || "";
      sb.selId = ""; sb.undoStack = []; sb.redoStack = [];
      sb.open = false;
      if (sb.tab === "draw") {
        sb.tab = "stickers";
        document.querySelectorAll(".sb-tab[data-sb-tab]").forEach((b) => b.classList.toggle("active", b.dataset.sbTab === "stickers"));
        ["stickers", "photos", "notes", "draw", "page"].forEach((t) => $(`sb-pane-${t}`).classList.toggle("hidden", t !== "stickers"));
      }
      renderMemory(r.memories || []);
      fillEditor();
      state.isDirty = false;
      saveState("saved", r.entry.updated_at ? "Gespeichert " + r.entry.updated_at.slice(11, 16) : "Bereit");
      if(r.didRecover)saveState("dirty","Entwurf prüfen · Änderung speichert");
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
    renderDayEvents();
    renderMoods();
    renderPhotos();
    renderScrapbook();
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
    state.layerText = $("entry-body").value;
    editor.format(state.settings?.live_format !== false);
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

  function autoGrow() {editor.queueMeasure()}
  function wordCount() {
    const t = $("entry-body").value.trim();
    const n = t ? t.split(/\s+/).length : 0;
    $("word-count").textContent = n === 1 ? "1 Wort" : `${n} Wörter`;
  }
  function getSortedMoodBuckets(activeMood) {
    const counts = {};
    MOOD_ORDER.forEach((k) => { counts[k] = 0; });
    Object.values(state.index || {}).forEach((meta) => {
      if (meta && meta.mood && counts[meta.mood] !== undefined) counts[meta.mood]++;
    });
    const sorted = [...MOOD_ORDER].sort((a, b) => (counts[b] - counts[a]) || (MOOD_ORDER.indexOf(a) - MOOD_ORDER.indexOf(b)));
    let top4 = sorted.slice(0, 4);
    if (activeMood && MOODS[activeMood] && !top4.includes(activeMood)) {
      top4 = [...sorted.slice(0, 3), activeMood];
    }
    const rest = sorted.filter((k) => !top4.includes(k));
    return { top4, rest };
  }
  function moodBtnHtml(k, selected) {
    return `
      <button type="button" class="mood-btn ${selected ? "selected" : ""}" data-mood="${k}">
        <span class="mood-face" style="background:${MOODS[k].color}">${faceSvg(k)}</span><span>${MOODS[k].label}</span>
      </button>`;
  }
  function renderMoods() {
    const cur = state.entry ? state.entry.mood : "";
    const { top4, rest } = getSortedMoodBuckets(cur);
    $("mood-row").innerHTML = top4.map((k) => moodBtnHtml(k, cur === k)).join("") + `
      <button type="button" class="mood-btn mood-more-btn ${state.moodMoreOpen ? "open" : ""}" data-mood-more="1">
        <span class="mood-face mood-more-face">${state.moodMoreOpen ? "✕" : "•••"}</span><span>${state.moodMoreOpen ? "Weniger" : "Mehr"}</span>
      </button>`;
    const drawer = $("mood-more-drawer");
    drawer.classList.toggle("hidden", !state.moodMoreOpen);
    drawer.innerHTML = state.moodMoreOpen ? rest.map((k) => moodBtnHtml(k, cur === k)).join("") : "";
  }
  function renderMemory(mem) {
    const box = $("memory-card");
    if (!mem.length) { box.classList.add("hidden"); return; }
    const m = mem[0];
    box.innerHTML = `<b>🕰️ Heute vor ${m.years_ago === 1 ? "1 Jahr" : m.years_ago + " Jahren"}:</b> ${esc(m.highlight || m.title || m.preview || "")}
      <br><button class="pill" data-open="${esc(m.date)}">Öffnen</button>`;
    box.classList.remove("hidden");
  }
  // ================= Vollbild-Foto-Betrachter, Pinch-Zoom, Wischen & Drehen =================
  const plb = {
    open: false, idx: -1, scale: 1, tx: 0, ty: 0, rot: 0, baseW: 0, baseH: 0, clean: false,
    mode: "", startX: 0, startY: 0, startTx: 0, startTy: 0, startDist: 0, startScale: 1,
    moved: false, lastTap: 0, tapTimer: null,
  };
  function isLbOpen() { return plb.open && !$("photo-modal").classList.contains("hidden"); }
  function layoutLbImg() {
    const img = $("photo-full"), vp = $("plb-viewport");
    if (!img || !vp || !img.naturalWidth || !img.naturalHeight) return;
    const vw = Math.max(100, vp.clientWidth - 16), vh = Math.max(100, vp.clientHeight - 16);
    const quarter = (plb.rot % 180) !== 0;
    const effW = quarter ? img.naturalHeight : img.naturalWidth;
    const effH = quarter ? img.naturalWidth : img.naturalHeight;
    const fit = Math.max(0.05, Math.min(vw / effW, vh / effH, 1.5));
    plb.baseW = Math.round(img.naturalWidth * fit);
    plb.baseH = Math.round(img.naturalHeight * fit);
    img.style.width = plb.baseW + "px";
    img.style.height = plb.baseH + "px";
    applyLbTransform();
  }
  function clampLbPan() {
    const vp = $("plb-viewport");
    if (!vp || !plb.baseW || !plb.baseH) return;
    const quarter = (plb.rot % 180) !== 0;
    const visW = (quarter ? plb.baseH : plb.baseW) * plb.scale;
    const visH = (quarter ? plb.baseW : plb.baseH) * plb.scale;
    const maxX = Math.max(0, (visW - vp.clientWidth) / 2 + 20);
    const maxY = Math.max(0, (visH - vp.clientHeight) / 2 + 20);
    plb.tx = Math.max(-maxX, Math.min(maxX, plb.tx));
    plb.ty = Math.max(-maxY, Math.min(maxY, plb.ty));
  }
  function applyLbTransform() {
    clampLbPan();
    const img = $("photo-full");
    if (img) img.style.transform = `translate3d(${plb.tx.toFixed(1)}px, ${plb.ty.toFixed(1)}px, 0) scale(${plb.scale.toFixed(3)}) rotate(${plb.rot}deg)`;
    $("btn-plb-zoom-reset").textContent = `${Math.round(plb.scale * 100)}%`;
    $("btn-plb-save-rot").classList.toggle("hidden", (plb.rot % 360) === 0);
  }
  function setLbZoom(nextScale, anchorX, anchorY) {
    const clamped = Math.max(1, Math.min(4, nextScale));
    const vp = $("plb-viewport");
    if (vp && typeof anchorX === "number" && typeof anchorY === "number" && plb.scale > 0) {
      const r = vp.getBoundingClientRect();
      const cx = anchorX - (r.left + r.width / 2);
      const cy = anchorY - (r.top + r.height / 2);
      const ratio = clamped / plb.scale;
      plb.tx = cx - (cx - plb.tx) * ratio;
      plb.ty = cy - (cy - plb.ty) * ratio;
    }
    plb.scale = clamped;
    if (plb.scale <= 1.01) { plb.scale = 1; plb.tx = 0; plb.ty = 0; }
    applyLbTransform();
  }
  function showLbPhoto(index) {
    if (!state.photos.length) { closeLightbox(); return; }
    const n = state.photos.length;
    plb.idx = ((index % n) + n) % n;
    const p = state.photos[plb.idx];
    state.activePhoto = p.id;
    plb.open = true; plb.scale = 1; plb.tx = 0; plb.ty = 0; plb.rot = 0; plb.clean = false;
    $("photo-modal").classList.remove("hidden", "clean-ui");
    $("plb-counter").textContent = `${plb.idx + 1} / ${n}`;
    $("btn-plb-prev").classList.toggle("hidden", n <= 1);
    $("btn-plb-next").classList.toggle("hidden", n <= 1);
    $("btn-plb-rotate").classList.toggle("hidden", !!p.is_gif);
    $("photo-caption").value = p.caption || "";
    const img = $("photo-full");
    img.style.width = ""; img.style.height = "";
    img.onload = () => layoutLbImg();
    img.src = photoSrc(p.id, false);
    if (img.complete && img.naturalWidth) layoutLbImg();
    applyLbTransform();
  }
  function closeLightbox(wipeSrc = false) {
    clearTimeout(plb.tapTimer);
    plb.open = false; plb.idx = -1; plb.scale = 1; plb.tx = 0; plb.ty = 0; plb.rot = 0; plb.clean = false; plb.mode = "";
    state.activePhoto = null;
    $("photo-modal").classList.add("hidden");
    $("photo-modal").classList.remove("clean-ui");
    if (wipeSrc) $("photo-full").removeAttribute("src");
  }
  function renderPhotos() {
    $("photo-strip").innerHTML = state.photos.map((p, i) => `
      <button class="polaroid" data-photo-idx="${i}" data-photo="${esc(p.id)}">${p.is_gif ? `<span class="gif-badge">GIF</span>` : ""}<img src="${photoSrc(p.id, !p.is_gif)}" alt="" loading="lazy" />${esc(p.caption || (p.is_gif ? "GIF" : "Erinnerung"))}</button>`).join("");
  }

  // ================= Scrapbook Stufe 1 (identisch zum PC, Touch-optimiert) =================
  const SB_SVGS = {
    "svg:washi_pink": `<svg viewBox="0 0 120 36" xmlns="http://www.w3.org/2000/svg"><path d="M5 4 L114 3 L118 11 L113 19 L117 28 L112 33 L4 32 L8 23 L3 14 Z" fill="#f3b6be" fill-opacity="0.86"/><circle cx="24" cy="18" r="3" fill="#fff" opacity="0.7"/><circle cx="48" cy="13" r="2.5" fill="#fff" opacity="0.7"/><circle cx="72" cy="22" r="3" fill="#fff" opacity="0.7"/><circle cx="96" cy="15" r="2.6" fill="#fff" opacity="0.7"/></svg>`,
    "svg:washi_sage": `<svg viewBox="0 0 120 36" xmlns="http://www.w3.org/2000/svg"><path d="M4 5 L115 4 L112 14 L117 22 L113 32 L5 33 L9 24 L4 15 Z" fill="#b4cfb0" fill-opacity="0.88"/><path d="M18 18 Q26 10 34 18 T50 18 T66 18 T82 18 T98 18" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity="0.75"/></svg>`,
    "svg:washi_lav": `<svg viewBox="0 0 120 36" xmlns="http://www.w3.org/2000/svg"><path d="M5 4 L114 5 L118 14 L113 24 L116 32 L4 31 L8 21 L3 12 Z" fill="#c7b8e6" fill-opacity="0.88"/><path d="M14 12 L104 12 M14 24 L104 24" stroke="#fff" stroke-width="2" stroke-dasharray="6 6" opacity="0.75"/></svg>`,
    "svg:washi_grid": `<svg viewBox="0 0 120 36" xmlns="http://www.w3.org/2000/svg"><path d="M4 4 L115 4 L117 15 L112 24 L116 32 L5 32 L8 22 L3 13 Z" fill="#f2d5b3" fill-opacity="0.9"/><path d="M16 5 V31 M32 5 V31 M48 5 V31 M64 5 V31 M80 5 V31 M96 5 V31 M7 14 H113 M7 24 H113" stroke="#fff" stroke-width="1.4" opacity="0.7"/></svg>`,
    "svg:washi_stars": `<svg viewBox="0 0 120 36" xmlns="http://www.w3.org/2000/svg"><path d="M5 4 L114 4 L117 13 L113 22 L116 32 L4 32 L7 22 L3 13 Z" fill="#a9c5dc" fill-opacity="0.9"/><text x="20" y="24" font-size="14" fill="#fffdf0">★</text><text x="53" y="23" font-size="12" fill="#fffdf0">✦</text><text x="84" y="24" font-size="14" fill="#fffdf0">★</text></svg>`,
    "svg:tape_clear": `<svg viewBox="0 0 110 34" xmlns="http://www.w3.org/2000/svg"><path d="M4 5 L106 3 L104 30 L2 32 Z" fill="#fff9ef" fill-opacity="0.58" stroke="#d8cfc6" stroke-width="1.2"/></svg>`,
    "svg:heart_paper": `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><path d="M32 54 C14 41 8 31 8 21 C8 13 14 8 21 8 C26 8 30 11 32 15 C34 11 38 8 43 8 C50 8 56 13 56 21 C56 31 50 41 32 54 Z" fill="#ef9ca6" stroke="#fff" stroke-width="3.5"/></svg>`,
    "svg:star_sparkle": `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><path d="M32 6 L38 24 L56 30 L38 36 L32 56 L26 36 L8 30 L26 24 Z" fill="#f3cc73" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><circle cx="51" cy="14" r="3.5" fill="#f7dda0"/></svg>`,
    "svg:stamp_cozy": `<svg viewBox="0 0 72 82" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="64" height="74" rx="5" fill="#fffdf9" stroke="#d99199" stroke-width="3" stroke-dasharray="4 3"/><rect x="11" y="11" width="50" height="44" rx="3" fill="#f8e5e7"/><path d="M36 22 C31 22 28 26 28 30 C28 36 36 42 36 42 C36 42 44 36 44 30 C44 26 41 22 36 22 Z" fill="#d97c87"/><text x="36" y="69" text-anchor="middle" font-size="10" font-weight="700" fill="#7c5d56" font-family="sans-serif">COZY</text></svg>`,
    "svg:ribbon_bow": `<svg viewBox="0 0 80 56" xmlns="http://www.w3.org/2000/svg"><path d="M40 28 C26 12 10 12 10 26 C10 38 26 36 40 28 Z" fill="#f2a9b5" stroke="#fff" stroke-width="2.5"/><path d="M40 28 C54 12 70 12 70 26 C70 38 54 36 40 28 Z" fill="#f2a9b5" stroke="#fff" stroke-width="2.5"/><path d="M36 31 L26 50 L35 45 L40 33 L45 45 L54 50 L44 31 Z" fill="#e58f9d"/><circle cx="40" cy="28" r="6" fill="#d97989" stroke="#fff" stroke-width="2"/></svg>`,
    "svg:leaf_branch": `<svg viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg"><path d="M14 58 Q34 40 58 14" fill="none" stroke="#6c8c67" stroke-width="3" stroke-linecap="round"/><ellipse cx="29" cy="36" rx="10" ry="5.5" transform="rotate(-48 29 36)" fill="#9ec297"/><ellipse cx="44" cy="24" rx="9" ry="5" transform="rotate(-45 44 24)" fill="#8ab382"/><ellipse cx="40" cy="40" rx="10" ry="5.5" transform="rotate(15 40 40)" fill="#b2d1ab"/><ellipse cx="24" cy="50" rx="8" ry="4.5" transform="rotate(12 24 50)" fill="#9ec297"/></svg>`,
    "svg:cloud_cute": `<svg viewBox="0 0 88 58" xmlns="http://www.w3.org/2000/svg"><path d="M22 46 H66 C74 46 80 40 80 33 C80 26 75 21 68 20 C66 11 58 6 48 6 C39 6 31 11 28 19 C26 18 24 18 22 18 C14 18 8 24 8 32 C8 40 14 46 22 46 Z" fill="#fffdf9" stroke="#c8d9e6" stroke-width="3"/><circle cx="36" cy="31" r="2.3" fill="#5b4d48"/><circle cx="52" cy="31" r="2.3" fill="#5b4d48"/><path d="M40 35 Q44 39 48 35" fill="none" stroke="#5b4d48" stroke-width="2" stroke-linecap="round"/><ellipse cx="30" cy="34" rx="3.2" ry="1.8" fill="#f3b6be"/><ellipse cx="58" cy="34" rx="3.2" ry="1.8" fill="#f3b6be"/></svg>`,
  };
  const SB_CATEGORIES = [
    { id: "deko", label: "Washi", items: Object.keys(SB_SVGS) },
    { id: "cozy", label: "Cozy", items: ["☕", "🍵", "🥐", "🍰", "📖", "🕯️", "🪴", "🧸", "🎧", "📷", "💌", "🎀", "🌙", "⭐", "☁️", "🌈"] },
    { id: "natur", label: "Natur", items: ["🌸", "🌷", "🌻", "🍀", "🍂", "🌿", "🦋", "🐾", "🐱", "🐶", "🦊", "🐝", "🍓", "🍒", "🍑", "🫧"] },
    { id: "vibes", label: "Vibes", items: ["💛", "💖", "✨", "🎉", "🏆", "🔥", "💭", "💡", "📌", "🎵", "✈️", "🏖️", "⛰️", "🎂", "🎁", "🫶"] },
  ];
  Object.assign(SB_SVGS,window.cozyStickers);
  const SB_BACKGROUNDS = [
    { id: "default", label: "Standard", preview: "var(--bg-card)" },
    { id: "cream", label: "Creme", preview: "#fbf5ea" },
    { id: "blush", label: "Rosa", preview: "#fceef1" },
    { id: "sage", label: "Salbei", preview: "#edf4ea" },
    { id: "lavender", label: "Lavendel", preview: "#f2eefb" },
    { id: "sky", label: "Himmel", preview: "#eaf4fc" },
    { id: "peach", label: "Pfirsich", preview: "#fdf0e4" },
    { id: "butter", label: "Sonne", preview: "#fdf9e2" },
    { id: "sunset", label: "Abendrot", preview: "linear-gradient(145deg,#fde3df,#fdebd3 55%,#f2e3fb)" },
    { id: "aurora", label: "Pastell", preview: "linear-gradient(145deg,#e4f4ec,#e8effc 52%,#f3e7fb)" },
    { id: "night", label: "Nacht", preview: "linear-gradient(155deg,#211c33,#31274a)" },
    { id: "forest", label: "Wald", preview: "linear-gradient(155deg,#1d2b24,#2b3f34)" },
  ];
  const SB_PATTERNS = [
    { id: "none", label: "Blanko" }, { id: "dots", label: "Punkte" },
    { id: "lined", label: "Liniert" }, { id: "grid", label: "Kariert" }, { id: "stars", label: "Sterne" },
  ];
  const SB_DRAW_COLORS = [
    "#4a3a33", "#2b2b33", "#d97c87", "#e8a87c", "#e6c25e", "#7ea876",
    "#6da4c9", "#9b87c9", "#c97cb4", "#ffffff", "#f3b6be", "#b8d4b0",
  ];
  const SB_PIN_SVG = `<svg class="sb-note-pin" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="22.5" cy="33.5" rx="9.5" ry="3.2" transform="rotate(-14 22.5 33.5)" fill="rgba(45,28,18,0.22)"/><circle cx="17.5" cy="34.2" r="1.5" fill="rgba(55,38,26,0.58)"/><line x1="17.6" y1="34.0" x2="19.8" y2="25.6" stroke="#687078" stroke-width="2.3" stroke-linecap="round"/><line x1="18.1" y1="32.2" x2="19.6" y2="26.4" stroke="#e2e8f0" stroke-width="0.95" stroke-linecap="round"/><g transform="rotate(14 20 22)"><ellipse cx="20" cy="24.6" rx="7.4" ry="3.1" fill="#9c2631"/><ellipse cx="20" cy="23.4" rx="7.4" ry="2.9" fill="#d9414e"/><path d="M15.7 22.6 C17.0 18.6 17.2 15.2 16.0 12.1 L24.0 12.1 C22.8 15.2 23.0 18.6 24.3 22.6 Z" fill="#c73542"/><path d="M17.3 21.8 C18.1 18.4 18.2 15.4 17.5 12.8 L19.4 12.8 C19.8 15.4 19.7 18.4 19.0 21.8 Z" fill="rgba(255,185,190,0.48)"/><ellipse cx="20" cy="11.4" rx="8.8" ry="3.9" fill="#b32c38"/><ellipse cx="20" cy="9.9" rx="8.6" ry="3.7" fill="#ed5260"/><ellipse cx="17.3" cy="8.9" rx="3.5" ry="1.4" fill="rgba(255,255,255,0.54)"/></g></svg>`;
  const SB_TAPE_SVG = `<svg class="sb-note-tape" viewBox="0 0 120 34" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="4,2 116,2 119,6 115,10 119,14 115,18 119,22 115,26 119,30 115,32 4,32 1,29 5,25 1,21 5,17 1,13 5,9 1,5" fill="rgba(255,250,235,0.74)" stroke="rgba(195,180,152,0.48)" stroke-width="1"/><path d="M10,5 L110,5 M8,29 L112,29" stroke="rgba(255,255,255,0.56)" stroke-width="1"/><polygon points="22,3 54,3 38,31 12,31" fill="rgba(255,255,255,0.28)"/></svg>`;
  // Lösung 2: Einheitliches 420px-Notizbuch-Blatt (x, y, Größe, Schrift & Striche skalieren exakt 1:1 mit pageW!)
  const SB_CANON = 420;
  function syncAnSheetScale(page) {
    if (!page || !page.clientWidth) return 340;
    const pw = page.clientWidth;
    const s = Math.max(0.55, Math.min(1.0, pw / SB_CANON));
    const sStr = s.toFixed(4);
    if (page.dataset.sbScale !== sStr) {
      page.dataset.sbScale = sStr;
      page.style.setProperty("--sb-s", sStr);
      autoGrow();
    }
    return pw;
  }
  const sb = {
    open: false, tab: "stickers", cat: "deko", selId: "", touch: null, emptyTap: null,
    noteNewColor: "butter", noteNewPin: "pin",
    drawTool: "pen", drawLayer: "over", drawColor: "#4a3a33", drawWidth: 1.3,
    drawing: null, erasing: false, undoStack: [], redoStack: [], gifPaused: false,
    pendingRemoteSync: false,
  };
  function calcNoteFontPx(pxW, text) {
    const base = Math.max(8, Math.min(22, pxW * 0.118));
    const s = String(text || "");
    const lines = s.split("\n").length;
    const eff = s.length + (lines - 1) * 16;
    const factor = eff <= 24 ? 1.0 : (eff <= 48 ? 0.88 : (eff <= 80 ? 0.76 : (eff <= 120 ? 0.66 : 0.58)));
    return Math.max(7.5, Math.min(22, Math.round(base * factor * 10) / 10));
  }
  function isDarkBg(bg, color) {
    if (bg === "night" || bg === "forest") return true;
    if (bg === "custom" && typeof color === "string" && /^#[0-9a-fA-F]{6}$/.test(color)) {
      const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
      return (0.299 * r + 0.587 * g + 0.114 * b) < 130;
    }
    return false;
  }
  function ensureSb(e) {
    if (!e) return { bg: "default", color: "", pattern: "none", draw_layer: "over", items: [], strokes: [] };
    if (!e.scrapbook || typeof e.scrapbook !== "object") e.scrapbook = { bg: "default", color: "", pattern: "none", draw_layer: "over", items: [], strokes: [] };
    if (!e.scrapbook.bg) e.scrapbook.bg = "default";
    if (typeof e.scrapbook.color !== "string") e.scrapbook.color = "";
    if (!e.scrapbook.pattern) e.scrapbook.pattern = "none";
    if (e.scrapbook.draw_layer !== "under") e.scrapbook.draw_layer = "over";
    if (!Array.isArray(e.scrapbook.items)) e.scrapbook.items = [];
    if (!Array.isArray(e.scrapbook.strokes)) e.scrapbook.strokes = [];
    return e.scrapbook;
  }
  const hasSbContent = (d) => !!(d && ((d.items && d.items.length) || (d.strokes && d.strokes.length) || (d.bg && d.bg !== "default") || (d.pattern && d.pattern !== "none") || d.color));
  const sbBounds = (t) => (t === "photo" ? [18, 95] : (t === "note" ? [20, 80] : [5, 48]));
  const newSbId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const nextSbZ = (d) => Math.min(999, d.items.reduce((m, x) => Math.max(m, Number(x.z) || 1), 0) + 1);
  function sbDefaultDropY() {
    const p = $("sb-page");
    const pw = (p && p.clientWidth) || 340;
    const ph = (p && p.clientHeight) || 320;
    return Math.round(Math.min(46, Math.max(22, ((ph / pw) * 100) * 0.36)) * 10) / 10;
  }
  function sbStrokePathPx(pts, pw) {
    if (!pts || pts.length < 2) return "";
    const sc = (v) => (v / 100) * pw;
    const p0x = sc(pts[0][0]), p0y = sc(pts[0][1]);
    if (pts.length === 2) return `M${p0x.toFixed(1)} ${p0y.toFixed(1)} L${sc(pts[1][0]).toFixed(1)} ${sc(pts[1][1]).toFixed(1)}`;
    let d = `M${p0x.toFixed(1)} ${p0y.toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const cx = sc(pts[i][0]), cy = sc(pts[i][1]);
      const mx = (cx + sc(pts[i + 1][0])) / 2, my = (cy + sc(pts[i + 1][1])) / 2;
      d += ` Q${cx.toFixed(1)} ${cy.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    return d + ` L${sc(last[0]).toFixed(1)} ${sc(last[1]).toFixed(1)}`;
  }
  function ptSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function pushSbUndo(strokes) {
    sb.undoStack.push(JSON.parse(JSON.stringify(strokes || [])));
    if (sb.undoStack.length > 30) sb.undoStack.shift();
    sb.redoStack = [];
    syncSbDrawUi();
  }
  function wipeScrapbook() {
    sb.selId = ""; sb.open = false; sb.touch = null; sb.emptyTap = null; sb.drawing = null; sb.erasing = false;
    sb.pendingRemoteSync = false; sb.undoStack = []; sb.redoStack = [];
    ["sb-layer-under", "sb-layer-over", "sb-draw-under-svg", "sb-draw-over-svg"].forEach((id) => { if ($(id)) $(id).innerHTML = ""; });
    const page = $("sb-page");
    if (page) { page.className = "sb-page sb-sheet sb-bg-default sb-pat-none"; page.style.background = ""; }
    $("scrapbook-box").classList.add("hidden");
    $("btn-toggle-sb").classList.remove("sb-open");
    $("sb-btn-count").classList.add("hidden");
    $("sb-sel-bar").classList.add("hidden");
    $("sb-draw-hit").classList.add("hidden");
    $("sb-note-new-text").value = "";
    $("sb-note-edit-inp").value = "";
  }
  function syncSbDrawUi() {
    document.querySelectorAll("[data-sb-dtool]").forEach((b) => b.classList.toggle("active", b.dataset.sbDtool === sb.drawTool));
    document.querySelectorAll("[data-sb-dwidth]").forEach((b) => b.classList.toggle("active", Math.abs(Number(b.dataset.sbDwidth) - sb.drawWidth) < 0.05));
    document.querySelectorAll("[data-sb-dlayer]").forEach((b) => b.classList.toggle("active", b.dataset.sbDlayer === sb.drawLayer));
    document.querySelectorAll("#sb-draw-colors .sb-dcol").forEach((b) => b.classList.toggle("active", b.dataset.sbDcol.toLowerCase() === sb.drawColor.toLowerCase()));
    $("sb-draw-hit").classList.toggle("hidden", !(sb.open && sb.tab === "draw"));
    $("btn-sb-undo").disabled = sb.undoStack.length === 0;
    $("btn-sb-redo").disabled = sb.redoStack.length === 0;
  }
  function renderSbPalettes() {
    $("sb-cat-row").innerHTML = SB_CATEGORIES.map((c) => `<button class="sb-cat-btn ${c.id === sb.cat ? "active" : ""}" data-sb-cat="${c.id}">${c.label}</button>`).join("");
    const curCat = SB_CATEGORIES.find((c) => c.id === sb.cat) || SB_CATEGORIES[0];
    $("sb-sticker-grid").innerHTML = curCat.items.map((k) => `<button class="sb-st-pick" data-sb-add="${esc(k)}">${SB_SVGS[k] || esc(k)}</button>`).join("");
    $("sb-photo-picker").innerHTML = state.photos.length
      ? state.photos.map((p) => `<button class="sb-ph-pick" data-sb-add-photo="${esc(p.id)}">${p.is_gif ? `<span class="gif-badge">GIF</span>` : ""}<img src="${photoSrc(p.id, true)}" alt="" loading="lazy" /><span>${esc(p.caption || (p.is_gif ? "GIF" : "Foto"))}</span></button>`).join("")
      : `<div class="muted" style="grid-column:1/-1;padding:6px 2px;">Noch keine Fotos an diesem Tag – lade unten eines hoch.</div>`;
    $("sb-draw-colors").innerHTML = SB_DRAW_COLORS.map((hex) => `<button class="sb-dcol ${sb.drawColor.toLowerCase() === hex.toLowerCase() ? "active" : ""}" data-sb-dcol="${hex}" style="background:${hex}"></button>`).join("");
    const d = state.entry ? ensureSb(state.entry) : { bg: "default", pattern: "none", color: "" };
    $("sb-bg-grid").innerHTML = SB_BACKGROUNDS.map((b) => `<button class="sb-bg-swatch ${d.bg === b.id ? "active" : ""}" data-sb-bg="${b.id}" style="background:${b.preview}" title="${b.label}"></button>`).join("");
    $("sb-pat-row").innerHTML = SB_PATTERNS.map((p) => `<button class="sb-pat-btn ${d.pattern === p.id ? "active" : ""}" data-sb-pat="${p.id}">${p.label}</button>`).join("");
    if (d.bg === "custom" && d.color) $("sb-color-picker").value = d.color;
    syncSbDrawUi();
  }
  function renderSbDrawSvg() {
    if (!state.entry) return;
    const d = ensureSb(state.entry);
    const page = $("sb-page"), svgUnder = $("sb-draw-under-svg"), svgOver = $("sb-draw-over-svg");
    if (!page || !svgUnder || !svgOver) return;
    const pw = page.clientWidth || 340, ph = page.clientHeight || 300;
    const vb = `0 0 ${pw.toFixed(0)} ${ph.toFixed(0)}`;
    svgUnder.setAttribute("viewBox", vb);
    svgOver.setAttribute("viewBox", vb);
    svgUnder.setAttribute("class", "sb-draw-svg sb-draw-under");
    svgOver.setAttribute("class", "sb-draw-svg sb-draw-over");
    const list = sb.drawing ? d.strokes.concat([sb.drawing]) : d.strokes;
    const uParts = [], oParts = [];
    for (const s of list) {
      const path = sbStrokePathPx(s.pts, pw);
      if (!path) continue;
      const m = s.tool === "marker";
      const sw = (Number(s.width) || 1.2) * (m ? 2.4 : 1.0) * (pw / 100);
      const el = `<path d="${path}" fill="none" stroke="${esc(s.color)}" stroke-width="${sw.toFixed(2)}" stroke-opacity="${m ? "0.38" : "1"}" stroke-linecap="round" stroke-linejoin="round" />`;
      const layer = s.layer || (m ? "under" : "over");
      if (layer === "under") uParts.push(el); else oParts.push(el);
    }
    svgUnder.innerHTML = uParts.join("");
    svgOver.innerHTML = oParts.join("");
  }
  function renderSbSelBar() {
    editor.queueMeasure();
    const it = sb.open && state.entry && sb.selId ? ensureSb(state.entry).items.find((x) => x.id === sb.selId) : null;
    $("sb-sel-bar").classList.toggle("hidden", !it || sb.tab === "draw");
    if (!it) return;
    const lbtn = $("btn-sb-layer");
    if (lbtn) {
      const isUnder = it.layer === "under";
      lbtn.textContent = isUnder ? "Hinter Text" : "Vor Text";
      lbtn.classList.toggle("is-under", isUnder);
    }
    $("sb-photo-tools").classList.toggle("hidden", it.type !== "photo");
    $("sb-note-tools").classList.toggle("hidden", it.type !== "note");
    if (it.type === "photo") {
      document.querySelectorAll("#sb-photo-tools [data-sb-frame]").forEach((b) => b.classList.toggle("active", b.dataset.sbFrame === (it.frame || "polaroid")));
    }
    if (it.type === "note") {
      const inp = $("sb-note-edit-inp");
      if (document.activeElement !== inp) inp.value = it.text || "";
      document.querySelectorAll("#sb-note-tools [data-sb-ncol]").forEach((b) => b.classList.toggle("active", b.dataset.sbNcol === (it.color || "butter")));
      document.querySelectorAll("#sb-note-tools [data-sb-npin]").forEach((b) => b.classList.toggle("active", b.dataset.sbNpin === (it.pin || "pin")));
    }
  }
  function sbSelectDomInPlace(newId) {
    sb.selId = newId || "";
    const page = $("sb-page");
    if (page) {
      page.querySelectorAll(".sb-item.selected").forEach((el) => {
        if (el.dataset.sbId !== sb.selId) el.classList.remove("selected");
      });
      if (sb.selId) {
        const cur = page.querySelector(`[data-sb-id="${sb.selId}"]`);
        if (cur) cur.classList.add("selected");
      }
      const lockTouch = !!(sb.open && (sb.selId || sb.tab === "draw"));
      page.classList.toggle("sb-touch-lock", lockTouch);
    }
    renderSbSelBar();
  }
  function sbApplyLiveTransform(el, it, pageW) {
    if (!el || !it) return;
    const pw = pageW || 340;
    const pxW = Math.max(20, (pw * (Number(it.size) || 14)) / 100);
    const xClamped = Math.max(2, Math.min(98, Number(it.x) || 50));
    const leftPx = (xClamped / 100) * pw;
    const topPx = (Number(it.y) / 100) * pw;
    el.style.left = leftPx.toFixed(1) + "px";
    el.style.top = topPx.toFixed(1) + "px";
    el.style.transform = `translate(-50%,-50%) rotate(${it.rot || 0}deg)`;
    if (it.type === "note") {
      const box = el.querySelector(".sb-item-note");
      if (box) {
        box.style.width = pxW.toFixed(1) + "px";
        box.style.fontSize = calcNoteFontPx(pxW, it.text) + "px";
      }
    } else if (it.type === "photo") {
      const box = el.querySelector(".sb-item-photo");
      if (box) box.style.width = pxW.toFixed(1) + "px";
    } else {
      const svgBox = el.querySelector(".sb-item-svg");
      if (svgBox) svgBox.style.width = pxW.toFixed(1) + "px";
      const em = el.querySelector(".sb-item-emoji");
      if (em) em.style.fontSize = (pxW * 0.88).toFixed(1) + "px";
    }
  }
  function renderSbPage() {
    if (!state.entry) return;
    const d = ensureSb(state.entry);
    const page = $("sb-page"), layerUnder = $("sb-layer-under"), layerOver = $("sb-layer-over");
    if (!page || !layerUnder || !layerOver) return;
    const lockTouch = !!(sb.open && (sb.selId || sb.tab === "draw"));
    const dark = isDarkBg(d.bg, d.color);
    editor.layout();
    page.className = `sb-page sb-sheet sb-bg-${d.bg || "default"} sb-pat-${d.pattern || "none"}${dark ? " sb-dark-sheet" : ""}${sb.open ? " sb-editing" : ""}${lockTouch ? " sb-touch-lock" : ""}`;
    page.style.background = (d.bg === "custom" && d.color) ? d.color : "";
    renderSbSelBar();
    renderSbDrawSvg();
    const phMap = {};
    state.photos.forEach((p) => { phMap[p.id] = p; });
    const hasGifOnPage = d.items.some((x) => x.type === "photo" && phMap[x.photo_id] && phMap[x.photo_id].is_gif);
    $("btn-sb-gif-pause").classList.toggle("hidden", !hasGifOnPage);
    $("btn-sb-gif-pause").textContent = sb.gifPaused ? "▶ GIFs" : "⏸ GIFs";
    const pageW = syncAnSheetScale(page);
    const sorted = [...d.items].sort((a, b) => (a.z || 1) - (b.z || 1));
    const uHtml = [], oHtml = [];
    for (const it of sorted) {
      const sel = sb.open && it.id === sb.selId && sb.tab !== "draw";
      const pxW = Math.max(20, (pageW * (Number(it.size) || 14)) / 100);
      const xClamped = Math.max(2, Math.min(98, Number(it.x) || 50));
      const leftPx = (xClamped / 100) * pageW;
      const topPx = (editor.y(it) / 100) * pageW;
      let inner = "";
      if (it.type === "photo") {
        const ph = phMap[it.photo_id];
        if (!ph) continue;
        const fr = it.frame || "polaroid";
        const cap = fr === "polaroid" && ph.caption ? `<span class="sb-frame-cap">${esc(ph.caption)}</span>` : "";
        const useThumb = ph.is_gif ? sb.gifPaused : true;
        inner = `<div class="sb-item-photo sb-frame-${esc(fr)}" style="width:${pxW.toFixed(1)}px"><img src="${photoSrc(ph.id, useThumb)}" alt="" />${cap}</div>`;
      } else if (it.type === "note") {
        const pinKind = it.pin || "pin";
        const pinEl = pinKind === "pin" ? SB_PIN_SVG : (pinKind === "tape" ? SB_TAPE_SVG : "");
        const fs = calcNoteFontPx(pxW, it.text || "");
        inner = `<div class="sb-item-note sb-nc-${esc(it.color || "butter")}" style="width:${pxW.toFixed(1)}px;font-size:${fs}px">${pinEl}<span class="sb-item-note-txt">${esc(it.text || "")}</span></div>`;
      } else {
        inner = SB_SVGS[it.sticker]
          ? `<div class="sb-item-svg" style="width:${pxW.toFixed(1)}px">${SB_SVGS[it.sticker]}</div>`
          : `<span class="sb-item-emoji" style="font-size:${(pxW * 0.88).toFixed(1)}px">${esc(it.sticker)}</span>`;
      }
      const html = `<div class="sb-item ${sel ? "selected" : ""}" data-sb-id="${esc(it.id)}" style="left:${leftPx.toFixed(1)}px;top:${topPx.toFixed(1)}px;z-index:${it.z || 1};transform:translate(-50%,-50%) rotate(${it.rot || 0}deg)">${inner}</div>`;
      if (it.layer === "under") uHtml.push(html); else oHtml.push(html);
    }
    layerUnder.innerHTML = uHtml.join("");
    layerOver.innerHTML = oHtml.join("");
  }
  function renderScrapbook() {
    if (!state.entry) { wipeScrapbook(); return; }
    const d = ensureSb(state.entry), total = d.items.length + d.strokes.length;
    $("sb-btn-count").textContent = String(total);
    $("sb-btn-count").classList.toggle("hidden", total === 0);
    const parts = [];
    if (d.items.length) parts.push(d.items.length === 1 ? "1 Element" : `${d.items.length} Elemente`);
    if (d.strokes.length) parts.push(d.strokes.length === 1 ? "1 Strich" : `${d.strokes.length} Striche`);
    $("sb-count-pill").textContent = parts.length ? parts.join(" · ") : "Leer";
    $("scrapbook-box").classList.toggle("hidden", !sb.open);
    $("btn-toggle-sb").classList.toggle("sb-open", sb.open);
    if (sb.selId && !d.items.some((x) => x.id === sb.selId)) sb.selId = "";
    renderSbPalettes();
    renderSbPage();
  }
  function addSbSticker(key) {
    if (!state.entry) return;
    const d = ensureSb(state.entry);
    if (d.items.length >= 120) return toast("Maximal 120 Elemente pro Seite");
    const tape = key.startsWith("svg:washi_") || key === "svg:tape_clear";
    const it = { id: newSbId("sb_"), type: "sticker", sticker: key, layer: "over", x: Math.round((70 + (Math.random() - 0.5) * 24) * 10) / 10, y: sbDefaultDropY(), size: tape ? 26 : 13, rot: Math.round((Math.random() - 0.5) * 14), z: nextSbZ(d) };
    d.items.push(it);
    sb.selId = it.id; sb.open = true;
    renderScrapbook(); markDirty(false);
  }
  function addSbPhoto(photoId) {
    if (!state.entry || !photoId) return;
    const d = ensureSb(state.entry);
    if (d.items.length >= 120) return toast("Maximal 120 Elemente pro Seite");
    const it = { id: newSbId("sbp_"), type: "photo", photo_id: photoId, frame: "polaroid", layer: "over", x: Math.round((64 + (Math.random() - 0.5) * 18) * 10) / 10, y: sbDefaultDropY(), size: 42, rot: Math.round((Math.random() - 0.5) * 10), z: nextSbZ(d) };
    d.items.push(it);
    sb.selId = it.id; sb.open = true;
    renderScrapbook(); markDirty(false);
  }
  function addSbNote(text, color, pin) {
    if (!state.entry) return;
    const clean = (text || "").trim().slice(0, 180);
    if (!clean) return toast("Bitte einen kurzen Text eingeben");
    const d = ensureSb(state.entry);
    if (d.items.length >= 120) return toast("Maximal 120 Elemente pro Seite");
    const it = { id: newSbId("sbn_"), type: "note", text: clean, color: color || sb.noteNewColor || "butter", pin: pin || sb.noteNewPin || "pin", layer: "over", x: Math.round((66 + (Math.random() - 0.5) * 18) * 10) / 10, y: sbDefaultDropY(), size: 34, rot: Math.round((Math.random() - 0.5) * 8), z: nextSbZ(d) };
    d.items.push(it);
    sb.selId = it.id; sb.open = true;
    renderScrapbook(); markDirty(false);
  }
  function mutateSbSel(fn) {
    if (!state.entry || !sb.selId) return;
    const d = ensureSb(state.entry), it = d.items.find((x) => x.id === sb.selId);
    if (!it) return;
    fn(it, d);
    renderScrapbook(); markDirty(false);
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


  // ================= Jährliche Ereignisse & Handy-Kalender-Import (App 1.9) =================
  const EV_ICONS = { birthday: "🎂", anniversary: "❤️", holiday: "🌴", milestone: "⭐", event: "📅" };
  const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);

  async function loadEvents() {
    const r = await native("get_events");
    if (r && r.ok) state.events = r.events || [];
  }

  function eventsForDate(ds) {
    if (!ds || !state.events.length) return [];
    const yr = Number(ds.slice(0, 4)), mmdd = ds.slice(5);
    const out = [];
    for (const ev of state.events) {
      if (!ev || !ev.date) continue;
      if (ev.yearly) {
        const em = ev.date.slice(5);
        const exact = em === mmdd;
        const leap = em === "02-29" && !isLeapYear(yr) && mmdd === "02-28";
        if (exact || leap) {
          const sy = Number(ev.start_year) || 0;
          out.push({ ...ev, years: sy && yr >= sy ? (yr - sy) : 0, leapNote: leap });
        }
      } else {
        const end = ev.end_date && ev.end_date >= ev.date ? ev.end_date : ev.date;
        if (ds >= ev.date && ds <= end) out.push({ ...ev, years: 0, leapNote: false });
      }
    }
    return out;
  }

  function evTitle(ev) {
    const ico = EV_ICONS[ev.category] || "📅";
    let t = `${ico} ${ev.title}`;
    if (ev.years > 0) t += ev.category === "birthday" ? ` (${ev.years})` : (ev.category === "anniversary" ? ` (${ev.years}. Jahr)` : ` (${ev.years} J.)`);
    if (ev.leapNote) t += " · 29.02.";
    return t;
  }

  function upcomingEvs(fromIso, days = 14) {
    if (!fromIso || !state.events.length) return [];
    const found = [];
    for (let d = 1; d <= days; d++) {
      const target = addDays(fromIso, d);
      for (const ev of eventsForDate(target)) found.push({ ...ev, targetDate: target, inDays: d });
    }
    return found;
  }

  function renderDayEvents() {
    const banner = $("events-banner"), upBox = $("upcoming-events");
    const todayEvs = eventsForDate(state.date);
    if (!todayEvs.length) {
      banner.classList.add("hidden"); banner.innerHTML = "";
    } else {
      banner.classList.remove("hidden");
      banner.innerHTML = todayEvs.map((ev, i) => `
        <div class="ev-banner-row">
          <div><b>${esc(evTitle(ev))}</b>${ev.yearly ? `<span class="ev-badge">Jedes Jahr</span>` : ""}</div>
          <button class="pill" data-ev-ins="${i}">+ Ins Tagebuch</button>
        </div>`).join("");
    }
    const up = state.date === state.today ? upcomingEvs(state.today, 14) : [];
    if (!up.length) {
      upBox.classList.add("hidden"); upBox.innerHTML = "";
    } else {
      upBox.classList.remove("hidden");
      upBox.innerHTML = `<span>🗓️ Bald:</span>` + up.slice(0, 5).map((ev) => `
        <button class="upcoming-chip" data-open="${ev.targetDate}">${ev.inDays === 1 ? "Morgen" : `in ${ev.inDays} T.`}: ${esc(evTitle(ev))}</button>
      `).join("");
    }
  }

  function renderEventsCard() {
    const listEl = $("events-list"), upBox = $("events-upcoming-box");
    const soon = eventsForDate(state.today).map((e) => ({ ...e, inDays: 0 })).concat(upcomingEvs(state.today, 14));
    if (soon.length) {
      upBox.classList.remove("hidden");
      upBox.innerHTML = `<b>🔔 Nächste 14 Tage:</b> ` + soon.slice(0, 6).map((e) =>
        `${e.inDays === 0 ? "Heute" : (e.inDays === 1 ? "Morgen" : `in ${e.inDays} T.`)}: ${esc(evTitle(e))}`
      ).join(" · ");
    } else {
      upBox.classList.add("hidden"); upBox.innerHTML = "";
    }
    if (!state.events.length) {
      listEl.innerHTML = `<p class="muted">Noch keine Ereignisse gespeichert.</p>`;
      return;
    }
    const sorted = [...state.events].sort((a, b) => {
      if (!!a.yearly !== !!b.yearly) return a.yearly ? -1 : 1;
      return (a.yearly ? a.date.slice(5) : a.date).localeCompare(b.yearly ? b.date.slice(5) : b.date);
    });
    listEl.innerHTML = sorted.map((ev) => {
      const ico = EV_ICONS[ev.category] || "📅";
      const dt = ev.yearly
        ? `Jedes Jahr ${ev.date.slice(8, 10)}.${ev.date.slice(5, 7)}.${ev.start_year ? ` (seit ${ev.start_year})` : ""}`
        : (ev.end_date && ev.end_date > ev.date ? `${short(ev.date)} – ${short(ev.end_date)}` : short(ev.date));
      const src = ev.calendar_name ? ` · ${esc(ev.calendar_name)}` : "";
      return `<div class="event-row">
        <div class="event-row-left"><span>${ico}</span><div><b>${esc(ev.title)}</b><div class="event-meta">${esc(dt)}${src}</div></div></div>
        <button class="del" data-ev-del="${esc(ev.id)}" aria-label="Entfernen">✕</button>
      </div>`;
    }).join("");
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
      const hasEv = eventsForDate(ds).length > 0;
      html += `<button class="cal-day ${ds === state.today ? "today" : ""} ${meta && meta.favorite ? "fav" : ""} ${hasEv ? "has-ev" : ""}" data-open="${ds}"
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
    renderEventsCard();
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
    if(state.syncTimer)return;
    state.syncTimer=setTimeout(()=>{state.syncTimer=null;runSync(false)},1200);
  }
  async function reloadOpenDayFromSync() {
    if (!state.unlocked || !state.entry) return;
    sb.pendingRemoteSync = false;
    setBusy(true);
    try {
      if(!(await saveAll())){sb.pendingRemoteSync=true;return}
      const date=state.date,nav=state.navSeq;
      {
        const rr = await native("get_entry", { date: state.date });
        if(rr?.entry?.etag===state.etag)return;
        if (rr && rr.ok && state.unlocked && nav===state.navSeq && date===state.date && !state.isDirty) {
          state.entry = rr.entry; state.etag = rr.entry.etag || ""; state.photos = rr.photos || [];
          { const now = Date.now(); state.photos.forEach((p) => { state.photoRev[p.id] = now; }); }
          fillEditor();
          toast("💻 Änderungen vom PC wurden übernommen");
        }
      }
    } finally {
      setBusy(false);
    }
  }
  async function runSync(manual) {
    if(!state.unlocked||!isPaired())return;
    if(state.syncing){state.syncAgain=true;return}
    if(!manual&&(sb.touch||sb.drawing||sb.erasing||state.loading||editor.view.composing)){scheduleSyncAfterSave();return}
    state.syncing = true;
    $("btn-sync").classList.add("spin");
    $("sync-icon").textContent = "⟳";
    try {
      if(!(await saveAll())) { $("sync-icon").textContent="⚠️"; if(manual)toast("Erst lokal speichern, dann abgleichen.");return; }
      const r = await native("sync");
      state.lastSyncAt = Date.now();
      if(!state.unlocked)return;
      if(Worlds.remote(state.settings,r?.design))applySettings();
      if(r?.changed_dates?.includes(state.date)||r?.merged)sb.pendingRemoteSync=true;
      if (r && r.ok) {
        $("sync-icon").textContent = r.skipped ? "⚠️" : "☁️";
        if (r.adopted) toast("✅ Tagebuch zum PC übertragen – dort jetzt mit deinem Passwort entsperren");
        else if(r.skipped){if(manual)toast("Einige Änderungen warten noch auf den Abgleich.")}
        else if (manual) toast(`✓ Abgeglichen (${(r.downloaded || 0) + (r.merged || 0)} neu, ${r.uploaded || 0} gesendet)`);
        const changed = r.changed_dates || [];
        if (changed.includes("__tasks__")) { await loadTasks(); refreshTasks(); }
        if (changed.includes("__events__")) { await loadEvents(); renderDayEvents(); if (state.view === "calendar") renderCalendar(); }
        if (manual) checkUpdate(true);
        if (changed.length||sb.pendingRemoteSync) {
          await loadIndex();
          if (state.view === "calendar") renderCalendar();
          if ((changed.includes(state.date)||sb.pendingRemoteSync) && state.entry) {
            if (sb.touch || sb.drawing || sb.erasing || state.loading || editor.view.composing) {
              sb.pendingRemoteSync = true;
            } else {
              await reloadOpenDayFromSync();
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
      if(state.syncAgain){state.syncAgain=false;scheduleSyncAfterSave()}
      $("btn-sync").classList.remove("spin");
    }
  }
  setInterval(() => { if (state.unlocked && !document.hidden) runSync(false); }, 8000);
  // Hintergrund-Abgleich hat etwas geändert, während die App offen ist
  window.__cozyBgChanged = () => { sb.pendingRemoteSync=true;if(state.unlocked&&!document.hidden)runSync(false); };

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
  // One check per opening. The hourly timer is relative to the last completed check.
  let updateJob=null,updateTimer=0;
  function cancelUpdate(){
    clearTimeout(updateTimer);
    clearTimeout(state.releaseDelay);
    updateJob=null;
    $("release-offer").hidden=true;
  }
  function scheduleUpdate(delay=450){
    clearTimeout(updateTimer);
    if(!state.unlocked||document.hidden||updateJob)return;
    updateTimer=setTimeout(()=>checkUpdate(false),delay);
  }
  async function checkUpdate(manual){
    if(!state.unlocked||document.hidden)return;
    if(!manual && state.settings.online_updates===false && !isPaired())return;
    if(updateJob){
      if(manual)updateJob.manual=true;
      return updateJob.promise;
    }
    clearTimeout(updateTimer);
    const job=updateJob={manual};
    try{
      job.promise=fetchUpdate(job);
      await job.promise;
    }finally{
      if(updateJob===job){updateJob=null;scheduleUpdate(3600000)}
    }
  }
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){clearTimeout(updateTimer);clearTimeout(state.releaseDelay)}
    else scheduleUpdate();
  });

  function offerRelease(r, manual){
    const box=$("release-offer"),ver=r.version_name;
    if(!state.unlocked||!ver||!r.available||!box.hidden)return;
    const s=state.settings||{};
    if(!manual&&(s.skip_version===ver||Number(s.remind_at)>Date.now()))return;
    if(!manual&&(document.hidden||state.isDirty||sb.drawing||sb.action||sb.touch||editor.view.hasFocus||document.querySelector(".modal-backdrop:not(.hidden),.modal:not(.hidden),#confirm-modal:not(.hidden)"))){
      clearTimeout(state.releaseDelay);
      state.releaseDelay=setTimeout(()=>offerRelease(r,false),2000);return;
    }
    $("release-info").textContent="Version "+ver+(r.source==="pc"?" liegt auf deinem PC bereit.":" ist auf GitHub verfügbar.")+"\n\n"+(r.notes||"").replace(/[#*]/g,"").slice(0,320);
    box.hidden=false;
    const defer=async skip=>{
      box.hidden=true;
      await saveSetting({skip_version:skip?ver:"",remind_at:skip?0:Date.now()+86400000});
    };
    $("release-skip").onclick=()=>defer(true);
    $("release-later").onclick=()=>defer(false);
    $("release-get").onclick=async()=>{
      box.hidden=true;
      if(!state.unlocked)return;
      $("btn-install-update").click();
    };
  }
  async function fetchUpdate(job) {
    const r = await native("check_update", {manual:job.manual});
    if(updateJob!==job || !state.unlocked || document.hidden)return;
    const manual=job.manual;
    if (!r || !r.ok) return;
    const info = $("online-update-info");
    if (info && manual) {
      info.textContent = r.available ? `Version ${r.version_name} ist verfügbar.`
        : state.settings.online_updates===false ? "Die GitHub-Prüfung ist ausgeschaltet."
        : r.online_error ? `⚠️ ${r.online_error}` : `✓ Du hast die neueste Version (${r.current}).`;
    }
    clearTimeout(state.releaseDelay);
    if(!manual && r.source==="github" && state.settings.online_updates===false)return;
    if(r.online_error && !r.available && state.update?.available)return;
    if(!r.available || r.version_name!==state.update?.version_name)$("release-offer").hidden=true;
    state.update = r;
    renderUpdate();
    if(r.available)offerRelease(r,manual);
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
  const TITLES = { today: "CozyDiary", tasks: "Aufgaben", calendar: "Kalender", search: "Suche", more: "Mehr" };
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
    document.querySelectorAll("[data-land]").forEach(b=>b.onclick=()=>saveSetting({scene:b.dataset.land}));
    $("scene-toggle").onclick=()=>Worlds.toggle()||saveSetting({scene:state.settings.scene==="nacht"?"abendrot":"nacht"});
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
    $("btn-rec-modal-ok").onclick = () => { $("rec-modal").classList.add("hidden"); $("modal-rec-key").textContent = ""; syncSensitiveScreen(); };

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

    document.addEventListener("click", async (e) => {
      const open = e.target.closest("[data-open]");
      if (open) { openDate(open.dataset.open).then(() => setView("today")); return; }
      const moodMore = e.target.closest("[data-mood-more]");
      if (moodMore && state.entry) {
        state.moodMoreOpen = !state.moodMoreOpen;
        renderMoods();
        return;
      }
      const mood = e.target.closest("[data-mood]");
      if (mood && state.entry && !mood.disabled) {
        const fromDrawer = !!mood.closest("#mood-more-drawer");
        state.entry.mood = state.entry.mood === mood.dataset.mood ? "" : mood.dataset.mood;
        if (fromDrawer) state.moodMoreOpen = false;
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
        const idx = ph.dataset.photoIdx !== undefined ? Number(ph.dataset.photoIdx) : state.photos.findIndex((x) => x.id === ph.dataset.photo);
        if (idx >= 0) showLbPhoto(idx);
        return;
      }
      const sbTab = e.target.closest("[data-sb-tab]");
      if (sbTab) {
        sb.tab = sbTab.dataset.sbTab;
        if (sb.tab === "draw") sb.selId = "";
        document.querySelectorAll(".sb-tab[data-sb-tab]").forEach((b) => b.classList.toggle("active", b.dataset.sbTab === sb.tab));
        ["stickers", "photos", "notes", "draw", "page"].forEach((t) => $(`sb-pane-${t}`).classList.toggle("hidden", t !== sb.tab));
        syncSbDrawUi();
        if (sb.open) renderSbPage();
        return;
      }
      const sbCat = e.target.closest("[data-sb-cat]");
      if (sbCat) { sb.cat = sbCat.dataset.sbCat; renderSbPalettes(); return; }
      const sbAdd = e.target.closest("[data-sb-add]");
      if (sbAdd) { addSbSticker(sbAdd.dataset.sbAdd); return; }
      const sbAddPh = e.target.closest("[data-sb-add-photo]");
      if (sbAddPh) { addSbPhoto(sbAddPh.dataset.sbAddPhoto); return; }
      const sbFr = e.target.closest("[data-sb-frame]");
      if (sbFr) { mutateSbSel((it) => { if (it.type === "photo") it.frame = sbFr.dataset.sbFrame; }); return; }
      const sbNcol = e.target.closest("[data-sb-ncol]");
      if (sbNcol) { mutateSbSel((it) => { if (it.type === "note") it.color = sbNcol.dataset.sbNcol; }); return; }
      const sbNpin = e.target.closest("[data-sb-npin]");
      if (sbNpin) { mutateSbSel((it) => { if (it.type === "note") it.pin = sbNpin.dataset.sbNpin; }); return; }
      const sbNewCol = e.target.closest("[data-sb-newcol]");
      if (sbNewCol) {
        sb.noteNewColor = sbNewCol.dataset.sbNewcol;
        document.querySelectorAll("#sb-note-new-colors [data-sb-newcol]").forEach((x) => x.classList.toggle("active", x === sbNewCol));
        return;
      }
      const sbNewPin = e.target.closest("[data-sb-newpin]");
      if (sbNewPin) {
        sb.noteNewPin = sbNewPin.dataset.sbNewpin;
        document.querySelectorAll("#sb-note-new-pins [data-sb-newpin]").forEach((x) => x.classList.toggle("active", x === sbNewPin));
        return;
      }
      const sbDtool = e.target.closest("[data-sb-dtool]");
      if (sbDtool) {
        sb.drawTool = sbDtool.dataset.sbDtool;
        if (sb.drawTool === "marker") sb.drawLayer = "under";
        else if (sb.drawTool === "pen") sb.drawLayer = "over";
        syncSbDrawUi(); return;
      }
      const sbDcol = e.target.closest("[data-sb-dcol]");
      if (sbDcol) {
        sb.drawColor = sbDcol.dataset.sbDcol;
        if (sb.drawTool === "eraser") sb.drawTool = "pen";
        $("sb-draw-custom-color").value = sb.drawColor;
        syncSbDrawUi(); return;
      }
      const sbDwidth = e.target.closest("[data-sb-dwidth]");
      if (sbDwidth) { sb.drawWidth = Number(sbDwidth.dataset.sbDwidth) || 1.3; syncSbDrawUi(); return; }
      const sbDlayer = e.target.closest("[data-sb-dlayer]");
      if (sbDlayer) { sb.drawLayer = sbDlayer.dataset.sbDlayer === "under" ? "under" : "over"; syncSbDrawUi(); return; }
      const sbBg = e.target.closest("[data-sb-bg]");
      if (sbBg && state.entry) { const d = ensureSb(state.entry); d.bg = sbBg.dataset.sbBg; d.color = ""; renderScrapbook(); markDirty(true); return; }
      const evIns = e.target.closest("[data-ev-ins]");
      if (evIns) {
        const list = eventsForDate(state.date);
        const ev = list[Number(evIns.dataset.evIns)];
        if (ev) {
          const b = $("entry-body");
          b.setRangeText((b.value ? "\n\n" : "")+`${evTitle(ev)}\n`, b.value.length, b.value.length,"end");
          autoGrow(); wordCount(); renderLayer(); markDirty();
          toast("🎉 Ins Tagebuch übernommen");
        }
        return;
      }
      const evDel = e.target.closest("[data-ev-del]");
      if (evDel) {
        const r = await native("delete_event", { id: evDel.dataset.evDel });
        if (r && r.ok) {
          state.events = r.events || [];
          renderEventsCard(); renderDayEvents(); renderCalendar();
          toast("Ereignis entfernt");
          scheduleSyncAfterSave();
        }
        return;
      }
      const sbPat = e.target.closest("[data-sb-pat]");
      if (sbPat && state.entry) { ensureSb(state.entry).pattern = sbPat.dataset.sbPat; renderScrapbook(); markDirty(true); return; }
      const sm = e.target.closest("[data-smood]");
      if (sm) { state.searchMood = sm.dataset.smood; renderSearchMoods(); runSearch(); return; }
      const th = e.target.closest("[data-theme-pick]");
      if (th) saveSetting({ theme: th.dataset.themePick,scene:"aus" });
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
      const p = nextRandomPrompt();
      if (p) $("prompt-text").textContent = p;
    };
    $("btn-next-prompt").onclick = nextPrompt;
    $("prompt-text").onclick = nextPrompt;
    $("btn-use-prompt").onclick = () => {
      const ta = $("entry-body");
      ta.setRangeText((ta.value ? "\n\n" : "")+"💭 " + $("prompt-text").textContent + "\n", ta.value.length, ta.value.length,"end");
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
      if(!(await saveAll()))return toast("Bitte erst den Eintrag sichern.");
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
        renderScrapbook();
        toast("📷 Foto verschlüsselt gespeichert");
        scheduleSyncAfterSave();
      } else if (!r.cancelled) toast("⚠️ " + (r.error || "Foto nicht möglich"));
    };
    // ---------- Scrapbook Stufe 1 Touch & Buttons ----------
    $("btn-toggle-sb").onclick = () => { if (!state.entry) return; sb.open = !sb.open; renderScrapbook(); };
    $("btn-sb-collapse").onclick = () => { sb.open = false; sb.selId = ""; renderScrapbook(); };
    $("btn-sb-gif-pause").onclick = () => { sb.gifPaused = !sb.gifPaused; renderSbPage(); };
    $("ev-form").onsubmit = async (e) => {
      e.preventDefault();
      const payload = {
        title: $("ev-title").value.trim(),
        date: $("ev-date").value,
        category: $("ev-cat").value,
        yearly: $("ev-yearly").checked,
        start_year: Number($("ev-start-year").value || 0),
      };
      if (!payload.title || !payload.date) return;
      const r = await native("add_event", { payload });
      if (!r || !r.ok) return toast("⚠️ " + ((r && r.error) || "Fehler"));
      state.events = r.events || [];
      $("ev-title").value = ""; $("ev-start-year").value = "";
      renderEventsCard(); renderDayEvents(); renderCalendar();
      toast("🎉 Ereignis gespeichert");
      scheduleSyncAfterSave();
    };
    $("btn-cal-import-open").onclick = async () => {
      const r = await native("list_device_calendars");
      if (!r || !r.ok) return toast("⚠️ " + ((r && r.error) || "Kalender nicht erreichbar"));
      const cals = r.calendars || [];
      if (!cals.length) return toast("Keine Kalender auf diesem Handy gefunden");
      $("cal-import-list").innerHTML = cals.map((c) => `
        <label class="cal-imp-row">
          <input type="checkbox" value="${c.id}" ${c.visible ? "checked" : ""} />
          <span class="cal-imp-dot" style="background:${esc(c.color || "#c4747e")}"></span>
          <div><b>${esc(c.name)}</b>${c.account ? `<div class="event-meta">${esc(c.account)}</div>` : ""}</div>
        </label>`).join("");
      $("cal-import-modal").classList.remove("hidden");
    };
    $("btn-cal-import-cancel").onclick = () => $("cal-import-modal").classList.add("hidden");
    $("btn-cal-import-go").onclick = async () => {
      const ids = Array.from(document.querySelectorAll("#cal-import-list input:checked")).map((i) => Number(i.value));
      if (!ids.length) return toast("Bitte mindestens einen Kalender wählen");
      const b = $("btn-cal-import-go");
      b.disabled = true; b.textContent = "⏳ Importiere …";
      const r = await native("import_device_calendars", { calendar_ids: ids });
      b.disabled = false; b.textContent = "Importieren";
      if (!r || !r.ok) return toast("⚠️ " + ((r && r.error) || "Import fehlgeschlagen"));
      state.events = r.events || [];
      $("cal-import-modal").classList.add("hidden");
      renderEventsCard(); renderDayEvents(); renderCalendar();
      toast(`📅 Importiert: ${r.added} neu, ${r.updated} aktualisiert`);
      scheduleSyncAfterSave();
    };
    $("sb-color-picker").addEventListener("input", (e) => {
      if (!state.entry) return;
      const d = ensureSb(state.entry); d.bg = "custom"; d.color = e.target.value;
      renderScrapbook(); markDirty();
    });
    $("btn-sb-upload-photo").onclick = () => $("btn-photo").click();
    $("btn-sb-add-note").onclick = () => {
      const ta = $("sb-note-new-text");
      if (!ta.value.trim()) return toast("Bitte einen kurzen Text eingeben");
      addSbNote(ta.value, sb.noteNewColor, sb.noteNewPin);
      ta.value = "";
    };
    $("btn-sb-layer").onclick = () => mutateSbSel((it) => { it.layer = it.layer === "under" ? "over" : "under"; });
    $("btn-sb-photo-view").onclick = () => {
      if (!state.entry || !sb.selId) return;
      const it = ensureSb(state.entry).items.find((x) => x.id === sb.selId);
      if (!it || it.type !== "photo") return;
      const idx = state.photos.findIndex((p) => p.id === it.photo_id);
      if (idx >= 0) showLbPhoto(idx);
    };
    $("sb-note-edit-inp").addEventListener("input", (e) => {
      if (!state.entry || !sb.selId) return;
      const it = ensureSb(state.entry).items.find((x) => x.id === sb.selId);
      if (!it || it.type !== "note") return;
      it.text = e.target.value.slice(0, 180) || "Notiz";
      renderSbPage(); markDirty();
    });
    $("sb-draw-custom-color").addEventListener("input", (e) => {
      sb.drawColor = e.target.value;
      if (sb.drawTool === "eraser") sb.drawTool = "pen";
      syncSbDrawUi();
    });
    $("btn-sb-undo").onclick = () => {
      if (!state.entry || !sb.undoStack.length) return;
      const d = ensureSb(state.entry);
      sb.redoStack.push(JSON.parse(JSON.stringify(d.strokes)));
      d.strokes = sb.undoStack.pop();
      renderScrapbook(); markDirty(true);
    };
    $("btn-sb-redo").onclick = () => {
      if (!state.entry || !sb.redoStack.length) return;
      const d = ensureSb(state.entry);
      sb.undoStack.push(JSON.parse(JSON.stringify(d.strokes)));
      d.strokes = sb.redoStack.pop();
      renderScrapbook(); markDirty(true);
    };
    $("btn-sb-clear-draw").onclick = async () => {
      if (!state.entry) return;
      const d = ensureSb(state.entry);
      if (!d.strokes.length) return;
      if (!(await confirmBox("Zeichnung löschen?", "Alle gemalten Striche auf dieser Seite werden entfernt.", "Löschen", true))) return;
      pushSbUndo(d.strokes);
      d.strokes = [];
      renderScrapbook(); markDirty(true);
    };
    const sbDrawHit = $("sb-draw-hit");
    const sbTouchPct = (t) => {
      const r = $("sb-page").getBoundingClientRect();
      const maxY = Math.min(2000, Math.max(40, (r.height / r.width) * 100));
      return [
        Math.round(Math.max(0, Math.min(100, ((t.clientX - r.left) / r.width) * 100)) * 100) / 100,
        Math.round(Math.max(0, Math.min(maxY, ((t.clientY - r.top) / r.width) * 100)) * 100) / 100,
      ];
    };
    const sbEraseAtTouch = (t) => {
      if (!state.entry) return;
      const d = ensureSb(state.entry);
      const r = $("sb-page").getBoundingClientRect();
      const qx = t.clientX - r.left, qy = t.clientY - r.top;
      const idx = d.strokes.findIndex((s) => {
        const swPx = (Number(s.width) || 1.2) * (s.tool === "marker" ? 2.4 : 1.0) * (r.width / 100);
        const thr = Math.max(12, swPx * 0.65 + 9);
        for (let i = 1; i < s.pts.length; i++) {
          const ax = (s.pts[i - 1][0] / 100) * r.width, ay = (s.pts[i - 1][1] / 100) * r.width;
          const bx = (s.pts[i][0] / 100) * r.width, by = (s.pts[i][1] / 100) * r.width;
          if (ptSegDist(qx, qy, ax, ay, bx, by) <= thr) return true;
        }
        return false;
      });
      if (idx < 0) return;
      pushSbUndo(d.strokes);
      d.strokes.splice(idx, 1);
      renderScrapbook();
      markDirty(false);
    };
    sbDrawHit.addEventListener("touchstart", (e) => {
      if (!state.entry || !sb.open || sb.tab !== "draw" || e.touches.length !== 1) return;
      e.preventDefault();
      if (sb.drawTool === "eraser") { sb.erasing = true; sbEraseAtTouch(e.touches[0]); return; }
      const pt = sbTouchPct(e.touches[0]);
      const d = ensureSb(state.entry);
      if (d.strokes.length >= 250) return toast("Maximal 250 Striche pro Seite");
      sb.drawing = { id: newSbId("st_"), tool: sb.drawTool, layer: sb.drawLayer, color: sb.drawColor, width: sb.drawWidth, pts: [pt] };
      renderSbDrawSvg();
    }, { passive: false });
    sbDrawHit.addEventListener("touchmove", (e) => {
      if (!state.entry || !sb.open || sb.tab !== "draw" || e.touches.length !== 1) return;
      e.preventDefault();
      if (sb.erasing) { sbEraseAtTouch(e.touches[0]); return; }
      if (!sb.drawing) return;
      const r = $("sb-page").getBoundingClientRect();
      const pt = sbTouchPct(e.touches[0]);
      const last = sb.drawing.pts[sb.drawing.pts.length - 1];
      const distPx = Math.hypot(((pt[0] - last[0]) / 100) * r.width, ((pt[1] - last[1]) / 100) * r.width);
      if (distPx >= 3.2 && sb.drawing.pts.length < 180) {
        sb.drawing.pts.push(pt);
        renderSbDrawSvg();
      }
    }, { passive: false });
    const endDrawTouch = () => {
      if (sb.erasing) {
        sb.erasing = false;
        if (sb.pendingRemoteSync) reloadOpenDayFromSync();
        return;
      }
      if (!sb.drawing || !state.entry) return;
      const st = sb.drawing; sb.drawing = null;
      if (st.pts.length === 1) st.pts.push([Math.min(100, st.pts[0][0] + 0.3), st.pts[0][1]]);
      const d = ensureSb(state.entry);
      pushSbUndo(d.strokes);
      d.strokes.push(st);
      renderScrapbook();
      markDirty(false);
      if (sb.pendingRemoteSync) reloadOpenDayFromSync();
    };
    sbDrawHit.addEventListener("touchend", endDrawTouch);
    sbDrawHit.addEventListener("touchcancel", endDrawTouch);

    $("btn-sb-clear").onclick = async () => {
      if (!state.entry) return;
      const d = ensureSb(state.entry);
      if (!hasSbContent(d)) return;
      if ((d.items.length || d.strokes.length) && !(await confirmBox("Scrapbook-Seite leeren?", "Hintergrund, Muster, Sticker, Fotos, Notizen und Zeichnungen auf dieser Seite werden entfernt (deine Tagesfotos bleiben erhalten).", "Leeren", true))) return;
      state.entry.scrapbook = { layout:state.entry.scrapbook?.layout||"", bg: "default", color: "", pattern: "none", draw_layer: "over", items: [], strokes: [] };
      sb.selId = ""; sb.undoStack = []; sb.redoStack = []; renderScrapbook(); markDirty(true); toast("🧹 Seite zurückgesetzt");
    };
    $("btn-sb-smaller").onclick = () => mutateSbSel((it) => { const [mn] = sbBounds(it.type); it.size = Math.max(mn, Math.round((it.size - 3) * 10) / 10); });
    $("btn-sb-bigger").onclick = () => mutateSbSel((it) => { const [, mx] = sbBounds(it.type); it.size = Math.min(mx, Math.round((it.size + 3) * 10) / 10); });
    $("btn-sb-rot-l").onclick = () => mutateSbSel((it) => { it.rot = ((((it.rot || 0) - 15 + 180) % 360) + 360) % 360 - 180; });
    $("btn-sb-rot-r").onclick = () => mutateSbSel((it) => { it.rot = ((((it.rot || 0) + 15 + 180) % 360) + 360) % 360 - 180; });
    $("btn-sb-up").onclick = () => mutateSbSel((it, d) => { it.z = Math.min(999, d.items.reduce((m, x) => Math.max(m, Number(x.z) || 1), 1) + 1); });
    $("btn-sb-down").onclick = () => mutateSbSel((it, d) => {
      const s = [...d.items].sort((a, b) => (a.z || 1) - (b.z || 1));
      const idx = s.findIndex((x) => x.id === it.id);
      s.forEach((x, i) => { x.z = i + 1; });
      if (idx > 0) { const t = s[idx].z; s[idx].z = s[idx - 1].z; s[idx - 1].z = t; }
    });
    $("btn-sb-dup").onclick = () => mutateSbSel((it, d) => {
      if (d.items.length >= 120) return toast("Maximal 120 Sticker pro Seite");
      const maxZ = d.items.reduce((m, x) => Math.max(m, Number(x.z) || 1), 1);
      const cp = { ...it, id: "sb_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), x: Math.min(94, it.x + 5), y: Math.min(94, it.y + 5), z: maxZ + 1 };
      d.items.push(cp); sb.selId = cp.id;
    });
    $("btn-sb-del").onclick = () => {
      if (!state.entry || !sb.selId) return;
      const d = ensureSb(state.entry);
      d.items = d.items.filter((x) => x.id !== sb.selId);
      sb.selId = ""; renderScrapbook(); markDirty(true);
    };

    const sbPageEl = $("sb-page");
    const sbDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const sbAng = (t) => Math.atan2(t[1].clientY - t[0].clientY, t[1].clientX - t[0].clientX) * 180 / Math.PI;
    const sbMid = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];

    function findPinchTarget(e, d) {
      if (sb.selId) {
        const cur = d.items.find((x) => x.id === sb.selId);
        if (cur) return cur;
      }
      for (let i = 0; i < e.touches.length; i++) {
        const hit = document.elementFromPoint(e.touches[i].clientX, e.touches[i].clientY);
        const itemEl = hit && hit.closest ? hit.closest("[data-sb-id]") : null;
        if (itemEl) {
          const found = d.items.find((x) => x.id === itemEl.dataset.sbId);
          if (found) return found;
        }
      }
      return null;
    }

    // Butterweiches 1-Finger-Verschieben & 2-Finger-Skalieren/-Rotieren/-Schieben OHNE DOM-Neubau!
    sbPageEl.addEventListener("touchstart", (e) => {
      if (!state.entry || !sb.open || sb.tab === "draw") return;
      const d = ensureSb(state.entry);
      if (e.touches.length === 2) {
        const it = findPinchTarget(e, d);
        if (!it) return;
        e.preventDefault();
        sb.emptyTap = null;
        sbSelectDomInPlace(it.id);
        const liveEl = sbPageEl.querySelector(`[data-sb-id="${it.id}"]`);
        const rect = sbPageEl.getBoundingClientRect();
        const xClamped = Math.max(2, Math.min(98, Number(it.x) || 50));
        const [mx, my] = sbMid(e.touches);
        sb.touch = {
          mode: "pinch", id: it.id, el: liveEl, rect,
          origX: xClamped, origY: editor.y(it), origSize: it.size, origRot: it.rot || 0,
          startDist: Math.max(16, sbDist(e.touches)), startAng: sbAng(e.touches),
          startMidX: mx, startMidY: my, changed: false,
        };
        return;
      }
      if (e.touches.length === 1) {
        const t = e.touches[0];
        const itemEl = e.target.closest ? e.target.closest("[data-sb-id]") : null;
        if (!itemEl) {
          sb.touch = null;
          sb.emptyTap = { x: t.clientX, y: t.clientY, moved: false };
          return;
        }
        const id = itemEl.dataset.sbId;
        const it = d.items.find((x) => x.id === id);
        if (!it) return;
        e.preventDefault();
        sb.emptyTap = null;
        sbSelectDomInPlace(id);
        const rect = sbPageEl.getBoundingClientRect();
        const xClamped = Math.max(2, Math.min(98, Number(it.x) || 50));
        sb.touch = {
          mode: "move", id, el: itemEl, rect,
          startX: t.clientX, startY: t.clientY, origX: xClamped, origY: editor.y(it), changed: false,
        };
      }
    }, { passive: false });

    sbPageEl.addEventListener("touchmove", (e) => {
      if (sb.emptyTap && e.touches.length === 1) {
        if (Math.hypot(e.touches[0].clientX - sb.emptyTap.x, e.touches[0].clientY - sb.emptyTap.y) > 8) {
          sb.emptyTap.moved = true;
        }
      }
      if (!sb.touch || !state.entry) return;
      const d = ensureSb(state.entry);
      const it = d.items.find((x) => x.id === sb.touch.id);
      if (!it) return;
      const rect = sb.touch.rect;
      const maxY = Math.min(1980, Math.max(36, (rect.height / rect.width) * 100 - 2));
      if (sb.touch.mode === "move" && e.touches.length === 1) {
        e.preventDefault();
        const dx = ((e.touches[0].clientX - sb.touch.startX) / rect.width) * 100;
        const dy = ((e.touches[0].clientY - sb.touch.startY) / rect.width) * 100;
        if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) sb.touch.changed = true;
        it.x = Math.round(Math.max(3, Math.min(97, sb.touch.origX + dx)) * 10) / 10;
        it.y = Math.round(Math.max(2, Math.min(maxY, sb.touch.origY + dy)) * 10) / 10;
        editor.moving(it); sbApplyLiveTransform(sb.touch.el, it, sbPageEl.clientWidth);
      } else if (sb.touch.mode === "pinch" && e.touches.length >= 2) {
        e.preventDefault();
        const curDist = Math.max(12, sbDist(e.touches));
        const nextS = sb.touch.origSize * (curDist / sb.touch.startDist);
        const [mn, mx] = sbBounds(it.type);
        it.size = Math.round(Math.max(mn, Math.min(mx, nextS)) * 10) / 10;
        const dAng = (((sbAng(e.touches) - sb.touch.startAng) + 540) % 360) - 180;
        let deg = sb.touch.origRot + dAng;
        it.rot = Math.round((((deg + 180) % 360) + 360) % 360 - 180);
        const [midX, midY] = sbMid(e.touches);
        const mdx = ((midX - sb.touch.startMidX) / rect.width) * 100;
        const mdy = ((midY - sb.touch.startMidY) / rect.width) * 100;
        it.x = Math.round(Math.max(3, Math.min(97, sb.touch.origX + mdx)) * 10) / 10;
        it.y = Math.round(Math.max(2, Math.min(maxY, sb.touch.origY + mdy)) * 10) / 10;
        sb.touch.changed = true;
        editor.moving(it); sbApplyLiveTransform(sb.touch.el, it, sbPageEl.clientWidth);
      }
    }, { passive: false });

    const finishSbTouch = (e) => {
      if (sb.touch && sb.touch.mode === "pinch" && e.touches && e.touches.length === 1 && state.entry) {
        const it = ensureSb(state.entry).items.find((x) => x.id === sb.touch.id);
        if (it) {
          const t = e.touches[0];
          sb.touch = {
            mode: "move", id: it.id, el: sb.touch.el, rect: sb.touch.rect,
            startX: t.clientX, startY: t.clientY, origX: Math.max(2, Math.min(98, Number(it.x) || 50)), origY: editor.y(it), changed: sb.touch.changed,
          };
          return;
        }
      }
      if (!e.touches || e.touches.length === 0) {
        if (sb.emptyTap && !sb.emptyTap.moved && sb.selId) {
          sbSelectDomInPlace("");
        }
        sb.emptyTap = null;
        if (sb.touch) {
          const changed = sb.touch.changed;
          sb.touch = null;
          if (changed) markDirty(false);
        }
        if (sb.pendingRemoteSync) reloadOpenDayFromSync();
      }
    };
    sbPageEl.addEventListener("touchend", finishSbTouch);
    sbPageEl.addEventListener("touchcancel", finishSbTouch);
    try { new ResizeObserver(() => { if (state.entry && !sb.touch) renderSbPage(); }).observe(sbPageEl); } catch (e) {}

    // ---------- Vollbild-Foto-Betrachter ----------
    $("btn-photo-close").onclick = () => closeLightbox();
    $("btn-plb-prev").onclick = () => showLbPhoto(plb.idx - 1);
    $("btn-plb-next").onclick = () => showLbPhoto(plb.idx + 1);
    $("btn-plb-zoom-in").onclick = () => setLbZoom(plb.scale * 1.3);
    $("btn-plb-zoom-out").onclick = () => setLbZoom(plb.scale / 1.3);
    $("btn-plb-zoom-reset").onclick = () => setLbZoom(1);
    $("btn-plb-rotate").onclick = () => { plb.rot = (plb.rot + 90) % 360; plb.tx = 0; plb.ty = 0; layoutLbImg(); };
    $("btn-plb-save-rot").onclick = async () => {
      const deg = ((plb.rot % 360) + 360) % 360;
      if (!state.activePhoto || !deg) return;
      const b = $("btn-plb-save-rot");
      b.disabled = true; b.textContent = "⏳ …";
      const r = await native("rotate_photo", { date: state.date, id: state.activePhoto, degrees: deg });
      b.disabled = false; b.textContent = "💾 Speichern";
      if (!r.ok) return toast("⚠️ " + (r.error || "Drehung fehlgeschlagen"));
      if (r.etag !== undefined) state.etag = r.etag;
      state.photoRev[state.activePhoto] = Date.now();
      plb.rot = 0; plb.scale = 1; plb.tx = 0; plb.ty = 0;
      renderPhotos();
      renderScrapbook();
      showLbPhoto(plb.idx);
      toast("↻ Drehung verschlüsselt gespeichert");
      scheduleSyncAfterSave();
    };
    const lbVp = $("plb-viewport");
    const touchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    lbVp.addEventListener("touchstart", (e) => {
      if (!isLbOpen()) return;
      if (e.touches.length === 2) {
        clearTimeout(plb.tapTimer);
        plb.mode = "pinch";
        plb.startDist = Math.max(10, touchDist(e.touches));
        plb.startScale = plb.scale;
        plb.moved = true;
      } else if (e.touches.length === 1) {
        plb.mode = plb.scale > 1.02 ? "pan" : "swipe";
        plb.startX = e.touches[0].clientX;
        plb.startY = e.touches[0].clientY;
        plb.startTx = plb.tx;
        plb.startTy = plb.ty;
        plb.moved = false;
      }
    }, { passive: true });
    lbVp.addEventListener("touchmove", (e) => {
      if (!isLbOpen()) return;
      if (plb.mode === "pinch" && e.touches.length === 2) {
        e.preventDefault();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        setLbZoom(plb.startScale * (touchDist(e.touches) / plb.startDist), midX, midY);
      } else if (plb.mode === "pan" && e.touches.length === 1) {
        e.preventDefault();
        const dx = e.touches[0].clientX - plb.startX, dy = e.touches[0].clientY - plb.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) plb.moved = true;
        plb.tx = plb.startTx + dx; plb.ty = plb.startTy + dy;
        applyLbTransform();
      } else if (plb.mode === "swipe" && e.touches.length === 1) {
        const dx = e.touches[0].clientX - plb.startX, dy = e.touches[0].clientY - plb.startY;
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) plb.moved = true;
      }
    }, { passive: false });
    lbVp.addEventListener("touchend", (e) => {
      if (!isLbOpen()) return;
      if (plb.mode === "swipe" && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        const dx = t.clientX - plb.startX, dy = t.clientY - plb.startY;
        if (state.photos.length > 1 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          showLbPhoto(plb.idx + (dx < 0 ? 1 : -1));
          plb.mode = "";
          return;
        }
        if (!plb.moved) {
          const now = Date.now();
          if (now - plb.lastTap < 280) {
            clearTimeout(plb.tapTimer);
            plb.lastTap = 0;
            if (plb.scale > 1.05) setLbZoom(1);
            else setLbZoom(2.2, t.clientX, t.clientY);
          } else {
            plb.lastTap = now;
            plb.tapTimer = setTimeout(() => {
              if (!isLbOpen()) return;
              plb.clean = !plb.clean;
              $("photo-modal").classList.toggle("clean-ui", plb.clean);
            }, 260);
          }
        }
      } else if (plb.mode === "pan" && !plb.moved && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        const now = Date.now();
        if (now - plb.lastTap < 280) {
          clearTimeout(plb.tapTimer);
          plb.lastTap = 0;
          setLbZoom(1);
        } else {
          plb.lastTap = now;
          plb.tapTimer = setTimeout(() => {
            if (!isLbOpen()) return;
            plb.clean = !plb.clean;
            $("photo-modal").classList.toggle("clean-ui", plb.clean);
          }, 260);
        }
      }
      if (e.touches.length === 0) plb.mode = "";
    });
    window.addEventListener("resize", () => { if (isLbOpen()) layoutLbImg(); if (sb.open) renderSbPage(); });

    $("btn-photo-save").onclick = async () => {
      const cap = $("photo-caption").value;
      const r = await native("set_caption", { date: state.date, id: state.activePhoto, caption: cap });
      if (!r.ok) return toast("⚠️ " + (r.error || "Fehler"));
      if (r.etag !== undefined) state.etag = r.etag;
      const p = state.photos.find((x) => x.id === state.activePhoto);
      if (p) p.caption = cap;
      renderPhotos();
      renderScrapbook();
      toast("Bildunterschrift gespeichert");
      scheduleSyncAfterSave();
    };
    $("btn-photo-del").onclick = async () => {
      if (!(await confirmBox("Foto löschen?", "Das Foto wird auf allen Geräten entfernt.", "Löschen", true))) return;
      const delId = state.activePhoto, curIdx = plb.idx;
      const r = await native("delete_photo", { date: state.date, id: delId });
      if (!r.ok) return toast("⚠️ " + (r.error || "Fehler"));
      if (r.etag !== undefined) state.etag = r.etag;
      state.photos = state.photos.filter((x) => x.id !== delId);
      if (state.entry && state.entry.scrapbook && Array.isArray(state.entry.scrapbook.items)) {
        state.entry.scrapbook.items = state.entry.scrapbook.items.filter((x) => !(x.type === "photo" && x.photo_id === delId));
      }
      renderPhotos();
      renderScrapbook();
      if (state.photos.length) showLbPhoto(Math.min(curIdx, state.photos.length - 1));
      else closeLightbox(true);
      toast("Foto gelöscht");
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
    $("set-online-updates").onchange = async (e) => {
      const enabled=e.target.checked;
      cancelUpdate();
      if(!enabled && state.update?.source==="github"){state.update=null;renderUpdate()}
      await saveSetting({online_updates:enabled});
      scheduleUpdate();
    };
    $("set-allow-shots").onchange = (e) => {
      const on = e.target.checked;
      saveSetting({ allow_screenshots: on });
      toast(on ? "📸 Screenshots erlaubt" : "🔒 Screenshots wieder blockiert");
    };
    $("set-allow-shots-rec").onchange = (e) => {
      const on = e.target.checked;
      saveSetting({ allow_screenshots_recovery: on });
      toast(on ? "⚠️ Screenshots auch beim Notfall-Schlüssel erlaubt" : "🔒 Notfall-Schlüssel bleibt geschützt");
    };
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
      cancelUpdate();
    state.unlocked = false; Worlds.stop();
      wipe();
      toast("Handy zurückgesetzt");
      boot();
    };
  }

  function showRecModal(key) {
    $("modal-rec-key").textContent = key;
    $("rec-modal").classList.remove("hidden");
    syncSensitiveScreen();
  }

  const editor=window.cozyEditor(state,sb,markDirty,renderSbDrawSvg,renderSbPage,true);
  bind();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
