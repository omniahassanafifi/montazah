/* ============================================================
   الرسومات — illustrations for the Montaza pilot app
   كل الرسومات SVG مرسومة بالكود، مفيش صور خارجية، فالتطبيق يشتغل أوفلاين.
   الرسومات توضيحية وليست صورًا للمباني.
   ============================================================ */

export const PAL = {
  sand: "#f4e8d0",
  sand2: "#e8d5b0",
  stone: "#dcc9a4",
  stone2: "#c9b58c",
  terra: "#bf5f3c",
  terra2: "#a04d30",
  green: "#2f5d50",
  green2: "#3d7264",
  gold: "#c9a24a",
  ink: "#3a3128",
  water: "#8fb7b4",
  white: "#fffdf8"
};

/* كل رسم بيتاخد في إطار واحد: سما بتدرّج دافي، شمس ناعمة، وظل خفيف على الأطراف.
   الإطار أطول من الرسم (من -14 لـ 112) عشان الصورة تبان أكبر في كارت المحطة. */
let artSeq = 0;
const frame = (inner) => {
  const id = ++artSeq;
  return `<defs>
    <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fdf6e4"/><stop offset=".52" stop-color="#f8ecd3"/><stop offset="1" stop-color="#f0e0c0"/>
    </linearGradient>
    <radialGradient id="sun${id}" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#f8d894" stop-opacity=".8"/><stop offset=".45" stop-color="#f8d894" stop-opacity=".3"/><stop offset="1" stop-color="#f8d894" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vig${id}" cx=".5" cy=".42" r=".78">
      <stop offset=".55" stop-color="#3a3128" stop-opacity="0"/><stop offset="1" stop-color="#3a3128" stop-opacity=".12"/>
    </radialGradient>
  </defs>` +
    `<rect x="0" y="-14" width="160" height="126" fill="url(#sky${id})"/>` +
    `<circle cx="131" cy="18" r="30" fill="url(#sun${id})"/>` +
    `<circle cx="131" cy="18" r="8.5" fill="#f4d38c" opacity=".85"/>` +
    inner +
    `<rect x="0" y="-14" width="160" height="126" fill="url(#vig${id})"/>`;
};

const palm = (x, s = 1) =>
  `<g transform="translate(${x} 0) scale(${s})" stroke="${PAL.green}" stroke-width="2" fill="none" stroke-linecap="round">` +
  `<path d="M0 78c0-10 1-16 4-20"/>` +
  `<path d="M4 58c-6-3-9-1-11 2M4 58c5-4 9-2 11 1M4 58c-2-6 0-9 3-11M4 58c3-5 6-6 9-6"/>` +
  `</g>`;

const ground = (y = 76, fill = PAL.sand2) => `<path d="M0 ${y}h160v${112 - y}H0z" fill="${fill}"/>`;

/* ---------- البوابات ---------- */
function gate(kind) {
  const rail =
    kind === "station"
      ? `<path d="M4 86h152" stroke="${PAL.ink}" stroke-width="1.4" stroke-dasharray="7 5" opacity=".4"/>`
      : "";
  const awning =
    kind === "maamoura"
      ? `<path d="M112 34h30v6h-30z" fill="${PAL.green}" opacity=".8"/>`
      : "";
  return frame(
    ground(76) +
      rail +
      awning +
      `<rect x="26" y="34" width="15" height="42" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<rect x="119" y="34" width="15" height="42" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M33 34h2v-7h-2zM125 34h2v-7h-2z" fill="${PAL.gold}" stroke="${PAL.ink}" stroke-width="1"/>` +
      `<path d="M41 76V56a39 30 0 0 1 78 0v20" fill="${PAL.terra}" opacity=".14"/>` +
      `<path d="M41 76V56a39 30 0 0 1 78 0v20" fill="none" stroke="${PAL.ink}" stroke-width="2"/>` +
      [50, 58, 66, 74, 82, 90, 98, 106, 114]
        .map((x) => `<path d="M${x} 51V76" stroke="${PAL.ink}" stroke-width="1.1" opacity=".5"/>`)
        .join("") +
      `<path d="M0 76h160v36H0z" fill="${PAL.sand2}" opacity=".35"/>` +
      palm(146, 0.9) +
      palm(10, 0.75)
  );
}

/* ---------- الطاحونة ---------- */
function windmill() {
  const blade = (a) =>
    `<g transform="rotate(${a} 80 33)">` +
    `<path d="M80 33V12" stroke="${PAL.ink}" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M81 13l9 3v13l-9 3z" fill="${PAL.sand}" stroke="${PAL.ink}" stroke-width="1.4"/>` +
    `</g>`;
  return frame(
    ground(78) +
      `<path d="M66 78L72 40h16l6 38z" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M70 40q10-11 20 0z" fill="${PAL.terra}" stroke="${PAL.ink}" stroke-width="2"/>` +
      blade(0) +
      blade(90) +
      blade(45) +
      blade(135) +
      `<circle cx="80" cy="33" r="3.2" fill="${PAL.ink}"/>` +
      `<path d="M76 78V68a4 4 0 0 1 8 0v10" fill="${PAL.ink}" opacity=".75"/>` +
      palm(20, 0.85)
  );
}

/* ---------- خزان المياه ---------- */
function waterTower() {
  return frame(
    ground(78) +
      `<path d="M64 78L71 44M96 78L89 44" stroke="${PAL.ink}" stroke-width="2.4"/>` +
      `<path d="M67 62h26" stroke="${PAL.ink}" stroke-width="1.4" opacity=".5"/>` +
      `<path d="M66 70h28" stroke="${PAL.ink}" stroke-width="1.4" opacity=".35"/>` +
      `<rect x="64" y="26" width="32" height="19" rx="2" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M62 26q18-13 36 0z" fill="${PAL.terra}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M70 45v-12M80 45v-12M90 45v-12" stroke="${PAL.stone2}" stroke-width="1.4"/>` +
      `<circle cx="80" cy="17" r="2.2" fill="${PAL.gold}" stroke="${PAL.ink}" stroke-width="1"/>` +
      palm(26, 0.8)
  );
}

/* ---------- القصور ---------- */
function palace(kind) {
  if (kind === "salamlek") {
    return frame(
      ground(78) +
        `<rect x="42" y="42" width="76" height="36" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
        `<path d="M36 42L80 22l44 20z" fill="${PAL.terra}" stroke="${PAL.ink}" stroke-width="2"/>` +
        [50, 64, 78, 92, 106]
          .map((x) => `<rect x="${x}" y="50" width="9" height="11" fill="${PAL.white}" stroke="${PAL.ink}" stroke-width="1.1"/>`)
          .join("") +
        [50, 64, 78, 92, 106]
          .map((x) => `<rect x="${x}" y="66" width="9" height="9" fill="${PAL.white}" stroke="${PAL.ink}" stroke-width="1.1"/>`)
          .join("") +
        `<path d="M74 78V70a6 6 0 0 1 12 0v8" fill="${PAL.ink}" opacity=".7"/>` +
        `<path d="M80 22v-8" stroke="${PAL.ink}" stroke-width="1.4"/><path d="M80 14h9v5h-9z" fill="${PAL.gold}" stroke="${PAL.ink}" stroke-width="1"/>`
    );
  }
  if (kind === "haramlek") {
    return frame(
      `<path d="M14 80q66-30 132 0z" fill="${PAL.sand2}"/>` +
        ground(80, PAL.sand2) +
        `<rect x="50" y="50" width="58" height="28" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
        `<rect x="90" y="28" width="18" height="50" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
        `<path d="M88 28h22v-6H88z" fill="${PAL.stone2}" stroke="${PAL.ink}" stroke-width="1.6"/>` +
        `<path d="M94 28v-9M102 28v-9" stroke="${PAL.ink}" stroke-width="1.4"/>` +
        [56, 66, 76]
          .map((x) => `<rect x="${x}" y="58" width="7" height="9" fill="${PAL.white}" stroke="${PAL.ink}" stroke-width="1"/>`)
          .join("") +
        `<path d="M96 44h6v6h-6z" fill="${PAL.white}" stroke="${PAL.ink}" stroke-width="1"/>` +
        palm(26, 0.9)
    );
  }
  /* royal guest palace */
  return frame(
    ground(78) +
      `<rect x="40" y="52" width="80" height="26" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M62 52a18 15 0 0 1 36 0z" fill="${PAL.green2}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M80 37v-7" stroke="${PAL.ink}" stroke-width="1.3"/><circle cx="80" cy="29" r="2" fill="${PAL.gold}" stroke="${PAL.ink}" stroke-width=".9"/>` +
      [46, 56, 66, 76, 86, 96, 106, 114]
        .map((x) => `<path d="M${x} 78V58" stroke="${PAL.ink}" stroke-width="1.3" opacity=".6"/>`)
        .join("") +
      `<path d="M36 78h88" stroke="${PAL.ink}" stroke-width="2"/>` +
      palm(24, 0.8) +
      palm(140, 0.7)
  );
}

/* ---------- برج الساعة ---------- */
function clockTower() {
  return frame(
    ground(78) +
      `<path d="M64 78h32" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<rect x="68" y="34" width="24" height="44" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M64 34L80 20l16 14z" fill="${PAL.terra}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<circle cx="80" cy="46" r="8" fill="${PAL.white}" stroke="${PAL.ink}" stroke-width="1.6"/>` +
      `<path d="M80 46v-5M80 46l4 3" stroke="${PAL.ink}" stroke-width="1.4" stroke-linecap="round"/>` +
      `<path d="M74 60h12M74 66h12" stroke="${PAL.stone2}" stroke-width="1.6"/>` +
      palm(30, 0.85) +
      palm(132, 0.8)
  );
}

/* ---------- المشتل ---------- */
function greenhouse() {
  return frame(
    ground(80) +
      `<rect x="40" y="58" width="80" height="20" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M40 58q40-34 80 0" fill="${PAL.water}" opacity=".3"/>` +
      `<path d="M40 58q40-34 80 0" fill="none" stroke="${PAL.ink}" stroke-width="2"/>` +
      [56, 72, 88, 104]
        .map((x) => `<path d="M${x} 58v-${x === 80 ? 0 : 0}" stroke="none"/>`)
        .join("") +
      `<path d="M56 58q4-18 24-24M104 58q-4-18-24-24" stroke="${PAL.ink}" stroke-width="1" opacity=".45" fill="none"/>` +
      `<path d="M72 58q2-14 8-20M88 58q-2-14-8-20" stroke="${PAL.ink}" stroke-width="1" opacity=".45" fill="none"/>` +
      `<path d="M52 72c4-8 12-8 16 0M92 72c4-8 12-8 16 0" fill="${PAL.green2}" opacity=".7"/>` +
      palm(20, 0.75)
  );
}

/* ---------- فندق فلسطين ---------- */
function hotel() {
  const win = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
    win.push(`<rect x="${42 + c * 13}" y="${35 + r * 10}" width="8" height="6" rx="1" fill="${PAL.water}" stroke="${PAL.ink}" stroke-width=".8" opacity=".9"/>`);
  }
  return frame(
    `<path d="M0 82h160v30H0z" fill="${PAL.water}" opacity=".5"/>` +
      ground(82, PAL.sand2) +
      `<rect x="34" y="26" width="92" height="56" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<rect x="34" y="26" width="92" height="7" fill="${PAL.terra}" opacity=".75"/>` +
      win.join("") +
      `<rect x="74" y="72" width="14" height="10" fill="${PAL.ink}" opacity=".55"/>` +
      `<path d="M126 26v-9" stroke="${PAL.ink}" stroke-width="1.4"/><circle cx="126" cy="15" r="2" fill="${PAL.terra}"/>` +
      `<path d="M0 84h160" stroke="${PAL.water}" stroke-width="4" opacity=".8"/>` +
      palm(20, 0.8)
  );
}

/* ---------- كابينة السادات ---------- */
function cabin() {
  return frame(
    ground(80) +
      `<path d="M0 90h160v22H0z" fill="${PAL.water}" opacity=".65"/>` +
      `<path d="M18 86l14-30 16 6 10-16 20 10 18-6 24 36z" fill="${PAL.stone2}" stroke="${PAL.ink}" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<path d="M18 86l14-30 16 6 10-16 20 10 18-6 24 36" fill="none" stroke="${PAL.ink}" stroke-width="1.8"/>` +
      `<rect x="66" y="50" width="30" height="17" fill="${PAL.terra}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M61 50h40l-3-6H64z" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="1.6"/>` +
      `<rect x="74" y="56" width="9" height="8" fill="${PAL.white}" opacity=".85"/>` +
      `<ellipse cx="124" cy="84" rx="20" ry="6" fill="${PAL.water}" stroke="${PAL.ink}" stroke-width="1.4"/>` +
      palm(26, 0.7)
  );
}

/* ---------- الفنار ---------- */
function lighthouse() {
  return frame(
    `<path d="M0 80h160v32H0z" fill="${PAL.water}" opacity=".5"/>` +
      `<path d="M46 82l14-10 30 4 18-8 30 14z" fill="${PAL.stone2}" stroke="${PAL.ink}" stroke-width="1.6"/>` +
      `<path d="M72 80L77 38h10l5 42z" fill="${PAL.white}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M74 62h14M75 52h12M76 44h10" stroke="${PAL.terra}" stroke-width="5" opacity=".85"/>` +
      `<rect x="74" y="28" width="16" height="10" fill="${PAL.gold}" stroke="${PAL.ink}" stroke-width="1.6"/>` +
      `<path d="M72 28h20l-10-8z" fill="${PAL.terra}" stroke="${PAL.ink}" stroke-width="1.6"/>` +
      `<path d="M90 33h22M56 33H34" stroke="${PAL.gold}" stroke-width="2" opacity=".8" stroke-dasharray="4 4"/>` +
      `<path d="M0 84h160" stroke="${PAL.water}" stroke-width="2" opacity=".8"/>`
  );
}

/* ---------- جزيرة الشاي ---------- */
function teaIsland() {
  return frame(
    `<path d="M0 66h160v46H0z" fill="${PAL.water}" opacity=".55"/>` +
      `<ellipse cx="96" cy="74" rx="34" ry="10" fill="${PAL.sand2}" stroke="${PAL.ink}" stroke-width="1.6"/>` +
      `<rect x="84" y="56" width="24" height="18" fill="${PAL.stone}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M80 56q16-14 32 0z" fill="${PAL.green2}" stroke="${PAL.ink}" stroke-width="2"/>` +
      `<path d="M96 42v-4" stroke="${PAL.ink}" stroke-width="1.2"/><circle cx="96" cy="36" r="2" fill="${PAL.gold}" stroke="${PAL.ink}" stroke-width=".8"/>` +
      `<path d="M0 62h62" stroke="${PAL.stone}" stroke-width="6"/>` +
      `<path d="M0 62h62" stroke="${PAL.ink}" stroke-width="1.2" opacity=".5"/>` +
      `<path d="M14 62v10M34 62v10M54 62v10" stroke="${PAL.stone}" stroke-width="4"/>` +
      `<path d="M8 72q6-8 12 0M28 72q6-8 12 0M48 72q6-8 12 0" fill="none" stroke="${PAL.ink}" stroke-width="1.2" opacity=".5"/>` +
      palm(134, 0.9)
  );
}

const ART = {
  gate_main: () => gate("main"),
  gate_station: () => gate("station"),
  gate_maamoura: () => gate("maamoura"),
  windmill,
  water_tank: waterTower,
  royal_guest: () => palace("royal"),
  salamlek: () => palace("salamlek"),
  haramlek: () => palace("haramlek"),
  clock: clockTower,
  greenhouse,
  palestine: hotel,
  sadat: cabin,
  lighthouse,
  tea: teaIsland
};

export function stationArt(key) {
  const fn = ART[key] || ART.gate_main;
  return `<svg class="art" viewBox="0 -14 160 126" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${fn()}</svg>`;
}

/* ---------- أيقونات الخدمات ---------- */
export function serviceIcon(kind) {
  const c = { wc: PAL.green, aid: PAL.terra, parking: PAL.gold }[kind] || PAL.green;
  const glyph =
    kind === "wc"
      ? `<circle cx="12" cy="7" r="2.2" fill="${PAL.white}"/><path d="M12 10v7M9 13h6M10 20l2-3 2 3" stroke="${PAL.white}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
      : kind === "aid"
      ? `<path d="M10 6h4v4h4v4h-4v4h-4v-4H6v-4h4z" fill="${PAL.white}"/>`
      : `<path d="M7 6h10v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" fill="${PAL.white}"/><path d="M9 6a3 3 0 0 1 6 0" fill="none" stroke="${PAL.white}" stroke-width="1.4"/>`;
  return `<svg class="sicon" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="7" fill="${c}"/>${glyph}</svg>`;
}

/* ---------- أيقونات التبويبات ---------- */
export function tabIcon(id) {
  const s = `stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const pencil = `<path d="M4 16.5L14.5 6l3.5 3.5L7.5 20H4z" ${s}/><path d="M13 7.5l3.5 3.5" ${s}/>`;
  const ask = `<path d="M5.6 4.2h12.8a2.2 2.2 0 0 1 2.2 2.2v6.4a2.2 2.2 0 0 1-2.2 2.2h-6.6l-4.9 3.6v-3.6H5.6a2.2 2.2 0 0 1-2.2-2.2V6.4a2.2 2.2 0 0 1 2.2-2.2z" ${s}/><path d="M10.2 8.4a1.8 1.8 0 1 1 2.6 1.6c-.5.25-.8.65-.8 1.15v.2" ${s}/><circle cx="12" cy="13.5" r=".95" fill="currentColor" stroke="none"/>`;
  const g =
    id === "visit"
      ? `<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z" ${s}/><circle cx="12" cy="10" r="2.6" ${s}/>`
      : id === "live"
      ? `<path d="M4 20l6-2 4 2 6-3V5l-6 3-4-2-6 3z" ${s}/><path d="M10 18V6M14 20V8" ${s}/>`
      : id === "committee"
      ? `<path d="M4 20h16" ${s}/><rect x="5" y="11" width="4" height="7" ${s}/><rect x="11" y="6" width="4" height="12" ${s}/><rect x="17" y="9" width="4" height="9" ${s}/>`
      : id === "ask"
      ? ask
      : pencil;
  return `<svg class="ticon" viewBox="0 0 24 24" aria-hidden="true">${g}</svg>`;
}

/* ---------- أيقونات الواجهة (SVG، بدون اعتماد على خط الإيموجي) ---------- */
export function uiIcon(name) {
  const s = 'stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  const p = {
    play: `<path d="M8.6 5.6l9.6 6.4-9.6 6.4z" fill="currentColor" stroke="none"/>`,
    stop: `<rect x="7" y="7" width="10" height="10" rx="2.2" fill="currentColor" stroke="none"/>`,
    pin: `<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z" ${s}/><circle cx="12" cy="10" r="2.5" ${s}/>`,
    speaker: `<path d="M4 10h3l4-3v10l-4-3H4z" fill="currentColor" stroke="none"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.4 7.4 0 0 1 0 10.4" ${s}/>`,
    compass: `<circle cx="12" cy="12" r="8.2" ${s}/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z" fill="currentColor" stroke="none"/>`,
    walk: `<circle cx="13.2" cy="5.2" r="1.9" fill="currentColor"/><path d="M12.4 8.4l-1.9 4.4 3.1 1.9.9 4.1M12.4 8.4l3.7 1.6 1.3 3.4M10.5 12.8L8.3 20" ${s}/>`,
    restart: `<path d="M4.4 12a7.6 7.6 0 1 0 2.9-6" ${s}/><path d="M4.2 4.2v4.6h4.6" ${s}/>`,
    search: `<circle cx="11" cy="11" r="5.6" ${s}/><path d="M15.2 15.2L20 20" ${s}/>`,
    close: `<path d="M7 7l10 10M17 7L7 17" ${s}/>`,
    check: `<path d="M5 12.5l4.5 4.5L19 7" ${s}/>`,
    smile: `<circle cx="12" cy="12" r="8.4" ${s}/><path d="M8.6 14.2a4 4 0 0 0 6.8 0" ${s}/><circle cx="9.4" cy="10" r="1.1" fill="currentColor"/><circle cx="14.6" cy="10" r="1.1" fill="currentColor"/>`,
    tired: `<circle cx="12" cy="12" r="8.4" ${s}/><path d="M9 15.6h6" ${s}/><path d="M8.4 9.6l2 1M15.6 9.6l-2 1" ${s}/>`,
    noisy: `<circle cx="12" cy="12" r="8.4" ${s}/><path d="M8.4 14.8c1.2-1.5 2.4-1.5 3.6 0s2.4 1.5 3.6 0" ${s}/><path d="M8.6 9.2h2.2M13.2 9.2h2.2" ${s}/>`,
    download: `<path d="M12 4.2v10.4" ${s}/><path d="M8.2 11l3.8 3.8 3.8-3.8" ${s}/><path d="M5.4 19.4h13.2" ${s}/>`
  };
  return `<svg class="uicon" viewBox="0 0 24 24" aria-hidden="true">${p[name] || ''}</svg>`;
}

/* ---------- شريط زخرفي للهيرو ---------- */
export function heroBand() {
  const arches = [];
  for (let i = 0; i < 9; i++) {
    const x = 6 + i * 30;
    arches.push(`<path d="M${x} 44V26a11 11 0 0 1 22 0v18" fill="none" stroke="${PAL.gold}" stroke-width="1.2" opacity=".45"/>`);
  }
  return `<svg class="heroBand" viewBox="0 0 264 48" preserveAspectRatio="none" aria-hidden="true">${arches.join("")}</svg>`;
}

/* ---------- بوصلة الخريطة ---------- */
export function compass() {
  return (
    `<g class="compass" opacity=".5">` +
    `<circle r="34" fill="none" stroke="${PAL.ink}" stroke-width="1.6"/>` +
    `<path d="M0 -26L8 6 0 0 -8 6z" fill="${PAL.terra}"/>` +
    `<path d="M0 26L-8 -6 0 0 8 -6z" fill="${PAL.ink}" opacity=".35"/>` +
    `<text x="0" y="-40" text-anchor="middle" font-size="16" fill="${PAL.ink}">ش</text>` +
    `</g>`
  );
}
