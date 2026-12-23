// <noise-floor-demo> — 차이 맵과 노이즈 하한. 같은 장면을 노이즈만 바꿔 두 번 «렌더» 하고, 한쪽에만 진짜 차이를 더해 문턱을 넘는 화소를 셈.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-noise-floor.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 모형: 그라데이션 + 둥근 물체(코드값) + 렌더 노이즈(가우스, 그림마다 시드가 다름) → 8 비트 반올림.
//       진짜 차이 = B 를 어둡게 함. 모양 셋: 둥근 점 · 넓고 약한 얼룩 · 가는 선.
//       판정 = 부호 있는 차이 A − B 를 k × k 상자로 평균한 뒤 |값| > 문턱. k = 1 이면 화소마다 판정.
//       노이즈 하한 = 같은 설정으로 한 번 더 그린 A′ 와 A 의 차이를 같은 방법으로 판정한 비율.
// 강점 · 약점: 화소마다 판정은 가늘고 센 차이를 잡지만 노이즈보다 약한 차이는 못 가름. 평균을 내면 넓고 약한 차이가 드러나지만 창보다 가는 차이는 흐려짐.
// 배치: 프리셋 → 변화 모양 → 입력(원본 · 계산 · 판정 · 표시) → 2 × 2(A · B · 차이 맵 · 문턱을 넘는 화소).

const TXT = {
  ko: {
    preset: '프리셋', g_src: '원본', g_map: '계산', g_thr: '판정', g_view: '표시',
    p_base: '기준', p_wide: '넓고 약함', p_wide_avg: '넓고 약함 + 평균', p_line: '가는 선', p_line_avg: '가는 선 + 평균',
    mode: '변화 모양', s_spot: '둥근 점', s_wide: '넓고 약한 얼룩', s_line: '가는 선',
    noise: '노이즈(코드값)', diff: '진짜 차이(코드값)', win: '평균 창 k(px)', thr: '문턱(코드값)', gain: '차이 맵 배율',
    h1: 'A', h2: 'B — 진짜 차이를 더함', h3: '차이 맵 A − B', h4: '문턱을 넘는 화소',
    f1: ['같은 장면 · 노이즈 시드 1'], f2: ['같은 장면 · 노이즈 시드 2'],
    sign: ['k × k 평균한 부호 있는 차이', '파랑 = B 가 어두워짐'],
    over_ab: 'A · B', over_aa: '같은 설정 두 장(A · A′)', spread: 'A − A′ 표준편차',
    note: ['같은 설정 두 장(A · A′)의 차이 = 노이즈 하한. 진짜 차이는 이보다 클 때만 가려냄.', '평균 창 k: 부호 있는 차이를 k × k 로 평균한 뒤 문턱을 검. 노이즈는 약 1/k 로 줄고, 창보다 가는 차이도 흐려짐.'],
    t_a: 'A', t_b: 'B', t_d: 'A − B', t_m: '평균',
  },
  en: {
    preset: 'Presets', g_src: 'Source', g_map: 'Compute', g_thr: 'Decide', g_view: 'Display',
    p_base: 'Base', p_wide: 'Wide & weak', p_wide_avg: 'Wide & weak + mean', p_line: 'Thin line', p_line_avg: 'Thin line + mean',
    mode: 'Change shape', s_spot: 'Round spot', s_wide: 'Wide weak blob', s_line: 'Thin line',
    noise: 'Noise (code)', diff: 'Real change (code)', win: 'Mean window k (px)', thr: 'Threshold (code)', gain: 'Diff map gain',
    h1: 'A', h2: 'B — real change added', h3: 'Difference map A − B', h4: 'Pixels over the threshold',
    f1: ['Same scene · noise seed 1'], f2: ['Same scene · noise seed 2'],
    sign: ['Signed difference, k × k mean', 'Blue = B got darker'],
    over_ab: 'A · B', over_aa: 'Same settings twice (A · A′)', spread: 'A − A′ std. dev.',
    note: ['Difference of two same-setting renders (A · A′) = noise floor. A real change is found only above it.', 'Mean window k: average the signed difference over k × k, then threshold. Noise drops by about 1/k; changes thinner than the window blur too.'],
    t_a: 'A', t_b: 'B', t_d: 'A − B', t_m: 'mean',
  },
};

// 프리셋은 변화 모양(m)도 고름
const PRESETS = {
  p_base: { m: 's_spot', noise: 2, diff: 12, win: 1, thr: 8, gain: 8 },
  p_wide: { m: 's_wide', noise: 2, diff: 2, win: 1, thr: 4, gain: 8 },
  p_wide_avg: { m: 's_wide', noise: 2, diff: 2, win: 11, thr: 1, gain: 24 },
  p_line: { m: 's_line', noise: 2, diff: 12, win: 1, thr: 8, gain: 8 },
  p_line_avg: { m: 's_line', noise: 2, diff: 12, win: 11, thr: 1.5, gain: 24 },
};
const MODES = ['s_spot', 's_wide', 's_line'];
const ROWS = ['noise', 'diff', 'win', 'thr', 'gain'];
const RANGE = { noise: [0, 8, 0.1], diff: [0, 40, 1], win: [1, 21, 2], thr: [0.5, 40, 0.5], gain: [1, 40, 1] };
const FMT = { noise: v => v.toFixed(1), diff: v => v, win: v => v, thr: v => (+v).toFixed(1), gain: v => `×${v}` };
const PANELS = ['img', 'img', 'img', 'img'];
// 입력을 «무엇을 바꾸나» 로 나눔: 원본 · 계산(차이 맵을 만드는 값) · 판정(맵을 읽는 문턱 — 맵 자체는 안 바꿈) · 표시. DEPS = 그림마다 그것을 바꾸는 묶음(제목 앞 점).
const GROUPS = [{ k: 'g_src', col: 'c2', rows: ['noise', 'diff'] }, { k: 'g_map', col: 'acc', rows: ['win'] }, { k: 'g_thr', col: 'c4', rows: ['thr'] }, { k: 'g_view', col: 'c3', rows: ['gain'] }];
const DEPS = [['g_src'], ['g_src'], ['g_src', 'g_map', 'g_view'], ['g_src', 'g_map', 'g_thr']];
const N = 200;

// ---------- 공통: 난수 · 블러 · 그리기 (compare-maps 예제 다섯이 같은 코드를 씀) ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const normal = r => () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };

// 가우스 블러(가로 → 세로 두 번). 가장자리는 끝 화소를 늘려 씀.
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
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#60A5FA;--c2:#4ADE80;--c3:#FBBF24;--c4:#F472B6;--card:rgba(255,255,255,.04);--tip:#23262d}
*{box-sizing:border-box;min-width:0}
button{font:inherit;line-height:1;cursor:pointer}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px}
.bar .sp{flex:1}
.bar button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 10px;height:28px}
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

// 그라데이션 + 둥근 물체. m = 변화 모양, amp = 진짜 차이(어둡게 하는 코드값), seed = 노이즈 시드.
function shape(m, u, w) {
  if (m === 's_wide') return Math.exp(-(((u - 0.62) ** 2 + (w - 0.4) ** 2) / (2 * 0.16 ** 2)));
  if (m === 's_line') return Math.abs(u - 0.72) < 0.5 / N && w > 0.12 && w < 0.88 ? 1 : 0;   // 폭 1 px 세로선
  return Math.exp(-(((u - 0.7) ** 2 + (w - 0.32) ** 2) / (2 * 0.07 ** 2)));
}
function render(m, noise, amp, seed) {
  const g = normal(rng(seed)), a = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N, w = (y + 0.5) / N;
    const ball = Math.hypot(u - 0.35, w - 0.6) < 0.2 ? 15 + 45 * Math.max(0, 1 - Math.hypot(u - 0.3, w - 0.53) * 4) : 0;
    a[y * N + x] = 60 + 110 * (0.6 * u + 0.4 * (1 - w)) + ball - (amp ? amp * shape(m, u, w) : 0) + noise * g();
  }
  return q8(a);
}

// k × k 상자 평균(가장자리는 안에 든 화소만). 누적 합으로 계산.
function boxMean(src, k) {
  if (k <= 1) return Float32Array.from(src);
  const r = k >> 1, S = new Float64Array((N + 1) * (N + 1)), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) S[(y + 1) * (N + 1) + x + 1] = src[y * N + x] + S[y * (N + 1) + x + 1] + S[(y + 1) * (N + 1) + x] - S[y * (N + 1) + x];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(N, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(N, y + r + 1);
    out[y * N + x] = (S[y1 * (N + 1) + x1] - S[y0 * (N + 1) + x1] - S[y1 * (N + 1) + x0] + S[y0 * (N + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return out;
}
const overRate = (d, t) => { let n = 0; for (const v of d) if (Math.abs(v) > t) n++; return 100 * n / d.length; };
const sd = a => { let m = 0, q = 0; for (const v of a) m += v; m /= a.length; for (const v of a) q += (v - m) ** 2; return Math.sqrt(q / a.length); };
const pct = v => `${v < 1 ? v.toFixed(2) : v.toFixed(1)} %`;

class NoiseFloorDemo extends MapDemo {
  bindBase() {
    super.bindBase();
    // 프리셋이 변화 모양도 고르게 함(PRESETS 의 m)
    this.root.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b && PRESETS[b.dataset.p].m) { this.s.m = PRESETS[b.dataset.p].m; this.sync(true); } });
  }

  compute() {
    const { noise, diff, win } = this.s.v, m = this.s.m;
    const A = render(m, noise, 0, 11), B = render(m, noise, diff, 22), A2 = render(m, noise, 0, 33);
    const d = boxMean(A.map((v, i) => v - B[i]), win), d2 = boxMean(A.map((v, i) => v - A2[i]), win);
    return { A, B, d, d2 };
  }

  bullets(T) {
    const r = this.r; if (!r) return {};
    const t = this.s.v.thr;
    return { f3: T.sign, f4: [`${T.over_ab}: ${pct(overRate(r.d, t))}`, `${T.over_aa}: ${pct(overRate(r.d2, t))}`, `${T.spread}: ${sd(r.d2).toFixed(2)}`] };
  }

  draw() {
    const r = this.r; if (!r) return;
    const { gain, thr } = this.s.v, c = n => this.$(`[data-c=${n}]`), C = this.colors();
    const acc = [parseInt(C.acc.slice(1, 3), 16), parseInt(C.acc.slice(3, 5), 16), parseInt(C.acc.slice(5, 7), 16)];
    paint(c('c1'), r.A, N, N);
    paint(c('c2'), r.B, N, N);
    // A − B 가 양수면 B 가 어두워진 것 → 파랑이 되게 뒤집어 씀
    paint(c('c3'), r.d, N, N, v => signed(-v, gain));
    paint(c('c4'), r.B, N, N, (v, i) => Math.abs(r.d[i]) > thr ? acc : v * 0.35 + 40);
  }

  tip(name, u, w) {
    const T = TXT[this.s.lang], r = this.r, i = clamp(Math.floor(w * N), 0, N - 1) * N + clamp(Math.floor(u * N), 0, N - 1);
    return `${T.t_a} ${r.A[i]} · ${T.t_b} ${r.B[i]}<br>${T.t_d}(${T.t_m}) ${r.d[i] > 0 ? '+' : ''}${r.d[i].toFixed(2)}`;
  }
}
if (!customElements.get('noise-floor-demo')) customElements.define('noise-floor-demo', NoiseFloorDemo);
