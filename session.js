/* ============================================================
   جلسات الزيارة — كل زائر في جلسة منفصلة على نفس الجهاز
   ------------------------------------------------------------
   الزيارة الشغالة تتخزن لوحدها، والزيارات المنتهية في قايمة.
   كل جلسة فيها: ملف الزائر، التصنيف، المسار، المحطات وأوقاتها،
   ملاحظات الدفتر، وإجابة الاستبيان.
   والتصدير ملف CSV بترميز UTF-8 مع BOM، بيفتح في إكسل وعربي سليم.
   ============================================================ */

const SKEY = 'montazah.sessions.v1';       /* الزيارات المنتهية */
const AKEY = 'montazah.session.active.v1'; /* الزيارة الشغالة دلوقتي */

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSessions() {
  const list = readJSON(SKEY, []);
  return Array.isArray(list) ? list.filter((s) => s && s.id) : [];
}

export function saveSessions(list) {
  writeJSON(SKEY, list);
  return list;
}

export function loadActive() {
  const s = readJSON(AKEY, null);
  return s && s.id ? s : null;
}

export function saveActive(session) {
  if (session) writeJSON(AKEY, session);
}

export function clearActive() {
  try {
    localStorage.removeItem(AKEY);
  } catch {}
}

/* رقم الزائر المقترح: آخر رقم + ١ */
export function nextNumber(sessions, active) {
  let max = 0;
  [...(sessions || []), ...(active ? [active] : [])].forEach((s) => {
    const n = Number(s && s.num);
    if (Number.isFinite(n) && n > max) max = n;
  });
  return max + 1;
}

const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function newSession(num) {
  return {
    id: uid(),
    num: Number(num) > 0 ? Number(num) : 1,
    start: Date.now(),
    end: null,
    profile: null,
    category: '',
    added: [],
    route: '',
    visits: [],
    notes: [],
    survey: 'none',
    wizStep: 0,
    opens: [],        /* المحطات اللي فتح تفاصيلها، بالترتيب */
    audio: [],        /* مرات سماع الصوت */
    backtracks: 0,    /* مرات الرجوع لورا */
    maxIdx: null,     /* أبعد محطة وصلها في ترتيب المسار */
    answers: { q1: '', q2: '', q3: '' },
    adapt: { fast: false, skip: false, wander: false, linger: false, note: '' },
    adaptEver: {},
    behaviour: null
  };
}

/* ---------- سجل المحطات ---------- */
/* تسجيل وصول لمحطة. لو آخر محطة مفتوحة، تتقفل بوقت الوصول الجديد. */
export function markVisit(session, name, at) {
  if (!session || !name) return false;
  const t = at || Date.now();
  if (!Array.isArray(session.visits)) session.visits = [];
  const visits = session.visits;
  const last = visits[visits.length - 1];
  if (last && !last.t1 && last.name === name) return false;
  if (last && !last.t1) last.t1 = t;
  visits.push({ name, t0: t, t1: null });
  return true;
}

/* الخروج من محطة (بالتتبع الحقيقي) */
export function leaveVisit(session, name, at) {
  if (!session) return;
  const visits = session.visits || [];
  const last = visits[visits.length - 1];
  if (last && !last.t1 && (!name || last.name === name)) last.t1 = at || Date.now();
}

export function lastVisit(session) {
  const visits = (session && session.visits) || [];
  return visits.length ? visits[visits.length - 1] : null;
}

/* تراجع عن آخر تسجيل */
export function undoVisit(session) {
  if (!session || !Array.isArray(session.visits) || !session.visits.length) return false;
  session.visits.pop();
  const last = session.visits[session.visits.length - 1];
  if (last) last.t1 = null;
  return true;
}

/* دقائق كل محطة: من الوصول لحد المحطة اللي بعدها (أو لحد الآن) */
export function stationMinutes(session, now) {
  const visits = (session && session.visits) || [];
  const t = now || Date.now();
  return visits.map((v, i) => {
    const end = v.t1 || (visits[i + 1] ? visits[i + 1].t0 : t);
    return { name: v.name, t0: v.t0, t1: end, sec: Math.max(0, Math.round((end - v.t0) / 1000)) };
  });
}

/* ---------- تنسيق ---------- */
const pad = (n) => String(n).padStart(2, '0');

export function clock(ts) {
  const d = new Date(ts);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
}

export function dayStamp(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export function arDigits(s) {
  return String(s).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
}

export function mins(sec) {
  return (Math.round((sec / 60) * 10) / 10).toFixed(1);
}

/* ---------- CSV لإكسل ---------- */
function cell(v) {
  const s = v == null ? '' : String(v);
  return '"' + s.replace(/"/g, '""') + '"';
}

/* BOM + سطور CRLF + كل خانة بين علامتي تنصيص، فالعربي بيفتح سليم في إكسل */
export function csvText(headers, rows) {
  const lines = [headers.map(cell).join(',')];
  rows.forEach((r) => lines.push(r.map(cell).join(',')));
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

export function downloadText(text, filename) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 2000);
}
