// <profile-line-demo> — 밝기 단면. 그림 위에 선을 끌면 그 선을 따라 밝기 · 블러 · 고주파 성분(밝기 − 블러)을 그래프로 그리고, 링 진폭을 수로 냄.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-profile-line.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 모형: 하이패스 맵 예제(residual-map)와 같은 광원 둘레 그라데이션 + 링(주기 14 px) + 노이즈 → 8 비트. 블러는 2D 가우스(σ).
//       선 위는 쌍선형 보간으로 200 점을 뽑음. 링 진폭 = 고주파 성분의 표준편차 × √2(사인 한 가닥이면 진폭과 같음).
// 배치: 입력 → 2 × 2(1 원본 + 선 · 2 하이패스 맵 + 선 · 3 단면의 밝기 · 블러 · 4 단면의 고주파 성분).

const TXT = {
  ko: {
    preset: '프리셋', g_src: '원본', g_map: '계산', g_view: '표시',
    p_base: '기준', p_none: '링 없음', p_noisy: '노이즈 큼', p_big: 'σ 크게',
    amp: '링 진폭(코드값)', noise: '노이즈(코드값)', sigma: '블러 반경 σ(px)', gain: '하이패스 맵 배율',
    h1: '원본(8 비트)', h2: '하이패스 맵', h3: '단면 — 밝기', h4: '단면 — 고주파 성분',
    f1: ['선을 끌어 단면을 바꿈'], f2: ['회색 128 = 0'], f3: ['실선 = 원본', '점선 = 블러'],
    est: '링 진폭(추정)', code: '코드값', x: '선 위 위치(px)',
    note: ['고주파 성분 = 원본 − 블러를 선 위에서 읽은 값. 하이패스 맵을 한 줄로 자른 것과 같음.', '노이즈가 크면 추정 진폭이 노이즈 몫만큼 커짐. 링이 없을 때의 값이 그 바닥임.', '진폭 = 표준편차 × √2. 사인 한 가닥에서만 진폭과 같음.'],
    t_o: '원본', t_b: '블러', t_h: '고주파',
  },
  en: {
    preset: 'Presets', g_src: 'Source', g_map: 'Compute', g_view: 'Display',
    p_base: 'Base', p_none: 'No ring', p_noisy: 'Noisy', p_big: 'Large σ',
    amp: 'Ring amplitude (code)', noise: 'Noise (code)', sigma: 'Blur radius σ (px)', gain: 'High-pass gain',
    h1: 'Original (8-bit)', h2: 'High-pass map', h3: 'Profile — brightness', h4: 'Profile — high frequency',
    f1: ['Drag to move the line'], f2: ['Gray 128 = 0'], f3: ['Solid = original', 'Dashed = blur'],
    est: 'Ring amplitude (estimate)', code: 'code', x: 'Position along line (px)',
    note: ['High frequency = original − blur read along the line. Same as one line cut from the high-pass map.', 'With more noise the estimate grows by the noise share. The value without a ring is that floor.', 'Amplitude = std. dev. × √2. Equal to the amplitude only for a single sine.'],
    t_o: 'Original', t_b: 'Blur', t_h: 'High freq.',
  },
};

const PRESETS = {
  p_base: { amp: 1, noise: 0.5, sigma: 8, gain: 40 },
  p_none: { amp: 0, noise: 0.5, sigma: 8, gain: 40 },
  p_noisy: { amp: 1, noise: 2, sigma: 8, gain: 40 },
  p_big: { amp: 1, noise: 0.5, sigma: 30, gain: 40 },
};
const ROWS = ['amp', 'noise', 'sigma', 'gain'];
const RANGE = { amp: [0, 3, 0.1], noise: [0, 3, 0.1], sigma: [0.5, 40, 0.5], gain: [1, 200, 1] };
const FMT = { amp: v => v.toFixed(1), noise: v => v.toFixed(1), sigma: v => v.toFixed(1), gain: v => `×${v}` };
const PANELS = ['img', 'img', 'plot', 'plot'];
// 입력을 «무엇을 바꾸나» 로 나눔: 원본 · 계산(또는 판정) · 표시. DEPS = 그림마다 그것을 바꾸는 묶음(제목 앞 점).
const GROUPS = [{ k: 'g_src', col: 'c2', rows: ['amp', 'noise'] }, { k: 'g_map', col: 'acc', rows: ['sigma'] }, { k: 'g_view', col: 'c3', rows: ['gain'] }];
const DEPS = [['g_src'], ['g_src', 'g_map', 'g_view'], ['g_src', 'g_map'], ['g_src', 'g_map']];
const N = 200, S = 200;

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

function scene(amp, noise) {
  const g = normal(rng(7)), a = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - N / 2, y - N / 2), r = d / (N / 2);
    const win = clamp((r - 0.12) / 0.1, 0, 1) * clamp((0.85 - r) / 0.1, 0, 1);
    a[y * N + x] = 40 + 70 * Math.exp(-((r / 0.9) ** 2)) + amp * win * Math.sin(2 * Math.PI * d / 14) + noise * g();
  }
  return q8(a);
}

// 쌍선형 보간으로 (x, y) 의 값을 읽음
const at = (a, x, y) => {
  x = clamp(x, 0, N - 1.001); y = clamp(y, 0, N - 1.001);
  const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, o = j * N + i;
  return (a[o] * (1 - u) + a[o + 1] * u) * (1 - w) + (a[o + N] * (1 - u) + a[o + N + 1] * u) * w;
};

class ProfileLineDemo extends MapDemo {
  bind() {
    this.line = [N * 0.5, N * 0.5, N * 0.98, N * 0.5];
    for (const n of ['c1', 'c2']) {
      const c = this.$(`[data-c=${n}]`), pos = e => { const r = c.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1) * N, clamp((e.clientY - r.top) / r.height, 0, 1) * N]; };
      c.style.cursor = 'crosshair'; c.style.touchAction = 'none';
      c.addEventListener('pointerdown', e => { const p = pos(e); this.line = [...p, ...p]; this.drag = true; c.setPointerCapture(e.pointerId); });
      c.addEventListener('pointermove', e => { if (!this.drag) return; const p = pos(e); this.line[2] = p[0]; this.line[3] = p[1]; this.profile(); this.fillLists(); this.draw(); });
      c.addEventListener('pointerup', () => { this.drag = false; });
    }
  }

  compute() {
    const { amp, noise, sigma } = this.s.v, o = scene(amp, noise), b = blur(o, N, N, sigma);
    this.r = { o, b, res: o.map((v, i) => v - b[i]) };
    this.profile();
    return this.r;
  }

  profile() {
    const r = this.r, [x0, y0, x1, y1] = this.line, len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 4) { r.p = null; return; }
    const P = [], B = [], Hh = [];
    for (let k = 0; k < S; k++) { const t = k / (S - 1), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; P.push(at(r.o, x, y)); B.push(at(r.b, x, y)); Hh.push(at(r.res, x, y)); }
    let m = 0, v = 0; for (const t of Hh) m += t; m /= S; for (const t of Hh) v += (t - m) ** 2;
    r.p = { P, B, H: Hh, len, amp: Math.sqrt(v / S) * Math.SQRT2 };
  }

  bullets(T) {
    const p = this.r?.p; if (!p) return {};
    return { f4: [`${T.est} ${p.amp.toFixed(2)} ${T.code}`] };
  }

  draw() {
    const r = this.r; if (!r) return;
    const T = TXT[this.s.lang], g = this.s.v.gain, c = n => this.$(`[data-c=${n}]`), C = this.colors();
    paint(c('c1'), r.o, N, N);
    paint(c('c2'), r.res, N, N, v => 128 + v * g);
    for (const n of ['c1', 'c2']) {
      const k = c(n).getContext('2d'), [x0, y0, x1, y1] = this.line;
      k.strokeStyle = C.c3; k.lineWidth = 1.5; k.beginPath(); k.moveTo(x0, y0); k.lineTo(x1, y1); k.stroke();
      k.fillStyle = C.c3; k.beginPath(); k.arc(x0, y0, 3, 0, 7); k.fill();
    }
    const p = r.p; if (!p) { this.g3 = this.g4 = null; return; }
    const lo = Math.min(...p.P, ...p.B), hi = Math.max(...p.P, ...p.B), pad = Math.max(1, (hi - lo) * 0.08);
    const xl = `${T.x} 0 ~ ${Math.round(p.len)}`, hm = Math.max(1, ...p.H.map(Math.abs)) * 1.15;
    this.g3 = this.plot(c('c3'), [{ y: p.B, col: 'mut', dash: [4, 3] }, { y: p.P, col: 'acc', w: 1 }], [lo - pad, hi + pad], xl);
    this.g4 = this.plot(c('c4'), [{ y: p.H.map(() => 0), col: 'line' }, { y: p.H, col: 'acc', w: 1 }], [-hm, hm], xl);
  }

  tip(name, u, w) {
    const T = TXT[this.s.lang], r = this.r, f = v => v.toFixed(2);
    if (name === 'c1' || name === 'c2') {
      if (this.drag) return null;
      const i = clamp(Math.floor(w * N), 0, N - 1) * N + clamp(Math.floor(u * N), 0, N - 1);
      return `${T.t_o} ${r.o[i]} · ${T.t_b} ${f(r.b[i])}<br>${T.t_h} ${r.res[i] >= 0 ? '+' : ''}${f(r.res[i])}`;
    }
    const g = name === 'c3' ? this.g3 : this.g4, p = r.p; if (!g || !p) return null;
    const px = u * g.W; if (px < g.L || px > g.W - g.R) return null;
    const k = clamp(Math.round((px - g.L) / (g.W - g.L - g.R) * (S - 1)), 0, S - 1);
    return `${(k / (S - 1) * p.len).toFixed(0)} px<br>${T.t_o} ${f(p.P[k])} · ${T.t_b} ${f(p.B[k])}<br>${T.t_h} ${p.H[k] >= 0 ? '+' : ''}${f(p.H[k])}`;
  }
}
if (!customElements.get('profile-line-demo')) customElements.define('profile-line-demo', ProfileLineDemo);
