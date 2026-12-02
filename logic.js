const NEEDS = [
  { id: "mobility", label: "حركة محدودة أو كرسي متحرك" },
  { id: "vision", label: "إعاقة بصرية" },
  { id: "hearing", label: "إعاقة سمعية" },
  { id: "sensory", label: "حساسية حسية (طيف التوحد)" },
  { id: "cognitive", label: "صعوبة إدراكية أو قراءة الخرائط" },
  { id: "fatigue", label: "تعب سريع أو كبار السن" }
];
const EMOJI = { mobility: "🦽", vision: "👁️", hearing: "👂", sensory: "🎧", cognitive: "🧩", fatigue: "😴" };
const NEED_LABEL = {
  mobility: "تنقل محدود",
  vision: "احتياج بصري",
  hearing: "احتياج سمعي",
  sensory: "حساسية حسية",
  cognitive: "احتياج إدراكي",
  fatigue: "تعب سريع أو كبار سن"
};
const STOPS = {
  s1: { name: "المدخل (١)", note: "نقطة بداية بدون سلالم", paved: true, stairs: false, shade: 1, quiet: 2, sensory: 2, rest: true, wc: true, audio: true, visual: true, dist: 150, min: 5, fac: ["منحدر بميل لطيف (افتراضي)", "عرض الممر مناسب لكرسي متحرك (افتراضي)"], tactile: true, scene: "أنت واقف عند البوابة. أمامك ممر عريض مرصوف يمتد للأمام، وعلى يمينك سور منخفض وأشجار، وعلى يسارك لوحة تعريفية بالحديقة.", tech: "مدخل بمستوى متدرج بدل الدرج، وهو حل شائع للإتاحة في المواقع التراثية دون تغيير الواجهة.", story: "المدخل هو أول ما يراه الزائر، ويُصمَّم عادة ليعطي انطباعًا بالاتساع والترحيب.", quest: "ابحث عن أول لوحة تراها، ماذا تقول؟" },
  s2: { name: "الحديقة الشمالية", note: "ممر ممهد وعليه ظل", paved: true, stairs: false, shade: 3, quiet: 2, sensory: 2, rest: true, wc: false, audio: true, visual: true, dist: 300, min: 12, fac: ["ممر ممهد (افتراضي)", "أحزمة تنبيه لمسية قبل التقاطع (افتراضي)", "مقعد كل نحو ٥٠ مترًا (افتراضي)"], tactile: true, scene: "أمامك ممر مرصوف تحيط به مساحات خضراء مزروعة، والظل يأتي من الأشجار على الجانبين. الأرض مستوية وتسمع حفيف الأوراق.", tech: "تنظيم الغطاء النباتي حول الممر يخفض حرارة السطح، ومعالجة الأرضيات تؤثر مباشرة على راحة المشي.", story: "الحدائق التراثية صُممت للتنزه البطيء، والمقاعد والظل جزء من تجربة المكان.", quest: "كم نوعًا من النباتات تعدّ في هذا الممر؟" },
  s3: { name: "نقطة الراحة (١)", note: "مقاعد وظل ومصدر مياه", paved: true, stairs: false, shade: 3, quiet: 3, sensory: 1, rest: true, wc: true, audio: false, visual: true, dist: 100, min: 8, fac: ["مقاعد مظللة (افتراضي)", "مصدر مياه (افتراضي)", "دورة مياه ميسّرة قريبة (افتراضي)"], tactile: false, scene: "أنت في ساحة صغيرة ظليلة بها مقاعد حجرية متجاورة، ومصدر مياه على الجانب الأيمن، وصوت المكان هادئ.", tech: "موقع نقطة الراحة بعد مسافة مناسبة من المدخل يوزّع الجهد على المسار، وهو أحد معايير تصميم المسارات الميسّرة.", story: "نقاط الاستراحة تحوّل الجولة من مجرد مرور إلى تجربة جلوس وتأمل.", quest: "اجلس دقيقة. ما أول صوت تسمعه؟" },
  s4: { name: "الكشك", note: "مبنى تاريخي بممر ممهد أمامه", paved: true, stairs: false, shade: 2, quiet: 2, sensory: 2, rest: false, wc: false, audio: true, visual: true, dist: 200, min: 10, fac: ["ممر مرصوف أمام المبنى (افتراضي)", "لوحة شرح مكتوبة بخط كبير (افتراضي)"], tactile: true, scene: "أمامك مبنى تراثي بواجهة حجرية وباب خشبي في المنتصف، وأمامه مساحة مرصوفة مستوية. على يسارك لوحة شرح.", tech: "الواجهة الحجرية والفتحات تُظهر منطق الإنشاء التقليدي، ويمكن مقارنته بنظم الإنشاء الحديثة.", story: "هذا المبنى يحمل ذاكرة المكان، وكل تفصيلة في واجهته تحكي عن زمنه.", quest: "ما أول تفصيلة تلفت نظرك في الواجهة؟" },
  s5: { name: "الشاطئ", note: "ممر رملي جزئيًا", paved: false, stairs: false, shade: 1, quiet: 2, sensory: 3, rest: false, wc: false, audio: false, visual: true, dist: 250, min: 10, fac: ["ممر رملي جزئيًا (افتراضي)"], tactile: false, scene: "تقف قرب الشاطئ، الأرض أمامك رملية جزئيًا، وتسمع الأمواج والرياح عالية نسبيًا.", tech: "التربة الرملية تحتاج معالجة أرضيات مثل ممرات مثبتة حتى تكون صالحة للكراسي المتحركة.", story: "الجمع بين الحديقة والشاطئ يمنح المكان طابعه الخاص.", quest: "هل تشعر بفرق بين صوت الشاطئ وصوت الحديقة؟" },
  s6: { name: "الحديقة الجنوبية", note: "ممر ممهد وهادئ", paved: true, stairs: false, shade: 2, quiet: 3, sensory: 1, rest: true, wc: true, audio: false, visual: true, dist: 350, min: 14, fac: ["ممر ممهد وهادئ (افتراضي)", "مقاعد ومظلات (افتراضي)", "دورة مياه ميسّرة (افتراضي)"], tactile: true, scene: "أنت في حديقة واسعة هادئة، الممر مرصوف ومحاط بمسطحات خضراء، وتسمع أصواتًا خفيفة بعيدة.", tech: "اتساع المسطحات وقلة العناصر المزعجة يسهّلان قراءة المكان بصريًا وسمعيًا.", story: "الحديقة الجنوبية هي الأهدأ في الجولة، وتناسب من يحب التأمل.", quest: "كم لونًا يمكنك عدّه من مكانك؟" },
  s7: { name: "المدرج", note: "سلالم ومدرجات", paved: false, stairs: true, shade: 1, quiet: 1, sensory: 3, rest: false, wc: false, audio: false, visual: true, dist: 120, min: 6, fac: ["مدرجات وسلالم (افتراضي)"], tactile: false, scene: "أمامك مدرجات حجرية متدرجة تنزل لأسفل، والمكان مفتوح وصوته يتردد.", tech: "المدرجات تتطلب حلولًا بديلة مثل منحدرات جانبية لتحقيق الإتاحة.", story: "المدرج مكان للتجمع والعروض في الحدائق التراثية.", quest: "تخيّل عرضًا يُقام هنا، من يجلس أين؟" },
  s8: { name: "الممر الهادئ", note: "بعيد عن مناطق الزحام", paved: true, stairs: false, shade: 3, quiet: 3, sensory: 1, rest: true, wc: false, audio: true, visual: false, dist: 200, min: 9, fac: ["ممر هادئ مظلل (افتراضي)", "مقعد في منتصفه (افتراضي)"], tactile: true, scene: "أنت في ممر ضيق نسبيًا ومظلل، بعيد عن الزحام، وصوت المكان منخفض والأرض مستوية.", tech: "الممرات الهادئة المظللة تقلل الحمل الحسي، وهي مهمة لمستخدمي طيف التوحد.", story: "هذا الممر مخصص للمشي الهادئ بعيدًا عن حركة الزوار.", quest: "خذ نفسًا عميقًا. ماذا تلاحظ حولك؟" }
};
const POS = { s1: [0, 0], s2: [0, -120], s3: [80, -170], s4: [190, -130], s5: [260, 60], s6: [-120, -190], s7: [300, 150], s8: [-80, -60] };
Object.entries(POS).forEach(([k, p]) => {
  STOPS[k].pos = p;
});
const SERVICES = [
  { name: "دورة مياه ميسّرة (عند المدخل)", kind: "wc", pos: [10, 25] },
  { name: "دورة مياه ميسّرة (عند نقطة الراحة)", kind: "wc", pos: [90, -160] },
  { name: "دورة مياه ميسّرة (الحديقة الجنوبية)", kind: "wc", pos: [-115, -180] },
  { name: "مقاعد راحة (الحديقة الشمالية)", kind: "rest", pos: [20, -100] },
  { name: "مقاعد راحة (نقطة الراحة)", kind: "rest", pos: [75, -165] },
  { name: "مقاعد راحة (الممر الهادئ)", kind: "rest", pos: [-75, -70] },
  { name: "مصدر مياه شرب", kind: "water", pos: [85, -175] },
  { name: "نقطة إسعافات أولية", kind: "aid", pos: [40, 20] }
];
const KIND_LABEL = { wc: "أقرب دورة مياه ميسّرة", rest: "أقرب مكان للراحة", water: "أقرب مياه شرب", aid: "أقرب إسعافات أولية" };
const dist2 = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 10) * 10;
const ROUTES = [
  { id: "A", name: "مسار (أ): الحديقة الشمالية والكشك", stops: ["s1", "s2", "s3", "s4"] },
  { id: "B", name: "مسار (ب): الممر الهادئ", stops: ["s1", "s8", "s3"] },
  { id: "C", name: "مسار (ج): الشاطئ والمدرج", stops: ["s1", "s5", "s7"] },
  { id: "D", name: "مسار (د): المسار القصير", stops: ["s1", "s2", "s3"] },
  { id: "E", name: "مسار (هـ): الحديقة الجنوبية", stops: ["s1", "s6", "s3", "s4"] },
  { id: "F", name: "مسار (و): الجولة الكاملة", stops: ["s1", "s2", "s3", "s6", "s4"] }
];
let ROUTE_AGG = [];
function rebuild() {
  ROUTE_AGG = ROUTES.map((r) => {
    const list = r.stops.map((k) => STOPS[k]);
    const n = list.length;
    return {
      id: r.id,
      name: r.name,
      list,
      paved: list.every((s) => s.paved),
      stairs: list.some((s) => s.stairs),
      shade: list.reduce((a, s) => a + s.shade, 0) / n,
      quiet: list.reduce((a, s) => a + s.quiet, 0) / n,
      sensory: Math.max(...list.map((s) => s.sensory)),
      rest: list.filter((s) => s.rest).length,
      wc: list.some((s) => s.wc),
      audio: list.filter((s) => s.audio).length,
      visual: list.filter((s) => s.visual).length,
      tactile: list.filter((s) => s.tactile).length,
      dist: list.reduce((a, s) => a + s.dist, 0),
      min: list.reduce((a, s) => a + s.min, 0)
    };
  });
}
rebuild();
const AGES = [
  { value: "child", label: "أقل من ١٨" },
  { value: "young", label: "١٨ إلى ٣٠" },
  { value: "adult", label: "٣١ إلى ٥٩" },
  { value: "senior", label: "٦٠ فأكثر" }
];
const AGE_LABEL = { child: "أقل من ١٨ سنة", young: "١٨ إلى ٣٠ سنة", adult: "٣١ إلى ٥٩ سنة", senior: "٦٠ سنة فأكثر" };
const BGS = [
  { value: "eng", label: "طالب أو مهندس" },
  { value: "heritage", label: "مهتم بالتراث" },
  { value: "general", label: "زائر عام" },
  { value: "family", label: "عائلة مع أطفال" }
];
const BG_LABEL = { eng: "طالب أو مهندس (عمارة وهندسة)", heritage: "مهتم بالتراث", general: "زائر عام", family: "عائلة مع أطفال" };
function buildCtx(base) {
  const set = new Set(base.needs);
  if (base.signals.speed === "بطيئة" || base.signals.stops >= 3 || base.age === "senior") set.add("fatigue");
  return { needs: set, duration: base.duration, prefs: base.prefs, overrides: base.overrides, age: base.age, bg: base.bg, signals: base.signals, clearer: base.signals.backtracks >= 2, detailed: base.signals.dwell === "طويلة" };
}
function analyzeSignals(sig, age) {
  const u = [];
  u.push({
    unit: "سرعة التنقل",
    reading: sig.speed,
    inference: sig.speed === "بطيئة" ? "احتمال تعب أو صعوبة حركة" : sig.speed === "سريعة" ? "ألفة بالمكان أو طاقة عالية" : "وتيرة معتادة",
    effect: sig.speed === "بطيئة" ? "يرفع وزن نقاط الراحة ويقلل المسافة" : sig.speed === "سريعة" ? "يقبل مسارًا أطول" : "لا تغيير"
  });
  u.push({
    unit: "عدد التوقفات",
    reading: `${sig.stops}`,
    inference: sig.stops >= 3 ? "حاجة متكررة للراحة أو اهتمام بالمحطات" : "توقفات قليلة",
    effect: sig.stops >= 3 ? "يضيف احتياج التعب السريع للتصنيف" : "لا تغيير"
  });
  u.push({
    unit: "الرجوع عن المسار",
    reading: `${sig.backtracks}`,
    inference: sig.backtracks >= 2 ? "ارتباك في الاتجاه" : "اتجاه واضح",
    effect: sig.backtracks >= 2 ? "يعرض خطوات مبسطة وتوجيهًا أوضح" : "لا تغيير"
  });
  u.push({
    unit: "مدة البقاء عند المحطة",
    reading: sig.dwell,
    inference: sig.dwell === "طويلة" ? "اهتمام بالتفاصيل" : "اهتمام بالنظرة العامة",
    effect: sig.dwell === "طويلة" ? "يعرض شرحًا أعمق لكل محطة" : "يعرض شرحًا مختصرًا"
  });
  u.push({
    unit: "الفئة العمرية",
    reading: AGE_LABEL[age],
    inference: age === "senior" ? "احتمال تعب أسرع" : age === "child" ? "يحتاج محتوى تفاعليًا" : "لا افتراض",
    effect: age === "senior" ? "يضاف احتياج التعب ونقاط الراحة" : age === "child" ? "يُعرض سؤال تأمل في كل محطة" : "لا تغيير"
  });
  return u;
}
function assistLines(stop, c, next) {
  const l = [];
  if (c.age === "child") {
    l.push({ label: "مهمتك هنا", text: stop.quest });
    l.push({ label: "عارف إيه؟", text: stop.story });
    if (c.needs.has("sensory") && next) l.push({ label: "استعد", text: next.quiet <= 2 || next.sensory >= 2 ? `المحطة الجاية (${next.name}) فيها حركة أكتر شوية. ممكن ترتاح هنا الأول.` : `المحطة الجاية (${next.name}) هادية زي دي.` });
    return l;
  }
  if (c.needs.has("vision")) l.push({ label: "وصف المشهد (محاكاة)", text: stop.scene });
  if (c.needs.has("vision")) l.push({ label: "تنبيه عوائق", text: next ? next.stairs ? "تحذير: المحطة التالية فيها سلالم." : next.paved ? "الطريق للمحطة التالية ممهد وبدون عوائق معروفة (افتراضي)." : "تنبيه: الطريق للمحطة التالية غير ممهد بالكامل." : "هذه آخر محطة. المسار ينتهي هنا." });
  if (c.needs.has("sensory") && next) l.push({ label: "تنبيه قبل المحطة التالية", text: next.quiet <= 2 || next.sensory >= 2 ? `المحطة التالية (${next.name}) أكثر حركة وصوتًا من هذه. يمكنك الاستعداد أو أخذ استراحة هنا.` : `المحطة التالية (${next.name}) هادئة مثل هذه.` });
  if (c.needs.has("hearing")) l.push({ label: "تعليق نصي مكتوب", text: stop.story });
  if (c.needs.has("cognitive") || c.clearer) l.push({ label: "خطوة مبسطة", text: `${stop.note}. بعد الانتهاء تابع إلى المحطة التالية في القائمة.` });
  if (c.age === "child") l.push({ label: "سؤال تأمل", text: stop.quest });
  if (c.bg === "eng") l.push({ label: "ملاحظة معمارية", text: stop.tech });
  else if (c.bg === "family") l.push({ label: "حكاية للأطفال", text: stop.quest });
  else l.push({ label: "عن المكان", text: stop.story });
  if (c.detailed && c.bg !== "eng") l.push({ label: "للتعمق", text: stop.tech });
  if (c.detailed && c.bg === "eng") l.push({ label: "للتعمق", text: stop.story });
  if (c.needs.has("mobility") || c.needs.has("vision") || c.needs.has("fatigue")) l.push({ label: "تسهيلات الحركة على المحطة", text: stop.fac.join("، ") });
  return l;
}
const ARABIC_NUMBERS = ["١.", "٢.", "٣.", "٤.", "٥.", "٦."];
function minText(n) {
  if (n === 1) return "دقيقة واحدة";
  if (n === 2) return "دقيقتان";
  if (n <= 10) return `${n} دقائق`;
  return `${n} دقيقة`;
}
function restShort(n) {
  if (n === 0) return "بدون نقاط راحة";
  if (n === 1) return "نقطة راحة واحدة";
  if (n === 2) return "نقطتا راحة";
  return `${n} ${n <= 10 ? "نقاط راحة" : "نقطة راحة"}`;
}
function restPhrase(n) {
  if (n === 0) return "المسار بدون نقاط راحة.";
  if (n === 1) return "نقطة راحة واحدة على المسار.";
  if (n === 2) return "نقطتا راحة على المسار.";
  return `${n} ${n <= 10 ? "نقاط راحة موزعة على المسار." : "نقطة راحة موزعة على المسار."}`;
}
function audioPhrase(n) {
  if (n === 0) return "لا توجد محطات إرشاد صوتي أو لمسي.";
  if (n === 1) return "محطة إرشاد صوتي أو لمسي واحدة.";
  if (n === 2) return "محطتان للإرشاد الصوتي أو اللمسي.";
  return `${n} ${n <= 10 ? "محطات إرشاد صوتي أو لمسي." : "محطة إرشاد صوتي أو لمسي."}`;
}
function evaluate(route, c) {
  const why = [];
  if (c.needs.has("mobility")) {
    if (route.stairs) why.push("فيه سلالم");
    else if (!route.paved) why.push("فيه ممر غير ممهد");
  }
  if (c.needs.has("sensory") && route.sensory >= 3) why.push("مؤثرات حسية عالية");
  if ((c.prefs.quiet || c.overrides.quiet) && route.quiet <= 1.2) why.push("منطقة ازدحام");
  if (why.length) return { ok: false, score: 0, why: why.join(" و") };
  let s = 50;
  if (c.prefs.shade || c.overrides.shade) s += route.shade * (c.overrides.shade ? 9 : 5);
  if (c.prefs.quiet || c.overrides.quiet) s += route.quiet * (c.overrides.quiet ? 9 : 5);
  if (c.prefs.wc) s += route.wc ? 9 : -4;
  if (c.needs.has("fatigue")) s += route.rest * 4 - route.dist / 140;
  if (c.needs.has("cognitive")) s += -route.dist / 70;
  if (c.needs.has("vision")) s += route.audio * 3 + route.tactile * 3;
  if (c.needs.has("mobility")) s += route.tactile * 2;
  if (c.age === "child") s += route.dist / 140;
  if (c.needs.has("hearing")) s += route.visual * 2;
  if (c.needs.has("sensory")) {
    s += route.quiet * 4;
    s += -route.dist / 150;
  }
  if (c.overrides.shorter) s += -route.dist / 55;
  if (c.overrides.rest) s += route.rest * 6;
  const target = c.duration * (c.needs.has("fatigue") || c.needs.has("sensory") ? 0.4 : c.age === "child" ? 0.7 : 0.65);
  if (route.min <= c.duration) s += 12 - Math.abs(route.min - target) * 0.5;
  else s += -(route.min - c.duration) * 1.2;
  return { ok: true, score: s, why: "" };
}
function reasonsFor(route, c) {
  const r = [];
  if (c.needs.has("mobility")) r.push("المسار كله ممرات ممهدة بدون سلالم.");
  if (c.needs.has("sensory") || c.prefs.quiet || c.overrides.quiet) r.push("مؤثرات حسية منخفضة وابتعاد عن مناطق الازدحام.");
  if (c.prefs.shade || c.overrides.shade) r.push("ظل على معظم خطوات المسار.");
  if (c.prefs.wc) r.push(route.wc ? "دورة مياه ميسّرة على المسار." : "لا توجد دورة مياه ميسّرة مباشرة على المسار.");
  if (c.needs.has("fatigue") || c.overrides.rest) r.push(restPhrase(route.rest));
  if (c.needs.has("vision")) r.push(audioPhrase(route.audio), `أحزمة تنبيه لمسية في ${route.tactile} من ${route.list.length} محطات (افتراضي).`);
  if (c.age === "senior") r.push("إيقاع أهدأ يناسب الفئة العمرية ٦٠ فأكثر.");
  if (c.age === "child") r.push("محطات أطول مسافة نسبيًا لأن الأطفال يحتاجون حركة.");
  if (c.bg === "eng") r.push("محتوى معماري تقني في كل محطة يناسب الخلفية الهندسية.");
  if (c.needs.has("hearing")) r.push("إرشاد بصري مكتوب في معظم المحطات.");
  r.push(`مدة المسار نحو ${route.min} دقيقة من أصل ${c.duration} دقيقة متاحة.`);
  return r;
}
function compute(c) {
  const allowed = [];
  const excluded = [];
  ROUTE_AGG.forEach((route) => {
    const e = evaluate(route, c);
    if (e.ok) allowed.push({ route, score: e.score });
    else excluded.push({ route, why: e.why });
  });
  allowed.sort((a, b) => b.score - a.score);
  return {
    best: allowed.length ? allowed[0].route : null,
    alternatives: allowed.slice(1).map((x) => x.route),
    excluded
  };
}
function tagsFor(stop, c) {
  const t = [];
  if (stop.paved) t.push("ممر ممهد");
  if (!stop.stairs) t.push("بدون سلالم");
  if (stop.shade >= 2) t.push("ظل");
  if (stop.quiet >= 3) t.push("هادئ");
  if (stop.rest) t.push("نقطة راحة");
  if (stop.wc) t.push("دورة مياه ميسّرة");
  if (stop.audio && (c.needs.has("vision") || c.needs.has("hearing"))) t.push("إرشاد صوتي");
  if (stop.visual && c.needs.has("hearing")) t.push("إرشاد بصري");
  return t.filter((tag) => !stop.note.includes(tag)).join("، ");
}
const NOOV = { shorter: false, shade: false, quiet: false, rest: false };
const SCENARIOS = {
  A: {
    title: "أ: كرسي متحرك",
    desc: "زائر عمره ٤٠ سنة، زائر عام، معه مرافق، يحتاج ظلًّا ودورة مياه ميسّرة، والوقت المتاح ساعتان.",
    needs: ["mobility"],
    duration: 120,
    age: "adult",
    bg: "general",
    prefs: { shade: true, quiet: false, wc: true, companion: true },
    signals: { speed: "بطيئة", stops: 3, backtracks: 1, dwell: "قصيرة" }
  },
  B: {
    title: "ب: طيف التوحد",
    desc: "زائر عمره ١٥ سنة مع عائلته، زيارة قصيرة (ساعة)، يفضّل الهدوء ويتجنب المؤثرات العالية والزحام.",
    needs: ["sensory"],
    duration: 60,
    age: "child",
    bg: "family",
    prefs: { shade: true, quiet: true, wc: false, companion: true },
    signals: { speed: "متوسطة", stops: 2, backtracks: 0, dwell: "قصيرة" }
  },
  C: {
    title: "ج: إعاقة بصرية",
    desc: "زائرة عمرها ٦٥ سنة، مهتمة بالتراث، إعاقة بصرية، تريد وصفًا للمشهد عند كل محطة، والوقت ساعتان.",
    needs: ["vision"],
    duration: 120,
    age: "senior",
    bg: "heritage",
    prefs: { shade: true, quiet: false, wc: true, companion: false },
    signals: { speed: "بطيئة", stops: 3, backtracks: 2, dwell: "طويلة" }
  },
  D: {
    title: "د: طالب هندسة",
    desc: "طالب عمارة عمره ٢٢ سنة، بدون إعاقة، يريد تعمقًا معماريًا في كل محطة، ونصف يوم متاح.",
    needs: [],
    duration: 240,
    age: "young",
    bg: "eng",
    prefs: { shade: false, quiet: false, wc: false, companion: false },
    signals: { speed: "سريعة", stops: 1, backtracks: 0, dwell: "طويلة" }
  }
};
function scenarioContext(sc) {
  return buildCtx({ needs: sc.needs, duration: sc.duration, prefs: sc.prefs, overrides: NOOV, age: sc.age, bg: sc.bg, signals: sc.signals });
}
export {
  AGES,
  AGE_LABEL,
  ARABIC_NUMBERS,
  BGS,
  BG_LABEL,
  EMOJI,
  KIND_LABEL,
  NEEDS,
  NEED_LABEL,
  NOOV,
  ROUTES,
  SCENARIOS,
  SERVICES,
  STOPS,
  analyzeSignals,
  assistLines,
  buildCtx,
  compute,
  evaluate,
  minText,
  reasonsFor,
  rebuild,
  restShort,
  scenarioContext,
  tagsFor
};
