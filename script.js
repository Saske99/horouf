    const DEFAULT_FIREBASE_CONFIG = {
      apiKey: "AIzaSyDkEoTaeE3dbVUGbaZxfyQcAUl02nm3H6c",
      authDomain: "game-letters.firebaseapp.com",
      databaseURL: "https://game-letters-default-rtdb.firebaseio.com",
      projectId: "game-letters",
      storageBucket: "game-letters.firebasestorage.app",
      messagingSenderId: "578589407919",
      appId: "1:578589407919:web:c9497c0aa0c9859d72325a",
      measurementId: "G-DXQ2EL7T6V"
    };

    const BASE_CATEGORIES = [
      { key: "person", label: "اسم إنسان" },
      { key: "animal", label: "حيوان" },
      { key: "plant", label: "نبات" },
      { key: "object", label: "جماد" },
      { key: "place", label: "مدينة أو بلد" }
    ];
    const JUDGE_URL = "/api/judge"; // ضع هنا رابط الـ Worker
    const DOTLESS_SENTENCE = "جملة من 3 كلمات بدون نقاط";
    const DOTLESS_LETTERS = "احدرسصطعكلمهو";
    const TARGETS = [500, 1000];
    const BOTS = [{ id: "bot_alaa", name: "علاء" }, { id: "bot_sara", name: "سارة" }];
    const targetOf = (room) => TARGETS.includes(room?.target) ? room.target : 1000;
    const ROUND_DURATION_SEC = 60;
    const EASY_WILDCARDS = [
      "أكلة", "أكلة شعبية", "مهنة", "ماركة", "شخصية مشهورة",
      "اسم لاعب", "اسم ممثل", "لقب أو كنية", "سيارة", "مشروبات",
      "لون", "فيلم أو مسلسل", "رياضة", "حيوان بحري", "أداة منزلية"
    ];
    const HARD_WILDCARDS = [
      "مثل شعبي أو حكمة", "مثل عراقي مشهور", "مقولة مشهورة",
      "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح",
      "شيء موجود بالمطبخ", "مصطلح علمي أو تقني",
      "اسم شاعر أو كاتب", "صفة أو شعور"
    ];
    const WILDCARDS = [...EASY_WILDCARDS, ...HARD_WILDCARDS];
    const ALL_ROULETTE_LETTERS = ["ا","ب","ت","ث","ج","ح","خ","د","ذ","ر","ز","س","ش","ص","ض","ط","ظ","ع","غ","ف","ق","ك","ل","م","ن","ه","و","ي"];
    const ALLOWED_LETTERS = ["ا","ب","ت","ج","ح","خ","د","ر","ز","س","ش","ص","ط","ع","غ","ف","ق","ك","ل","م","ن","ه","و","ي"];
    const HARD_LETTERS = ["خ","غ","ط","ص","ض","ظ","ز","ذ","ق","ث"];
    const HARD_START_END_PAIRS = {
      "خ": ["ب", "م", "ر"],
      "غ": ["ب", "ر", "م"],
      "ط": ["ق", "ر", "ب"],
      "ص": ["ر", "ف", "ق"],
      "ض": ["ء", "ب"],
      "ظ": ["ل", "م"],
      "ز": ["ر", "م", "ن"],
      "ذ": ["ك", "ب"],
      "ق": ["م", "ل", "ب"],
      "ث": ["ر", "ب"]
    };

    function secureRandomInt(max) {
      if (max <= 0) return 0;
      if (window.crypto && window.crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        const limit = Math.floor(0x100000000 / max) * max;
        let val = 0;
        do {
          window.crypto.getRandomValues(arr);
          val = arr[0];
        } while (val >= limit);
        return val % max;
      }
      return Math.floor(Math.random() * max);
    }

    function shuffleArray(list = []) {
      const arr = [...list];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = secureRandomInt(i + 1);
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }

    const state = {
      playerId: localStorage.getItem("horouf_pid") || ("p_" + Math.random().toString(36).slice(2, 9)),
      roomCode: localStorage.getItem("horouf_room") || "",
      room: null,
      lastRoundKey: "",
      answers: {},
      submittedEarly: false,
      saveTimer: null,
      spinTimer: null,
      spinStopTimer: null,
      spinDoneTimer: null,
      spinLockedPlayed: false,
      activeSpinKey: "",
      tickTimer: null,
      reviewTriggerTimer: null,
      lastBeepSec: null,
      roundEndPlayed: false,
      renderedRoundForForm: null,
      firebaseDb: null,
      roomRef: null,
      demoChannel: null,
      manualLeave: false,
      hostClosedHandled: false,
      joinReqId: localStorage.getItem("horouf_req_id") || "",
      pendingName: "",
      pendingCode: "",
      serverOffsetMs: 0,
      hostSpectateOnly: false,
      watchedPlayerId: null
    };
    localStorage.setItem("horouf_pid", state.playerId);

    const $ = (id) => document.getElementById(id);
    const drawn = {};
    const setHtml = (id, html) => { if (drawn[id] !== html) { $(id).innerHTML = html; drawn[id] = html; } };
    const toast = (msg) => {
      const el = $("toast");
      el.textContent = msg;
      el.classList.remove("hidden");
      clearTimeout(toast._t);
      toast._t = setTimeout(() => el.classList.add("hidden"), 2300);
    };

    const sfx = {
      enabled: localStorage.getItem("horouf_sound") !== "off",
      ctx: null,
      ensure() {
        if (!this.enabled) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!this.ctx) this.ctx = new AudioCtx();
        if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
        return this.ctx;
      },
      tone({ freq = 520, endFreq = null, duration = 0.08, type = "sine", volume = 0.07, delay = 0 }) {
        const ctx = this.ensure();
        if (!ctx) return;
        const t = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + duration + 0.02);
      },
      spinTick() { this.tone({ freq: 440, duration: 0.04, type: "triangle", volume: 0.04 }); },
      letterLocked() {
        this.tone({ freq: 523.25, duration: 0.11, type: "triangle", volume: 0.085 });
        this.tone({ freq: 783.99, duration: 0.2, type: "sine", volume: 0.095, delay: 0.08 });
      },
      countdownTick(urgent = false) {
        this.tone({ freq: urgent ? 880 : 660, duration: 0.055, type: "sine", volume: urgent ? 0.075 : 0.045 });
      },
      roundEnd() {
        this.tone({ freq: 587.33, duration: 0.13, type: "triangle", volume: 0.085 });
        this.tone({ freq: 440, duration: 0.25, type: "sawtooth", volume: 0.05, delay: 0.12 });
      }
    };

    function syncSoundBtn() { $("soundBtn").textContent = sfx.enabled ? "🔊" : "🔇"; }
    $("soundBtn").onclick = () => {
      sfx.enabled = !sfx.enabled;
      localStorage.setItem("horouf_sound", sfx.enabled ? "on" : "off");
      if (sfx.enabled) sfx.ensure();
      syncSoundBtn();
      toast(sfx.enabled ? "تم تشغيل الصوت" : "تم كتم الصوت");
    };
    syncSoundBtn();

    function getCategories(room) {
      return [...BASE_CATEGORIES, { key: "wildcard", label: room?.wildcard || "خانة إضافية", isWildcard: true }];
    }
    function isHostSpectating(room) {
      return Boolean(room?.hostSpectateOnly && room?.hostId);
    }
    function getActivePlayers(room) {
      const spectateHostId = isHostSpectating(room) ? room.hostId : null;
      return Object.values(room?.players || {}).filter(p =>
        p && !p.left && p.id && String(p.name || "").trim() && p.id !== spectateHostId
      );
    }
    function escapeHtml(str = "") {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }
    function normalizeAr(str = "") {
      return String(str).normalize("NFKC").toLowerCase()
        .replace(/[\p{Mark}\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu, "")
        .replace(/[إأآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
    }
    const ARABIC_ONLY = /^(?:(?=\p{Script=Arabic})\p{Letter}| )+$/u;
    function fmtTime(sec) {
      sec = Math.max(0, Math.ceil(sec));
      return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
    }
    function nowServer() {
      return Date.now() + (state.serverOffsetMs || 0);
    }
    function showScreen(id) {
      if (id !== "reviewScreen") $("aiOverlay").classList.add("hidden");
      if (["authScreen","modeScreen","devScreen"].includes(id)) localStorage.setItem("horouf_screen", id);
      else localStorage.setItem("horouf_screen", "room");
      ["authScreen","modeScreen","lobbyScreen","spinScreen","playScreen","reviewScreen","resultsScreen","devScreen"]
        .forEach(s => $(s).classList.toggle("hidden", s !== id));
    }

    function resetLocalRoundState(roundKey) {
      if (state.lastRoundKey === roundKey) return;
      state.lastRoundKey = roundKey;
      state.answers = {};
      state.submittedEarly = false;
      state.renderedRoundForForm = null;
      state.lastBeepSec = null;
      state.roundEndPlayed = false;
      state.spinLockedPlayed = false;
      clearTimeout(state.saveTimer);
      clearTimeout(state.reviewTriggerTimer);
      state.reviewTriggerTimer = null;
    }

    function loadFirebaseIfConfigured() {
      if (!window.firebase) return;
      try {
        if (!firebase.apps.length) firebase.initializeApp(DEFAULT_FIREBASE_CONFIG);
        state.firebaseDb = firebase.database();
        state.firebaseDb.ref(".info/serverTimeOffset").on("value", (snap) => {
          const off = snap.val();
          if (typeof off === "number" && Number.isFinite(off)) {
            state.serverOffsetMs = off;
          }
        });
        $("modeLabel").textContent = "حرف واحد… وعقلك على المحك";
      } catch { toast("تعذر الاتصال بـ Firebase"); }
    }

    function subscribeRoom(code) {
      state.manualLeave = false;
      if (state.firebaseDb) {
        if (state.roomRef) state.roomRef.off();
        state.roomRef = state.firebaseDb.ref("rooms/" + code);
        state.roomRef.on("value", (snap) => {
          const val = snap.val();
          if (!val) {
            if (state.manualLeave) { state.room = null; render(); }
            else if (state.room && state.room.hostId !== state.playerId && !state.hostClosedHandled) {
              state.hostClosedHandled = true;
              $("hostClosedModal").classList.remove("hidden");
            }
            return;
          }
          if (val.status === "closed" && val.hostId !== state.playerId && !state.hostClosedHandled) {
            state.hostClosedHandled = true;
            state.room = val;
            $("hostClosedModal").classList.remove("hidden");
            return;
          }
          if (val.players?.[state.playerId]?.kicked) {
            cleanupLocalSession();
            toast("الهوست طلعك من الغرفة");
            return;
          }
          state.room = val;
          keepPresence(val);
          safeRender();
        });
      } else {
        if (state.demoChannel) state.demoChannel.close();
        state.demoChannel = new BroadcastChannel("horouf_room_" + code);
        state.demoChannel.onmessage = (ev) => { if (ev.data) { state.room = ev.data; render(); } };
        const saved = localStorage.getItem("horouf_demo_" + code);
        if (saved) { state.room = JSON.parse(saved); render(); }
      }
    }

    function patchRoom(patchObj) {
      if (!state.roomCode) return Promise.resolve();
      if (state.firebaseDb) {
        return state.firebaseDb.ref("rooms/" + state.roomCode).update(patchObj).catch((err) => {
          toast("خطأ بـ Firebase: " + (err?.message || "تحقق من Rules"));
        });
      }
      const next = structuredClone(state.room || {});
      for (const [path, val] of Object.entries(patchObj)) {
        const parts = path.split("/");
        let cur = next;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] = cur[parts[i]] || {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = val;
      }
      state.room = next;
      localStorage.setItem("horouf_demo_" + state.roomCode, JSON.stringify(next));
      state.demoChannel?.postMessage(next);
      render();
      return Promise.resolve();
    }

    function readFormAnswers() {
      const cats = getCategories(state.room);
      const out = { ...(state.answers || {}) };
      cats.forEach(c => {
        const el = document.querySelector(`[data-cat="${c.key}"]`);
        if (el) out[c.key] = el.value.trim();
      });
      state.answers = out;
      return out;
    }

    function syncAnswersNow(markFinished = false, markSubmitted = false) {
      clearTimeout(state.saveTimer);
      if (!state.room?.players?.[state.playerId]) return Promise.resolve();
      if (state.room?.hostId === state.playerId && state.room?.hostSpectateOnly) return Promise.resolve();
      const payload = readFormAnswers();
      const now = nowServer();
      const patch = { [`players/${state.playerId}/answers`]: payload };
      if (markFinished && !state.room?.players?.[state.playerId]?.finishedAt) {
        patch[`players/${state.playerId}/finishedAt`] = now;
      }
      if (markSubmitted) {
        patch[`players/${state.playerId}/submittedAt`] = now;
      }
      const p = patchRoom(patch);
      if ($("saveStatusLabel")) {
        $("saveStatusLabel").textContent = markSubmitted ? "تم الإرسال وحفظ القائمة" : "تم الحفظ";
      }
      return p;
    }

    function scheduleAutoSave() {
      if ($("saveStatusLabel")) $("saveStatusLabel").textContent = "جاري الحفظ...";
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(() => syncAnswersNow(false, false), 320);
    }

    function allPlayersSubmitted(room) {
      const players = getActivePlayers(room);
      if (!players.length) return false;
      return players.every(p => p.online === false || Boolean(p.submittedAt));
    }

    function allPlayersReady(room) {
      const players = getActivePlayers(room);
      if (!players.length) return false;
      return players.every(p => Boolean(p.finishedAt) || Boolean(p.submittedAt));
    }

    function scheduleAutoReviewForHost(room, delayMs = 1300) {
      if (room.hostId !== state.playerId || room.status !== "playing") return;
      if (state.reviewTriggerTimer) return;
      state.reviewTriggerTimer = setTimeout(() => {
        state.reviewTriggerTimer = null;
        if (state.room?.status === "playing") {
          patchRoom({ status: "review", reviewIndex: 0, reviewApprovals: {} });
        }
      }, delayMs);
    }

    function buildPlayForm(room) {
      const formKey = `${room.roundNum || 1}_${room.letter}_${room.wildcard}`;
      if (state.renderedRoundForForm === formKey) return;
      state.renderedRoundForForm = formKey;

      const cats = getCategories(room);
      const saved = room.players?.[state.playerId]?.answers || {};
      state.answers = { ...saved };

      $("categoriesForm").innerHTML = cats.map(c => `
        <div class="field-group ${c.isWildcard ? "wildcard" : ""}">
          <label class="field-label">
            <span>${escapeHtml(c.label)}</span>
            ${c.isWildcard ? '<span class="badge host" style="padding:2px 8px;font-size:.72rem">عشوائية</span>' : ""}
          </label>
          <input data-cat="${c.key}" value="${(state.answers[c.key] || "").replace(/"/g, "&quot;")}" placeholder="${escapeHtml(c.label === DOTLESS_SENTENCE ? "جملة مفهومة من 3 كلمات بدون نقاط" : `اكتب ${c.label} يبدأ بحرف ${room.letter}`)}" autocomplete="off" />
        </div>
      `).join("");

      $("categoriesForm").querySelectorAll("input[data-cat]").forEach(inp => {
        inp.addEventListener("input", (e) => {
          state.answers[e.target.dataset.cat] = e.target.value.trim();
          scheduleAutoSave();
        });
      });
    }

    function clearNameError() {
      $("nameInput").classList.remove("input-error");
      $("nameErrorMsg").classList.add("hidden");
    }

    function requirePlayerName() {
      const name = $("nameInput").value.trim();
      if (!name) {
        $("nameInput").classList.add("input-error");
        $("nameErrorMsg").classList.remove("hidden");
        $("nameInput").focus();
        toast("ضروري تكتب اسمك أولاً");
        return null;
      }
      clearNameError();
      return name;
    }

    $("nameInput").addEventListener("input", () => {
      if ($("nameInput").value.trim()) clearNameError();
    });

    async function createRoom(solo = false) {
      const name = requirePlayerName();
      if (!name) return;
      sfx.ensure();
      if (!state.playerId) return toast("لحظة، دا نتصل...");
      const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[secureRandomInt(32)]).join("");
      state.roomCode = code;
      state.lastRoundKey = "";
      localStorage.setItem("horouf_room", code);
      const room = {
        code, hostId: state.playerId, status: "lobby", duration: ROUND_DURATION_SEC,
        letter: "", wildcard: WILDCARDS[0], usedLetters: [], spinEnd: 0, playStart: 0, timerEnd: 0, roundNum: 1,
        activeVote: null, overrides: {}, solo, target: state.target,
        players: { [state.playerId]: { id: state.playerId, name, score: 0, answers: {}, finishedAt: null, submittedAt: null } }
      };
      if (solo) BOTS.forEach(b => { room.players[b.id] = { ...b, bot: true, score: 0 }; });
      state.room = room;
      if (state.firebaseDb) {
        try {
          const res = await state.firebaseDb.ref("rooms/" + code).transaction(cur => cur === null ? room : undefined, undefined, false);
          if (!res.committed) return createRoom(solo);
        } catch (err) { return toast("تعذر إنشاء الغرفة: " + err.message); }
      } else {
        localStorage.setItem("horouf_demo_" + code, JSON.stringify(room));
      }
      subscribeRoom(code);
      render();
    }

    function findExistingPlayerByName(room, name) {
      const target = normalizeAr(name);
      if (!target) return null;
      return Object.values(room?.players || {}).find(p => normalizeAr(p.name) === target) || null;
    }

    function joinRoom() {
      if (!state.playerId) return toast("لحظة، دا نتصل...");
      const name = requirePlayerName();
      if (!name) return;
      sfx.ensure();
      const code = $("roomCodeInput").value.trim().toUpperCase();
      if (!code) return toast("اكتب كود الغرفة");

      state.pendingName = name;
      state.pendingCode = code;
      state.roomCode = code;
      state.lastRoundKey = "";
      localStorage.setItem("horouf_room", code);
      subscribeRoom(code);

      state.joinApproved = false;
      state.pendingJoinSent = false;
      const attemptStartedAt = Date.now();
      const finishJoinAttempt = () => {
        if (state.pendingJoinSent || state.joinApproved || state.roomCode !== code) return;
        const r = state.room;
        if (!r || r.status === "closed") {
          if (Date.now() - attemptStartedAt < 2200) {
            setTimeout(finishJoinAttempt, 350);
            return;
          }
          toast("الغرفة غير موجودة أو مغلقة");
          cleanupLocalSession();
          return;
        }
        if (r.solo && r.hostId !== state.playerId) {
          toast("هاي غرفة تحدي فردي");
          cleanupLocalSession();
          return;
        }
        const mine = r.players?.[state.playerId];
        if (mine) {
          state.joinApproved = true;
          rejoinRoom();
          return;
        }
        const existingByName = findExistingPlayerByName(r, name);
        if (existingByName) {
          toast("هذا الاسم مستعمل، اختار غيره");
          cleanupLocalSession();
          return;
        }

        if (r.status !== "lobby" && r.status !== "results") {
          toast("الغرفة الآن في جولة مفتوحة، يرجى الانتظار");
          cleanupLocalSession();
          return;
        }

        const reqId = state.playerId;
        state.pendingJoinSent = true;
        state.joinReqId = reqId;
        localStorage.setItem("horouf_req_id", reqId);
        patchRoom({
          [`joinRequests/${reqId}`]: {
            id: reqId,
            requesterId: state.playerId,
            name,
            createdAt: nowServer(),
            status: "pending"
          }
        });
        $("waitingJoinText").textContent = `بانتظار موافقة الهوست على دخولك باسم "${name}"...`;
        $("waitingJoinModal").classList.remove("hidden");
      };

      setTimeout(finishJoinAttempt, 450);
    }

    async function rejoinRoom() {
      await patchRoom({ [`players/${state.playerId}/left`]: false, [`players/${state.playerId}/online`]: true });
      registerPresence();
      if (state.roomRef) {
        const snap = await state.roomRef.once("value").catch(() => null);
        if (snap?.val()) state.room = snap.val();
      }
      safeRender();
    }

    async function aiEnabled(mode) {
      if (!state.firebaseDb) return localStorage.getItem("horouf_ai_" + mode) !== "off";
      try {
        const snap = await Promise.race([
          state.firebaseDb.ref("settings/ai/" + mode).once("value"),
          new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 2500))
        ]);
        return snap.val() !== false;
      } catch { return true; }
    }

    const AI_SWITCHES = { solo: ["aiSoloBtn", "التحدي الفردي"], group: ["aiGroupBtn", "التحدي الجماعي"] };
    function paintAiSwitch(mode, on) {
      const [id, label] = AI_SWITCHES[mode];
      $(id).textContent = `${label}: الذكاء ${on ? "شغال" : "مطفي"}`;
      $(id).classList.toggle("on", on);
      $(id).dataset.on = on ? "1" : "";
    }
    async function loadAiSwitches() {
      for (const mode of Object.keys(AI_SWITCHES)) paintAiSwitch(mode, await aiEnabled(mode));
    }
    Object.entries(AI_SWITCHES).forEach(([mode, [id]]) => {
      $(id).onclick = async () => {
        const next = !$(id).dataset.on;
        try {
          if (state.firebaseDb) await state.firebaseDb.ref("settings/ai/" + mode).set(next);
          else localStorage.setItem("horouf_ai_" + mode, next ? "on" : "off");
          paintAiSwitch(mode, next);
          toast(next ? "تشغل، من الجولة الجاية" : "انطفى، من الجولة الجاية");
        } catch { toast("ما انحفظ، ضيف قاعدة settings بـ Firebase Rules"); }
      };
    });

    function pickLetter(used = [], isHard = false) {
      const usedNorm = new Set((used || []).map(l => normalizeAr(l)));
      const basePool = isHard ? HARD_LETTERS : ALLOWED_LETTERS;
      let pool = shuffleArray(basePool.filter(l => !usedNorm.has(normalizeAr(l))));
      if (!pool.length) {
        pool = shuffleArray(ALLOWED_LETTERS.filter(l => !usedNorm.has(normalizeAr(l))));
      }
      if (!pool.length) {
        pool = shuffleArray(isHard ? HARD_LETTERS : ALLOWED_LETTERS);
      }
      if (!pool.length) return "ا";
      return pool[secureRandomInt(pool.length)];
    }
    const LETTER_COMPATIBLE_EASY_WILDCARDS = {
      "ا": ["أكلة", "أكلة شعبية", "مهنة", "ماركة", "شخصية مشهورة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "سيارة", "مشروبات", "لون", "رياضة"],
      "ب": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "سيارة", "مشروبات", "لون", "فيلم أو مسلسل", "حيوان بحري"],
      "ت": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "مشروبات", "رياضة", "أداة منزلية"],
      "ج": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "مشروبات", "رياضة"],
      "ح": ["أكلة", "أكلة شعبية", "مهنة", "ماركة", "شخصية مشهورة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "مشروبات", "رياضة"],
      "خ": ["أكلة", "مهنة", "اسم لاعب", "لقب أو كنية", "لون", "رياضة", "أداة منزلية"],
      "د": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "سيارة", "رياضة", "حيوان بحري"],
      "ر": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "سيارة", "لون", "رياضة"],
      "ز": ["أكلة", "مهنة", "اسم لاعب", "لقب أو كنية", "لون", "رياضة"],
      "س": ["أكلة", "أكلة شعبية", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "سيارة", "مشروبات", "رياضة", "حيوان بحري"],
      "ش": ["أكلة", "مهنة", "ماركة", "شخصية مشهورة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "رياضة"],
      "ص": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "رياضة", "أداة منزلية"],
      "ط": ["أكلة", "مهنة", "اسم لاعب", "لقب أو كنية", "رياضة", "أداة منزلية"],
      "ع": ["أكلة", "مهنة", "ماركة", "شخصية مشهورة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "مشروبات", "رياضة"],
      "غ": ["أكلة", "مهنة", "اسم لاعب", "لقب أو كنية", "رياضة"],
      "ف": ["أكلة", "أكلة شعبية", "مهنة", "ماركة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "مشروبات", "لون", "رياضة"],
      "ق": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "مشروبات", "أداة منزلية"],
      "ك": ["أكلة", "أكلة شعبية", "مهنة", "ماركة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "سيارة", "مشروبات", "لون", "رياضة", "أداة منزلية"],
      "ل": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "سيارة", "لون", "أداة منزلية"],
      "م": ["أكلة", "أكلة شعبية", "مهنة", "ماركة", "شخصية مشهورة", "اسم لاعب", "اسم ممثل", "لقب أو كنية", "سيارة", "مشروبات", "فيلم أو مسلسل", "رياضة"],
      "ن": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "مشروبات", "رياضة"],
      "ه": ["أكلة", "مهنة", "اسم لاعب", "لقب أو كنية", "رياضة"],
      "و": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "لون", "رياضة"],
      "ي": ["أكلة", "مهنة", "ماركة", "اسم لاعب", "لقب أو كنية", "رياضة"]
    };

    const LETTER_COMPATIBLE_HARD_WILDCARDS = {
      "خ": ["مثل شعبي أو حكمة", "مثل عراقي مشهور", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "شيء موجود بالمطبخ", "مقولة مشهورة", "صفة أو شعور"],
      "غ": ["مثل شعبي أو حكمة", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "مقولة مشهورة", "صفة أو شعور"],
      "ط": ["مثل شعبي أو حكمة", "مثل عراقي مشهور", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "شيء موجود بالمطبخ", "صفة أو شعور"],
      "ص": ["مثل شعبي أو حكمة", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "شيء موجود بالمطبخ", "مصطلح علمي أو تقني", "صفة أو شعور"],
      "ض": ["مثل شعبي أو حكمة", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "صفة أو شعور"],
      "ظ": ["كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "صفة أو شعور"],
      "ز": ["مثل شعبي أو حكمة", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "شيء موجود بالمطبخ", "صفة أو شعور"],
      "ذ": ["كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "مقولة مشهورة", "صفة أو شعور"],
      "ق": ["مثل شعبي أو حكمة", "مثل عراقي مشهور", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "مصطلح علمي أو تقني", "اسم شاعر أو كاتب", "صفة أو شعور"],
      "ث": ["مثل شعبي أو حكمة", "كلمة من مقطعين", "جملة من 3 كلمات بدون نقاط", "صفة مدح", "شيء موجود بالمطبخ", "صفة أو شعور"]
    };

    function pickWildcard(prev, isHard = false, letter = "") {
      const lNorm = normalizeAr(letter || "");
      const compatMap = isHard ? LETTER_COMPATIBLE_HARD_WILDCARDS : LETTER_COMPATIBLE_EASY_WILDCARDS;
      const fallbackList = isHard ? HARD_WILDCARDS : EASY_WILDCARDS;
      const list = [...((compatMap[lNorm] && compatMap[lNorm].length) ? compatMap[lNorm] : fallbackList)];
      if (isHard && HARD_START_END_PAIRS[lNorm]?.length) {
        const endLetters = HARD_START_END_PAIRS[lNorm];
        const endLetter = endLetters[secureRandomInt(endLetters.length)];
        list.push(`كلمة تبدأ بحرف (${letter}) وتنتهي بـ (${endLetter})`);
      }
      if (!DOTLESS_LETTERS.includes(lNorm)) {
        const x = list.indexOf(DOTLESS_SENTENCE);
        if (x >= 0) list.splice(x, 1);
      }
      const pool = shuffleArray(list.filter(w => w !== prev));
      const srcList = pool.length ? pool : shuffleArray(list);
      return srcList[secureRandomInt(srcList.length)];
    }

    async function startRound(nextNum) {
      if (state.starting) return;
      if (state.room?.hostSpectateOnly && getActivePlayers(state.room).filter(p => p.online !== false).length < 2) {
        return toast("وضع الحكم يحتاج لاعبين اثنين على الأقل");
      }
      sfx.ensure();
      const duration = ROUND_DURATION_SEC;
      const now = nowServer();
      const spinDuration = 2200;
      const lockHoldDuration = 1800;
      const roundNum = typeof nextNum === "number" ? nextNum : (state.room.roundNum || 1);
      const isHardRound = (roundNum % 5 === 0);
      const usedLetters = state.room.usedLetters || [];
      const letter = pickLetter(usedLetters, isHardRound);
      const baseUsed = letter ? usedLetters : [];
      const finalLetter = letter || pickLetter([], isHardRound);
      const wildcard = pickWildcard(state.room.wildcard, isHardRound, finalLetter);

      state.lastRoundKey = "";
      resetLocalRoundState(`${roundNum}_${finalLetter}`);
      clearInterval(state.spinTimer);
      clearTimeout(state.spinStopTimer);
      clearTimeout(state.spinDoneTimer);

      const patch = {
        status: "spinning",
        roundNum,
        isHardRound,
        duration,
        letter: finalLetter,
        wildcard,
        usedLetters: [...baseUsed, finalLetter],
        scoredRound: null,
        verdicts: null,
        judged: false,
        aiFailed: false,
        spinEnd: now + spinDuration,
        playStart: now + spinDuration + lockHoldDuration,
        timerEnd: now + spinDuration + lockHoldDuration + duration * 1000,
        activeVote: null,
        overrides: {},
        reviewIndex: 0,
        reviewApprovals: {}
      };
      Object.keys(state.room.players || {}).forEach(pid => {
        patch[`players/${pid}/answers`] = {};
        patch[`players/${pid}/finishedAt`] = null;
        patch[`players/${pid}/submittedAt`] = null;
      });
      // الدوران يبين فوراً، وإجابات المحاكيين تنجلب بالخلفية
      patch.aiOff = false;
      state.starting = true;
      try {
        const sent = patchRoom(patch);
        prepareRound(state.roomCode, patch);
        await sent;
      } catch (e) {
        toast("تعذر بدء الجولة: " + e.message);
      } finally { state.starting = false; }
    }

    async function prepareRound(code, round) {
      const solo = Boolean(state.room?.solo);
      const bots = Object.entries(state.room?.players || {}).filter(([, p]) => p.bot).map(([pid]) => pid);
      const [aiOn, answers] = await Promise.all([
        aiEnabled(solo ? "solo" : "group"),
        Promise.all(bots.map(() => botAnswers(round.letter, round.wildcard).catch(() => {
          toast("إجابات المحاكيين ما انقرت");
          return {};
        })))
      ]);
      // إذا طلعنا من الغرفة أو بدت جولة ثانية، لا نكتب شي
      if (state.roomCode !== code || state.room?.timerEnd !== round.timerEnd) return;
      const patch = { aiOff: !aiOn };
      bots.forEach((pid, i) => {
        patch[`players/${pid}/answers`] = answers[i];
        patch[`players/${pid}/submittedAt`] = round.playStart + (22 + secureRandomInt(32)) * 1000;
      });
      patchRoom(patch);
    }

    async function botAnswers(letter, wildcard) {
      const pick = (list) => list.length && secureRandomInt(10) ? list[secureRandomInt(list.length)] : "";
      const end = wildcard.match(/تنتهي بـ \((.)\)/);
      const idx = WILDCARDS.indexOf(wildcard);
      const [base, extra] = await Promise.all([
        Promise.all(BASE_CATEGORIES.map(c => Bank.get(letter, c.key))),
        idx >= 0 ? Bank.get(letter, "w" + idx) : []
      ]);
      const out = {};
      BASE_CATEGORIES.forEach((c, i) => out[c.key] = pick(base[i]));
      out.wildcard = pick(end ? base.flat().filter(w => normalizeAr(w).endsWith(normalizeAr(end[1]))) : extra);
      return out;
    }

    function getBonusWinnerSlots(playerCount) {
      if (playerCount <= 4) return 1;
      if (playerCount <= 7) return 2;
      return 3;
    }

    function stripAl(w) { return w.startsWith("ال") && w.length > 3 ? w.slice(2) : w; }

    // يرجع سبب الرفض أو null
    function checkAnswer(raw, catKey, room, playerId) {
      if (!raw) return "فارغة";
      const ov = room.overrides?.[`${playerId}_${catKey}`];
      if (ov === "accept") return null;
      if (ov === "reject") return "رفض بالتصويت";
      const w = normalizeAr(raw);
      const rule = catKey === "wildcard" ? (room.wildcard || "") : "";
      const letters = catKey === "wildcard" ? w.replace(/[،؛؟.,!]/g, "") : w;
      if (!ARABIC_ONLY.test(letters)) return "بس حروف عربية";
      if (w.replace(/ /g, "").length < 2) return "قصيرة جداً";
      if (rule === DOTLESS_SENTENCE) {
        if (raw.trim().split(/\s+/).length !== 3) return "لازم 3 كلمات";
        if (/[بتةثجخذزشضظغفقنيئپچژگڤ]/.test(raw)) return "بيها حروف منقطة";
      } else {
        const L = normalizeAr(room.letter || "");
        if (!w.startsWith(L) && !stripAl(w).startsWith(L)) return "ما تبدي بالحرف";
        const end = rule.match(/تنتهي بـ \((.)\)/);
        if (end && !w.endsWith(normalizeAr(end[1]))) return "حرف النهاية غلط";
      }
      const v = room.verdicts?.[`${playerId}_${catKey}`];
      if (v && v.ok === false) return v.reason || "رفضها الذكاء الاصطناعي";
      return null;
    }

    function computeScores(room) {
      const cats = getCategories(room);
      const baseCats = BASE_CATEGORIES;
      const players = getActivePlayers(room);
      const countsByCat = {};
      cats.forEach(c => countsByCat[c.key] = {});

      players.forEach(p => {
        cats.forEach(c => {
          const raw = (p.answers?.[c.key] || "").trim();
          const norm = normalizeAr(raw);
          if (checkAnswer(raw, c.key, room, p.id)) return;
          const k = stripAl(norm);
          countsByCat[c.key][k] = (countsByCat[c.key][k] || 0) + 1;
        });
      });

      const roundPoints = {};
      const bonusBreakdown = {};
      const timerEnd = room.timerEnd || Infinity;
      const eligibleBasePlayers = [];

      players.forEach(p => {
        let pts = 0;
        const details = {};
        cats.forEach(c => {
          const raw = (p.answers?.[c.key] || "").trim();
          const norm = normalizeAr(raw);
          const reason = checkAnswer(raw, c.key, room, p.id);

          if (reason) {
            details[c.key] = { word: raw || "—", status: "bad", pts: 0, reason };
          } else {
            const isDup = (countsByCat[c.key][stripAl(norm)] || 0) > 1;
            const pPts = isDup ? 5 : 10;
            pts += pPts;
            details[c.key] = { word: raw, status: isDup ? "dup" : "ok", pts: pPts };
          }
        });

        const baseAllValid = baseCats.every(c => details[c.key] && details[c.key].status !== "bad");
        const wildcardValid = details.wildcard && details.wildcard.status !== "bad";
        const subAt = p.submittedAt || p.finishedAt;
        const submittedOnTime = Boolean(subAt) && subAt <= timerEnd;

        roundPoints[p.id] = { pts, details, baseAllValid, wildcardValid, submittedOnTime, subAt };
        bonusBreakdown[p.id] = { baseBonus: 0, wildcardBonus: 0, total: 0 };

        if (baseAllValid && submittedOnTime) {
          eligibleBasePlayers.push(p);
        }
      });

      eligibleBasePlayers.sort((a, b) => {
        const aTime = a.submittedAt || a.finishedAt;
        const bTime = b.submittedAt || b.finishedAt;
        return aTime - bTime;
      });

      const slots = getBonusWinnerSlots(players.length);
      const winners = eligibleBasePlayers.slice(0, slots);
      let totalBonusAwarded = 0;

      winners.forEach(w => {
        let wBonus = 5;
        bonusBreakdown[w.id].baseBonus = 5;
        if (roundPoints[w.id]?.wildcardValid) {
          wBonus += 5;
          bonusBreakdown[w.id].wildcardBonus = 5;
        }
        bonusBreakdown[w.id].total = wBonus;
        roundPoints[w.id].pts += wBonus;
        totalBonusAwarded += wBonus;
      });

      return { roundPoints, bonusWinners: winners, bonusSlots: slots, bonusBreakdown, totalBonusAwarded };
    }

    function setFormDisabled(disabled) {
      $("categoriesForm").querySelectorAll("input").forEach(i => i.disabled = disabled);
      $("submitSheetBtn").disabled = disabled;
    }

    function render() {
      const r = state.room;
      if (!r) { showScreen("authScreen"); return; }
      const isHost = r.hostId === state.playerId;
      if (r.status === "closed" && !isHost) { $("hostClosedModal").classList.remove("hidden"); return; }
      const cats = getCategories(r);

      const roundKey = `${r.roundNum || 1}_${r.letter || ""}`;
      if (r.status === "spinning" || (r.status === "playing" && state.lastRoundKey !== roundKey)) {
        resetLocalRoundState(roundKey);
      }

      $("roomBadge").textContent = "غرفة " + r.code;
      $("roomBadge").classList.remove("hidden");
      if (r.notice?.text && r.notice.at !== state.lastNoticeAt) {
        state.lastNoticeAt = r.notice.at;
        if (nowServer() - (r.notice.at || 0) < 8000) toast(r.notice.text);
      }
      $("soundBtn").classList.remove("hidden");
      $("leaveBtn").classList.remove("hidden");
      clearInterval(state.tickTimer);

      if (r.status === "lobby" && !state.autoStart) {
        showScreen("lobbyScreen");
        $("hostNameLabel").textContent = "الهوست: " + (r.players?.[r.hostId]?.name || "—");
        setHtml("lobbyPlayers", getActivePlayers(r).map(p => `
          <div class="player-item">
            <strong>${escapeHtml(p.name)}</strong>
            <span class="row">${p.id === r.hostId ? '<span class="badge host">هوست</span>' : `<span class="muted">${p.bot ? "لاعب محاكي" : p.online === false ? "منقطع" : "جاهز"}</span>`}${kickButton(r, p)}</span>
          </div>
        `).join(""));
        $("hostControls").classList.toggle("hidden", !isHost);
        $("lobbyTitle").textContent = r.solo ? "تحدي فردي" : "غرفة الانتظار";
        $("codeRow").classList.toggle("hidden", Boolean(r.solo));
        $("targetInfo").textContent = `الفوز عند ${targetOf(r)} نقطة`;
        document.querySelectorAll(".target-pick button").forEach(b => b.classList.toggle("on", Number(b.dataset.target) === targetOf(r)));
        $("toggleHostSpectateBtn").classList.add("hidden");
        $("waitingHostMsg").classList.toggle("hidden", isHost);
        if (isHost) {
          const spectateOn = Boolean(r.hostSpectateOnly);
          const count = getActivePlayers(r).filter(p => p.online !== false).length;
          const short = spectateOn && count < 2;
          $("startRoundBtn").disabled = short;
          $("startRoundBtn").textContent = short ? `بانتظار لاعبين اثنين (${count}/2)` : "ابدأ الجولة";
          $("toggleHostSpectateBtn").textContent = spectateOn
            ? "⚖️ الهوست: حكم (بدون لعب)"
            : "🎮 الهوست: مشارك";
          $("toggleHostSpectateBtn").className = "mode-switch" + (spectateOn ? " on" : "") + (r.solo ? " hidden" : "");
        }
      }

      if (r.status === "spinning") {
        showScreen("spinScreen");
        const box = $("spinnerLetter");
        const caption = $("spinCaption");
        $("spinHardBanner").classList.toggle("hidden", !r.isHardRound);
        const spinCard = $("spinScreen");
        const hardBanner = $("spinHardBanner");
        const letterBox = $("spinnerLetter");
        if (hardBanner && letterBox && hardBanner.nextElementSibling !== letterBox) {
          spinCard.insertBefore(letterBox, hardBanner);
        }
        $("spinnerWildcard").textContent = "";

        const spinKey = `${r.roundNum || 1}_${r.letter}_${r.spinEnd}`;
        if (state.activeSpinKey !== spinKey) {
          state.activeSpinKey = spinKey;
          clearInterval(state.spinTimer);
          clearTimeout(state.spinStopTimer);
          clearTimeout(state.spinDoneTimer);

          const now = nowServer();
          const spinEnd = r.spinEnd || now;
          const playStart = r.playStart || (spinEnd + 1800);

          if (now < spinEnd) {
            box.classList.remove("locked");
            caption.textContent = "جاري اختيار الحرف والخانة السادسة...";
            state.spinTimer = setInterval(() => {
              box.textContent = ALL_ROULETTE_LETTERS[secureRandomInt(ALL_ROULETTE_LETTERS.length)];
              sfx.spinTick();
            }, 80);
          } else {
            box.textContent = r.letter;
            box.classList.add("locked");
            caption.textContent = `الحرف هو (${r.letter}) — اثبتوا شوية...`;
            if (!state.spinLockedPlayed) {
              state.spinLockedPlayed = true;
              sfx.letterLocked();
            }
          }

          state.spinStopTimer = setTimeout(() => {
            clearInterval(state.spinTimer);
            box.textContent = r.letter;
            box.classList.add("locked");
            caption.textContent = `الحرف هو (${r.letter}) — اثبتوا شوية...`;
            if (!state.spinLockedPlayed) {
              state.spinLockedPlayed = true;
              sfx.letterLocked();
            }
          }, Math.max(0, spinEnd - now));

          state.spinDoneTimer = setTimeout(() => {
            if (isHost && state.room?.status === "spinning") {
              patchRoom({ status: "playing" });
            }
          }, Math.max(0, playStart - now));
        }
      } else {
        state.activeSpinKey = "";
        clearInterval(state.spinTimer);
        clearTimeout(state.spinStopTimer);
        clearTimeout(state.spinDoneTimer);
      }

      if (r.status === "playing") {
        showScreen("playScreen");
        $("playLetter").textContent = r.letter;
        $("wildcardBadge").textContent = "";
        $("wildcardBadge").classList.add("hidden");
        $("playHardBadge").classList.toggle("hidden", !r.isHardRound);
        const hostSpectateOnly = isHost && Boolean(r.hostSpectateOnly);
        const hostCanSpy = isHost && !r.solo && (hostSpectateOnly || state.submittedEarly);
        $("categoriesForm").classList.toggle("hidden", hostSpectateOnly);
        $("submitSheetBtn").classList.toggle("hidden", hostSpectateOnly);
        if (!hostSpectateOnly) {
          buildPlayForm(r);
          state.submittedEarly = Boolean(r.players?.[state.playerId]?.submittedAt);
          setFormDisabled(state.submittedEarly);
        } else {
          $("saveStatusLabel").textContent = "أنت في وضع المشاهدة فقط (لا تشارك بالكتابة)";
        }

        const watchPanel = $("hostLiveWatchPanel");
        watchPanel.classList.toggle("hidden", !hostCanSpy);
        if (hostCanSpy) {
          const players = getActivePlayers(r);
          $("hostWatchCount").textContent = `${players.length} لاعب`;
          if (!state.watchedPlayerId && players.length) {
            state.watchedPlayerId = players[0].id;
          }
          $("hostWatchPlayersList").innerHTML = players.map(p => {
            const ans = p.answers || {};
            const filledCount = cats.filter(c => String(ans[c.key] || "").trim()).length;
            const statusText = p.submittedAt
              ? "أرسل القائمة ✓"
              : (filledCount > 0 ? `يكتب الآن (${filledCount}/${cats.length})` : "لم يبدأ الكتابة");
            const activeCls = p.id === state.watchedPlayerId ? "active" : "";
            return `
              <div class="spy-card ${activeCls}" onclick="selectWatchedPlayer('${escapeHtml(p.id)}')">
                <div class="between">
                  <strong>${escapeHtml(p.name)}</strong>
                  <span class="badge ${p.submittedAt ? "emerald" : "host"}">${statusText}</span>
                </div>
              </div>
            `;
          }).join("");

          const watched = players.find(p => p.id === state.watchedPlayerId) || players[0];
          const previewEl = $("hostWatchPreview");
          if (watched) {
            const ans = watched.answers || {};
            previewEl.classList.remove("hidden");
            previewEl.innerHTML = `
              <div class="between" style="margin-bottom:8px">
                <strong>متابعة مباشرة: ${escapeHtml(watched.name)}</strong>
                <span class="muted">${watched.submittedAt ? "تم الإرسال" : "قيد الكتابة"}</span>
              </div>
              <div class="stack" style="gap:6px">
                ${cats.map(c => {
                  const val = String(ans[c.key] || "").trim();
                  return `
                    <div class="word-chip">
                      <span class="muted">${escapeHtml(c.label)}</span>
                      <strong>${val ? escapeHtml(val) : "—"}</strong>
                    </div>
                  `;
                }).join("")}
              </div>
            `;
          } else {
            previewEl.classList.add("hidden");
          }
        }

        const updateTimer = () => {
          const cur = state.room || r;
          if (cur.status !== "playing") return;
          if (allPlayersSubmitted(cur)) {
            clearInterval(state.tickTimer);
            $("playTimer").textContent = "✓";
            $("playTimer").classList.remove("urgent");
            $("timeBar").style.width = "0%";
            scheduleAutoReviewForHost(cur, 350);
            return;
          }
          const curIsHost = cur.hostId === state.playerId;
          const serverNow = nowServer();
          const maxDuration = cur.duration || ROUND_DURATION_SEC;
          const rawRem = ((cur.timerEnd || serverNow) - serverNow) / 1000;
          const rem = Math.max(0, Math.min(maxDuration, rawRem));
          const secLeft = Math.ceil(rem);
          $("playTimer").textContent = fmtTime(rem);
          $("timeBar").style.width = (rem / maxDuration * 100) + "%";
          $("timeBar").classList.toggle("urgent", rem <= 10);
          $("playTimer").classList.toggle("urgent", rem <= 10);
          if (secLeft > 0 && secLeft <= 10 && secLeft !== state.lastBeepSec) {
            state.lastBeepSec = secLeft;
            sfx.countdownTick(secLeft <= 3);
          }
          if (curIsHost && allPlayersSubmitted(cur)) {
            clearInterval(state.tickTimer);
            scheduleAutoReviewForHost(cur, 350);
          }
          if (rem <= 0) {
            clearInterval(state.tickTimer);
            setFormDisabled(true);
            if (!state.roundEndPlayed) {
              state.roundEndPlayed = true;
              sfx.roundEnd();
              syncAnswersNow(false, true);
            }
            if (curIsHost) {
              scheduleAutoReviewForHost(cur, allPlayersReady(cur) ? 600 : 1400);
            }
          }
        };
        clearInterval(state.tickTimer);
        const timerId = setInterval(() => {
          // يوقف أي مؤقت قديم حتى ما يبقى يدق بالخلفية
          if (state.tickTimer !== timerId) return clearInterval(timerId);
          updateTimer();
        }, 250);
        state.tickTimer = timerId;
        updateTimer();
      }

      if (r.status === "review") {
        showScreen("reviewScreen");
        $("aiOverlay").classList.toggle("hidden", Boolean(r.judged || r.aiOff));
        $("aiOffNote").classList.toggle("hidden", !r.aiOff);
        $("reviewLetter").textContent = r.letter;
        $("reviewWildcard").textContent = r.wildcard || "";
        const activePlayers = getActivePlayers(r);
        const { roundPoints } = computeScores(r);
        const canVote = isHost && r.judged && (!r.solo || r.aiFailed);
        const html = activePlayers.map(player => {
          const det = roundPoints[player.id]?.details || {};
          return `
            <div class="review-card">
              <div class="between" style="margin-bottom:8px">
                <strong>${escapeHtml(player.name)}</strong>
                <span class="row"><span class="badge">${r.judged ? (roundPoints[player.id]?.pts || 0) + " نقطة" : "…"}</span>${kickButton(r, player)}</span>
              </div>
              <div class="stack" style="gap:6px">
                ${cats.map(c => {
                  const item = det[c.key] || { word: "—", status: "bad" };
                  const cls = item.status === "ok" ? "st-ok" : item.status === "dup" ? "st-dup" : "st-bad";
                  const tag = item.status === "ok" ? "فريدة" : item.status === "dup" ? "مكررة" : (item.reason || "مرفوضة");
                  return `
                    <div class="word-chip">
                      <span><span class="muted">${escapeHtml(c.label)}:</span> <strong>${escapeHtml(item.word)}</strong> <small class="${cls}">(${escapeHtml(tag)})</small></span>
                      ${canVote && item.word !== "—" ? `<button class="mini" onclick="openVote('${escapeHtml(player.id)}','${escapeHtml(c.key)}')">تصويت</button>` : ""}
                    </div>`;
                }).join("")}
              </div>
            </div>`;
        }).join("") || `<p class="muted" style="text-align:center">لا يوجد لاعبون نشطون للتحكيم.</p>`;
        // ما نعيد رسم القائمة إلا إذا تغيرت حتى ما ترمش
        if (state.reviewHtml !== html) { $("reviewList").innerHTML = html; state.reviewHtml = html; }

        if (isHost && !r.judged) judgeRound(r);
        const hostBtn = $("hostForceAdvanceBtn");
        hostBtn.classList.toggle("hidden", !isHost);
        hostBtn.disabled = !r.judged;
        $("reviewWait").classList.toggle("hidden", isHost);
      }

      if (r.status === "results") {
        showScreen("resultsScreen");
        const { roundPoints, bonusWinners, bonusSlots, bonusBreakdown } = computeScores(r);
        const alreadyScored = r.scoredRound === (r.roundNum || 1);
        const ranked = getActivePlayers(r)
          .map(p => {
            const roundPts = roundPoints[p.id]?.pts || 0;
            const totalScore = alreadyScored ? (p.score || 0) : ((p.score || 0) + roundPts);
            const subAt = roundPoints[p.id]?.subAt || Infinity;
            return { ...p, roundPts, totalScore, subAt };
          })
          .sort((a, b) => b.totalScore - a.totalScore || b.roundPts - a.roundPts || a.subAt - b.subAt);
        const target = targetOf(r);
        const lead = ranked[0]?.totalScore || 0;
        $("targetLabel").textContent = `${target} نقطة`;
        $("scoreProgress").max = target;
        $("scoreProgress").value = Math.min(lead, target);
        $("scoreText").textContent = `المتصدر: ${lead} / ${target}`;
        const matchWinners = ranked.filter(p => p.totalScore >= target);
        const hasMatchWinner = matchWinners.length > 0;
        const winnerBanner = $("matchWinnerBanner");
        winnerBanner.classList.toggle("hidden", !hasMatchWinner);
        if (hasMatchWinner) {
          winnerBanner.textContent = `🏆 مبروك ${matchWinners[0].name}! وصل إلى ${matchWinners[0].totalScore} نقطة وفاز بالمباراة`;
        }
        $("nextRoundBtn").classList.toggle("hidden", !isHost || hasMatchWinner);
        $("restartMatchBtn").classList.toggle("hidden", !isHost || !hasMatchWinner);
        $("bonusSummary").textContent = bonusWinners.length
          ? `بونص (${bonusWinners.length}/${bonusSlots}): ${bonusWinners.map(w => `${w.name} +${bonusBreakdown[w.id]?.total || 0}`).join("، ")}`
          : "بدون بونص";
        setHtml("leaderboard", ranked.map((p, i) => {
          const b = bonusBreakdown[p.id];
          const bTag = b && b.total > 0
            ? `<span class="badge host" style="margin-right:6px">بونص +${b.total} (${b.baseBonus}${b.wildcardBonus ? "+5 سادسة" : ""})</span>`
            : "";
          return `
          <div class="player-item">
            <div><strong>#${i + 1} ${escapeHtml(p.name)}</strong> <span class="muted">(+${p.roundPts})</span> ${bTag}</div>
            <span class="row"><span class="badge emerald">${p.totalScore} نقطة</span>${kickButton(r, p)}</span>
          </div>
        `;
        }).join(""));
      }

      const v = r.activeVote;
      $("voteModal").classList.toggle("hidden", !v);
      if (v) {
        const catObj = cats.find(c => c.key === v.category);
        $("voteWord").textContent = v.word;
        $("voteMeta").textContent = `${catObj?.label || v.category} — إجابة ${v.playerName}`;
        const votes = v.votes || {};
        const myChoice = votes[state.playerId];
        $("voteButtonsRow").classList.toggle("hidden", Boolean(myChoice));
        $("myVoteLockedBox").classList.toggle("hidden", !myChoice);
        if (myChoice) {
          $("myVoteLockedBox").textContent = myChoice === "accept"
            ? "تم تسجيل صوتك: مقبولة (بانتظار قرار الهوست)"
            : "تم تسجيل صوتك: مرفوضة (بانتظار قرار الهوست)";
        }
        const vals = Object.values(votes);
        const acc = vals.filter(x => x === "accept").length;
        const rej = vals.filter(x => x === "reject").length;
        const total = getActivePlayers(r).length;
        $("voteCountLabel").textContent = `الأصوات: ${vals.length} / ${total} — مقبولة: ${acc} | مرفوضة: ${rej}`;
        $("hostVotePanel").classList.toggle("hidden", !isHost);
      }

      // معالجة طلبات الانضمام عند الهوست (بالترتيب وبعدد الطلبات المنتظرة)
      const reqs = Object.values(r.joinRequests || {})
        .filter(q => q && q.status === "pending" && q.requesterId && String(q.name || "").trim())
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      if (isHost && reqs.length) {
        const currentReq = reqs[0];
        state.activeJoinReqId = currentReq.id;
        $("joinReqName").textContent = currentReq.name;
        $("joinReqMeta").textContent = reqs.length > 1
          ? `يوجد ${reqs.length} طلبات انضمام بالانتظار — إذا قبلته ستبدأ اللعبة من الصفر.`
          : "لاعب جديد يريد الانضمام للغرفة — إذا قبلته ستبدأ اللعبة من الصفر.";
        $("joinRequestModal").classList.remove("hidden");
      } else {
        state.activeJoinReqId = null;
        $("joinRequestModal").classList.add("hidden");
      }

      // متابعة حالة الطلب عند اللاعب المنتظر
      if (state.joinReqId && r.joinRequests && r.joinRequests[state.joinReqId]) {
        const myReq = r.joinRequests[state.joinReqId];
        if (myReq.status === "approved_new" || myReq.status === "approved_reset") {
          const assignedId = myReq.assignedPlayerId || state.playerId;
          state.playerId = assignedId;
          state.joinApproved = true;
          localStorage.setItem("horouf_pid", state.playerId);
          state.joinReqId = "";
          localStorage.removeItem("horouf_req_id");
          $("waitingJoinModal").classList.add("hidden");
          toast(myReq.status === "approved_reset" ? "تمت الموافقة وتصفير نقاط الجميع" : "تمت الموافقة على دخولك");
        } else if (myReq.status === "rejected") {
          state.joinReqId = "";
          localStorage.removeItem("horouf_req_id");
          $("waitingJoinModal").classList.add("hidden");
          toast("رفض الهوست طلب الانضمام");
          cleanupLocalSession();
        }
      }
    }

    window.openVote = (playerId, category) => {
      const p = state.room?.players?.[playerId];
      const word = p?.answers?.[category];
      if (!p || !word) return;
      patchRoom({ activeVote: { playerId, playerName: p.name, category, word, votes: {} } });
    };

    function lockVote(choice) {
      sfx.ensure();
      const v = state.room?.activeVote;
      if (!v || v.votes?.[state.playerId]) return;
      patchRoom({ [`activeVote/votes/${state.playerId}`]: choice });
    }

    function finalizeVote(forcedDecision = null) {
      const v = state.room?.activeVote;
      if (!v) return;
      const vals = Object.values(v.votes || {});
      const acc = vals.filter(x => x === "accept").length;
      const rej = vals.filter(x => x === "reject").length;
      const decision = forcedDecision || (acc > rej ? "accept" : rej > acc ? "reject" : null);
      if (!decision) { patchRoom({ activeVote: null }); toast("تعادل، بقى الحكم مثل ما هو"); return; }
      patchRoom({
        [`overrides/${v.playerId}_${v.category}`]: decision,
        activeVote: null
      });
    }

    $("createRoomBtn").onclick = () => createRoom(false);
    function chooseMode(mode) {
      $("soloBtn").classList.toggle("on", mode === "solo");
      $("groupBtn").classList.toggle("on", mode === "group");
      $("soloBox").classList.toggle("hidden", mode !== "solo");
      $("groupBox").classList.toggle("hidden", mode !== "group");
    }
    function paintTarget() {
      document.querySelectorAll(".target-pick button").forEach(b => b.classList.toggle("on", Number(b.dataset.target) === state.target));
    }
    $("soloBtn").onclick = () => chooseMode("solo");
    $("soloStartBtn").onclick = async () => {
      const button = $("soloStartBtn");
      button.disabled = true;
      button.textContent = "لحظة...";
      state.autoStart = true;
      try {
        await createRoom(true);
        if (state.room?.solo) await startRound();
      } finally {
        state.autoStart = false;
        button.disabled = false;
        button.textContent = "ابدأ اللعب";
        if (state.room?.status === "lobby") safeRender();
      }
    };
    $("enterBtn").onclick = () => {
      const name = requirePlayerName();
      if (!name) return;
      localStorage.setItem("horouf_name", name);
      $("helloName").textContent = `هلا ${name}، اختار التحدي`;
      chooseMode(null);
      paintTarget();
      showScreen("modeScreen");
    };
    $("nameInput").addEventListener("keydown", e => { if (e.key === "Enter") $("enterBtn").click(); });
    $("modeBackBtn").onclick = () => showScreen("authScreen");
    $("groupBtn").onclick = () => chooseMode("group");
    state.target = Number(localStorage.getItem("horouf_target")) === 500 ? 500 : 1000;
    document.querySelectorAll(".target-pick button").forEach(b => b.onclick = () => {
      state.target = Number(b.dataset.target);
      localStorage.setItem("horouf_target", state.target);
      paintTarget();
      if (state.room?.hostId === state.playerId) patchRoom({ target: state.target });
    });

    function kickButton(room, p) {
      if (room.hostId !== state.playerId || p.id === room.hostId || p.bot) return "";
      return `<button class="mini kick" onclick="kickPlayer('${escapeHtml(p.id)}')" aria-label="طرد">طرد ✕</button>`;
    }
    window.kickPlayer = (pid) => {
      const r = state.room;
      const p = r?.players?.[pid];
      if (!p || r.hostId !== state.playerId || !confirm(`تطلع ${p.name} من الغرفة؟`)) return;
      patchRoom({
        [`players/${pid}/kicked`]: true,
        [`players/${pid}/left`]: true,
        [`players/${pid}/online`]: false,
        notice: { text: `الهوست طلع ${p.name}`, at: nowServer() }
      });
    };

    // Enter ينقلك للخانة اللي بعدها
    $("categoriesForm").addEventListener("keydown", e => {
      if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      const inputs = [...$("categoriesForm").querySelectorAll("input")];
      const next = inputs[inputs.indexOf(e.target) + 1];
      (next || $("submitSheetBtn")).focus();
    });
    $("joinRoomBtn").onclick = joinRoom;
    $("copyCodeBtn").onclick = () => { navigator.clipboard?.writeText(state.roomCode); toast("تم نسخ الكود"); };
    function cleanupLocalSession() {
      state.manualLeave = true;
      clearTimeout(state.hostTimer); state.hostTimer = null;
      state.roomRef?.child(`players/${state.playerId}/online`).onDisconnect().cancel();
      clearInterval(state.tickTimer);
      clearInterval(state.spinTimer);
      clearTimeout(state.spinStopTimer);
      clearTimeout(state.spinDoneTimer);
      clearTimeout(state.reviewTriggerTimer);
      if (state.roomRef) { state.roomRef.off(); state.roomRef = null; }
      if (state.demoChannel) { state.demoChannel.close(); state.demoChannel = null; }
      localStorage.removeItem("horouf_room");
      state.presenceKey = ""; state.reviewHtml = ""; state.roomCode = ""; state.room = null; state.lastRoundKey = ""; state.activeSpinKey = "";
      $("roomBadge").classList.add("hidden"); $("soundBtn").classList.add("hidden"); $("leaveBtn").classList.add("hidden");
      showScreen("authScreen");
    }

    $("leaveBtn").onclick = () => $("leaveDialog").showModal();
    $("leaveCancelBtn").onclick = () => $("leaveDialog").close();
    $("leaveConfirmBtn").onclick = () => {
      $("leaveDialog").close();
      const isHost = state.room && state.room.hostId === state.playerId;
      if (isHost && state.roomCode) {
        const closePatch = { status: "closed", closedByHost: true, activeVote: null };
        patchRoom(closePatch).then(() => {
          if (state.firebaseDb) {
            setTimeout(() => {
              state.firebaseDb?.ref("rooms/" + state.roomCode).remove().catch(() => {});
            }, 1200);
          } else {
            localStorage.removeItem("horouf_demo_" + state.roomCode);
          }
          cleanupLocalSession();
        });
      } else {
        const myName = state.room?.players?.[state.playerId]?.name || "لاعب";
        patchRoom({
          [`players/${state.playerId}/left`]: true,
          [`players/${state.playerId}/online`]: false,
          notice: { text: `${myName} خرج من الغرفة`, at: nowServer() }
        }).finally(() => cleanupLocalSession());
      }
    };

    $("hostClosedOkBtn").onclick = () => {
      $("hostClosedModal").classList.add("hidden");
      state.hostClosedHandled = false;
      cleanupLocalSession();
    };
    $("startRoundBtn").onclick = startRound;
    window.selectWatchedPlayer = (pid) => {
      state.watchedPlayerId = pid;
      render();
    };
    $("toggleHostSpectateBtn").onclick = () => {
      const r = state.room;
      if (!r || r.hostId !== state.playerId) return;
      const nextVal = !Boolean(r.hostSpectateOnly);
      patchRoom({ hostSpectateOnly: nextVal });
      toast(nextVal ? "تم تفعيل وضع المشاهدة فقط للهوست" : "تمت العودة لوضع الهوست المشارك");
    };
    $("submitSheetBtn").onclick = () => {
      state.submittedEarly = true;
      setFormDisabled(true);
      syncAnswersNow(true, true);
    };
    $("voteAcceptBtn").onclick = () => lockVote("accept");
    $("voteRejectBtn").onclick = () => lockVote("reject");
    $("applyVoteBtn").onclick = () => finalizeVote(null);
    $("forceAcceptBtn").onclick = () => finalizeVote("accept");
    $("forceRejectBtn").onclick = () => finalizeVote("reject");
    $("revoteBtn").onclick = () => {
      patchRoom({ "activeVote/votes": {} });
      toast("تمت إعادة التصويت");
    };
    function finalizeReviewToResults(r) {
      if (!r) return;
      const roundNum = r.roundNum || 1;
      if (r.scoredRound === roundNum) {
        patchRoom({ status: "results", reviewApprovals: {}, reviewIndex: 0 });
        return;
      }
      const { roundPoints } = computeScores(r);
      const patch = { status: "results", scoredRound: roundNum, reviewApprovals: {}, reviewIndex: 0 };
      Object.keys(r.players || {}).forEach(pid => {
        patch[`players/${pid}/score`] = (r.players[pid].score || 0) + (roundPoints[pid]?.pts || 0);
      });
      patchRoom(patch);
    }

    async function judgeRound(r) {
      // مطفي من لوحة المطور: فحص الحروف بس، والباقي بالتصويت
      if (r.aiOff) return patchRoom({ verdicts: null, judged: true, aiFailed: true });
      const key = `${r.code}_${r.roundNum}_${r.timerEnd}`;
      if (state.judging === key) return;
      state.judging = key;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (!JUDGE_URL) throw new Error("no url");
          const idToken = await firebase.auth().currentUser.getIdToken();
          const res = await fetch(JUDGE_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: r.code, idToken }), signal: AbortSignal.timeout(20000) });
          if (!res.ok) throw new Error(res.status);
          const { verdicts } = await res.json();
          if (state.room?.status === "review") await patchRoom({ verdicts, judged: true });
          return;
        } catch (e) { await new Promise(ok => setTimeout(ok, 2000)); }
      }
      toast("الذكاء الاصطناعي ما رد، حكّموا بالتصويت");
      if (state.room?.status === "review") patchRoom({ judged: true, aiFailed: true });
    }

    function registerPresence() {
      if (!state.roomRef) return;
      state.presenceKey = state.roomCode;
      const ref = state.roomRef.child(`players/${state.playerId}/online`);
      ref.onDisconnect().set(false).then(() => ref.set(true)).catch(() => { state.presenceKey = ""; });
    }

    function safeRender() {
      try { render(); }
      catch (e) { console.error(e); toast("خطأ بعرض الشاشة: " + e.message); }
    }

    function keepPresence(room) {
      const me = room.players?.[state.playerId];
      if (me && !me.left && (me.online !== true || state.presenceKey !== state.roomCode)) registerPresence();
      // نقل الهوست إذا انقطع أكثر من 10 ثواني
      const gone = room.players?.[room.hostId]?.online === false;
      const heir = Object.values(room.players || {}).filter(p => p.online === true && !p.left).map(p => p.id).sort()[0];
      if (!gone) { clearTimeout(state.hostTimer); state.hostTimer = null; return; }
      if (heir === state.playerId && !state.hostTimer) {
        state.hostTimer = setTimeout(() => {
          state.hostTimer = null;
          if (state.room?.players?.[state.room.hostId]?.online === false) {
            patchRoom({ hostId: state.playerId }).then(() => patchRoom({ hostSpectateOnly: false }));
          }
        }, 10000);
      }
    }

    $("hostForceAdvanceBtn").onclick = () => {
      const r = state.room;
      if (!r || r.hostId !== state.playerId || r.status !== "review" || !r.judged) return;
      finalizeReviewToResults(r);
    };

    $("approveResetAllBtn").onclick = () => {
      const reqId = state.activeJoinReqId;
      const req = state.room?.joinRequests?.[reqId];
      if (!req || !req.requesterId || !String(req.name || "").trim()) return;
      const newPid = req.requesterId;
      const patch = {
        status: "lobby",
        roundNum: 1,
        usedLetters: [],
        overrides: {},
        activeVote: null,
        reviewIndex: 0,
        reviewApprovals: {},
        [`players/${newPid}`]: {
          id: newPid, name: req.name.trim(), score: 0, answers: {}, finishedAt: null, submittedAt: null, left: false
        },
        [`joinRequests/${reqId}/status`]: "approved_reset",
        [`joinRequests/${reqId}/assignedPlayerId`]: newPid
      };
      Object.entries(state.room?.players || {}).forEach(([pid, p]) => {
        if (!p || !String(p.name || "").trim()) return;
        patch[`players/${pid}/score`] = 0;
        patch[`players/${pid}/answers`] = {};
        patch[`players/${pid}/finishedAt`] = null;
        patch[`players/${pid}/submittedAt`] = null;
      });
      patchRoom(patch);
    };

    $("rejectJoinReqBtn").onclick = () => {
      const reqId = state.activeJoinReqId;
      if (!reqId) return;
      patchRoom({ [`joinRequests/${reqId}/status`]: "rejected" });
    };

    $("cancelJoinReqBtn").onclick = () => {
      if (state.joinReqId && state.roomCode) {
        patchRoom({ [`joinRequests/${state.joinReqId}/status`]: "rejected" });
      }
      state.joinReqId = "";
      localStorage.removeItem("horouf_req_id");
      $("waitingJoinModal").classList.add("hidden");
      cleanupLocalSession();
    };

    $("restartMatchBtn").onclick = () => {
      const patch = {
        status: "lobby",
        roundNum: 1,
        isHardRound: false,
        usedLetters: [],
        overrides: {},
        activeVote: null,
        reviewIndex: 0,
        reviewApprovals: {},
        wildcard: "",
        letter: ""
      };
      Object.keys(state.room?.players || {}).forEach(pid => {
        patch[`players/${pid}/score`] = 0;
        patch[`players/${pid}/answers`] = {};
        patch[`players/${pid}/finishedAt`] = null;
        patch[`players/${pid}/submittedAt`] = null;
      });
      patchRoom(patch);
      toast("تم تصفير النقاط وبدء مباراة جديدة");
    };

    $("nextRoundBtn").onclick = () => startRound((state.room.roundNum || 1) + 1);


    let devAuthenticated = false;
    let devRoomsUnsub = null;

    function renderDevRooms(roomsObj = {}) {
      const entries = Object.entries(roomsObj || {}).filter(([, r]) => r && typeof r === "object");
      let totalPlayers = 0;
      let activeRounds = 0;

      entries.forEach(([, r]) => {
        totalPlayers += Object.keys(r.players || {}).length;
        if (r.status === "spinning" || r.status === "playing" || r.status === "review") {
          activeRounds += 1;
        }
      });

      $("devRoomsCount").textContent = `الغرف: ${entries.length}`;
      $("devPlayersCount").textContent = `اللاعبون: ${totalPlayers}`;
      $("devActiveRoundsCount").textContent = `جولات نشطة: ${activeRounds}`;

      if (!entries.length) {
        $("devRoomsList").innerHTML = `<p class="muted" style="text-align:center">لا توجد غرف نشطة حالياً.</p>`;
        return;
      }

      $("devRoomsList").innerHTML = entries.map(([code, r]) => {
        const players = Object.values(r.players || {});
        const hostName = r.players?.[r.hostId]?.name || "—";
        const statusMap = {
          lobby: "انتظار",
          spinning: "دوران الحرف",
          playing: "لعب جاري",
          review: "تحكيم",
          results: "نتائج",
          closed: "مغلقة"
        };
        const pNames = players.map(p => `${p.name} (${p.score || 0})`).join("، ") || "لا يوجد";
        const rows = players.map(p => `
          <div class="word-chip">
            <span>${p.online === false || p.left ? "⚪" : "🟢"} ${escapeHtml(p.name)}${p.id === r.hostId ? " 👑" : ""}</span>
            <strong>${Number(p.score) || 0}</strong>
          </div>`).join("");
        return `
          <div class="review-card stack">
            <div class="between">
              <strong>غرفة ${escapeHtml(code)}</strong>
              <span class="badge emerald">${statusMap[r.status] || escapeHtml(r.status)}</span>
            </div>
            <p class="muted">الجولة ${Number(r.roundNum) || 1} — الحرف ${escapeHtml(r.letter || "—")}</p>
            ${rows}
            <button class="btn-rose icon-btn" onclick="devDeleteRoom('${escapeHtml(code)}')">إغلاق وحذف</button>
          </div>`;
      }).join("");
    }

    function loadDevRoomsOnce() {
      if (state.firebaseDb) {
        state.firebaseDb.ref("rooms").once("value").then(snap => renderDevRooms(snap.val() || {}));
      } else {
        const localRooms = {};
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith("horouf_demo_")) {
            try {
              const parsed = JSON.parse(localStorage.getItem(k));
              if (parsed?.code) localRooms[parsed.code] = parsed;
            } catch {}
          }
        }
        renderDevRooms(localRooms);
      }
    }

    function startDevMonitor() {
      loadDevRoomsOnce();
      if (state.firebaseDb) {
        if (devRoomsUnsub) state.firebaseDb.ref("rooms").off("value", devRoomsUnsub);
        devRoomsUnsub = state.firebaseDb.ref("rooms").on("value", snap => {
          if (devAuthenticated) renderDevRooms(snap.val() || {});
        });
      }
    }

    function stopDevMonitor() {
      if (state.firebaseDb && devRoomsUnsub) {
        state.firebaseDb.ref("rooms").off("value", devRoomsUnsub);
        devRoomsUnsub = null;
      }
    }

    window.devDeleteRoom = (code) => {
      if (!code) return;
      if (state.firebaseDb) {
        state.firebaseDb.ref("rooms/" + code).update({ status: "closed", closedByHost: true }).then(() => {
          setTimeout(() => state.firebaseDb?.ref("rooms/" + code).remove().catch(() => {}), 500);
          toast("تم إغلاق وحذف الغرفة " + code);
        });
      } else {
        localStorage.removeItem("horouf_demo_" + code);
        loadDevRoomsOnce();
        toast("تم حذف الغرفة المحلية " + code);
      }
    };

    async function openDevPanel(user) {
      const ok = await state.firebaseDb.ref("admins/" + user.uid).once("value");
      if (ok.val() !== true) throw new Error("not admin");
      devAuthenticated = true;
      loadAiSwitches();
      $("devLoginModal").classList.add("hidden");
      cleanupLocalSession();
      showScreen("devScreen");
      startDevMonitor();
    }
    $("openDevLoginBtn").onclick = async () => {
      const user = window.firebase && firebase.auth().currentUser;
      if (user && !user.isAnonymous) {
        try { return await openDevPanel(user); } catch {}
      }
      $("devUserInput").value = localStorage.getItem("horouf_dev_email") || "";
      $("devPassInput").value = "";
      $("devLoginModal").classList.remove("hidden");
    };
    $("devLoginCancelBtn").onclick = () => $("devLoginModal").classList.add("hidden");
    $("devLoginSubmitBtn").onclick = async () => {
      try {
        const email = $("devUserInput").value.trim();
        const remember = $("rememberMe").checked;
        const P = firebase.auth.Auth.Persistence;
        await firebase.auth().setPersistence(remember ? P.LOCAL : P.SESSION);
        const cred = await firebase.auth().signInWithEmailAndPassword(email, $("devPassInput").value);
        await openDevPanel(cred.user);
        if (remember) localStorage.setItem("horouf_dev_email", email);
        else localStorage.removeItem("horouf_dev_email");
        $("devPassInput").value = "";
      } catch { toast("دخول غير مصرح"); }
    };
    $("devBackBtn").onclick = () => { stopDevMonitor(); devAuthenticated = false; showScreen("authScreen"); };
    $("devLogoutBtn").onclick = async () => {
      stopDevMonitor();
      await firebase.auth().signOut();
      location.reload();
    };
    $("changePassBtn").onclick = async () => {
      const oldP = $("oldPass").value, newP = $("newPass").value;
      if (newP.length < 8) return toast("الجديدة لازم 8 أحرف على الأقل");
      if (newP !== $("newPass2").value) return toast("الكلمتين مو متطابقة");
      try {
        const user = firebase.auth().currentUser;
        await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, oldP));
        await user.updatePassword(newP);
        ["oldPass", "newPass", "newPass2"].forEach(i => $(i).value = "");
        toast("تم تغيير كلمة المرور");
      } catch { toast("ما تغيرت، تأكد من الحالية"); }
    };
    document.querySelectorAll("[data-eye]").forEach(btn => btn.onclick = () => {
      const inp = $(btn.dataset.eye);
      inp.type = inp.type === "password" ? "text" : "password";
      btn.textContent = inp.type === "password" ? "👁" : "🙈";
    });
    $("devRefreshBtn").onclick = loadDevRoomsOnce;
    $("devCloseAllActiveBtn").onclick = () => {
      if (!confirm("متأكد تريد إنهاء جميع الجلسات النشطة وإخراج كل اللاعبين؟")) return;
      if (state.firebaseDb) {
        state.firebaseDb.ref("rooms").once("value").then(snap => {
          const val = snap.val() || {};
          Object.entries(val).forEach(([code, r]) => {
            if (r?.status !== "closed") {
              state.firebaseDb.ref("rooms/" + code).update({ status: "closed", closedByHost: true, activeVote: null }).catch(() => {});
            }
          });
          toast("تم إنهاء جميع الجلسات النشطة");
        });
      } else {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith("horouf_demo_")) {
            try {
              const r = JSON.parse(localStorage.getItem(k));
              r.status = "closed";
              localStorage.setItem(k, JSON.stringify(r));
            } catch {}
          }
        }
        loadDevRoomsOnce();
        toast("تم إنهاء جميع الجلسات المحلية");
      }
    };
    $("devDeleteAllRoomsBtn").onclick = () => {
      if (!confirm("تحذير: سيتم حذف جميع الغرف والجولات والداتا نهائياً! متابعة؟")) return;
      if (state.firebaseDb) {
        state.firebaseDb.ref("rooms").remove().then(() => {
          renderDevRooms({});
          toast("تم حذف كل الغرف والداتا من Firebase");
        });
      } else {
        const toDel = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith("horouf_demo_")) toDel.push(k);
        }
        toDel.forEach(k => localStorage.removeItem(k));
        renderDevRooms({});
        toast("تم حذف كل الغرف المحلية");
      }
    };

    $("devCleanClosedBtn").onclick = () => {
      if (!state.firebaseDb) return toast("متاح مع Firebase");
      state.firebaseDb.ref("rooms").once("value").then(snap => {
        const val = snap.val() || {};
        Object.entries(val).forEach(([code, r]) => {
          if (r?.status === "closed") state.firebaseDb.ref("rooms/" + code).remove().catch(() => {});
        });
        toast("تم تنظيف الغرف المغلقة");
      });
    };

    loadFirebaseIfConfigured();
    bankSetupEditor();
    if (state.roomCode) $("roomCodeInput").value = state.roomCode;
    $("nameInput").value = localStorage.getItem("horouf_name") || "";
    $("nameInput").addEventListener("change", () => localStorage.setItem("horouf_name", $("nameInput").value.trim()));
    // بعد تحديث الصفحة نرجع لنفس المكان
    const savedScreen = localStorage.getItem("horouf_screen") || "authScreen";

    function restoreFallback() {
      if (savedScreen !== "authScreen" && $("nameInput").value.trim()) $("enterBtn").click();
      else showScreen("authScreen");
    }

    async function restoreScreen(user) {
      try {
        if (savedScreen === "devScreen" && !user.isAnonymous) return await openDevPanel(user);
        if (state.roomCode) {
          const snap = await state.firebaseDb.ref("rooms/" + state.roomCode).once("value");
          const me = snap.val()?.players?.[user.uid];
          if (me && !me.kicked) {
            subscribeRoom(state.roomCode);
            if (me.left) rejoinRoom();
            return;
          }
        }
      } catch (e) { console.error(e); }
      restoreFallback();
    }

    if (state.firebaseDb) {
      // نخفي الصفحة الأولى لحظة حتى ما تومض قبل الرجوع
      if (savedScreen !== "authScreen") $("authScreen").classList.add("hidden");
      setTimeout(() => {
        if (!document.querySelector("section:not(.hidden)")) $("authScreen").classList.remove("hidden");
      }, 6000);
      state.playerId = "";
      firebase.auth().onAuthStateChanged((user) => {
        if (!user) return firebase.auth().signInAnonymously().catch(() => toast("تعذر تسجيل الدخول"));
        const first = !state.playerId;
        state.playerId = user.uid;
        if (first) restoreScreen(user);
      });
    }


    function setTheme(t) {
      document.documentElement.dataset.theme = t;
      $("themeBtn").textContent = t === "light" ? "🌙" : "☀️";
      localStorage.setItem("horouf_theme", t);
    }
    setTheme(localStorage.getItem("horouf_theme") || "dark");
    $("themeBtn").onclick = (e) => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      if (!document.startViewTransition) return setTheme(next);
      const box = e.currentTarget.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.startViewTransition(() => setTheme(next)).ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 600, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
        );
      });
    };
