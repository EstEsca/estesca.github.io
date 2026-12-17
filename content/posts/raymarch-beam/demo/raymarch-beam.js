// <raymarch-beam-demo> — DMX 빔 레이마치의 스텝 수를 옆에서 본 2D 로 계산. 원본(바운딩 구의 깊이 구간) · 뒤만 자름 · 범위 검사(원뿔 구간) 비교.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 식: 엔진 DMXFixtures 플러그인 M_Beam_Master 의 BeamRayMarch · NearFarConstants 를 2D 로 단순화.
//     스텝 구간 = 카메라 깊이로 [구 중심 깊이 − R, 구 중심 깊이 + R]. 구 중심 = 원뿔 축 가운데, R = 1.414 × √(Opp² + (L/2)²). 스텝 수 = 구간 ÷ 스텝 간격.
//     범위 검사 = examples/raymarch-beam/BeamRayMarch_RangeCheck.hlsl 의 구간 계산(한 스텝 여유)을 2D 로.
// 배치: 입력 → 2 × 2(1 장면 · 2 시선 하나의 스텝 · 3 화면 전체 · 4 원뿔 각에 따른 비용). 경로를 고르면 1 이 그 경로의 구간을 그림.

const TXT = {
  ko: {
    ha: '원뿔 각', aim: '빔 방향', L: '빔 길이', s: '스텝 간격', cd: '카메라 거리', ray: '카메라 회전(살펴볼 픽셀: 픽스처 → 빔 끝)',
    p_base: '기준', p_wide: '넓은 원뿔', p_aim: '카메라 조준', p_far: '카메라 멀리', p_fine: '스텝 촘촘',
    floor: '바닥', on: '있음', off: '없음', path: '경로',
    h1: '옆에서 본 장면', f1: ['실선 = 원뿔 안 스텝(빛이 쌓임)', '점선 = 빛을 더하지 않는 스텝', '굵은 선 = 살펴볼 픽셀'], zoom: '휠 = 확대 · 축소, 더블클릭 = 처음대로',
    h2: '살펴볼 픽셀의 스텝', f2: ['진한 칸 = 빛을 계산하는 원뿔 안 스텝', '연한 칸 = 빛을 더하지 않는 스텝(연산 낭비)'],
    h3: '화면 전체 스텝', f3: ['빔이 덮는 픽셀 × 픽셀당 스텝', '% = 원본 대비'],
    h4: '원뿔 각에 따른 화면 전체 스텝', f4: ['굵은 선 = 고른 경로'],
    m_orig: '원본', m_back: '뒤만 자름', m_range: '앞뒤 자름', m_need: '원뿔 안 스텝(최소 스텝, 이상치)', pix: '살펴볼 픽셀',
    k_orig: '바운딩 구가 걸친 깊이 전체를 걸음. 멈추는 곳 없음', k_back: '처음부터 걷다가 씬 깊이 뒤 · 원뿔 밖으로 나가면 멈춤', k_range: '범위 검사 — 원뿔에 들어가고 나가는 스텝을 미리 계산해 그 사이만 걸음. 글에서 쓰는 방법',
    steps: '스텝', none: '빔이 화면에 안 보임',
    cam: '카메라', fix: '픽스처',
    note: ['2D 모형 계산(엔진 측정 아님)', '옆 시선만 셈, 가로 폭은 원뿔 지름으로 어림', '스텝마다 비용은 같다고 봄', '카메라 회전은 시선 하나만 돌림(앞 · 뒤 평면은 그대로)'],
  },
  en: {
    ha: 'Cone angle', aim: 'Beam aim', L: 'Beam length', s: 'Step size', cd: 'Camera distance', ray: 'Camera turn (inspected pixel: fixture → beam end)',
    p_base: 'Base', p_wide: 'Wide cone', p_aim: 'Aim at camera', p_far: 'Camera far', p_fine: 'Fine steps',
    floor: 'Floor', on: 'on', off: 'off', path: 'Path',
    h1: 'Side view', f1: ['Solid = steps inside the cone (light adds up)', 'Dashed = steps that add no light', 'Thick = inspected pixel'], zoom: 'Wheel = zoom, double-click = reset',
    h2: 'Steps of the inspected pixel', f2: ['Dark = in-cone steps that compute light', 'Light = steps that add no light (wasted work)'],
    h3: 'Screen-wide steps', f3: ['Beam pixels × steps per pixel', '% = vs original'],
    h4: 'Screen-wide steps by cone angle', f4: ['Thick = chosen path'],
    m_orig: 'Original', m_back: 'Back cut', m_range: 'Front & back cut', m_need: 'Steps in cone (minimum, ideal)', pix: 'inspected pixel',
    k_orig: 'Walks the whole depth of the bounding sphere. Never stops', k_back: 'Walks from the start, stops past scene depth or after leaving the cone', k_range: 'Range check — precomputes the steps where the ray enters and leaves the cone and walks only between — the method in this post',
    steps: 'steps', none: 'Beam not on screen',
    cam: 'camera', fix: 'fixture',
    note: ['2D model, not an engine measurement', 'Side-view rays only; width estimated from cone diameter', 'Equal cost per step', 'Camera turn moves only the inspected ray (near and far planes stay)'],
  },
};

// 프리셋이 고르는 값. 기준 = 원뿔 각 24° · 아래로 · 빔 길이 1500 cm · 스텝 8 cm · 카메라 1400 cm · 바닥 있음
const BASE = { ha: 24, aim: 0, L: 1500, s: 8, cd: 1400, ray: 25, floor: 1 };
const PRESETS = { p_base: {}, p_wide: { ha: 52 }, p_aim: { aim: 'cam' }, p_far: { cd: 3000 }, p_fine: { s: 3 } };   // aim 'cam' = 카메라 거리에서 카메라를 향하는 각
// 슬라이더 범위: [최소, 최대, 간격, 단위]
const RANGE = { ha: [4, 60, 1, '°'], aim: [0, 90, 1, '°'], L: [300, 2000, 50, 'cm'], s: [2, 20, 1, 'cm'], cd: [300, 3000, 50, 'cm'], ray: [0, 100, 1, '%'] };
const ROWS = ['ha', 'aim', 'L', 's', 'cd', 'ray'];
const MODES = ['m_orig', 'm_back', 'm_range'];
// 장면 고정값: 픽스처 높이 · 카메라 높이 · 렌즈 반지름 · 카메라 세로 시야 · 화면 세로 픽셀
const FIX_Y = 800, CAM_Y = 170, R0 = 11, FOV = 60, NPIX = 320;
const aimAtCam = cd => Math.round(Math.atan2(cd, FIX_Y - CAM_Y) * 180 / Math.PI);   // 아래 0° 에서 카메라 쪽으로 기운 각
const preset = (p, keep) => { const v = { ...BASE, ...PRESETS[p], ...keep }; if (v.aim === 'cam') v.aim = aimAtCam(v.cd); return v; };

// ---------- 모형 ----------
const rad = d => d * Math.PI / 180;

// 시선 하나: 카메라에서 각 th(위 +). 원본 · 뒤만 자름 · 범위 검사의 스텝 수와 꼭 필요한 스텝 수
function rayCost(v, g, th) {
  const dx = Math.cos(th), dy = Math.sin(th), cx = -v.cd, cy = CAM_Y;
  const t0 = g.near / dx, N = Math.floor((g.far - g.near) / v.s);
  const tf = v.floor && dy < 0 ? (0 - cy) / dy : Infinity;         // 바닥(씬 깊이)에 닿는 t
  // 원뿔 안 = 아래 네 조건(a + b·t ≤ 0)의 교집합. 원뿔은 볼록이라 구간 하나
  const qx = cx, qy = cy - FIX_Y, ux = g.ux, uy = g.uy, nx = -uy, ny = ux;
  const z0 = qx * ux + qy * uy, zd = dx * ux + dy * uy, w0 = qx * nx + qy * ny, wd = dx * nx + dy * ny, k = g.k;
  let tmin = -Infinity, tmax = Infinity, ok = true;
  for (const [a, b] of [[-z0, -zd], [z0 - v.L, zd], [w0 - R0 - k * z0, wd - k * zd], [-w0 - R0 - k * z0, -wd - k * zd]]) {
    if (Math.abs(b) < 1e-9) { if (a > 0) ok = false; }
    else if (b > 0) tmax = Math.min(tmax, -a / b); else tmin = Math.max(tmin, -a / b);
  }
  ok = ok && tmin < tmax;
  const idx = t => (t - t0) / v.s;
  const te = Math.max(tmin, t0), tEnd = t0 + N * v.s;
  const vis = ok && te < Math.min(tmax, tEnd) && te < tf;          // 이 픽셀에 빔이 보임
  const iF = tf === Infinity ? Infinity : Math.max(0, Math.ceil(idx(tf)));
  const out = { vis, N, t0, tf, tmin, tmax, orig: 0, back: 0, range: 0, need: 0, iE: 0, iX: 0, iF, dx, dy };
  if (!vis) return out;
  const iE = idx(te), iX = idx(Math.min(tmax, tf, tEnd));
  out.iE = iE; out.iX = iX;
  out.need = Math.max(0, Math.floor(iX) - Math.ceil(iE) + 1);
  out.orig = N;
  // 뒤만 자름: 씬 깊이 뒤로 가면 break · 원뿔을 나가면 break
  out.back = Math.min(N, iF + 1, Math.floor(idx(tmax)) + 2);
  // 범위 검사: 원뿔 들어가고 나가는 스텝 번호를 미리 계산(한 스텝 여유), 끝을 씬 깊이에서도 자름
  const iS = Math.max(Math.floor(iE) - 1, 0), iEnd = Math.min(Math.ceil(idx(Math.min(tmax, tf))) + 1, N);
  out.range = Math.max(0, iEnd - iS); out.iS = iS; out.iEnd = iEnd;
  // 화면 가로로 몇 픽셀인지 어림: 빔에 드는 점의 원뿔 지름 ÷ 그 깊이의 픽셀 폭(픽셀은 정사각형)
  const tm = te, zm = z0 + zd * tm, depth = Math.max(1, tm * dx);
  out.wpx = Math.min(NPIX, Math.max(1, 2 * (R0 + k * Math.max(0, zm)) / (depth * 2 * Math.tan(rad(FOV / 2)) / NPIX)));   // 화면 가로 폭(NPIX)을 넘지 않음
  return out;
}

function calc(v) {
  const h = rad(v.ha / 2), k = Math.tan(h), opp = v.L * k + R0;
  const R = 1.414 * Math.sqrt(opp * opp + (v.L / 2) * (v.L / 2));   // NearFarConstants: cLength = 빔 길이의 절반
  const ux = -Math.sin(rad(v.aim)), uy = -Math.cos(rad(v.aim));
  const cz = v.cd + ux * v.L / 2;                                     // 구 중심 = 원뿔 축 가운데(MidConePos)의 카메라 깊이
  const near = Math.max(cz - R, 0), far = cz + R;                    // 카메라 깊이(가로축) 기준 구간
  const g = { k, R, near, far, ux, uy };
  const sum = { orig: 0, back: 0, range: 0, need: 0, px: 0 }, vis = [];
  for (let i = 0; i < NPIX; i++) {
    const th = rad(-FOV / 2 + FOV * (i + 0.5) / NPIX), r = rayCost(v, g, th);
    if (!r.vis) continue;
    const w = r.wpx; sum.px += w; sum.orig += w * r.orig; sum.back += w * r.back; sum.range += w * r.range; sum.need += w * r.need; vis.push(th);
  }
  return { g, sum, vis };
}

const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);
const fmt = x => Math.round(x).toLocaleString('en-US');

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#2563EB;--c2:#16A34A;--c3:#D97706;--card:#f3f4f6;--tip:#ffffff;--fill:rgba(37,99,235,.10);font:13px/1.6 var(--btd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#60A5FA;--c2:#4ADE80;--c3:#FBBF24;--card:rgba(255,255,255,.04);--tip:#23262d;--fill:rgba(96,165,250,.14)}
*{box-sizing:border-box;min-width:0}
button{font:inherit;line-height:1;cursor:pointer}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px}
.bar .sp{flex:1}.bar .sep{width:1px;height:18px;background:var(--line);margin:0 2px}
.bar .lbl{color:var(--mut)}
.bar .hint{color:var(--mut);flex:1 1 200px}
.bar button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 10px;height:28px}
.bar button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.in{display:grid;grid-auto-rows:30px;grid-template-columns:auto minmax(0,1fr) 58px auto minmax(0,1fr) 58px;gap:2px 14px;align-items:center;margin:0 0 20px}
.in label{color:var(--mut);white-space:nowrap}
.in input{width:100%;accent-color:var(--acc)}
.in input[type=range]{-webkit-appearance:none;appearance:none;height:16px;margin:0;background:none;cursor:pointer}
.in input[type=range]::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:var(--line)}
.in input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;margin-top:-4.5px;border:0;border-radius:50%;background:var(--acc)}
.in input[type=range]::-moz-range-track{height:3px;border-radius:2px;background:var(--line)}
.in input[type=range]::-moz-range-thumb{width:12px;height:12px;border:0;border-radius:50%;background:var(--acc)}
.in input[type=checkbox]{width:auto;justify-self:start;margin:0}
.in output{text-align:right;font-variant-numeric:tabular-nums}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.st{background:var(--card);border-radius:8px;padding:14px 16px;position:relative}
.st h3{font-size:16px;font-weight:600;line-height:1.4;margin:0 0 6px}
.st ul,.note{color:var(--mut);margin:0 0 12px;padding-left:16px}
.st canvas{display:block;width:100%;height:190px}
.tip{position:absolute;pointer-events:none;background:var(--tip);border:1px solid var(--line);border-radius:6px;padding:6px 9px;line-height:1.6;font-variant-numeric:tabular-nums;white-space:nowrap;display:none}
.tip i{display:inline-block;width:10px;height:3px;margin:0 5px 3px 0;vertical-align:middle}
.note{margin:20px 0 0}
@container (max-width:560px){.in{grid-template-columns:auto minmax(0,1fr) 58px}.grid{grid-template-columns:1fr}}
`;

const HTML = `
<div class="bar">${Object.keys(PRESETS).map(k => `<button type="button" data-p="${k}" data-t="${k}"></button>`).join('')}
  <span class="sp"></span><button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div>
<div class="bar"><span class="lbl" data-t="path"></span>${MODES.map(m => `<button type="button" data-m="${m}" data-t="${m}"></button>`).join('')}</div>
<div class="in">${ROWS.map(k => `<label for="${k}" data-t="${k}"></label><input id="${k}" type="range" min="${RANGE[k][0]}" max="${RANGE[k][1]}" step="${RANGE[k][2]}"><output id="${k}O"></output>`).join('')}<label for="floor" data-t="floor"></label><input id="floor" type="checkbox"><output id="floorO"></output></div>
<div class="grid">${[1, 2, 3, 4].map(i => `<section class="st"><h3 data-t="h${i}"></h3><ul data-t="f${i}"></ul><canvas data-c="c${i}"></canvas>${i === 4 ? '<div class="tip"></div>' : ''}</section>`).join('')}</div>
<ul class="note" data-t="note"></ul>`;

class RaymarchBeamDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('btd-lang') || lang; } catch (e) {}
    this.s = { lang, v: { ...BASE }, mode: 'm_range', hover: null };
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.bind();
    this.watchTheme();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.$('.st'));
    this.sync();
  }

  disconnectedCallback() { this.ro?.disconnect(); this.themeMO?.disconnect(); }

  watchTheme() {
    const de = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const th = de.dataset.theme;
      this.toggleAttribute('dark', th ? th === 'dark' : document.body.classList.contains('dark') || (!document.getElementById('theme-toggle') && mq.matches));
      this.draw();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  bind() {
    this.$('#floor').addEventListener('change', e => { this.s.v.floor = e.target.checked ? 1 : 0; this.sync(); });
    const c1 = this.$('[data-c=c1]');
    c1.addEventListener('wheel', e => {
      const z = Math.min(4, Math.max(0.2, (this.zoom || 1) * (e.deltaY > 0 ? 0.85 : 1 / 0.85)));
      if (z === (this.zoom || 1)) return;           // 끝까지 가면 페이지 스크롤에 넘김
      e.preventDefault(); this.zoom = z; this.drawScene();
    }, { passive: false });
    c1.addEventListener('dblclick', () => { this.zoom = 1; this.drawScene(); });
    for (const k of ROWS) this.$('#' + k).addEventListener('input', e => { this.s.v[k] = +e.target.value; this.sync(); });
    this.root.addEventListener('click', e => {
      const p = e.target.closest('[data-p]'); if (p) { this.s.v = preset(p.dataset.p, { ray: this.s.v.ray }); this.sync(); return; }
      const m = e.target.closest('[data-m]'); if (m) { this.s.mode = m.dataset.m; this.sync(); return; }
      const l = e.target.closest('[data-lang]'); if (!l) return;
      this.s.lang = l.dataset.lang;
      try { localStorage.setItem('btd-lang', this.s.lang); } catch (err) {}
      this.sync();
    });
    // 4. 원뿔 각 그래프: 커서 자리의 각과 네 값
    const cv = this.$('[data-c=c4]');
    cv.addEventListener('pointermove', e => { const b = cv.getBoundingClientRect(); this.s.hover = { x: e.clientX - b.left, y: e.clientY - b.top }; this.drawSweep(); });
    cv.addEventListener('pointerleave', () => { this.s.hover = null; this.drawSweep(); });
  }

  sync() {
    const { v, lang } = this.s, T = TXT[lang], r = calc(v);
    for (const el of this.$$('[data-t]')) { const t = T[el.dataset.t]; if (Array.isArray(t)) el.replaceChildren(...t.map(x => Object.assign(document.createElement('li'), { textContent: x }))); else el.textContent = t; }
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
    for (const b of this.$$('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m === this.s.mode);
    for (const b of this.$$('[data-m]')) b.title = T['k_' + b.dataset.m.slice(2)];   // 경로 설명은 툴팁
    this.$('[data-c=c1]').title = T.zoom;
    const keys = ['ha', 'aim', 'L', 's', 'cd', 'floor'];
    for (const b of this.$$('[data-p]')) { const want = preset(b.dataset.p, {}); b.setAttribute('aria-pressed', keys.every(k => want[k] === v[k])); }
    this.$('#floor').checked = !!v.floor; this.$('#floorO').textContent = v.floor ? T.on : T.off;
    for (const k of ROWS) { this.$('#' + k).value = v[k]; this.$('#' + k + 'O').textContent = v[k] + ' ' + RANGE[k][3]; }
    // 살펴볼 픽셀은 % 대신 «빔이 보이는 픽셀 가운데 몇 번째» 로 보임
    // 고른 시선: 빔이 보이는 시선 가운데 ray % 자리
    // 살펴볼 픽셀 = 빔 축 위 한 점(픽스처 → 빔 끝, 바닥이 있으면 바닥까지)을 보는 픽셀.
    // 보이는 픽셀 목록의 순번으로 고르면 빔 방향이 바뀔 때 목록이 바뀌어 다른 곳으로 튐 → 축 위 자리로 고정
    const axisEnd = (v.floor && r.g.uy < 0) ? Math.min(v.L, FIX_Y / -r.g.uy) : v.L;
    const pickAt = f => { const z = axisEnd * (0.02 + 0.96 * f), x = r.g.ux * z, y = FIX_Y + r.g.uy * z; return rayCost(v, r.g, Math.atan2(y - CAM_Y, x + v.cd)); };
    r.pick = r.vis.length ? pickAt(v.ray / 100) : null;
    // 장면에 그릴 시선 여럿(빔이 보이는 범위를 고르게)
    r.fan = r.vis.length ? Array.from({ length: 9 }, (_, i) => pickAt(i / 8)) : [];
    // 원뿔 각 4 ~ 60° 를 2° 간격으로 다시 계산(입력 하나당 29 번 × 320 시선, 해석식이라 가벼움)
    r.sweep = [];
    for (let a = 4; a <= 60; a += 2) r.sweep.push({ a, ...calc({ ...v, ha: a }).sum });
    this.r = r;
    this.draw();
  }

  colors() { const cs = getComputedStyle(this); const g = k => cs.getPropertyValue(k).trim(); return { ink: g('--ink'), mut: g('--mut'), line: g('--line'), acc: g('--acc'), c2: g('--c2'), c3: g('--c3'), fill: g('--fill') }; }
  modeColor(C, m) { return { m_orig: C.mut, m_back: C.c3, m_range: C.acc, m_need: C.c2 }[m]; }

  canvas(name) {
    const cv = this.$(`[data-c=${name}]`), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return null;
    cv.width = W * dpr; cv.height = H * dpr;
    const k = cv.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
    k.font = `13px ${getComputedStyle(this).fontFamily}`;
    return { k, W, H };
  }

  draw() { if (!this.r) return; this.drawScene(); this.drawStrip(); this.drawBars(); this.drawSweep(); }

  // 시선 하나에서 경로 m 이 걷는 스텝 번호 [처음, 끝)
  span(p, m) {
    return { m_orig: [0, p.N], m_back: [0, p.back], m_range: [p.iS, p.iEnd], m_need: [Math.ceil(p.iE), Math.floor(p.iX) + 1] }[m];
  }

  // 1. 옆 그림: 카메라(왼쪽) · 픽스처 · 원뿔 · 바운딩 구 · 바닥 · 고른 경로가 시선마다 걷는 구간
  drawScene() {
    const c = this.canvas('c1'); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], v = this.s.v, r = this.r, g = r.g, mode = this.s.mode, col = this.modeColor(C, mode);
    // 그림 범위 = 카메라 · 픽스처 · 원뿔(바운딩 구는 잘려도 둠). 바닥이 있으면 원뿔은 바닥까지만 보임
    const nX = -g.uy, nY = g.ux, e = v.L * g.k + R0;
    const cone = [[R0, 0], [e, v.L], [-e, v.L], [-R0, 0]].map(([w, z]) => [g.ux * z + nX * w, FIX_Y + g.uy * z + nY * w]);
    const xs = [-v.cd, 0, ...cone.map(q => q[0])], ys = [CAM_Y, FIX_Y, ...cone.map(q => Math.max(q[1], v.floor ? -60 : -1e9))];
    const x0 = Math.min(...xs) - 60, x1 = Math.max(...xs) + 60, y0 = Math.min(...ys, 0) - 40, y1 = Math.max(...ys) + 60;
    const sc = Math.min((W - 16) / (x1 - x0), (H - 30) / (y1 - y0)), ox = (W - (x1 - x0) * sc) / 2, oy = (H - (y1 - y0) * sc) / 2 - 8;
    // 휠 확대 · 축소: 맞춘 그림의 가운데를 기준으로 배율만 바꿈(1 = 맞춤, 작을수록 넓게 봄 → 바운딩 구 전체)
    const S = sc * (this.zoom || 1), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, cxs = ox + (mx - x0) * sc, cys = H - oy - (my - y0) * sc;
    const P = (x, y) => [cxs + (x - mx) * S, cys - (y - my) * S];
    k.save(); k.beginPath(); k.rect(0, 0, W, H); k.clip();
    // 바운딩 구(원본이 도는 깊이 구간의 기준). 중심은 원뿔 축 가운데
    const [bx, by] = P(g.ux * v.L / 2, FIX_Y + g.uy * v.L / 2); k.strokeStyle = C.mut; k.setLineDash([4, 4]); k.lineWidth = 1; k.beginPath(); k.arc(bx, by, g.R * S, 0, 7); k.stroke(); k.setLineDash([]);
    // 바닥
    if (v.floor) { const [, fy] = P(0, 0); k.strokeStyle = C.ink; k.lineWidth = 1.5; k.beginPath(); k.moveTo(0, fy); k.lineTo(W, fy); k.stroke(); }
    // 원뿔
    const pts = cone.map(q => P(...q));
    if (v.floor) { const [, fy] = P(0, 0); k.beginPath(); k.rect(0, 0, W, fy); k.clip(); }
    k.fillStyle = C.acc; k.globalAlpha = 0.18; k.beginPath(); pts.forEach((p, i) => i ? k.lineTo(...p) : k.moveTo(...p)); k.closePath(); k.fill(); k.globalAlpha = 1;
    k.restore();
    // 픽스처 · 카메라
    const [sx, sy] = P(0, FIX_Y); k.fillStyle = C.ink; k.fillRect(sx - 4, sy - 4, 8, 8);
    const [cx, cy] = P(-v.cd, CAM_Y); k.beginPath(); k.moveTo(cx, cy); k.lineTo(cx - 9, cy - 5); k.lineTo(cx - 9, cy + 5); k.fill();
    k.fillStyle = C.mut; k.textAlign = 'left'; k.textBaseline = 'bottom'; k.fillText(T.fix, sx + 7, sy - 3); k.fillText(T.cam, cx - 9, cy - 7);
    if (!r.fan.length) return;
    // 시선마다(가는 선): 카메라 → 걷기 시작은 아주 옅게, 걷는 구간 중 빛을 더하지 않는 스텝은 점선, 원뿔 안 스텝은 실선, 시작 · 끝 점
    const walk = (p, w, dot) => {
      const at = i => { const t = p.t0 + i * v.s; return P(-v.cd + p.dx * t, CAM_Y + p.dy * t); };
      const [a, b] = this.span(p, mode), [na, nb] = this.span(p, 'm_need');
      if (b <= a) return at;
      k.strokeStyle = col; k.lineWidth = w; k.globalAlpha = 0.6; k.setLineDash([3, 3]);
      k.beginPath(); k.moveTo(...at(a)); k.lineTo(...at(b)); k.stroke(); k.setLineDash([]); k.globalAlpha = 1;
      const ca = Math.max(a, na), cb = Math.min(b, nb);
      if (cb > ca) { k.lineWidth = w + 0.5; k.beginPath(); k.moveTo(...at(ca)); k.lineTo(...at(cb)); k.stroke(); }
      k.fillStyle = col; for (const i of [a, b]) { k.beginPath(); k.arc(...at(i), dot, 0, 7); k.fill(); }
      return at;
    };
    for (const p of r.fan) {
      const at = walk(p, 1, 1.8), [a] = this.span(p, mode);
      k.strokeStyle = C.line; k.lineWidth = 0.75; k.beginPath(); k.moveTo(cx, cy); k.lineTo(...at(a)); k.stroke();
    }
    // 살펴볼 픽셀: 카메라에서 나가는 시선 전체(가는 실선) + 걷는 구간(굵게) + 이름
    const q = r.pick; if (!q) return;
    const atq = i => { const t = q.t0 + i * v.s; return P(-v.cd + q.dx * t, CAM_Y + q.dy * t); };
    k.strokeStyle = C.ink; k.lineWidth = 1; k.beginPath(); k.moveTo(cx, cy); k.lineTo(...atq(q.N)); k.stroke();
    walk(q, 2.5, 3);
    const lx = cx + q.dx * 46, ly = cy - q.dy * 46;
    k.fillStyle = C.ink; k.textAlign = 'left'; k.textBaseline = q.dy > 0 ? 'bottom' : 'top'; k.fillText(T.pix, lx, ly + (q.dy > 0 ? -4 : 4));
  }

  // 2. 살펴볼 픽셀의 스텝 막대: 세 경로 + 원뿔 안 스텝
  drawStrip() {
    const c = this.canvas('c2'); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], p = this.r.pick;
    if (!p) { k.fillStyle = C.mut; k.fillText(T.none, 4, 16); return; }
    const rows = [...MODES, 'm_need'], L = Math.max(...rows.map(m => k.measureText(T[m]).width)) + 10, R = 34, bw = W - L - R;
    const rh = Math.min(20, (H - 8) / 4 - 8), gap = (H - 4 * rh) / 4, X = i => L + bw * Math.min(1, Math.max(0, i / p.N));
    const need = this.span(p, 'm_need');
    rows.forEach((m, j) => {
      const y = gap / 2 + j * (rh + gap), col = this.modeColor(C, m), [a, b] = this.span(p, m), sel = m === this.s.mode;
      k.strokeStyle = C.line; k.lineWidth = 1; k.strokeRect(L + .5, y + .5, bw - 1, rh - 1);
      if (b > a) { k.fillStyle = col; k.globalAlpha = m === 'm_need' ? 0.9 : 0.35; k.fillRect(X(a), y, Math.max(1.5, X(b) - X(a)), rh); k.globalAlpha = 1; }
      const na = Math.max(a, need[0]), nb = Math.min(b, need[1]);
      if (m !== 'm_need' && nb > na) { k.fillStyle = col; k.fillRect(X(na), y, Math.max(1.5, X(nb) - X(na)), rh); }
      k.font = `${sel ? 600 : 400} 13px ${getComputedStyle(this).fontFamily}`;
      k.fillStyle = C.ink; k.textAlign = 'right'; k.textBaseline = 'middle'; k.fillText(T[m], L - 6, y + rh / 2);
      k.fillStyle = C.mut; k.textAlign = 'left'; k.fillText(String(Math.max(0, b - a)), L + bw + 6, y + rh / 2);
    });
  }

  // 3. 화면 전체 스텝, 원본 대비 %
  drawBars() {
    const c = this.canvas('c3'); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], s = this.r.sum;
    if (!s.px) { k.fillStyle = C.mut; k.fillText(T.none, 4, 16); return; }
    const rows = [...MODES, 'm_need'], L = Math.max(...rows.map(m => k.measureText(T[m]).width)) + 10, R = 42, bw = W - L - R;
    const rh = Math.min(20, (H - 8) / 4 - 8), gap = (H - 4 * rh) / 4;
    rows.forEach((m, j) => {
      const y = gap / 2 + j * (rh + gap), val = s[m.slice(2)], w = bw * val / s.orig, sel = m === this.s.mode;
      k.fillStyle = this.modeColor(C, m); k.fillRect(L, y, Math.max(1.5, w), rh);
      k.font = `${sel ? 600 : 400} 13px ${getComputedStyle(this).fontFamily}`;
      k.fillStyle = C.ink; k.textAlign = 'right'; k.textBaseline = 'middle'; k.fillText(T[m], L - 6, y + rh / 2);
      k.fillStyle = C.mut; k.textAlign = 'left'; k.fillText((100 * val / s.orig).toFixed(0) + ' %', L + Math.max(1.5, w) + 6, y + rh / 2);
    });
  }

  // 4. 원뿔 각 → 화면 전체 스텝. 범례는 커서를 올렸을 때 상자로
  drawSweep() {
    const c = this.canvas('c4'); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], sw = this.r.sweep, v = this.s.v, hv = this.s.hover;
    const L = 8, R = 18, top = 8, bot = 22, max = Math.max(1, ...sw.map(d => d.orig));
    const X = a => L + (W - L - R) * (a - 4) / 56, Y = y => top + (H - top - bot) * (1 - y / max);
    k.strokeStyle = C.line; k.lineWidth = 1; k.beginPath(); k.moveTo(L, top); k.lineTo(L, H - bot); k.lineTo(W - R, H - bot); k.stroke();
    k.fillStyle = C.mut; k.textAlign = 'center'; k.textBaseline = 'top';
    for (const a of [4, 20, 40, 60]) k.fillText(a + '°', X(a), H - bot + 4);
    k.strokeStyle = C.mut; k.setLineDash([3, 3]); k.beginPath(); k.moveTo(X(v.ha), top); k.lineTo(X(v.ha), H - bot); k.stroke(); k.setLineDash([]);
    const rows = [...MODES, 'm_need'];
    for (const m of rows) {
      const key = m.slice(2); k.strokeStyle = this.modeColor(C, m); k.lineWidth = m === this.s.mode ? 3 : 1.5;
      if (m === 'm_need') k.setLineDash([4, 3]);
      k.beginPath(); sw.forEach((d, i) => i ? k.lineTo(X(d.a), Y(d[key])) : k.moveTo(X(d.a), Y(d[key]))); k.stroke(); k.setLineDash([]);
    }
    const tip = this.$('.tip');
    if (!hv || hv.x < L || hv.x > W - R) { tip.style.display = 'none'; return; }
    const d = sw.reduce((b, q) => Math.abs(X(q.a) - hv.x) < Math.abs(X(b.a) - hv.x) ? q : b);
    k.strokeStyle = C.ink; k.lineWidth = 1; k.beginPath(); k.moveTo(X(d.a), top); k.lineTo(X(d.a), H - bot); k.stroke();
    for (const m of rows) { k.fillStyle = this.modeColor(C, m); k.beginPath(); k.arc(X(d.a), Y(d[m.slice(2)]), 3, 0, 7); k.fill(); }
    tip.innerHTML = `<b>${d.a}°</b><br>` + rows.map(m => `<i style="background:${this.modeColor(C, m)}"></i>${T[m]} ${fmt(d[m.slice(2)])} (${(100 * d[m.slice(2)] / (d.orig || 1)).toFixed(0)} %)`).join('<br>');
    tip.style.display = 'block';
    const cv = this.$('[data-c=c4]'), tw = tip.offsetWidth, left = cv.offsetLeft + X(d.a) + (X(d.a) + 12 + tw > W ? -12 - tw : 12);
    tip.style.left = left + 'px'; tip.style.top = cv.offsetTop + 6 + 'px';
  }
}
if (!customElements.get('raymarch-beam-demo')) customElements.define('raymarch-beam-demo', RaymarchBeamDemo);
