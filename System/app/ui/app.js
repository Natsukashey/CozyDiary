/* CozyDiary v1.7 – Frontend-Steuerung, sichere Speicher-Warteschlange & Auto-Lock */
(() => {
  "use strict";

  const MONTH_NAMES = [
    "Januar", "Februar", "März", "April", "Mai", "Juni",
    "Juli", "August", "September", "Oktober", "November", "Dezember"
  ];
  const WEEKDAY_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

  const MOOD_SVGS = {
    strahlend: {
      label: "Strahlend", color: "#f4b4b8",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><path d="M7.5 10c.5-1.2 2-1.2 2.5 0"/><path d="M14 10c.5-1.2 2-1.2 2.5 0"/><path d="M8 14.2c1.2 2 6.8 2 8 0"/></svg>`
    },
    gluecklich: {
      label: "Glücklich", color: "#b8d4b0",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><circle cx="9" cy="10" r="1" fill="#4a3a33"/><circle cx="15" cy="10" r="1" fill="#4a3a33"/><path d="M8.5 14.5c1.1 1.4 5.9 1.4 7 0"/></svg>`
    },
    ruhig: {
      label: "Ruhig", color: "#c8bce0",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><path d="M7.5 10.5c.7.7 1.8.7 2.5 0"/><path d="M14 10.5c.7.7 1.8.7 2.5 0"/><path d="M9.5 15c1 .7 4 .7 5 0"/></svg>`
    },
    nachdenklich: {
      label: "Nachdenklich", color: "#f2cfa2",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><circle cx="9" cy="10" r="1" fill="#4a3a33"/><circle cx="15" cy="10" r="1" fill="#4a3a33"/><path d="M9.5 15.2h5"/></svg>`
    },
    dankbar: {
      label: "Dankbar", color: "#f3c4ce",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><path d="M7.5 10.2c.6-1.1 1.9-1.1 2.5 0"/><path d="M14 10.2c.6-1.1 1.9-1.1 2.5 0"/><path d="M8.8 14.4c1 1.5 5.4 1.5 6.4 0"/><path d="M18.6 7c-.5-.6-1.4-.4-1.6.2-.2-.6-1.1-.8-1.6-.2-.5.6-.3 1.5.4 2.1l1.2 1 1.2-1c.7-.6.9-1.5.4-2.1z" fill="#c45d72" stroke="none"/></svg>`
    },
    begeistert: {
      label: "Begeistert", color: "#f5db8b",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><path d="M8.8 7.8l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z" fill="#4a3a33" stroke="none"/><path d="M15.2 7.8l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z" fill="#4a3a33" stroke="none"/><path d="M7.8 14c1.3 2.3 7.1 2.3 8.4 0"/></svg>`
    },
    muede: {
      label: "Müde", color: "#b7c9d4",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><line x1="7.5" y1="10.5" x2="10.2" y2="10.5"/><line x1="13.8" y1="10.5" x2="16.5" y2="10.5"/><path d="M9.5 15.5c1-.8 4-.8 5 0"/></svg>`
    },
    gestresst: {
      label: "Gestresst", color: "#f0b695",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7.2 8.8l2.6 1.2-2.6 1.2"/><path d="M16.8 8.8l-2.6 1.2 2.6 1.2"/><path d="M8.5 15.6c.9-.9 1.8-.9 2.6 0 .8.9 1.7.9 2.5 0 .8-.9 1.7-.9 2.5 0"/></svg>`
    },
    traurig: {
      label: "Traurig", color: "#dfa3a3",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><circle cx="9" cy="10" r="1" fill="#4a3a33"/><circle cx="15" cy="10" r="1" fill="#4a3a33"/><path d="M8.5 16c1.2-1.6 5.8-1.6 7 0"/></svg>`
    },
    wuetend: {
      label: "Wütend", color: "#e68e8e",
      svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#4a3a33" stroke-width="1.9" stroke-linecap="round"><path d="M7.2 8.2l3.2 1.4"/><path d="M16.8 8.2l-3.2 1.4"/><circle cx="9.2" cy="11.2" r="1" fill="#4a3a33"/><circle cx="14.8" cy="11.2" r="1" fill="#4a3a33"/><path d="M8.8 16.2c1.2-1.5 5.2-1.5 6.4 0"/></svg>`
    },
  };
  const MOOD_ORDER = Object.keys(MOOD_SVGS);

  const state = {
    booted: false,
    booting: false,
    unlocked: false,
    today: "",
    selectedDate: "",
    currentView: "today",
    settings: {},
    index: {},
    prompts: [],
    promptDeck: [],
    lastPromptIdx: -1,
    photoRev: {},
    entry: null,
    photos: [],
    rollover: [],
    memories: [],
    miniCalYear: 2026,
    miniCalMonth: 12,
    fullCalYear: 2026,
    fullCalMonth: 12,
    monthViewYear: 2026,
    monthViewMonth: 12,
    weekRefDate: "",
    searchTag: "",
    activePhotoId: null,
    isDirty: false,
    saveTimer: null,
    editSeq: 0,
    navSeq: 0,
    loadingEntry: false,
    locking: false,
    retryQueue: {},
    lastSaveErrorToast: 0,
    corruptDate: "",
    photoToken: "",
    dataDir: "",
    minPw: 8,
    isWindows: true,
    eventsBound: false,
    remember: { supported: false, active: false },
    pendingRememberAsk: false,
    entryEtag: "",
    pairTimer: null,
    tasks: [],
    events: [],
    lastActivityTs: Date.now(),
    autoLockInterval: null,
  };

  const $ = (id) => document.getElementById(id);

  function api() {
    if (window.pywebview && window.pywebview.api && typeof window.pywebview.api.get_boot_status === "function") {
      return window.pywebview.api;
    }
    return null;
  }

  function escHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const box = $("toast-box");
    if (!box) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s ease";
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function parseIsoDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function toIsoDate(dt) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDays(iso, delta) {
    const dt = parseIsoDate(iso);
    dt.setDate(dt.getDate() + delta);
    return toIsoDate(dt);
  }

  function formatDateHuman(iso) {
    const dt = parseIsoDate(iso);
    const wd = WEEKDAY_LONG[(dt.getDay() + 6) % 7];
    return `${wd}, ${dt.getDate()}. ${MONTH_NAMES[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function formatDateShort(iso) {
    const [y, m, d] = iso.split("-");
    return `${d}.${m}.${y}`;
  }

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

  function photoUrl(id, thumb) {
    const v = state.photoRev[id] || 0;
    return `/photo/${encodeURIComponent(id)}?t=${encodeURIComponent(state.photoToken)}${thumb ? "&s=thumb" : ""}${v ? `&v=${v}` : ""}`;
  }

  function hasContent(meta) {
    if (!meta) return false;
    if (typeof meta.has_content === "boolean") return meta.has_content;
    return Boolean(meta.word_count || meta.title || meta.mood || meta.highlight || meta.photo_count);
  }

  // Schöner Bestätigungsdialog statt Browser-confirm()
  function askConfirm(title, html, okLabel = "Ja, fortfahren", danger = false) {
    return new Promise((resolve) => {
      $("confirm-title").textContent = title;
      $("confirm-text").innerHTML = html;
      const ok = $("btn-confirm-ok");
      const cancel = $("btn-confirm-cancel");
      ok.textContent = okLabel;
      ok.className = danger ? "btn-danger" : "btn-primary";
      $("confirm-modal").classList.remove("hidden");
      const done = (val) => {
        $("confirm-modal").classList.add("hidden");
        ok.onclick = null;
        cancel.onclick = null;
        resolve(val);
      };
      ok.onclick = () => done(true);
      cancel.onclick = () => done(false);
    });
  }

  function formatRememberInfo(r) {
    if (!r || !r.active) return "";
    if (r.mode === "forever" || r.expires == null) return "Passwort gemerkt, bis du auf „Sperren“ drückst";
    const d = new Date(Number(r.expires) * 1000);
    const dd = String(d.getDate()).padStart(2, "0"), mm = String(d.getMonth() + 1).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0"), mi = String(d.getMinutes()).padStart(2, "0");
    return `Passwort gemerkt bis ${dd}.${mm}. um ${hh}:${mi} Uhr`;
  }

  function setRemember(r) {
    state.remember = r || { supported: false, active: false };
    const box = $("remember-unlock-box");
    box.classList.toggle("hidden", !state.remember.active);
    $("remember-unlock-info").textContent = formatRememberInfo(state.remember);
    $("remember-settings").classList.toggle("hidden", !state.remember.supported);
    $("remember-settings-status").textContent = state.remember.active
      ? formatRememberInfo(state.remember) + "."
      : "Zurzeit ist kein Passwort gemerkt.";
    $("btn-forget-remembered").classList.toggle("hidden", !state.remember.active);
  }

  function maybeAskRemember() {
    if (!state.unlocked || !state.remember.supported || state.remember.active) return;
    if (state.settings.ask_remember === false) return;
    $("remember-modal").classList.remove("hidden");
  }

  async function chooseRemember(mode) {
    $("remember-modal").classList.add("hidden");
    if (!mode) return;
    let res = null;
    try { res = await api().remember_password(mode); } catch (e) {}
    if (res && res.ok) {
      setRemember(res.remember);
      showToast(mode === "day" ? "🔑 Passwort für 1 Tag gemerkt" : "🔑 Passwort gemerkt, bis du auf „Sperren“ drückst");
    } else {
      showToast("⚠️ " + ((res && res.error) || "Passwort konnte nicht gemerkt werden"));
    }
  }

  async function unlockWithRemembered(silent) {
    let res = null;
    try { res = await api().unlock_remembered(); } catch (e) {}
    if (res && res.remember) setRemember(res.remember);
    if (res && res.ok) {
      await enterUnlockedApp(res.settings, res.notes);
      return true;
    }
    if (!silent) setAuthError("unlock-error", (res && res.error) || "Entsperren fehlgeschlagen – bitte Passwort eingeben.");
    return false;
  }

  function showNotes(notes) {
    (notes || []).forEach((n, i) => setTimeout(() => showToast("🛠 " + n), i * 900));
  }

  function setSavePill(mode, text) {
    const pill = $("autosave-pill");
    const lbl = $("autosave-text");
    if (!pill || !lbl) return;
    pill.classList.remove("saved", "dirty", "saving", "error");
    pill.classList.add(mode);
    lbl.textContent = text;
  }

  function collectEntryPayload() {
    if (!state.entry) return null;
    return {
      title: $("entry-title").value,
      body: $("entry-body").value,
      mood: state.entry.mood || "",
      highlight: $("entry-highlight").value,
      tags: state.entry.tags || [],
      favorite: Boolean(state.entry.favorite),
      todos: state.entry.todos || [],
      prompt: state.entry.prompt || "",
      dismissed_recurring: state.entry.dismissed_recurring || [],
      scrapbook: editor.snapshot(ensureScrapbook(state.entry)),
    };
  }

  function updateWordCounter() {
    const txt = ($("entry-body").value || "").trim();
    const count = txt ? txt.split(/\s+/).length : 0;
    $("word-counter").textContent = count === 1 ? "1 Wort" : `${count} Wörter`;
  }

  // ---------- Sicherheitsnetz: aktuellen Tippstand im Python-Arbeitsspeicher spiegeln ----------
  let stashTimer = null;
  function scheduleStash() {
    if (stashTimer) return;
    stashTimer = setTimeout(() => {
      stashTimer = null;
      const bridge = api();
      if (!bridge || !state.unlocked || !state.entry || !state.selectedDate || !state.isDirty) return;
      const payload = collectEntryPayload();
      if (payload) bridge.stash_draft(state.selectedDate, payload, state.editSeq, state.entryEtag).catch(() => {});
    }, 150);
  }

  function markDirty(immediate = false) {
    if (!state.unlocked || !state.selectedDate || !state.entry || state.loadingEntry) return;
    state.isDirty = true;
    state.editSeq += 1;
    setSavePill("dirty", "Ungespeichert…");
    scheduleStash();
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    if (immediate) {
      flushSave();
    } else {
      state.saveTimer = setTimeout(() => {
        state.saveTimer = null;
        flushSave();
      }, 600);
    }
  }

  // ---------- Speicher-Warteschlange: nie zwei Speichervorgänge gleichzeitig, nie etwas verwerfen ----------
  let savePromise = null;

  async function doSave(targetDate, payload, seq, showFeedback, baseEtag) {
    const bridge = api();
    let res = null;
    try {
      res = await bridge.save_entry(targetDate, payload, seq, baseEtag);
    } catch (err) {
      res = { ok: false, error: String(err) };
    }
    if (res && res.ok) {
      delete state.retryQueue[targetDate];
      if (!res.stale && targetDate === state.selectedDate) {
        if (res.merged) {
          if (!state.isDirty) {
            applyMergedEntry(res);
          } else {
            // Während des Speicherns weitergetippt: auf dem eigenen Stand weiterbauen und gleich erneut zusammenführen
            state.entryEtag = res.ours_token || res.etag || state.entryEtag;
          }
        } else if (res.etag !== undefined) {
          state.entryEtag = res.etag;
        }
      }
      if (!res.stale) {
        if (res.index_entry) state.index[targetDate] = res.index_entry;
        else delete state.index[targetDate];
      }
      if (targetDate === state.selectedDate && !state.isDirty) {
        setSavePill("saved", `Gespeichert (${res.saved_time || ""})`);
      }
      renderMiniCalendar();
      updateSidebarTodoBadge();
      if (showFeedback) showToast("✓ Gespeichert & verschlüsselt");
      return true;
    }
    if (res && res.locked) {
      // Tresor wurde von außen gesperrt (z. B. Windows-Sperre) – Stand vormerken
      state.retryQueue[targetDate] = { payload, seq, base: baseEtag };
      return false;
    }
    if (res && res.corrupt) {
      showToast("⚠️ Dieser Tag ist beschädigt – bitte erst aus einem Backup retten.");
      return false;
    }
    // Fehlgeschlagen: Stand vormerken und später erneut versuchen – nichts geht verloren
    state.retryQueue[targetDate] = { payload, seq, base: baseEtag };
    setSavePill("error", "Speicherfehler – wird wiederholt");
    if (!state.lastSaveErrorToast || Date.now() - state.lastSaveErrorToast > 15000) {
      state.lastSaveErrorToast = Date.now();
      showToast("⚠️ " + ((res && res.error) || "Speichern fehlgeschlagen") + " – neuer Versuch läuft automatisch.");
    }
    return false;
  }

  async function flushSave(showFeedback = false) {
    if (state.saveTimer) {
      clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    // Erst warten, bis ein laufender Speichervorgang fertig ist
    while (savePromise) {
      try { await savePromise; } catch (e) {}
    }
    if (!state.unlocked || !state.selectedDate || !state.entry || !api()) return true;
    if (!state.isDirty && !showFeedback) return Object.keys(state.retryQueue).length === 0;

    const targetDate = state.selectedDate;
    const payload = collectEntryPayload();
    if (!payload) return true;
    const seq = state.editSeq;
    const baseEtag = state.entryEtag;
    state.isDirty = false;
    setSavePill("saving", "Speichert…");

    savePromise = doSave(targetDate, payload, seq, showFeedback, baseEtag);
    let ok = false;
    try {
      ok = await savePromise;
    } finally {
      savePromise = null;
    }
    if (state.isDirty && !state.saveTimer) {
      // Während des Speicherns weitergetippt -> gleich hinterher speichern
      state.saveTimer = setTimeout(() => { state.saveTimer = null; flushSave(); }, 300);
    }
    return ok;
  }

  async function flushRetryQueue() {
    const dates = Object.keys(state.retryQueue);
    if (!dates.length || !state.unlocked || !api()) return dates.length === 0;
    while (savePromise) {
      try { await savePromise; } catch (e) {}
    }
    for (const d of Object.keys(state.retryQueue)) {
      const item = state.retryQueue[d];
      if (!item) continue;
      // Ist der Tag gerade offen und wurde seitdem weitergeschrieben, speichert der normale Weg den neueren Stand
      if (d === state.selectedDate && state.isDirty) continue;
      savePromise = doSave(d, item.payload, item.seq, false, item.base);
      try { await savePromise; } finally { savePromise = null; }
    }
    return Object.keys(state.retryQueue).length === 0;
  }

  async function saveEverything() {
    const a = await flushSave();
    const b = await flushRetryQueue();
    return a && b && !state.isDirty;
  }

  function applyMergedEntry(res) {
    const e = res.entry;
    if (!e) return;
    if (!Array.isArray(e.dismissed_recurring)) e.dismissed_recurring = [];
    const ta = $("entry-body");
    const oldBody = ta.value;
    const caret = ta.selectionStart;
    state.entry = e;
    state.entryEtag = res.etag || e.etag || "";
    if (Array.isArray(res.photos)) { state.photos = res.photos; const now = Date.now(); state.photos.forEach((p) => { state.photoRev[p.id] = now; }); }
    $("entry-title").value = e.title || "";
    ta.value = e.body || "";
    spellTextChanged();
    // Cursor an Ort und Stelle lassen, wenn vorne nichts geändert wurde
    if (typeof caret === "number" && (e.body || "").startsWith(oldBody.slice(0, caret))) {
      try { ta.setSelectionRange(caret, caret); } catch (x) {}
    }
    $("entry-highlight").value = e.highlight || "";
    const favBtn = $("btn-favorite-day");
    favBtn.textContent = e.favorite ? "★" : "☆";
    favBtn.classList.toggle("active", Boolean(e.favorite));
    renderMoodSelection();
    renderPolaroids();
    renderScrapbook(false);
    renderEntryTags();
    renderTodayTodos();
    updateWordCounter();
    if (res.index_entry) state.index[state.selectedDate] = res.index_entry;
    renderMiniCalendar();
    if (!state.lastMergeToast || Date.now() - state.lastMergeToast > 20000) {
      state.lastMergeToast = Date.now();
      showToast("📱 Änderungen vom Handy wurden in diesen Tag übernommen");
    }
  }

  // Wird von Python aufgerufen, wenn das Handy Tage geändert hat
  async function syncOpenEntryFromRemote() {
    if (!state.unlocked || !state.entry || state.loadingEntry || !api()) return;
    sb.pendingRemoteSync = false;
    setEditorBusy(true);
    try {
      if(!(await saveEverything())){sb.pendingRemoteSync=true;return}
      const date=state.selectedDate,nav=state.navSeq;
      const res=await api().get_entry(date);
      if(state.unlocked&&nav===state.navSeq&&date===state.selectedDate&&res?.ok&&res.entry&&!state.isDirty&&res.entry.etag!==state.entryEtag)
        applyMergedEntry({entry:res.entry,etag:res.entry.etag||"",photos:res.photos||[],index_entry:state.index[date]});
    } finally {
      setEditorBusy(false);
    }
  }

  window.__cozyRemoteChange = async (dates) => {
    if (!state.unlocked || !api()) return;
    try {
      const idxRes = await api().get_index();
      if (idxRes && idxRes.ok) state.index = idxRes.index;
    } catch (e) {}
    if (Array.isArray(dates) && dates.includes("__tasks__")) {
      await loadTasks();
      renderTodayTodos();
    }
    if (Array.isArray(dates) && dates.includes("__events__")) {
      await loadEvents();
      renderDayEvents();
      renderEventsPanel();
    }
    renderMiniCalendar();
    updateSidebarTodoBadge();
    if (state.currentView === "calendar") renderFullCalendar();
    else if (state.currentView === "week") renderWeekView();
    else if (state.currentView === "month") renderMonthView();
    else if (state.currentView === "todos") renderTodosView();
    if (Array.isArray(dates) && dates.includes(state.selectedDate) && state.entry) {
      if (state.loadingEntry || editor.view.composing || sb.action || sb.drawing || sb.erasing) {
        sb.pendingRemoteSync = true;
        return;
      }
      await syncOpenEntryFromRemote();
    }
  };

  setInterval(()=>{if(sb.pendingRemoteSync&&state.unlocked&&!state.loadingEntry&&!sb.action&&!sb.drawing&&!sb.erasing&&!editor.view.composing)syncOpenEntryFromRemote()},1200);
  window.__cozySyncPaired = (name) => {
    closePairModal();
    showToast(`📱 ${name || "Handy"} wurde gekoppelt!`);
    loadSyncPanel();
  };

  // Wird von Python beim Schließen des Fensters synchron abgefragt
  window.__cozyCollectUnsaved = () => {
    if (!state.unlocked || !state.entry || !state.selectedDate) return null;
    if (!state.isDirty && !state.retryQueue[state.selectedDate]) return null;
    return { date: state.selectedDate, payload: collectEntryPayload(), seq: state.editSeq, base_etag: state.entryEtag };
  };
  window.__flushSaveSync = () => { if (state.unlocked && state.isDirty) flushSave(); };

  setInterval(() => {
    if (!state.unlocked) return;
    if (state.isDirty && !savePromise) flushSave();
    else if (Object.keys(state.retryQueue).length && !savePromise) flushRetryQueue();
  }, 5000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || !state.unlocked) return;
    if (state.settings.lock_on_minimize) {
      lockVault("Beim Minimieren gesperrt");
    } else if (state.isDirty) {
      flushSave();
    }
  });
  window.addEventListener("blur", () => {
    if (state.unlocked && state.isDirty) {
      flushSave();
    }
  });

  // ---------- Mitternacht: "Heute" weiterschalten ----------
  setInterval(() => {
    if (!state.today) return;
    const now = toIsoDate(new Date());
    if (now === state.today) return;
    const oldToday = state.today;
    state.today = now;
    if (!state.unlocked) return;
    $("btn-jump-today").classList.toggle("hidden", state.selectedDate === state.today);
    renderMiniCalendar();
    updateSidebarTodoBadge();
    if (state.selectedDate === oldToday) {
      showToast("🌙 Ein neuer Tag hat begonnen – klicke auf „Heute“ für den neuen Eintrag.");
    }
  }, 30000);

  function touchActivity() {
    state.lastActivityTs = Date.now();
  }

  ["mousemove", "mousedown", "keydown", "scroll", "touchstart"].forEach((ev) => {
    document.addEventListener(ev, touchActivity, { passive: true });
  });

  function startAutoLockWatcher() {
    if (state.autoLockInterval) clearInterval(state.autoLockInterval);
    state.autoLockInterval = setInterval(async () => {
      if (!state.unlocked) return;
      const mins = Number(state.settings.auto_lock_minutes ?? 5);
      if (mins <= 0) return;
      const idleMs = Date.now() - state.lastActivityTs;
      if (idleMs >= mins * 60 * 1000) {
        await lockVault("Automatisch wegen Inaktivität gesperrt");
      }
    }, 10000);
  }

  // Entfernt alle entschlüsselten Inhalte aus dem Fenster, damit nach dem Sperren nichts zurückbleibt
  function wipeDecryptedDom() {
    ["entry-title", "entry-body", "entry-highlight", "entry-tag-input", "today-todo-input",
     "topbar-search-input", "search-main-input", "modal-photo-caption", "rec-text-input",
     "chg-pw-old", "chg-pw-new1", "chg-pw-new2", "regen-rec-pw"].forEach((id) => { const el = $(id); if (el) el.value = ""; });
    ["polaroid-strip", "entry-tags-list", "today-todo-list", "today-routine-list", "memory-card", "full-cal-grid",
     "week-stats-row", "week-cards-grid", "month-kpi-row", "month-mood-bars", "month-heatmap",
     "month-highlights-list", "all-open-todos", "all-done-todos", "recurring-list",
     "search-tags-cloud", "search-results-list", "backups-list", "mini-cal-grid", "spell-backdrop", "spell-menu", "spell-words-box", "events-banner", "upcoming-events", "events-list", "events-upcoming-box"].forEach((id) => { const el = $(id); if (el) el.innerHTML = ""; });
    closePhotoLightbox(true);
    wipeScrapbookDom();
    closePairModal();
    $("modal-rec-key").textContent = "COZY-…";
    $("generated-recovery-key").textContent = "COZY-…";
    ["photo-modal", "rec-modal", "confirm-modal", "remember-modal", "pair-modal"].forEach((id) => { const el = $(id); if (el) el.classList.add("hidden"); });
    $("entry-corrupt-banner").classList.add("hidden");
    $("brand-sub").textContent = "Mein Tagebuch";
  }

  async function lockVault(reasonMsg = "", force = false, logout = false) {
    if (!state.unlocked || state.locking) return;
    state.locking = true;
    try {
      const allSaved = await saveEverything();
      if (!allSaved && !force) {
        showToast("⚠️ Sperren abgebrochen: Ungespeicherte Änderungen konnten nicht gesichert werden. Bitte prüfe Speicherplatz/Ordner.");
        return;
      }
      try {
        const bridge = api();
        if (bridge) {
          const r = logout ? await bridge.logout() : await bridge.lock();
          if (r && r.remember) setRemember(r.remember);
        }
      } catch (e) {}
      if (state.autoLockInterval) { clearInterval(state.autoLockInterval); state.autoLockInterval = null; }
      cancelUpdate();
    state.unlocked = false; Worlds.stop();
      state.entry = null;
      state.photos = [];
      state.index = {};
      state.rollover = [];
      state.memories = [];
      state.searchTag = "";
      state.isDirty = false;
      state.retryQueue = {};
      state.tasks = [];
      state.events = [];
      cachedRecurring = [];
      wipeDecryptedDom();
      $("app-shell").classList.add("hidden");
      $("auth-screen").classList.remove("hidden");
      showAuthPane("unlock");
      $("unlock-pw").value = "";
      setAuthError("unlock-error", "");
      (state.remember.active ? $("btn-unlock-remembered") : $("unlock-pw")).focus();
      if (reasonMsg) showToast("🔒 " + reasonMsg);
    } finally {
      state.locking = false;
    }
  }
  // Aufruf von Python (Windows-Sperre)
  window.__cozyForceLock = (reason) => { lockVault(reason || "Gesperrt", true); return true; };

  function goToLockedScreen(msg) {
    // Backend meldet "gesperrt" (z. B. hart gesperrt) – Oberfläche angleichen
    if (!state.unlocked) return;
    cancelUpdate();
    state.unlocked = false; Worlds.stop();
    state.entry = null;
    wipeDecryptedDom();
    $("app-shell").classList.add("hidden");
    $("auth-screen").classList.remove("hidden");
    showAuthPane("unlock");
    if (msg) showToast("🔒 " + msg);
    api().get_boot_status().then((st) => setRemember(st.remember)).catch(() => {});
  }

  function showAuthPane(which) {
    ["auth-setup-view", "auth-recovery-show-view", "auth-unlock-view", "auth-recovery-unlock-view", "auth-adopt-view"].forEach((id) => {
      $(id).classList.add("hidden");
    });
    if (which === "setup") $("auth-setup-view").classList.remove("hidden");
    if (which === "recovery_show") $("auth-recovery-show-view").classList.remove("hidden");
    if (which === "unlock") $("auth-unlock-view").classList.remove("hidden");
    if (which === "recovery_unlock") $("auth-recovery-unlock-view").classList.remove("hidden");
    if (which === "adopt") $("auth-adopt-view").classList.remove("hidden");
    if (which !== "adopt") stopAdoptPoll();
  }

  // ---------- Übernahme vom Handy (erster Start) ----------
  let adoptPoll = null;
  let adoptKey = "";

  function stopAdoptPoll() {
    if (adoptPoll) { clearInterval(adoptPoll); adoptPoll = null; }
  }

  function showAdoptKeyStep() {
    $("adopt-step-key").classList.remove("hidden");
    $("adopt-step-wait").classList.add("hidden");
    setAuthError("adopt-error", "");
  }

  function renderAdoptPairing(p) {
    if (!p || !p.ok) return;
    $("adopt-qr").innerHTML = p.qr_svg;  // vom eigenen Programm erzeugtes SVG
    $("adopt-code").textContent = p.code;
    $("adopt-hosts").textContent = (p.hosts || []).map((h) => `${h}:${p.port}`).join("  oder  ") || "–";
  }

  async function startAdopt(withKey) {
    setAuthError("adopt-error", "");
    const key = withKey ? $("adopt-key").value.trim() : "";
    if (withKey && !key) return setAuthError("adopt-error", "Bitte den Notfall-Schlüssel eingeben.");
    const btn = $("btn-adopt-start");
    btn.disabled = true;
    let res;
    try { res = await api().adopt_start(key); } finally { btn.disabled = false; }
    if (!res || !res.ok) return setAuthError("adopt-error", (res && res.error) || "Konnte nicht gestartet werden.");
    adoptKey = key;
    $("adopt-key").value = "";
    $("adopt-step-key").classList.add("hidden");
    $("adopt-step-wait").classList.remove("hidden");
    renderAdoptPairing(res.pairing);
    $("adopt-qr-box").open = !key;
    renderAdoptStatus(res);
    stopAdoptPoll();
    adoptPoll = setInterval(async () => {
      try { renderAdoptStatus(await api().adopt_status()); } catch (e) { /* weiter versuchen */ }
    }, 1500);
  }

  function renderAdoptStatus(st) {
    const el = $("adopt-status");
    const dev = escHtml(st.device || "dein Handy");
    const note = st.msg ? `<br><small class="muted-small">${escHtml(st.msg)}</small>` : "";
    if (st.state === "done" || (st.initialized && !st.active && st.state !== "transferring")) {
      stopAdoptPoll();
      showAuthPane("unlock");
      $("unlock-pw").value = "";
      setTimeout(() => $("unlock-pw").focus(), 60);
      showToast("📱 Tagebuch vom Handy übernommen – entsperre jetzt mit deinem Passwort");
      return;
    }
    if (st.state === "expired") {
      stopAdoptPoll();
      el.innerHTML = "⏱️ Die Zeit ist abgelaufen.<br><small class='muted-small'>Einfach noch einmal starten.</small>";
      showAdoptKeyStep();
      setAuthError("adopt-error", "Die Suche ist abgelaufen – bitte erneut starten.");
      return;
    }
    if (st.state === "asking") {
      el.innerHTML = `📱 <b>${dev}</b> gefunden.<br>Bitte am Handy die Übertragung <b>erlauben</b>.`;
    } else if (st.state === "paired") {
      el.innerHTML = `📱 <b>${dev}</b> ist gekoppelt.<br>Die Übertragung startet gleich …`;
    } else if (st.state === "transferring") {
      el.innerHTML = `⏳ Übertrage von <b>${dev}</b> … (${st.files || 0} Dateien)<br><small class="muted-small">Lass die App am Handy geöffnet, bis es fertig ist.</small>`;
    } else if (st.with_key) {
      el.innerHTML = "🔎 Suche dein Handy …<br><small class='muted-small'>Öffne CozyDiary am Handy, entsperre es und bleib im selben WLAN. Das Handy fragt dann, ob es übertragen darf.</small>" + note;
    } else {
      el.innerHTML = "📷 Scanne den QR-Code unten mit dem Handy." + note;
    }
  }

  function setAuthError(id, msg) {
    const el = $(id);
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
    } else {
      el.classList.remove("hidden");
      el.textContent = msg;
    }
  }

  function updatePasswordStrength(pw) {
    const bar = $("pw-strength-bar");
    const lbl = $("pw-strength-label");
    let score = 0;
    if (pw.length >= 4) score += 20;
    if (pw.length >= 8) score += 25;
    if (pw.length >= 12) score += 20;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 15;
    if (/\d/.test(pw)) score += 10;
    if (/[^A-Za-z0-9]/.test(pw)) score += 10;

    bar.style.width = `${Math.min(100, score)}%`;
    if (pw && pw.length < state.minPw) {
      bar.style.background = "#d46b6b";
      lbl.textContent = `Zu kurz – mindestens ${state.minPw} Zeichen (${pw.length}/${state.minPw}).`;
      return;
    }
    if (!pw) {
      bar.style.background = "transparent";
      lbl.textContent = "Tipp: Eine kurze Merksatz-Kombination ist sicher und leicht zu merken.";
    } else if (score < 40) {
      bar.style.background = "#d46b6b";
      lbl.textContent = "Schwach – gerne etwas länger wählen.";
    } else if (score < 70) {
      bar.style.background = "#d4964c";
      lbl.textContent = "Gut – mit Zahlen oder Sonderzeichen noch stärker.";
    } else {
      bar.style.background = "#78a670";
      lbl.textContent = "Starkes Passwort! Perfekt geschützt.";
    }
  }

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
    if(!manual && !state.settings.github_updates)return;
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
      await saveSettingPartial({skip_version:skip?ver:"",remind_at:skip?0:Date.now()+86400000});
    };
    $("release-skip").onclick=()=>defer(true);
    $("release-later").onclick=()=>defer(false);
    $("release-get").onclick=async()=>{
      box.hidden=true;
      if(!state.unlocked)return;
      if(await saveEverything())await api().open_desktop_release();else showToast("Bitte erst den Eintrag sichern.");
    };
  }
  async function fetchUpdate(job){
    const manual=job.manual;
    const status=$("release-state");
    if(manual)status.textContent="Suche läuft …";
    try{
      const r=await api().check_desktop_update(manual);
      if(updateJob!==job||!state.unlocked||document.hidden)return;
      clearTimeout(state.releaseDelay);
      status.textContent=!r.ok?(r.error||"Update-Prüfung fehlgeschlagen"):r.available?("Version "+r.version_name+" verfügbar"):"Du bist auf dem aktuellen Stand.";
      if(r.available)offerRelease(r,job.manual);
    }catch{status.textContent="GitHub ist nicht erreichbar."}
  }
  async function enterUnlockedApp(settings, notes) {
    state.unlocked = true;
    state.settings = settings || {};
    state.retryQueue = {};
    state.today = toIsoDate(new Date());
    try {
      const t = await api().get_today();
      if (t && t.today) state.today = t.today;
    } catch (e) {}
    applySettingsToUI();

    const idxRes = await api().get_index();
    state.index = (idxRes && idxRes.index) || {};
    await loadTasks();
    await loadEvents();

    $("auth-screen").classList.add("hidden");
    $("app-shell").classList.remove("hidden");
    touchActivity();
    startAutoLockWatcher();

    const dt = parseIsoDate(state.today);
    state.miniCalYear = dt.getFullYear();
    state.miniCalMonth = dt.getMonth() + 1;
    state.fullCalYear = dt.getFullYear();
    state.fullCalMonth = dt.getMonth() + 1;
    state.monthViewYear = dt.getFullYear();
    state.monthViewMonth = dt.getMonth() + 1;
    state.weekRefDate = state.today;

    await openDate(state.today);
    switchView("today");
    updateSidebarTodoBadge();
    showNotes(notes);
    scheduleUpdate();
  }

  function applySettingsToUI() {
    const s = state.settings || {};
    document.body.dataset.scene=s.scene||"abendrot";
    $("scene-toggle").textContent=s.scene==="nacht"?"☀":"☾";
    const theme = document.body.dataset.scene==="aus"?(s.theme||"cream_pastel"):"sakura_dusk";
    const font = s.font_size || "normal";
    document.body.setAttribute("data-theme", theme);
    document.body.setAttribute("data-font", font);

    const isDark = theme === "sakura_dusk" || theme === "matcha_cabin";
    $("btn-quick-theme").textContent = isDark ? "☀️" : "🌙";

    const uname = (s.user_name || "").trim();
    $("brand-sub").textContent = uname ? `${uname}s Tagebuch` : "Mein Tagebuch";

    $("prompt-bar").classList.toggle("hidden", s.show_prompts === false);

    document.querySelectorAll(".theme-tile").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.land ? btn.dataset.land === document.body.dataset.scene : document.body.dataset.scene==="aus" && btn.dataset.themePick === document.body.dataset.theme);
    });
    $("check-github").checked=!!s.github_updates;
    $("set-user-name").value = uname;
    $("set-font-size").value = font;
    document.body.setAttribute("data-efont", s.editor_font || "standard");
    document.body.setAttribute("data-ink", s.ink_color || "default");
    document.body.setAttribute("data-line", s.line_spacing || "normal");
    document.body.setAttribute("data-paper", s.paper || "plain");
    $("set-editor-font").value = s.editor_font || "standard";
    $("set-line-spacing").value = s.line_spacing || "normal";
    $("set-paper").value = s.paper || "plain";
    document.querySelectorAll("#ink-picker .ink-dot").forEach((b) => b.classList.toggle("active", b.dataset.ink === (s.ink_color || "default")));
    $("set-spellcheck").checked = s.spellcheck !== false;
    $("set-live-format").checked = s.live_format !== false;
    renderSpellWords();
    applySpellSetting();
    renderSpell();
    $("set-autolock").value = String(s.auto_lock_minutes ?? 5);
    $("set-show-prompts").checked = s.show_prompts !== false;
    $("set-show-memories").checked = s.show_memories !== false;
    $("set-lock-windows").checked = s.lock_on_windows_lock !== false;
    $("set-lock-minimize").checked = Boolean(s.lock_on_minimize);
    Worlds.apply(s,saveSettingPartial,state);
    $("set-ask-remember").checked = s.ask_remember !== false;
  }

  setInterval(async()=>{
    if(!state.unlocked||!state.settings?.worldShare||document.hidden)return;
    try{
      const data=await api().get_settings();
      if(state.unlocked&&Worlds.remote(state.settings,data?.settings))applySettingsToUI();
    }catch(e){ /* retry on next tick */ }
  },4000);
  async function saveSettingPartial(partial) {
    Worlds.changes(partial,state.settings);
    state.settings = { ...state.settings, ...partial };
    applySettingsToUI();
    let res = null;
    try {
      res = await api().update_settings(partial);
    } catch (e) {}
    if (!res || !res.ok) showToast("⚠️ Einstellung konnte nicht gespeichert werden" + (res && res.error ? ": " + res.error : ""));
  }

  async function switchView(viewName) {
    if (state.currentView === "today" && state.isDirty) {
      await flushSave();
    }
    state.currentView = viewName;
    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === viewName);
    });
    document.querySelectorAll(".view-pane").forEach((p) => {
      p.classList.toggle("active", p.id === `view-${viewName}`);
    });

    if (viewName === "calendar") renderFullCalendar();
    else if (viewName === "week") renderWeekView();
    else if (viewName === "month") renderMonthView();
    else if (viewName === "todos") renderTodosView();
    else if (viewName === "search") runSearch();
    else if (viewName === "settings") { loadBackupsList(); refreshPlainExportHint(); loadSyncPanel(); loadBgPanel(); }
  }

  function updateSidebarTodoBadge() {
    const todayMeta = state.index[state.today];
    let openToday = todayMeta ? Math.max(0, (todayMeta.todo_total || 0) - (todayMeta.todo_done || 0)) : 0;
    if (state.selectedDate === state.today && state.entry) {
      openToday = (state.entry.todos || []).filter((t) => !t.done).length;  // inkl. eingeblendeter Routinen
    }
    openToday += (state.tasks || []).filter((t) => !t.done && t.due && t.due <= state.today).length;
    const badge = $("nav-todo-badge");
    if (openToday > 0) {
      badge.textContent = String(openToday);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  let moodMoreOpen = false;
  function getSortedMoodBuckets(activeMood) {
    const counts = {};
    MOOD_ORDER.forEach((k) => { counts[k] = 0; });
    Object.values(state.index || {}).forEach((meta) => {
      if (meta && meta.mood && counts[meta.mood] !== undefined) counts[meta.mood]++;
    });
    const sorted = [...MOOD_ORDER].sort((a, b) => (counts[b] - counts[a]) || (MOOD_ORDER.indexOf(a) - MOOD_ORDER.indexOf(b)));
    let top4 = sorted.slice(0, 4);
    if (activeMood && MOOD_SVGS[activeMood] && !top4.includes(activeMood)) {
      top4 = [...sorted.slice(0, 3), activeMood];
    }
    const rest = sorted.filter((k) => !top4.includes(k));
    return { top4, rest };
  }

  function moodBtnHtml(key, selected) {
    const info = MOOD_SVGS[key];
    return `
      <button type="button" class="mood-btn ${selected ? "selected" : ""}" data-mood="${key}" title="${info.label}">
        <div class="mood-face" style="background:${info.color}">${info.svg}</div>
        <span>${info.label}</span>
      </button>`;
  }

  function buildMoodSelector() {
    const onMoodClick = (e) => {
      const moreBtn = e.target.closest("#btn-mood-more");
      if (moreBtn) {
        if (moreBtn.disabled) return;
        moodMoreOpen = !moodMoreOpen;
        renderMoodSelection();
        return;
      }
      const btn = e.target.closest("[data-mood]");
      if (!btn || btn.disabled || !state.entry) return;
      const val = btn.dataset.mood;
      const fromDrawer = !!btn.closest("#mood-more-drawer");
      state.entry.mood = state.entry.mood === val ? "" : val;
      if (fromDrawer) moodMoreOpen = false;
      renderMoodSelection();
      markDirty(true);
    };
    $("mood-selector").addEventListener("click", onMoodClick);
    $("mood-more-drawer").addEventListener("click", onMoodClick);
    renderMoodSelection();
  }

  function renderMoodSelection() {
    const cur = (state.entry && state.entry.mood) || "";
    const { top4, rest } = getSortedMoodBuckets(cur);
    const dis = !state.entry || state.editorDisabled;
    $("mood-selector").innerHTML = top4.map((k) => moodBtnHtml(k, cur === k)).join("") + `
      <button type="button" id="btn-mood-more" class="mood-btn mood-more-btn ${moodMoreOpen ? "open" : ""}" title="Weitere Stimmungen anzeigen" ${dis ? "disabled" : ""}>
        <div class="mood-face mood-more-face">${moodMoreOpen ? "✕" : "•••"}</div>
        <span>${moodMoreOpen ? "Weniger" : "Mehr"}</span>
      </button>`;
    const drawer = $("mood-more-drawer");
    drawer.classList.toggle("hidden", !moodMoreOpen);
    drawer.innerHTML = moodMoreOpen ? rest.map((k) => moodBtnHtml(k, cur === k)).join("") : "";
    if (dis) {
      document.querySelectorAll("#mood-selector .mood-btn, #mood-more-drawer .mood-btn").forEach((b) => { b.disabled = true; });
    }
  }

  function setEditorBusy(busy) {
    state.loadingEntry = busy;
    ["entry-title", "entry-body", "entry-highlight"].forEach((id) => { $(id).readOnly = busy; });
  }

  function setEditorEnabled(enabled) {
    state.editorDisabled = !enabled;
    ["entry-title", "entry-body", "entry-highlight", "entry-tag-input", "today-todo-input"].forEach((id) => { $(id).disabled = !enabled; });
    document.querySelectorAll("#mood-selector .mood-btn, #mood-more-drawer .mood-btn, .fmt-btn, #btn-favorite-day, #btn-use-prompt, #btn-toggle-scrapbook")
      .forEach((b) => { b.disabled = !enabled; });
  }

  function handleApiFailure(res) {
    if (res && res.locked) {
      goToLockedScreen("Tagebuch ist gesperrt");
      return true;
    }
    return false;
  }

  async function openDate(dateStr) {
    moodMoreOpen = false;
    const navId = ++state.navSeq;
    // Editor kurz einfrieren, damit kein Tastendruck im falschen Tag landet
    setEditorBusy(true);
    try {
      if (state.selectedDate && !(await saveEverything())) {
        return showToast("Tag bleibt offen – Speichern fehlgeschlagen");
      }
      if (navId !== state.navSeq) return; // inzwischen wurde ein anderer Tag angeklickt

      let res = null;
      try {
        res = await api().get_entry(dateStr);
      } catch (e) {
        res = { ok: false, error: String(e) };
      }
      if (navId !== state.navSeq) return;

      const dt = parseIsoDate(dateStr);
      state.miniCalYear = dt.getFullYear();
      state.miniCalMonth = dt.getMonth() + 1;
      state.selectedDate = dateStr;
      $("today-date-label").textContent = formatDateHuman(dateStr);
      $("btn-jump-today").classList.toggle("hidden", dateStr === state.today);

      if (!res || !res.ok) {
        if (handleApiFailure(res)) return;
        showBrokenDay(dateStr, res);
        return;
      }

      state.corruptDate = "";
      $("entry-corrupt-banner").classList.add("hidden");
      setEditorEnabled(true);
      const recovered=res.recoveryDraft;
      if(res.draftError)showToast("Ein lokaler Entwurf konnte nicht gelesen werden.");
      if(recovered && await askConfirm("Lokaler Entwurf gefunden","Nach einem Speicherfehler liegt ein Entwurf vor. Den Entwurf in den Editor laden? Bei abweichendem Text bleibt die gespeicherte Fassung darunter erhalten.","Entwurf laden")){
        const saved=res.entry;
        res.entry={...saved,...recovered,etag:saved.etag,body:(recovered.body||"")+(saved.body&&saved.body!==recovered.body?"\n\n── Gespeicherte Fassung ──\n"+saved.body:"")};
        res.didRecover=true;
      }
      if(!state.unlocked||navId!==state.navSeq)return;
      state.entry = res.entry;
      state.entryEtag = res.entry.etag || "";
      if (!Array.isArray(state.entry.dismissed_recurring)) state.entry.dismissed_recurring = [];
      state.photos = res.photos || [];
      state.rollover = res.rollover_candidates || [];
      state.memories = res.memories || [];

      $("entry-title").value = state.entry.title || "";
      $("entry-body").value = state.entry.body || "";
      $("entry-highlight").value = state.entry.highlight || "";
      spellTextChanged();

      const favBtn = $("btn-favorite-day");
      favBtn.textContent = state.entry.favorite ? "★" : "☆";
      favBtn.classList.toggle("active", Boolean(state.entry.favorite));

      $("prompt-text").textContent = nextRandomPrompt() || res.prompt_suggestion || "";

      renderMoodSelection();
      renderDayEvents();
      renderMemories();
      renderPolaroids();
      renderScrapbook(true);
      renderEntryTags();
      renderTodayTodos();
      renderMiniCalendar();
      updateWordCounter();

      state.isDirty = false;
      if (state.retryQueue[dateStr]) {
        setSavePill("error", "Speicherfehler – wird wiederholt");
      } else if (state.entry.updated_at) {
        setSavePill("saved", `Gespeichert (${state.entry.updated_at.slice(11, 19)})`);
      } else {
        setSavePill("saved", "Bereit · Auto-Save aktiv");
      }
      if(res.didRecover)setSavePill("dirty","Entwurf prüfen · Änderung speichert");
    } finally {
      if (navId === state.navSeq) setEditorBusy(false);
    }
  }

  // Ein beschädigter Tag wird nur angezeigt, nie überschrieben – Rettung aus Backup möglich
  function showBrokenDay(dateStr, res) {
    state.entry = null;
    state.photos = [];
    state.rollover = [];
    state.memories = [];
    state.corruptDate = res && res.corrupt ? dateStr : "";
    $("entry-title").value = "";
    $("entry-body").value = "";
    $("entry-highlight").value = "";
    spellTextChanged();
    renderPolaroids();
    wipeScrapbookDom();
    $("entry-tags-list").innerHTML = "";
    $("today-todo-list").innerHTML = "";
    $("today-todo-count").textContent = "–";
    $("memory-card").classList.add("hidden");
    $("rollover-banner").classList.add("hidden");
    renderMoodSelection();
    renderMiniCalendar();
    setEditorEnabled(false);
    const banner = $("entry-corrupt-banner");
    const btn = $("btn-restore-day");
    if (res && res.corrupt) {
      $("entry-corrupt-text").textContent = res.backup_available
        ? "⚠️ Dieser Tag ist beschädigt und wird zum Schutz nicht überschrieben. In deinen Backups liegt eine intakte Version."
        : "⚠️ Dieser Tag ist beschädigt und wird zum Schutz nicht überschrieben. Leider wurde in keinem Backup eine intakte Version gefunden.";
      btn.classList.toggle("hidden", !res.backup_available);
    } else {
      $("entry-corrupt-text").textContent = "⚠️ Dieser Tag konnte nicht geladen werden: " + ((res && res.error) || "Unbekannter Fehler");
      btn.classList.add("hidden");
    }
    banner.classList.remove("hidden");
    setSavePill("error", "Tag nicht bearbeitbar");
  }

  function renderMemories() {
    const box = $("memory-card");
    if (state.settings.show_memories === false || !state.memories.length) {
      box.classList.add("hidden");
      return;
    }
    const m = state.memories[0];
    const yrTxt = m.years_ago === 1 ? "Heute vor 1 Jahr" : `Heute vor ${m.years_ago} Jahren`;
    const txt = m.highlight || m.title || m.preview || "Eintrag ansehen";
    box.innerHTML = `
      <div>
        <strong>🕰️ ${yrTxt} (${formatDateShort(m.date)}):</strong>
        <span>${escHtml(txt)}</span>
      </div>
      <button class="btn-soft btn-sm" id="btn-open-memory">Öffnen</button>
    `;
    box.classList.remove("hidden");
    $("btn-open-memory").onclick = () => openDate(m.date);
  }

  // ================= v2.5: Vollbild-Foto-Betrachter, Zoom, Pan, Detail-Lupe & Drehen =================
  const plb = {
    open: false, idx: -1, scale: 1, tx: 0, ty: 0, rot: 0, baseW: 0, baseH: 0,
    loupe: false, loupeZoom: 2.5, dragging: false, moved: false,
    startX: 0, startY: 0, startTx: 0, startTy: 0, clean: false,
    lastClientX: 0, lastClientY: 0, mouseInImg: false,
  };

  function isLightboxOpen() {
    return plb.open && !$("photo-modal").classList.contains("hidden");
  }

  function clearLoupeCanvas() {
    const c = $("plb-loupe-canvas");
    if (c) {
      const ctx = c.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, c.width, c.height);
    }
    const box = $("plb-loupe");
    if (box) box.classList.add("hidden");
  }

  function layoutLightboxImg() {
    const img = $("modal-photo-img");
    const vp = $("plb-viewport");
    if (!img || !vp || !img.naturalWidth || !img.naturalHeight) return;
    const vw = Math.max(120, vp.clientWidth - 28);
    const vh = Math.max(120, vp.clientHeight - 28);
    const quarter = (plb.rot % 180) !== 0;
    const effW = quarter ? img.naturalHeight : img.naturalWidth;
    const effH = quarter ? img.naturalWidth : img.naturalHeight;
    const fit = Math.max(0.05, Math.min(vw / effW, vh / effH, 1.5));
    plb.baseW = Math.round(img.naturalWidth * fit);
    plb.baseH = Math.round(img.naturalHeight * fit);
    img.style.width = plb.baseW + "px";
    img.style.height = plb.baseH + "px";
    applyLightboxTransform();
  }

  function clampLightboxPan() {
    const vp = $("plb-viewport");
    if (!vp || !plb.baseW || !plb.baseH) return;
    const quarter = (plb.rot % 180) !== 0;
    const visW = (quarter ? plb.baseH : plb.baseW) * plb.scale;
    const visH = (quarter ? plb.baseW : plb.baseH) * plb.scale;
    const maxX = Math.max(0, (visW - vp.clientWidth) / 2 + 28);
    const maxY = Math.max(0, (visH - vp.clientHeight) / 2 + 28);
    plb.tx = Math.max(-maxX, Math.min(maxX, plb.tx));
    plb.ty = Math.max(-maxY, Math.min(maxY, plb.ty));
  }

  function applyLightboxTransform() {
    clampLightboxPan();
    const img = $("modal-photo-img");
    const vp = $("plb-viewport");
    if (img) {
      img.style.transform = `translate3d(${plb.tx.toFixed(1)}px, ${plb.ty.toFixed(1)}px, 0) scale(${plb.scale.toFixed(3)}) rotate(${plb.rot}deg)`;
    }
    if (vp) {
      vp.classList.toggle("zoomed", plb.scale > 1.01 && !plb.loupe);
      vp.classList.toggle("dragging", plb.dragging);
      vp.classList.toggle("loupe-on", plb.loupe);
    }
    const zLbl = $("btn-plb-zoom-reset");
    if (zLbl) zLbl.textContent = `${Math.round(plb.scale * 100)}%`;
    const saveRotBtn = $("btn-plb-save-rot");
    if (saveRotBtn) saveRotBtn.classList.toggle("hidden", (plb.rot % 360) === 0);
    const lBtn = $("btn-plb-loupe");
    if (lBtn) lBtn.classList.toggle("active", plb.loupe);
    if (plb.loupe && plb.mouseInImg) updateLoupeAt(plb.lastClientX, plb.lastClientY);
  }

  function setLightboxZoom(nextScale, anchorX, anchorY) {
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
    if (plb.scale <= 1.005) { plb.scale = 1; plb.tx = 0; plb.ty = 0; }
    applyLightboxTransform();
  }

  function updateLoupeAt(clientX, clientY) {
    const box = $("plb-loupe");
    const canvas = $("plb-loupe-canvas");
    const img = $("modal-photo-img");
    if (!plb.loupe || !isLightboxOpen() || !img || !img.complete || !img.naturalWidth || !plb.baseW) {
      if (box) box.classList.add("hidden");
      return;
    }
    const rect = img.getBoundingClientRect();
    const cx = (rect.left + rect.right) / 2;
    const cy = (rect.top + rect.bottom) / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    let ix = dx, iy = dy;
    const rot = ((plb.rot % 360) + 360) % 360;
    if (rot === 90) { ix = dy; iy = -dx; }
    else if (rot === 180) { ix = -dx; iy = -dy; }
    else if (rot === 270) { ix = -dy; iy = dx; }

    const nw = img.naturalWidth, nh = img.naturalHeight;
    const dispW = plb.baseW * plb.scale;
    const dispH = plb.baseH * plb.scale;
    const nx = nw / 2 + ix * (nw / dispW);
    const ny = nh / 2 + iy * (nh / dispH);
    if (nx < 0 || nx > nw || ny < 0 || ny > nh) {
      plb.mouseInImg = false;
      box.classList.add("hidden");
      return;
    }
    plb.mouseInImg = true;
    plb.lastClientX = clientX;
    plb.lastClientY = clientY;

    const size = 210;
    const R = size / 2;
    const left = Math.max(8, Math.min(window.innerWidth - size - 8, clientX - R));
    const top = Math.max(8, Math.min(window.innerHeight - size - 8, clientY - R));
    box.style.left = left + "px";
    box.style.top = top + "px";
    box.classList.remove("hidden");
    const badge = $("plb-loupe-badge");
    if (badge) badge.textContent = `${plb.loupeZoom.toFixed(1)}×`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(R, R, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#141214";
    ctx.fillRect(0, 0, size, size);
    const pxPerNat = (dispW / nw) * plb.loupeZoom;
    ctx.translate(R, R);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(pxPerNat, pxPerNat);
    ctx.drawImage(img, -nx, -ny);
    ctx.restore();
  }

  function showPhotoAt(index) {
    if (!state.photos.length) { closePhotoLightbox(); return; }
    const n = state.photos.length;
    plb.idx = ((index % n) + n) % n;
    const found = state.photos[plb.idx];
    state.activePhotoId = found.id;
    plb.open = true; plb.scale = 1; plb.tx = 0; plb.ty = 0; plb.rot = 0; plb.clean = false; plb.mouseInImg = false;
    clearLoupeCanvas();
    $("photo-modal").classList.remove("hidden", "clean-ui");
    $("plb-counter").textContent = `${plb.idx + 1} / ${n}`;
    $("btn-plb-prev").classList.toggle("hidden", n <= 1);
    $("btn-plb-next").classList.toggle("hidden", n <= 1);
    $("btn-plb-rotate").classList.toggle("hidden", Boolean(found.is_gif));
    $("modal-photo-caption").value = found.caption || "";
    const img = $("modal-photo-img");
    img.style.width = "";
    img.style.height = "";
    img.onload = () => layoutLightboxImg();
    img.src = photoUrl(found.id, false);
    if (img.complete && img.naturalWidth) layoutLightboxImg();
    applyLightboxTransform();
  }

  function closePhotoLightbox(wipeSrc = false) {
    plb.open = false; plb.idx = -1; plb.scale = 1; plb.tx = 0; plb.ty = 0; plb.rot = 0;
    plb.loupe = false; plb.dragging = false; plb.clean = false; plb.mouseInImg = false;
    state.activePhotoId = null;
    clearLoupeCanvas();
    const modal = $("photo-modal");
    if (modal) modal.classList.add("hidden");
    if (modal) modal.classList.remove("clean-ui");
    if (wipeSrc) {
      const img = $("modal-photo-img");
      if (img) img.removeAttribute("src");
    }
  }

  function renderPolaroids() {
    const strip = $("polaroid-strip");
    if (!state.photos.length) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }
    strip.classList.remove("hidden");
    strip.innerHTML = state.photos.map((p, i) => `
      <div class="polaroid-item" data-photo-idx="${i}" data-photo-id="${escHtml(p.id)}">
        ${p.is_gif ? `<span class="gif-badge">GIF</span>` : ""}
        <img src="${photoUrl(p.id, !p.is_gif)}" alt="Foto" loading="lazy" />
        <div class="polaroid-cap">${escHtml(p.caption || (p.is_gif ? "GIF" : "Erinnerung"))}</div>
      </div>
    `).join("");

    strip.querySelectorAll(".polaroid-item").forEach((el) => {
      el.addEventListener("click", () => showPhotoAt(Number(el.dataset.photoIdx)));
    });
  }

  // ================= v2.5: Scrapbook Stufe 1 (Seiten-Look & frei platzierbare Sticker) =================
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
    { id: "default", label: "Standard", preview: "var(--bg-journal)" },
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
    { id: "none", label: "Blanko" },
    { id: "dots", label: "Punkte" },
    { id: "lined", label: "Liniert" },
    { id: "grid", label: "Kariert" },
    { id: "stars", label: "Sterne" },
  ];

  const SB_DRAW_COLORS = [
    "#4a3a33", "#2b2b33", "#d97c87", "#e8a87c", "#e6c25e", "#7ea876",
    "#6da4c9", "#9b87c9", "#c97cb4", "#ffffff", "#f3b6be", "#b8d4b0",
  ];

  const SB_PIN_SVG = `<svg class="sb-note-pin" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><ellipse cx="22.5" cy="33.5" rx="9.5" ry="3.2" transform="rotate(-14 22.5 33.5)" fill="rgba(45,28,18,0.22)"/><circle cx="17.5" cy="34.2" r="1.5" fill="rgba(55,38,26,0.58)"/><line x1="17.6" y1="34.0" x2="19.8" y2="25.6" stroke="#687078" stroke-width="2.3" stroke-linecap="round"/><line x1="18.1" y1="32.2" x2="19.6" y2="26.4" stroke="#e2e8f0" stroke-width="0.95" stroke-linecap="round"/><g transform="rotate(14 20 22)"><ellipse cx="20" cy="24.6" rx="7.4" ry="3.1" fill="#9c2631"/><ellipse cx="20" cy="23.4" rx="7.4" ry="2.9" fill="#d9414e"/><path d="M15.7 22.6 C17.0 18.6 17.2 15.2 16.0 12.1 L24.0 12.1 C22.8 15.2 23.0 18.6 24.3 22.6 Z" fill="#c73542"/><path d="M17.3 21.8 C18.1 18.4 18.2 15.4 17.5 12.8 L19.4 12.8 C19.8 15.4 19.7 18.4 19.0 21.8 Z" fill="rgba(255,185,190,0.48)"/><ellipse cx="20" cy="11.4" rx="8.8" ry="3.9" fill="#b32c38"/><ellipse cx="20" cy="9.9" rx="8.6" ry="3.7" fill="#ed5260"/><ellipse cx="17.3" cy="8.9" rx="3.5" ry="1.4" fill="rgba(255,255,255,0.54)"/></g></svg>`;
  const SB_TAPE_SVG = `<svg class="sb-note-tape" viewBox="0 0 120 34" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="4,2 116,2 119,6 115,10 119,14 115,18 119,22 115,26 119,30 115,32 4,32 1,29 5,25 1,21 5,17 1,13 5,9 1,5" fill="rgba(255,250,235,0.74)" stroke="rgba(195,180,152,0.48)" stroke-width="1"/><path d="M10,5 L110,5 M8,29 L112,29" stroke="rgba(255,255,255,0.56)" stroke-width="1"/><polygon points="22,3 54,3 38,31 12,31" fill="rgba(255,255,255,0.28)"/></svg>`;
  // Lösung 2: Einheitliches 420px-Notizbuch-Blatt (x, y, Größe, Schrift & Striche skalieren exakt 1:1 mit pageW!)
  const SB_CANON = 420;
  function syncPcSheetScale(page) {
    if (!page || !page.clientWidth) return 420;
    const pw = page.clientWidth;
    const s = Math.max(0.55, Math.min(1.0, pw / SB_CANON));
    const sStr = s.toFixed(4);
    if (page.dataset.sbScale !== sStr) {
      page.dataset.sbScale = sStr;
      page.style.setProperty("--sb-s", sStr);
      if (typeof autoGrowPcBody === "function") autoGrowPcBody();
    }
    return pw;
  }

  const sb = {
    open: false, tab: "stickers", cat: "deko", selId: "", action: null,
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

  function ensureScrapbook(entry) {
    if (!entry) return { bg: "default", color: "", pattern: "none", draw_layer: "over", items: [], strokes: [] };
    if (!entry.scrapbook || typeof entry.scrapbook !== "object") {
      entry.scrapbook = { bg: "default", color: "", pattern: "none", draw_layer: "over", items: [], strokes: [] };
    }
    if (!entry.scrapbook.bg) entry.scrapbook.bg = "default";
    if (typeof entry.scrapbook.color !== "string") entry.scrapbook.color = "";
    if (!entry.scrapbook.pattern) entry.scrapbook.pattern = "none";
    if (entry.scrapbook.draw_layer !== "under") entry.scrapbook.draw_layer = "over";
    if (!Array.isArray(entry.scrapbook.items)) entry.scrapbook.items = [];
    if (!Array.isArray(entry.scrapbook.strokes)) entry.scrapbook.strokes = [];
    return entry.scrapbook;
  }

  function hasScrapbookContent(data) {
    if (!data) return false;
    return Boolean(
      (data.items && data.items.length)
      || (data.strokes && data.strokes.length)
      || (data.bg && data.bg !== "default")
      || (data.pattern && data.pattern !== "none")
      || data.color
    );
  }

  function sbSizeBounds(type) {
    if (type === "photo") return [18, 95];
    if (type === "note") return [20, 80];
    return [5, 48];
  }

  // Konvertiert gespeicherte Punkte ([x, y] in % von pageW) isotrop in echte Pixel
  function strokeToSvgPathPx(pts, pw) {
    if (!pts || pts.length < 2) return "";
    const sc = (v) => (v / 100) * pw;
    const p0x = sc(pts[0][0]), p0y = sc(pts[0][1]);
    if (pts.length === 2) return `M${p0x.toFixed(1)} ${p0y.toFixed(1)} L${sc(pts[1][0]).toFixed(1)} ${sc(pts[1][1]).toFixed(1)}`;
    let d = `M${p0x.toFixed(1)} ${p0y.toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const cx = sc(pts[i][0]), cy = sc(pts[i][1]);
      const mx = (cx + sc(pts[i + 1][0])) / 2;
      const my = (cy + sc(pts[i + 1][1])) / 2;
      d += ` Q${cx.toFixed(1)} ${cy.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    return d + ` L${sc(last[0]).toFixed(1)} ${sc(last[1]).toFixed(1)}`;
  }

  function pointSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function pushDrawUndo(strokes) {
    sb.undoStack.push(JSON.parse(JSON.stringify(strokes || [])));
    if (sb.undoStack.length > 35) sb.undoStack.shift();
    sb.redoStack = [];
    updateDrawUndoBtns();
  }

  function updateDrawUndoBtns() {
    const u = $("btn-sb-undo"), r = $("btn-sb-redo");
    if (u) u.disabled = sb.undoStack.length === 0;
    if (r) r.disabled = sb.redoStack.length === 0;
  }

  function wipeScrapbookDom() {
    sb.selId = "";
    sb.action = null;
    sb.drawing = null;
    sb.erasing = false;
    sb.pendingRemoteSync = false;
    sb.undoStack = [];
    sb.redoStack = [];
    sb.open = false;
    ["sb-layer-under", "sb-layer-over", "sb-draw-under-svg", "sb-draw-over-svg"].forEach((id) => {
      const el = $(id);
      if (el) el.innerHTML = "";
    });
    const page = $("sb-page");
    if (page) {
      page.className = "sb-page sb-sheet sb-bg-default sb-pat-none";
      page.style.background = "";
    }
    const box = $("scrapbook-box");
    if (box) box.classList.add("hidden");
    const btn = $("btn-toggle-scrapbook");
    if (btn) btn.classList.remove("sb-open");
    const cnt = $("sb-btn-count");
    if (cnt) cnt.classList.add("hidden");
    const bar = $("sb-sel-bar");
    if (bar) bar.classList.add("hidden");
    const hit = $("sb-draw-hit");
    if (hit) hit.classList.add("hidden");
    const nt = $("sb-note-new-text");
    if (nt) nt.value = "";
    const ne = $("sb-note-edit-inp");
    if (ne) ne.value = "";
  }

  function buildScrapbookPalettes() {
    const catRow = $("sb-cat-row");
    if (catRow) {
      catRow.innerHTML = SB_CATEGORIES.map((c) => `<button type="button" class="sb-cat-btn ${c.id === sb.cat ? "active" : ""}" data-sb-cat="${c.id}">${c.label}</button>`).join("");
      catRow.querySelectorAll("[data-sb-cat]").forEach((b) => {
        b.addEventListener("click", () => { sb.cat = b.dataset.sbCat; buildScrapbookPalettes(); });
      });
    }
    const grid = $("sb-sticker-grid");
    const curCat = SB_CATEGORIES.find((c) => c.id === sb.cat) || SB_CATEGORIES[0];
    if (grid && curCat) {
      grid.innerHTML = curCat.items.map((key) => {
        const inner = SB_SVGS[key] ? SB_SVGS[key] : escHtml(key);
        return `<button type="button" class="sb-st-pick" data-sb-add="${escHtml(key)}" title="Auf die Seite legen">${inner}</button>`;
      }).join("");
      grid.querySelectorAll("[data-sb-add]").forEach((b) => {
        b.addEventListener("click", () => addScrapbookSticker(b.dataset.sbAdd));
      });
    }
    const phPicker = $("sb-photo-picker");
    if (phPicker) {
      if (!state.photos.length) {
        phPicker.innerHTML = `<div class="muted-small" style="padding:6px 2px;">Noch keine Fotos an diesem Tag – lade rechts direkt eines hoch.</div>`;
      } else {
        phPicker.innerHTML = state.photos.map((p) => `
          <button type="button" class="sb-ph-pick" data-sb-add-photo="${escHtml(p.id)}" title="Auf die Tagebuch-Seite legen">
            ${p.is_gif ? `<span class="gif-badge">GIF</span>` : ""}
            <img src="${photoUrl(p.id, true)}" alt="" loading="lazy" />
            <span>${escHtml(p.caption || (p.is_gif ? "GIF" : "Foto"))}</span>
          </button>
        `).join("");
        phPicker.querySelectorAll("[data-sb-add-photo]").forEach((b) => {
          b.addEventListener("click", () => addScrapbookPhoto(b.dataset.sbAddPhoto));
        });
      }
    }
    const curSb = state.entry ? ensureScrapbook(state.entry) : { bg: "default", pattern: "none", color: "", draw_layer: "over" };
    const dCols = $("sb-draw-colors");
    if (dCols) {
      dCols.innerHTML = SB_DRAW_COLORS.map((hex) => `
        <button type="button" class="sb-dcol ${sb.drawColor.toLowerCase() === hex.toLowerCase() ? "active" : ""}" data-sb-dcol="${hex}" style="background:${hex}" title="${hex}"></button>
      `).join("");
      dCols.querySelectorAll("[data-sb-dcol]").forEach((b) => {
        b.addEventListener("click", () => {
          sb.drawColor = b.dataset.sbDcol;
          if (sb.drawTool === "eraser") sb.drawTool = "pen";
          $("sb-draw-custom-color").value = sb.drawColor;
          syncDrawControls();
        });
      });
    }
    syncDrawControls();

    const bgGrid = $("sb-bg-grid");
    if (bgGrid) {
      bgGrid.innerHTML = SB_BACKGROUNDS.map((bg) => `
        <button type="button" class="sb-bg-swatch ${curSb.bg === bg.id ? "active" : ""}" data-sb-bg="${bg.id}" style="background:${bg.preview}" title="${bg.label}"></button>
      `).join("");
      bgGrid.querySelectorAll("[data-sb-bg]").forEach((b) => {
        b.addEventListener("click", () => {
          if (!state.entry) return;
          const data = ensureScrapbook(state.entry);
          data.bg = b.dataset.sbBg;
          data.color = "";
          renderScrapbook(false);
          markDirty(false);
        });
      });
    }
    const patRow = $("sb-pat-row");
    if (patRow) {
      patRow.innerHTML = SB_PATTERNS.map((p) => `
        <button type="button" class="sb-pat-btn ${curSb.pattern === p.id ? "active" : ""}" data-sb-pat="${p.id}">${p.label}</button>
      `).join("");
      patRow.querySelectorAll("[data-sb-pat]").forEach((b) => {
        b.addEventListener("click", () => {
          if (!state.entry) return;
          ensureScrapbook(state.entry).pattern = b.dataset.sbPat;
          renderScrapbook(false);
          markDirty(false);
        });
      });
    }
    const colPicker = $("sb-color-picker");
    if (colPicker && curSb.bg === "custom" && curSb.color) colPicker.value = curSb.color;
  }

  function syncDrawControls() {
    document.querySelectorAll("[data-sb-dtool]").forEach((b) => b.classList.toggle("active", b.dataset.sbDtool === sb.drawTool));
    document.querySelectorAll("[data-sb-dwidth]").forEach((b) => b.classList.toggle("active", Math.abs(Number(b.dataset.sbDwidth) - sb.drawWidth) < 0.05));
    document.querySelectorAll("[data-sb-dlayer]").forEach((b) => b.classList.toggle("active", b.dataset.sbDlayer === sb.drawLayer));
    document.querySelectorAll("#sb-draw-colors .sb-dcol").forEach((b) => b.classList.toggle("active", b.dataset.sbDcol.toLowerCase() === sb.drawColor.toLowerCase()));
    const hit = $("sb-draw-hit");
    if (hit) {
      hit.classList.toggle("hidden", !(sb.open && sb.tab === "draw"));
      hit.classList.toggle("eraser-cur", sb.drawTool === "eraser");
    }
    updateDrawUndoBtns();
  }

  function setScrapbookOpen(open) {
    sb.open = Boolean(open);
    if (!sb.open) sb.selId = "";
    $("scrapbook-box").classList.toggle("hidden", !sb.open);
    $("btn-toggle-scrapbook").classList.toggle("sb-open", sb.open);
    syncDrawControls();
    renderScrapbookPageOnly();
  }

  function setScrapbookTab(tab) {
    sb.tab = tab;
    if (tab === "draw" && sb.selId) sb.selId = "";
    document.querySelectorAll(".sb-tab[data-sb-tab]").forEach((b) => b.classList.toggle("active", b.dataset.sbTab === tab));
    ["stickers", "photos", "notes", "draw", "page"].forEach((t) => {
      const el = $(`sb-pane-${t}`);
      if (el) el.classList.toggle("hidden", t !== tab);
    });
    syncDrawControls();
    renderScrapbookPageOnly();
  }

  function nextSbZ(data) {
    return Math.min(999, data.items.reduce((m, it) => Math.max(m, Number(it.z) || 1), 0) + 1);
  }

  function newSbId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function defaultDropY() {
    const page = $("sb-page");
    const pw = (page && page.clientWidth) || SB_CANON;
    const ph = (page && page.clientHeight) || 430;
    const base = Math.min(46, Math.max(22, ((ph / pw) * 100) * 0.36));
    return Math.round((base + (Math.random() - 0.5) * 12) * 10) / 10;
  }

  function addScrapbookSticker(key) {
    if (!state.entry) return;
    const data = ensureScrapbook(state.entry);
    if (data.items.length >= 120) return showToast("Maximal 120 Elemente pro Seite erreicht");
    const isTape = key.startsWith("svg:washi_") || key === "svg:tape_clear";
    const item = {
      id: newSbId("sb_"),
      type: "sticker",
      sticker: key,
      layer: "over",
      x: Math.round((74 + (Math.random() - 0.5) * 22) * 10) / 10,
      y: defaultDropY(),
      size: isTape ? 26 : 13,
      rot: Math.round((Math.random() - 0.5) * 16),
      z: nextSbZ(data),
    };
    data.items.push(item);
    sb.selId = item.id;
    setScrapbookOpen(true);
    renderScrapbook(false);
    markDirty(false);
  }

  function addScrapbookPhoto(photoId) {
    if (!state.entry || !photoId) return;
    const data = ensureScrapbook(state.entry);
    if (data.items.length >= 120) return showToast("Maximal 120 Elemente pro Seite erreicht");
    const item = {
      id: newSbId("sbp_"),
      type: "photo",
      photo_id: photoId,
      frame: "polaroid",
      layer: "over",
      x: Math.round((72 + (Math.random() - 0.5) * 16) * 10) / 10,
      y: defaultDropY(),
      size: 42,
      rot: Math.round((Math.random() - 0.5) * 10),
      z: nextSbZ(data),
    };
    data.items.push(item);
    sb.selId = item.id;
    setScrapbookOpen(true);
    renderScrapbook(false);
    markDirty(false);
  }

  function addScrapbookNote(text, color, pin) {
    if (!state.entry) return;
    const clean = (text || "").trim().slice(0, 180);
    if (!clean) return showToast("Bitte einen kurzen Text für die Notiz eingeben");
    const data = ensureScrapbook(state.entry);
    if (data.items.length >= 120) return showToast("Maximal 120 Elemente pro Seite erreicht");
    const item = {
      id: newSbId("sbn_"),
      type: "note",
      text: clean,
      color: color || sb.noteNewColor || "butter",
      pin: pin || sb.noteNewPin || "pin",
      layer: "over",
      x: Math.round((74 + (Math.random() - 0.5) * 16) * 10) / 10,
      y: defaultDropY(),
      size: 34,
      rot: Math.round((Math.random() - 0.5) * 8),
      z: nextSbZ(data),
    };
    data.items.push(item);
    sb.selId = item.id;
    setScrapbookOpen(true);
    renderScrapbook(false);
    markDirty(false);
  }

  function getSelectedSticker() {
    if (!state.entry || !sb.selId) return null;
    return ensureScrapbook(state.entry).items.find((it) => it.id === sb.selId) || null;
  }

  function renderScrapbook(resetEditorState) {
    if (!state.entry) { wipeScrapbookDom(); return; }
    const data = ensureScrapbook(state.entry);
    const total = data.items.length + (data.strokes ? data.strokes.length : 0);
    const btnCnt = $("sb-btn-count");
    if (btnCnt) {
      btnCnt.textContent = String(total);
      btnCnt.classList.toggle("hidden", total === 0);
    }
    const pill = $("sb-count-pill");
    if (pill) {
      const parts = [];
      if (data.items.length) parts.push(data.items.length === 1 ? "1 Element" : `${data.items.length} Elemente`);
      if (data.strokes.length) parts.push(data.strokes.length === 1 ? "1 Strich" : `${data.strokes.length} Striche`);
      pill.textContent = parts.length ? parts.join(" · ") : "Leer";
    }
    if (resetEditorState) {
      sb.selId = "";
      sb.undoStack = [];
      sb.redoStack = [];
      sb.open = false;
      if (sb.tab === "draw") setScrapbookTab("stickers");
    }
    $("scrapbook-box").classList.toggle("hidden", !sb.open);
    $("btn-toggle-scrapbook").classList.toggle("sb-open", sb.open);
    if (sb.selId && !data.items.some((x) => x.id === sb.selId)) sb.selId = "";
    buildScrapbookPalettes();
    renderScrapbookPageOnly();
  }

  function renderScrapbookDrawSvg() {
    if (!state.entry) return;
    const data = ensureScrapbook(state.entry);
    const page = $("sb-page");
    const svgUnder = $("sb-draw-under-svg");
    const svgOver = $("sb-draw-over-svg");
    if (!page || !svgUnder || !svgOver) return;
    const pw = page.clientWidth || SB_CANON;
    const ph = page.clientHeight || 430;
    const vb = `0 0 ${pw.toFixed(0)} ${ph.toFixed(0)}`;
    svgUnder.setAttribute("viewBox", vb);
    svgOver.setAttribute("viewBox", vb);
    svgUnder.setAttribute("class", "sb-draw-svg sb-draw-under");
    svgOver.setAttribute("class", "sb-draw-svg sb-draw-over");

    const list = sb.drawing ? data.strokes.concat([sb.drawing]) : data.strokes;
    const underParts = [], overParts = [];
    for (const s of list) {
      const d = strokeToSvgPathPx(s.pts, pw);
      if (!d) continue;
      const isMarker = s.tool === "marker";
      const sw = (Number(s.width) || 1.2) * (isMarker ? 2.4 : 1.0) * (pw / 100);
      const op = isMarker ? "0.38" : "1";
      const pathEl = `<path d="${d}" fill="none" stroke="${escHtml(s.color)}" stroke-width="${sw.toFixed(2)}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round" />`;
      const layer = s.layer || (isMarker ? "under" : "over");
      if (layer === "under") underParts.push(pathEl);
      else overParts.push(pathEl);
    }
    svgUnder.innerHTML = underParts.join("");
    svgOver.innerHTML = overParts.join("");
  }

  function updateScrapbookSelBar() {
    const it = sb.open ? getSelectedSticker() : null;
    $("sb-sel-bar").classList.toggle("hidden", !it || sb.tab === "draw");
    if (!it) return;
    const lblMap = { sticker: "Sticker:", photo: "Foto:", note: "Notiz:" };
    $("sb-sel-lbl").textContent = lblMap[it.type] || "Element:";
    const lbtn = $("btn-sb-layer");
    if (lbtn) {
      const isUnder = it.layer === "under";
      lbtn.textContent = isUnder ? "Hinter Text" : "Vor Text";
      lbtn.classList.toggle("is-under", isUnder);
    }
    $("sb-photo-tools").classList.toggle("hidden", it.type !== "photo");
    $("sb-note-tools").classList.toggle("hidden", it.type !== "note");
    if (it.type === "photo") {
      document.querySelectorAll("#sb-photo-tools [data-sb-frame]").forEach((b) => {
        b.classList.toggle("active", b.dataset.sbFrame === (it.frame || "polaroid"));
      });
    }
    if (it.type === "note") {
      const inp = $("sb-note-edit-inp");
      if (inp && document.activeElement !== inp) inp.value = it.text || "";
      document.querySelectorAll("#sb-note-tools [data-sb-ncol]").forEach((b) => {
        b.classList.toggle("active", b.dataset.sbNcol === (it.color || "butter"));
      });
      document.querySelectorAll("#sb-note-tools [data-sb-npin]").forEach((b) => {
        b.classList.toggle("active", b.dataset.sbNpin === (it.pin || "pin"));
      });
    }
  }

  function applyPcItemLiveTransform(el, it, pageW) {
    if (!el || !it) return;
    const pw = pageW || SB_CANON;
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

  function renderScrapbookPageOnly() {
    if (!state.entry) return;
    const data = ensureScrapbook(state.entry);
    const page = $("sb-page");
    const layerUnder = $("sb-layer-under");
    const layerOver = $("sb-layer-over");
    if (!page || !layerUnder || !layerOver) return;
    const dark = isDarkBg(data.bg, data.color);
    editor.layout();
    page.className = `sb-page sb-sheet sb-bg-${data.bg || "default"} sb-pat-${data.pattern || "none"}${dark ? " sb-dark-sheet" : ""}${sb.open ? " sb-editing" : ""}`;
    page.style.background = (data.bg === "custom" && data.color) ? data.color : "";
    updateScrapbookSelBar();
    renderScrapbookDrawSvg();

    const photoMap = {};
    state.photos.forEach((p) => { photoMap[p.id] = p; });
    const hasGifOnPage = data.items.some((x) => x.type === "photo" && photoMap[x.photo_id] && photoMap[x.photo_id].is_gif);
    const gpBtn = $("btn-sb-gif-pause");
    if (gpBtn) {
      gpBtn.classList.toggle("hidden", !hasGifOnPage);
      gpBtn.textContent = sb.gifPaused ? "▶ GIFs" : "⏸ GIFs";
    }
    const pageW = syncPcSheetScale(page);
    const sorted = [...data.items].sort((a, b) => (a.z || 1) - (b.z || 1));
    const underHtml = [], overHtml = [];
    for (const it of sorted) {
      const sel = sb.open && it.id === sb.selId && sb.tab !== "draw";
      const pxW = Math.max(20, (pageW * (Number(it.size) || 14)) / 100);
      const xClamped = Math.max(2, Math.min(98, Number(it.x) || 50));
      const leftPx = (xClamped / 100) * pageW;
      const topPx = (editor.y(it) / 100) * pageW;
      let inner = "";
      if (it.type === "photo") {
        const ph = photoMap[it.photo_id];
        if (!ph) continue;
        const fr = it.frame || "polaroid";
        const cap = fr === "polaroid" && ph.caption ? `<span class="sb-frame-cap">${escHtml(ph.caption)}</span>` : "";
        const useThumb = ph.is_gif ? sb.gifPaused : true;
        inner = `<div class="sb-item-photo sb-frame-${escHtml(fr)}" style="width:${pxW.toFixed(1)}px"><img src="${photoUrl(ph.id, useThumb)}" alt="" draggable="false" />${cap}</div>`;
      } else if (it.type === "note") {
        const pinKind = it.pin || "pin";
        const pinEl = pinKind === "pin" ? SB_PIN_SVG : (pinKind === "tape" ? SB_TAPE_SVG : "");
        const fs = calcNoteFontPx(pxW, it.text || "");
        inner = `<div class="sb-item-note sb-nc-${escHtml(it.color || "butter")}" style="width:${pxW.toFixed(1)}px;font-size:${fs}px">${pinEl}<span class="sb-item-note-txt">${escHtml(it.text || "")}</span></div>`;
      } else {
        const isSvg = Boolean(SB_SVGS[it.sticker]);
        inner = isSvg
          ? `<div class="sb-item-svg" style="width:${pxW.toFixed(1)}px">${SB_SVGS[it.sticker]}</div>`
          : `<span class="sb-item-emoji" style="font-size:${(pxW * 0.88).toFixed(1)}px">${escHtml(it.sticker)}</span>`;
      }
      const handles = sel
        ? `<button type="button" class="sb-handle sb-h-rot" data-sb-act="rot" title="Ziehen zum Drehen">↻</button>`
          + `<button type="button" class="sb-handle sb-h-size" data-sb-act="size" title="Ziehen zum Skalieren">⤢</button>`
          + `<button type="button" class="sb-handle sb-h-del" data-sb-act="del" title="Entfernen">×</button>`
        : "";
      const itemHtml = `<div class="sb-item ${sel ? "selected" : ""}" data-sb-id="${escHtml(it.id)}" style="left:${leftPx.toFixed(1)}px;top:${topPx.toFixed(1)}px;z-index:${it.z || 1};transform:translate(-50%,-50%) rotate(${it.rot || 0}deg)">${inner}${handles}</div>`;
      if (it.layer === "under") underHtml.push(itemHtml);
      else overHtml.push(itemHtml);
    }
    layerUnder.innerHTML = underHtml.join("");
    layerOver.innerHTML = overHtml.join("");
  }

  function mutateSelectedSticker(fn) {
    const it = getSelectedSticker();
    if (!it) return;
    fn(it, ensureScrapbook(state.entry));
    renderScrapbook(false);
    markDirty(false);
  }

  function renderEntryTags() {
    const wrap = $("entry-tags-list");
    const tags = (state.entry && state.entry.tags) || [];
    wrap.innerHTML = tags.map((t, idx) => `
      <span class="tag-chip">#${escHtml(t)} <button type="button" data-tag-idx="${idx}" title="Entfernen">×</button></span>
    `).join("");
    wrap.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.tagIdx);
        state.entry.tags.splice(i, 1);
        renderEntryTags();
        markDirty(true);
      });
    });
  }

  // ================= Aufgaben (eigene To-Do's, optional mit Datum) =================
  async function loadTasks() {
    try {
      const r = await api().get_tasks();
      if (r && r.ok) state.tasks = r.tasks || [];
    } catch (e) {}
  }

  function taskDueChip(t) {
    if (!t.due) return "";
    const cls = !t.done && t.due < state.today ? "overdue" : (t.due === state.today ? "today" : "");
    const label = t.due === state.today ? "Heute" : (t.due === addDays(state.today, 1) ? "Morgen" : formatDateShort(t.due));
    return `<span class="due-chip ${cls}">${cls === "overdue" ? "überfällig · " : ""}${label}</span>`;
  }

  function taskRow(t, withDateEdit) {
    return `
      <div class="todo-row ${t.done ? "done" : ""}">
        <input type="checkbox" data-task-chk="${escHtml(t.id)}" ${t.done ? "checked" : ""} />
        <span class="todo-txt">${escHtml(t.text)}</span>
        ${withDateEdit ? `<input type="date" class="task-date-edit" data-task-date="${escHtml(t.id)}" value="${escHtml(t.due || "")}" title="Datum ändern (leer = ohne Datum)" />` : taskDueChip(t)}
        <button type="button" class="todo-del" data-task-del="${escHtml(t.id)}" title="Löschen">✕</button>
      </div>`;
  }

  function bindTaskRows(container) {
    container.querySelectorAll("input[data-task-chk]").forEach((cb) => {
      cb.addEventListener("change", () => changeTask(cb.dataset.taskChk, { done: cb.checked }));
    });
    container.querySelectorAll("input[data-task-date]").forEach((inp) => {
      inp.addEventListener("change", () => changeTask(inp.dataset.taskDate, { due: inp.value || "" }));
    });
    container.querySelectorAll("button[data-task-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const r = await api().delete_task(btn.dataset.taskDel);
        if (r && r.ok) { state.tasks = r.tasks; refreshTaskViews(); }
        else showToast("⚠️ " + ((r && r.error) || "Löschen fehlgeschlagen"));
      });
    });
  }

  async function changeTask(id, fields) {
    const r = await api().update_task(id, fields);
    if (r && r.ok) state.tasks = r.tasks;
    else showToast("⚠️ " + ((r && r.error) || "Ändern fehlgeschlagen"));
    refreshTaskViews();
  }

  async function addTask(text, due) {
    const r = await api().add_task(text, due || "");
    if (r && r.ok) { state.tasks = r.tasks; refreshTaskViews(); return true; }
    showToast("⚠️ " + ((r && r.error) || "Aufgabe konnte nicht gespeichert werden"));
    return false;
  }

  function refreshTaskViews() {
    renderTodayTodos();
    updateSidebarTodoBadge();
    if (state.currentView === "todos") renderTodosView();
  }

  function tasksForDay(dateStr) {
    return state.tasks.filter((t) => {
      if (t.due === dateStr) return true;
      // Am heutigen Tag auch alles Überfällige zeigen
      return dateStr === state.today && !t.done && t.due && t.due < state.today;
    }).sort((a, b) => (a.done - b.done) || (a.due || "").localeCompare(b.due || ""));
  }

  function renderTodayTodos() {
    const rList = $("today-routine-list");
    const tList = $("today-todo-list");
    const routines = (state.entry && state.entry.todos) || [];
    const tasks = state.entry ? tasksForDay(state.selectedDate) : [];
    const all = routines.length + tasks.length;
    const done = routines.filter((t) => t.done).length + tasks.filter((t) => t.done).length;
    $("today-todo-count").textContent = `${done}/${all}`;
    $("rollover-banner").classList.add("hidden");

    rList.innerHTML = routines.length ? `<div class="todo-section-title">🔁 Routinen</div>` + routines.map((t, idx) => `
      <div class="todo-row ${t.done ? "done" : ""}">
        <input type="checkbox" data-td-chk="${idx}" ${t.done ? "checked" : ""} />
        <span class="todo-txt">${escHtml(t.text)}</span>
        <button type="button" class="todo-del" data-td-del="${idx}" title="Für heute ausblenden">✕</button>
      </div>`).join("") : "";
    rList.querySelectorAll("input[data-td-chk]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.entry.todos[Number(cb.dataset.tdChk)].done = cb.checked;
        renderTodayTodos();
        updateSidebarTodoBadge();
        markDirty(true);
      });
    });
    rList.querySelectorAll("button[data-td-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const removed = state.entry.todos.splice(Number(btn.dataset.tdDel), 1)[0];
        if (removed && removed.recurring_id && !state.entry.dismissed_recurring.includes(removed.recurring_id)) {
          state.entry.dismissed_recurring.push(removed.recurring_id);
        }
        renderTodayTodos();
        markDirty(true);
      });
    });

    tList.innerHTML = (tasks.length ? `<div class="todo-section-title">📌 Aufgaben</div>` + tasks.map((t) => taskRow(t, false)).join("") : "")
      || (routines.length ? "" : `<div class="muted-small" style="padding:4px 2px;">Keine Aufgaben für diesen Tag.</div>`);
    bindTaskRows(tList);
  }


  // ================= Jährliche Ereignisse & Kalender-Import (v2.5) =================
  const EV_ICONS = { birthday: "🎂", anniversary: "❤️", holiday: "🌴", milestone: "⭐", event: "📅" };
  function isLeapYear(y) { return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0); }

  async function loadEvents() {
    try {
      const r = await api().get_events();
      if (r && r.ok) state.events = r.events || [];
    } catch (e) {}
  }

  function eventsForDate(isoStr) {
    if (!isoStr || !state.events.length) return [];
    const yr = Number(isoStr.slice(0, 4));
    const mmdd = isoStr.slice(5);
    const out = [];
    for (const ev of state.events) {
      if (!ev || !ev.date) continue;
      if (ev.yearly) {
        const evMmdd = ev.date.slice(5);
        const matchExact = evMmdd === mmdd;
        const matchLeap = evMmdd === "02-29" && !isLeapYear(yr) && mmdd === "02-28";
        if (matchExact || matchLeap) {
          const sy = Number(ev.start_year) || 0;
          const years = sy && yr >= sy ? (yr - sy) : 0;
          out.push({ ...ev, years, leapNote: matchLeap });
        }
      } else {
        const end = ev.end_date && ev.end_date >= ev.date ? ev.end_date : ev.date;
        if (isoStr >= ev.date && isoStr <= end) {
          out.push({ ...ev, years: 0, leapNote: false });
        }
      }
    }
    return out;
  }

  function eventDisplayTitle(ev) {
    const ico = EV_ICONS[ev.category] || "📅";
    let label = `${ico} ${ev.title}`;
    if (ev.years > 0) {
      if (ev.category === "birthday") label += ` (${ev.years})`;
      else if (ev.category === "anniversary") label += ` (${ev.years}. Jahr)`;
      else label += ` (${ev.years} J.)`;
    }
    if (ev.leapNote) label += " · 29.02.";
    return label;
  }

  function upcomingEvents(fromIso, daysAhead = 14) {
    if (!fromIso || !state.events.length) return [];
    const found = [];
    for (let d = 1; d <= daysAhead; d++) {
      const target = addDays(fromIso, d);
      for (const ev of eventsForDate(target)) {
        found.push({ ...ev, targetDate: target, inDays: d });
      }
    }
    return found;
  }

  function renderDayEvents() {
    const banner = $("events-banner");
    const upBox = $("upcoming-events");
    if (!banner || !upBox) return;
    const todayEvs = eventsForDate(state.selectedDate);
    if (!todayEvs.length) {
      banner.classList.add("hidden");
      banner.innerHTML = "";
    } else {
      banner.classList.remove("hidden");
      banner.innerHTML = todayEvs.map((ev, i) => `
        <div class="ev-banner-row">
          <div class="ev-banner-main">
            <strong>${escHtml(eventDisplayTitle(ev))}</strong>
            ${ev.yearly ? `<span class="ev-badge">Jedes Jahr</span>` : ""}
            ${ev.end_date && ev.end_date > ev.date ? `<span class="ev-badge">${formatDateShort(ev.date)} – ${formatDateShort(ev.end_date)}</span>` : ""}
          </div>
          <button type="button" class="btn-soft btn-sm" data-ev-insert="${i}">+ Ins Tagebuch</button>
        </div>
      `).join("");
      banner.querySelectorAll("[data-ev-insert]").forEach((b) => {
        b.addEventListener("click", () => {
          const ev = todayEvs[Number(b.dataset.evInsert)];
          if (!ev) return;
          const ta = $("entry-body");
          const line = eventDisplayTitle(ev);
          ta.setRangeText((ta.value ? "\n\n" : "")+`${line}\n`, ta.value.length, ta.value.length,"end");
          spellTextChanged();
          ta.focus();
          updateWordCounter();
          markDirty(false);
          showToast("🎉 Ins Tagebuch übernommen");
        });
      });
    }

    const up = state.selectedDate === state.today ? upcomingEvents(state.today, 14) : [];
    if (!up.length) {
      upBox.classList.add("hidden");
      upBox.innerHTML = "";
    } else {
      upBox.classList.remove("hidden");
      upBox.innerHTML = `<span>🗓️ Bald anstehend:</span>` + up.slice(0, 6).map((ev) => `
        <button type="button" class="upcoming-chip" data-ev-jump="${ev.targetDate}" title="${formatDateShort(ev.targetDate)}">
          ${ev.inDays === 1 ? "Morgen" : `in ${ev.inDays} Tagen`}: ${escHtml(eventDisplayTitle(ev))}
        </button>
      `).join("");
      upBox.querySelectorAll("[data-ev-jump]").forEach((b) => {
        b.addEventListener("click", () => openDate(b.dataset.evJump));
      });
    }
  }

  function renderEventsPanel() {
    const listEl = $("events-list");
    const upBox = $("events-upcoming-box");
    if (!listEl || !upBox) return;
    const up = upcomingEvents(state.today, 14);
    const todayEvs = eventsForDate(state.today).map((e) => ({ ...e, targetDate: state.today, inDays: 0 }));
    const soon = todayEvs.concat(up);
    if (soon.length) {
      upBox.classList.remove("hidden");
      upBox.innerHTML = `<strong>🔔 Nächste 14 Tage:</strong> ` + soon.slice(0, 8).map((e) =>
        `${e.inDays === 0 ? "<b>Heute</b>" : (e.inDays === 1 ? "Morgen" : `in ${e.inDays} T.`)}: ${escHtml(eventDisplayTitle(e))}`
      ).join(" · ");
    } else {
      upBox.classList.add("hidden");
      upBox.innerHTML = "";
    }

    if (!state.events.length) {
      listEl.innerHTML = `<div class="muted-small">Noch keine Ereignisse gespeichert. Lege oben Geburtstage/Jahrestage an oder importiere eine .ics-Kalenderdatei.</div>`;
      return;
    }
    const sorted = [...state.events].sort((a, b) => {
      if (Boolean(a.yearly) !== Boolean(b.yearly)) return a.yearly ? -1 : 1;
      return (a.yearly ? a.date.slice(5) : a.date).localeCompare(b.yearly ? b.date.slice(5) : b.date);
    });
    listEl.innerHTML = sorted.map((ev) => {
      const ico = EV_ICONS[ev.category] || "📅";
      const dateTxt = ev.yearly
        ? `Jedes Jahr am ${ev.date.slice(8, 10)}.${ev.date.slice(5, 7)}.${ev.start_year ? ` (seit ${ev.start_year})` : ""}`
        : (ev.end_date && ev.end_date > ev.date ? `${formatDateShort(ev.date)} – ${formatDateShort(ev.end_date)}` : formatDateShort(ev.date));
      const srcTxt = ev.calendar_name ? ` · ${escHtml(ev.calendar_name)}` : "";
      return `
        <div class="event-row">
          <div class="event-row-left">
            <span class="event-ico">${ico}</span>
            <div>
              <strong>${escHtml(ev.title)}</strong>
              <div class="event-meta">${escHtml(dateTxt)}${srcTxt}</div>
            </div>
          </div>
          <button type="button" class="todo-del" data-ev-del="${escHtml(ev.id)}" title="Entfernen">✕</button>
        </div>`;
    }).join("");
    listEl.querySelectorAll("[data-ev-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        const r = await api().delete_event(b.dataset.evDel);
        if (r && r.ok) {
          state.events = r.events || [];
          renderEventsPanel();
          renderDayEvents();
          renderMiniCalendar();
          renderFullCalendar();
          showToast("Ereignis entfernt");
        }
      });
    });
  }

  function renderMiniCalendar() {
    const y = state.miniCalYear;
    const m = state.miniCalMonth;
    $("mini-cal-title").textContent = `${MONTH_NAMES[m - 1]} ${y}`;

    const first = new Date(y, m - 1, 1);
    const startOffset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();

    let html = "";
    for (let i = 0; i < startOffset; i++) {
      html += `<div class="mini-day empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const meta = state.index[iso];
      let dotColor = "transparent";
      if (hasContent(meta)) {
        dotColor = (MOOD_SVGS[meta.mood] && MOOD_SVGS[meta.mood].color) || "#c4747e";
      }
      const dayEvs = eventsForDate(iso);
      const cls = [
        "mini-day",
        iso === state.today ? "today" : "",
        iso === state.selectedDate ? "selected" : "",
        dayEvs.length ? "has-event" : ""
      ].filter(Boolean).join(" ");
      html += `
        <button type="button" class="${cls}" data-cal-date="${iso}">
          <span>${d}</span>
          <span class="mini-dot" style="background:${dotColor}"></span>
        </button>
      `;
    }
    const grid = $("mini-cal-grid");
    grid.innerHTML = html;
    grid.querySelectorAll("button[data-cal-date]").forEach((b) => {
      b.addEventListener("click", () => openDate(b.dataset.calDate));
    });
  }

  // ================= Rechtschreibung (Windows-Wörterbuch, lokal) =================
  const spell = { on: false, available: null, info: null, errors: [], timer: null, seq: 0, ignored: new Set(), menuFor: null };

  async function applySpellSetting() {
    if (spell.available === null) {
      spell.available = false;
      try {
        spell.info = await api().spell_status();
        spell.available = !!(spell.info && spell.info.available);
      } catch (e) {
        spell.available = null; // Schnittstelle noch nicht bereit – später erneut versuchen
        return;
      }
    }
    const want = (state.settings || {}).spellcheck !== false;
    spell.on = spell.available && want;
    const st = $("spell-status");
    if (st) {
      st.textContent = !want ? "" : spell.available
        ? `Aktiv (${spell.info.language}). Rechtsklick auf ein rot unterstrichenes Wort zeigt Vorschläge.`
        : "⚠️ " + ((spell.info && spell.info.error) || "Nicht verfügbar.");
    }
    if (!spell.on) { spell.errors = []; renderSpell(); }
    else scheduleSpell(80);
  }

  function spellTextChanged() {
    autoGrowPcBody();
    spell.errors = [];
    renderSpell();
    closeSpellMenu();
    if (spell.on) scheduleSpell(700);
  }

  function scheduleSpell(ms) {
    clearTimeout(spell.timer);
    spell.timer = setTimeout(runSpell, ms);
  }

  async function runSpell() {
    if (!spell.on || !state.unlocked || !state.entry) return;
    const ta = $("entry-body");
    const text = ta.value;
    if (!text.trim()) { spell.errors = []; renderSpell(); return; }
    const my = ++spell.seq;
    let res = null;
    try { res = await api().spell_check(text); } catch (e) { return; }
    if (my !== spell.seq || ta.value !== text || !res || !res.ok) return; // inzwischen weitergetippt
    spell.errors = (res.errors || []).filter(([s, l]) => !spell.ignored.has(text.substr(s, l).toLocaleLowerCase()));
    renderSpell();
  }

  // Zeichnet die Ebene hinter dem Schreibfeld: Formatierung (falls an) + Rechtschreib-Wellen
  function renderSpell(){
    spell.lastRendered=$("entry-body").value;
    editor.format(state.settings?.live_format!==false,spell.on?spell.errors:[]);
  }
  function autoGrowPcBody(){editor.queueMeasure()}
  function syncSpellBox(){editor.queueMeasure()}

  function closeSpellMenu() {
    const m = $("spell-menu");
    if (m && !m.classList.contains("hidden")) { m.classList.add("hidden"); m.innerHTML = ""; }
    spell.menuFor = null;
  }

  function onSpellContextMenu(ev) {
    if (!spell.on || !spell.errors.length) return;
    const ta = $("entry-body");
    const pos = ta.selectionStart;
    const hit = spell.errors.find(([s, l]) => pos >= s && pos <= s + l);
    if (!hit) return;
    ev.preventDefault();
    openSpellMenu(hit, ev.clientX, ev.clientY);
  }

  async function openSpellMenu(hit, x, y) {
    const ta = $("entry-body");
    const [s, l] = hit;
    const word = ta.value.substr(s, l);
    const m = $("spell-menu");
    spell.menuFor = { s, l, word };
    m.innerHTML = `<div class="muted">Suche Vorschläge für „${escHtml(word)}“ …</div>`;
    m.style.left = Math.min(x, window.innerWidth - 290) + "px";
    m.style.top = Math.min(y, window.innerHeight - 280) + "px";
    m.classList.remove("hidden");
    let sugg = [];
    try { sugg = ((await api().spell_suggest(word)) || {}).suggestions || []; } catch (e) { /* keine */ }
    if (!spell.menuFor || spell.menuFor.s !== s || spell.menuFor.word !== word) return;
    m.innerHTML =
      (sugg.length ? sugg.map((w, i) => `<button class="sug" data-i="${i}">${escHtml(w)}</button>`).join("")
                   : `<div class="muted">Keine Vorschläge</div>`) +
      `<hr><button data-act="add">📖 „${escHtml(word)}“ ins Wörterbuch</button>` +
      `<button data-act="ignore">Hier ignorieren</button>`;
    m.querySelectorAll("button.sug").forEach((b) => b.addEventListener("click", () => replaceSpellWord(s, l, word, sugg[Number(b.dataset.i)])));
    m.querySelector('[data-act="add"]').addEventListener("click", async () => {
      closeSpellMenu();
      const res = await api().spell_add_word(word);
      if (res && res.ok && res.settings) {
        state.settings = { ...state.settings, ...res.settings };
        renderSpellWords();
        spell.errors = spell.errors.filter(([a, b]) => ta.value.substr(a, b).toLocaleLowerCase() !== word.toLocaleLowerCase());
        renderSpell();
        showToast(`📖 „${word}“ gemerkt (verschlüsselt im Tagebuch)`);
      } else showToast("⚠️ " + ((res && res.error) || "Konnte nicht gespeichert werden"));
    });
    m.querySelector('[data-act="ignore"]').addEventListener("click", () => {
      closeSpellMenu();
      spell.ignored.add(word.toLocaleLowerCase());
      spell.errors = spell.errors.filter(([a, b]) => ta.value.substr(a, b).toLocaleLowerCase() !== word.toLocaleLowerCase());
      renderSpell();
    });
  }

  function replaceSpellWord(s, l, word, repl) {
    closeSpellMenu();
    const ta = $("entry-body");
    if (!repl || ta.readOnly || ta.value.substr(s, l) !== word) return;
    ta.focus();
    ta.setRangeText(repl, s, s + l, "end");
    updateWordCounter();
    markDirty(false);
    spellTextChanged();
  }

  function renderSpellWords() {
    const box = $("spell-words-box");
    if (!box) return;
    const words = ((state.settings || {}).spell_words || []).filter((w) => typeof w === "string");
    box.classList.toggle("hidden", !words.length || (state.settings || {}).spellcheck === false);
    box.innerHTML = words.length
      ? `<small class="muted-small" style="width:100%;">Deine eigenen Wörter:</small>` +
        words.map((w, i) => `<span>${escHtml(w)}<button data-i="${i}" title="Entfernen">×</button></span>`).join("")
      : "";
    box.querySelectorAll("button").forEach((b) => b.addEventListener("click", async () => {
      const w = words[Number(b.dataset.i)];
      const res = await api().spell_remove_word(w);
      if (res && res.ok && res.settings) {
        state.settings = { ...state.settings, ...res.settings };
        renderSpellWords();
        scheduleSpell(50);
      }
    }));
  }

  function applyTextFormat(kind) {
    const ta = $("entry-body");
    if(ta.disabled||ta.readOnly)return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const sel = ta.value.slice(start, end);
    let rep = sel;
    if (kind === "bold") rep = `**${sel || "fetter Text"}**`;
    else if (kind === "italic") rep = `*${sel || "kursiver Text"}*`;
    else if (kind === "list") rep = (sel ? sel.split("\n").map((l) => `• ${l}`).join("\n") : "• ");
    else if (kind === "quote") rep = `> ${sel || "Zitat oder Gedanke"}`;
    else if (kind === "heading") rep = `## ${sel || "Überschrift"}`;

    ta.setRangeText(rep, start, end, "end");
    ta.focus();
    updateWordCounter();
    markDirty(false);
    spellTextChanged();
  }

  function renderFullCalendar() {
    const y = state.fullCalYear;
    const m = state.fullCalMonth;
    $("cal-month-label").textContent = `${MONTH_NAMES[m - 1]} ${y}`;

    const first = new Date(y, m - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();

    let html = "";
    for (let i = 0; i < offset; i++) html += `<div class="cal-cell empty"></div>`;

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const meta = state.index[iso];
      const moodInfo = meta && MOOD_SVGS[meta.mood];
      const moodDot = moodInfo ? `<span title="${moodInfo.label}" style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${moodInfo.color};"></span>` : "";
      const snippet = meta ? (meta.highlight || meta.title || meta.preview || "") : "";
      const badges = [];
      const dayEvs = eventsForDate(iso);
      if (dayEvs.length) {
        const firstEv = dayEvs[0];
        const ico = EV_ICONS[firstEv.category] || "📅";
        const extra = dayEvs.length > 1 ? ` +${dayEvs.length - 1}` : "";
        badges.push(`<span class="cal-pill cal-pill-ev" title="${escHtml(dayEvs.map(eventDisplayTitle).join(" · "))}">${ico} ${escHtml(firstEv.title.slice(0, 12))}${extra}</span>`);
      }
      if (meta && meta.favorite) badges.push(`<span class="cal-pill">★</span>`);
      if (meta && meta.photo_count > 0) badges.push(`<span class="cal-pill">📷 ${meta.photo_count}</span>`);
      if (meta && meta.todo_total > 0) badges.push(`<span class="cal-pill">✓ ${meta.todo_done}/${meta.todo_total}</span>`);

      html += `
        <div class="cal-cell ${iso === state.today ? "today" : ""}" data-jump-date="${iso}">
          <div class="cal-cell-top"><span>${d}</span>${moodDot}</div>
          <div class="cal-snippet">${escHtml(snippet)}</div>
          <div class="cal-badges">${badges.join("")}</div>
        </div>
      `;
    }
    const grid = $("full-cal-grid");
    grid.innerHTML = html;
    grid.querySelectorAll(".cal-cell[data-jump-date]").forEach((el) => {
      el.addEventListener("click", async () => {
        await openDate(el.dataset.jumpDate);
        switchView("today");
      });
    });
    renderEventsPanel();
  }

  async function renderWeekView() {
    const res = await api().get_week_overview(state.weekRefDate || state.today);
    if (!res || !res.ok) { handleApiFailure(res); return; }

    $("week-label").textContent = `KW ${res.week_number} · ${res.iso_year}`;
    $("week-range-sub").textContent = `${formatDateShort(res.start_date)} – ${formatDateShort(res.end_date)}`;

    const st = res.stats;
    $("week-stats-row").innerHTML = `
      <div class="kpi-box"><div class="kpi-label">Einträge</div><div class="kpi-val">${st.entries} / 7</div></div>
      <div class="kpi-box"><div class="kpi-label">Geschriebene Wörter</div><div class="kpi-val">${st.words}</div></div>
      <div class="kpi-box"><div class="kpi-label">To-Do's erledigt</div><div class="kpi-val">${st.todos_done} / ${st.todos_total}</div></div>
    `;

    const grid = $("week-cards-grid");
    grid.innerHTML = res.days.map((day) => {
      const m = day.meta;
      const mood = m && MOOD_SVGS[m.mood];
      const moodBadge = mood ? `<span style="padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:700;background:${mood.color};color:#3d312c;">${mood.label}</span>` : "";
      const hl = m && m.highlight ? `<div class="week-hl">✨ ${escHtml(m.highlight)}</div>` : "";
      const prev = m && (m.title || m.preview) ? `<div class="week-preview">${escHtml(m.title ? m.title + " — " : "")}${escHtml(m.preview || "")}</div>` : `<div class="muted-small">Noch kein Eintrag – klicke zum Schreiben.</div>`;
      const todosInfo = m && m.todo_total ? `<div class="muted-small" style="margin-top:auto;">✓ To-Do's: ${m.todo_done}/${m.todo_total}</div>` : "";

      return `
        <div class="week-day-card ${day.is_today ? "today" : ""}" data-jump-date="${day.date}">
          <div class="week-day-head">
            <div>
              <div class="week-day-name">${WEEKDAY_LONG[day.weekday]}</div>
              <div class="week-day-date">${formatDateShort(day.date)}</div>
            </div>
            ${moodBadge}
          </div>
          ${hl}
          ${prev}
          ${todosInfo}
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".week-day-card").forEach((el) => {
      el.addEventListener("click", async () => {
        await openDate(el.dataset.jumpDate);
        switchView("today");
      });
    });
  }

  async function renderMonthView() {
    const res = await api().get_month_overview(state.monthViewYear, state.monthViewMonth);
    if (!res || !res.ok) { handleApiFailure(res); return; }

    $("month-label").textContent = `${MONTH_NAMES[res.month - 1]} ${res.year}`;
    const st = res.stats;
    $("month-kpi-row").innerHTML = `
      <div class="kpi-box"><div class="kpi-label">Einträge</div><div class="kpi-val">${st.entries}</div></div>
      <div class="kpi-box"><div class="kpi-label">Schreib-Streak</div><div class="kpi-val">🔥 ${st.streak} Tage</div></div>
      <div class="kpi-box"><div class="kpi-label">Wörter</div><div class="kpi-val">${st.words}</div></div>
      <div class="kpi-box"><div class="kpi-label">To-Do's</div><div class="kpi-val">${st.todos_done} / ${st.todos_total}</div></div>
      <div class="kpi-box"><div class="kpi-label">Fotos</div><div class="kpi-val">📷 ${st.photos}</div></div>
    `;

    const maxMood = Math.max(1, ...Object.values(st.mood_counts || {}));
    const sortedBars = Object.entries(MOOD_SVGS).sort((a, b) => (s.mood_counts[b[0]] || 0) - (s.mood_counts[a[0]] || 0));
    const hasAnyMood = sortedBars.some(([k]) => (s.mood_counts[k] || 0) > 0);
    const shownBars = hasAnyMood ? sortedBars.filter(([k]) => (s.mood_counts[k] || 0) > 0) : sortedBars.slice(0, 6);
        $("month-mood-bars").innerHTML = shownBars.map(([k, info]) => {
      const cnt = (st.mood_counts && st.mood_counts[k]) || 0;
      const pct = Math.round((cnt / maxMood) * 100);
      return `
        <div class="mood-bar-row">
          <span class="mood-bar-name">${info.label}</span>
          <div class="mood-bar-track"><div class="mood-bar-fill" style="width:${pct}%;background:${info.color}"></div></div>
          <span class="mood-bar-cnt">${cnt}</span>
        </div>
      `;
    }).join("");

    const hm = $("month-heatmap");
    let hmHtml = "";
    for (let i = 0; i < res.first_weekday; i++) hmHtml += `<div></div>`;
    res.days.forEach((cell) => {
      const mood = cell.meta && MOOD_SVGS[cell.meta.mood];
      const bg = mood ? mood.color : (cell.meta ? "var(--accent-soft)" : "var(--bg-soft)");
      const fg = mood ? "#3d312c" : "var(--text-main)";
      hmHtml += `<div class="heat-cell" style="background:${bg};color:${fg}" title="${formatDateShort(cell.date)}${mood ? " · " + mood.label : ""}" data-jump-date="${cell.date}">${cell.day}</div>`;
    });
    hm.innerHTML = hmHtml;
    hm.querySelectorAll(".heat-cell").forEach((el) => {
      el.addEventListener("click", async () => {
        await openDate(el.dataset.jumpDate);
        switchView("today");
      });
    });

    const hlBox = $("month-highlights-list");
    if (!res.highlights.length && !res.favorites.length) {
      hlBox.innerHTML = `<div class="muted-small">Noch keine Highlights oder Favoriten in diesem Monat gespeichert.</div>`;
    } else {
      const combined = [
        ...res.highlights.map((h) => ({ date: h.date, text: h.highlight, fav: false })),
        ...res.favorites.filter((f) => !res.highlights.some((h) => h.date === f.date)).map((f) => ({ date: f.date, text: f.title || f.preview || "Favoriten-Tag", fav: true })),
      ].sort((a, b) => b.date.localeCompare(a.date));

      hlBox.innerHTML = combined.map((it) => `
        <div class="hl-item" data-jump-date="${it.date}">
          <div class="hl-item-date">${formatDateShort(it.date)} ${it.fav ? "★" : "✨"}</div>
          <div>${escHtml(it.text)}</div>
        </div>
      `).join("");
      hlBox.querySelectorAll(".hl-item").forEach((el) => {
        el.addEventListener("click", async () => {
          await openDate(el.dataset.jumpDate);
          switchView("today");
        });
      });
    }
  }

  async function renderTodosView() {
    const res = await api().get_all_todos();
    if (!res || !res.ok) { handleApiFailure(res); return; }
    state.tasks = res.tasks || [];
    const open = state.tasks.filter((t) => !t.done);
    const done = state.tasks.filter((t) => t.done).sort((a, b) => (b.done_at || "").localeCompare(a.done_at || ""));
    $("all-open-count").textContent = String(open.length);
    $("all-done-count").textContent = String(done.length);

    const groups = [
      ["⚠️ Überfällig", "overdue", open.filter((t) => t.due && t.due < state.today)],
      ["Heute", "", open.filter((t) => t.due === state.today)],
      ["Demnächst", "", open.filter((t) => t.due && t.due > state.today)],
      ["Ohne Datum", "", open.filter((t) => !t.due)],
    ];
    const openEl = $("all-open-todos");
    openEl.innerHTML = groups.filter((g) => g[2].length).map(([title, cls, items]) =>
      `<div class="task-group-title ${cls}">${title}</div>` +
      items.sort((a, b) => (a.due || "").localeCompare(b.due || "")).map((t) => taskRow(t, true)).join("")
    ).join("") || `<div class="muted-small">Alles erledigt! Keine offenen Aufgaben. 🎉</div>`;
    const doneEl = $("all-done-todos");
    doneEl.innerHTML = done.slice(0, 100).map((t) => taskRow(t, false)).join("");
    bindTaskRows(openEl);
    bindTaskRows(doneEl);
    updateSidebarTodoBadge();
    renderRecurringList(res.recurring || []);
  }

  let cachedRecurring = [];
  function renderRecurringList(items) {
    cachedRecurring = items;
    const freqLabels = { daily: "Täglich", weekdays: "Mo–Fr", weekends: "Sa–So", weekly: "Wöchentlich" };
    const box = $("recurring-list");
    if (!items.length) {
      box.innerHTML = `<div class="muted-small">Noch keine wiederkehrenden Routinen angelegt.</div>`;
      return;
    }
    box.innerHTML = items.map((r, idx) => {
      const f = r.freq === "weekly" ? `Jeden ${WEEKDAY_LONG[r.weekday || 0]}` : (freqLabels[r.freq] || r.freq);
      return `
        <div class="rec-item">
          <div>
            <strong>${escHtml(r.text)}</strong>
            <div class="muted-small">${f}</div>
          </div>
          <button class="todo-del" data-rec-del="${idx}" title="Entfernen">✕</button>
        </div>
      `;
    }).join("");
    box.querySelectorAll("button[data-rec-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        cachedRecurring.splice(Number(btn.dataset.recDel), 1);
        await api().save_recurring_todos(cachedRecurring);
        renderRecurringList(cachedRecurring);
        showToast("Routine entfernt");
      });
    });
  }

  async function runSearch() {
    const q = $("search-main-input").value;
    const mood = $("search-mood-filter").value;
    const favOnly = $("search-fav-only").checked;
    const photoOnly = $("search-photo-only").checked;

    const res = await api().search_entries(q, mood, state.searchTag, favOnly, photoOnly);
    if (!res || !res.ok) { handleApiFailure(res); return; }

    const cloud = $("search-tags-cloud");
    cloud.innerHTML = (res.tags || []).map((t) => `
      <button type="button" class="cloud-tag ${state.searchTag.toLowerCase() === t.name.toLowerCase() ? "active" : ""}" data-cloud-tag="${escHtml(t.name)}">#${escHtml(t.name)} (${t.count})</button>
    `).join("");
    cloud.querySelectorAll(".cloud-tag").forEach((b) => {
      b.addEventListener("click", () => {
        const tg = b.dataset.cloudTag;
        state.searchTag = state.searchTag.toLowerCase() === tg.toLowerCase() ? "" : tg;
        runSearch();
      });
    });

    const list = $("search-results-list");
    if (!res.results.length) {
      list.innerHTML = `<div class="panel-card muted-small">Keine passenden Einträge gefunden.</div>`;
      return;
    }

    list.innerHTML = res.results.map((r) => {
      const mInfo = MOOD_SVGS[r.mood];
      const moodTag = mInfo ? `<span style="padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:${mInfo.color};color:#3d312c;">${mInfo.label}</span>` : "";
      return `
        <div class="search-result-card" data-jump-date="${r.date}">
          <div class="sr-head">
            <span class="sr-date">${formatDateHuman(r.date)} ${r.favorite ? "★" : ""}</span>
            <div>${moodTag} ${r.photo_count ? `<span class="cal-pill">📷 ${r.photo_count}</span>` : ""}</div>
          </div>
          ${r.title ? `<div class="sr-title">${escHtml(r.title)}</div>` : ""}
          <div class="sr-snippet">${escHtml(r.snippet || r.highlight || "")}</div>
        </div>
      `;
    }).join("");

    list.querySelectorAll(".search-result-card").forEach((el) => {
      el.addEventListener("click", async () => {
        await openDate(el.dataset.jumpDate);
        switchView("today");
      });
    });
  }

  async function loadBackupsList() {
    const res = await api().list_backups();
    $("data-dir-label").textContent = state.dataDir;
    const box = $("backups-list");
    const items = (res && res.backups) || [];
    if (!items.length) {
      box.innerHTML = `<div class="muted-small">Noch keine automatischen Backups vorhanden.</div>`;
      return;
    }
    box.innerHTML = items.map((b) => `
      <div class="backup-row">
        <span>📦 ${escHtml(b.filename)}</span>
        <span class="muted-small">${b.mtime} · ${b.size_kb} KB</span>
      </div>
    `).join("");
  }

  async function copySecret(text) {
    let res = null;
    try { res = await api().copy_secret(text); } catch (e) {}
    if (res && res.ok) {
      showToast("📋 Kopiert – nicht im Zwischenablage-Verlauf, wird in 60 Sek. automatisch geleert");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast("📋 Kopiert – bitte Zwischenablage danach leeren (Win+V prüfen)");
      setTimeout(() => { navigator.clipboard.writeText("").catch(() => {}); }, 60000);
    } catch (e) {
      showToast("Kopieren nicht möglich – bitte abschreiben");
    }
  }

  async function importBackupFlow(fromApp) {
    const sure = await askConfirm(
      "Backup wiederherstellen?",
      "Dein <b>aktuelles Tagebuch wird durch das Backup ersetzt</b>. Vorher wird automatisch eine Sicherung des jetzigen Stands in <code>exports/</code> angelegt.<br><br>Zum Entsperren brauchst du danach das Passwort, das <b>zum Zeitpunkt des Backups</b> galt.",
      "Backup auswählen", true);
    if (!sure) return;
    if (fromApp) {
      const saved = await saveEverything();
      if (!saved) return showToast("⚠️ Abgebrochen: Aktuelle Änderungen konnten nicht gespeichert werden.");
    }
    const res = await api().import_backup_dialog();
    if (res && res.ok) {
      if (state.unlocked) {
        cancelUpdate();
    state.unlocked = false; Worlds.stop();
        state.entry = null;
        state.isDirty = false;
        state.retryQueue = {};
        if (state.autoLockInterval) { clearInterval(state.autoLockInterval); state.autoLockInterval = null; }
        wipeDecryptedDom();
        $("app-shell").classList.add("hidden");
        $("auth-screen").classList.remove("hidden");
      }
      setRemember({ supported: state.remember.supported, active: false });
      showAuthPane("unlock");
      $("unlock-pw").value = "";
      $("unlock-pw").focus();
      showToast("📥 Backup wiederhergestellt – bitte mit dem Backup-Passwort entsperren" +
        (res.pre_import_backup ? ` (alter Stand gesichert: ${res.pre_import_backup})` : ""));
    } else if (res && res.error) {
      showToast("⚠️ " + res.error);
    }
  }

  function fmtAgo(ts) {
    if (!ts) return "noch nie";
    const sec = Math.max(0, Math.round(Date.now() / 1000 - ts));
    if (sec < 90) return "gerade eben";
    if (sec < 3600) return `vor ${Math.round(sec / 60)} Min.`;
    if (sec < 86400) return `vor ${Math.round(sec / 3600)} Std.`;
    return `vor ${Math.round(sec / 86400)} Tag(en)`;
  }

  async function loadBgPanel() {
    let o = null;
    try { o = await api().get_pc_options(); } catch (e) {}
    if (!o || !o.ok || !o.supported) { $("bg-panel").classList.add("hidden"); return; }
    $("bg-panel").classList.remove("hidden");
    $("bg-keep").checked = !!o.keep_running;
    $("bg-autostart").checked = !!o.autostart;
    $("btn-quit-app").classList.toggle("hidden", !o.keep_running);
    let hint = "";
    if (o.keep_running) {
      hint = o.tray
        ? "Wieder öffnen: Doppelklick auf das CozyDiary-Symbol unten rechts in der Taskleiste (ggf. unter ˄) – oder CozyDiary einfach nochmal starten."
        : "Wieder öffnen: CozyDiary einfach nochmal starten (Verknüpfung oder EXE).";
      let st = null;
      try { st = await api().sync_status(); } catch (e) {}
      if (st && st.available !== false && !st.enabled) hint += " Tipp: Der Handy-Sync ist noch aus – erst damit bringt der Hintergrund-Betrieb etwas.";
    }
    $("bg-hint").textContent = hint;
  }

  async function saveBgOptions(keep, auto) {
    const res = await api().set_pc_options(keep, auto);
    if (!res || !res.ok) showToast("⚠️ " + ((res && res.error) || "Konnte nicht gespeichert werden"));
    else if (res.autostart) showToast("🌙 CozyDiary startet ab jetzt mit Windows – unsichtbar im Hintergrund");
    else if (res.keep_running) showToast("🌙 CozyDiary läuft nach dem Schließen im Hintergrund weiter");
    else showToast("CozyDiary beendet sich wieder ganz beim Schließen");
    loadBgPanel();
  }

  async function loadSyncPanel() {
    let st = null;
    try { st = await api().sync_status(); } catch (e) {}
    if (!st || st.available === false) {
      $("sync-panel").classList.add("hidden");
      return;
    }
    $("sync-panel").classList.remove("hidden");
    $("sync-enabled").checked = Boolean(st.enabled);
    $("sync-active-box").classList.toggle("hidden", !st.running);
    let txt = "Aus – es ist kein Netzwerk-Port geöffnet.";
    if (st.enabled && st.running) {
      txt = `🟢 Aktiv · erreichbar unter ${(st.hosts || []).join(", ") || "diesem PC"} (Port ${st.port})`;
    } else if (st.enabled) {
      txt = "🔴 Aktiviert, aber nicht gestartet" + (st.error ? ": " + st.error : "");
    }
    $("sync-status-text").textContent = txt;
    const app = st.app || {};
    $("sync-app-info").textContent = app.available
      ? `📦 Handy-App ${app.version_name} liegt bereit – gekoppelte Handys bekommen sie beim nächsten Abgleich als Update angeboten.`
      : "📦 Noch keine Handy-App gebaut („APK bauen.bat“ im CozyDiary-Ordner).";
    const devs = st.devices || [];
    $("sync-devices").innerHTML = devs.length ? devs.map((d) => `
      <div class="sync-device">
        <span>📱 <b>${escHtml(d.name)}</b> <span class="muted-small">· zuletzt abgeglichen ${fmtAgo(d.last_seen)}</span></span>
        <button class="btn-soft btn-sm" data-unpair="${escHtml(d.id)}" data-name="${escHtml(d.name)}">Entfernen</button>
      </div>`).join("") : `<div class="muted-small">Noch kein Handy gekoppelt.</div>`;
    $("sync-devices").querySelectorAll("button[data-unpair]").forEach((b) => {
      b.addEventListener("click", async () => {
        const sure = await askConfirm("Gerät entfernen?",
          `<b>${escHtml(b.dataset.name)}</b> kann sich danach nicht mehr mit diesem PC abgleichen. Die Einträge auf dem Handy bleiben dort erhalten.`,
          "Entfernen", true);
        if (!sure) return;
        await api().sync_remove_device(b.dataset.unpair);
        loadSyncPanel();
      });
    });
  }

  function closePairModal() {
    $("pair-modal").classList.add("hidden");
    $("pair-qr").innerHTML = "";
    $("pair-code").textContent = "";
    if (state.pairTimer) { clearInterval(state.pairTimer); state.pairTimer = null; }
  }

  // ---------- Verbindung prüfen (Windows-Firewall / Netzwerkprofil) ----------
  async function runNetCheck(target, quiet) {
    const box = $(target);
    if (!quiet) { box.classList.remove("hidden"); box.innerHTML = "🔍 Prüfe Windows-Firewall und Netzwerk …"; }
    let d = null;
    try { d = await api().sync_net_check(); } catch (e) {}
    if (!d || !d.ok) {
      if (quiet) return;
      box.innerHTML = "⚠️ " + escHtml((d && d.error) || "Prüfung nicht möglich.");
      return;
    }
    const pr = d.problems || [];
    if (quiet && !pr.length) { box.classList.add("hidden"); return; }
    box.classList.remove("hidden");
    const nets = (d.profiles || []).map((p) => {
      const pub = String(p.category).toLowerCase() === "public";
      return `<div class="net-row">${pub ? "⚠️" : "✅"} Netzwerk „${escHtml(p.name || p.alias || "?")}“: ${pub ? "<b>Öffentlich</b> – Windows lässt das Handy dann nicht durch" : "Privat"}</div>`;
    }).join("");
    const rows = [
      nets || `<div class="net-row">ℹ️ Kein aktives Netzwerk gefunden.</div>`,
      d.blocked && d.blocked.length
        ? `<div class="net-row">⚠️ Die Windows-Firewall <b>blockiert CozyDiary</b> (z. B. weil die Firewall-Abfrage weggeklickt wurde).</div>` : "",
      pr.includes("no_rule") ? `<div class="net-row">⚠️ Für den Handy-Sync gibt es noch <b>keine Firewall-Freigabe</b>.</div>`
        : (d.firewall_on && d.firewall_on.length ? `<div class="net-row">✅ Firewall-Freigabe für den Handy-Sync vorhanden.</div>` : ""),
    ].join("");
    box.innerHTML = rows + (pr.length
      ? `<button class="btn-primary btn-sm" data-netfix="1">🛠 Jetzt beheben</button>`
      : `<div class="net-row" style="margin-top:6px;">👍 Von Windows-Seite ist alles frei. Klappt es trotzdem nicht: Handy im selben WLAN (nicht im Gast-WLAN)?</div>`);
    const btn = box.querySelector("[data-netfix]");
    if (btn) btn.addEventListener("click", () => fixNet(d, target));
  }

  async function fixNet(d, target) {
    const pub = (d.problems || []).includes("public");
    const steps = [
      (d.blocked && d.blocked.length) ? "• die Blockier-Regel, die Windows für CozyDiary angelegt hat, entfernen" : "",
      "• Freigabe nur für die Handy-Sync-Ports (TCP 47913–47923, UDP 47914) – nur in privaten Netzwerken",
      pub ? "• dein aktuelles Netzwerk als <b>Privat</b> einstufen (nur zu Hause sinnvoll, nicht in Café- oder Hotel-WLANs)" : "",
    ].filter(Boolean).join("<br>");
    const sure = await askConfirm("Windows-Firewall freigeben?",
      `CozyDiary würde mit Administrator-Rechten:<br>${steps}<br><br>Windows fragt dich gleich noch einmal (Benutzerkontensteuerung).`,
      "Freigeben");
    if (!sure) return;
    showToast("🛠 Bitte die Windows-Abfrage bestätigen …");
    const res = await api().sync_net_fix(pub);
    if (res && res.ok) showToast("✅ Firewall-Freigabe eingerichtet – jetzt am Handy nochmal versuchen");
    else showToast("⚠️ " + ((res && res.error) || "Nicht geklappt"));
    runNetCheck(target, false);
  }

  async function openPairModal() {
    const res = await api().sync_start_pairing();
    if (!res || !res.ok) return showToast("⚠️ " + ((res && res.error) || "Kopplung konnte nicht gestartet werden"));
    $("pair-qr").innerHTML = res.qr_svg;  // vom eigenen Programm erzeugtes SVG
    $("pair-code").textContent = res.code;
    $("pair-hosts").textContent = (res.hosts || []).map((h) => `${h}:${res.port}`).join("  oder  ") || "–";
    $("pair-modal").classList.remove("hidden");
    $("pair-net-hint").classList.add("hidden");
    runNetCheck("pair-net-hint", true);  // zeigt nur etwas an, wenn Windows das Handy blockieren würde
    let left = res.expires_in || 600;
    const tick = () => {
      $("pair-countdown").textContent = `Code gültig noch ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} Min.`;
      if (left-- <= 0) { closePairModal(); api().sync_cancel_pairing(); showToast("Kopplungs-Code abgelaufen"); }
    };
    tick();
    if (state.pairTimer) clearInterval(state.pairTimer);
    state.pairTimer = setInterval(tick, 1000);
  }

  async function refreshPlainExportHint() {
    let res = null;
    try { res = await api().count_plain_exports(); } catch (e) {}
    const n = (res && res.count) || 0;
    const el = $("plain-export-hint");
    el.classList.toggle("hidden", n === 0);
    el.textContent = `⚠️ In exports/ liegen ${n} unverschlüsselte Datei(en).`;
    $("btn-delete-plain-exports").classList.toggle("hidden", n === 0);
  }

  function bindAllEvents() {
    $("setup-pw1").addEventListener("input", (e) => updatePasswordStrength(e.target.value));
    $("btn-setup-submit").addEventListener("click", async () => {
      const name = $("setup-name").value.trim();
      const pw1 = $("setup-pw1").value;
      const pw2 = $("setup-pw2").value;
      if (pw1.length < state.minPw) return setAuthError("setup-error", `Bitte wähle mindestens ${state.minPw} Zeichen.`);
      if (pw1 !== pw2) return setAuthError("setup-error", "Die beiden Passwörter stimmen nicht überein.");
      setAuthError("setup-error", "");
      $("btn-setup-submit").disabled = true;
      $("btn-setup-submit").textContent = "⏳ Verschlüssele Tresor...";
      try {
        const res = await api().setup_vault(pw1, name);
        if (!res || !res.ok) {
          setAuthError("setup-error", (res && res.error) || "Fehler bei der Einrichtung.");
        } else {
          $("generated-recovery-key").textContent = res.recovery_key;
          $("chk-recovery-saved").checked = false;
          $("btn-enter-after-setup").disabled = true;
          $("btn-enter-after-setup").onclick = () => {
            $("generated-recovery-key").textContent = "COZY-…";
            enterUnlockedApp(res.settings, res.notes).then(maybeAskRemember);
          };
          showAuthPane("recovery_show");
        }
      } finally {
        $("btn-setup-submit").disabled = false;
        $("btn-setup-submit").textContent = "🔒 Tresor erstellen & starten";
      }
    });

    $("chk-recovery-saved").addEventListener("change", (e) => {
      $("btn-enter-after-setup").disabled = !e.target.checked;
    });
    $("btn-copy-recovery").addEventListener("click", () => copySecret($("generated-recovery-key").textContent));

    async function doUnlock() {
      const pw = $("unlock-pw").value;
      if (!pw) return setAuthError("unlock-error", "Bitte gib dein Passwort ein.");
      setAuthError("unlock-error", "");
      $("btn-unlock-submit").disabled = true;
      $("btn-unlock-submit").textContent = "⏳ Entschlüssele...";
      try {
        const res = await api().unlock(pw);
        if (!res || !res.ok) {
          setAuthError("unlock-error", (res && res.error) || "Entsperren fehlgeschlagen.");
          $("unlock-pw").select();
        } else {
          $("unlock-pw").value = "";
          await enterUnlockedApp(res.settings, res.notes);
          maybeAskRemember();
        }
      } finally {
        $("btn-unlock-submit").disabled = false;
        $("btn-unlock-submit").textContent = "🔓 Entsperren";
      }
    }
    $("btn-unlock-submit").addEventListener("click", doUnlock);
    $("unlock-pw").addEventListener("keydown", (e) => { if (e.key === "Enter") doUnlock(); });
    $("btn-show-recovery-unlock").addEventListener("click", () => { setAuthError("rec-error", ""); showAuthPane("recovery_unlock"); });
    $("btn-back-to-unlock").addEventListener("click", () => { setAuthError("unlock-error", ""); showAuthPane("unlock"); });

    $("btn-rec-submit").addEventListener("click", async () => {
      const rk = $("rec-key-input").value.trim();
      const p1 = $("rec-new-pw1").value;
      const p2 = $("rec-new-pw2").value;
      if (!rk) return setAuthError("rec-error", "Bitte gib deinen Notfall-Schlüssel ein.");
      if (p1.length < state.minPw) return setAuthError("rec-error", `Das neue Passwort muss mindestens ${state.minPw} Zeichen haben.`);
      if (p1 !== p2) return setAuthError("rec-error", "Die neuen Passwörter stimmen nicht überein.");
      setAuthError("rec-error", "");
      $("btn-rec-submit").disabled = true;
      let res;
      try {
        res = await api().unlock_with_recovery(rk, p1);
      } finally {
        $("btn-rec-submit").disabled = false;
      }
      if (!res || !res.ok) return setAuthError("rec-error", (res && res.error) || "Wiederherstellung fehlgeschlagen.");
      $("rec-key-input").value = $("rec-new-pw1").value = $("rec-new-pw2").value = "";
      await enterUnlockedApp(res.settings, res.notes);
      state.pendingRememberAsk = true;
      $("modal-rec-key").textContent = res.new_recovery_key;
      $("rec-modal").classList.remove("hidden");
    });

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    $("btn-lock-now").addEventListener("click", () => lockVault("Abgemeldet – das Passwort wird beim nächsten Öffnen wieder abgefragt", false, true));

    $("topbar-search-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        $("search-main-input").value = e.target.value;
        switchView("search");
      }
    });
    $("check-github").onchange=async e=>{cancelUpdate();await saveSettingPartial({github_updates:e.target.checked});scheduleUpdate()};
    $("check-now").onclick=()=>checkUpdate(true);
    document.querySelectorAll("[data-land]").forEach(b=>b.onclick=()=>saveSettingPartial({scene:b.dataset.land}));
    $("scene-toggle").onclick=()=>Worlds.toggle()||saveSettingPartial({scene:state.settings.scene==="nacht"?"abendrot":"nacht"});
    $("btn-quick-theme").addEventListener("click", () => {
      const cur = state.settings.theme || "cream_pastel";
      const next = (cur === "sakura_dusk" || cur === "matcha_cabin") ? "cream_pastel" : "sakura_dusk";
      saveSettingPartial({ theme: next,scene:"aus" });
    });

    $("btn-prev-day").addEventListener("click", () => openDate(addDays(state.selectedDate, -1)));
    $("btn-next-day").addEventListener("click", () => openDate(addDays(state.selectedDate, 1)));
    $("btn-jump-today").addEventListener("click", () => openDate(state.today));

    $("btn-favorite-day").addEventListener("click", () => {
      if (!state.entry) return;
      state.entry.favorite = !state.entry.favorite;
      $("btn-favorite-day").textContent = state.entry.favorite ? "★" : "☆";
      $("btn-favorite-day").classList.toggle("active", Boolean(state.entry.favorite));
      markDirty(true);
    });

    $("entry-title").addEventListener("input", () => markDirty(false));
    $("entry-body").addEventListener("input", () => { updateWordCounter(); markDirty(false); spellTextChanged(); });
    $("entry-body").addEventListener("scroll", syncSpellBox);
    $("entry-body").addEventListener("contextmenu", onSpellContextMenu);
    try { new ResizeObserver(syncSpellBox).observe($("entry-body")); } catch (e) { /* ältere Engine */ }
    document.addEventListener("mousedown", (e) => { if (!$("spell-menu").contains(e.target)) closeSpellMenu(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSpellMenu(); });
    $("btn-sync-netcheck").addEventListener("click", () => runNetCheck("sync-net-box", false));
    $("set-editor-font").addEventListener("change", (e) => saveSettingPartial({ editor_font: e.target.value }));
    $("set-line-spacing").addEventListener("change", (e) => saveSettingPartial({ line_spacing: e.target.value }));
    $("set-paper").addEventListener("change", (e) => saveSettingPartial({ paper: e.target.value }));
    document.querySelectorAll("#ink-picker .ink-dot").forEach((b) => b.addEventListener("click", () => saveSettingPartial({ ink_color: b.dataset.ink })));
    $("set-spellcheck").addEventListener("change", (e) => saveSettingPartial({ spellcheck: e.target.checked }));
    $("set-live-format").addEventListener("change", (e) => saveSettingPartial({ live_format: e.target.checked }));
    // Wächter: Ändert sich der Text auf einem Weg ohne Eingabe-Ereignis, Ebene sofort nachziehen
    setInterval(() => {
      const ta = $("entry-body");
      if (ta && ta.value !== spell.lastRendered) renderSpell();
    }, 250);
    $("entry-highlight").addEventListener("input", () => markDirty(false));

    const showNextPrompt = () => {
      const p = nextRandomPrompt();
      if (p) $("prompt-text").textContent = p;
    };
    $("btn-next-prompt").addEventListener("click", showNextPrompt);
    $("prompt-text").addEventListener("click", showNextPrompt);
    $("btn-use-prompt").addEventListener("click", () => {
      const p = $("prompt-text").textContent;
      const ta = $("entry-body");
      ta.setRangeText((ta.value ? "\n\n" : "")+`💭 ${p}\n`, ta.value.length, ta.value.length,"end");
      spellTextChanged();
      ta.focus();
      updateWordCounter();
      markDirty(false);
    });

    document.querySelectorAll(".fmt-btn[data-fmt]").forEach((btn) => {
      btn.addEventListener("click", () => applyTextFormat(btn.dataset.fmt));
    });
    $("btn-add-photo").addEventListener("click", async () => {
      if (!state.entry) return;
      await flushSave();
      const res = await api().pick_and_add_photo(state.selectedDate, "");
      if (res && res.ok && res.photo) {
        if (res.etag !== undefined) state.entryEtag = res.etag;
        state.photos.push(res.photo);
        if (res.index_entry) state.index[state.selectedDate] = res.index_entry;
        renderPolaroids();
        renderScrapbook(false);
        renderMiniCalendar();
        showToast(res.photo.is_gif ? "🎞️ GIF verschlüsselt angehängt" : "📷 Foto verschlüsselt angehängt");
      } else if (res && res.error) {
        showToast(res.error);
      }
    });

    // ---------- Scrapbook Stufe 1 Ereignisse ----------
    $("btn-toggle-scrapbook").addEventListener("click", () => {
      if (!state.entry) return;
      setScrapbookOpen(!sb.open);
    });
    $("btn-sb-collapse").addEventListener("click", () => setScrapbookOpen(false));
    $("btn-sb-gif-pause").addEventListener("click", () => {
      sb.gifPaused = !sb.gifPaused;
      renderScrapbookPageOnly();
    });
    $("event-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        title: $("ev-title").value.trim(),
        date: $("ev-date").value,
        end_date: $("ev-end-date").value || "",
        category: $("ev-cat").value,
        yearly: $("ev-yearly").checked,
        start_year: Number($("ev-start-year").value || 0),
      };
      if (!payload.title || !payload.date) return;
      const r = await api().add_event(payload);
      if (r && r.ok) {
        state.events = r.events || [];
        $("ev-title").value = "";
        $("ev-end-date").value = "";
        $("ev-start-year").value = "";
        renderEventsPanel();
        renderDayEvents();
        renderMiniCalendar();
        renderFullCalendar();
        showToast("🎉 Ereignis gespeichert");
      } else {
        showToast("⚠️ " + ((r && r.error) || "Konnte nicht gespeichert werden"));
      }
    });
    $("btn-import-ics").addEventListener("click", async () => {
      const r = await api().pick_and_import_ics();
      if (r && r.ok) {
        state.events = r.events || [];
        renderEventsPanel();
        renderDayEvents();
        renderMiniCalendar();
        renderFullCalendar();
        showToast(`📅 Importiert: ${r.added} neu, ${r.updated} aktualisiert`);
      } else if (r && !r.cancelled && r.error) {
        showToast("⚠️ " + r.error);
      }
    });
    document.querySelectorAll(".sb-tab[data-sb-tab]").forEach((b) => {
      b.addEventListener("click", () => setScrapbookTab(b.dataset.sbTab));
    });
    $("sb-color-picker").addEventListener("input", (e) => {
      if (!state.entry) return;
      const data = ensureScrapbook(state.entry);
      data.bg = "custom";
      data.color = e.target.value;
      renderScrapbook(false);
      markDirty(false);
    });
    $("btn-sb-upload-photo").addEventListener("click", () => $("btn-add-photo").click());
    document.querySelectorAll("#sb-note-new-colors [data-sb-newcol]").forEach((b) => {
      b.addEventListener("click", () => {
        sb.noteNewColor = b.dataset.sbNewcol;
        document.querySelectorAll("#sb-note-new-colors [data-sb-newcol]").forEach((x) => x.classList.toggle("active", x === b));
      });
    });
    document.querySelectorAll("#sb-note-new-pins [data-sb-newpin]").forEach((b) => {
      b.addEventListener("click", () => {
        sb.noteNewPin = b.dataset.sbNewpin;
        document.querySelectorAll("#sb-note-new-pins [data-sb-newpin]").forEach((x) => x.classList.toggle("active", x === b));
      });
    });
    $("btn-sb-add-note").addEventListener("click", () => {
      const ta = $("sb-note-new-text");
      if (!ta || !ta.value.trim()) return showToast("Bitte einen kurzen Text für die Notiz eingeben");
      addScrapbookNote(ta.value, sb.noteNewColor, sb.noteNewPin);
      ta.value = "";
    });
    document.querySelectorAll("#sb-photo-tools [data-sb-frame]").forEach((b) => {
      b.addEventListener("click", () => mutateSelectedSticker((it) => { if (it.type === "photo") it.frame = b.dataset.sbFrame; }));
    });
    $("btn-sb-photo-view").addEventListener("click", () => {
      const it = getSelectedSticker();
      if (!it || it.type !== "photo") return;
      const idx = state.photos.findIndex((p) => p.id === it.photo_id);
      if (idx >= 0) showPhotoAt(idx);
    });
    $("sb-note-edit-inp").addEventListener("input", (e) => {
      const it = getSelectedSticker();
      if (!it || it.type !== "note") return;
      it.text = e.target.value.slice(0, 180) || "Notiz";
      renderScrapbookPageOnly();
      markDirty(false);
    });
    document.querySelectorAll("#sb-note-tools [data-sb-ncol]").forEach((b) => {
      b.addEventListener("click", () => mutateSelectedSticker((it) => { if (it.type === "note") it.color = b.dataset.sbNcol; }));
    });
    document.querySelectorAll("#sb-note-tools [data-sb-npin]").forEach((b) => {
      b.addEventListener("click", () => mutateSelectedSticker((it) => { if (it.type === "note") it.pin = b.dataset.sbNpin; }));
    });
    $("btn-sb-layer").addEventListener("click", () => mutateSelectedSticker((it) => {
      it.layer = it.layer === "under" ? "over" : "under";
    }));

    document.querySelectorAll("[data-sb-dtool]").forEach((b) => {
      b.addEventListener("click", () => {
        sb.drawTool = b.dataset.sbDtool;
        if (sb.drawTool === "marker") sb.drawLayer = "under";
        else if (sb.drawTool === "pen") sb.drawLayer = "over";
        syncDrawControls();
      });
    });
    document.querySelectorAll("[data-sb-dwidth]").forEach((b) => {
      b.addEventListener("click", () => { sb.drawWidth = Number(b.dataset.sbDwidth) || 1.3; syncDrawControls(); });
    });
    $("sb-draw-custom-color").addEventListener("input", (e) => {
      sb.drawColor = e.target.value;
      if (sb.drawTool === "eraser") sb.drawTool = "pen";
      syncDrawControls();
    });
    document.querySelectorAll("[data-sb-dlayer]").forEach((b) => {
      b.addEventListener("click", () => {
        sb.drawLayer = b.dataset.sbDlayer === "under" ? "under" : "over";
        syncDrawControls();
      });
    });
    $("btn-sb-undo").addEventListener("click", () => {
      if (!state.entry || !sb.undoStack.length) return;
      const data = ensureScrapbook(state.entry);
      sb.redoStack.push(JSON.parse(JSON.stringify(data.strokes)));
      data.strokes = sb.undoStack.pop();
      renderScrapbook(false);
      markDirty(false);
    });
    $("btn-sb-redo").addEventListener("click", () => {
      if (!state.entry || !sb.redoStack.length) return;
      const data = ensureScrapbook(state.entry);
      sb.undoStack.push(JSON.parse(JSON.stringify(data.strokes)));
      data.strokes = sb.redoStack.pop();
      renderScrapbook(false);
      markDirty(false);
    });
    $("btn-sb-clear-draw").addEventListener("click", async () => {
      if (!state.entry) return;
      const data = ensureScrapbook(state.entry);
      if (!data.strokes.length) return;
      const sure = await askConfirm("Zeichnung löschen?", "Alle gemalten Striche auf dieser Seite werden entfernt. Text, Sticker, Fotos und Notizen bleiben.", "Striche löschen", true);
      if (!sure) return;
      pushDrawUndo(data.strokes);
      data.strokes = [];
      renderScrapbook(false);
      markDirty(true);
    });

    const sbDrawHit = $("sb-draw-hit");
    function sbEventPct(e) {
      const r = $("sb-page").getBoundingClientRect();
      const maxY = Math.min(2000, Math.max(40, (r.height / r.width) * 100));
      return [
        Math.round(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)) * 100) / 100,
        Math.round(Math.max(0, Math.min(maxY, ((e.clientY - r.top) / r.width) * 100)) * 100) / 100,
      ];
    }
    function eraseAtClient(e) {
      if (!state.entry) return false;
      const data = ensureScrapbook(state.entry);
      const r = $("sb-page").getBoundingClientRect();
      const qx = e.clientX - r.left, qy = e.clientY - r.top;
      const hitIdx = data.strokes.findIndex((s) => {
        const swPx = (Number(s.width) || 1.2) * (s.tool === "marker" ? 2.4 : 1.0) * (r.width / 100);
        const thresh = Math.max(10, swPx * 0.65 + 7);
        for (let i = 1; i < s.pts.length; i++) {
          const ax = (s.pts[i - 1][0] / 100) * r.width, ay = (s.pts[i - 1][1] / 100) * r.width;
          const bx = (s.pts[i][0] / 100) * r.width, by = (s.pts[i][1] / 100) * r.width;
          if (pointSegDist(qx, qy, ax, ay, bx, by) <= thresh) return true;
        }
        return false;
      });
      if (hitIdx < 0) return false;
      pushDrawUndo(data.strokes);
      data.strokes.splice(hitIdx, 1);
      renderScrapbook(false);
      markDirty(false);
      return true;
    }
    sbDrawHit.addEventListener("mousedown", (e) => {
      if (!state.entry || !sb.open || e.button !== 0 || sb.tab !== "draw") return;
      e.preventDefault();
      e.stopPropagation();
      if (sb.drawTool === "eraser") {
        sb.erasing = true;
        eraseAtClient(e);
        return;
      }
      const pt = sbEventPct(e);
      const data = ensureScrapbook(state.entry);
      if (data.strokes.length >= 250) return showToast("Maximal 250 Striche pro Seite erreicht");
      sb.drawing = { id: newSbId("st_"), tool: sb.drawTool, layer: sb.drawLayer, color: sb.drawColor, width: sb.drawWidth, pts: [pt] };
      renderScrapbookDrawSvg();
    });
    window.addEventListener("mousemove", (e) => {
      if (!state.entry) return;
      if (sb.erasing) {
        eraseAtClient(e);
        return;
      }
      if (!sb.drawing) return;
      const r = $("sb-page").getBoundingClientRect();
      const pt = sbEventPct(e);
      const last = sb.drawing.pts[sb.drawing.pts.length - 1];
      const distPx = Math.hypot(((pt[0] - last[0]) / 100) * r.width, ((pt[1] - last[1]) / 100) * r.width);
      if (distPx >= 3.2 && sb.drawing.pts.length < 180) {
        sb.drawing.pts.push(pt);
        renderScrapbookDrawSvg();
      }
    });
    window.addEventListener("mouseup", () => {
      if (sb.erasing) {
        sb.erasing = false;
        if (sb.pendingRemoteSync) syncOpenEntryFromRemote();
        return;
      }
      if (!sb.drawing || !state.entry) return;
      const st = sb.drawing;
      sb.drawing = null;
      if (st.pts.length === 1) st.pts.push([Math.min(100, st.pts[0][0] + 0.3), st.pts[0][1]]);
      const data = ensureScrapbook(state.entry);
      pushDrawUndo(data.strokes);
      data.strokes.push(st);
      renderScrapbook(false);
      markDirty(false);
      if (sb.pendingRemoteSync) syncOpenEntryFromRemote();
    });

    $("btn-sb-clear").addEventListener("click", async () => {
      if (!state.entry) return;
      const data = ensureScrapbook(state.entry);
      if (!hasScrapbookContent(data)) return;
      if (data.items.length > 0 || data.strokes.length > 0) {
        const sure = await askConfirm("Scrapbook-Deko leeren?", "Hintergrund, Papier-Muster, Sticker, Fotos, Notizen und Zeichnungen auf dieser Seite werden entfernt (dein Tagebuch-Text und deine Tagesfotos bleiben erhalten).", "Leeren", true);
        if (!sure) return;
      }
      state.entry.scrapbook = { layout:state.entry.scrapbook?.layout||"", bg: "default", color: "", pattern: "none", draw_layer: "over", items: [], strokes: [] };
      sb.selId = "";
      sb.undoStack = [];
      sb.redoStack = [];
      renderScrapbook(false);
      markDirty(true);
      showToast("🧹 Seiten-Deko zurückgesetzt");
    });
    $("btn-sb-smaller").addEventListener("click", () => mutateSelectedSticker((it) => { const [mn] = sbSizeBounds(it.type); it.size = Math.max(mn, Math.round((it.size - 3) * 10) / 10); }));
    $("btn-sb-bigger").addEventListener("click", () => mutateSelectedSticker((it) => { const [, mx] = sbSizeBounds(it.type); it.size = Math.min(mx, Math.round((it.size + 3) * 10) / 10); }));
    $("btn-sb-rot-l").addEventListener("click", () => mutateSelectedSticker((it) => { it.rot = ((((it.rot || 0) - 15 + 180) % 360) + 360) % 360 - 180; }));
    $("btn-sb-rot-r").addEventListener("click", () => mutateSelectedSticker((it) => { it.rot = ((((it.rot || 0) + 15 + 180) % 360) + 360) % 360 - 180; }));
    $("btn-sb-up").addEventListener("click", () => mutateSelectedSticker((it, data) => {
      const maxZ = data.items.reduce((m, x) => Math.max(m, Number(x.z) || 1), 1);
      it.z = Math.min(999, maxZ + 1);
    }));
    $("btn-sb-down").addEventListener("click", () => mutateSelectedSticker((it, data) => {
      const sorted = [...data.items].sort((a, b) => (a.z || 1) - (b.z || 1));
      const idx = sorted.findIndex((x) => x.id === it.id);
      sorted.forEach((x, i) => { x.z = i + 1; });
      if (idx > 0) { const tmp = sorted[idx].z; sorted[idx].z = sorted[idx - 1].z; sorted[idx - 1].z = tmp; }
    }));
    $("btn-sb-dup").addEventListener("click", () => mutateSelectedSticker((it, data) => {
      if (data.items.length >= 120) return showToast("Maximal 120 Elemente pro Seite erreicht");
      const maxZ = data.items.reduce((m, x) => Math.max(m, Number(x.z) || 1), 1);
      const copy = { ...it, id: newSbId("sb_"), x: Math.min(94, it.x + 4), y: Math.min(1960, it.y + 5), z: maxZ + 1 };
      data.items.push(copy);
      sb.selId = copy.id;
    }));
    $("btn-sb-del").addEventListener("click", () => {
      if (!state.entry || !sb.selId) return;
      const data = ensureScrapbook(state.entry);
      data.items = data.items.filter((x) => x.id !== sb.selId);
      sb.selId = "";
      renderScrapbook(false);
      markDirty(false);
    });

    const sbPage = $("sb-page");
    sbPage.addEventListener("mousedown", (e) => {
      if (!state.entry || !sb.open || sb.tab === "draw" || e.button !== 0) return;
      const actEl = e.target.closest("[data-sb-act]");
      const itemEl = e.target.closest("[data-sb-id]");
      if (!itemEl) {
        if (sb.selId) { sb.selId = ""; renderScrapbookPageOnly(); }
        return;
      }
      const id = itemEl.dataset.sbId;
      const data = ensureScrapbook(state.entry);
      const it = data.items.find((x) => x.id === id);
      if (!it) return;
      if (actEl && actEl.dataset.sbAct === "del") {
        e.stopPropagation();
        data.items = data.items.filter((x) => x.id !== id);
        sb.selId = "";
        renderScrapbook(false);
        markDirty(false);
        return;
      }
      const needsSelectRender = sb.selId !== id;
      sb.selId = id;
      if (needsSelectRender) renderScrapbookPageOnly();
      const liveEl = sbPage.querySelector(`[data-sb-id="${id}"]`);
      const rect = sbPage.getBoundingClientRect();
      const xClamped = Math.max(2, Math.min(98, Number(it.x) || 50));
      const cx = rect.left + (xClamped / 100) * rect.width;
      const cy = rect.top + (editor.y(it) / 100) * rect.width;
      const kind = actEl ? actEl.dataset.sbAct : "move";
      sb.action = {
        kind, id, el: liveEl, rect,
        startX: e.clientX, startY: e.clientY,
        origX: xClamped, origY: editor.y(it), origSize: it.size, origRot: it.rot || 0,
        cx, cy, startDist: Math.max(12, Math.hypot(e.clientX - cx, e.clientY - cy)),
        startAngle: Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI,
        changed: false,
      };
      e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
      if (!sb.action || !state.entry) return;
      const a = sb.action;
      const it = ensureScrapbook(state.entry).items.find((x) => x.id === a.id);
      if (!it) { sb.action = null; return; }
      if (a.kind === "move") {
        const dxPct = ((e.clientX - a.startX) / a.rect.width) * 100;
        const dyPct = ((e.clientY - a.startY) / a.rect.width) * 100;
        const maxY = Math.min(1980, Math.max(36, (a.rect.height / a.rect.width) * 100 - 2));
        if (Math.abs(dxPct) > 0.2 || Math.abs(dyPct) > 0.2) a.changed = true;
        it.x = Math.round(Math.max(3, Math.min(97, a.origX + dxPct)) * 10) / 10;
        it.y = Math.round(Math.max(2, Math.min(maxY, a.origY + dyPct)) * 10) / 10;
      } else if (a.kind === "size") {
        const dist = Math.max(10, Math.hypot(e.clientX - a.cx, e.clientY - a.cy));
        const next = a.origSize * (dist / a.startDist);
        const [mn, mx] = sbSizeBounds(it.type);
        it.size = Math.round(Math.max(mn, Math.min(mx, next)) * 10) / 10;
        a.changed = true;
      } else if (a.kind === "rot") {
        const ang = Math.atan2(e.clientY - a.cy, e.clientX - a.cx) * 180 / Math.PI;
        let deg = a.origRot + (ang - a.startAngle);
        deg = (((deg + 180) % 360) + 360) % 360 - 180;
        it.rot = Math.round(deg);
        a.changed = true;
      }
      editor.moving(it);applyPcItemLiveTransform(a.el,it,sbPage.clientWidth);
    });

    window.addEventListener("mouseup", () => {
      if (!sb.action) return;
      const wasChanged = sb.action.changed;
      sb.action = null;
      if (wasChanged) markDirty(false);
      if (sb.pendingRemoteSync) syncOpenEntryFromRemote();
    });
    sbPage.addEventListener("dblclick", (e) => {
      if (!state.entry || !sb.open || sb.tab === "draw") return;
      const itemEl = e.target.closest("[data-sb-id]");
      if (!itemEl) return;
      const it = ensureScrapbook(state.entry).items.find((x) => x.id === itemEl.dataset.sbId);
      if (!it) return;
      if (it.type === "photo") {
        const idx = state.photos.findIndex((p) => p.id === it.photo_id);
        if (idx >= 0) showPhotoAt(idx);
      } else if (it.type === "note") {
        sb.selId = it.id;
        renderScrapbookPageOnly();
        const inp = $("sb-note-edit-inp");
        if (inp) { inp.focus(); inp.select(); }
      }
    });
    try { new ResizeObserver(() => { if (state.entry && !sb.action) renderScrapbookPageOnly(); }).observe(sbPage); } catch (e) {}

    // ---------- Vollbild-Foto-Betrachter Ereignisse ----------
    $("btn-close-photo-modal").addEventListener("click", () => closePhotoLightbox());
    $("btn-plb-prev").addEventListener("click", () => showPhotoAt(plb.idx - 1));
    $("btn-plb-next").addEventListener("click", () => showPhotoAt(plb.idx + 1));
    $("btn-plb-zoom-in").addEventListener("click", () => setLightboxZoom(plb.scale * 1.25));
    $("btn-plb-zoom-out").addEventListener("click", () => setLightboxZoom(plb.scale / 1.25));
    $("btn-plb-zoom-reset").addEventListener("click", () => setLightboxZoom(1));
    $("btn-plb-loupe").addEventListener("click", () => {
      plb.loupe = !plb.loupe;
      if (!plb.loupe) clearLoupeCanvas();
      applyLightboxTransform();
    });
    $("btn-plb-rotate").addEventListener("click", () => {
      plb.rot = (plb.rot + 90) % 360;
      plb.tx = 0;
      plb.ty = 0;
      layoutLightboxImg();
    });
    $("btn-plb-save-rot").addEventListener("click", async () => {
      const deg = ((plb.rot % 360) + 360) % 360;
      if (!state.activePhotoId || !deg) return;
      const btn = $("btn-plb-save-rot");
      btn.disabled = true;
      btn.textContent = "⏳ Speichere…";
      try {
        const res = await api().rotate_photo(state.selectedDate, state.activePhotoId, deg);
        if (!res || !res.ok) return showToast("⚠️ " + ((res && res.error) || "Drehung konnte nicht gespeichert werden"));
        if (res.etag !== undefined) state.entryEtag = res.etag;
        state.photoRev[state.activePhotoId] = Date.now();
        plb.rot = 0;
        plb.scale = 1;
        plb.tx = 0;
        plb.ty = 0;
        renderPolaroids();
        renderScrapbook(false);
        showPhotoAt(plb.idx);
        showToast("↻ Drehung verschlüsselt gespeichert");
      } finally {
        btn.disabled = false;
        btn.textContent = "💾 Drehung speichern";
      }
    });

    const plbVp = $("plb-viewport");
    plbVp.addEventListener("wheel", (e) => {
      if (!isLightboxOpen()) return;
      e.preventDefault();
      if (plb.loupe) {
        const step = e.deltaY < 0 ? 0.35 : -0.35;
        plb.loupeZoom = Math.max(1.8, Math.min(5.0, Math.round((plb.loupeZoom + step) * 10) / 10));
        updateLoupeAt(e.clientX, e.clientY);
        return;
      }
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      setLightboxZoom(plb.scale * factor, e.clientX, e.clientY);
    }, { passive: false });

    plbVp.addEventListener("dblclick", (e) => {
      if (!isLightboxOpen() || e.target !== $("modal-photo-img")) return;
      if (plb.loupe) { plb.loupe = false; clearLoupeCanvas(); }
      if (plb.scale > 1.05) setLightboxZoom(1);
      else setLightboxZoom(2.2, e.clientX, e.clientY);
    });

    plbVp.addEventListener("mousedown", (e) => {
      if (!isLightboxOpen() || e.button !== 0) return;
      if (e.target === plbVp) { closePhotoLightbox(); return; }
      if (plb.loupe) return;
      if (plb.scale > 1.01) {
        plb.dragging = true;
        plb.moved = false;
        plb.startX = e.clientX;
        plb.startY = e.clientY;
        plb.startTx = plb.tx;
        plb.startTy = plb.ty;
        applyLightboxTransform();
      }
    });

    window.addEventListener("mousemove", (e) => {
      if (!isLightboxOpen()) return;
      if (plb.dragging) {
        const dx = e.clientX - plb.startX;
        const dy = e.clientY - plb.startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) plb.moved = true;
        plb.tx = plb.startTx + dx;
        plb.ty = plb.startTy + dy;
        applyLightboxTransform();
      } else if (plb.loupe) {
        updateLoupeAt(e.clientX, e.clientY);
      }
    });

    window.addEventListener("mouseup", () => {
      if (!plb.dragging) return;
      plb.dragging = false;
      applyLightboxTransform();
    });

    plbVp.addEventListener("mouseleave", () => {
      if (plb.loupe) {
        plb.mouseInImg = false;
        $("plb-loupe").classList.add("hidden");
      }
    });

    let plbClickTimer = null;
    $("modal-photo-img").addEventListener("click", (e) => {
      if (!isLightboxOpen() || plb.loupe) return;
      if (plb.moved) { plb.moved = false; return; }
      clearTimeout(plbClickTimer);
      plbClickTimer = setTimeout(() => {
        if (!isLightboxOpen()) return;
        plb.clean = !plb.clean;
        $("photo-modal").classList.toggle("clean-ui", plb.clean);
      }, 210);
    });
    $("modal-photo-img").addEventListener("dblclick", () => clearTimeout(plbClickTimer));

    window.addEventListener("resize", () => { if (isLightboxOpen()) layoutLightboxImg(); });

    $("btn-save-photo-caption").addEventListener("click", async () => {
      if (!state.activePhotoId) return;
      const cap = $("modal-photo-caption").value;
      const r = await api().update_photo_caption(state.selectedDate, state.activePhotoId, cap);
      if (!r || !r.ok) return showToast("⚠️ " + ((r && r.error) || "Bildunterschrift nicht gespeichert"));
      if (r.etag !== undefined) state.entryEtag = r.etag;
      const p = state.photos.find((x) => x.id === state.activePhotoId);
      if (p) p.caption = cap;
      renderPolaroids();
      renderScrapbook(false);
      showToast("Bildunterschrift gespeichert");
    });
    $("btn-delete-photo").addEventListener("click", async () => {
      if (!state.activePhotoId) return;
      const sure = await askConfirm("Foto löschen?", "Das Foto wird endgültig aus deinem Tagebuch entfernt.", "Endgültig löschen", true);
      if (!sure) return;
      const delId = state.activePhotoId;
      const curIdx = plb.idx;
      const res = await api().delete_photo(state.selectedDate, delId);
      if (!res || !res.ok) return showToast("⚠️ " + ((res && res.error) || "Foto konnte nicht gelöscht werden"));
      if (res.etag !== undefined) state.entryEtag = res.etag;
      state.photos = state.photos.filter((x) => x.id !== delId);
      if (state.entry && state.entry.scrapbook && Array.isArray(state.entry.scrapbook.items)) {
        state.entry.scrapbook.items = state.entry.scrapbook.items.filter((x) => !(x.type === "photo" && x.photo_id === delId));
      }
      if (res && res.index_entry) state.index[state.selectedDate] = res.index_entry;
      renderPolaroids();
      renderScrapbook(false);
      if (state.photos.length) showPhotoAt(Math.min(curIdx, state.photos.length - 1));
      else closePhotoLightbox(true);
      showToast("Foto gelöscht");
    });

    $("entry-tag-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        const raw = e.target.value.replace(/^#+/, "").trim();
        if (raw && state.entry) {
          if (!state.entry.tags.some((t) => t.toLowerCase() === raw.toLowerCase())) {
            state.entry.tags.push(raw);
            renderEntryTags();
            markDirty(true);
          }
        }
        e.target.value = "";
      }
    });

    $("mini-cal-prev").addEventListener("click", () => {
      state.miniCalMonth--;
      if (state.miniCalMonth < 1) { state.miniCalMonth = 12; state.miniCalYear--; }
      renderMiniCalendar();
    });
    $("mini-cal-next").addEventListener("click", () => {
      state.miniCalMonth++;
      if (state.miniCalMonth > 12) { state.miniCalMonth = 1; state.miniCalYear++; }
      renderMiniCalendar();
    });

    $("today-todo-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = $("today-todo-input");
      const txt = inp.value.trim();
      if (!txt || !state.entry) return;
      if (await addTask(txt, state.selectedDate)) inp.value = "";
    });
    $("task-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const txt = $("task-text").value.trim();
      if (!txt) return;
      if (await addTask(txt, $("task-due").value)) {
        $("task-text").value = "";
        $("task-due").value = "";
        showToast("📌 Aufgabe gespeichert");
      }
    });

    async function doRollover() {
      await saveEverything();
      const res = await api().rollover_todos(state.today);
      if (res && res.ok) {
        const idxRes = await api().get_index();
        state.index = (idxRes && idxRes.index) || state.index;
        await openDate(state.today);
        if (state.currentView === "todos") renderTodosView();
        showToast(res.moved > 0 ? `↻ ${res.moved} Aufgabe(n) auf heute übernommen` : "Keine offenen Aufgaben von früher");
      }
    }
    $("btn-do-rollover").addEventListener("click", doRollover);
    $("btn-rollover-all-view").addEventListener("click", doRollover);

    $("cal-prev-month").addEventListener("click", () => {
      state.fullCalMonth--; if (state.fullCalMonth < 1) { state.fullCalMonth = 12; state.fullCalYear--; }
      renderFullCalendar();
    });
    $("cal-next-month").addEventListener("click", () => {
      state.fullCalMonth++; if (state.fullCalMonth > 12) { state.fullCalMonth = 1; state.fullCalYear++; }
      renderFullCalendar();
    });
    $("cal-jump-today").addEventListener("click", () => {
      const dt = parseIsoDate(state.today);
      state.fullCalYear = dt.getFullYear(); state.fullCalMonth = dt.getMonth() + 1;
      renderFullCalendar();
    });

    $("week-prev").addEventListener("click", () => { state.weekRefDate = addDays(state.weekRefDate, -7); renderWeekView(); });
    $("week-next").addEventListener("click", () => { state.weekRefDate = addDays(state.weekRefDate, 7); renderWeekView(); });
    $("week-today").addEventListener("click", () => { state.weekRefDate = state.today; renderWeekView(); });

    $("month-prev").addEventListener("click", () => {
      state.monthViewMonth--; if (state.monthViewMonth < 1) { state.monthViewMonth = 12; state.monthViewYear--; }
      renderMonthView();
    });
    $("month-next").addEventListener("click", () => {
      state.monthViewMonth++; if (state.monthViewMonth > 12) { state.monthViewMonth = 1; state.monthViewYear++; }
      renderMonthView();
    });

    $("rec-freq-select").addEventListener("change", (e) => {
      $("rec-weekday-select").classList.toggle("hidden", e.target.value !== "weekly");
    });
    $("recurring-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const txt = $("rec-text-input").value.trim();
      if (!txt) return;
      cachedRecurring.push({
        id: "rec_" + Date.now().toString(36),
        text: txt,
        freq: $("rec-freq-select").value,
        weekday: Number($("rec-weekday-select").value),
        active: true,
      });
      await api().save_recurring_todos(cachedRecurring);
      $("rec-text-input").value = "";
      renderRecurringList(cachedRecurring);
      showToast("🔁 Routine gespeichert");
    });

    let srTimer = null;
    $("search-main-input").addEventListener("input", () => {
      clearTimeout(srTimer);
      srTimer = setTimeout(runSearch, 200);
    });
    ["search-mood-filter", "search-fav-only", "search-photo-only"].forEach((id) => {
      $(id).addEventListener("change", runSearch);
    });

    document.querySelectorAll(".theme-tile").forEach((btn) => {
      if(btn.dataset.themePick) btn.addEventListener("click", () => saveSettingPartial({ theme: btn.dataset.themePick,scene:"aus" }));
    });
    $("set-user-name").addEventListener("change", (e) => saveSettingPartial({ user_name: e.target.value.trim() }));
    $("set-font-size").addEventListener("change", (e) => saveSettingPartial({ font_size: e.target.value }));
    $("set-autolock").addEventListener("change", (e) => saveSettingPartial({ auto_lock_minutes: Number(e.target.value) }));
    $("set-show-prompts").addEventListener("change", (e) => saveSettingPartial({ show_prompts: e.target.checked }));
    $("set-show-memories").addEventListener("change", (e) => { saveSettingPartial({ show_memories: e.target.checked }); renderMemories(); });

    $("btn-change-pw").addEventListener("click", async () => {
      const oldPw = $("chg-pw-old").value;
      const n1 = $("chg-pw-new1").value;
      const n2 = $("chg-pw-new2").value;
      if (n1.length < state.minPw) return showToast(`Neues Passwort braucht mind. ${state.minPw} Zeichen`);
      if (n1 !== n2) return showToast("Neue Passwörter stimmen nicht überein");
      const res = await api().change_password(oldPw, n1);
      if (res && res.ok) {
        $("chg-pw-old").value = $("chg-pw-new1").value = $("chg-pw-new2").value = "";
        showToast("🔒 Passwort erfolgreich geändert");
      } else {
        showToast((res && res.error) || "Fehler beim Ändern");
      }
    });

    $("btn-regen-rec").addEventListener("click", async () => {
      const pw = $("regen-rec-pw").value;
      if (!pw) return showToast("Bitte aktuelles Passwort eingeben");
      const res = await api().regenerate_recovery_key(pw);
      if (res && res.ok) {
        $("regen-rec-pw").value = "";
        $("modal-rec-key").textContent = res.recovery_key;
        $("rec-modal").classList.remove("hidden");
      } else {
        showToast((res && res.error) || "Passwort nicht korrekt");
      }
    });

    $("btn-copy-modal-rec").addEventListener("click", () => copySecret($("modal-rec-key").textContent));
    $("btn-close-rec-modal").addEventListener("click", () => {
      $("rec-modal").classList.add("hidden");
      $("modal-rec-key").textContent = "COZY-…";
      if (state.pendingRememberAsk) { state.pendingRememberAsk = false; maybeAskRemember(); }
    });
    $("btn-unlock-remembered").addEventListener("click", async () => {
      const b = $("btn-unlock-remembered");
      b.disabled = true;
      try { await unlockWithRemembered(false); } finally { b.disabled = false; }
    });
    $("btn-remember-day").addEventListener("click", () => chooseRemember("day"));
    $("btn-remember-forever").addEventListener("click", () => chooseRemember("forever"));
    $("btn-remember-no").addEventListener("click", () => chooseRemember(""));
    $("btn-forget-remembered").addEventListener("click", async () => {
      const r = await api().forget_remembered();
      if (r && r.remember) setRemember(r.remember);
      showToast("🔑 Gemerktes Passwort vergessen");
    });
    $("set-ask-remember").addEventListener("change", (e) => saveSettingPartial({ ask_remember: e.target.checked }));

    $("bg-keep").addEventListener("change", (e) => {
      const keep = e.target.checked;
      saveBgOptions(keep, keep && $("bg-autostart").checked);
    });
    $("bg-autostart").addEventListener("change", (e) => {
      const auto = e.target.checked;
      saveBgOptions(auto || $("bg-keep").checked, auto);
    });
    $("btn-quit-app").addEventListener("click", async () => {
      const sure = await askConfirm("CozyDiary ganz beenden?",
        "Dein Handy kann sich dann erst wieder abgleichen, wenn du CozyDiary neu startest (oder nach dem nächsten Windows-Start, falls Autostart an ist).",
        "Beenden");
      if (!sure) return;
      if (state.unlocked) await saveEverything();
      api().quit_app();
    });

    $("sync-enabled").addEventListener("change", async (e) => {
      const want = e.target.checked;
      if (want) {
        const sure = await askConfirm(
          "Handy-Sync aktivieren?",
          "CozyDiary öffnet dafür einen Netzwerk-Port in deinem <b>Heimnetz</b>, damit dein Handy den PC erreicht.<br><br>" +
          "• Nur gekoppelte Geräte (per QR-Code) dürfen abgleichen – jede Anfrage ist signiert.<br>" +
          "• Übertragen werden nur <b>verschlüsselte</b> Dateien, nie Klartext und nie dein Passwort.<br><br>" +
          "Windows fragt gleich evtl. nach der Firewall: bitte <b>„Private Netzwerke“ erlauben</b>.",
          "Aktivieren");
        if (!sure) { e.target.checked = false; return; }
      }
      const res = await api().sync_set_enabled(want);
      if (!res || !res.ok) showToast("⚠️ " + ((res && res.error) || "Fehler"));
      else if (want && !res.running) showToast("⚠️ " + (res.error || "Sync konnte nicht gestartet werden"));
      else showToast(want ? "📱 Handy-Sync ist aktiv" : "Handy-Sync ist aus");
      loadSyncPanel();
    });
    $("btn-sync-pair").addEventListener("click", openPairModal);
    $("btn-pair-cancel").addEventListener("click", () => { closePairModal(); api().sync_cancel_pairing(); });

    $("btn-export-html").addEventListener("click", async () => {
      await saveEverything();
      showToast("🖨 Druckbuch wird vorbereitet…");
      const res = await api().open_book_window("");
      if (res && res.ok) showToast(`🖨 Druckbuch geöffnet (${res.count} Einträge) – dort „Als PDF drucken“ wählen`);
      else showToast("⚠️ " + ((res && res.error) || "Druckbuch konnte nicht geöffnet werden"));
    });
    $("btn-export-html-file").addEventListener("click", async () => {
      const sure = await askConfirm(
        "Unverschlüsselte HTML-Datei speichern?",
        "Das Druckbuch wird <b>unverschlüsselt</b> (inkl. Fotos) in <code>exports/</code> abgelegt. Jeder mit Zugriff auf deinen PC kann es lesen.<br><br>Tipp: Das Druckbuch im App-Fenster reicht zum Drucken/PDF meist völlig aus.",
        "Trotzdem speichern", true);
      if (!sure) return;
      await saveEverything();
      const res = await api().export_html_file("");
      if (res && res.ok) showToast(`📄 Unverschlüsselt gespeichert: ${res.filename}`);
      else showToast("⚠️ " + ((res && res.error) || "Export fehlgeschlagen"));
      refreshPlainExportHint();
    });
    $("btn-export-md").addEventListener("click", async () => {
      const sure = await askConfirm(
        "Unverschlüsselten Text-Export erstellen?",
        "Alle Einträge werden als <b>lesbare Textdatei</b> (.md) in <code>exports/</code> gespeichert – <b>ohne Verschlüsselung</b>. Lösche die Datei, sobald du sie nicht mehr brauchst.",
        "Ja, exportieren", true);
      if (!sure) return;
      await saveEverything();
      const res = await api().export_markdown("");
      if (res && res.ok) showToast(`📝 Unverschlüsselt gespeichert: ${res.filename}`);
      else showToast("⚠️ " + ((res && res.error) || "Export fehlgeschlagen"));
      refreshPlainExportHint();
    });
    $("btn-delete-plain-exports").addEventListener("click", async () => {
      const sure = await askConfirm(
        "Unverschlüsselte Exporte löschen?",
        "Alle <b>.md- und .html-Dateien</b> in <code>exports/</code> werden endgültig gelöscht. Deine verschlüsselten Backups (.cozybackup) bleiben erhalten.",
        "Endgültig löschen", true);
      if (!sure) return;
      const res = await api().delete_plain_exports();
      if (res && res.ok) showToast(`🧹 ${res.removed} unverschlüsselte Datei(en) gelöscht`);
      else showToast("⚠️ " + ((res && res.error) || "Löschen fehlgeschlagen"));
      refreshPlainExportHint();
    });
    $("btn-backup-now").addEventListener("click", async () => {
      if(!(await saveEverything()))return showToast("Backup pausiert – Speichern fehlgeschlagen");
      const res = await api().create_backup_now(true);
      if (res && res.ok) { showToast(`📦 Backup gespeichert: ${res.filename}`); loadBackupsList(); }
      else showToast("⚠️ " + ((res && res.error) || "Backup fehlgeschlagen"));
    });
    $("btn-import-backup").addEventListener("click", () => importBackupFlow(true));
    $("btn-import-backup-lock").addEventListener("click", () => importBackupFlow(false));
    $("btn-import-backup-setup").addEventListener("click", () => importBackupFlow(false));
    $("btn-adopt-open").addEventListener("click", () => { showAdoptKeyStep(); showAuthPane("adopt"); setTimeout(() => $("adopt-key").focus(), 60); });
    $("btn-adopt-start").addEventListener("click", () => startAdopt(true));
    $("adopt-key").addEventListener("keydown", (e) => { if (e.key === "Enter") startAdopt(true); });
    $("btn-adopt-qr-only").addEventListener("click", () => startAdopt(false));
    $("btn-adopt-newqr").addEventListener("click", async () => {
      const res = await api().adopt_start(adoptKey);
      if (res && res.ok) renderAdoptPairing(res.pairing);
      else showToast("⚠️ " + ((res && res.error) || "Kein neuer Code möglich."));
    });
    $("btn-adopt-back").addEventListener("click", async () => {
      stopAdoptPoll();
      adoptKey = "";
      try { await api().adopt_cancel(); } catch (e) { /* egal */ }
      const st = await api().get_boot_status();
      showAuthPane(st.initialized ? "unlock" : "setup");
    });
    $("btn-open-exports").addEventListener("click", () => api().open_folder("exports"));
    $("btn-open-backups").addEventListener("click", () => api().open_folder("backups"));
    $("btn-open-base").addEventListener("click", () => api().open_folder("base"));
    $("btn-open-base-setup").addEventListener("click", () => api().open_folder("base"));

    $("btn-restore-day").addEventListener("click", async () => {
      const d = state.corruptDate;
      if (!d) return;
      const res = await api().restore_entry_from_backups(d);
      if (res && res.ok) {
        showToast(`🛟 Tag aus Backup gerettet (${res.backup})`);
        const idxRes = await api().get_index();
        if (idxRes && idxRes.ok) state.index = idxRes.index;
        await openDate(d);
      } else {
        showToast("⚠️ " + ((res && res.error) || "Rettung fehlgeschlagen"));
      }
    });

    $("set-lock-windows").addEventListener("change", (e) => saveSettingPartial({ lock_on_windows_lock: e.target.checked }));
    $("set-lock-minimize").addEventListener("change", (e) => saveSettingPartial({ lock_on_minimize: e.target.checked }));

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l" && state.unlocked) {
        e.preventDefault();
        lockVault("Per Strg+L abgemeldet", false, true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && state.unlocked) {
        e.preventDefault();
        flushSave(true);
      } else if (e.key === "Escape") {
        if (!$("confirm-modal").classList.contains("hidden")) {
          $("btn-confirm-cancel").click();
          return;
        }
        if (isLightboxOpen()) { closePhotoLightbox(); return; }
        if (sb.selId) { sb.selId = ""; renderScrapbookPageOnly(); }
      } else if (isLightboxOpen() && document.activeElement !== $("modal-photo-caption")) {
        if (e.key === "ArrowLeft") { e.preventDefault(); showPhotoAt(plb.idx - 1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); showPhotoAt(plb.idx + 1); }
        else if (e.key === "+" || e.key === "=") { e.preventDefault(); setLightboxZoom(plb.scale * 1.25); }
        else if (e.key === "-") { e.preventDefault(); setLightboxZoom(plb.scale / 1.25); }
        else if (e.key === "0") { e.preventDefault(); setLightboxZoom(1); }
        else if (e.key.toLowerCase() === "r") { e.preventDefault(); $("btn-plb-rotate").click(); }
        else if (e.key.toLowerCase() === "l") { e.preventDefault(); $("btn-plb-loupe").click(); }
      } else if (e.key === "Delete" && sb.open && sb.selId && !["INPUT", "TEXTAREA"].includes((document.activeElement || {}).tagName)) {
        e.preventDefault();
        $("btn-sb-del").click();
      }
    });
  }

  let bootPoll = null;
  async function boot() {
    if (state.booted || state.booting) return;
    const bridge = api();
    if (!bridge) return;
    state.booting = true;
    try {
      // Ereignisse nur EIN Mal verknüpfen – auch wenn ein Startversuch fehlschlägt
      if (!state.eventsBound) {
        buildMoodSelector();
        bindAllEvents();
        state.eventsBound = true;
      }
      const status = await bridge.get_boot_status();
      state.today = status.today;
      state.prompts = status.prompts || [];
      state.photoToken = status.photo_token || "";
      state.dataDir = status.data_dir || "";
      state.minPw = status.min_pw || 8;
      state.isWindows = status.is_windows !== false;
      state.booted = true;
      if (bootPoll) {
        clearInterval(bootPoll);
        bootPoll = null;
      }
      document.querySelectorAll(".data-dir-text").forEach((el) => { el.textContent = state.dataDir; });
      document.querySelectorAll(".min-pw-text").forEach((el) => { el.textContent = String(state.minPw); });
      if (!state.isWindows) $("set-lock-windows-row").classList.add("hidden");
      setRemember(status.remember);
      if (!status.initialized) {
        showAuthPane("setup");
        setTimeout(() => $("setup-pw1").focus(), 60);
      } else {
        showAuthPane("unlock");
        // Passwort gemerkt? Dann direkt öffnen
        if (state.remember.active && await unlockWithRemembered(true)) return;
        setTimeout(() => $("unlock-pw").focus(), 60);
      }
    } catch (err) {
      console.error("Boot-Fehler:", err);
    } finally {
      state.booting = false;
    }
  }

  const editor=window.cozyEditor(state,sb,markDirty,renderScrapbookDrawSvg,renderScrapbookPageOnly,false);
  window.addEventListener("pywebviewready", boot);
  document.addEventListener("DOMContentLoaded", () => {
    boot();
    let tries = 0;
    bootPoll = setInterval(() => {
      tries++;
      if (state.booted || tries > 150) {
        clearInterval(bootPoll);
        bootPoll = null;
        return;
      }
      boot();
    }, 80);
  });
})();
