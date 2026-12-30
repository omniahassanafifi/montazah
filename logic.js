import { classify } from "./model.js";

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
const PLAN_SRC = "مخطط الموقع العام، كتاب «المنتزه: القصور والحدائق الملكية» (محمد عوض، مكتبة الإسكندرية، 2014)، ص100-101";
const BOOK = "كتاب «المنتزه: القصور والحدائق الملكية» (عوض، 2014)";
const STOPS = {
  gate_main: { name: "البوابة الرئيسية", note: "المدخل الرئيسي غرب الحديقة", paved: true, stairs: false, shade: 1, quiet: 1, sensory: 3, rest: false, wc: false, audio: true, visual: true, min: 5, fac: ["مدخل واسع أمامه ساحة انتظار (افتراضي)"], tactile: false, scene: "أنت واقف عند البوابة الرئيسية في الجهة الغربية. أمامك ساحة مفتوحة تتفرع منها طرق الحديقة الداخلية (وصف افتراضي يُراجع ميدانيًا).", tech: "نقطة الانطلاق في معظم الجولات؛ يراعى قربها من مواقف السيارات عند التقييم الميداني.", story: "البوابة الرئيسية هي مدخل الحديقة الأشهر من جهة طريق الكورنيش، وتظهر على مخطط الموقع العام.", quest: "عدّ اللوحات الإرشادية عند البوابة. هل فيها لوحة برايل أو رموز واضحة؟", planPos: [1600, 1415], src: PLAN_SRC, factSrc: PLAN_SRC },
  windmill: { name: "الطاحونة", note: "عنصر تاريخي جنوب الموقع", paved: true, stairs: false, shade: 2, quiet: 3, sensory: 1, rest: true, wc: false, audio: true, visual: true, min: 7, fac: ["ممر داخلي واسع (افتراضي)"], tactile: false, scene: "تقف في منطقة هادئة من الحديقة قرب مبنى الطاحونة القديم، والمسطحات الخضراء حولك (وصف افتراضي يُراجع ميدانيًا).", tech: "الطاحونة من العناصر التاريخية الموثقة في الكتاب بالصور والرسومات.", story: "الطاحونة من المعالم القديمة في جنوب الحديقة، ووثّقها كتاب المنتزه بصور ورسومات.", quest: "لماذا تعتقد أن طاحونة وُجدت داخل حديقة ملكية؟", planPos: [1720, 1395], src: PLAN_SRC, factSrc: BOOK + "، ص236-237" },
  water_tank: { name: "خزان المياه", note: "برج مياه من عهد الملك فاروق", paved: true, stairs: false, shade: 1, quiet: 2, sensory: 2, rest: false, wc: false, audio: true, visual: true, min: 6, fac: ["مساحة مفتوحة حول البرج (افتراضي)"], tactile: false, scene: "أمامك برج مياه مرتفع وسط مساحة مفتوحة من الحديقة (وصف افتراضي يُراجع ميدانيًا).", tech: "البرج جزء من البنية التحتية التاريخية للموقع الملكي.", story: "خزان المياه من إضافات عهد الملك فاروق، وصممه المعماري مصطفى باشا فهمي ضمن مجموعة شملت الكوبري وكشك الشاي ومحطتي الشرطة والقطار.", quest: "كيف كانت الحدائق الملكية تروى قبل الشبكات الحديثة؟", planPos: [1710, 1192], src: PLAN_SRC, factSrc: BOOK + "، ص72-73" },
  royal_guest: { name: "قصر الضيافة الملكي", note: "مبنى ضيافة ملكي في قلب الحديقة", paved: true, stairs: false, shade: 2, quiet: 2, sensory: 2, rest: true, wc: true, audio: true, visual: true, min: 8, fac: ["ساحة مرصوفة أمام المبنى (افتراضي)"], tactile: false, scene: "تقف في قلب الحديقة أمام مبنى ملكي، وحولك ممرات مشجرة تتقاطع عند دوار قريب (وصف افتراضي يُراجع ميدانيًا).", tech: "موقعه المركزي عند تقاطع الممرات الرئيسية يجعله نقطة توجيه مهمة في المسارات.", story: "قصر الضيافة الملكي من مباني العهد الملكي في قلب الحديقة، ويظهر على مخطط الموقع العام.", quest: "ارسم في خيالك شكل المبنى من الواجهة. كم شباكًا تتوقع؟", planPos: [1758, 952], src: PLAN_SRC, factSrc: PLAN_SRC },
  clock: { name: "برج الساعة", note: "برج مميز في وسط الحديقة", paved: true, stairs: false, shade: 1, quiet: 2, sensory: 2, rest: true, wc: true, audio: true, visual: true, min: 7, fac: ["ميدان مفتوح حول البرج (افتراضي)"], tactile: false, scene: "أنت في ميدان مفتوح يتوسطه برج الساعة، وتتفرع منه ممرات الحديقة في كل الاتجاهات (وصف افتراضي يُراجع ميدانيًا).", tech: "البرج علامة بصرية تساعد الزائر على التوجه داخل الحديقة، ووثقه الكتاب بالصور.", story: "برج الساعة من معالم وسط الحديقة، ووثّقه الكتاب بالصور مع المحلات المحيطة به.", quest: "لماذا تُبنى أبراج الساعة في الساحات العامة؟", planPos: [2104, 1041], src: PLAN_SRC, factSrc: BOOK + "، ص234-235 (صور)" },
  salamlek: { name: "قصر السلاملك", note: "أقدم قصور المنتزه، 1892", paved: true, stairs: true, shade: 2, quiet: 2, sensory: 2, rest: true, wc: true, audio: true, visual: true, min: 12, fac: ["مدخل فندقي رئيسي (افتراضي)", "وجود سلالم عند المدخل التاريخي (افتراضي)"], tactile: false, scene: "أمامك قصر تاريخي بواجهة غنية التفاصيل وسط حديقة، وهو يعمل فندقًا اليوم (وصف افتراضي يُراجع ميدانيًا).", tech: "طراز نمساوي منتقى (إكليكتيك) مستوحى من أديرجة الصيد النمساوية، بتصميم المعماري ديمتري فابريسيوس باشا.", story: "بناه الخديوي عباس حلمي الثاني سنة 1892 مقرًا صيفيًا، بعد أن أعجب بجمال الموقع في إحدى رحلاته. بعد 1952 تحول مع الحرملك إلى فندق وكازينو.", quest: "قارن بين واجهة السلاملك وواجهة الحرملك. أيهما أقدم في الطراز؟", planPos: [2360, 1030], src: PLAN_SRC, factSrc: BOOK + "، ص18-19 و88-89" },
  greenhouse: { name: "المشتل الملكي", note: "صوبة نباتات ملكية", paved: true, stairs: false, shade: 3, quiet: 3, sensory: 1, rest: true, wc: true, audio: true, visual: true, min: 8, fac: ["منطقة مظللة بالأشجار (افتراضي)"], tactile: false, scene: "أنت قرب المشتل الملكي في منطقة كثيفة الزراعة والظل، في الجهة الشرقية من الحديقة (وصف افتراضي يُراجع ميدانيًا).", tech: "الصوبة الملكية جزء من منظومة الزراعة التاريخية للموقع، ووثقها الكتاب بالصور.", story: "المشتل الملكي كان يمد قصور المنتزه بالنباتات والزهور، ووثّقه الكتاب بصور تفصيلية.", quest: "كم لونًا من ألوان الزهور يمكنك أن تعدّ حولك؟", planPos: [2594, 1018], src: PLAN_SRC, factSrc: BOOK + "، ص224-225 (صور)" },
  palestine: { name: "فندق فلسطين", note: "بُني لقمة عربية سنة 1964", paved: true, stairs: false, shade: 1, quiet: 2, sensory: 2, rest: true, wc: true, audio: true, visual: true, min: 7, fac: ["مدخل فندقي حديث نسبيًا (افتراضي)"], tactile: false, scene: "تقف أمام فندق كبير يطل على خليج هادئ، وبجواره شاطئ سميراميس (وصف افتراضي يُراجع ميدانيًا).", tech: "عمارة ستينيات القرن العشرين، تختلف عن الطراز الملكي للقصور الأقدم.", story: "بُني فندق فلسطين سنة 1964 لاستضافة القمة العربية، وهو من أحدث إضافات الموقع الكبرى.", quest: "لماذا اختيرت المنتزه لاستضافة قمة عربية؟", planPos: [2104, 848], src: PLAN_SRC, factSrc: BOOK + "، ص88-89" },
  haramlek: { name: "قصر الحرملك", note: "بناه الملك فؤاد سنة 1927", paved: true, stairs: true, shade: 2, quiet: 2, sensory: 2, rest: false, wc: false, audio: true, visual: true, min: 12, fac: ["ساحة أمام القصر (افتراضي)", "سلالم عند المدخل الرئيسي (افتراضي)"], tactile: false, scene: "أمامك قصر الحرملك ببرجه المميز، على رابية تطل على البحر من ثلاث جهات (وصف افتراضي يُراجع ميدانيًا).", tech: "بُني بإشراف مهندسين ومقاولين إيطاليين، وأثناء بنائه سنة 1926 اكتُشفت مقابر رومانية في الموقع.", story: "بناه الملك فؤاد سنة 1927، وهو اليوم بيت ضيافة رسمي. وفي عهد الملك فاروق أضيفت إليه ملحقات صممها مصطفى باشا فهمي.", quest: "تخيل الموقع قبل بناء القصر: غابة ورمال وبحر. ماذا تغير؟", planPos: [1949, 791], src: PLAN_SRC, factSrc: BOOK + "، ص6-7 و10-11 و88-89" },
  sadat: { name: "كابينة الرئيس السادات", note: "كابينة منحوتة في الصخر", paved: false, stairs: true, shade: 1, quiet: 3, sensory: 1, rest: false, wc: true, audio: true, visual: true, min: 7, fac: ["طريق قرب الصخور والشاطئ (افتراضي)"], tactile: false, scene: "تقترب من ساحل صخري، والكابينة منحوتة في الصخر وبجوارها حمام سباحة طبيعي محفور في الصخر (وصف افتراضي يُراجع ميدانيًا).", tech: "نموذج للبناء المتكيف مع الطبيعة: كابينة منحوتة في الصخر المكشوف مع حوض سباحة صخري طبيعي.", story: "كان الرئيس السادات يقضي بعض عطلات الصيف في هذه الكابينة، وهي منحوتة في الصخر وملحق بها حوض سباحة طبيعي محفور في الصخر.", quest: "كيف استخدم البناء الصخر الطبيعي بدلًا من هدمه؟", planPos: [1612, 583], src: PLAN_SRC, factSrc: BOOK + "، ص94-95" },
  lighthouse: { name: "الفنار", note: "على لسان صخري في البحر", paved: false, stairs: false, shade: 1, quiet: 3, sensory: 2, rest: true, wc: false, audio: true, visual: true, min: 8, fac: ["ممشى على اللسان الصخري (افتراضي)"], tactile: false, scene: "تمشي على لسان ممتد في البحر حتى تصل إلى الفنار، والماء حولك من الجانبين (وصف افتراضي يُراجع ميدانيًا).", tech: "الفنار ومرسى اليخوت موثقان في الكتاب برسومات مقطعية للسان.", story: "يقف الفنار في أقصى لسان المنتزه، وهو علامة المكان البحرية الأشهر، ووثّقه الكتاب بصور ورسومات.", quest: "ما وظيفة الفنار قديمًا وحديثًا؟", planPos: [2188, 458], src: PLAN_SRC, factSrc: BOOK + "، ص214-215 (صور)" },
  tea: { name: "جزيرة الشاي وقصر الشاي", note: "جزيرة يربطها كوبري تاريخي", paved: false, stairs: true, shade: 2, quiet: 3, sensory: 1, rest: true, wc: true, audio: true, visual: true, min: 12, fac: ["كوبري يصل إلى الجزيرة (افتراضي)", "احتمال درجات على الكوبري (افتراضي)"], tactile: false, scene: "تعبر كوبري طويلًا فوق الماء إلى جزيرة صغيرة فيها قصر الشاي وسط الأشجار (وصف افتراضي يُراجع ميدانيًا).", tech: "الكوبري وكشك الشاي من تصميم مصطفى باشا فهمي في عهد الملك فاروق، على طراز إحياء الطرز الكلاسيكية.", story: "أضاف الملك فاروق كشك الشاي والكوبري الذي يربط الجزيرة بالقصور الملكية، بتصميم مصطفى باشا فهمي. وعُثر في الجزيرة على شظايا ومراسٍ وتيجان أعمدة تشير إلى استخدام الموقع ميناءً في العصور القديمة.", quest: "عدّ فتحات الكوبري وأنت تعبره.", planPos: [2429, 308], src: PLAN_SRC, factSrc: BOOK + "، ص10-11 و72-73" },
  gate_station: { name: "باب المحطة", note: "مدخل جنوبي قرب محطة القطار القديمة", paved: true, stairs: false, shade: 1, quiet: 2, sensory: 2, rest: false, wc: true, audio: true, visual: true, min: 5, fac: ["مدخل فرعي على شارع ملك حفني (افتراضي)"], tactile: false, scene: "أنت عند الباب الجنوبي للحديقة قرب موقع محطة القطار القديمة (وصف افتراضي يُراجع ميدانيًا).", tech: "سمّي الباب على محطة القطار، وهي من إضافات عهد فاروق بتصميم مصطفى باشا فهمي.", story: "من إضافات عهد الملك فاروق محطتا الشرطة والقطار، بتصميم مصطفى باشا فهمي، وبقي اسم المحطة على هذا الباب.", quest: "ابحث عن أثر خط القطار القديم قرب الباب.", planPos: [2177, 1390], src: PLAN_SRC, factSrc: BOOK + "، ص72-73" },
  gate_maamoura: { name: "باب المعمورة", note: "المدخل الشرقي نحو المعمورة", paved: true, stairs: false, shade: 1, quiet: 2, sensory: 2, rest: false, wc: true, audio: true, visual: true, min: 5, fac: ["مدخل فرعي شرقي (افتراضي)"], tactile: false, scene: "أنت عند الباب الشرقي للحديقة المؤدي نحو منطقة المعمورة (وصف افتراضي يُراجع ميدانيًا).", tech: "المدخل الشرقي يربط الحديقة بحي المعمورة المجاور.", story: "باب المعمورة هو المدخل الشرقي للحديقة، ويظهر على مخطط الموقع العام.", quest: "قارن بين حركة الزوار عند هذا الباب والبوابة الرئيسية.", planPos: [2742, 1230], src: PLAN_SRC, factSrc: PLAN_SRC }
};
const SERVICES = [
  { name: "دورة مياه (جزيرة الشاي)", kind: "wc", planPos: [2415, 350], src: PLAN_SRC },
  { name: "دورة مياه (شاطئ نفرتاري)", kind: "wc", planPos: [1772, 578], src: PLAN_SRC },
  { name: "دورة مياه (قرب برج الساعة)", kind: "wc", planPos: [1971, 1087], src: PLAN_SRC },
  { name: "دورة مياه (قرب السلاملك)", kind: "wc", planPos: [2409, 1161], src: PLAN_SRC },
  { name: "دورة مياه (قرب المشتل)", kind: "wc", planPos: [2602, 1300], src: PLAN_SRC },
  { name: "دورة مياه (قرب باب المحطة)", kind: "wc", planPos: [2662, 1401], src: PLAN_SRC },
  { name: "عيادة الإسعافات الأولية", kind: "aid", planPos: [1515, 1028], src: PLAN_SRC },
  { name: "انتظار سيارات (جزيرة الشاي)", kind: "parking", planPos: [2436, 277], src: PLAN_SRC },
  { name: "انتظار سيارات (شاطئ نفرتاري)", kind: "parking", planPos: [1685, 658], src: PLAN_SRC },
  { name: "انتظار سيارات (قرب كليوباترا)", kind: "parking", planPos: [1755, 592], src: PLAN_SRC },
  { name: "انتظار سيارات (قرب سبكترا)", kind: "parking", planPos: [1560, 848], src: PLAN_SRC },
  { name: "انتظار سيارات (شاطئ عايدة)", kind: "parking", planPos: [1418, 1182], src: PLAN_SRC }
];
const KIND_LABEL = { wc: "أقرب دورة مياه", aid: "أقرب إسعافات أولية", parking: "أقرب انتظار سيارات" };
const M_PER_PX = 0.93;
const PATH_FACTOR = 1.2;
const leg = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * M_PER_PX * PATH_FACTOR / 10) * 10;
const ROUTES = [
  { id: "A", name: "مسار (أ): القصور الملكية", stops: ["gate_main", "water_tank", "royal_guest", "clock", "salamlek", "greenhouse"] },
  { id: "B", name: "مسار (ب): البحر والفنار وجزيرة الشاي", stops: ["gate_main", "sadat", "haramlek", "palestine", "lighthouse", "tea"] },
  { id: "C", name: "مسار (ج): المسار القصير", stops: ["gate_main", "windmill", "clock", "salamlek"] },
  { id: "D", name: "مسار (د): الجولة الكاملة", stops: ["gate_main", "windmill", "water_tank", "royal_guest", "clock", "salamlek", "greenhouse", "palestine", "haramlek", "sadat", "lighthouse", "tea"] },
  { id: "E", name: "مسار (هـ): من باب المعمورة", stops: ["gate_maamoura", "greenhouse", "salamlek", "clock", "haramlek", "tea"] },
  { id: "F", name: "مسار (و): من باب المحطة", stops: ["gate_station", "water_tank", "royal_guest", "clock", "haramlek"] },
  /* مسار بدون سلالم خالص: كل محطاته ممرات ممهدة وبدون سلالم، للزوار الذين
     لا يستطيعون استخدام السلالم (كرسي متحرك أو غير ذلك). */
  { id: "G", name: "مسار (ز): مسار بدون سلالم", stops: ["gate_main", "water_tank", "royal_guest", "clock", "greenhouse"] },
  /* مسار بدون سلالم من الباب الجنوبي: لنفس الغرض، ويفيد من لا يتحمل مدخل
     البوابة الرئيسية المزدحم (حساسية حسية مع حركة محدودة). */
  { id: "H", name: "مسار (ح): مسار بدون سلالم من باب المحطة", fallback: true, stops: ["gate_station", "water_tank", "royal_guest", "clock", "greenhouse"] }
];
let ROUTE_AGG = [];
function rebuild() {
  ROUTE_AGG = ROUTES.map((r) => {
    const list = r.stops.map((k) => STOPS[k]);
    const n = list.length;
    let dist = 0;
    for (let i = 1; i < n; i++) dist += leg(list[i - 1].planPos, list[i].planPos);
    const walkMin = Math.round(dist / 55);
    const min = list.reduce((a, s) => a + s.min, 0) + walkMin;
    return {
      id: r.id,
      name: r.name,
      fallback: !!r.fallback,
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
      dist,
      min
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
/* القرار يمر على طبقة الموديل (model.js): القواعد v0 أو شجرة مدرَّبة.
   القواعد ما زالت هنا كمرجع معلن، والموديل هو اللي ينفّذها. */
function buildCtx(base) {
  const cls = classify(base);
  return {
    needs: new Set(cls.needs),
    duration: base.duration,
    prefs: base.prefs,
    overrides: base.overrides,
    age: base.age,
    bg: base.bg,
    signals: base.signals,
    clearer: cls.clearer,
    detailed: cls.detailed,
    model: cls.model,
    modelAdded: cls.added
  };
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
  if (c.needs.has("vision")) l.push({ label: "تنبيه عوائق", text: next ? next.stairs ? "تحذير: المحطة التالية فيها سلالم (افتراضي)." : next.paved ? "الطريق للمحطة التالية ممهد وبدون عوائق معروفة (افتراضي)." : "تنبيه: الطريق للمحطة التالية غير ممهد بالكامل (افتراضي)." : "هذه آخر محطة. المسار ينتهي هنا." });
  if (c.needs.has("sensory") && next) l.push({ label: "تنبيه قبل المحطة التالية", text: next.quiet <= 2 || next.sensory >= 2 ? `المحطة التالية (${next.name}) أكثر حركة وصوتًا من هذه (افتراضي). يمكنك الاستعداد أو أخذ استراحة هنا.` : `المحطة التالية (${next.name}) هادئة مثل هذه (افتراضي).` });
  if (c.needs.has("hearing")) l.push({ label: "تعليق نصي مكتوب", text: stop.story });
  if (c.needs.has("cognitive") || c.clearer) l.push({ label: "خطوة مبسطة", text: `${stop.note}. بعد الانتهاء تابع إلى المحطة التالية في القائمة.` });
  if (c.age === "child") l.push({ label: "سؤال تأمل", text: stop.quest });
  if (c.bg === "eng") l.push({ label: "ملاحظة معمارية", text: stop.tech });
  else if (c.bg === "family") l.push({ label: "حكاية للأطفال", text: stop.quest });
  else l.push({ label: "عن المكان", text: stop.story });
  if (c.detailed && c.bg !== "eng") l.push({ label: "للتعمق", text: stop.tech });
  if (c.detailed && c.bg === "eng") l.push({ label: "للتعمق", text: stop.story });
  if (c.needs.has("mobility") || c.needs.has("vision") || c.needs.has("fatigue")) l.push({ label: "تسهيلات الحركة على المحطة", text: stop.fac.join("، ") });
  l.push({ label: "مصدر المعلومة", text: stop.factSrc });
  return l;
}
const ARABIC_NUMBERS = ["١.", "٢.", "٣.", "٤.", "٥.", "٦.", "٧.", "٨.", "٩.", "١٠.", "١١.", "١٢."];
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
  if (c.needs.has("mobility")) r.push("المسار كله ممرات ممهدة بدون سلالم (افتراضي).");
  if (c.needs.has("sensory") || c.prefs.quiet || c.overrides.quiet) r.push("مؤثرات حسية منخفضة وابتعاد عن مناطق الازدحام (افتراضي).");
  if (c.prefs.shade || c.overrides.shade) r.push("ظل على معظم خطوات المسار (افتراضي).");
  if (c.prefs.wc) r.push(route.wc ? "توجد دورات مياه قرب محطات المسار (حسب مخطط الموقع)." : "لا توجد دورة مياه قريبة من محطات المسار (حسب مخطط الموقع).");
  if (c.needs.has("fatigue") || c.overrides.rest) r.push(restPhrase(route.rest));
  if (c.needs.has("vision")) r.push(audioPhrase(route.audio), `أحزمة تنبيه لمسية في ${route.tactile} من ${route.list.length} محطات (افتراضي).`);
  if (c.age === "senior") r.push("إيقاع أهدأ يناسب الفئة العمرية ٦٠ فأكثر.");
  if (c.age === "child") r.push("محطات أطول مسافة نسبيًا لأن الأطفال يحتاجون حركة.");
  if (c.bg === "eng") r.push("محتوى معماري تقني في كل محطة يناسب الخلفية الهندسية.");
  if (c.needs.has("hearing")) r.push("إرشاد بصري مكتوب في معظم المحطات.");
  r.push(`مدة المسار نحو ${route.min} دقيقة (تقديري) من أصل ${c.duration} دقيقة متاحة.`);
  return r;
}
function compute(c) {
  const allowed = [];
  const excluded = [];
  const consider = (route) => {
    const e = evaluate(route, c);
    if (e.ok) allowed.push({ route, score: e.score });
    else excluded.push({ route, why: e.why });
  };
  /* المسارات الاحتياطية (fallback) تُستخدم فقط لما مفيش أي مسار عادي مناسب،
     فإضافتها ما بتغيّرش اختيار أي زائر عنده مسار. */
  ROUTE_AGG.filter((r) => !r.fallback).forEach(consider);
  if (!allowed.length) ROUTE_AGG.filter((r) => r.fallback).forEach(consider);
  allowed.sort((a, b) => b.score - a.score);
  return {
    best: allowed.length ? allowed[0].route : null,
    alternatives: allowed.slice(1).map((x) => x.route),
    excluded
  };
}
function tagsFor(stop, c) {
  const t = [];
  if (stop.paved) t.push("ممر ممهد (افتراضي)");
  if (!stop.stairs) t.push("بدون سلالم (افتراضي)");
  if (stop.shade >= 2) t.push("ظل (افتراضي)");
  if (stop.quiet >= 3) t.push("هادئ (افتراضي)");
  if (stop.rest) t.push("نقطة راحة (افتراضي)");
  if (stop.wc) t.push("دورة مياه قريبة (من المخطط)");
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
  ROUTE_AGG,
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
