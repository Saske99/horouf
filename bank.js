// بنك الإجابات: ملف لكل (حرف + صنف)، وتعديلات المطور محفوظة بـ Firebase تحت bank/
const BANK_LETTERS = "ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي".split(" ");
const BANK_CACHE = {};
const BANK_EDITS = {};

const Bank = {
  letterId(letter) {
    const l = String(letter || "").replace(/[أإآ]/g, "ا");
    const i = BANK_LETTERS.indexOf(l);
    return i < 0 ? null : "l" + String(i + 1).padStart(2, "0");
  },
  // key: person / animal / plant / object / place أو w0..w24 للخانة السادسة
  async original(letter, key) {
    const id = this.letterId(letter);
    if (!id) return [];
    const isWild = key[0] === "w" && key.length <= 3;
    const url = `data/${id}/${isWild ? "wildcard" : key}.json`;
    if (!BANK_CACHE[url]) {
      const res = await fetch(url);
      if (!res.ok) throw new Error("ملف الإجابات ما انقرا: " + url);
      BANK_CACHE[url] = await res.json();
    }
    const data = BANK_CACHE[url];
    return [...((isWild ? data[key.slice(1)] : data) || [])];
  },
  // تعديلات المطور لحرف كامل بطلب واحد، وتبقى دقيقة بالذاكرة
  editsFor(id, strict = false) {
    if (strict) delete BANK_EDITS[id];
    const hit = BANK_EDITS[id];
    if (hit && Date.now() - hit.at < 60000) return hit.data;
    const data = Promise.race([
      state.firebaseDb.ref(`bank/${id}`).once("value").then(snap => snap.val() || {}),
      new Promise((_, no) => setTimeout(() => no(new Error("timeout")), strict ? 10000 : 2500))
    ]).catch((e) => { delete BANK_EDITS[id]; if (strict) throw e; return {}; });
    BANK_EDITS[id] = { at: Date.now(), data };
    return data;
  },
  async edited(letter, key, strict) {
    const id = this.letterId(letter);
    const value = state.firebaseDb
      ? (await this.editsFor(id, strict))[key]
      : localStorage.getItem(`horouf_bank_${id}_${key}`);
    return typeof value === "string" ? value.split("\n").filter(Boolean) : null;
  },
  async get(letter, key, strict) {
    return (await this.edited(letter, key, strict)) ?? this.original(letter, key);
  },
  async save(letter, key, words) {
    const id = this.letterId(letter);
    delete BANK_EDITS[id];
    if (state.firebaseDb) return state.firebaseDb.ref(`bank/${id}/${key}`).set(words.join("\n"));
    localStorage.setItem(`horouf_bank_${id}_${key}`, words.join("\n"));
  },
  async reset(letter, key) {
    const id = this.letterId(letter);
    delete BANK_EDITS[id];
    if (state.firebaseDb) return state.firebaseDb.ref(`bank/${id}/${key}`).remove();
    localStorage.removeItem(`horouf_bank_${id}_${key}`);
  }
};

// ===== محرر البنك بلوحة المطور =====
const bankUi = { words: [], letter: "ا", key: "person", request: 0, loaded: false };

function bankSetupEditor() {
  $("bankLetter").innerHTML = BANK_LETTERS.map(l => `<option value="${l}">حرف ${l}</option>`).join("");
  $("bankCat").innerHTML =
    `<optgroup label="الخانات الأساسية">${BASE_CATEGORIES.map(c => `<option value="${c.key}">${c.label}</option>`).join("")}</optgroup>` +
    `<optgroup label="الخانة السادسة">${WILDCARDS.map((w, i) => `<option value="w${i}">${w}</option>`).join("")}</optgroup>`;
  $("bankLetter").onchange = $("bankCat").onchange = bankLoad;
  $("bankSearch").oninput = bankDraw;
  $("bankBox").ontoggle = () => { if ($("bankBox").open) bankLoad(); };
  $("bankAddBtn").onclick = bankAdd;
  $("bankAddInput").onkeydown = (e) => { if (e.key === "Enter") bankAdd(); };
  $("bankResetBtn").onclick = async () => {
    if (!confirm("ترجع هاي القائمة للأصلية وتنمسح تعديلاتك عليها؟")) return;
    try { await Bank.reset(bankUi.letter, bankUi.key); toast("رجعت القائمة الأصلية"); bankLoad(); }
    catch { toast("ما انحفظ، راجع Rules بـ Firebase"); }
  };
  $("bankList").onclick = (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const i = Number(btn.dataset.i), word = bankUi.words[i];
    const next = [...bankUi.words];
    if (btn.dataset.act === "del") {
      if (!confirm(`تمسح «${word}»؟`)) return;
      next.splice(i, 1);
    } else {
      const value = prompt("عدل الإجابة", word)?.trim();
      if (!value || value === word) return;
      if (!bankFits(value)) return toast(`لازم تبدي بحرف ${bankUi.letter}`);
      next[i] = value;
    }
    bankSave(next);
  };
}

function bankFits(word) {
  const w = normalizeAr(word), l = normalizeAr(bankUi.letter);
  return w.startsWith(l) || stripAl(w).startsWith(l);
}

async function bankLoad() {
  bankUi.letter = $("bankLetter").value;
  bankUi.key = $("bankCat").value;
  const request = ++bankUi.request;
  bankUi.words = [];
  bankUi.loaded = false;
  $("bankCount").textContent = "جاري التحميل...";
  $("bankList").innerHTML = "";
  try {
    const words = await Bank.get(bankUi.letter, bankUi.key, true);
    if (request !== bankUi.request) return;
    bankUi.words = words;
    bankUi.loaded = true;
    bankDraw();
  } catch (e) { if (request === bankUi.request) $("bankCount").textContent = "ما تحملت القائمة: " + e.message; }
}

function bankDraw() {
  const q = normalizeAr($("bankSearch").value);
  const rows = bankUi.words.map((w, i) => ({ w, i })).filter(x => normalizeAr(x.w).includes(q));
  $("bankCount").textContent = `${bankUi.words.length} إجابة`;
  $("bankList").innerHTML = rows.map(({ w, i }) => `
    <div class="word-chip">
      <strong>${escapeHtml(w)}</strong>
      <span class="row">
        <button class="mini" data-act="edit" data-i="${i}" aria-label="تعديل">✏️</button>
        <button class="mini" data-act="del" data-i="${i}" aria-label="حذف">🗑</button>
      </span>
    </div>`).join("") || `<p class="muted">ماكو إجابات</p>`;
}

async function bankSave(words) {
  try {
    await Bank.save(bankUi.letter, bankUi.key, words);
    bankUi.words = words;
    bankDraw();
    toast("انحفظ");
  } catch { toast("ما انحفظ، راجع Rules بـ Firebase"); }
}

function bankAdd() {
  if (!bankUi.loaded) return toast("انتظر القائمة تتحمل");
  const items = $("bankAddInput").value.split(/[،,\n]/).map(s => s.trim()).filter(Boolean);
  if (!items.length) return;
  const have = new Set(bankUi.words.map(normalizeAr));
  const good = items.filter(w => bankFits(w) && !have.has(normalizeAr(w)) && have.add(normalizeAr(w)));
  if (!good.length) return toast(`ماكو شي جديد يبدي بحرف ${bankUi.letter}`);
  $("bankAddInput").value = "";
  bankSave([...bankUi.words, ...good]);
}
