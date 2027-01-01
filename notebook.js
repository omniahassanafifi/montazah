/* ============================================================
   دفتر الزائر — حفظ الملاحظات على الجهاز
   الملاحظات تتخزن في localStorage، فبتفضل موجودة بعد إغلاق التطبيق.
   كل ملاحظة مربوطة بمحطة من محطات التطبيق.
   ============================================================ */

/* كل زيارة (زائر) لها دفتر لوحده: المفتاح بيتغيّر مع رقم الجلسة،
   فملاحظات زائر ما بتظهرش عند اللي بعده. */
const BASE = 'montazah.notes.v1';
let SCOPE = 'none';

export function setNotesScope(id) {
  SCOPE = id ? String(id) : 'none';
}

const KEY = () => BASE + ':' + SCOPE;

export function loadNotes() {
  if (SCOPE === 'none') return [];
  try {
    const raw = localStorage.getItem(KEY());
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((n) => n && n.text) : [];
  } catch {
    return [];
  }
}

export function saveNotes(list) {
  if (SCOPE === 'none') return false;
  try {
    localStorage.setItem(KEY(), JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

const uid = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const arNum = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

export function addNote(list, { st, name, text }) {
  const t = new Date().toISOString();
  const note = { id: uid(), st, name, text: String(text).trim(), t, u: t };
  const next = [note, ...list];
  saveNotes(next);
  return next;
}

export function updateNote(list, id, text) {
  const next = list.map((n) =>
    n.id === id ? { ...n, text: String(text).trim(), u: new Date().toISOString() } : n
  );
  saveNotes(next);
  return next;
}

export function deleteNote(list, id) {
  const next = list.filter((n) => n.id !== id);
  saveNotes(next);
  return next;
}

export function sortNotes(list) {
  return [...list].sort((a, b) => String(b.u || b.t).localeCompare(String(a.u || a.t)));
}

function when(iso) {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function noteDate(iso) {
  return when(iso);
}

/* نص جاهز للنسخ أو الإرسال */
export function exportText(list) {
  if (!list.length) return '';
  const head = 'ملاحظاتي في حديقة المنتزه';
  const d = (() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    } catch {
      return '';
    }
  })();
  const body = sortNotes(list).map((n, i) => {
    const lines = [`${arNum(i + 1)}) ${n.name || 'محطة غير محددة'}`, n.text];
    const w = when(n.u || n.t);
    if (w) lines.push('(' + w + ')');
    return lines.join('\n');
  });
  return [head, d, '', body.join('\n\n')].filter((x) => x !== undefined).join('\n').trim();
}
