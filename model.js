/* ============================================================
   طبقة الموديل — the model layer
   ------------------------------------------------------------
   الموديل هو الجزء اللي بيحوّل بيانات الزائر إلى قرار:
   إجابات الزائر + اللي التطبيق رصده من سلوكه
   → احتياجات الزائر (وبعدها قواعد التوجيه تختار المسار).

   في الملف نسختين:
   1) v0 — القواعد المكتوبة بالكود. دي الموديل النشط دلوقتي.
   2) موديل مدرَّب — شجرة قرار بتتحمّل من ملف trained.js.
      لو الملف فيه شجرة سليمة، التطبيق يستخدمها بدل القواعد تلقائيًا.
      لو الملف فاضي أو فيه خطأ، التطبيق يرجع للقواعد من غير ما يقف.

   قاعدة أمان: الموديل يضيف احتياجًا، ولا يشيل احتياجًا أعلنه الزائر بنفسه.
   ============================================================ */

import { TRAINED } from "./trained.js";

export const NEED_IDS = ["mobility", "vision", "hearing", "sensory", "cognitive", "fatigue"];

const NEED_AR = {
  mobility: "حركة محدودة",
  vision: "إعاقة بصرية",
  hearing: "إعاقة سمعية",
  sensory: "حساسية حسية",
  cognitive: "صعوبة إدراكية",
  fatigue: "تعب سريع"
};

/* المدخلات اللي يقرأها الموديل. نفس الأسماء دي تُستخدم في الشجرة المدرَّبة. */
export const FEATURES = [
  { id: "age", label: "الفئة العمرية", values: ["child", "young", "adult", "senior"] },
  { id: "bg", label: "الخلفية", values: ["eng", "heritage", "general", "family"] },
  { id: "duration", label: "مدة الزيارة بالدقائق", numeric: true },
  { id: "speed", label: "سرعة التنقل", values: ["بطيئة", "متوسطة", "سريعة"] },
  { id: "stops", label: "عدد التوقفات", numeric: true },
  { id: "backtracks", label: "مرات الرجوع عن المسار", numeric: true },
  { id: "dwell", label: "مدة البقاء عند المحطة", values: ["قصيرة", "طويلة"] },
  { id: "feedback", label: "تقييم ما بعد الجولة", values: ["none", "good", "tiring", "noisy"] }
].concat(
  NEED_IDS.map((n) => ({ id: "decl_" + n, label: "أعلن " + NEED_AR[n], binary: true })),
  [
    { id: "pref_shade", label: "طلب ظل", binary: true },
    { id: "pref_quiet", label: "طلب هدوء", binary: true },
    { id: "pref_wc", label: "طلب قرب دورة مياه", binary: true },
    { id: "pref_companion", label: "معه مرافق", binary: true }
  ]
);

/* ---------- ١. تحويل بيانات الزائر إلى مدخلات ---------- */
export function extractFeatures(base) {
  const s = base.signals || {};
  const p = base.prefs || {};
  const declared = base.needs || [];
  const f = {
    age: base.age || "adult",
    bg: base.bg || "general",
    duration: Number(base.duration) || 120,
    speed: s.speed || "متوسطة",
    stops: Number(s.stops) || 0,
    backtracks: Number(s.backtracks) || 0,
    dwell: s.dwell || "قصيرة",
    feedback: base.feedback || "none",
    pref_shade: p.shade ? 1 : 0,
    pref_quiet: p.quiet ? 1 : 0,
    pref_wc: p.wc ? 1 : 0,
    pref_companion: p.companion ? 1 : 0
  };
  NEED_IDS.forEach((n) => {
    f["decl_" + n] = declared.indexOf(n) >= 0 ? 1 : 0;
  });
  return f;
}

/* ---------- ٢. الموديل صفر: القواعد المكتوبة ---------- */
export const RULES_V0 = {
  id: "v0",
  kind: "rules",
  version: "0",
  label: "v0 — القواعد المكتوبة",
  meta: null,
  run(f) {
    const added = [];
    if (f.speed === "بطيئة" || f.stops >= 3 || f.age === "senior") added.push("fatigue");
    if (f.feedback === "tiring") added.push("fatigue");
    return { added, clearer: f.backtracks >= 2, detailed: f.dwell === "طويلة" };
  }
};

/* ---------- ٣. قراءة الشجرة المدرَّبة ----------
   الشكل المتوقع لكل عقدة:
   عقدة قرار:  { f: "speed", op: "==", v: "بطيئة", then: ..., else: ... }
   ورقة:       { leaf: "fatigue" }  أو  { leaf: "vision+fatigue" }  أو  { leaf: "none" }
   العمليات المسموحة: == != < <= > >= in
------------------------------------------------------------ */
function evalTree(node, f) {
  let n = node;
  let guard = 0;
  while (n && guard++ < 500) {
    if (typeof n.leaf === "string") return n.leaf;
    if (!n.f) return null;
    const v = f[n.f];
    const t = n.v;
    let ok;
    if (n.op === "==") ok = v === t;
    else if (n.op === "!=") ok = v !== t;
    else if (n.op === "<") ok = Number(v) < Number(t);
    else if (n.op === "<=") ok = Number(v) <= Number(t);
    else if (n.op === ">") ok = Number(v) > Number(t);
    else if (n.op === ">=") ok = Number(v) >= Number(t);
    else if (n.op === "in") ok = Array.isArray(t) && t.indexOf(v) >= 0;
    else return null;
    n = ok ? n.then : n.else;
  }
  return null;
}

function leafToNeeds(leaf) {
  return String(leaf)
    .split(/[,+]/)
    .map((x) => x.trim())
    .filter((x) => x && x !== "none" && NEED_IDS.indexOf(x) >= 0);
}

function trainedModel(T) {
  return {
    id: "trained",
    kind: "tree",
    version: String(T.version || "1"),
    label: "موديل مدرَّب — شجرة قرار",
    meta: {
      nCases: T.nCases != null ? T.nCases : null,
      accuracy: T.accuracy != null ? T.accuracy : null,
      trainedAt: T.trainedAt || null,
      source: T.source || null
    },
    run(f) {
      const leaf = evalTree(T.tree, f);
      if (leaf == null) return null;
      /* الوضوح والتفصيل ما زالا من القواعد حتى تُدرَّب لهما مخارج خاصة. */
      return {
        added: leafToNeeds(leaf),
        clearer: f.backtracks >= 2,
        detailed: f.dwell === "طويلة"
      };
    }
  };
}

function trainedUsable() {
  return !!(TRAINED && typeof TRAINED === "object" && TRAINED.tree && typeof TRAINED.tree === "object");
}

/* ---------- ٤. الموديل النشط ---------- */
export function activeModel() {
  return trainedUsable() ? trainedModel(TRAINED) : RULES_V0;
}

function runWith(model, base) {
  const features = extractFeatures(base);
  let out = model.run(features);
  let used = model;
  let note = "";
  if (!out) {
    out = RULES_V0.run(features);
    used = RULES_V0;
    note = "الشجرة المدرَّبة أعادت نتيجة غير مفهومة، فاستُخدمت القواعد.";
  }
  const declared = base.needs || [];
  const added = [];
  out.added.forEach((n) => {
    if (declared.indexOf(n) < 0 && added.indexOf(n) < 0) added.push(n);
  });
  return {
    needs: declared.concat(added),
    added,
    clearer: out.clearer,
    detailed: out.detailed,
    features,
    note,
    model: {
      id: used.id,
      kind: used.kind,
      version: used.version,
      label: used.label,
      meta: used.meta || null
    }
  };
}

/* القرار بالموديل النشط (قواعد أو شجرة مدرَّبة). */
export function classify(base) {
  return runWith(activeModel(), base);
}

/* نفس القرار بالقواعد فقط — للمقارنة في شاشة اللجنة. */
export function classifyRules(base) {
  return runWith(RULES_V0, base);
}

/* حالة الموديل لعرضها في الواجهة. */
export function modelStatus() {
  const m = activeModel();
  return {
    active: { id: m.id, kind: m.kind, version: m.version, label: m.label, meta: m.meta || null },
    trainedAvailable: trainedUsable(),
    trainedMeta: trainedUsable() ? trainedModel(TRAINED).meta : null,
    features: FEATURES
  };
}
