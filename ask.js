/* ============================================================
   الأسئلة والأجوبة — بحث محلي على محتوى التطبيق نفسه
   مفيش سيرفر ومفيش خدمة خارجية ومفيش مفتاح: البحث بيتم على بيانات
   المحطات والخدمات والمسارات المحفوظة جوه التطبيق، والإجابة دايمًا
   من المحتوى. لو المعلومة مش موجودة، بيقول كده ومش بيخترع.
   ============================================================ */

/* ---------- تطبيع العربي ---------- */
const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function norm(s) {
  return String(s == null ? '' : s)
    .replace(TASHKEEL, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* "ال" التعريف بتتشال من أول الكلمة عشان «الحمام» و«حمام» يتقابلوا */
const stripAl = (t) => (t.length > 3 && t.startsWith('ال') ? t.slice(2) : t);
const canon = (s) => norm(s).split(' ').filter(Boolean).map(stripAl).join(' ');
const pad = (s) => ' ' + s + ' ';
/* «لكرسي» و«كرسي»، و«الحمام» و«حمام» لازم يتقابلوا: حرف جر أو تعريف ملزوق
   في أول الكلمة بيتجاهل وقت المقارنة. */
const wordMatch = (tok, w) => tok === w || (tok.endsWith(w) && tok.length - w.length <= 2);
const hasPhrase = (q, p) => {
  const words = canon(p).split(' ').filter(Boolean);
  const toks = q.split(' ');
  return words.every((w) => toks.some((t) => wordMatch(t, w)));
};

const STOP = new Set(
  ('في فين ايه هو هي من علي عن هل فيه فيها بي ب ال و يا ازاي كام هنا ده دي اللي ممكن لو سمحت ' +
    'عايز عايزه محتاج محتاجه اريد قولي قولى انت انا كيف اين ماذا لماذا متى ما لا مع الي او ثم قد ' +
    'كان يكون بتاع بتاعه حاجه كده كذلك برضو برضه طب طيب يعني كمان تاني بقى بعد قبل عند لما لكن غير كدا كذا'
  ).split(/\s+/).map((t) => stripAl(norm(t)))
);

function tokensOf(q) {
  return q.split(' ').filter((t) => t && t.length > 1 && !STOP.has(t));
}

/* ---------- مفاهيم الأسئلة (فصحى ومصري) ---------- */
const CONCEPTS = [
  ['wc', ['حمام', 'تواليت', 'توالت', 'دورة مياه', 'دورات مياه', 'بيت الراحة', 'wc', 'toilet']],
  ['aid', ['اسعاف', 'اسعافات', 'اسعافات اولية', 'عيادة', 'دكتور', 'طبيب', 'مستشفي', 'first aid']],
  ['parking', ['باركنج', 'باركينج', 'مواقف', 'موقف', 'انتظار سيارات', 'جراج', 'parking']],
  ['noStairs', ['بدون سلالم', 'من غير سلالم', 'مفيش سلالم', 'مسار ممهد', 'كرسي متحرك', 'عجلة متحركة', 'wheelchair']],
  ['stairs', ['سلالم', 'سلم', 'درج', 'درجات']],
  ['time', ['كام دقيقة', 'قد ايه وقت', 'وقت', 'مدة', 'دقايق', 'ساعة', 'ساعات', 'ياخد']],
  ['route', ['مسار', 'مسارات', 'طريق', 'جولة', 'خط سير']],
  ['shortest', ['اقصر', 'اقرب مسار', 'مسار قصير', 'اقل وقت', 'مسار سريع']],
  ['shade', ['ظل', 'ظلال', 'مظلل', 'شمس', 'شجر']],
  ['quiet', ['هادئ', 'هادي', 'هدوء', 'زحمة', 'ازدحام', 'دوشة', 'ضوضاء', 'صوت عالي']],
  ['rest', ['راحة', 'استراحة', 'نقاط راحة', 'اقعد', 'بنش', 'مكان للراحة']],
  ['audio', ['ارشاد صوتي', 'قراءة صوتية', 'اسمع', 'صوت', 'وصف صوتي']],
  ['tactile', ['احزمة لمسية', 'لمسي', 'برايل', 'لمس']],
  ['paved', ['ممهد', 'ممر ممهد', 'رصيف']],
  ['vision', ['اعاقة بصرية', 'بصري', 'كفيف', 'مكفوف', 'مكفوفين', 'اعمي', 'ضعف النظر', 'نظر']],
  ['mobility', ['حركة محدودة', 'تنقل', 'مشي', 'عجلة', 'مقعد متحرك', 'كرسي']],
  ['hearing', ['اعاقة سمعية', 'اصم', 'سمع', 'لغة اشارة']],
  ['sensory', ['حساسية حسية', 'توحد', 'طيف التوحد', 'حسية']],
  ['access', ['اتاحة', 'متاح', 'معاق', 'معاقين', 'اعاقة', 'احتياجات خاصة', 'سهولة الوصول', 'ذوي الاحتياجات']],
  ['history', ['تاريخ', 'حكاية', 'قصة', 'مين بني', 'امتي', 'اثري', 'تراث']],
  ['stationList', ['محطات', 'المحطات', 'كل المحطات']]
];

function conceptsOf(q) {
  const set = new Set();
  CONCEPTS.forEach(([k, ps]) => {
    if (ps.some((p) => hasPhrase(q, p))) set.add(k);
  });
  return set;
}

/* ---------- أزرار الأسئلة الشائعة ---------- */
export const FAQ = [
  'فين أقرب دورة مياه؟',
  'إيه أسهل مسار لكرسي متحرك؟',
  'كام ياخد المسار وقت؟',
  'إيه حكاية برج الساعة؟',
  'فين أقرب إسعافات أولية؟'
];

/* ---------- أدوات ---------- */
const hav = (a, b) => {
  const R = 6371000, r = Math.PI / 180;
  const dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const round10 = (d) => Math.max(10, Math.round(d / 10) * 10);

const HYP = 'خصائص الإتاحة (تمهيد الممرات، السلالم، الظل، الهدوء، الأحزمة اللمسية) افتراضية لحين الرصد الميداني.';

const stationTags = (st) => {
  const t = [];
  if (st.paved) t.push('ممر ممهد');
  if (!st.stairs) t.push('بدون سلالم');
  if (st.shade >= 2) t.push('ظل');
  if (st.quiet >= 3) t.push('هادئ');
  if (st.rest) t.push('نقطة راحة');
  if (st.wc) t.push('دورة مياه قريبة');
  if (st.audio) t.push('إرشاد صوتي');
  if (st.tactile) t.push('أحزمة لمسية');
  return t;
};

/* ---------- ترتيب المحطات حسب السؤال ---------- */
function scoreStation(st, tokens, q) {
  const nName = canon(st.name);
  const nameToks = nName.split(' ');
  /* المقارنة كلمة بكلمة، مش بحث نصي: «اكل» جوّه «اكليكتيك» مش مطابقة. */
  const bodyToks = norm(
    [st.note, st.story, st.tech, st.scene, st.quest, (st.fac || []).join(' '), stationTags(st).join(' ')].join(' ')
  ).split(' ');
  const hit = (toks, t) => toks.some((x) => wordMatch(t, x) || wordMatch(x, t));
  let s = 0;
  if (nName && pad(q).includes(pad(nName))) s += 14;
  tokens.forEach((t) => {
    if (t.length < 3) return;
    if (hit(nameToks, t)) s += 6;
    else if (hit(bodyToks, t)) s += 1.5;
  });
  return s;
}

function rankStations(stops, tokens, q) {
  return Object.values(stops)
    .map((st) => ({ st, score: scoreStation(st, tokens, q) }))
    .sort((a, b) => b.score - a.score);
}

/* ---------- أنواع الإجابات ---------- */
function stationAnswer(st, C) {
  const lines = [{ label: 'المحطة', text: `${st.note} • ${st.min} دقيقة عندها (تقديري).` }];
  lines.push({ label: 'الحكاية', text: st.story });
  if (C.has('mobility') || C.has('noStairs') || C.has('stairs') || C.has('vision') || C.has('access')) {
    lines.push({
      label: 'الوصول',
      text: (st.stairs ? 'فيه سلالم عند المحطة. ' : 'من غير سلالم. ') +
        (st.fac && st.fac.length ? st.fac.join('، ') + '.' : '')
    });
  }
  lines.push({ label: 'الإتاحة', text: stationTags(st).join('، ') + ' (افتراضية).' });
  return { ok: true, title: st.name, lines, stations: [st.name], source: st.factSrc || '' };
}

function serviceAnswer(kind, data) {
  const label = { wc: 'دورة مياه', aid: 'إسعافات أولية', parking: 'انتظار سيارات' }[kind];
  const labelPlural = { wc: 'دورات المياه', aid: 'الإسعافات الأولية', parking: 'انتظار السيارات' }[kind];
  const list = data.services.filter((s) => s.kind === kind);
  if (!list.length) {
    return {
      ok: false,
      title: 'مفيش بيانات',
      lines: [{ text: `التطبيق مفيش فيه ${label} مسجّلة في مخطط الموقع.` }],
      stations: [],
      source: ''
    };
  }
  const a = data.anchor;
  if (a) {
    const sorted = list.map((s) => ({ s, d: hav(a, s) })).sort((x, y) => x.d - y.d);
    const lines = [
      { label: 'أقرب واحدة', text: `${sorted[0].s.name}، على نحو ${round10(sorted[0].d)} متر من ${a.label}.` }
    ];
    const rest = sorted.slice(1, 4).map((x) => `${x.s.name} (${round10(x.d)} متر)`).join('، ');
    if (rest) lines.push({ label: 'وغيرها', text: rest + '.' });
    lines.push({ text: 'المسافات محسوبة من إحداثيات المخطط، مش مرصودة ميدانيًا.' });
    return { ok: true, title: 'أقرب ' + label, lines, stations: [], source: 'مخطط الموقع العام 2014 (ص100-101)' };
  }
  return {
    ok: true,
    title: 'أماكن ' + labelPlural,
    lines: [
      { label: 'المسجّل في التطبيق', text: list.map((s) => s.name).join('، ') + '.' },
      { text: 'مفيش موقع حالي، فمش قادر أحدد الأقرب ليك. شغّل التتبع من تبويب «الجولة» وأنا أحسبها.' }
    ],
    stations: [],
    source: 'مخطط الموقع العام 2014 (ص100-101)'
  };
}

function noStairsAnswer(data) {
  const routes = (data.routes || []).filter((r) => !r.stairs);
  if (!routes.length) {
    return {
      ok: false,
      title: 'مفيش مسار بدون سلالم',
      lines: [{ text: 'كل المسارات في التطبيق فيها محطة واحدة على الأقل بسلالم (افتراضي).' }],
      stations: [],
      source: ''
    };
  }
  const lines = [
    { text: `أيوه، فيه ${routes.length === 2 ? 'مسارين' : routes.length + ' مسارات'} كلها ممرات ممهدة ومن غير سلالم:` }
  ];
  routes.forEach((r) => lines.push({ text: `${r.name}: ${r.list.length} محطات، نحو ${r.min} دقيقة (تقديري).` }));
  const best = data.best;
  if (best && best.stairs) {
    lines.push({ text: 'المسار المقترح لك دلوقتي فيه سلالم. حدّد «حركة محدودة أو كرسي متحرك» في تبويب الزيارة، والتطبيق يختار لك مسار من غير سلالم.' });
  }
  lines.push({ text: HYP });
  return { ok: true, title: 'مسارات من غير سلالم', lines, stations: routes[0].list.slice(0, 4).map((s) => s.name), source: '' };
}

function routeAnswer(data, C) {
  const best = data.best;
  const lines = [];
  if (best) {
    lines.push({
      label: 'المسار المقترح لك',
      text: `${best.name}، نحو ${best.min} دقيقة (تقديري) و${best.dist} متر، وفيه ${best.rest} نقاط راحة.`
    });
  }
  if (C.has('time') && data.duration) {
    lines.push({ text: `الوقت المتاح في ملفك ${data.duration} دقيقة.` });
  }
  if (!C.has('time')) {
    const all = (data.routes || []).filter((r) => !r.fallback);
    if (all.length) {
      lines.push({ label: 'كل المسارات', text: all.map((r) => `${r.name} (${r.min} دقيقة)`).join(' • ') });
    }
  }
  return { ok: true, title: C.has('time') ? 'وقت المسار' : 'المسارات', lines, stations: [], source: '' };
}

function stationsAnswer(data) {
  const best = data.best;
  if (!best) return noneAnswer('المحطات', data);
  return {
    ok: true,
    title: 'محطات المسار المقترح',
    lines: [
      { text: `${best.name} فيه ${best.list.length} محطات، نحو ${best.min} دقيقة (تقديري).` },
      { text: 'دوس على اسم المحطة تشوف تفاصيلها.' }
    ],
    stations: best.list.map((s) => s.name),
    source: ''
  };
}

const ATTRS = [
  { key: 'shade', label: 'ظل', test: (st) => st.shade >= 2 },
  { key: 'quiet', label: 'هدوء', test: (st) => st.quiet >= 3 },
  { key: 'rest', label: 'نقطة راحة', test: (st) => st.rest },
  { key: 'audio', label: 'إرشاد صوتي', test: (st) => st.audio },
  { key: 'tactile', label: 'أحزمة لمسية', test: (st) => st.tactile },
  { key: 'paved', label: 'ممر ممهد', test: (st) => st.paved },
  { key: 'stairs', label: 'سلالم', test: (st) => st.stairs }
];

function attrAnswer(attr, data) {
  const all = Object.values(data.stops);
  const hits = all.filter(attr.test);
  if (!hits.length) {
    return {
      ok: false,
      title: 'مفيش محطة بالخاصية دي',
      lines: [{ text: `مفيش محطات مسجّلة فيها ${attr.label} في التطبيق.` }],
      stations: [],
      source: ''
    };
  }
  if (hits.length === all.length) {
    return {
      ok: true,
      title: `كل المحطات فيها ${attr.label}`,
      lines: [{ text: `كل المحطات (${all.length}) في التطبيق مسجّلة فيها ${attr.label}.` }, { text: HYP }],
      stations: [],
      source: ''
    };
  }
  return {
    ok: true,
    title: `${hits.length} محطات فيها ${attr.label}`,
    lines: [{ text: 'دوس على اسم المحطة تشوف تفاصيلها.' }, { text: HYP }],
    stations: hits.map((s) => s.name),
    source: ''
  };
}

function accessAnswer() {
  return {
    ok: true,
    title: 'الإتاحة في التطبيق',
    lines: [
      { text: 'مفيش في التطبيق بيانات ميدانية عن إتاحة الحديقة لذوي الإعاقة؛ المصادر المتاحة (مخطط 2014 وتقرير 2024) مفيهاش أي بيانات إتاحة.' },
      { text: HYP },
      { label: 'اللي التطبيق بيعمله دلوقتي', text: 'وصف المشهد لكل محطة للمكفوفين، مسارات بدون سلالم، إرشاد بصري مكتوب، وشرح صوتي بصوت الجهاز.' }
    ],
    stations: [],
    source: ''
  };
}

function suggest(data) {
  const anchorName = data.anchor && data.anchor.label;
  if (anchorName) {
    const st = Object.values(data.stops).find((s) => s.name === anchorName);
    if (st) return st.name;
  }
  if (data.best && data.best.list.length) return data.best.list[0].name;
  return Object.values(data.stops)[0].name;
}

function noneAnswer(raw, data) {
  const s = suggest(data);
  return {
    ok: false,
    title: 'مفيش إجابة في التطبيق',
    lines: [
      { text: `مفيش في التطبيق معلومة عن «${String(raw).trim()}». والتطبيق مبيخترعش معلومات مش موجودة فيه.` },
      { text: 'جرّب تسأل عن محطة بالاسم، أو عن دورة مياه، أو مسار بدون سلالم، أو وقت المسار.' }
    ],
    stations: s ? [s] : [],
    source: ''
  };
}

/* ---------- الدالة الرئيسية ---------- */
export function answerQuestion(raw, data) {
  const q = canon(raw);
  if (!q) {
    return {
      ok: false,
      title: 'اكتب سؤالك',
      lines: [{ text: 'اكتب سؤالًا قصيرًا، مثال: فين أقرب دورة مياه؟' }],
      stations: [],
      source: ''
    };
  }
  const C = conceptsOf(q);
  const tokens = tokensOf(q);
  const ranked = rankStations(data.stops, tokens, q);
  const top = ranked[0];

  /* ١) خدمات: كلامها واضح ومش بيتلخبط مع اسم محطة */
  if (C.has('wc')) return serviceAnswer('wc', data);
  if (C.has('aid')) return serviceAnswer('aid', data);
  if (C.has('parking')) return serviceAnswer('parking', data);

  /* ٢) محطة اتسمّت بالاسم */
  if (top && top.score >= 6) return stationAnswer(top.st, C);

  /* ٣) مسارات */
  if (C.has('noStairs')) return noStairsAnswer(data);
  if (C.has('shortest') || C.has('time') || C.has('route')) return routeAnswer(data, C);

  /* ٤) خصائص المحطات */
  const attr = ATTRS.find((a) => C.has(a.key));
  if (attr) return attrAnswer(attr, data);

  /* ٥) سؤال عام عن الإتاحة */
  if (C.has('access') || C.has('vision') || C.has('mobility') || C.has('hearing') || C.has('sensory')) {
    return accessAnswer();
  }

  /* ٦) سؤال عن المحطات نفسها */
  if (C.has('stationList')) return stationsAnswer(data);

  /* ٧) مطابقة ضعيفة */
  if (top && top.score >= 4) return stationAnswer(top.st, C);

  return noneAnswer(raw, data);
}
