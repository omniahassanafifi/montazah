import * as L from './logic.js';
import { modelStatus, classify, classifyRules } from './model.js';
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
    Object.assign(STOPS[k],d);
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
const PLAN_VIEW={x:1120,y:40,w:1760,h:1500};
function mapSvg(route,here){
  const pts=route.list;
  const inRoute=new Set(pts.map(p=>p.name));
  const others=Object.values(STOPS).filter(s=>!inRoute.has(s.name));
  const sw=PLAN_VIEW.w/60;
  return `<svg class="map" viewBox="${PLAN_VIEW.x} ${PLAN_VIEW.y} ${PLAN_VIEW.w} ${PLAN_VIEW.h}" role="img" aria-label="خريطة تخطيطية للمسار مبنية على مخطط الموقع العام 2014">
  <rect x="${PLAN_VIEW.x}" y="${PLAN_VIEW.y}" width="${PLAN_VIEW.w}" height="${PLAN_VIEW.h}" fill="#eef4f0"/>
  ${others.map(s=>{const [x,y]=s.planPos;return `<g><circle cx="${x}" cy="${y}" r="${sw*0.4}" fill="#c6cfc9"/><text x="${x}" y="${y+sw*0.75}" text-anchor="middle" font-size="${sw*0.5}" fill="#7d8a83">${esc(s.name)}</text></g>`}).join('')}
  <polyline points="${pts.map(p=>p.planPos.join(',')).join(' ')}" fill="none" stroke="#7aa89a" stroke-width="${sw*0.35}" stroke-linejoin="round" stroke-dasharray="${sw*0.9} ${sw*0.5}"/>
  ${SERVICES.map(s=>{const [x,y]=s.planPos;return `<g><circle cx="${x}" cy="${y}" r="${sw*0.42}" fill="${s.kind==='wc'?'#b7a44a':s.kind==='aid'?'#4a7ab7':'#8d83b8'}"/><text x="${x}" y="${y+sw*0.16}" text-anchor="middle" font-size="${sw*0.5}" fill="#fff">${s.kind==='wc'?'WC':s.kind==='aid'?'+':'P'}</text></g>`}).join('')}
  ${pts.map((p,i)=>{const [x,y]=p.planPos;const done=live.arrived.includes(p.name);return `<g><circle cx="${x}" cy="${y}" r="${sw*0.75}" fill="${done?'#3d7a6a':'#fff'}" stroke="#3d7a6a" stroke-width="${sw*0.14}"/><text x="${x}" y="${y+sw*0.26}" text-anchor="middle" font-size="${sw*0.62}" fill="${done?'#fff':'#3d7a6a'}">${i+1}</text></g>`}).join('')}
  ${here?(()=>{const [x,y]=llToPlan(here);return `<circle cx="${x}" cy="${y}" r="${sw*0.5}" fill="#e0662a" stroke="#fff" stroke-width="${sw*0.12}"/>`})():''}</svg>
  <p class="muted">خريطة تخطيطية مواضعها من مخطط الموقع العام (كتاب عوض 2014، ص100-101) وليست بمقياس رسمي. الدوائر المرقمة محطات المسار، وWC دورات مياه، و+ إسعافات أولية، وP انتظار سيارات، والنقطة البرتقالية موقعك التقريبي.</p>`;
}
function assistHtml(st,c,next){return `<ul>${assistLines(st,c,next).map(a=>`<li><b>${esc(a.label)}:</b> ${esc(a.text)}</li>`).join('')}</ul>`}
function routeHtml(r,c,showAssist){
  const kid=c.age==='child';
  return `<p class="muted">المدة نحو ${r.min} دقيقة (تقديري) من ${c.duration} متاحة • المسافة نحو ${r.dist} متر (تقديري) • ${restShort(r.rest)}</p>
  ${r.list.map((st,i)=>`<div class="row"><b>${ARABIC_NUMBERS[i]} ${esc(st.name)}</b><span class="muted">${esc(st.note)}، ${minText(st.min)}${tagsFor(st,c)?'، '+esc(tagsFor(st,c)):''}</span>
   <span class="src">المصدر: ${esc(st.src)}</span>
   ${showAssist?`<div class="chips"><button type="button" aria-pressed="${openStop===st.name}" data-act="open:${esc(st.name)}">${kid?'🔍 اكتشف':c.needs.has('vision')?'صف لي المشهد':'ماذا أعرف عن المحطة؟'}</button><button type="button" data-act="speak:${esc(st.name)}">🔊 اسمع</button></div>${openStop===st.name?assistHtml(st,c,r.list[i+1]):''}`:''}</div>`).join('')}`;
}
function unitsHtml(units){return units.map(u=>`<div class="row"><b>${esc(u.unit)}: ${esc(u.reading)}</b><span class="muted">الاستنتاج: ${esc(u.inference)}. الأثر: ${esc(u.effect)}.</span></div>`).join('')}

/* ---------- model layer (v0 rules / trained tree) ---------- */
function modelLine(){
  const s=modelStatus();
  if(s.active.kind==='tree'){
    const m=s.active.meta||{};
    const bits=['الموديل النشط: مدرَّب — شجرة قرار، نسخة '+s.active.version];
    if(m.nCases)bits.push(m.nCases+' حالة');
    if(m.accuracy!=null)bits.push('دقة '+Math.round(m.accuracy*100)+'%');
    if(m.trainedAt)bits.push('تدريب '+m.trainedAt);
    return bits.join('، ')+'.';
  }
  return 'الموديل النشط: v0 — القواعد المكتوبة. لسه مفيش موديل مدرَّب على بيانات حقيقية.';
}
function needNames(list){return list&&list.length?list.map(n=>NEED_LABEL[n]).join('، '):'لا شيء';}
function modelCard(){
  const s=modelStatus();
  const rows=Object.keys(SCENARIOS).map(k=>{
    const sc=SCENARIOS[k];
    const base={needs:sc.needs,duration:sc.duration,age:sc.age,bg:sc.bg,prefs:sc.prefs,signals:sc.signals,feedback:'none'};
    const r=classifyRules(base),a=classify(base);
    return `<div class="row"><b>${esc(sc.title)}</b><span class="muted">القواعد: ${esc(needNames(r.added))} — الموديل النشط: ${esc(needNames(a.added))}</span></div>`;
  }).join('');
  return `<div class="card"><h2>طبقة الموديل</h2>
  <p>${esc(modelLine())}</p>
  <p class="muted">الموديل ياخد إجابات الزائر. وياخد كمان اللي التطبيق رصده من سلوكه: السرعة، عدد التوقفات، الرجوع عن المسار، مدة البقاء عند المحطة. ويطلع منه احتياجات الزائر. بعد كده قواعد التوجيه تختار المسار.</p>
  ${s.active.kind==='rules'?'<p class="muted">دلوقتي الموديل هو القواعد نفسها مكتوبة بالكود (v0). ثابتة ومعلنة، وتقدر اللجنة تراجعها سطر سطر.</p>':'<p class="muted">الموديل النشط شجرة قرار مدرَّبة على حالات حقيقية. والقواعد ما زالت موجودة، وهي خط الأساس اللي بنقارن بيه.</p>'}
  <p class="muted">بعد الزيارة الميدانية، شجرة قرار مدرَّبة تتحمّل من ملف <b>trained.js</b>. التطبيق يستخدمها بدل القواعد من غير تغيير أي كود. ولو الملف فاضي أو فيه خطأ، يرجع للقواعد لوحده.</p>
  <p class="muted">الشجرة بتتدرب على حالات معلَّمة: كل زائر وتصنيفه الصح اللي إنت أو الخبراء كتبتوه.</p>
  <p class="muted">قاعدة أمان: الموديل يضيف احتياجًا، ولا يشيل احتياجًا أعلنه الزائر بنفسه.</p>
  <h3>نفس الحالات: القواعد مقابل الموديل النشط</h3>${rows}
  ${s.active.kind==='rules'?'<p class="muted">الموديل النشط هو القواعد نفسها، فالسطرين متطابقين. بعد تحميل شجرة مدرَّبة هيختلفوا، والفرق هو اللي يُقاس.</p>':''}
  <p class="src">مدخلات الموديل: ${esc(s.features.map(f=>f.label).join('، '))}</p></div>`;
}

const SRC_BANNER='أسماء المحطات وتوزيعها من مخطط الموقع العام في كتاب «المنتزه: القصور والحدائق الملكية» (محمد عوض، مكتبة الإسكندرية، 2014، ص100-101). المخطط تخطيطي وليس بمقياس، وقد يسبق أعمال التطوير التي بدأت نحو 2020. كل خصائص الإتاحة (تمهيد، سلالم، ظل، هدوء) افتراضية لحين الرصد الميداني.';

function viewVisit(){
  const c=ctx(),res=compute(c),kid=P.age==='child';
  const extraNeeds=(c.modelAdded||[]).filter(n=>!P.needs.includes(n));
  const learned=[...P.needs.map(n=>NEED_LABEL[n]),...extraNeeds.map(n=>NEED_LABEL[n]+' (من السلوك أو العمر)')];
  return `<h1>${kid?'مغامرة حديقة المنتزه 🌿':'الإتاحة الشاملة في حديقة المنتزه'}</h1>
  <div class="banner">${surveyedCount()===0?SRC_BANNER+' إحداثيات المحطات مستنتجة من المخطط ولم تُرصد ميدانيًا بعد، ودقتها قد تتجاوز 100 متر.':`${surveyedCount()} من ${Object.keys(STOPS).length} محطات لها إحداثيات مرصودة ميدانيًا.`}</div>
  <div class="card"><h2>${kid?'احكيلنا عنك! 🌟':'من أنت وماذا تحتاج؟'}</h2><p class="muted">لا يُطلب اسم ولا تشخيص. ملفك يُحفظ على جهازك فقط.</p>
  <div class="chips">${NEEDS.map(n=>chip((kid?EMOJI[n.id]+' ':'')+n.label,P.needs.includes(n.id),'need:'+n.id)).join('')}</div>
  <label>الفئة العمرية</label><div class="chips">${AGES.map(a=>chip(a.label,P.age===a.value,'age:'+a.value)).join('')}</div>
  <label>الخلفية</label><div class="chips">${BGS.map(a=>chip(a.label,P.bg===a.value,'bg:'+a.value)).join('')}</div>
  <label>مدة الزيارة</label><div class="chips">${[[60,'ساعة'],[120,'ساعتان'],[240,'نصف يوم']].map(([v,l])=>chip(l,P.duration===v,'dur:'+v)).join('')}</div>
  <label>تفضيلات</label><div class="chips">${chip('ظل أكثر',P.prefs.shade,'pref:shade')}${chip('هدوء أكثر',P.prefs.quiet,'pref:quiet')}${chip('قريب من دورة مياه',P.prefs.wc,'pref:wc')}${chip('معي مرافق',P.prefs.companion,'pref:companion')}</div></div>
  <div class="card"><h2>تحليل الوحدات السلوكية</h2><p class="muted">أثناء المشي بالـGPS تُحدَّث السرعة ومدة البقاء من حركتك الفعلية. التوقفات والرجوع عن المسار ما زالت قيمًا تجريبية.</p>
  ${kid?'<p>بنلاحظ بسرعة مشيك وبتوقف قد إيه، وبنختار لك مغامرة تناسبك.</p>':unitsHtml(analyzeSignals(P.signals,P.age))}
  ${kid?'':`<p class="muted">${esc(modelLine())}</p>`}
  <div class="chips"><button type="button" data-act="regen">إعادة توليد الإشارات (تجريبي)</button></div>
  <p><b>ملف الزائر:</b> ${esc(learned.length?learned.join('، '):'بدون احتياجات محددة')}؛ ${AGE_LABEL[P.age]}؛ ${BG_LABEL[P.bg]}</p></div>
  <div class="card"><h2>${kid?'مغامرتك المقترحة 🗺️':'المسار المقترح'}</h2>
  ${res.best?`<h3>${esc(res.best.name)}</h3>${routeHtml(res.best,c,true)}<h3>لماذا هذا المسار؟</h3><ul>${reasonsFor(res.best,c).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
  <div class="chips"><button class="primary" type="button" data-act="goLive">▶ ابدأ الجولة بالـGPS</button></div>`:'<p>لا يوجد مسار مطابق بالكامل. يعرض التطبيق أقرب بديل ويطلب تأكيدك.</p>'}
  ${res.excluded.length?`<div class="banner"><b>بدائل استبعدناها</b><ul>${res.excluded.map(x=>`<li>${esc(x.route.name)}: ${esc(x.why)} (افتراضي)</li>`).join('')}</ul></div>`:''}</div>
  <div class="card"><h2>${kid?'عجبتك الرحلة؟ 😊':'بعد الجولة: استبيان قصير'}</h2><p class="muted">إجابتك تُحدّث ملفك على الجهاز وتغيّر توصية الزيارة القادمة.</p>
  <div class="chips">${chip(kid?'😀 حلوة':'كانت مناسبة',P.feedback==='good','fb:good')}${chip(kid?'😮‍💨 تعبت':'كانت متعبة',P.feedback==='tiring','fb:tiring')}${chip(kid?'🙉 دوشة':'كانت مزعجة أو مزدحمة',P.feedback==='noisy','fb:noisy')}${chip('مسح الإجابة',false,'fb:none')}</div>
  ${P.feedback!=='none'&&res.best?`<p>المسار الموصى به للزيارة القادمة: <b>${esc(res.best.name)}</b></p>`:''}</div>
  <div class="card"><h2>قرارك الأخير</h2><div class="chips">${[['shorter','مسار أقصر'],['shade','ظل أكثر'],['quiet','هدوء أكثر'],['rest','نقاط راحة أكثر']].map(([k,l])=>chip(l,P.overrides[k],'ov:'+k)).join('')}</div><p class="muted">الإشارات تقترح فقط، والقرار الأخير لك.</p></div>`;
}

function viewLive(){
  const c=ctx(),best=compute(c).best;
  if(!best)return '<div class="card">لا يوجد مسار مقترح. عدّل ملفك أولًا من تبويب الزيارة.</div>';
  const pos=live.sim&&live.simStep>=0?best.list[live.simStep]:live.pos;
  const near=pos?nearestServices(pos):null;
  const cur=live.current!=null?best.list[live.current]:null;
  return `<h1>الجولة بالموقع الحقيقي</h1>
  <div class="banner ${surveyedCount()?'ok':''}">${surveyedCount()===0?'تنبيه: إحداثيات المحطات مستنتجة من مخطط 2014 التخطيطي (غير المضبوط بمقياس) ولم تُرصد ميدانيًا، فلن يتطابق الوصول مع الحديقة الفعلية قبل ضبطها من تبويب «تحرير» أثناء الزيارة الميدانية.':`${surveyedCount()} من ${Object.keys(STOPS).length} محطات مرصودة ميدانيًا.`}</div>
  <div class="card"><div class="chips">${live.on?'<button class="warn" type="button" data-act="stopLive">■ إيقاف التتبع</button>':'<button class="primary" type="button" data-act="startLive">📍 ابدأ التتبع بالـGPS</button>'}
  <button type="button" data-act="toggleSpeak" aria-pressed="${speak}">🔊 قراءة صوتية</button></div>
  <p class="muted">${esc(live.msg||'اضغط ابدأ ووافق على إذن الموقع. يعمل التتبع والتطبيق مفتوح على الشاشة.')}</p>
  ${mapSvg(best,live.pos&&!live.sim?live.pos:(live.sim&&pos?pos:null))}</div>
  ${cur?`<div class="card arrive"><h2>📍 وصلت إلى ${esc(cur.name)}</h2>${assistHtml(cur,c,best.list[live.current+1])}<div class="chips"><button type="button" data-act="speak:${esc(cur.name)}">🔊 أعد القراءة</button><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${(best.list[live.current+1]||cur).lat},${(best.list[live.current+1]||cur).lng}&travelmode=walking">🧭 افتح الاتجاهات في خرائط جوجل</a></div></div>`:''}
  ${near?`<div class="card"><h2>أقرب الخدمات</h2>${Object.entries(near).map(([k,v])=>`<div class="row"><b>${KIND_LABEL[k]}</b><span class="muted">${esc(v.s.name)}، نحو ${v.d} متر (إحداثيات من المخطط، غير مرصودة)، نحو ${Math.max(1,Math.round(v.d/60))} دقيقة مشيًا</span> <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${v.s.lat},${v.s.lng}&travelmode=walking">اتجاهات</a></div>`).join('')}</div>`:''}
  <div class="card"><h2>اختبار بدون الذهاب للحديقة</h2><p class="muted">يحاكي الوصول لكل محطة ليظهر الشرح والخدمات.</p>
  <div class="chips"><button type="button" data-act="simNext">${live.simStep<0?'▶ محاكاة: ابدأ المشي':live.simStep+1>=best.list.length?'↺ ابدأ من جديد':'🚶 محاكاة: وصلت للمحطة التالية'}</button></div></div>
  ${live.arrived.length?`<div class="card"><h2>سجل الجولة</h2><p>المحطات التي وصلتها: ${live.arrived.map(esc).join('، ')}</p><div class="chips"><button type="button" data-act="resetLive">مسح السجل</button></div></div>`:''}`;
}

function viewCommittee(){
  const sc=scKey?SCENARIOS[scKey]:null;let body='';
  if(sc){const cx=scenarioContext(sc),r=compute(cx);
    body=`<div class="row"><h3>السيناريو ${sc.title}</h3><p>${esc(sc.desc)}</p>
    <p><b>المسار المقترح:</b> ${r.best?esc(r.best.name):'لا يوجد'}</p><h3>تحليل الوحدات السلوكية</h3>${unitsHtml(analyzeSignals(sc.signals,sc.age))}
    ${r.best?routeHtml(r.best,cx,false)+`<h3>الأسباب</h3><ul>${reasonsFor(r.best,cx).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}</div>`}
  return `<h1>شاشة اللجنة</h1><div class="card"><h2>أربعة سيناريوهات اصطناعية</h2><div class="chips">${Object.keys(SCENARIOS).map(k=>chip('السيناريو '+SCENARIOS[k].title,scKey===k,'sc:'+k)).join('')}</div>${body}
  <h3>مقارنة بين الفئات</h3>${Object.keys(SCENARIOS).map(k=>{const cx=scenarioContext(SCENARIOS[k]),r=compute(cx).best;return `<div class="row"><b>${SCENARIOS[k].title}</b><span class="muted">${r?esc(r.name)+'، نحو '+r.min+' دقيقة (تقديري)، '+restShort(r.rest):'لا يوجد مسار'}</span></div>`}).join('')}</div>
  ${modelCard()}
  <div class="card"><h2>ما الحقيقي وما التجريبي</h2><ul>
  <li>حقيقي: تطبيق يُثبَّت على الهاتف، تتبع GPS حقيقي، تشغيل الشرح عند الوصول لنقطة داخل نطاقها، أقرب الخدمات بالمسافة الفعلية، قراءة صوتية بصوت الجهاز، حفظ الملف على الجهاز، وتحرير المحطات والإحداثيات.</li>
  <li>من مصدر موثق: أسماء المحطات وتوزيعها وأماكن دورات المياه والانتظار والإسعافات الأولية، من مخطط الموقع العام (كتاب عوض 2014، ص100-101)، والمعلومات التاريخية الموثقة بأرقام الصفحات في كل محطة.</li>
  <li>افتراضي لحين الرصد الميداني: كل خصائص الإتاحة (تمهيد الممرات، السلالم، الظل، الهدوء، المؤثرات الحسية، الأحزمة اللمسية) وأوصاف المشاهد.</li>
  <li>مؤقت: إحداثيات GPS مستنتجة حسابيًا من المخطط التخطيطي (غير المضبوط بمقياس) بخطأ قد يتجاوز 100 متر، وتُستبدل بإحداثيات مرصودة من تبويب «تحرير».</li>
  <li>تنبيه: مخطط 2014 قد يسبق أعمال التطوير التي بدأت نحو 2020 (تقرير إنسان ومدينة 2024)، فيُتحقق منه ميدانيًا.</li>
  <li>مكتوب مسبقًا: نصوص المساعد، وليست ذكاءً اصطناعيًا مولِّدًا.</li>
  <li>القرار يمر على طبقة موديل. النسخة النشطة الآن v0 = القواعد المكتوبة المعلنة. الشجرة المدرَّبة تُحمَّل من ملف بعد التدريب، ولم تُدرَّب بعد.</li></ul></div>
  <div class="card"><h2>المصادر المستخدمة</h2><ul>
  <li>محمد عوض، «المنتزه: القصور والحدائق الملكية»، مكتبة الإسكندرية، 2014: مخطط الموقع العام (ص100-101)، خريطة تاريخية (ص38-39)، وفصول القصور والمعالم.</li>
  <li>تقرير «الحدائق العامة بمدينة الإسكندرية» (إنسان ومدينة، 2024): أعمال التطوير منذ نحو 2020 وارتفاع سعر التذكرة.</li>
  <li>دراسة «Alexandria's Cultural Landscapes» (عبد الرحمن): سياق تاريخي عام للحدائق التراثية.</li>
  <li>لا توجد في المصادر أي بيانات عن إتاحة ذوي الإعاقة (منحدرات، دورات مياه ميسّرة، عرض الممرات)، ولهذا تبقى كل خصائص الإتاحة افتراضية حتى الرصد الميداني.</li></ul></div>`;
}

function viewEdit(){
  const keys=Object.keys(STOPS);
  return `<h1>تحرير المحطات والخدمات</h1><div class="banner">للرصد الميداني: قف في المحطة واضغط «استخدم موقعي الحالي». التعديلات تُحفظ على هذا الجهاز. استخدم «تصدير» لحفظ نسخة.</div>
  ${keys.map(k=>{const s=STOPS[k];return `<details class="card"><summary><b>${esc(s.name)}</b> ${s.surveyed?'✅ مرصودة':'⚠️ مؤقتة (من مخطط 2014)'}</summary>
  <p class="src">المصدر: ${esc(s.src)}</p>
  <label>الاسم</label><input data-f="${k}:name" value="${esc(s.name)}">
  <label>وصف قصير</label><input data-f="${k}:note" value="${esc(s.note)}">
  <div class="grid2"><div><label>خط العرض</label><input inputmode="decimal" data-f="${k}:lat" value="${s.lat.toFixed(6)}"></div><div><label>خط الطول</label><input inputmode="decimal" data-f="${k}:lng" value="${s.lng.toFixed(6)}"></div></div>
  <div class="chips"><button type="button" data-act="here:${k}">📍 استخدم موقعي الحالي</button></div>
  <label>نطاق الوصول (متر)</label><input inputmode="numeric" data-f="${k}:radius" value="${s.radius}">
  <label>التسهيلات (سطر لكل تسهيل)</label><textarea data-f="${k}:fac">${esc(s.fac.join('\n'))}</textarea>
  <label>وصف المشهد (للإعاقة البصرية)</label><textarea data-f="${k}:scene">${esc(s.scene)}</textarea>
  <label>ملاحظة معمارية</label><textarea data-f="${k}:tech">${esc(s.tech)}</textarea>
  <label>حكاية</label><textarea data-f="${k}:story">${esc(s.story)}</textarea>
  <label>سؤال تأمل للأطفال</label><textarea data-f="${k}:quest">${esc(s.quest)}</textarea>
  <div class="chips">${[['paved','ممهد'],['stairs','سلالم'],['rest','راحة'],['wc','دورة مياه'],['audio','إرشاد صوتي'],['tactile','أحزمة لمسية']].map(([f,l])=>chip(l,s[f],`flag:${k}:${f}`)).join('')}</div></details>`}).join('')}
  <h2>الخدمات</h2>${SERVICES.map((s,i)=>`<details class="card"><summary><b>${esc(s.name)}</b> (${KIND_LABEL[s.kind]}) ${s.surveyed?'✅':'⚠️ من المخطط'}</summary>
  <p class="src">المصدر: ${esc(s.src||'مخطط الموقع العام 2014')}</p>
  <label>الاسم</label><input data-s="${i}:name" value="${esc(s.name)}">
  <div class="grid2"><div><label>خط العرض</label><input inputmode="decimal" data-s="${i}:lat" value="${s.lat.toFixed(6)}"></div><div><label>خط الطول</label><input inputmode="decimal" data-s="${i}:lng" value="${s.lng.toFixed(6)}"></div></div>
  <div class="chips"><button type="button" data-act="shere:${i}">📍 استخدم موقعي الحالي</button></div></details>`).join('')}
  <div class="card"><h2>النسخ الاحتياطي</h2><div class="chips"><button type="button" data-act="export">تصدير الإعدادات</button><button type="button" data-act="import">استيراد</button><button type="button" data-act="lockEdit">قفل التحرير</button><button type="button" class="warn" data-act="reset">إعادة الضبط للقيم المؤقتة</button></div>
  <textarea id="io" placeholder="هنا يظهر نص التصدير، أو الصق نصًا للاستيراد"></textarea></div>`;
}

function render(){
  const act=document.activeElement,keep=act&&act.dataset&&(act.dataset.f||act.dataset.s)?{k:act.dataset.f?'f':'s',v:act.dataset.f||act.dataset.s}:null;
  const open=[...document.querySelectorAll('details[open] summary b')].map(b=>b.textContent);
  if(tab==='edit'&&!isAdmin())tab='visit';
  const v={visit:viewVisit,live:viewLive,committee:viewCommittee,edit:viewEdit}[tab]||viewVisit;
  document.getElementById('app').innerHTML=`<div data-ui="${uiMode()}">${v()}</div>`+
   `<nav class="tabs" aria-label="التبويبات">${[['visit','الزيارة'],['live','الجولة'],['committee','اللجنة'],...(isAdmin()?[['edit','تحرير']]:[])].map(([id,l])=>`<button type="button" data-tab="${id}" ${tab===id?'aria-current="page"':''}>${l}</button>`).join('')}</nav>`;
  document.querySelectorAll('details summary b').forEach(b=>{if(open.includes(b.textContent))b.closest('details').open=true});
  if(keep){const el=document.querySelector(`[data-${keep.k}="${keep.v}"]`);if(el)el.focus()}
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-tab],[data-act]');if(!t)return;
  if(t.dataset.tab){tab=t.dataset.tab;history.replaceState(null,'','#'+tab);render();window.scrollTo(0,0);return}
  const [a,x,y]=t.dataset.act.split(':');
  const best=compute(ctx()).best;
  switch(a){
    case'need':P.needs=P.needs.includes(x)?P.needs.filter(n=>n!==x):[...P.needs,x];break;
    case'age':P.age=x;break;case'bg':P.bg=x;break;case'dur':P.duration=Number(x);break;
    case'pref':P.prefs[x]=!P.prefs[x];break;case'ov':P.overrides[x]=!P.overrides[x];break;case'fb':P.feedback=x;break;
    case'regen':P.signals={speed:['بطيئة','متوسطة','سريعة'][Math.floor(Math.random()*3)],stops:1+Math.floor(Math.random()*5),backtracks:Math.floor(Math.random()*4),dwell:Math.random()>.5?'طويلة':'قصيرة'};break;
    case'open':openStop=openStop===x?null:x;break;
    case'speak':{const st=Object.values(STOPS).find(s=>s.name===x);if(st){const c=ctx();const i=best?best.list.indexOf(st):-1;say(assistLines(st,c,i>=0?best.list[i+1]:undefined).map(l=>l.text).join(' '))}return}
    case'goLive':tab='live';history.replaceState(null,'','#live');break;
    case'startLive':startLive();return;case'stopLive':stopLive();return;
    case'toggleSpeak':speak=!speak;store.set('montazah.speak',speak);break;
    case'resetLive':live.arrived=[];live.current=null;live.log=[];break;
    case'simNext':if(!best)return;live.sim=true;live.simStep=live.simStep+1>=best.list.length?0:live.simStep+1;{const st=best.list[live.simStep];live.current=live.simStep;if(!live.arrived.includes(st.name))live.arrived.push(st.name);say(assistLines(st,ctx(),best.list[live.simStep+1]).map(l=>l.text).join(' '))}break;
    case'sc':scKey=x;break;
    case'flag':{const k=x,f=y;const e2=edits.stops[k]=edits.stops[k]||{};e2[f]=!STOPS[k][f];saveEdits();render();return}
    case'here':captureHere(c=>{const e2=edits.stops[x]=edits.stops[x]||{};e2.lat=c.latitude;e2.lng=c.longitude;e2.surveyed=true;saveEdits();render()});return;
    case'shere':captureHere(c=>{const arr=edits.services||SERVICES.map(s=>({...s}));arr[x]={...arr[x],lat:c.latitude,lng:c.longitude,surveyed:true};edits.services=arr;saveEdits();render()});return;
    case'lockEdit':store.set('montazah.admin',false);tab='visit';history.replaceState(null,'','#visit');render();return;
    case'export':document.getElementById('io').value=JSON.stringify(edits);return;
    case'import':try{const o=JSON.parse(document.getElementById('io').value);if(o&&o.stops){edits=o;saveEdits();render()}else alert('نص غير صالح')}catch{alert('نص غير صالح')}return;
    case'reset':if(t.dataset.confirm){edits={stops:{},services:null};saveEdits();render()}else{t.dataset.confirm='1';t.textContent='اضغط مرة أخرى للتأكيد';}return;
  }
  saveP();render();
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.f){const [k,f]=el.dataset.f.split(':');const e2=edits.stops[k]=edits.stops[k]||{};
    if(f==='lat'||f==='lng'){const n=parseFloat(el.value);if(isNaN(n))return;e2[f]=n;e2.surveyed=true}
    else if(f==='radius'){const n=parseInt(el.value);if(isNaN(n)||n<5)return;e2.radius=n}
    else if(f==='fac')e2.fac=el.value.split('\n').map(x=>x.trim()).filter(Boolean);
    else e2[f]=el.value;
    saveEdits();render();}
  if(el.dataset.s){const [i,f]=el.dataset.s.split(':');const arr=edits.services||SERVICES.map(s=>({...s}));
    if(f==='lat'||f==='lng'){const n=parseFloat(el.value);if(isNaN(n))return;arr[i][f]=n;arr[i].surveyed=true}else arr[i][f]=el.value;
    edits.services=arr;saveEdits();render();}
});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
render();
