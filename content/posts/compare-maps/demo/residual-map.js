// <residual-map-demo> — 하이패스 맵(원본 − 블러) 놀이터. 그라데이션에 띠(기울기 꺾임 · 사인 링 등)를 숨기고, 블러 반경 σ · 배율을 바꿔 봄.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-residual-map.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 모형: 광원 둘레 그라데이션(코드값) + 원본 종류별 무늬(첫 화면은 기울기 꺾임) + 렌더 노이즈(가우스) → 8 비트 반올림. 하이패스 = 원본 − 가우스 블러(σ), 회색 128 위에 × 배율.
// 배치: 프리셋 → 입력(묶음마다 한 줄씩) → 작은 맵 셋(1 원본 → 2 블러 → 3 하이패스 맵) → 같은 가로줄의 단면 그래프 하나(원본 · 블러 / 하이패스 맵을 버튼으로 바꿈). 맵을 끌면 가로줄이 옮겨짐.
// 원본에 그리기: 밝게 · 어둡게를 켜고 원본을 끌면 붓 자국(가우스 단면, 지름 = 반값 너비)이 8 비트 반올림 전에 더해짐. 붓을 떼면 가로줄이 그 위치로 옮겨짐. 프리셋 · 원본 종류를 바꿔도 남고 «지우기» 로 없앰.

const TXT = {
  ko: {
    preset: '프리셋', p_base: '기준', p_none: '무늬 없음', p_small: 'σ 작게', p_big: 'σ 크게', p_low: '배율 낮게', p_noisy: '노이즈 큼',
    mode: '원본 종류', s_ring: '사인 링', s_step: '양자화 계단', s_kink: '기울기 꺾임', s_edge: '경계', s_wide: '넓은 얼룩',
    amp_s_ring: '링 진폭(코드값)', amp_s_step: '계단 간격(코드값)', amp_s_kink: '꺾임 배수', amp_s_edge: '경계 높이(코드값)', amp_s_wide: '얼룩 높이(코드값)',
    d_s_ring: '사인 링을 얹음', d_s_step: '계단으로 반올림', d_s_kink: '기울기가 꺾임', d_s_edge: '밝은 원판을 얹음', d_s_wide: '넓은 얼룩을 얹음', code8: '8 비트 코드값',
    edit: '원본에 그리기', e_up: '밝게', e_down: '어둡게', e_clear: '지우기', brush: '붓', size: '지름(px)', power: '세기(코드값)',
    noise: '노이즈(코드값)', sigma: '블러 반경 σ(px)', gain: '배율',
    g_src: '원본', g_map: '계산', g_view: '표시',
    h1: '1 원본', h2: '2 블러', h3: '3 하이패스 맵', h4: '가로줄 단면',
    f1: ['분석할 렌더 결과', '8 비트 코드값'], f2: ['픽셀별 주변 평균 밝기', '가우스 블러, 반경 σ'], f3: ['원본 − 블러', '128 + 하이패스 × 배율'],
    f4: [], x: '가로 위치(px)', v_ob: '원본 · 블러', v_r: '하이패스 맵', lg: ['실선 = 원본', '점선 = 블러'],
    note: ['하이패스 R = Y − G<sub>σ</sub> ∗ Y', 'Y = 원본 밝기, G<sub>σ</sub> ∗ Y = 반경 σ 가우스 블러(주변 평균)'],
    res: '표준편차',
    t_orig: '원본', t_blur: '블러', t_res: '하이패스', t_draw: '그림 값', code: '코드',
  },
  en: {
    preset: 'Presets', p_base: 'Base', p_none: 'No pattern', p_small: 'Small σ', p_big: 'Large σ', p_low: 'Low gain', p_noisy: 'Noisy',
    mode: 'Source', s_ring: 'Sine ring', s_step: 'Quantized steps', s_kink: 'Slope kinks', s_edge: 'Edge', s_wide: 'Wide blob',
    amp_s_ring: 'Ring amplitude (code)', amp_s_step: 'Step size (code)', amp_s_kink: 'Kink scale', amp_s_edge: 'Edge height (code)', amp_s_wide: 'Blob height (code)',
    d_s_ring: 'Sine ring added', d_s_step: 'Rounded to steps', d_s_kink: 'Kinked slope', d_s_edge: 'Bright disc added', d_s_wide: 'Wide blob added', code8: '8-bit codes',
    edit: 'Draw on original', e_up: 'Brighter', e_down: 'Darker', e_clear: 'Clear', brush: 'Brush', size: 'Diameter (px)', power: 'Strength (code)',
    noise: 'Noise (code)', sigma: 'Blur radius σ (px)', gain: 'Gain',
    g_src: 'Source', g_map: 'Compute', g_view: 'Display',
    h1: '1 Original', h2: '2 Blur', h3: '3 High-pass', h4: 'One row',
    f1: ['The render to analyze', '8-bit codes'], f2: ['Local mean per pixel', 'Gaussian, radius σ'], f3: ['Original − blur', '128 + result × gain'],
    f4: [], x: 'Horizontal position (px)', v_ob: 'Original · blur', v_r: 'High-pass map', lg: ['Solid = original', 'Dashed = blur'],
    note: ['High-pass R = Y − G<sub>σ</sub> ∗ Y', 'Y = original luminance, G<sub>σ</sub> ∗ Y = Gaussian blur of radius σ (local mean)'],
    res: 'Std. dev.',
    t_orig: 'Original', t_blur: 'Blur', t_res: 'High-pass', t_draw: 'drawn as', code: 'code',
  },
};

// 프리셋은 원본 종류를 바꾸지 않음. 무늬 세기(amp)는 원본 종류의 기본값(무늬 없음이면 최솟값)으로 둠.
const PRESETS = {
  p_base: { noise: 0.5, sigma: 8, gain: 40 },
  p_none: { noise: 0.5, sigma: 8, gain: 40 },
  p_small: { noise: 0.5, sigma: 2, gain: 40 },
  p_big: { noise: 0.5, sigma: 30, gain: 40 },
  p_low: { noise: 0.5, sigma: 8, gain: 4 },
  p_noisy: { noise: 2, sigma: 8, gain: 40 },
};
// 원본 종류. r = 무늬 세기 슬라이더의 [최소, 최대, 간격], def = 기본값.
//   s_ring 사인 링(진폭) · s_step 양자화 계단(반올림 간격, 1 = 8 비트 그대로)
//   s_kink 기울기 꺾임(32 px 마다 직선 보간한 값과의 차 × 배수, 1 = 직선 보간 그대로) · s_edge 경계(원판 밝기) · s_wide 넓은 얼룩(가우스 반경 32 px 의 높이) — 하이패스 맵의 약점: σ 보다 넓은 변화는 블러가 따라가 맵에 안 남음
const MODES = ['s_kink', 's_ring', 's_step', 's_edge', 's_wide'];   // 맨 앞이 첫 화면
const SRC = { s_ring: { r: [0, 3, 0.1], def: 1 }, s_step: { r: [1, 8, 1], def: 3 }, s_kink: { r: [0, 5, 0.1], def: 3 }, s_edge: { r: [0, 40, 1], def: 10 }, s_wide: { r: [0, 40, 1], def: 20 } };
const ROWS = ['amp', 'noise', 'sigma', 'gain'];
const RANGE = { amp: [0, 3, 0.1], noise: [0, 3, 0.1], sigma: [0.5, 40, 0.5], gain: [1, 200, 1] };
const FMT = { amp: v => (+v).toFixed(SRC[curMode].r[2] < 1 ? 1 : 0), noise: v => v.toFixed(1), sigma: v => v.toFixed(1), gain: v => `×${v}` };
const PANELS = ['img', 'img', 'img', 'plot'];
const GRID = 'r3';
// 입력을 «무엇을 바꾸나» 로 나눔: 원본 · 계산 · 표시. DEPS = 그림마다 그것을 바꾸는 묶음.
const GROUPS = [{ k: 'g_src', col: 'c2', rows: ['amp', 'noise'] }, { k: 'g_map', col: 'acc', rows: ['sigma'] }, { k: 'g_view', col: 'c3', rows: ['gain'] }];
const DEPS = [['g_src'], ['g_src', 'g_map'], ['g_src', 'g_map', 'g_view'], ['g_src', 'g_map']];
const N = 200;
const BRUSH = { size: { r: [2, 80, 1], def: 6 }, power: { r: [1, 40, 1], def: 4 } };
let curMode = 's_kink';

// ---------- 공통: 난수 · 블러 · 그리기 (compare-maps 예제 다섯이 같은 코드를 씀) ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const normal = r => () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };

// 가우스 블러(가로 → 세로 두 번). 가장자리는 끝 픽셀을 늘려 씀.
function blur(src, W, H, s) {
  if (s <= 0) return Float32Array.from(src);
  const rad = Math.ceil(s * 3), k = new Float32Array(2 * rad + 1); let sum = 0;
  for (let i = -rad; i <= rad; i++) sum += k[i + rad] = Math.exp(-i * i / (2 * s * s));
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { let a = 0; for (let i = -rad; i <= rad; i++) a += k[i + rad] * src[o + clamp(x + i, 0, W - 1)]; tmp[o + x] = a; } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let i = -rad; i <= rad; i++) a += k[i + rad] * tmp[clamp(y + i, 0, H - 1) * W + x]; out[y * W + x] = a; }
  return out;
}

const q8 = a => a.map(v => clamp(Math.round(v), 0, 255));   // 8 비트 반올림(코드값 0 ~ 255)

// 코드값 배열을 캔버스에 그림. f 가 있으면 값 → [r, g, b] 또는 회색 한 값.
function paint(c, a, W, H, f) {
  c.width = W; c.height = H;
  const k = c.getContext('2d'), im = k.createImageData(W, H), d = im.data;
  for (let i = 0; i < W * H; i++) {
    const v = f ? f(a[i], i) : a[i], o = i * 4;
    if (Array.isArray(v)) { d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; } else d[o] = d[o + 1] = d[o + 2] = clamp(Math.round(v), 0, 255);
    d[o + 3] = 255;
  }
  k.putImageData(im, 0, 0);
}

// 부호 있는 값 → 색. 음수(어두워짐) 파랑 · 양수(밝아짐) 주황, 0 은 회색 128.
const signed = (v, g) => { const t = clamp(v * g / 127, -1, 1); return t < 0 ? [128 + t * 91, 128 + t * 29, 128 - t * 107] : [128 + t * 89, 128 - t * 9, 128 - t * 122]; };

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#2563EB;--c2:#16A34A;--c3:#D97706;--c4:#DB2777;--card:#f3f4f6;--tip:#ffffff;font:13px/1.6 var(--btd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
[hidden]{display:none!important}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#60A5FA;--c2:#4ADE80;--c3:#FBBF24;--c4:#F472B6;--card:rgba(255,255,255,.04);--tip:#23262d}
*{box-sizing:border-box;min-width:0}
button{font:inherit;line-height:1;cursor:pointer}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px}
.bar .sp{flex:1}
.bar button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 10px;height:28px}
.bar button:disabled{opacity:.45;cursor:default}
.bar button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.in{display:grid;grid-auto-rows:30px;grid-template-columns:auto minmax(0,1fr) 64px auto minmax(0,1fr) 64px;gap:2px 14px;align-items:center;margin:0 0 20px}
.in label{color:var(--mut);white-space:nowrap}
.in input{width:100%;accent-color:var(--acc)}
.in input[type=range]{-webkit-appearance:none;appearance:none;height:16px;margin:0;background:none;cursor:pointer}
.in input[type=range]::-webkit-slider-runnable-track{height:3px;border-radius:2px;background:var(--line)}
.in input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;margin-top:-4.5px;border:0;border-radius:50%;background:var(--acc)}
.in input[type=range]::-moz-range-track{height:3px;border-radius:2px;background:var(--line)}
.in input[type=range]::-moz-range-thumb{width:12px;height:12px;border:0;border-radius:50%;background:var(--acc)}
.in output{text-align:right;font-variant-numeric:tabular-nums}
.in.grp{grid-template-columns:max-content max-content minmax(0,1fr) 64px;row-gap:0}
.gh{display:flex;align-items:center;gap:6px;padding-right:10px}
.gh b{font-weight:600}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--gc)}
.in.grp input[type=range]::-webkit-slider-thumb{background:var(--gc,var(--acc))}
.in.grp input[type=range]::-moz-range-thumb{background:var(--gc,var(--acc))}
.st h3{display:flex;align-items:center;gap:8px}
.deps{display:inline-flex;gap:3px}
.st h3 small{font-size:13px;font-weight:400;color:var(--mut)}
.grid.r3 .st:not(.full) h3{white-space:nowrap;overflow:hidden}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;position:relative}
.grid.r3{grid-template-columns:repeat(3,minmax(0,1fr))}.grid .st.full{grid-column:1/-1}
.grid.r3 .st{display:flex;flex-direction:column}.grid.r3 .st:not(.full) ul{padding-left:0;list-style-position:inside}.grid.r3 .st:not(.full) li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.grid.r3 canvas.img{max-width:180px;margin:0 auto}
.bar .lbl{color:var(--mut);margin-right:4px}
.st{background:var(--card);border-radius:8px;padding:14px 16px}
.st h3{font-size:16px;font-weight:600;line-height:1.4;margin:0 0 10px}
.st ul,.note{color:var(--mut);margin:0 0 12px;padding-left:16px}
.st ul{margin:10px 0 0}
.st canvas{display:block;width:100%}
.st canvas.img{aspect-ratio:1;height:auto;max-width:260px;margin:0 auto;image-rendering:pixelated;border-radius:4px}
.st canvas.wide{aspect-ratio:2;height:auto;image-rendering:pixelated;border-radius:4px}
.st canvas.plot{height:190px}
.tip{position:absolute;z-index:2;pointer-events:none;background:var(--tip);border:1px solid var(--line);border-radius:6px;padding:6px 9px;line-height:1.6;font-variant-numeric:tabular-nums;white-space:nowrap;display:none}
.tip i{display:inline-block;width:10px;height:3px;margin:0 5px 3px 0;vertical-align:middle}
.note{margin:20px 0 0}
@container (max-width:560px){.in,.in.grp{grid-template-columns:auto minmax(0,1fr) 64px}.gh{grid-column:1/-1}.gh[data-more]{display:none}.grid,.grid.r3{grid-template-columns:1fr}}
`;


// 입력 묶음. GROUPS 가 있으면 «무엇을 바꾸나» 별로 줄을 나누고 묶음 이름 · 색을 붙임(색은 그림 제목의 점과 같음).
const slider = k => `<label for="${k}" data-t="${k}"></label><input id="${k}" type="range" min="${RANGE[k][0]}" max="${RANGE[k][1]}" step="${RANGE[k][2]}"><output id="${k}O"></output>`;
const INPUTS = () => typeof GROUPS === 'undefined' ? `<div class="in">${ROWS.map(slider).join('')}</div>`
  : `<div class="in grp">${GROUPS.map(g => g.rows.map((k, i) => `<span class="gh"${i ? ' data-more' : ''} style="--gc:var(--${g.col})">${i ? '' : `<i class="dot"></i><b data-t="${g.k}"></b>`}</span>${slider(k).replace('<input id=', `<input data-g="${g.k}" style="--gc:var(--${g.col})" id=`)}`).join('')).join('')}</div>`;
// 그림 제목 앞의 점: 그 그림을 바꾸는 입력 묶음의 색. 모드마다 다르면 DEPS 를 함수(m => 그림별 목록)로 씀.
const DEPS_OF = m => typeof DEPS === 'function' ? DEPS(m) : DEPS;
const DEPS_ALL = i => [...new Set((typeof MODES !== 'undefined' ? MODES : [null]).flatMap(m => DEPS_OF(m)[i]))];
const DOTS = i => typeof DEPS === 'undefined' ? '' : `<span class="deps">${DEPS_ALL(i).map(k => `<i class="dot" data-g="${k}" style="--gc:var(--${GROUPS.find(g => g.k === k).col})"></i>`).join('')}</span>`;

const HTML = `
<div class="bar"><span class="lbl" data-t="preset"></span>${Object.keys(PRESETS).map(k => `<button type="button" data-p="${k}" data-t="${k}"></button>`).join('')}
  <span class="sp"></span><button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div>
${typeof MODES !== 'undefined' ? `<div class="bar"><span class="lbl" data-t="mode"></span>${MODES.map(m => `<button type="button" data-m="${m}" data-t="${m}"></button>`).join('')}</div>` : ''}
<div class="bar"><span class="lbl" data-t="edit"></span>${['e_up', 'e_down'].map(k => `<button type="button" data-e="${k}" data-t="${k}" aria-pressed="false"></button>`).join('')}<button type="button" data-clear data-t="e_clear" disabled></button></div>
<div class="in grp" data-brush hidden>${Object.entries(BRUSH).map(([k, b], i) => `<span class="gh"${i ? ' data-more' : ''}>${i ? '' : '<b data-t="brush"></b>'}</span><label for="${k}" data-t="${k}"></label><input id="${k}" type="range" min="${b.r[0]}" max="${b.r[1]}" step="${b.r[2]}" value="${b.def}" style="--gc:var(--c2)"><output id="${k}O">${b.def}</output>`).join('')}</div>
${INPUTS()}
<div class="grid${typeof GRID !== 'undefined' ? ' ' + GRID : ''}">${PANELS.map((p, i) => `<section class="st${p.startsWith('plot') && typeof GRID !== 'undefined' ? ' full' : ''}"><h3>${DOTS(i)}<span data-t="h${i + 1}"></span></h3><canvas class="${p}" data-c="c${i + 1}"></canvas><ul data-u="f${i + 1}"></ul></section>`).join('')}<div class="tip"></div></div>
<ul class="note" data-u="note"></ul>`;

// 예제 틀: 프리셋 · 한/EN · 슬라이더 · 테마 · 툴팁. 예제마다 compute() · draw() · bullets() · tip() 를 채움.
class MapDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('btd-lang') || lang; } catch (e) {}
    const p0 = Object.keys(PRESETS)[0];
    this.s = { lang, p: p0, v: { ...PRESETS[p0] }, m: typeof MODES !== 'undefined' ? MODES[0] : null };
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.bindBase();
    this.bind?.();
    this.watchTheme();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.$('.grid'));
    this.sync(true);
  }

  disconnectedCallback() { this.ro?.disconnect(); this.themeMO?.disconnect(); }

  watchTheme() {
    const de = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const th = de.dataset.theme;
      const dark = th ? th === 'dark' : document.body.classList.contains('dark') || (!document.getElementById('theme-toggle') && mq.matches);
      this.toggleAttribute('dark', dark);
      if (this.r) this.draw();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  bindBase() {
    for (const k of ROWS) this.$('#' + k).addEventListener('input', e => { this.s.v[k] = +e.target.value; this.s.p = null; this.sync(true); });
    this.root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.lang) { this.s.lang = b.dataset.lang; try { localStorage.setItem('btd-lang', this.s.lang); } catch (e) {} this.sync(false); }
      if (b.dataset.p) { this.s.p = b.dataset.p; this.s.v = { ...PRESETS[b.dataset.p] }; this.sync(true); }
      if (b.dataset.m) { this.s.m = b.dataset.m; this.sync(true); }
    });
    const tip = this.$('.tip'), grid = this.$('.grid');
    for (const c of this.$$('canvas')) {
      c.addEventListener('mousemove', e => {
        const r = c.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, w = (e.clientY - r.top) / r.height;
        const h = this.r && this.tip(c.dataset.c, u, w);
        if (!h) { tip.style.display = 'none'; return; }
        tip.innerHTML = h; tip.style.display = 'block';
        const g = grid.getBoundingClientRect(), x = e.clientX - g.left, y = e.clientY - g.top, tw = tip.offsetWidth;
        tip.style.left = (x + 14 + tw > g.width ? x - 14 - tw : x + 14) + 'px'; tip.style.top = y + 14 + 'px';
      });
      c.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    }
  }

  sync(recompute) {
    const T = TXT[this.s.lang], v = this.s.v;
    for (const k of ROWS) { this.$('#' + k).value = v[k]; this.$('#' + k + 'O').textContent = FMT[k](v[k]); }
    for (const el of this.$$('[data-t]')) el.textContent = T[el.dataset.t] ?? '';
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === this.s.lang);
    for (const b of this.$$('[data-p]')) b.setAttribute('aria-pressed', b.dataset.p === this.s.p);
    for (const b of this.$$('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m === this.s.m);
    if (typeof DEPS !== 'undefined') this.$$('.st').forEach((st, i) => st.querySelectorAll('.deps [data-g]').forEach(d => { d.hidden = !DEPS_OF(this.s.m)[i].includes(d.dataset.g); }));
    if (recompute) this.r = this.compute();
    this.fillLists();
    this.draw();
  }

  fillLists() {
    const T = TXT[this.s.lang], B = this.bullets ? this.bullets(T) : {};
    for (const el of this.$$('[data-u]')) {
      const items = B[el.dataset.u] || T[el.dataset.u] || [];
      el.innerHTML = items.map(t => `<li>${t}</li>`).join('');
      el.hidden = !items.length;
    }
  }

  colors() { const cs = getComputedStyle(this), v = k => cs.getPropertyValue(k).trim(); return { ink: v('--ink'), mut: v('--mut'), line: v('--line'), acc: v('--acc'), c2: v('--c2'), c3: v('--c3') }; }

  // 선 그래프. series: [{ y, col, dash, w }], x 는 0 ~ n−1. yr: [아래, 위]. 가로 0 선이 범위 안이면 그림.
  plot(c, series, yr, xlabel) {
    const C = this.colors(), dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W) return null;
    c.width = W * dpr; c.height = H * dpr;
    const k = c.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
    const n = series[0].y.length, L = 40, R = 8, T = 8, B = xlabel ? 24 : 8;
    const X = i => L + i / (n - 1) * (W - L - R), Y = v => H - B - (v - yr[0]) / (yr[1] - yr[0]) * (H - T - B);
    k.font = `13px ${getComputedStyle(this).fontFamily}`; k.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const v = yr[0] + (yr[1] - yr[0]) * i / 4, y = Math.round(Y(v)) + .5;
      k.strokeStyle = C.line; k.beginPath(); k.moveTo(L, y); k.lineTo(W - R, y); k.stroke();
      k.fillStyle = C.mut; k.textAlign = 'right'; k.textBaseline = 'middle';
      k.fillText(Math.abs(v) < 1e-9 ? '0' : +v.toFixed(Math.abs(yr[1] - yr[0]) < 8 ? 1 : 0), L - 6, y);
    }
    if (xlabel) { k.textAlign = 'center'; k.textBaseline = 'alphabetic'; k.fillText(xlabel, L + (W - L - R) / 2, H - 4); }
    k.save(); k.beginPath(); k.rect(L, T - 2, W - L - R, H - T - B + 4); k.clip();
    for (const s of series) {
      k.strokeStyle = C[s.col] || s.col; k.lineWidth = s.w || 1.5; k.lineJoin = 'round'; k.setLineDash(s.dash || []); k.beginPath();
      s.y.forEach((v, i) => i ? k.lineTo(X(i), Y(v)) : k.moveTo(X(i), Y(v)));
      k.stroke();
    }
    k.restore(); k.setLineDash([]);
    return { X, Y, L, R, W };
  }
}

// 광원 둘레 그라데이션(중심에서 거리 d 의 함수) + 원본 종류별 무늬 + 노이즈 → 8 비트
const base = d => 40 + 70 * Math.exp(-((d / (N / 2) / 0.9) ** 2));
function scene(m, amp, noise, drawn) {
  const g = normal(rng(7)), a = new Float32Array(N * N), K = 32;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - N / 2, y - N / 2), r = d / (N / 2), f = base(d), e = noise * g();
    let v;
    if (m === 's_ring') v = f + amp * clamp((r - 0.12) / 0.1, 0, 1) * clamp((0.85 - r) / 0.1, 0, 1) * Math.sin(2 * Math.PI * d / 14) + e;
    else if (m === 's_step') v = Math.round(f / amp) * amp + e;                         // 노이즈는 반올림 뒤에 더함(앞에 더하면 디더가 되어 계단이 묻힘)
    else if (m === 's_kink') { const i = Math.floor(d / K), t = d / K - i; v = f + amp * (base(i * K) * (1 - t) + base((i + 1) * K) * t - f) + e; }
    else if (m === 's_edge') v = f + (Math.hypot(x - N * 0.64, y - N * 0.36) < N * 0.17 ? amp : 0) + e;
    else v = f + amp * Math.exp(-((x - N * 0.66) ** 2 + (y - N * 0.36) ** 2) / (2 * 32 * 32)) + e;
    a[y * N + x] = v + drawn[y * N + x];
  }
  return q8(a);
}
const std = a => { let m = 0, q = 0; for (const v of a) m += v; m /= a.length; for (const v of a) q += (v - m) ** 2; return Math.sqrt(q / a.length); };

class ResidualMapDemo extends MapDemo {
  bind() {
    this.row = N >> 1; this.view = 'v_r';
    this.drawn = new Float32Array(N * N); this.brush = { size: BRUSH.size.def, power: BRUSH.power.def }; this.tool = null;
    this.bindBrush();
    const h = this.$('[data-c=c4]').parentElement.querySelector('h3'), bar = document.createElement('div');
    bar.className = 'bar'; bar.innerHTML = ['v_ob', 'v_r'].map(v => `<button type="button" data-v="${v}" data-t="${v}"></button>`).join('');
    h.after(bar);
    bar.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; this.view = b.dataset.v; this.fillLists(); this.draw(); });
    for (const n of ['c1', 'c2', 'c3']) {
      const c = this.$(`[data-c=${n}]`), set = e => { const r = c.getBoundingClientRect(); this.row = clamp(Math.floor((e.clientY - r.top) / r.height * N), 0, N - 1); this.fillLists(); this.draw(); };
      c.style.cursor = 'row-resize'; c.style.touchAction = 'none';
      c.addEventListener('pointerdown', e => { if (n === 'c1' && this.tool) return; this.drag = true; c.setPointerCapture(e.pointerId); set(e); });
      c.addEventListener('pointermove', e => { if (this.drag) set(e); });
      for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { this.drag = false; });
    }
  }

  // 원본에 그리기. 한 획 안에서는 겹쳐 지나가도 세기가 쌓이지 않음(획마다 최댓값만 씀). 획을 새로 그으면 쌓임.
  bindBrush() {
    const c = this.$('[data-c=c1]'), clear = this.$('[data-clear]');
    let stroke = null, queued = false;
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N]; };
    const redo = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; this.r = this.compute(); this.fillLists(); this.draw(); });
    };
    const dab = ([x1, y1]) => {
      const { from: [x0, y0], base, mask, amp, s } = stroke, R = s * 3, dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
      const xa = Math.max(0, Math.floor(Math.min(x0, x1) - R)), xb = Math.min(N - 1, Math.max(x0, x1) + R);
      const ya = Math.max(0, Math.floor(Math.min(y0, y1) - R)), yb = Math.min(N - 1, Math.max(y0, y1) + R);
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const px = x + .5 - x0, py = y + .5 - y0, t = L ? clamp((px * dx + py * dy) / L, 0, 1) : 0, d2 = (px - t * dx) ** 2 + (py - t * dy) ** 2;
        const i = y * N + x, v = Math.exp(-d2 / (2 * s * s));
        if (v > mask[i]) { mask[i] = v; this.drawn[i] = base[i] + amp * v; }
      }
      stroke.from = [x1, y1]; clear.disabled = false; redo();
    };
    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-e]');
      if (b) {
        this.tool = this.tool === b.dataset.e ? null : b.dataset.e;
        for (const k of this.$$('[data-e]')) k.setAttribute('aria-pressed', k.dataset.e === this.tool);
        this.$('[data-brush]').hidden = !this.tool;
        c.style.cursor = this.tool ? 'crosshair' : 'row-resize';
      }
      if (e.target.closest('[data-clear]')) { this.drawn.fill(0); clear.disabled = true; redo(); }
    });
    for (const k of Object.keys(BRUSH)) this.$('#' + k).addEventListener('input', e => { this.brush[k] = +e.target.value; this.$('#' + k + 'O').textContent = e.target.value; });
    c.addEventListener('pointerdown', e => {
      if (!this.tool || e.button) return;
      c.setPointerCapture(e.pointerId); this.pen = at(e);
      stroke = { from: this.pen, base: this.drawn.slice(), mask: new Float32Array(N * N), amp: this.brush.power * (this.tool === 'e_up' ? 1 : -1), s: this.brush.size / 2.355 };
      dab(this.pen);
    });
    c.addEventListener('pointermove', e => { if (!this.tool) return; this.pen = at(e); if (stroke) dab(this.pen); else this.drawOriginal(); });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { if (!stroke) return; this.row = clamp(Math.floor(stroke.from[1]), 0, N - 1); stroke = null; redo(); });
    c.addEventListener('pointerleave', () => { if (this.pen) { this.pen = null; this.drawOriginal(); } });
  }

  // 원본 + 가로줄. 붓이 원본 위에 있으면 가로줄 대신 붓 크기 원을 보임
  drawOriginal() {
    const c = this.$('[data-c=c1]'), col = this.colors().c3;
    paint(c, this.r.o, N, N);
    const k = c.getContext('2d');
    if (this.tool && this.pen) { k.strokeStyle = col; k.lineWidth = 1.5; k.beginPath(); k.arc(...this.pen, this.brush.size / 2, 0, 2 * Math.PI); k.stroke(); }
    else { k.fillStyle = col; k.fillRect(0, this.row - 1, N, 2); }
  }

  // 원본 종류가 바뀌거나 프리셋을 누르면 무늬 세기 슬라이더의 범위 · 값을 그 종류에 맞춤
  sync(recompute) {
    const m = this.s.m, S = SRC[m], el = this.$('#amp');
    curMode = m;
    if (m !== this.lastM || this.s.p) {
      [el.min, el.max, el.step] = S.r;
      this.s.v.amp = this.s.p === 'p_none' ? S.r[0] : S.def;
    }
    this.lastM = m;
    super.sync(recompute);
    this.$('label[for=amp]').textContent = TXT[this.s.lang]['amp_' + m];
  }

  compute() {
    const { amp, noise, sigma } = this.s.v, o = scene(this.s.m, amp, noise, this.drawn), b = blur(o, N, N, sigma), r = o.map((v, i) => v - b[i]);
    return { o, b, r, sd: std(r) };
  }

  bullets(T) {
    const r = this.r; if (!r) return {};
    const line = r.r.slice(this.row * N, this.row * N + N);
    const f1 = [T['d_' + this.s.m], T.code8];
    if (this.view === 'v_ob') return { f1, f4: T.lg };
    return { f1, f4: [`${T.res}(y = ${(this.row / (N - 1)).toFixed(2)}) = ${std(line).toFixed(2)} ${T.code}`] };
  }

  draw() {
    const r = this.r; if (!r) return;
    const T = TXT[this.s.lang], g = this.s.v.gain, c = n => this.$(`[data-c=${n}]`), C = this.colors(), y = this.row;
    this.drawOriginal();
    paint(c('c2'), r.b, N, N);
    paint(c('c3'), r.r, N, N, v => 128 + v * g);
    for (const n of ['c2', 'c3']) { const k = c(n).getContext('2d'); k.fillStyle = C.c3; k.fillRect(0, y - 1, N, 2); }   // 2 px: 그림을 줄여 보일 때 1 px 줄은 사라질 수 있음
    const P = r.o.slice(y * N, y * N + N), B = r.b.slice(y * N, y * N + N), R = r.r.slice(y * N, y * N + N);
    for (const b of this.$$('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === this.view);
    if (this.view === 'v_ob') {
      const lo = Math.min(...P, ...B), hi = Math.max(...P, ...B), pad = Math.max(1, (hi - lo) * 0.08);
      this.g4 = this.plot(c('c4'), [{ y: B, col: 'mut', dash: [4, 3] }, { y: P, col: 'acc', w: 1 }], [lo - pad, hi + pad], T.x);
    } else {
      const hm = Math.max(1, ...R.map(Math.abs)) * 1.15;
      this.g4 = this.plot(c('c4'), [{ y: R.map(() => 0), col: 'line' }, { y: R, col: 'acc', w: 1 }], [-hm, hm], T.x);
    }
    this.line = { P, B, R };
  }

  tip(name, u, w) {
    const T = TXT[this.s.lang], r = this.r, f = v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
    if (name === 'c4') {
      const g = this.g4; if (!g) return null;
      const px = u * g.W; if (px < g.L || px > g.W - g.R) return null;
      const x = clamp(Math.round((px - g.L) / (g.W - g.L - g.R) * (N - 1)), 0, N - 1), L = this.line;
      return `x ${x}<br>${T.t_orig} ${L.P[x]} · ${T.t_blur} ${L.B[x].toFixed(2)}<br>${T.t_res} ${f(L.R[x])}`;
    }
    if (this.drag || (name === 'c1' && this.tool)) return null;
    const i = clamp(Math.floor(w * N), 0, N - 1) * N + clamp(Math.floor(u * N), 0, N - 1);
    return `${T.t_orig} ${r.o[i]} · ${T.t_blur} ${r.b[i].toFixed(2)}<br>${T.t_res} ${f(r.r[i])} → ${T.t_draw} ${clamp(Math.round(128 + r.r[i] * this.s.v.gain), 0, 255)}`;
  }
}
if (!customElements.get('residual-map-demo')) customElements.define('residual-map-demo', ResidualMapDemo);
