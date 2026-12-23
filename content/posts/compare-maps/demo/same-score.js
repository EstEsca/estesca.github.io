// <same-score-demo> — 점수는 같은데 맵은 다름. 원본 하나에 손상 둘(전체 밝기 · 가는 띠)을 PSNR 이 같게 맞춰 넣고, 차이 맵 · 하이패스 맵을 나란히 봄.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-same-score.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 모형: 원본 = 광원 둘레 그라데이션(8 비트). 손상 1 = 모든 픽셀에 같은 값을 더함. 손상 2 = 광원 중심에서 퍼지는 사인 띠.
//       손상 1 의 세기는 목표 PSNR 에서 정하고, 손상 2 의 진폭은 PSNR 이 손상 1 과 같아지게 이분법으로 찾음(둘 다 8 비트로 반올림한 뒤).
//       PSNR = 10·log10(255² / 평균 제곱 오차). SSIM 은 가우스 창(σ 1.5) · 밝기 채널 하나로 계산.
// 배치: 맵(절대차 · 하이패스) → 입력 → 2 × 2(1 손상 1 · 2 손상 2 · 3 손상 1 의 맵 · 4 손상 2 의 맵).

const TXT = {
  ko: {
    preset: '프리셋', g_src: '원본', g_map: '계산', g_view: '표시',
    p_base: '기준', p_weak: '약하게', p_strong: '세게', p_wide: '띠 넓게',
    m_abs: '절대차 맵', m_res: '하이패스 맵',
    psnr: '목표 PSNR(dB)', period: '띠 주기(px)', sigma: '하이패스 블러 σ(px)', gain: '맵 배율',
    h1: '손상 1 — 전체가 조금 밝아짐', h2: '손상 2 — 가는 띠', h3: '손상 1 의 맵', h4: '손상 2 의 맵',
    note: ['두 손상은 PSNR 이 같게 맞춤. PSNR 하나로는 둘을 가를 수 없음.', '이 모형에서는 SSIM 이 띠 쪽을 낮게 셈. 다만 실제 영상에서 SSIM · VMAF 가 띠를 못 잡은 일이 있어, 점수만으로 판정하지 않음.', '절대차 맵은 «어디가 얼마나» 를, 하이패스 맵은 «무늬가 있나» 를 보임. 전체 밝기 변화는 하이패스 맵에서 사라짐.', '모형: 밝기 채널 하나. 실제 PSNR · SSIM 도구는 색 채널을 따로 셈.'],
    every: '모든 픽셀에 더한 코드값', bamp: '띠 진폭(코드값)', z_abs: ['0 = 검정'], z_res: ['원본의 하이패스를 뺌', '0 = 회색 128'],
    t_o: '원본', t_x: '손상', t_d: '차이', t_r: '하이패스',
  },
  en: {
    preset: 'Presets', g_src: 'Source', g_map: 'Compute', g_view: 'Display',
    p_base: 'Base', p_weak: 'Weak', p_strong: 'Strong', p_wide: 'Wide bands',
    m_abs: 'Absolute diff map', m_res: 'High-pass map',
    psnr: 'Target PSNR (dB)', period: 'Band period (px)', sigma: 'High-pass blur σ (px)', gain: 'Map gain',
    h1: 'Damage 1 — brighter', h2: 'Damage 2 — thin bands', h3: 'Map of damage 1', h4: 'Map of damage 2',
    note: ['Both damages are tuned to the same PSNR. PSNR alone cannot tell them apart.', 'In this model SSIM scores the banded one lower. Real videos have shown SSIM · VMAF missing bands, so do not judge by scores alone.', 'The absolute diff map shows where and how much; the high-pass map shows whether there is a pattern. A global brightness shift vanishes from the high-pass map.', 'Model: one luminance channel. Real PSNR · SSIM tools score color channels separately.'],
    every: 'Code added to every pixel', bamp: 'Band amplitude (code)', z_abs: ['0 = black'], z_res: ['Original high-pass removed', '0 = gray 128'],
    t_o: 'Original', t_x: 'Damaged', t_d: 'Diff', t_r: 'High-pass',
  },
};

const PRESETS = {
  p_base: { psnr: 38, period: 10, sigma: 12, gain: 20 },
  p_weak: { psnr: 46, period: 10, sigma: 12, gain: 40 },
  p_strong: { psnr: 30, period: 10, sigma: 12, gain: 8 },
  p_wide: { psnr: 38, period: 24, sigma: 12, gain: 20 },
};
const MODES = ['m_abs', 'm_res'];
const ROWS = ['psnr', 'period', 'sigma', 'gain'];
const RANGE = { psnr: [26, 50, 0.5], period: [4, 30, 1], sigma: [1, 30, 0.5], gain: [1, 60, 1] };
const FMT = { psnr: v => v.toFixed(1), period: v => v, sigma: v => v.toFixed(1), gain: v => `×${v}` };
const PANELS = ['img', 'img', 'img', 'img'];
// 입력을 «무엇을 바꾸나» 로 나눔: 원본 · 계산(또는 판정) · 표시. DEPS = 그림마다 그것을 바꾸는 묶음(제목 앞 점).
const GROUPS = [{ k: 'g_src', col: 'c2', rows: ['psnr', 'period'] }, { k: 'g_map', col: 'acc', rows: ['sigma'] }, { k: 'g_view', col: 'c3', rows: ['gain'] }];
// 절댓값 차이 모드에서는 σ 가 맵에 안 들어감. 하이패스 모드에서 «손상 1(전체가 밝아짐)» 의 맵은 늘 0 이라 어떤 입력에도 안 바뀜.
const DEPS = m => m === 'm_abs' ? [['g_src'], ['g_src'], ['g_src', 'g_view'], ['g_src', 'g_view']] : [['g_src'], ['g_src'], [], ['g_src', 'g_map', 'g_view']];
const N = 200;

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

// 원본: 광원 둘레 그라데이션(밝은 곳이 255 에 닿지 않게 둠)
const ORIG = (() => {
  const a = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot(x - N * 0.45, y - N * 0.55) / N;
    a[y * N + x] = 30 + 170 * Math.exp(-((r / 0.38) ** 2)) + 20 * x / N;
  }
  return q8(a);
})();

const mse = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return s / a.length; };
const psnrOf = (a, b) => { const m = mse(a, b); return m ? 10 * Math.log10(255 * 255 / m) : Infinity; };

function ssim(a, b) {
  const s = 1.5, C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2;
  const ma = blur(a, N, N, s), mb = blur(b, N, N, s);
  const aa = blur(a.map(v => v * v), N, N, s), bb = blur(b.map(v => v * v), N, N, s), ab = blur(a.map((v, i) => v * b[i]), N, N, s);
  let t = 0;
  for (let i = 0; i < a.length; i++) {
    const va = aa[i] - ma[i] ** 2, vb = bb[i] - mb[i] ** 2, cv = ab[i] - ma[i] * mb[i];
    t += ((2 * ma[i] * mb[i] + C1) * (2 * cv + C2)) / ((ma[i] ** 2 + mb[i] ** 2 + C1) * (va + vb + C2));
  }
  return t / a.length;
}

const shift = c => q8(ORIG.map(v => v + c));
const bands = (amp, period) => q8(ORIG.map((v, i) => v + amp * Math.sin(2 * Math.PI * Math.hypot(i % N - N * 0.45, Math.floor(i / N) - N * 0.55) / period)));

class SameScoreDemo extends MapDemo {
  compute() {
    const { psnr, period, sigma } = this.s.v;
    const c = Math.max(0.5, Math.round(Math.sqrt(255 * 255 / 10 ** (psnr / 10)) * 2) / 2);
    const A = shift(c), pA = psnrOf(ORIG, A);
    let lo = 0, hi = 60, B = bands(hi, period);
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2, X = bands(m, period); if (psnrOf(ORIG, X) > pA) lo = m; else hi = m; }
    B = bands((lo + hi) / 2, period);
    const bo = blur(ORIG, N, N, sigma), res = X => { const b = blur(X, N, N, sigma); return X.map((v, i) => v - b[i] - (ORIG[i] - bo[i])); };
    return { A, B, c, amp: (lo + hi) / 2, pA, pB: psnrOf(ORIG, B), sA: ssim(ORIG, A), sB: ssim(ORIG, B), dA: A.map((v, i) => v - ORIG[i]), dB: B.map((v, i) => v - ORIG[i]), rA: res(A), rB: res(B) };
  }

  bullets(T) {
    const r = this.r; if (!r) return {};
    return {
      f1: [`PSNR ${r.pA.toFixed(2)} dB · SSIM ${r.sA.toFixed(4)}`, `${T.every} +${r.c}`],
      f2: [`PSNR ${r.pB.toFixed(2)} dB · SSIM ${r.sB.toFixed(4)}`, `${T.bamp} ${r.amp.toFixed(2)}`],
      f3: this.s.m === 'm_abs' ? T.z_abs : T.z_res,
    };
  }

  draw() {
    const r = this.r; if (!r) return;
    const g = this.s.v.gain, c = n => this.$(`[data-c=${n}]`), abs = this.s.m === 'm_abs';
    paint(c('c1'), r.A, N, N);
    paint(c('c2'), r.B, N, N);
    paint(c('c3'), abs ? r.dA : r.rA, N, N, abs ? v => Math.abs(v) * g : v => 128 + v * g);
    paint(c('c4'), abs ? r.dB : r.rB, N, N, abs ? v => Math.abs(v) * g : v => 128 + v * g);
  }

  tip(name, u, w) {
    const T = TXT[this.s.lang], r = this.r, i = clamp(Math.floor(w * N), 0, N - 1) * N + clamp(Math.floor(u * N), 0, N - 1);
    const one = name === 'c1' || name === 'c3', X = one ? r.A : r.B, d = (one ? r.dA : r.dB)[i], q = (one ? r.rA : r.rB)[i];
    const f = v => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
    return `${T.t_o} ${ORIG[i]} · ${T.t_x} ${X[i]}<br>${T.t_d} ${f(d)} · ${T.t_r} ${f(q)}`;
  }
}
if (!customElements.get('same-score-demo')) customElements.define('same-score-demo', SameScoreDemo);
