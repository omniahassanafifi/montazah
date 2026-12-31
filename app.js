import * as L from './logic.js';
import { modelStatus, classify, classifyRules } from './model.js';
import { stationArt, serviceIcon, tabIcon, heroBand, compass, uiIcon, PAL } from './art.js';
import { loadNotes, addNote, updateNote, deleteNote, sortNotes, noteDate, exportText } from './notebook.js';
import { answerQuestion, FAQ } from './ask.js';
/* ============================================================
   ⚙️ رابط بوت الذكاء الاصطناعي — المكان الوحيد اللي بتتغير فيه
   ------------------------------------------------------------
   بعد ما تعملي الـCloudflare Worker، خدي رابطه (شكله زي:
   https://montazah-bot.omnia.workers.dev) وحطيه هنا بين علامتي التنصيص.
   لو سبتيها فاضية: التطبيق هيشتغل بالبحث المحلي زي v7 بالظبط.
   ============================================================ */
const BOT_URL = 'https://montazah-bot.omnia-hassan-afifi.workers.dev';

const {STOPS,SERVICES,ROUTES,KIND_LABEL,NEEDS,NEED_LABEL,EMOJI,AGES,BGS,AGE_LABEL,BG_LABEL,buildCtx,analyzeSignals,assistLines,reasonsFor,compute,tagsFor,minText,restShort,ARABIC_NUMBERS,SCENARIOS,scenarioContext,NOOV,rebuild}=L;

/* ---------- storage (works in an installed app / normal browser) ---------- */
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

/* ---------- geo ----------
   Stop/service positions come from the 2014 site plan (Awad, pp.100-101), in plan pixels.
   Provisional lat/lng are derived by an affine fit to 5 external reference points
   (geocoded Haramlek, Tea Island, Palestine Hotel; OSM Palm Inn resort and Elre'asaa mosque).
   The plan is schematic and NOT to scale: fit RMSE is ~56 m, local error can exceed 100 m.
   These coordinates are placeholders for the demo until the field audit replaces them. */
const AFF={ax:1.093152e-05,bx:29.994894,cy:-7.475002e-06,dy:31.294088};
const planToLL=([x,y])=>({lat:AFF.cy*y+AFF.dy,lng:AFF.ax*x+AFF.bx});
const llToPlan=({lat,lng})=>[(lng-AFF.bx)/AFF.ax,(lat-AFF.dy)/AFF.cy];
const hav=(a,b)=>{const R=6371000,r=Math.PI/180,dLa=(b.lat-a.lat)*r,dLo=(b.lng-a.lng)*r;const h=Math.sin(dLa/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
const DEF_STOPS=JSON.parse(JSON.stringify(STOPS));
const DEF_SERV=JSON.parse(JSON.stringify(SERVICES));
const FIELDS=['name','note','scene','tech','story','quest'];
const FLAGS=['paved','stairs','rest','wc','audio','tactile'];
let edits=store.get('montazah.edits.v2',{stops:{},services:null});
function applyEdits(){
  Object.keys(STOPS).forEach(k=>{
    const d=DEF_STOPS[k],e=edits.stops[k]||{};
    Object.assign(STOPS[k],d);STOPS[k].key=k;
    const ll=planToLL(d.planPos);
    STOPS[k].lat=e.lat??ll.lat;STOPS[k].lng=e.lng??ll.lng;STOPS[k].radius=e.radius??60;STOPS[k].surveyed=!!e.surveyed;
    FIELDS.forEach(f=>{if(e[f]!=null)STOPS[k][f]=e[f]});
    FLAGS.forEach(f=>{if(e[f]!=null)STOPS[k][f]=e[f]});
    if(e.fac!=null)STOPS[k].fac=e.fac;
  });
  SERVICES.length=0;
  const src=edits.services||DEF_SERV.map(s=>({name:s.name,kind:s.kind,planPos:s.planPos,src:s.src,...planToLL(s.planPos),surveyed:false}));
  src.forEach(s=>SERVICES.push(s));
  rebuild();
}
applyEdits();
const saveEdits=()=>{store.set('montazah.edits.v2',edits);applyEdits()};
const surveyedCount=()=>Object.values(STOPS).filter(s=>s.surveyed).length;

/* ---------- state ---------- */
const defProfile={needs:['vision'],duration:120,age:'senior',bg:'heritage',prefs:{shade:true,quiet:false,wc:true,companion:true},signals:{speed:'بطيئة',stops:3,backtracks:1,dwell:'طويلة'},overrides:{...NOOV},feedback:'none'};
let P=store.get('montazah.profile.v1',defProfile);
const saveP=()=>store.set('montazah.profile.v1',P);
(function(){try{const q=new URLSearchParams(location.search);if(q.get('edit')==='omnia'){store.set('montazah.admin',true);history.replaceState(null,'',location.pathname+'#edit')}}catch(e){}})();
const isAdmin=()=>store.get('montazah.admin',false)===true;
let tab=location.hash.slice(1)||'visit';
if(tab==='edit'&&!isAdmin())tab='visit';
let openStop=null,scKey=null,speak=store.get('montazah.speak',true);
const live={on:false,pos:null,acc:null,msg:'',arrived:[],current:null,log:[],watch:null,sim:false,simStep:-1,near:null,samples:[],inside:null};

/* ---------- الدفتر والأسئلة ---------- */
let notes=loadNotes();
let noteSt=store.get('montazah.noteSt',null);
let noteDraft='';
let noteEdit=null;
let noteMsg='';
let askDraft='';
let askRes=null;
let askAI=null;   /* رد البوت */
let askBusy=false; /* البوت بيفكر */
let askNote='';    /* ملاحظة تحت السؤال (مثلاً: رجعنا للبحث المحلي) */
let askSeq=0;      /* عشان رد قديم ميتكتبش فوق سؤال جديد */
const byName=(n)=>Object.values(STOPS).find((s)=>s.name===n);
const keyOf=(n)=>Object.keys(STOPS).find((k)=>STOPS[k].name===n)||'';

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function ctx(){
  const needs=P.feedback==='tiring'&&!P.needs.includes('fatigue')?[...P.needs,'fatigue']:P.needs;
  const prefs=P.feedback==='noisy'?{...P.prefs,quiet:true}:P.prefs;
  const ov=P.feedback==='tiring'?{...P.overrides,shorter:true,rest:true}:P.overrides;
  return buildCtx({needs,duration:P.duration,prefs,overrides:ov,age:P.age,bg:P.bg,signals:P.signals});
}
const uiMode=()=>P.age==='child'?'child':(P.age==='senior'||P.needs.includes('vision')?'large':'standard');
const chip=(label,on,act)=>`<button type="button" aria-pressed="${on}" data-act="${act}">${label}</button>`;

/* ---------- speech ---------- */
function say(t){
  if(!speak||!('speechSynthesis' in window))return;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='ar-EG';speechSynthesis.speak(u)}catch{}
}

/* ---------- live GPS ---------- */
function nearestServices(pos){
  const out={};
  Object.keys(KIND_LABEL).forEach(k=>{
    const c=SERVICES.filter(s=>s.kind===k).map(s=>({s,d:Math.round(hav(pos,s))})).sort((a,b)=>a.d-b.d)[0];
    if(c)out[k]=c;
  });return out;
}
function onPosition(pos){
  live.pos=pos;
  const c=ctx(),best=compute(c).best;
  if(!best)return;
  const now=Date.now();
  live.samples.push({t:now,...pos});if(live.samples.length>40)live.samples.shift();
  if(live.samples.length>=4){
    const a=live.samples[0],b=live.samples[live.samples.length-1],dt=(b.t-a.t)/1000;
    if(dt>8){const v=hav(a,b)/dt;live.speedMs=v;P.signals.speed=v<0.8?'بطيئة':v>1.4?'سريعة':'متوسطة'}
  }
  best.list.forEach((st,i)=>{
    const d=hav(pos,st),inR=d<=st.radius;
    if(inR&&!live.arrived.includes(st.name)){
      live.arrived.push(st.name);live.current=i;
      const lines=assistLines(st,c,best.list[i+1]);
      live.log.push({stop:st.name,lines});
      if(navigator.vibrate)navigator.vibrate([200,100,200]);
      say(`وصلت إلى ${st.name}. `+lines.map(l=>l.text).join(' '));
      live.inside={name:st.name,t:now};
    }
  });
  if(live.inside){const st=Object.values(STOPS).find(s=>s.name===live.inside.name);if(st&&hav(pos,st)>st.radius*2){const sec=(now-live.inside.t)/1000;P.signals.dwell=sec>120?'طويلة':'قصيرة';live.inside=null;saveP()}}
  render();
}
function startLive(){
  if(!('geolocation' in navigator)){live.msg='هذا المتصفح لا يدعم GPS.';render();return}
  live.on=true;live.msg='جارٍ طلب إذن الموقع...';render();
  live.watch=navigator.geolocation.watchPosition(p=>{live.acc=p.coords.accuracy;live.msg=`موقع حقيقي، الدقة نحو ${Math.round(p.coords.accuracy)} متر`;onPosition({lat:p.coords.latitude,lng:p.coords.longitude})},
    e=>{live.msg=e.code===1?'تم رفض إذن الموقع. فعّله من إعدادات المتصفح أو التطبيق ثم أعد المحاولة.':'تعذّر تحديد الموقع الآن. جرّب في مكان مفتوح.';live.on=false;render()},
    {enableHighAccuracy:true,maximumAge:2000,timeout:20000});
}
function stopLive(){if(live.watch!=null)navigator.geolocation.clearWatch(live.watch);live.on=false;live.watch=null;live.msg='تم إيقاف التتبع.';render()}
function captureHere(cb){
  if(!navigator.geolocation){alert('لا يوجد GPS');return}
  navigator.geolocation.getCurrentPosition(p=>cb(p.coords),e=>alert('تعذّر الحصول على الموقع'),{enableHighAccuracy:true,timeout:20000});
}

/* ---------- views ---------- */

const SRC_NOTE = 'أسماء المحطات وتوزيعها من مخطط الموقع العام في كتاب «المنتزه: القصور والحدائق الملكية» (محمد عوض، مكتبة الإسكندرية، 2014، ص100-101)، والمخطط تخطيطي وليس بمقياس رسم. كل خصائص الإتاحة (تمهيد، سلالم، ظل، هدوء، مؤثرات حسية، أحزمة لمسية) افتراضية لحين الرصد الميداني، وإحداثيات GPS مستنتجة من المخطط ودقتها قد تتجاوز ١٠٠ متر.';
const SRC_NOTE_SHORT = 'المسار مبني على مخطط 2014 التخطيطي، وخصائص الإتاحة افتراضية لحين الرصد الميداني.';

const ARTW = (key, cls) => `<div class="artwrap${cls ? ' ' + cls : ''}">${stationArt(key)}</div>`;
const tagHtml = (t) => `<span class="tag${/افتراضي/.test(t) ? ' hyp' : ''}">${esc(t)}</span>`;

function mapSvg(route, here, opts) {
  opts = opts || {};
  const pts = route.list;
  const inRoute = new Set(pts.map((p) => p.name));
  const others = Object.values(STOPS).filter((s) => !inRoute.has(s.name));
  const xs = pts.map((p) => p.planPos[0]);
  const ys = pts.map((p) => p.planPos[1]);
  const pad = opts.compact ? 150 : 190;
  let x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad;
  let y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const minW = opts.compact ? 760 : 1080, minH = opts.compact ? 460 : 640;
  let w = Math.max(x1 - x0, minW), h = Math.max(y1 - y0, minH);
  const vb = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
  const u = w / 38;
  const visited = new Set(live.arrived);
  const shown = opts.compact ? pts : pts;
  return `<div class="mapwrap${opts.compact ? ' sm' : ''}"><svg class="map" viewBox="${vb.x.toFixed(0)} ${vb.y.toFixed(0)} ${vb.w.toFixed(0)} ${vb.h.toFixed(0)}" role="img" aria-label="خريطة تخطيطية للمسار من مخطط الموقع العام 2014">
  <defs><pattern id="dots" width="${u * 1.6}" height="${u * 1.6}" patternUnits="userSpaceOnUse"><circle cx="${u * 0.3}" cy="${u * 0.3}" r="${u * 0.1}" fill="#e2d3b4"/></pattern></defs>
  <rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="#f9f1de"/>
  <rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="url(#dots)" opacity=".6"/>
  ${others.map((s) => { const [x, y] = s.planPos; return `<circle cx="${x}" cy="${y}" r="${u * 0.4}" fill="#d8c9ab" stroke="#b9a884" stroke-width="${u * 0.1}"/>`; }).join('')}
  <polyline points="${pts.map((p) => p.planPos.join(',')).join(' ')}" fill="none" stroke="${PAL.gold}" stroke-width="${u * 0.42}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${u * 0.9} ${u * 0.6}"/>
  ${SERVICES.filter((s) => s.planPos[0] > vb.x + u * 0.8 && s.planPos[0] < vb.x + vb.w - u * 0.8 && s.planPos[1] > vb.y + u * 0.8 && s.planPos[1] < vb.y + vb.h - u * 0.8).map((s) => { const [x, y] = s.planPos; const col = s.kind === 'wc' ? PAL.green2 : s.kind === 'aid' ? PAL.terra : PAL.gold; return `<g><rect x="${x - u * 0.62}" y="${y - u * 0.62}" width="${u * 1.24}" height="${u * 1.24}" rx="${u * 0.34}" fill="${col}"/><text x="${x}" y="${y + u * 0.32}" text-anchor="middle" font-size="${u * 0.72}" fill="#fff" font-weight="700">${s.kind === 'wc' ? 'WC' : s.kind === 'aid' ? '+' : 'P'}</text></g>`; }).join('')}
  ${shown.map((p, i) => {
    const [x, y] = p.planPos;
    const done = visited.has(p.name);
    return `<g class="mk" data-act="open:${esc(p.name)}" role="button" tabindex="0" aria-label="محطة ${esc(p.name)}">
      <circle cx="${x}" cy="${y}" r="${u * 1.15}" fill="#fff" opacity=".9"/>
      <circle class="mkc" cx="${x}" cy="${y}" r="${u}" fill="${done ? PAL.green : '#fff'}" stroke="${PAL.green}" stroke-width="${u * 0.2}"/>
      <text x="${x}" y="${y + u * 0.38}" text-anchor="middle" font-size="${u * 1.05}" font-weight="700" fill="${done ? '#fff' : PAL.green}">${i + 1}</text>
    </g>`;
  }).join('')}
  ${here ? (() => { const [x, y] = llToPlan(here); return `<g><circle class="pulse" cx="${x}" cy="${y}" r="${u * 1.9}" fill="${PAL.terra}"/><circle cx="${x}" cy="${y}" r="${u * 0.7}" fill="${PAL.terra}" stroke="#fff" stroke-width="${u * 0.22}"/></g>`; })() : ''}
  <g transform="translate(${vb.x + vb.w - u * 3.4} ${vb.y + u * 3.6}) scale(${u / 26})">${compass()}</g>
  </svg></div>`;
}

const MAP_LEGEND = `<div class="maplegend"><span><i style="background:#fff;border:2px solid ${PAL.green}"></i>ترتيب المحطات</span><span><i style="background:${PAL.green}"></i>محطة على المسار</span><span><i style="background:${PAL.green2}"></i>دورة مياه</span><span><i style="background:${PAL.terra}"></i>إسعافات أولية</span><span><i style="background:${PAL.gold}"></i>انتظار سيارات</span><span><i style="background:${PAL.terra};opacity:.6"></i>موقعك</span></div>`;

function ring(pct) {
  const r = 33, C = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 84 84" aria-hidden="true"><circle class="bg" cx="42" cy="42" r="${r}"/><circle class="fg" cx="42" cy="42" r="${r}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}"/><text x="42" y="48" text-anchor="middle" font-size="17">${pct}%</text></svg>`;
}

function timeWarn(r, c) {
  if (!r || r.min <= c.duration) return '';
  return `<div class="banner warn"><b>المسار أطول من وقتك</b>المسار المقترح نحو ${r.min} دقيقة، والوقت المتاح ${c.duration} دقيقة. تقدر تمشي جزء منه، أو تختار «مسار أقصر» من «قرارك الأخير».</div>`;
}

function assistHtml(st, c, next, max) {
  const all = assistLines(st, c, next);
  const shown = max ? all.slice(0, max) : all;
  const rest = max ? all.slice(max) : [];
  const li = (a) => `<li><b>${esc(a.label)}:</b> ${esc(a.text)}</li>`;
  return `<ul>${shown.map(li).join('')}</ul>` +
    (rest.length ? `<details><summary>المزيد (${rest.length})</summary><ul>${rest.map(li).join('')}</ul></details>` : '');
}

function stationCard(st, i, c, next, showAssist) {
  const tags = tagsFor(st, c).split('، ').filter(Boolean);
  const open = openStop === st.name;
  return `<article class="stn">
    <div class="stnart">
      ${stationArt(st.key)}
      <div class="stncap">
        <h3><span class="num">${i + 1}</span>${esc(st.name)}</h3>
        <span class="meta">${esc(st.note)} • ${minText(st.min)}</span>
      </div>
    </div>
    <div class="stnbody">
      ${tags.length ? `<div class="tags">${tags.map(tagHtml).join('')}</div>` : ''}
      ${showAssist ? `<div class="chips"><button class="sm" type="button" aria-pressed="${open}" data-act="open:${esc(st.name)}">${c.age === 'child' ? uiIcon('search') + 'اكتشف' : c.needs.has('vision') ? 'صف لي المشهد' : 'ماذا أعرف عن المحطة؟'}</button><button class="sm" type="button" data-act="speak:${esc(st.name)}">${uiIcon('speaker')}اسمع</button></div>` : ''}
      ${open ? `<div class="assist-in">${assistHtml(st, c, next)}<span class="src">المصدر: ${esc(st.src)}</span></div>` : ''}
    </div>
  </article>`;
}

function stationSheet() {
  if (!openStop) return '';
  const st = Object.values(STOPS).find((s) => s.name === openStop);
  if (!st) return '';
  const c = ctx(), best = compute(c).best;
  const i = best ? best.list.indexOf(st) : -1;
  return `<section class="card arrive"><h2>${esc(st.name)}</h2>
    ${ARTW(st.key)}
    <p class="muted">${esc(st.note)}</p>
    ${assistHtml(st, c, i >= 0 ? best.list[i + 1] : undefined)}
    <div class="chips"><button type="button" data-act="speak:${esc(st.name)}">${uiIcon('speaker')}اسمع</button><button type="button" data-act="open:${esc(st.name)}">إغلاق</button></div>
  </section>`;
}

function unitsHtml(units) {
  return units.map((u) => `<div class="row"><b>${esc(u.unit)}: ${esc(u.reading)}</b><span class="muted">${esc(u.inference)}. ${esc(u.effect)}</span></div>`).join('');
}

function modelLine() {
  const s = modelStatus();
  if (s.active.kind === 'tree') {
    const m = s.active.meta || {};
    const bits = ['الموديل النشط: مدرَّب — شجرة قرار، نسخة ' + s.active.version];
    if (m.nCases) bits.push(m.nCases + ' حالة');
    if (m.accuracy != null) bits.push('دقة ' + Math.round(m.accuracy * 100) + '%');
    if (m.trainedAt) bits.push('تدريب ' + m.trainedAt);
    return bits.join('، ') + '.';
  }
  return 'الموديل النشط: v0 — القواعد المكتوبة. لسه مفيش موديل مدرَّب على بيانات حقيقية.';
}
function needNames(list) { return list && list.length ? list.map((n) => NEED_LABEL[n]).join('، ') : 'لا شيء'; }

/* ---------- الزيارة ---------- */
function viewVisit() {
  const c = ctx(), res = compute(c), kid = P.age === 'child';
  const best = res.best;
  const extraNeeds = (c.modelAdded || []).filter((n) => !P.needs.includes(n));
  const learned = [...P.needs.map((n) => NEED_LABEL[n]), ...extraNeeds.map((n) => NEED_LABEL[n] + ' (من السلوك أو العمر)')];
  return `<header class="hero">
    <span class="kicker">حديقة المنتزه • نموذج تجريبي</span>
    <h1>${kid ? 'مغامرة في حديقة المنتزه' : 'الإتاحة الشاملة في حديقة المنتزه'}</h1>
    <p class="sub">${kid ? 'اختار اللي يناسبك، وإحنا نجهّز لك طريقك.' : 'مسار يناسب احتياجك، وشرح عند كل محطة.'}</p>
    <div class="hstats">
      <div class="hstat"><b>${Object.keys(STOPS).length}</b>محطة</div>
      <div class="hstat"><b>${ROUTES.length}</b>مسار</div>
      <div class="hstat"><b>${best ? best.min : '—'}</b>دقيقة (تقديري)</div>
    </div>
    ${heroBand()}
  </header>

  <div class="note">${surveyedCount() === 0 ? SRC_NOTE : `${surveyedCount()} من ${Object.keys(STOPS).length} محطات لها إحداثيات مرصودة ميدانيًا. ${SRC_NOTE_SHORT}`}</div>

  <section class="card">
    <h2>${kid ? 'احكيلنا عنك' : 'من أنت وماذا تحتاج؟'}</h2>
    <p class="muted">لا يُطلب اسم ولا تشخيص. ملفك يُحفظ على جهازك فقط.</p>
    <label>الاحتياجات</label>
    <div class="chips">${NEEDS.map((n) => chip(n.label, P.needs.includes(n.id), 'need:' + n.id)).join('')}</div>
    <label>الفئة العمرية</label>
    <div class="chips">${AGES.map((a) => chip(a.label, P.age === a.value, 'age:' + a.value)).join('')}</div>
    <label>الخلفية</label>
    <div class="chips">${BGS.map((a) => chip(a.label, P.bg === a.value, 'bg:' + a.value)).join('')}</div>
    <label>مدة الزيارة</label>
    <div class="chips">${[[60, 'ساعة'], [120, 'ساعتان'], [240, 'نصف يوم']].map(([v, l]) => chip(l, P.duration === v, 'dur:' + v)).join('')}</div>
    <label>تفضيلات</label>
    <div class="chips">${chip('ظل أكثر', P.prefs.shade, 'pref:shade')}${chip('هدوء أكثر', P.prefs.quiet, 'pref:quiet')}${chip('قريب من دورة مياه', P.prefs.wc, 'pref:wc')}${chip('معي مرافق', P.prefs.companion, 'pref:companion')}</div>
  </section>

  <details class="card">
    <summary>تحليل الوحدات السلوكية</summary>
    <p class="muted">أثناء المشي بالـGPS تُحدَّث السرعة ومدة البقاء من حركتك الفعلية. التوقفات والرجوع عن المسار ما زالت قيمًا تجريبية.</p>
    ${kid ? '<p>بنلاحظ بسرعة مشيك وبتوقف قد إيه، وبنختار لك مغامرة تناسبك.</p>' : unitsHtml(analyzeSignals(P.signals, P.age))}
    <p><span class="badge model">${esc(modelLine())}</span></p>
    <div class="chips"><button class="sm" type="button" data-act="regen">إعادة توليد الإشارات (تجريبي)</button></div>
    <p><b>ملف الزائر:</b> ${esc(learned.length ? learned.join('، ') : 'بدون احتياجات محددة')}؛ ${AGE_LABEL[P.age]}؛ ${BG_LABEL[P.bg]}</p>
  </details>

  <section class="card">
    <h2>${kid ? 'مغامرتك المقترحة' : 'المسار المقترح'}</h2>
    ${best ? `
      <h3>${esc(best.name)}</h3>
      ${timeWarn(best, c)}
      ${best.fallback ? '<p class="muted">مسار احتياطي: التطبيق بيستخدمه لما مفيش مسار تاني يناسب الزائر.</p>' : ''}
      <div class="stats">
        <div class="stat"><b>${best.min}</b><span>دقيقة (تقديري)</span></div>
        <div class="stat"><b>${best.dist}</b><span>متر (تقديري)</span></div>
        <div class="stat"><b>${best.rest}</b><span>${best.rest === 1 ? 'نقطة راحة' : 'نقاط راحة'}</span></div>
      </div>
      ${mapSvg(best, null)}
      ${MAP_LEGEND}
      <div class="chips"><button class="primary" type="button" data-act="goLive">${uiIcon('play')}ابدأ الجولة بالـGPS</button></div>
      <details><summary>لماذا هذا المسار؟</summary><ul>${reasonsFor(best, c).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>
      <h3>المحطات</h3>
      <p class="src">الرسومات توضيحية وليست صورًا للمحطات.</p>
      ${best.list.map((st, i) => stationCard(st, i, c, best.list[i + 1], true)).join('')}
      ${res.excluded.length ? `<details><summary>مسارات استبعدناها (${res.excluded.length})</summary><ul>${res.excluded.map((x) => `<li>${esc(x.route.name)}: ${esc(x.why)} (افتراضي)</li>`).join('')}</ul></details>` : ''}
    ` : '<p>لا يوجد مسار مطابق بالكامل. جرّب تقليل الاحتياجات أو زيادة الوقت المتاح.</p>'}
  </section>

  ${stationSheet()}

  <section class="card">
    <h2>${kid ? 'عجبتك الرحلة؟' : 'بعد الجولة: استبيان قصير'}</h2>
    <p class="muted">إجابتك تُحدّث ملفك على الجهاز وتغيّر توصية الزيارة القادمة.</p>
    <div class="chips">${chip(kid ? uiIcon('smile') + 'حلوة' : 'كانت مناسبة', P.feedback === 'good', 'fb:good')}${chip(kid ? uiIcon('tired') + 'تعبت' : 'كانت متعبة', P.feedback === 'tiring', 'fb:tiring')}${chip(kid ? uiIcon('noisy') + 'دوشة' : 'كانت مزعجة أو مزدحمة', P.feedback === 'noisy', 'fb:noisy')}${chip('مسح الإجابة', false, 'fb:none')}</div>
    ${P.feedback !== 'none' && best ? `<p>المسار الموصى به للزيارة القادمة: <b>${esc(best.name)}</b></p>` : ''}
  </section>

  <section class="card">
    <h2>قرارك الأخير</h2>
    <div class="chips">${[['shorter', 'مسار أقصر'], ['shade', 'ظل أكثر'], ['quiet', 'هدوء أكثر'], ['rest', 'نقاط راحة أكثر']].map(([k, l]) => chip(l, P.overrides[k], 'ov:' + k)).join('')}</div>
    <p class="muted">الإشارات تقترح فقط، والقرار الأخير لك.</p>
  </section>`;
}

/* ---------- الجولة ---------- */
function viewLive() {
  const c = ctx(), best = compute(c).best;
  if (!best) return '<div class="card">لا يوجد مسار مقترح. عدّل ملفك أولًا من تبويب الزيارة.</div>';
  const pos = live.sim && live.simStep >= 0 ? best.list[live.simStep] : live.pos;
  const near = pos ? nearestServices(pos) : null;
  const cur = live.current != null ? best.list[live.current] : null;
  const visited = new Set(live.arrived);
  const total = best.list.length;
  const done = best.list.filter((s) => visited.has(s.name)).length;
  const pct = Math.round((done / total) * 100);
  const nextIdx = best.list.findIndex((s) => !visited.has(s.name));
  const nxt = nextIdx >= 0 ? best.list[nextIdx] : null;
  const target = cur || nxt || best.list[0];
  const targetIdx = best.list.indexOf(target);
  return `<header class="hero">
    <span class="kicker">الجولة</span>
    <h1>${esc(best.name)}</h1>
    <p class="sub">${live.on ? 'التتبع شغال' : 'التتبع متوقف'} • ${best.min} دقيقة (تقديري)</p>
    ${heroBand()}
  </header>

  <section class="card">
    <div class="ringwrap">
      ${ring(pct)}
      <div>
        <h2 style="margin:0">${cur ? 'وصلت إلى ' + esc(cur.name) : nxt ? 'المحطة الجاية' : 'خلصت المسار'}</h2>
        <p class="muted" style="margin:2px 0 0">${done} من ${total} ${total >= 3 ? 'محطات' : total === 2 ? 'محطتين' : 'محطة'}${nxt && !cur ? ' • ' + esc(nxt.name) : ''}</p>
      </div>
    </div>
    <div class="chips">
      ${live.on ? `<button class="warn" type="button" data-act="stopLive">${uiIcon('stop')}إيقاف التتبع</button>` : `<button class="primary" type="button" data-act="startLive">${uiIcon('pin')}ابدأ التتبع</button>`}
      <button type="button" data-act="toggleSpeak" aria-pressed="${speak}">${uiIcon('speaker')}قراءة صوتية</button>
    </div>
    <p class="muted">${esc(live.msg || 'اضغط ابدأ ووافق على إذن الموقع. يعمل التتبع والتطبيق مفتوح على الشاشة.')}</p>
    ${surveyedCount() === 0 ? '<div class="note">تنبيه: إحداثيات المحطات مستنتجة من مخطط 2014 التخطيطي ولم تُرصد ميدانيًا، فلن يتطابق الوصول مع الحديقة الفعلية قبل ضبطها من تبويب «تحرير» أثناء الزيارة الميدانية.</div>' : `<div class="banner ok">${surveyedCount()} من ${Object.keys(STOPS).length} محطات مرصودة ميدانيًا.</div>`}
  </section>

  <section class="card ${cur ? 'arrive' : ''}">
    <h2>${cur ? 'المحطة الحالية' : 'المحطة الجاية'}</h2>
    ${ARTW(target.key)}
    <h3 style="margin-top:10px">${esc(target.name)}</h3>
    <p class="muted">${esc(target.note)} • ${minText(target.min)}</p>
    ${assistHtml(target, c, best.list[targetIdx + 1], 4)}
    <div class="chips">
      <button type="button" data-act="speak:${esc(target.name)}">${uiIcon('speaker')}اسمع</button>
      <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${(best.list[targetIdx + 1] || target).lat},${(best.list[targetIdx + 1] || target).lng}&travelmode=walking">${uiIcon('compass')}الاتجاهات</a>
      <button type="button" data-act="open:${esc(target.name)}">تفاصيل</button>
    </div>
  </section>

  <section class="card">
    <h2>موقعك على المسار</h2>
    ${mapSvg(best, pos || null, { compact: true })}
    ${MAP_LEGEND}
  </section>

  ${stationSheet()}

  ${near ? `<section class="card"><h2>أقرب الخدمات</h2><div class="tiles">${Object.entries(near).map(([k, v]) => `<a class="tile" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${v.s.lat},${v.s.lng}&travelmode=walking">${serviceIcon(k)}<b>${KIND_LABEL[k]}</b><span>${v.d} متر (من المخطط)</span></a>`).join('')}</div><p class="src">المسافات محسوبة من إحداثيات المخطط، غير مرصودة ميدانيًا.</p></section>` : ''}

  <section class="card">
    <h2>اختبار بدون الذهاب للحديقة</h2>
    <p class="muted">يحاكي الوصول لكل محطة ليظهر الشرح والخدمات.</p>
    <div class="chips"><button type="button" data-act="simNext">${live.simStep < 0 ? uiIcon('play') + 'محاكاة: ابدأ المشي' : live.simStep + 1 >= best.list.length ? uiIcon('restart') + 'ابدأ من جديد' : uiIcon('walk') + 'محاكاة: وصلت للمحطة التالية'}</button></div>
    ${live.arrived.length ? `<p><b>وصلت:</b> ${live.arrived.map(esc).join('، ')}</p><div class="chips"><button class="sm" type="button" data-act="resetLive">مسح السجل</button></div>` : ''}
  </section>`;
}

/* ---------- الدفتر والأسئلة ---------- */
function currentStationName(){
  if(live.inside&&live.inside.name)return live.inside.name;
  if(live.arrived.length)return live.arrived[live.arrived.length-1];
  return null;
}
function noteStationName(){
  const cur=currentStationName();
  if(cur&&byName(cur))return cur;
  if(noteSt&&byName(noteSt))return noteSt;
  const best=compute(ctx()).best;
  return best&&best.list.length?best.list[0].name:Object.values(STOPS)[0].name;
}
function askContext(){
  const c=ctx(),best=compute(c).best;
  let anchor=null;
  if(live.pos)anchor={lat:live.pos.lat,lng:live.pos.lng,label:'موقعك الحالي'};
  else if(live.inside&&byName(live.inside.name)){const st=byName(live.inside.name);anchor={lat:st.lat,lng:st.lng,label:st.name}}
  else if(best&&best.list.length){const st=best.list[0];anchor={lat:st.lat,lng:st.lng,label:st.name+' (بداية مسارك)'}}
  return {stops:STOPS,services:SERVICES,routes:L.ROUTE_AGG,best,duration:c.duration,anchor};
}
/* بيانات التطبيق اللي البوت بيجاوب منها: المحطات والخدمات وبيانات الإتاحة
   والمسارات، وملف الزائر الحالي. بتتبني من نفس بيانات التطبيق، فأي تعديل
   في تبويب التعديل بيوصل للبوت. */
function buildBrief(){
  const out=[];
  out.push('التطبيق: «الإتاحة الشاملة في حديقة المنتزه» — نموذج تجريبي (بايلوت) لرسالة دكتوراه عن تخصيص تجربة الزيارة حسب احتياج الزائر وسلوكه وتفضيلاته.');
  out.push('فيه: ملف الزائر (احتياجات + وقت متاح + عمر + خلفية + تفضيلات)، تحليل وحدات سلوكية، مساعد لكل محطة، مسارات مقترحة، تتبع الجولة بالـGPS، دفتر ملاحظات، استبيان بعد الجولة، وشاشة لجنة فيها سيناريوهات.');
  out.push('المصدر: مخطط الموقع العام 2014 من كتاب «المنتزه: القصور والحدائق الملكية» (محمد عوض، مكتبة الإسكندرية)، ص100-101، والمعلومات التاريخية من نفس الكتاب. إحداثيات المحطات تقريبية من المخطط، مش مرصودة ميدانيًا.');
  out.push('تنبيه: خصائص الإتاحة (تمهيد الممرات، السلالم، الظل، الهدوء، الأحزمة اللمسية، نقاط الراحة، الإرشاد الصوتي) افتراضية لحين الرصد الميداني.');
  out.push('');
  out.push('## المحطات ('+Object.keys(STOPS).length+')');
  Object.values(STOPS).forEach((s)=>{
    const tags=[];
    if(s.paved)tags.push('ممر ممهد');
    tags.push(s.stairs?'سلالم':'بدون سلالم');
    if(s.shade>=2)tags.push('ظل');
    if(s.quiet>=3)tags.push('هادئ');
    if(s.rest)tags.push('نقطة راحة');
    if(s.wc)tags.push('دورة مياه قريبة');
    if(s.audio)tags.push('إرشاد صوتي');
    if(s.tactile)tags.push('أحزمة لمسية');
    out.push('- '+s.name+' | '+s.note+' | '+Math.round(s.min)+' دقيقة تقديرية | '+tags.join('، '));
    out.push('  الحكاية: '+s.story);
    out.push('  معمارية: '+s.tech);
    if(s.fac&&s.fac.length)out.push('  تسهيلات: '+s.fac.join('، '));
    if(s.scene)out.push('  وصف المشهد للمكفوفين: '+s.scene);
    out.push('  المصدر: '+s.factSrc);
  });
  out.push('');
  out.push('## الخدمات ('+SERVICES.length+')');
  const kL={wc:'دورة مياه',aid:'إسعافات أولية',parking:'انتظار سيارات'};
  out.push(SERVICES.map((s)=>s.name+' ['+(kL[s.kind]||s.kind)+']').join('، '));
  out.push('مواقع الخدمات من مخطط 2014، والمسافات محسوبة من إحداثيات تقريبية.');
  out.push('');
  out.push('## المسارات');
  (L.ROUTE_AGG||[]).forEach((r)=>{
    out.push('- '+r.name+' | '+r.list.length+' محطات | '+Math.round(r.min)+' دقيقة تقديرية | '+Math.round(r.dist)+' متر تقريبي | '+(r.stairs?'فيه سلالم':'بدون سلالم')+' | '+r.rest+' نقاط راحة | '+(r.paved?'ممرات ممهدة':'مش كلها ممهدة'));
    out.push('  المحطات: '+r.list.map((x)=>x.name).join(' ← '));
  });
  const c=ctx();
  const best=compute(c).best;
  out.push('');
  out.push('## الزائر الحالي');
  const needNames=(c.needs&&c.needs.size)?Array.from(c.needs).map((k)=>NEED_LABEL[k]||k).join('، '):'مفيش احتياج مسجّل';
  out.push('- الاحتياجات: '+needNames);
  out.push('- الوقت المتاح: '+c.duration+' دقيقة');
  if(best)out.push('- المسار المقترح له دلوقتي: '+best.name+' ('+Math.round(best.min)+' دقيقة، '+Math.round(best.dist)+' متر، '+best.rest+' نقاط راحة، '+(best.stairs?'فيه سلالم':'بدون سلالم')+')');
  return out.join('\n');
}

function aiHtml(text){
  const lines=text.split('\n').map((l)=>l.trim()).filter(Boolean);
  const names=Object.values(STOPS).map((s)=>s.name).filter((n)=>text.indexOf(n)>=0).slice(0,5);
  return `<div class="answer">
    <h3>إجابة البوت</h3>
    <ul>${lines.map((l)=>`<li>${esc(l)}</li>`).join('')}</ul>
    ${names.length?`<div class="chips">${names.map((n)=>`<button class="sm" type="button" data-act="open:${esc(n)}">${esc(n)}</button>`).join('')}</div>`:''}
    <span class="src">إجابة مولّدة من محتوى التطبيق</span>
  </div>`;
}

async function runAsk(q){
  const text=String(q==null?'':q).trim();
  askDraft=text; askRes=null; askAI=null; askNote='';
  if(!text){ askBusy=false; render(); return; }

  /* مفيش رابط Worker: البحث المحلي زي v7 */
  if(!BOT_URL){ askRes=answerQuestion(text,askContext()); askBusy=false; render(); return; }

  const seq=++askSeq;
  askBusy=true; render();
  let answer='';
  try{
    const ctl=new AbortController();
    const timer=setTimeout(()=>ctl.abort(),18000);
    const res=await fetch(BOT_URL.replace(/\/+$/,'')+'/',{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({question:text,brief:buildBrief()}),
      signal:ctl.signal
    });
    clearTimeout(timer);
    if(!res.ok)throw new Error('HTTP '+res.status);
    const data=await res.json();
    answer=String((data&&data.answer)||'').trim();
    if(!answer)throw new Error('empty');
  }catch(err){
    if(seq!==askSeq)return;
    askBusy=false;
    askRes=answerQuestion(text,askContext());
    askNote='البوت مش متاح دلوقتي، دي إجابة البحث المحلي.';
    render(); return;
  }
  if(seq!==askSeq)return;
  askBusy=false; askAI=answer;
  render();
}
function askHtml(r){
  return `<div class="answer${r.ok?'':' none'}">
    <h3>${esc(r.title)}</h3>
    <ul>${r.lines.map((l)=>`<li>${l.label?'<b>'+esc(l.label)+':</b> ':''}${esc(l.text)}</li>`).join('')}</ul>
    ${r.stations.length?`<div class="chips">${r.stations.map((n)=>`<button class="sm" type="button" data-act="open:${esc(n)}">${esc(n)}</button>`).join('')}</div>`:''}
    ${r.source?`<span class="src">المصدر: ${esc(r.source)}</span>`:''}
  </div>`;
}
function askCard(){
  const hint=BOT_URL
    ?'البوت بيجاوب من محتوى التطبيق: المحطات والخدمات وبيانات الإتاحة والمسارات. ولو المعلومة مش موجودة بيقول كده.'
    :'الإجابة من محتوى التطبيق نفسه: المحطات والخدمات وبيانات الإتاحة والمسارات. مفيش سيرفر، ومفيش معلومة من برّه التطبيق.';
  return `<section class="card">
    <h2>اسأل عن الحديقة</h2>
    <p class="muted">${hint}</p>
    <div class="askrow">
      <input data-askin type="text" inputmode="search" enterkeyhint="search" placeholder="اكتب سؤالك… مثال: فين أقرب دورة مياه؟" value="${esc(askDraft)}" aria-label="سؤالك عن الحديقة">
      <button class="primary" type="button" data-act="askGo"${askBusy?' disabled':''}>${askBusy?'بيفكر…':uiIcon('search')+'اسأل'}</button>
    </div>
    ${askNote?`<p class="muted">${esc(askNote)}</p>`:''}
    ${askAI?aiHtml(askAI):''}
    ${askRes?askHtml(askRes):''}
    <div class="chips">${FAQ.map((q,i)=>`<button class="sm" type="button" data-act="askFaq:${i}">${esc(q)}</button>`).join('')}</div>
  </section>`;
}

/* ---------- اسأل (تبويب مستقل) ---------- */
function viewAsk(){
  return `<header class="hero">
    <span class="kicker">اسأل</span>
    <h1>${P.age === 'child' ? 'اسأل عن الحديقة' : 'عندك سؤال عن الحديقة؟'}</h1>
    <p class="sub">اسأل عن أي محطة أو خدمة أو مسار، والإجابة من محتوى التطبيق.</p>
    ${heroBand()}
  </header>

  ${askCard()}`;
}
function noteItem(n){
  const editing=noteEdit===n.id;
  return `<div class="noteitem">
    <div class="notehead"><b>${esc(n.name)}</b><span class="src">${esc(noteDate(n.u||n.t))}</span></div>
    ${editing
      ? `<textarea data-noteedit="${esc(n.id)}">${esc(n.text)}</textarea>
         <div class="chips"><button class="primary sm" type="button" data-act="noteSaveEdit:${esc(n.id)}">حفظ التعديل</button><button class="sm" type="button" data-act="noteCancel">إلغاء</button></div>`
      : `<p class="notetext">${esc(n.text)}</p>
         <div class="chips"><button class="sm" type="button" data-act="noteEdit:${esc(n.id)}">تعديل</button><button class="sm warn" type="button" data-act="noteDel:${esc(n.id)}">مسح</button></div>`}
  </div>`;
}
function viewNotes(){
  const names=Object.values(STOPS).map((s)=>s.name);
  const sel=noteStationName();
  const list=sortNotes(notes);
  return `<header class="hero">
    <span class="kicker">دفترك</span>
    <h1>ملاحظاتك في الحديقة</h1>
    <p class="sub">اكتب اللي تلاحظه في كل محطة، ويتحفظ على جهازك ويرجعلك لما تفتح التطبيق تاني.</p>
    ${heroBand()}
  </header>

  <section class="card">
    <h2>ملاحظة جديدة</h2>
    <p class="muted">${currentStationName()?`أنت دلوقتي عند: <b>${esc(currentStationName())}</b>.`:'اختار المحطة اللي بتكتب عنها من القايمة.'}</p>
    <label for="noteSt">المحطة</label>
    <select id="noteSt" data-notest>${names.map((n)=>`<option value="${esc(n)}"${n===sel?' selected':''}>${esc(n)}</option>`).join('')}</select>
    <label for="noteText">الملاحظة</label>
    <textarea id="noteText" data-notetext placeholder="مثال: الممر هنا ضيق عند البوابة، أو الظل قليل بعد الضهر.">${esc(noteDraft)}</textarea>
    <div class="chips">
      <button class="primary" type="button" data-act="noteSave">${uiIcon('check')}حفظ الملاحظة</button>
      ${noteDraft?`<button type="button" data-act="noteClear">مسح المكتوب</button>`:''}
    </div>
    ${noteMsg?`<div class="banner ok">${esc(noteMsg)}</div>`:''}
    <p class="src">الملاحظات بتتحفظ على جهازك بس، ومش بتتبعت لحد.</p>
  </section>

  <section class="card">
    <h2>ملاحظاتك${list.length?' ('+list.length+')':''}</h2>
    ${list.length?list.map(noteItem).join(''):'<p class="muted">لسه مفيش ملاحظات. اكتب أول واحدة فوق، وهتلاقيها هنا في القايمة.</p>'}
  </section>

  ${list.length?`<details class="card">
    <summary>تصدير الملاحظات كنص</summary>
    <p class="muted">نص جاهز تنسخه أو تبعته.</p>
    <textarea id="noteOut" readonly>${esc(exportText(notes))}</textarea>
    <div class="chips"><button type="button" data-act="noteCopy">نسخ النص</button><button type="button" data-act="noteShare">إرسال</button></div>
  </details>`:''}`;
}

/* ---------- اللجنة ---------- */
function modelCard() {
  const s = modelStatus();
  const rows = Object.keys(SCENARIOS).map((k) => {
    const sc = SCENARIOS[k];
    const base = { needs: sc.needs, duration: sc.duration, age: sc.age, bg: sc.bg, prefs: sc.prefs, signals: sc.signals, feedback: 'none' };
    const r = classifyRules(base), a = classify(base);
    return `<tr><td>${esc(sc.title)}</td><td>${esc(needNames(r.added))}</td><td>${esc(needNames(a.added))}</td></tr>`;
  }).join('');
  return `<section class="card"><h2>طبقة الموديل</h2>
  <p><span class="badge model">${esc(modelLine())}</span></p>
  <p class="muted">الموديل ياخد إجابات الزائر. وياخد كمان اللي التطبيق رصده من سلوكه: السرعة، عدد التوقفات، الرجوع عن المسار، مدة البقاء عند المحطة. ويطلع منه احتياجات الزائر. بعد كده قواعد التوجيه تختار المسار.</p>
  ${s.active.kind === 'rules' ? '<p class="muted">دلوقتي الموديل هو القواعد نفسها مكتوبة بالكود (v0). ثابتة ومعلنة، وتقدر اللجنة تراجعها سطر سطر.</p>' : '<p class="muted">الموديل النشط شجرة قرار مدرَّبة على حالات حقيقية. والقواعد ما زالت موجودة، وهي خط الأساس اللي بنقارن بيه.</p>'}
  <p class="muted">بعد الزيارة الميدانية، شجرة قرار مدرَّبة تتحمّل من ملف <b>trained.js</b>. التطبيق يستخدمها بدل القواعد من غير تغيير أي كود. ولو الملف فاضي أو فيه خطأ، يرجع للقواعد لوحده.</p>
  <p class="muted">الشجرة بتتدرب على حالات معلَّمة: كل زائر وتصنيفه الصح اللي إنت أو الخبراء كتبتوه.</p>
  <p class="muted">قاعدة أمان: الموديل يضيف احتياجًا، ولا يشيل احتياجًا أعلنه الزائر بنفسه.</p>
  <h3>نفس الحالات: القواعد مقابل الموديل النشط</h3>
  <table class="tbl"><thead><tr><th>الحالة</th><th>القواعد</th><th>الموديل</th></tr></thead><tbody>${rows}</tbody></table>
  ${s.active.kind === 'rules' ? '<p class="muted">الموديل النشط هو القواعد نفسها، فالسطرين متطابقين. بعد تحميل شجرة مدرَّبة هيختلفوا، والفرق هو اللي يُقاس.</p>' : ''}
  <p class="src">مدخلات الموديل: ${esc(s.features.map((f) => f.label).join('، '))}</p></section>`;
}

function viewCommittee() {
  const sc = scKey ? SCENARIOS[scKey] : null;
  let body = '';
  if (sc) {
    const cx = scenarioContext(sc), r = compute(cx);
    body = `<section class="card"><h2>${esc(sc.title)}</h2><p class="muted">${esc(sc.desc)}</p>
    <p><b>المسار المقترح:</b> ${r.best ? esc(r.best.name) : 'لا يوجد'}</p>
    ${r.best ? timeWarn(r.best, cx) : ''}
    ${r.best ? `<div class="stats"><div class="stat"><b>${r.best.min}</b><span>دقيقة (تقديري)</span></div><div class="stat"><b>${r.best.dist}</b><span>متر (تقديري)</span></div><div class="stat"><b>${r.best.rest}</b><span>${r.best.rest === 1 ? 'نقطة راحة' : 'نقاط راحة'}</span></div></div>` : ''}
    ${r.best ? `<h3>لماذا هذا المسار؟</h3><ul>${reasonsFor(r.best, cx).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h3>تحليل الوحدات السلوكية</h3>${unitsHtml(analyzeSignals(sc.signals, sc.age))}
    ${r.best ? `<h3>المحطات</h3>${r.best.list.map((st, i) => stationCard(st, i, cx, r.best.list[i + 1], false)).join('')}` : ''}
    </section>`;
  }
  return `<header class="hero"><span class="kicker">شاشة اللجنة</span><h1>أربعة سيناريوهات اصطناعية</h1><p class="sub">نفس القواعد، أربعة زوار مختلفين.</p>${heroBand()}</header>
  <section class="card"><div class="chips">${Object.keys(SCENARIOS).map((k) => chip('السيناريو ' + SCENARIOS[k].title, scKey === k, 'sc:' + k)).join('')}</div></section>
  ${body}
  <section class="card"><h2>مقارنة بين الفئات</h2>
  <table class="tbl"><thead><tr><th>السيناريو</th><th>المسار</th><th>المدة</th></tr></thead><tbody>
  ${Object.keys(SCENARIOS).map((k) => { const cx = scenarioContext(SCENARIOS[k]), r = compute(cx).best; return `<tr><td>${esc(SCENARIOS[k].title)}</td><td>${r ? esc(r.name) : 'لا يوجد مسار'}</td><td>${r ? r.min + ' دقيقة (تقديري)' : '—'}</td></tr>`; }).join('')}
  </tbody></table></section>
  ${modelCard()}
  <section class="card"><h2>ما الحقيقي وما التجريبي</h2><ul>
  <li>حقيقي: تطبيق يُثبَّت على الهاتف، تتبع GPS حقيقي، تشغيل الشرح عند الوصول لنقطة داخل نطاقها، أقرب الخدمات بالمسافة الفعلية، قراءة صوتية بصوت الجهاز، حفظ الملف على الجهاز، وتحرير المحطات والإحداثيات.</li>
  <li>من مصدر موثق: أسماء المحطات وتوزيعها وأماكن دورات المياه والانتظار والإسعافات الأولية، من مخطط الموقع العام (كتاب عوض 2014، ص100-101)، والمعلومات التاريخية الموثقة بأرقام الصفحات في كل محطة.</li>
  <li>افتراضي لحين الرصد الميداني: كل خصائص الإتاحة (تمهيد الممرات، السلالم، الظل، الهدوء، المؤثرات الحسية، الأحزمة اللمسية) وأوصاف المشاهد، والرسومات توضيحية وليست صورًا للمباني.</li>
  <li>مؤقت: إحداثيات GPS مستنتجة حسابيًا من المخطط التخطيطي (غير المضبوط بمقياس) بخطأ قد يتجاوز 100 متر، وتُستبدل بإحداثيات مرصودة من تبويب «تحرير».</li>
  <li>تنبيه: مخطط 2014 قد يسبق أعمال التطوير التي بدأت نحو 2020 (تقرير إنسان ومدينة 2024)، فيُتحقق منه ميدانيًا.</li>
  <li>مكتوب مسبقًا: نصوص المساعد، وليست ذكاءً اصطناعيًا مولِّدًا.</li>
  <li>القرار يمر على طبقة موديل. النسخة النشطة الآن v0 = القواعد المكتوبة المعلنة. الشجرة المدرَّبة تُحمَّل من ملف بعد التدريب، ولم تُدرَّب بعد.</li></ul></section>
  <section class="card"><h2>المصادر المستخدمة</h2><ul>
  <li>محمد عوض، «المنتزه: القصور والحدائق الملكية»، مكتبة الإسكندرية، 2014: مخطط الموقع العام (ص100-101)، خريطة تاريخية (ص38-39)، وفصول القصور والمعالم.</li>
  <li>تقرير «الحدائق العامة بمدينة الإسكندرية» (إنسان ومدينة، 2024): أعمال التطوير منذ نحو 2020 وارتفاع سعر التذكرة.</li>
  <li>دراسة «Alexandria's Cultural Landscapes» (عبد الرحمن): سياق تاريخي عام للحدائق التراثية.</li>
  <li>لا توجد في المصادر أي بيانات عن إتاحة ذوي الإعاقة (منحدرات، دورات مياه ميسّرة، عرض الممرات)، ولهذا تبقى كل خصائص الإتاحة افتراضية حتى الرصد الميداني.</li></ul></section>`;
}

/* ---------- تحرير ---------- */
function viewEdit() {
  const keys = Object.keys(STOPS);
  return `<header class="hero"><span class="kicker">تحرير</span><h1>المحطات والخدمات</h1><p class="sub">للرصد الميداني: قف في المحطة واضغط «استخدم موقعي الحالي».</p>${heroBand()}</header>
  <div class="note">التعديلات تُحفظ على هذا الجهاز. استخدم «تصدير» لحفظ نسخة.</div>
  ${keys.map((k) => {
    const s = STOPS[k];
    return `<details class="card"><summary><b class="sname">${esc(s.name)}</b><span class="tag">${s.surveyed ? uiIcon('check') + 'مرصودة' : 'مؤقتة · مخطط 2014'}</span></summary>
  ${ARTW(k, 'sm')}
  <p class="src">المصدر: ${esc(s.src)}</p>
  <label>الاسم</label><input data-f="${k}:name" value="${esc(s.name)}">
  <label>وصف قصير</label><input data-f="${k}:note" value="${esc(s.note)}">
  <div class="grid2"><div><label>خط العرض</label><input inputmode="decimal" data-f="${k}:lat" value="${s.lat.toFixed(6)}"></div><div><label>خط الطول</label><input inputmode="decimal" data-f="${k}:lng" value="${s.lng.toFixed(6)}"></div></div>
  <div class="chips"><button class="sm" type="button" data-act="here:${k}">${uiIcon('pin')}استخدم موقعي الحالي</button></div>
  <label>نطاق الوصول (متر)</label><input inputmode="numeric" data-f="${k}:radius" value="${s.radius}">
  <label>التسهيلات (سطر لكل تسهيل)</label><textarea data-f="${k}:fac">${esc(s.fac.join('\n'))}</textarea>
  <label>وصف المشهد (للإعاقة البصرية)</label><textarea data-f="${k}:scene">${esc(s.scene)}</textarea>
  <label>ملاحظة معمارية</label><textarea data-f="${k}:tech">${esc(s.tech)}</textarea>
  <label>حكاية</label><textarea data-f="${k}:story">${esc(s.story)}</textarea>
  <label>سؤال تأمل للأطفال</label><textarea data-f="${k}:quest">${esc(s.quest)}</textarea>
  <div class="chips">${[['paved', 'ممهد'], ['stairs', 'سلالم'], ['rest', 'راحة'], ['wc', 'دورة مياه'], ['audio', 'إرشاد صوتي'], ['tactile', 'أحزمة لمسية']].map(([f, l]) => chip(l, s[f], `flag:${k}:${f}`)).join('')}</div></details>`;
  }).join('')}
  <h2>الخدمات</h2>
  ${SERVICES.map((s, i) => `<details class="card"><summary><b class="sname">${esc(s.name)}</b><span class="tag">${KIND_LABEL[s.kind]}</span></summary>
  <p class="src">المصدر: ${esc(s.src || 'مخطط الموقع العام 2014')}</p>
  <label>الاسم</label><input data-s="${i}:name" value="${esc(s.name)}">
  <div class="grid2"><div><label>خط العرض</label><input inputmode="decimal" data-s="${i}:lat" value="${s.lat.toFixed(6)}"></div><div><label>خط الطول</label><input inputmode="decimal" data-s="${i}:lng" value="${s.lng.toFixed(6)}"></div></div>
  <div class="chips"><button class="sm" type="button" data-act="shere:${i}">${uiIcon('pin')}استخدم موقعي الحالي</button></div></details>`).join('')}
  <section class="card"><h2>النسخ الاحتياطي</h2><div class="chips"><button type="button" data-act="export">تصدير الإعدادات</button><button type="button" data-act="import">استيراد</button><button type="button" data-act="lockEdit">قفل التحرير</button><button type="button" class="warn" data-act="reset">إعادة الضبط للقيم المؤقتة</button></div>
  <textarea id="io" placeholder="هنا يظهر نص التصدير، أو الصق نصًا للاستيراد"></textarea></section>`;
}

/* ---------- render ---------- */
let lastTab = null;
function render() {
  const act = document.activeElement;
  const keep = act && act.dataset && (act.dataset.f || act.dataset.s) ? { k: act.dataset.f ? 'f' : 's', v: act.dataset.f || act.dataset.s } : null;
  const open = [...document.querySelectorAll('details[open] > summary')].map((s) => s.textContent.trim());
  if (tab === 'edit' && !isAdmin()) tab = 'visit';
  const v = { visit: viewVisit, live: viewLive, committee: viewCommittee, notes: viewNotes, ask: viewAsk, edit: viewEdit }[tab] || viewVisit;
  const tabs = [['visit', 'الزيارة'], ['live', 'الجولة'], ['committee', 'اللجنة'], ['notes', 'الدفتر'], ['ask', 'اسأل'], ...(isAdmin() ? [['edit', 'تحرير']] : [])];
  const entered = tab !== lastTab;
  lastTab = tab;
  document.getElementById('app').innerHTML = `<div data-ui="${uiMode()}"${entered ? ' class="enter"' : ''}>${v()}</div>` +
    `<nav class="tabs" aria-label="التبويبات">${tabs.map(([id, l]) => `<button type="button" data-tab="${id}" ${tab === id ? 'aria-current="page"' : ''}>${tabIcon(id)}<span>${l}</span></button>`).join('')}</nav>`;
  document.querySelectorAll('details').forEach((d) => {
    const t = d.querySelector(':scope > summary');
    if (t && open.includes(t.textContent.trim())) d.open = true;
  });
  if (keep) { const el = document.querySelector(`[data-${keep.k}="${keep.v}"]`); if (el) el.focus(); }
}

/* ---------- events ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab],[data-act]');
  if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; history.replaceState(null, '', '#' + tab); render(); window.scrollTo(0, 0); return; }
  const [a, x, y] = t.dataset.act.split(':');
  const best = compute(ctx()).best;
  switch (a) {
    case 'need': P.needs = P.needs.includes(x) ? P.needs.filter((n) => n !== x) : [...P.needs, x]; break;
    case 'age': P.age = x; break;
    case 'bg': P.bg = x; break;
    case 'dur': P.duration = Number(x); break;
    case 'pref': P.prefs[x] = !P.prefs[x]; break;
    case 'ov': P.overrides[x] = !P.overrides[x]; break;
    case 'fb': P.feedback = x; break;
    case 'regen': P.signals = { speed: ['بطيئة', 'متوسطة', 'سريعة'][Math.floor(Math.random() * 3)], stops: 1 + Math.floor(Math.random() * 5), backtracks: Math.floor(Math.random() * 4), dwell: Math.random() > .5 ? 'طويلة' : 'قصيرة' }; break;
    case 'open': openStop = openStop === x ? null : x; break;
    case 'speak': {
      const st = Object.values(STOPS).find((s) => s.name === x);
      if (st) { const c = ctx(); const i = best ? best.list.indexOf(st) : -1; say(assistLines(st, c, i >= 0 ? best.list[i + 1] : undefined).map((l) => l.text).join(' ')); }
      return;
    }
    case 'goLive': tab = 'live'; history.replaceState(null, '', '#live'); break;
    case 'startLive': startLive(); return;
    case 'stopLive': stopLive(); return;
    case 'toggleSpeak': speak = !speak; store.set('montazah.speak', speak); break;
    case 'resetLive': live.arrived = []; live.current = null; live.log = []; break;
    case 'simNext':
      if (!best) return;
      live.sim = true;
      live.simStep = live.simStep + 1 >= best.list.length ? 0 : live.simStep + 1;
      { const st = best.list[live.simStep]; live.current = live.simStep; if (!live.arrived.includes(st.name)) live.arrived.push(st.name); say(assistLines(st, ctx(), best.list[live.simStep + 1]).map((l) => l.text).join(' ')); }
      break;
    case 'sc': scKey = x; break;
    case 'flag': { const k = x, f = y; const e2 = edits.stops[k] = edits.stops[k] || {}; e2[f] = !STOPS[k][f]; saveEdits(); render(); return; }
    case 'here': captureHere((c) => { const e2 = edits.stops[x] = edits.stops[x] || {}; e2.lat = c.latitude; e2.lng = c.longitude; e2.surveyed = true; saveEdits(); render(); }); return;
    case 'shere': captureHere((c) => { const arr = edits.services || SERVICES.map((s) => ({ ...s })); arr[x] = { ...arr[x], lat: c.latitude, lng: c.longitude, surveyed: true }; edits.services = arr; saveEdits(); render(); }); return;
    case 'lockEdit': store.set('montazah.admin', false); tab = 'visit'; history.replaceState(null, '', '#visit'); render(); return;
    case 'export': document.getElementById('io').value = JSON.stringify(edits); return;
    case 'import': try { const o = JSON.parse(document.getElementById('io').value); if (o && o.stops) { edits = o; saveEdits(); render(); } else alert('نص غير صالح'); } catch { alert('نص غير صالح'); } return;
    case 'reset': if (t.dataset.confirm) { edits = { stops: {}, services: null }; saveEdits(); render(); } else { t.dataset.confirm = '1'; t.textContent = 'اضغط مرة أخرى للتأكيد'; } return;

    /* ---------- الأسئلة ---------- */
    case 'askGo': { const el = document.querySelector('[data-askin]'); runAsk(el ? el.value : askDraft); return; }
    case 'askFaq': runAsk(FAQ[Number(x)] || ''); return;

    /* ---------- الدفتر ---------- */
    case 'noteSave': {
      const ta = document.querySelector('[data-notetext]'), sel = document.querySelector('[data-notest]');
      const text = ta ? ta.value.trim() : '';
      const name = sel ? sel.value : noteStationName();
      if (!text) { noteMsg = 'اكتب الملاحظة الأول.'; render(); return; }
      notes = addNote(notes, { st: keyOf(name), name, text });
      noteSt = name; store.set('montazah.noteSt', name);
      noteDraft = ''; noteMsg = 'اتحفظت الملاحظة على ' + name + '.';
      render(); return;
    }
    case 'noteClear': noteDraft = ''; noteMsg = ''; render(); return;
    case 'noteEdit': noteEdit = x; noteMsg = ''; render(); return;
    case 'noteCancel': noteEdit = null; render(); return;
    case 'noteSaveEdit': {
      const ta = document.querySelector('[data-noteedit]');
      const text = ta ? ta.value.trim() : '';
      if (!text) { noteMsg = 'التعديل فاضي. اكتب نص، أو اضغط «إلغاء».'; render(); return; }
      notes = updateNote(notes, x, text); noteEdit = null; noteMsg = 'اتحفظ التعديل.';
      render(); return;
    }
    case 'noteDel': {
      if (t.dataset.confirm) { notes = deleteNote(notes, x); if (noteEdit === x) noteEdit = null; noteMsg = 'اتمسحت الملاحظة.'; render(); return; }
      t.dataset.confirm = '1'; t.textContent = 'اضغط مرة أخرى للتأكيد'; return;
    }
    case 'noteCopy': {
      const ta = document.getElementById('noteOut');
      const txt = ta ? ta.value : '';
      const done = () => { noteMsg = 'تم نسخ الملاحظات.'; render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, () => { if (ta) { ta.select(); document.execCommand('copy'); } done(); });
      } else if (ta) { ta.select(); document.execCommand('copy'); done(); }
      return;
    }
    case 'noteShare': {
      const txt = exportText(notes);
      if (navigator.share) navigator.share({ title: 'ملاحظاتي في حديقة المنتزه', text: txt }).catch(() => {});
      else { noteMsg = 'المشاركة مش متاحة على المتصفح ده. انسخ النص من الصندوق وابعته.'; render(); }
      return;
    }
  }
  saveP();
  render();
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.notest != null) { noteSt = el.value; store.set('montazah.noteSt', el.value); return; }
  if (el.dataset.f) {
    const [k, f] = el.dataset.f.split(':');
    const e2 = edits.stops[k] = edits.stops[k] || {};
    if (f === 'lat' || f === 'lng') { const n = parseFloat(el.value); if (isNaN(n)) return; e2[f] = n; e2.surveyed = true; }
    else if (f === 'radius') { const n = parseInt(el.value); if (isNaN(n) || n < 5) return; e2.radius = n; }
    else if (f === 'fac') e2.fac = el.value.split('\n').map((x) => x.trim()).filter(Boolean);
    else e2[f] = el.value;
    saveEdits(); render();
  }
  if (el.dataset.s) {
    const [i, f] = el.dataset.s.split(':');
    const arr = edits.services || SERVICES.map((s) => ({ ...s }));
    if (f === 'lat' || f === 'lng') { const n = parseFloat(el.value); if (isNaN(n)) return; arr[i][f] = n; arr[i].surveyed = true; } else arr[i][f] = el.value;
    edits.services = arr; saveEdits(); render();
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el || !el.dataset) return;
  if (el.dataset.notetext != null) noteDraft = el.value;
  if (el.dataset.askin != null) askDraft = el.value;
});
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (el && el.dataset && el.dataset.askin != null && e.key === 'Enter') { e.preventDefault(); runAsk(el.value); }
});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
render();
