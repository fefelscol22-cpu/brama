(() => {
  "use strict";

  const STORAGE_KEY = "brama.alarms.v1";
  const DAY_LABELS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]; // index 0=Mon...6=Sun
  const DAY_FULL = ["Понедельник","Вторник","Среда","Четверг","Пятница","Суббота","Воскресенье"];

  // --- State ----------------------------------------------------------------
  /** @type {Array<{id:string,h:number,m:number,label:string,days:number[],enabled:boolean,vibrate:boolean,sound:string}>} */
  let alarms = load();
  /** @type {{id:string,timer:number}|null} */
  let nextScheduled = null;
  let ringing = null; // { alarmId, audio, vibrateInterval, wakeLock }
  let editingId = null;

  // --- DOM ------------------------------------------------------------------
  const $clock = document.getElementById("clock");
  const $date = document.getElementById("date");
  const $alarms = document.getElementById("alarms");
  const $addBtn = document.getElementById("addBtn");
  const $editor = document.getElementById("editor");
  const $editorTitle = document.getElementById("editorTitle");
  const $timeInput = document.getElementById("timeInput");
  const $labelInput = document.getElementById("labelInput");
  const $vibrateInput = document.getElementById("vibrateInput");
  const $soundInput = document.getElementById("soundInput");
  const $dayRow = document.getElementById("dayRow");
  const $cancelBtn = document.getElementById("cancelBtn");
  const $saveBtn = document.getElementById("saveBtn");
  const $deleteBtn = document.getElementById("deleteBtn");
  const $ringing = document.getElementById("ringing");
  const $ringingTime = document.getElementById("ringingTime");
  const $ringingLabel = document.getElementById("ringingLabel");
  const $snoozeBtn = document.getElementById("snoozeBtn");
  const $stopBtn = document.getElementById("stopBtn");
  const $hint = document.getElementById("hint");

  // Build day checkboxes
  DAY_LABELS.forEach((d, i) => {
    const id = `day-${i}`;
    const wrap = document.createElement("label");
    wrap.innerHTML = `<input type="checkbox" value="${i}" id="${id}" /><span>${d}</span>`;
    $dayRow.appendChild(wrap);
  });

  // --- Storage --------------------------------------------------------------
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.map(a => ({
        id: String(a.id),
        h: clampInt(a.h, 0, 23),
        m: clampInt(a.m, 0, 59),
        label: typeof a.label === "string" ? a.label : "",
        days: Array.isArray(a.days) ? a.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6) : [],
        enabled: !!a.enabled,
        vibrate: a.vibrate !== false,
        sound: typeof a.sound === "string" ? a.sound : "beep",
      }));
    } catch { return []; }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(alarms)); } catch {}
  }
  function clampInt(v, lo, hi) { v = Number(v) | 0; return Math.min(hi, Math.max(lo, v)); }

  // --- Time helpers ---------------------------------------------------------
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function fmtTime(h, m) { return `${pad(h)}:${pad(m)}`; }

  /** JS Date#getDay() returns 0=Sunday..6=Saturday. Our index is 0=Monday..6=Sunday. */
  function jsDayToIdx(jsDay) { return (jsDay + 6) % 7; }
  function idxToJsDay(idx) { return (idx + 1) % 7; }

  /** Returns the next Date when this alarm should fire (or null if disabled with no days). */
  function nextFireDate(alarm, from = new Date()) {
    if (!alarm.enabled) return null;
    const candidate = new Date(from);
    candidate.setSeconds(0, 0);
    candidate.setHours(alarm.h, alarm.m, 0, 0);

    const hasRepeat = alarm.days && alarm.days.length > 0;

    if (!hasRepeat) {
      // One-shot: fire today if still in future, else tomorrow.
      if (candidate.getTime() <= from.getTime()) {
        candidate.setDate(candidate.getDate() + 1);
      }
      return candidate;
    }

    // Repeating: find next matching day within 7 days
    for (let i = 0; i < 8; i++) {
      const d = new Date(candidate);
      d.setDate(candidate.getDate() + i);
      const idx = jsDayToIdx(d.getDay());
      if (!alarm.days.includes(idx)) continue;
      if (i === 0 && d.getTime() <= from.getTime()) continue;
      return d;
    }
    return null;
  }

  function describeRepeat(days) {
    if (!days || days.length === 0) return "Один раз";
    if (days.length === 7) return "Каждый день";
    const weekdays = [0,1,2,3,4];
    const weekend = [5,6];
    const sorted = [...days].sort((a,b)=>a-b);
    if (sorted.length === 5 && weekdays.every(d => sorted.includes(d))) return "По будням";
    if (sorted.length === 2 && weekend.every(d => sorted.includes(d))) return "По выходным";
    return sorted.map(i => DAY_LABELS[i]).join(", ");
  }

  function describeNext(alarm) {
    const next = nextFireDate(alarm);
    if (!next) return "";
    const now = new Date();
    const ms = next.getTime() - now.getTime();
    if (ms <= 0) return "";
    const totalMin = Math.round(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (totalMin < 60) return `через ${totalMin} мин`;
    if (h < 24) return `через ${h} ч ${m} мин`;
    const days = Math.floor(h / 24);
    const remH = h % 24;
    if (days === 1) return `завтра в ${fmtTime(alarm.h, alarm.m)}`;
    return `через ${days} д ${remH} ч`;
  }

  // --- Rendering ------------------------------------------------------------
  function render() {
    $alarms.innerHTML = "";
    if (alarms.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Будильников пока нет. Нажмите + чтобы добавить.";
      $alarms.appendChild(empty);
      return;
    }
    // Sort: enabled first, then by time
    const sorted = [...alarms].sort((a, b) => {
      if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
      return (a.h * 60 + a.m) - (b.h * 60 + b.m);
    });
    for (const a of sorted) {
      const row = document.createElement("div");
      row.className = "alarm" + (a.enabled ? "" : " disabled");
      row.dataset.id = a.id;
      const meta = [describeRepeat(a.days)];
      if (a.label) meta.unshift(escapeHtml(a.label));
      const next = a.enabled ? describeNext(a) : "";
      row.innerHTML = `
        <div class="alarm-main">
          <div class="alarm-time">${fmtTime(a.h, a.m)}</div>
          <div class="alarm-meta">
            <span>${meta.join(" · ")}</span>
            ${next ? `<span class="next">${next}</span>` : ""}
          </div>
        </div>
        <div class="switch-track" aria-hidden="true"></div>
      `;
      row.addEventListener("click", (e) => {
        // tap on the track toggles, tap elsewhere opens editor
        if (e.target.closest(".switch-track")) {
          toggleAlarm(a.id);
        } else {
          openEditor(a.id);
        }
      });
      $alarms.appendChild(row);
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  }

  function renderClock() {
    const now = new Date();
    $clock.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const opts = { weekday: "long", day: "numeric", month: "long" };
    let s = now.toLocaleDateString("ru-RU", opts);
    $date.textContent = s.charAt(0).toUpperCase() + s.slice(1);
  }

  // --- Editor ---------------------------------------------------------------
  function openEditor(id) {
    editingId = id || null;
    const a = id ? alarms.find(x => x.id === id) : null;
    if (a) {
      $editorTitle.textContent = "Будильник";
      $timeInput.value = fmtTime(a.h, a.m);
      $labelInput.value = a.label || "";
      $vibrateInput.checked = a.vibrate;
      $soundInput.value = a.sound;
      DAY_LABELS.forEach((_, i) => {
        const cb = $dayRow.querySelector(`input[value="${i}"]`);
        cb.checked = a.days.includes(i);
      });
      $deleteBtn.hidden = false;
    } else {
      $editorTitle.textContent = "Новый будильник";
      const now = new Date();
      now.setMinutes(now.getMinutes() + 1);
      $timeInput.value = fmtTime(now.getHours(), now.getMinutes());
      $labelInput.value = "";
      $vibrateInput.checked = true;
      $soundInput.value = "beep";
      DAY_LABELS.forEach((_, i) => {
        $dayRow.querySelector(`input[value="${i}"]`).checked = false;
      });
      $deleteBtn.hidden = true;
    }
    if (typeof $editor.showModal === "function") $editor.showModal();
    else $editor.setAttribute("open", "");
  }
  function closeEditor() {
    if (typeof $editor.close === "function") $editor.close();
    else $editor.removeAttribute("open");
    editingId = null;
  }

  function readEditor() {
    const t = ($timeInput.value || "").split(":");
    const h = clampInt(t[0], 0, 23);
    const m = clampInt(t[1], 0, 59);
    const days = Array.from($dayRow.querySelectorAll("input:checked")).map(i => Number(i.value));
    return {
      h, m,
      label: $labelInput.value.trim(),
      days,
      enabled: true,
      vibrate: $vibrateInput.checked,
      sound: $soundInput.value,
    };
  }

  $addBtn.addEventListener("click", () => openEditor(null));
  $cancelBtn.addEventListener("click", () => closeEditor());
  $editor.addEventListener("cancel", (e) => { e.preventDefault(); closeEditor(); });
  $saveBtn.addEventListener("click", () => {
    const data = readEditor();
    if (editingId) {
      const a = alarms.find(x => x.id === editingId);
      if (a) Object.assign(a, data);
    } else {
      alarms.push({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), ...data });
    }
    save();
    closeEditor();
    reschedule();
    render();
    // Prime audio so iOS will allow it later from background timer
    primeAudio();
  });
  $deleteBtn.addEventListener("click", () => {
    if (!editingId) return;
    alarms = alarms.filter(x => x.id !== editingId);
    save();
    closeEditor();
    reschedule();
    render();
  });

  function toggleAlarm(id) {
    const a = alarms.find(x => x.id === id);
    if (!a) return;
    a.enabled = !a.enabled;
    save();
    reschedule();
    render();
    if (a.enabled) primeAudio();
  }

  // --- Scheduling -----------------------------------------------------------
  function pickNext() {
    const now = new Date();
    let best = null;
    for (const a of alarms) {
      const d = nextFireDate(a, now);
      if (!d) continue;
      if (!best || d.getTime() < best.date.getTime()) best = { alarm: a, date: d };
    }
    return best;
  }

  function reschedule() {
    if (nextScheduled) { clearTimeout(nextScheduled.timer); nextScheduled = null; }
    const next = pickNext();
    if (!next) return;
    let ms = next.date.getTime() - Date.now();
    // setTimeout max is ~24.8 days. We'll re-check every minute anyway via tick().
    ms = Math.max(0, Math.min(ms, 60 * 1000));
    const timer = setTimeout(() => {
      const fireAt = next.date.getTime();
      if (Date.now() >= fireAt - 500) {
        trigger(next.alarm);
      } else {
        reschedule();
      }
    }, ms);
    nextScheduled = { id: next.alarm.id, timer };
  }

  // Watchdog: in case timers drift (background tab on mobile), check every second.
  setInterval(() => {
    renderClock();
    if (ringing) return;
    const next = pickNext();
    if (!next) return;
    if (Date.now() >= next.date.getTime() - 250) {
      trigger(next.alarm);
    }
  }, 1000);

  // Re-render meta every 30s so "через X мин" stays fresh
  setInterval(() => { if (!ringing) render(); }, 30000);

  // --- Trigger / Ringing ----------------------------------------------------
  async function trigger(alarm) {
    if (ringing) return;
    // If one-shot, disable it now
    if (!alarm.days || alarm.days.length === 0) {
      alarm.enabled = false;
      save();
    }
    const wakeLock = await requestWakeLock();
    const audio = startSound(alarm.sound);
    const vibrateInterval = alarm.vibrate ? startVibration() : null;
    ringing = { alarmId: alarm.id, audio, vibrateInterval, wakeLock };

    $ringingTime.textContent = fmtTime(alarm.h, alarm.m);
    $ringingLabel.textContent = alarm.label || "Будильник";
    $ringing.hidden = false;

    // Try to notify (works as PWA on Android; iOS Safari ignores)
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("Будильник", { body: alarm.label || fmtTime(alarm.h, alarm.m), tag: "brama-alarm" });
      }
    } catch {}

    render();
  }

  function stopRinging() {
    if (!ringing) return;
    try { ringing.audio && ringing.audio.stop(); } catch {}
    if (ringing.vibrateInterval) clearInterval(ringing.vibrateInterval);
    try { if (navigator.vibrate) navigator.vibrate(0); } catch {}
    try { ringing.wakeLock && ringing.wakeLock.release && ringing.wakeLock.release(); } catch {}
    ringing = null;
    $ringing.hidden = true;
    reschedule();
    render();
  }

  function snooze(minutes = 5) {
    if (!ringing) return;
    const a = alarms.find(x => x.id === ringing.alarmId);
    stopRinging();
    if (!a) return;
    // Create a transient one-shot alarm in N minutes
    const t = new Date(Date.now() + minutes * 60 * 1000);
    alarms.push({
      id: "snooze-" + Date.now(),
      h: t.getHours(), m: t.getMinutes(),
      label: (a.label ? a.label + " · " : "") + "Отложено",
      days: [], enabled: true, vibrate: a.vibrate, sound: a.sound,
    });
    save();
    reschedule();
    render();
  }

  $stopBtn.addEventListener("click", () => stopRinging());
  $snoozeBtn.addEventListener("click", () => snooze(5));

  // --- Audio (Web Audio synth, no asset files) ------------------------------
  let audioCtx = null;
  function ensureAudio() {
    if (audioCtx) return audioCtx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    return audioCtx;
  }
  function primeAudio() {
    const ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(()=>{});
    // Silent ping so iOS unlocks the audio context
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.01);
  }

  function startSound(kind) {
    const ctx = ensureAudio();
    if (!ctx) return { stop() {} };
    if (ctx.state === "suspended") ctx.resume().catch(()=>{});

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    master.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.05);

    const nodes = [];
    let stopped = false;
    let loopTimer = null;

    function blip(freq, dur, type = "sine", vol = 0.5, delay = 0) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = 0.0001;
      o.connect(g).connect(master);
      const t0 = ctx.currentTime + delay;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
      nodes.push(o, g);
    }

    function pattern() {
      if (stopped) return;
      if (kind === "chime") {
        blip(880, 0.4, "sine", 0.5, 0);
        blip(1320, 0.5, "sine", 0.4, 0.2);
        blip(1760, 0.6, "sine", 0.3, 0.45);
      } else if (kind === "rise") {
        for (let i = 0; i < 5; i++) blip(440 + i * 110, 0.18, "triangle", 0.5, i * 0.15);
      } else if (kind === "siren") {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sawtooth";
        const t0 = ctx.currentTime;
        o.frequency.setValueAtTime(600, t0);
        o.frequency.linearRampToValueAtTime(1100, t0 + 0.4);
        o.frequency.linearRampToValueAtTime(600, t0 + 0.8);
        g.gain.value = 0.0001;
        g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
        o.connect(g).connect(master);
        o.start(t0); o.stop(t0 + 0.9);
        nodes.push(o, g);
      } else { // beep
        blip(880, 0.25, "square", 0.45, 0);
        blip(880, 0.25, "square", 0.45, 0.4);
      }
      loopTimer = setTimeout(pattern, 1000);
    }
    pattern();

    return {
      stop() {
        stopped = true;
        if (loopTimer) clearTimeout(loopTimer);
        try { master.gain.cancelScheduledValues(ctx.currentTime); } catch {}
        try { master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.1); } catch {}
        setTimeout(() => {
          for (const n of nodes) { try { n.disconnect && n.disconnect(); } catch {} }
        }, 200);
      },
    };
  }

  function startVibration() {
    if (!navigator.vibrate) return null;
    try { navigator.vibrate([400, 200, 400, 200, 400, 800]); } catch {}
    return setInterval(() => {
      try { navigator.vibrate([400, 200, 400, 200, 400, 800]); } catch {}
    }, 2500);
  }

  async function requestWakeLock() {
    try {
      if ("wakeLock" in navigator) {
        return await navigator.wakeLock.request("screen");
      }
    } catch {}
    return null;
  }

  // --- Notifications (best-effort, mainly for Android PWA) -----------------
  if ("Notification" in window && Notification.permission === "default") {
    // Ask lazily on first interaction so we don't spam
    document.addEventListener("click", () => {
      try { Notification.requestPermission(); } catch {}
    }, { once: true });
  }

  // --- Hint banner ----------------------------------------------------------
  function showHint() {
    const isStandalone = matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (isStandalone) {
      $hint.textContent = "Держите вкладку открытой — будильник работает, пока приложение запущено.";
    } else {
      $hint.textContent = "Совет: добавьте на главный экран («Поделиться» → «На экран „Домой“»), чтобы открывать как приложение.";
    }
  }

  // --- Service worker (offline) --------------------------------------------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(()=>{});
    });
  }

  // --- Boot -----------------------------------------------------------------
  renderClock();
  render();
  reschedule();
  showHint();

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      renderClock();
      reschedule();
      render();
    }
  });
})();
