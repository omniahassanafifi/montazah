import * as L from './logic.js';
import { modelStatus, classify, classifyRules } from './model.js';
import { stationArt, serviceIcon, tabIcon, heroBand, compass, uiIcon, PAL } from './art.js';
import { loadNotes, addNote, updateNote, deleteNote, sortNotes, noteDate, exportText, setNotesScope } from './notebook.js';
import * as SS from './session.js';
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
/* بداية نظيفة لكل زائر: مفيش احتياجات ولا تفضيلات ولا إشارات سلوكية مفترضة،
   عشان بيانات الزيارة الميدانية متتلوثش بإجابات العرض التجريبي. */
const blankProfile=()=>({needs:[],duration:120,age:'adult',bg:'general',prefs:{shade:false,quiet:false,wc:false,companion:false},signals:{speed:'متوسطة',stops:0,backtracks:0,dwell:'قصيرة'},overrides:{...NOOV},feedback:'none'});
let signalsSeen=false;   /* اتقاست إشارات من الـGPS فعلًا؟ */
let P=store.get('montazah.profile.v1',defProfile);
const saveP=()=>store.set('montazah.profile.v1',P);
(function(){try{const q=new URLSearchParams(location.search);if(q.get('edit')==='omnia'){store.set('montazah.admin',true);history.replaceState(null,'',location.pathname+'#edit')}}catch(e){}})();
const isAdmin=()=>store.get('montazah.admin',false)===true;
let tab=location.hash.slice(1)||'visit';
if(tab==='edit'&&!isAdmin())tab='visit';
let openStop=null,scKey=null,speak=store.get('montazah.speak',true);

/* ---------- الجلسات: كل زائر في جلسة منفصلة ---------- */
let sessions=SS.loadSessions();      /* زيارات منتهية */
let S=SS.loadActive();               /* الزيارة الشغالة */
let screen=S?(S.wizStep!=null?'wizard':'resume'):'start';   /* البداية / المتابعة / أسئلة الملف */
const saveActive=()=>{if(S)SS.saveActive(S)};
const live={on:false,pos:null,acc:null,msg:'',arrived:[],current:null,log:[],watch:null,sim:false,simStep:-1,near:null,samples:[],inside:null};

/* ---------- الدفتر والأسئلة ---------- */
setNotesScope(S?S.id:'none');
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
    if(dt>8){const v=hav(a,b)/dt;live.speedMs=v;P.signals.speed=v<0.8?'بطيئة':v>1.4?'سريعة':'متوسطة';signalsSeen=true}
  }
  best.list.forEach((st,i)=>{
    const d=hav(pos,st),inR=d<=st.radius;
    if(inR&&!live.arrived.includes(st.name)){
      live.arrived.push(st.name);live.current=i;
      if(S){SS.markVisit(S,st.name);SS.saveActive(S);updateAdapt();}
      const lines=assistLines(st,c,best.list[i+1]);
      live.log.push({stop:st.name,lines});
      if(navigator.vibrate)navigator.vibrate([200,100,200]);
      say(`وصلت إلى ${st.name}. `+lines.map(l=>l.text).join(' '));
      live.inside={name:st.name,t:now};
    }
  });
  if(live.inside){const st=Object.values(STOPS).find(s=>s.name===live.inside.name);if(st&&hav(pos,st)>st.radius*2){const sec=(now-live.inside.t)/1000;P.signals.dwell=sec>120?'طويلة':'قصيرة';signalsSeen=true;live.inside=null;saveP()}}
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

/* ٣ أسئلة في الآخر بكلام الزائر */
let ansMsg='';
function answersCard(){
  const a=(S&&S.answers)||{};
  return `<section class="card">
    <h2>٣ أسئلة في الآخر</h2>
    <p class="muted">اكتب بكلامك إنت. الإجابات بتروح لصاحبة الدراسة بس، ومش بتظهر لحد تاني.</p>
    <label for="ansQ1">ليه اخترت الاحتياجات والمسار دول؟</label>
    <textarea id="ansQ1" data-ans="q1" placeholder="سطر أو اتنين">${esc(a.q1||'')}</textarea>
    <label for="ansQ2">إيه اللي كان مش واضح أو صعب؟</label>
    <textarea id="ansQ2" data-ans="q2">${esc(a.q2||'')}</textarea>
    <label for="ansQ3">هتستخدم التطبيق تاني؟ وليه؟</label>
    <textarea id="ansQ3" data-ans="q3">${esc(a.q3||'')}</textarea>
    <div class="chips"><button class="primary" type="button" data-act="saveAnswers">${uiIcon('check')}حفظ الإجابات</button></div>
    ${ansMsg?`<div class="banner ok">${esc(ansMsg)}</div>`:''}
  </section>`;
}

/* أسئلة الملف كاملة (تظهر بس لما مفيش زيارة شغالة) */
function profileCard() {
  const kid = P.age === 'child';
  return `  <section class="card">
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
`;
}

/* ملخص ملف الزائر بعد ما يخلص الأسئلة: قراءة بس، والتعديل من زرار واحد */
function profileSummaryCard() {
  const needs = P.needs.length ? P.needs.map((n) => NEED_LABEL[n]).join('، ') : 'مفيش احتياجات خاصة';
  const prefs = PREF_LABEL.filter(([k]) => P.prefs[k]).map(([, l]) => l);
  return `<section class="card">
    <h2>ملفك</h2>
    <ul class="catrows">
      <li><span>الاحتياجات</span><b>${esc(needs)}</b></li>
      <li><span>العمر</span><b>${esc(AGE_LABEL[P.age])}</b></li>
      <li><span>الخلفية</span><b>${esc(BG_LABEL[P.bg])}</b></li>
      <li><span>الوقت</span><b>${esc(DUR_LABEL[P.duration] || P.duration + ' دقيقة')}</b></li>
      ${prefs.length ? `<li><span>تفضيلات</span><b>${esc(prefs.join('، '))}</b></li>` : ''}
    </ul>
    <div class="chips"><button class="sm" type="button" data-act="wizRestart">تعديل إجاباتي</button></div>
  </section>`;
}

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

  ${S ? profileSummaryCard() : profileCard()}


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

  ${S ? answersCard() : ''}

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
  const adapt = S ? { ...computeAdapt(), note: (S.adapt && S.adapt.note) || '' } : { note: '' };
  return `<header class="hero">
    <span class="kicker">الجولة</span>
    <h1>${esc(best.name)}</h1>
    <p class="sub">${live.on ? 'التتبع شغال' : 'التتبع متوقف'} • ${best.min} دقيقة (تقديري)</p>
    ${heroBand()}
  </header>

  ${adapt.note ? `<div class="banner ok"><b>التطبيق عدّل نفسه</b>${esc(adapt.note)}<div class="chips"><button class="sm" type="button" data-act="dismissAdapt">تمام</button></div></div>` : ''}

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
    ${assistBlock(target, c, best.list[targetIdx + 1], adapt)}
    <div class="chips">
      ${adapt.skip ? '' : `<button type="button" data-act="speak:${esc(target.name)}">${uiIcon('speaker')}اسمع</button>`}
      <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${(best.list[targetIdx + 1] || target).lat},${(best.list[targetIdx + 1] || target).lng}&travelmode=walking">${uiIcon('compass')}الاتجاهات</a>
      <button type="button" data-act="open:${esc(target.name)}">تفاصيل</button>
    </div>
  </section>

  ${adapt.linger ? `<div class="banner"><b>الوقت بيعدي</b>باقي ${best.list.filter((st) => !visited.has(st.name)).length} محطة. لو حابب تقصّر، اضغط الزرار ده.</div>
  <div class="chips"><button type="button" data-act="shorten">${uiIcon('walk')}قصّر المسار</button></div>` : ''}

  ${adapt.wander ? nearbyCard(best) : ''}

  <section class="card">
    <h2>موقعك على المسار</h2>
    ${mapSvg(best, pos || null, { compact: true })}
    ${MAP_LEGEND}
  </section>

  ${S?visitLogCard():''}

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

  ${S?'':'<div class="note">مفيش زيارة شغالة دلوقتي، فالملاحظات مش هتتحفظ. ابدأ زيارة من تبويب «تحرير».</div>'}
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
    <p class="src">الملاحظات بتتحفظ على جهازك بس، ومش بتتبعت لحد. وكل زائر له دفتر لوحده، فملاحظات زائر ما بتظهرش عند اللي بعده.</p>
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
  ${adminSessionsCard()}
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

/* ---------- الجلسات: البداية والمتابعة والتصدير ---------- */
const SURVEY_LABEL={good:'كانت مناسبة',tiring:'كانت متعبة',noisy:'كانت مزعجة أو مزدحمة',none:'بدون إجابة'};
const OV_LABEL=[['shorter','مسار أقصر'],['shade','ظل أكثر'],['quiet','هدوء أكثر'],['rest','نقاط راحة أكثر']];
let csvMsg='';

function profileSnap(){
  return {needs:[...P.needs],duration:P.duration,age:P.age,bg:P.bg,prefs:{...P.prefs},overrides:{...P.overrides},signals:{...P.signals},feedback:P.feedback};
}
/* تثبيت بيانات الزيارة الحالية في الجلسة (من غير ما تقفلها) */
function capture(){
  if(!S)return;
  S.profile=profileSnap();
  const c=ctx(),best=compute(c).best;
  const added=(c.modelAdded||[]).filter((n)=>!P.needs.includes(n));
  S.added=added;
  const base=P.needs.map((n)=>NEED_LABEL[n]||n);
  const bits=[base.length?base.join('، '):'بدون احتياج معلن'];
  if(added.length)bits.push('أضافها الموديل: '+added.map((n)=>NEED_LABEL[n]||n).join('، '));
  bits.push(AGE_LABEL[P.age]||'');
  bits.push(BG_LABEL[P.bg]||'');
  S.category=bits.filter(Boolean).join(' — ');
  S.route=best?best.name:'';
  S.notes=notes.map((n)=>({name:n.name,text:n.text,t:n.t}));
  S.survey=P.feedback||'none';
  S.measured=signalsSeen;
  S.behaviour=behaviourOf(S,best);
}
/* ---------- التخصيص أثناء الجولة: التطبيق يقرأ السلوك ويعدّل نفسه ---------- */
const ADAPT_LABEL={fast:'قصّر الشرح',skip:'عرض الصوت بدل النص',wander:'عرض المحطات القريبة',linger:'عرض تقصير المسار'};
function computeAdapt(){
  const out={fast:false,skip:false,wander:false,linger:false};
  if(!S)return out;
  const best=compute(ctx()).best;
  if(!best)return out;
  const list=best.list.map((st)=>st.name);
  const per=SS.stationMinutes(S,Date.now());
  const closed=per.filter((v,i)=>i<per.length-1||((S.visits||[])[i]&&S.visits[i].t1));
  const visited=[...new Set((S.visits||[]).map((v)=>v.name))];
  const opened=[...new Set((S.opens||[]).map((o)=>o.name))];
  const audio=(S.audio||[]).length;
  if(visited.length<2)return out;
  if(closed.length>=2&&best.min>0&&list.length){
    const avg=closed.reduce((a,b)=>a+b.sec,0)/60/closed.length;
    const ratio=avg/(best.min/list.length);
    if(ratio<0.7)out.fast=true;
    if(ratio>1.4)out.linger=true;
  }
  if(opened.length===0&&audio===0)out.skip=true;
  const outside=opened.filter((n)=>!list.includes(n)).length;
  if(outside>0||(S.backtracks||0)>=2)out.wander=true;
  return out;
}
function updateAdapt(){
  if(!S)return;
  const next=computeAdapt(),prev=S.adapt||{};
  const notes={
    skip:'حطيتلك زرار الصوت، عشان تسمع الشرح بدل ما تقرا.',
    fast:'قصّرتلك الشرح عشان بتحب تمشي بسرعة.',
    wander:'وريتك المحطات القريبة منك عشان تختار اللي يعجبك.',
    linger:'فيه زرار تحت تقصّر بيه باقي المسار لو الوقت ضيق.'
  };
  let note=prev.note||'';
  const ever={...(S.adaptEver||{})};
  ['fast','skip','wander','linger'].forEach((k)=>{if(next[k]){if(!prev[k])note=notes[k];ever[k]=true}});
  S.adapt={...next,note};
  S.adaptEver=ever;
  SS.saveActive(S);
}

/* صياغة عربية سليمة للأعداد */
const stWord=(n)=>n===1?'محطة واحدة':n===2?'محطتين':(n<=10?n+' محطات':n+' محطة');
const timeWord=(n)=>n===1?'مرة واحدة':n===2?'مرتين':(n<=10?n+' مرات':n+' مرة');

/* وصف سلوك الزائر بكلام عادي من اللي عمله في التطبيق */
function behaviourOf(sess, route){
  const list = route ? route.list.map((st) => st.name) : [];
  const visits = sess.visits || [];
  const per = SS.stationMinutes(sess, sess.end || Date.now());
  const closed = per.filter((v, i) => i < per.length - 1 || ((sess.visits || [])[i] && sess.visits[i].t1));
  const visited = [...new Set(visits.map((v) => v.name))];
  const opened = [...new Set((sess.opens || []).map((o) => o.name))];
  const audio = (sess.audio || []).length;
  const backs = sess.backtracks || 0;
  const finished = list.length > 0 && list.every((n) => visited.includes(n));
  const stoppedAt = finished ? '' : (visited.length ? visited[visited.length - 1] : '');
  const totalMin = Math.round(per.reduce((a, b) => a + b.sec, 0) / 60);
  const avg = closed.length ? Math.round((closed.reduce((a, b) => a + b.sec, 0) / 60 / closed.length) * 10) / 10 : null;
  let pace = 'مش مقاسة';
  if (avg != null && route && list.length && route.min > 0) {
    const ratio = avg / (route.min / list.length);
    pace = ratio < 0.7 ? 'سريعة' : ratio > 1.4 ? 'بطيئة' : 'معتادة';
  }
  let style = 'مش مقاس';
  if (opened.length || visits.length) {
    const outside = opened.filter((n) => !list.includes(n)).length;
    style = (outside > 0 || backs >= 2) ? 'مستكشف' : 'ماشي على الخط';
  }
  let reading = 'مش مقاس';
  if (visited.length) {
    if (opened.length === 0) reading = 'بيتخطى التفاصيل';
    else if (opened.length >= Math.ceil(visited.length / 2)) reading = 'بيقرا التفاصيل';
    else reading = 'بيقرا شوية';
  }
  const ever = sess.adaptEver || {};
  const adjust = Object.keys(ADAPT_LABEL).filter((k) => ever[k]).map((k) => ADAPT_LABEL[k]);
  const out = { text: '', pace, style, reading, finished, stoppedAt, totalMin, opened: opened.join(' ← '), openedCount: opened.length, audio, backs, avg, adjust: adjust.join('، ') };
  if (!visits.length && !opened.length && !audio) {
    out.text = 'مفيش سلوك متسجل في الزيارة دي.';
    return out;
  }
  const bits = [];
  if (visited.length) bits.push('زار ' + stWord(visited.length) + (list.length ? ' من ' + list.length : ''));
  if (avg != null) bits.push('قعد في المتوسط ' + (avg < 0.1 ? 'أقل من دقيقة' : avg + ' دقيقة') + ' في المحطة (' + (pace === 'سريعة' ? 'أسرع من التقدير' : pace === 'بطيئة' ? 'أبطأ من التقدير' : 'زي التقدير') + ')');
  bits.push(opened.length ? 'فتح تفاصيل ' + stWord(opened.length) : 'مفتحش تفاصيل أي محطة');
  if (audio) bits.push('سمع الصوت ' + timeWord(audio));
  if (backs) bits.push('رجع لورا ' + timeWord(backs));
  out.text = bits.join('، ') + (finished ? '، وكمّل المسار كله.' : (stoppedAt ? '، ووقف عند ' + stoppedAt + '.' : '.'));
  if (adjust.length) out.text += ' التطبيق عدّل نفسه في النص: ' + adjust.join('، ') + '.';
  return out;
}
function resetLiveState(){
  if(live.watch!=null){try{navigator.geolocation.clearWatch(live.watch)}catch(e){}}
  live.on=false;live.watch=null;live.pos=null;live.acc=null;live.msg='';live.arrived=[];live.current=null;
  live.log=[];live.sim=false;live.simStep=-1;live.near=null;live.samples=[];live.inside=null;
}
function startSession(num){
  S=SS.newSession(num);
  SS.saveActive(S);
  setNotesScope(S.id);
  P=blankProfile();signalsSeen=false;saveP();
  notes=[];noteSt=null;noteDraft='';noteEdit=null;noteMsg='';
  askDraft='';askRes=null;askAI=null;askNote='';askBusy=false;askSeq++;
  openStop=null;scKey=null;csvMsg='';ansMsg='';
  resetLiveState();
  try{store.set('montazah.noteSt',null)}catch(e){}
  screen='wizard';tab='visit';history.replaceState(null,'','#visit');
  render();window.scrollTo(0,0);
}
function resumeSession(){screen=null;render();window.scrollTo(0,0)}
function endSession(){
  if(!S)return;
  capture();
  S.end=Date.now();
  sessions=SS.saveSessions([...sessions,S]);
  SS.clearActive();S=null;
  setNotesScope('none');notes=[];noteSt=null;noteDraft='';noteEdit=null;
  resetLiveState();
  screen='start';render();window.scrollTo(0,0);
}
function sessionScreen(){
  if(screen==='resume'&&S){
    const when=SS.arDigits(SS.clock(S.start));
    const n=SS.arDigits(S.num);
    return `<div class="sesswrap">
      <div class="sesscard">
        <span class="kicker">زيارة شغالة</span>
        <h1>الزائر رقم ${n}</h1>
        <p class="muted">بدأت الساعة ${when}. تقدر تكمّل نفس الزيارة، أو تبدأ زيارة جديدة لو الزائر ده خلص.</p>
        <button class="primary wide" type="button" data-act="resumeSession">${uiIcon('play')}كمّل نفس الزيارة</button>
        <button class="wide" type="button" data-act="newSessionFromResume">ابدأ زيارة جديدة</button>
        <p class="src">لو بدأت زيارة جديدة، الزيارة الحالية هتتقفل وتتحفظ لوحدها في ملف الزيارات.</p>
      </div>
    </div>`;
  }
  const next=SS.nextNumber(sessions,S);
  return `<div class="sesswrap">
    <div class="sesscard">
      <span class="kicker">بداية زيارة</span>
      <h1>الزائر رقم كم؟</h1>
      <p class="muted">اكتب رقم الزائر، وبعدين اضغط ابدأ. كل زائر بيتحفظ في جلسة لوحده، ومفيش بيانات بتتنقل من زائر للي بعده.</p>
      <input id="sessNum" data-sessnum type="number" inputmode="numeric" min="1" step="1" value="${next}" autocomplete="off" aria-label="رقم الزائر">
      <button class="primary wide" type="button" data-act="startSession">${uiIcon('check')}ابدأ زيارة الزائر رقم <span data-sesslabel>${SS.arDigits(next)}</span></button>
      <p class="src">لو سيبتي الرقم زي ما هو، هنكمّل من آخر رقم لوحدنا.</p>
      ${isAdmin()?`<button class="ghost wide" type="button" data-act="skipSession">تحرير وتصدير من غير زيارة جديدة</button>`:''}
    </div>
  </div>`;
}
/* الشرح حسب اللي التطبيق لاحظه: اللي بيتخطى النص يلاقي الصوت الأول، واللي بيمشي بسرعة يلاقي كلام أقل */
function assistBlock(st, c, next, adapt) {
  const lines = assistLines(st, c, next);
  if (adapt && adapt.skip) {
    return `<div class="chips"><button class="primary" type="button" data-act="speak:${esc(st.name)}">${uiIcon('speaker')}اسمع الشرح</button></div>
      <details><summary>الشرح المكتوب</summary>${assistHtml(st, c, next, adapt.fast ? 2 : 4)}</details>`;
  }
  return assistHtml(st, c, next, adapt && adapt.fast ? 2 : 4);
}
function nearbyCard(best) {
  const visited = [...new Set(((S && S.visits) || []).map((v) => v.name))];
  const anchorName = visited.length ? visited[visited.length - 1] : best.list[0].name;
  const anchor = byName(anchorName);
  if (!anchor) return '';
  const inRoute = new Set(best.list.map((st) => st.name));
  const near = Object.values(STOPS).filter((st) => !inRoute.has(st.name))
    .map((st) => ({ st, d: Math.round(hav(anchor, st)) }))
    .sort((a, b) => a.d - b.d).slice(0, 3);
  if (!near.length) return '';
  return `<section class="card"><h2>محطات قريبة منك</h2>
    <p class="muted">إنت عند ${esc(anchorName)}. دي أقرب محطات مش على مسارك، لو حابب تخرج عنه.</p>
    <div class="tiles">${near.map(({ st, d }) => `<button class="tile" type="button" data-act="open:${esc(st.name)}"><b>${esc(st.name)}</b><span>${d} متر (من المخطط)</span></button>`).join('')}</div>
    <p class="src">المسافات من إحداثيات المخطط، غير مرصودة ميدانيًا.</p>
  </section>`;
}
function nextStationToMark(){
  const best=compute(ctx()).best;
  if(!best)return null;
  return best.list.find((st)=>!live.arrived.includes(st.name))||null;
}
/* ---------- أسئلة الملف: سؤال في كل صفحة ---------- */
const DUR_LABEL={60:'ساعة',120:'ساعتين',240:'نصف يوم'};
const PREF_LABEL=[['shade','ظل أكثر'],['quiet','هدوء أكثر'],['wc','قريب من دورة مياه'],['companion','معي مرافق']];
const WIZ=[
  {id:'needs',q:'محتاج إيه في الحديقة؟',hint:'تقدر تختار أكتر من حاجة. لو مفيش حاجة، اضغط «التالي».',multi:true,
   options:()=>NEEDS.map((n)=>({v:n.id,label:n.label}))},
  {id:'age',q:'حضرتك في أي سن؟',multi:false,
   options:()=>AGES.map((a)=>({v:a.value,label:a.label}))},
  {id:'bg',q:'إيه أقرب حاجة ليك؟',multi:false,
   options:()=>BGS.map((a)=>({v:a.value,label:a.label}))},
  {id:'dur',q:'هتقعد في الحديقة قد إيه؟',multi:false,
   options:()=>[[60,'ساعة'],[120,'ساعتين'],[240,'نصف يوم']].map(([v,l])=>({v:String(v),label:l}))},
  {id:'prefs',q:'تحب نراعي إيه في الطريق؟',hint:'تقدر تختار أكتر من حاجة، أو تضغط «التالي».',multi:true,
   options:()=>PREF_LABEL.map(([v,l])=>({v,label:l}))}
];
function wizSelected(step,v){
  if(step.id==='needs')return P.needs.includes(v);
  if(step.id==='prefs')return !!P.prefs[v];
  if(step.id==='age')return P.age===v;
  if(step.id==='bg')return P.bg===v;
  if(step.id==='dur')return String(P.duration)===String(v);
  return false;
}
function wizardHtml(){
  const i=S.wizStep==null?0:S.wizStep;
  if(i>=WIZ.length)return categoryHtml();
  const st=WIZ[i];
  return `<div class="wizwrap">
    <div class="sesscard">
      <div class="wizbar" aria-hidden="true">${WIZ.map((x,k)=>`<i class="${k<=i?'on':''}"></i>`).join('')}</div>
      <span class="kicker">سؤال ${SS.arDigits(i+1)} من ${SS.arDigits(WIZ.length)}</span>
      <h1 class="wizq">${esc(st.q)}</h1>
      ${st.hint?`<p class="wizhint">${esc(st.hint)}</p>`:''}
      <div class="wizopts">
        ${st.options().map((o)=>`<button type="button" data-act="wiz:${esc(o.v)}" aria-pressed="${wizSelected(st,o.v)}">${o.icon?`<span class="wemoji">${o.icon}</span>`:''}<span>${esc(o.label)}</span></button>`).join('')}
      </div>
      <div class="wizfoot">
        ${i>0?`<button class="ghost" type="button" data-act="wizBack">رجوع</button>`:(S.wizDone?`<button class="ghost" type="button" data-act="wizCancel">إلغاء</button>`:'')}
        ${st.multi?`<button class="primary" type="button" data-act="wizNext">التالي</button>`:''}
      </div>
    </div>
  </div>`;
}
function uiInfo(){
  if(P.age==='child')return {name:'واجهة الأطفال',note:'محتوى أبسط وألوان مبهجة وخط أكبر.'};
  if(P.age==='senior'||P.needs.includes('vision'))return {name:'واجهة بخط كبير',note:'خط أكبر وأزرار أكبر، عشان تكون أوضح.'+(P.needs.includes('vision')?' وفيها قراءة صوتية.':'')};
  return {name:'الواجهة العادية',note:'محتوى واضح بخط مريح.'};
}
function categoryHtml(){
  const ui=uiInfo();
  const needTxt=P.needs.length?P.needs.map((n)=>NEED_LABEL[n]).join('، '):'مفيش احتياجات خاصة';
  return `<div class="wizwrap">
    <div class="sesscard">
      <div class="wizbar" aria-hidden="true">${WIZ.map(()=>'<i class="on"></i>').join('')}</div>
      <span class="kicker">التصنيف</span>
      <h1>واجهتك جاهزة</h1>
      <p class="catline">${esc(ui.name)}</p>
      <p class="muted">${esc(ui.note)}</p>
      <p class="src">إنت في الفئة دي: ${esc(needTxt)} — ${esc(AGE_LABEL[P.age])}.</p>
      <button class="primary wide" type="button" data-act="wizDone">${uiIcon('play')}افتح واجهتي</button>
      <div class="wizfoot"><button class="ghost" type="button" data-act="wizBack">رجوع</button></div>
    </div>
  </div>`;
}
function wizNext(){
  if(!S)return;
  S.wizStep=(S.wizStep==null?0:S.wizStep)+1;
  SS.saveActive(S);
  render();window.scrollTo(0,0);
}

function visitLogCard(){
  const list=SS.stationMinutes(S,Date.now());
  const total=Math.round(list.reduce((a,b)=>a+b.sec,0)/60);
  const nxt=nextStationToMark();
  return `<section class="card">
    <h2>سجل الزيارة</h2>
    <p class="muted">كل محطة بتتسجل بوقتها لما تضغط الزرار ده، أو لوحدها مع التتبع.</p>
    ${nxt?`<div class="chips"><button class="primary wide" type="button" data-act="hereNow">${uiIcon('pin')}وصلت: ${esc(nxt.name)}</button></div>`
      :'<p class="muted">كل محطات المسار اتسجلت.</p>'}
    ${list.length?`<ul class="vlist">${list.map((v)=>`<li><b>${esc(v.name)}</b><span class="vt">${SS.arDigits(SS.clock(v.t0))} • ${v.sec<60?'أقل من دقيقة':SS.arDigits(SS.mins(v.sec))+' دقيقة'}</span></li>`).join('')}</ul>
      <p class="muted">إجمالي الوقت في المحطات: ${SS.arDigits(total)} دقيقة.</p>
      <div class="chips"><button class="sm" type="button" data-act="undoVisit">مسح آخر تسجيل</button></div>`
      :'<p class="muted">لسه مفيش محطات متسجلة في الزيارة دي.</p>'}
  </section>`;
}
function adminSessionsCard(){
  const all=[...sessions,...(S?[S]:[])];
  const rows=all.map((x)=>`<tr><td>${SS.arDigits(x.num)}</td><td>${SS.arDigits(SS.clock(x.start))}</td><td>${x.end?SS.arDigits(SS.clock(x.end)):'شغالة'}</td><td>${SS.arDigits((x.visits||[]).length)}</td></tr>`).join('');
  return `<section class="card">
    <h2>بيانات الزيارات</h2>
    <p class="muted">كل زائر في صف لوحده. الملف اللي هينزل بيفتح في إكسل، والعربي فيه سليم.</p>
    <div class="chips"><button class="primary wide" type="button" data-act="exportCsv">${uiIcon('download')}تنزيل ملف الزيارات (${SS.arDigits(all.length)})</button></div>
    ${csvMsg?`<div class="banner ok">${esc(csvMsg)}</div>`:''}
    ${S?`<p>الزيارة الشغالة: الزائر رقم <b>${SS.arDigits(S.num)}</b>، بدأت ${SS.arDigits(SS.clock(S.start))}.</p>
      <div class="chips"><button type="button" data-act="endSession">إنهاء الزيارة والانتقال للزائر اللي بعده</button></div>`
      :`<p class="muted">مفيش زيارة شغالة دلوقتي.</p>
      <div class="chips"><button class="primary" type="button" data-act="newVisit">ابدأ زيارة زائر جديد</button></div>`}
    ${all.length?`<table class="tbl"><thead><tr><th>الزائر</th><th>بدأت</th><th>انتهت</th><th>محطات</th></tr></thead><tbody>${rows}</tbody></table>
      <details><summary>الوصف السلوكي لكل زائر</summary><ul class="behlist">${all.map((x)=>{const b=x.behaviour||behaviourOf(x,x===S?compute(ctx()).best:null);return `<li><b>زائر ${SS.arDigits(x.num)}:</b> ${esc(b.text)}</li>`}).join('')}</ul></details>
      <div class="chips"><button class="sm warn" type="button" data-act="wipeSessions">مسح كل الزيارات المحفوظة</button></div>`:''}
    <p class="src">الملف بيتنزل على الجهاز باسم فيه تاريخ اليوم، وبيفتح على طول في إكسل.</p>
  </section>`;
}
function exportCsv(){
  if(S)capture();
  const all=[...sessions,...(S?[S]:[])].sort((a,b)=>(a.num-b.num)||(a.start-b.start));
  if(!all.length){csvMsg='';alert('لسه مفيش زيارات متسجلة.');return}
  const now=Date.now();
  const rows=all.map((x)=>{
    const p=x.profile||{};
    const list=SS.stationMinutes(x,x.end||now);
    const totalMin=Math.round(list.reduce((a,b)=>a+b.sec,0)/60);
    const prefs=[];
    if(p.prefs){if(p.prefs.shade)prefs.push('ظل أكثر');if(p.prefs.quiet)prefs.push('هدوء أكثر');if(p.prefs.wc)prefs.push('قريب من دورة مياه');if(p.prefs.companion)prefs.push('معي مرافق')}
    const ov=[];
    if(p.overrides)OV_LABEL.forEach(([k,l])=>{if(p.overrides[k])ov.push(l)});
    const sig=x.measured&&p.signals?`سرعة ${p.signals.speed}، توقفات ${p.signals.stops}، رجوع عن المسار ${p.signals.backtracks}، بقاء ${p.signals.dwell}`:'بدون قياس (التتبع متوقف)';
    const b=x.behaviour||{opened:'',openedCount:'',audio:'',backs:'',finished:'',stoppedAt:'',text:'مفيش سلوك متسجل',pace:'مش مقاسة',style:'مش مقاس',reading:'مش مقاس'};
    return [
      x.num,
      SS.dayStamp(x.start),
      SS.clock(x.start),
      x.end?SS.clock(x.end):'',
      x.end?Math.round((x.end-x.start)/60000):'',
      x.end?'منتهية':'شغالة',
      (p.needs||[]).map((n)=>NEED_LABEL[n]||n).join('، '),
      (x.added||[]).map((n)=>NEED_LABEL[n]||n).join('، '),
      AGE_LABEL[p.age]||'',
      BG_LABEL[p.bg]||'',
      p.duration||'',
      prefs.join('، '),
      ov.join('، '),
      x.category||'',
      x.route||'',
      list.length,
      list.map((m)=>m.name).join(' ← '),
      list.map((m)=>m.name+': '+SS.mins(m.sec)+' د').join('، '),
      totalMin,
      b.opened||'',
      b.openedCount==null?'':b.openedCount,
      b.audio==null?'':b.audio,
      b.backs==null?'':b.backs,
      b.finished==null?'':(b.finished?'أيوه':'لأ'),
      b.stoppedAt||'',
      b.text||'',
      b.pace||'',
      b.style||'',
      b.reading||'',
      b.adjust||'مفيش تعديل',
      (x.notes||[]).map((n)=>n.name+': '+n.text).join(' | '),
      (x.notes||[]).length,
      SURVEY_LABEL[x.survey||'none']||'',
      (x.answers&&x.answers.q1)||'',
      (x.answers&&x.answers.q2)||'',
      (x.answers&&x.answers.q3)||'',
      sig
    ];
  });
  const headers=['رقم الزائر','التاريخ','وقت البداية','وقت النهاية','المدة (دقيقة)','الحالة','الاحتياجات المعلنة','احتياجات أضافها الموديل','الفئة العمرية','الخلفية','الوقت المتاح (دقيقة)','التفضيلات','قرارات الزائر الأخيرة','التصنيف','المسار','عدد المحطات المزارة','المحطات المزارة','الدقائق عند كل محطة','إجمالي دقائق المحطات','المحطات اللي فتح تفاصيلها','عدد فتح التفاصيل','عدد مرات سماع الصوت','عدد الرجوع لورا','كمّل المسار؟','وقف عند','الوصف السلوكي','الوتيرة','الأسلوب','القراءة','التعديلات في النص','ملاحظات الدفتر','عدد الملاحظات','الاستبيان بعد الجولة','سؤال ١: ليه اخترت كده','سؤال ٢: إيه اللي كان مش واضح','سؤال ٣: هتستخدمه تاني وليه','إشارات التتبع (GPS)'];
  SS.downloadText(SS.csvText(headers,rows),'montazah-visits-'+SS.dayStamp(Date.now())+'.csv');
  csvMsg='اتنزل ملف الزيارات ('+SS.arDigits(all.length)+' صف). هتلاقيه في مجلد التنزيلات على الجهاز.';
  render();
}

/* ---------- render ---------- */
let lastTab = null;
function render() {
  if (screen) { document.getElementById('app').innerHTML = (screen === 'wizard' && S) ? wizardHtml() : sessionScreen(); return; }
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
    /* ---------- الجلسات ---------- */
    case 'startSession': {
      const el = document.querySelector('[data-sessnum]');
      const n = parseInt(el ? el.value : '', 10);
      startSession(Number.isFinite(n) && n > 0 ? n : SS.nextNumber(sessions, S));
      return;
    }
    case 'resumeSession': resumeSession(); return;
    case 'wiz': {
      if (!S) return;
      const st = WIZ[S.wizStep == null ? 0 : S.wizStep];
      if (!st) return;
      if (st.id === 'needs') P.needs = P.needs.includes(x) ? P.needs.filter((n) => n !== x) : [...P.needs, x];
      else if (st.id === 'prefs') P.prefs[x] = !P.prefs[x];
      else if (st.id === 'age') P.age = x;
      else if (st.id === 'bg') P.bg = x;
      else if (st.id === 'dur') P.duration = Number(x);
      saveP();
      if (st.multi) { render(); return; }
      wizNext(); return;
    }
    case 'wizNext': wizNext(); return;
    case 'wizBack': {
      if (!S) return;
      S.wizStep = Math.max(0, (S.wizStep == null ? 0 : S.wizStep) - 1);
      SS.saveActive(S); render(); window.scrollTo(0, 0); return;
    }
    case 'wizDone': {
      if (!S) return;
      S.wizStep = null; S.wizDone = true; SS.saveActive(S);
      screen = null; tab = 'visit'; history.replaceState(null, '', '#visit');
      render(); window.scrollTo(0, 0); return;
    }
    case 'wizCancel': {
      if (!S) return;
      S.wizStep = null; SS.saveActive(S);
      screen = null; tab = 'visit'; history.replaceState(null, '', '#visit');
      render(); window.scrollTo(0, 0); return;
    }
    case 'saveAnswers': {
      if (!S) return;
      const vals = {};
      document.querySelectorAll('[data-ans]').forEach((el) => { vals[el.dataset.ans] = el.value.trim(); });
      S.answers = { q1: vals.q1 || '', q2: vals.q2 || '', q3: vals.q3 || '' };
      SS.saveActive(S);
      ansMsg = 'اتحفظت الإجابات.';
      render(); return;
    }
    case 'dismissAdapt': {
      if (!S) return;
      S.adapt = { ...(S.adapt || {}), note: '' };
      SS.saveActive(S); render(); return;
    }
    case 'shorten': {
      P.overrides.shorter = true; saveP();
      if (S) { S.adapt = { ...(S.adapt || {}), note: 'قصّرت المسار عشان تخلص في وقتك.' }; SS.saveActive(S); }
      render(); return;
    }
    case 'wizRestart': {
      if (!S) return;
      S.wizStep = 0; SS.saveActive(S);
      screen = 'wizard'; render(); window.scrollTo(0, 0); return;
    }
    case 'skipSession': screen = null; tab = 'edit'; history.replaceState(null, '', '#edit'); render(); window.scrollTo(0, 0); return;
    case 'newVisit': screen = 'start'; render(); window.scrollTo(0, 0); return;
    case 'newSessionFromResume':
    case 'endSession': {
      if (!t.dataset.confirm) { t.dataset.confirm = '1'; t.textContent = 'متأكد؟ اضغط تاني'; return; }
      endSession(); return;
    }
    case 'exportCsv': exportCsv(); return;
    case 'wipeSessions': {
      if (!t.dataset.confirm) { t.dataset.confirm = '1'; t.textContent = 'متأكد؟ اضغط تاني'; return; }
      sessions = SS.saveSessions([]); csvMsg = ''; render(); return;
    }
    case 'hereNow': {
      if (!S) return;
      const target = nextStationToMark();
      if (!target) return;
      live.arrived.push(target.name);
      live.current = null;
      SS.markVisit(S, target.name);
      SS.saveActive(S);
      updateAdapt();
      render(); return;
    }
    case 'undoVisit': {
      if (!S) return;
      SS.undoVisit(S); SS.saveActive(S);
      if (live.arrived.length) live.arrived.pop();
      render(); return;
    }
    case 'need': P.needs = P.needs.includes(x) ? P.needs.filter((n) => n !== x) : [...P.needs, x]; break;
    case 'age': P.age = x; break;
    case 'bg': P.bg = x; break;
    case 'dur': P.duration = Number(x); break;
    case 'pref': P.prefs[x] = !P.prefs[x]; break;
    case 'ov': P.overrides[x] = !P.overrides[x]; break;
    case 'fb': P.feedback = x; break;
    case 'regen': P.signals = { speed: ['بطيئة', 'متوسطة', 'سريعة'][Math.floor(Math.random() * 3)], stops: 1 + Math.floor(Math.random() * 5), backtracks: Math.floor(Math.random() * 4), dwell: Math.random() > .5 ? 'طويلة' : 'قصيرة' }; break;
    case 'open': {
      const wasOpen = openStop === x;
      openStop = wasOpen ? null : x;
      if (!wasOpen && S) {
        if (!Array.isArray(S.opens)) S.opens = [];
        S.opens.push({ name: x, t: Date.now() });
        const idx = best ? best.list.findIndex((st) => st.name === x) : -1;
        if (idx >= 0) {
          if (S.maxIdx != null && idx < S.maxIdx) S.backtracks = (S.backtracks || 0) + 1;
          S.maxIdx = Math.max(S.maxIdx == null ? idx : S.maxIdx, idx);
        }
        SS.saveActive(S);
        updateAdapt();
      }
      break;
    }
    case 'speak': {
      if (S) { (S.audio = S.audio || []).push({ name: x, t: Date.now() }); SS.saveActive(S); updateAdapt(); }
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
      if (!S) { noteMsg = 'مفيش زيارة شغالة، فالملاحظة مش هتتحفظ. ابدأ زيارة الأول.'; render(); return; }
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
  if (el.dataset.ans != null && S) {
    if (!S.answers) S.answers = { q1: '', q2: '', q3: '' };
    S.answers[el.dataset.ans] = el.value;
    if (el.tagName === 'TEXTAREA') SS.saveActive(S);
  }
  if (el.dataset.sessnum != null) {
    const lab = document.querySelector('[data-sesslabel]');
    const v = (el.value || '').trim();
    if (lab) lab.textContent = SS.arDigits(v || SS.nextNumber(sessions, S));
  }
});
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (el && el.dataset && el.dataset.askin != null && e.key === 'Enter') { e.preventDefault(); runAsk(el.value); }
  if (el && el.dataset && el.dataset.sessnum != null && e.key === 'Enter') {
    e.preventDefault();
    const n = parseInt(el.value, 10);
    startSession(Number.isFinite(n) && n > 0 ? n : SS.nextNumber(sessions, S));
  }
});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
render();
