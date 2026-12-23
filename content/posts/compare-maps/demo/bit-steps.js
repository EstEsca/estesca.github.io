// <bit-steps-demo> — 비트 수와 디더. 어두운 램프를 6 ~ 10 비트로 반올림하고, 계단이 하이패스 맵 · 세로 평균 · 한 줄 값에 어떻게 찍히는지 봄.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-bit-steps.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 모형: 가로 램프(8 비트 코드값 기준, 왼쪽 → 오른쪽으로 «램프 폭» 만큼 오름). 반올림 간격 = 2^(8 − 비트 수) 코드값.
//       디더 = 반올림 전에 더하는 삼각 분포 노이즈(간격 × 세기). 계단 오차 = 세로로 평균한 값 − 정답 램프의 RMS.
//       고주파 편차 = 한 줄 값 − 블러(σ 12)의 표준편차. 램프 그림은 대비를 늘려 보임(화면도 8 비트라 그대로는 10 비트 계단이 안 보임).
// 배치: 입력 → 2 × 2(1 램프 · 2 하이패스 맵 · 3 세로 평균 대 정답 · 4 한 줄 값).

const TXT = {
  ko: {
    preset: '프리셋', g_src: '원본', g_map: '계산', g_view: '표시',
    p_8: '8 비트', p_8d: '8 비트 + 디더', p_6: '6 비트', p_10: '10 비트',
    bits: '비트 수', dither: '디더 세기', span: '램프 폭(코드값)', gain: '하이패스 맵 배율',
    h1: '램프(대비를 늘림)', h2: '하이패스 맵', h3: '세로 평균 대 정답', h4: '한 줄 값',
    f3: ['실선 = 세로 평균', '점선 = 정답 램프'], f4: ['실선 = 가운데 한 줄', '점선 = 정답 램프'],
    rms: '계단 오차 RMS', hf: '고주파 편차', step: '반올림 간격', code: '코드값', x: '가로 위치(px)',
    note: ['8 비트로 반올림만 한 램프의 계단 오차는 약 0.29 코드값(= 1 / √12).', '디더는 계단을 노이즈로 바꿈. 세로 평균(멀리서 보는 밝기)은 정답에 가까워지고, 한 줄 값의 고주파 편차는 커짐.', '램프 그림의 대비는 램프 폭에 맞춰 늘림. 실제 화면 밝기가 아님.'],
    t_v: '값', t_e: '정답', t_r: '하이패스',
  },
  en: {
    preset: 'Presets', g_src: 'Source', g_map: 'Compute', g_view: 'Display',
    p_8: '8-bit', p_8d: '8-bit + dither', p_6: '6-bit', p_10: '10-bit',
    bits: 'Bits', dither: 'Dither strength', span: 'Ramp span (code)', gain: 'High-pass gain',
    h1: 'Ramp (contrast stretched)', h2: 'High-pass map', h3: 'Column mean vs exact', h4: 'One row',
    f3: ['Solid = column mean', 'Dashed = exact ramp'], f4: ['Solid = middle row', 'Dashed = exact ramp'],
    rms: 'Step error RMS', hf: 'High-frequency deviation', step: 'Rounding step', code: 'code', x: 'Horizontal position (px)',
    note: ['A ramp only rounded to 8 bits has a step error of about 0.29 code (= 1 / √12).', 'Dither turns steps into noise. The column mean (brightness seen from afar) moves closer to exact; the high-frequency deviation of one row grows.', 'The ramp image is contrast-stretched to the span. It is not the real screen brightness.'],
    t_v: 'Value', t_e: 'Exact', t_r: 'High-pass',
  },
};

const PRESETS = {
  p_8: { bits: 8, dither: 0, span: 24, gain: 40 },
  p_8d: { bits: 8, dither: 1, span: 24, gain: 40 },
  p_6: { bits: 6, dither: 0, span: 24, gain: 10 },
  p_10: { bits: 10, dither: 0, span: 24, gain: 40 },
};
const ROWS = ['bits', 'dither', 'span', 'gain'];
const RANGE = { bits: [6, 10, 1], dither: [0, 2, 0.1], span: [4, 64, 1], gain: [1, 80, 1] };
const FMT = { bits: v => v, dither: v => v.toFixed(1), span: v => v, gain: v => `×${v}` };
const PANELS = ['wide', 'wide', 'plot', 'plot'];
// 입력을 «무엇을 바꾸나» 로 나눔: 원본 · 계산(또는 판정) · 표시. DEPS = 그림마다 그것을 바꾸는 묶음(제목 앞 점).
const GROUPS = [{ k: 'g_src', col: 'c2', rows: ['bits', 'dither', 'span'] }, { k: 'g_view', col: 'c3', rows: ['gain'] }];
const DEPS = [['g_src'], ['g_src', 'g_view'], ['g_src'], ['g_src']];
const W = 240, H = 120, LO = 20;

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

class BitStepsDemo extends MapDemo {
  compute() {
    const { bits, dither, span } = this.s.v, q = 2 ** (8 - bits), r = rng(5);
    const exact = Float32Array.from({ length: W }, (_, x) => LO + span * x / (W - 1));
    const a = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const tri = (r() + r() - 1) * dither;                       // 삼각 분포 −1 ~ 1, 간격 단위
      a[y * W + x] = Math.round(exact[x] / q + tri) * q;
    }
    const b = blur(a, W, H, 12), res = a.map((v, i) => v - b[i]);
    const col = Float32Array.from({ length: W }, (_, x) => { let s = 0; for (let y = 0; y < H; y++) s += a[y * W + x]; return s / H; });
    const row = a.slice((H >> 1) * W, (H >> 1) * W + W);
    let e = 0; for (let x = 0; x < W; x++) e += (col[x] - exact[x]) ** 2;
    let m = 0, v = 0; for (const t of res) m += t; m /= res.length; for (const t of res) v += (t - m) ** 2;
    return { a, res, exact, col, row, q, rms: Math.sqrt(e / W), hf: Math.sqrt(v / res.length) };
  }

  bullets(T) {
    const r = this.r; if (!r) return {};
    return {
      f1: [`${T.step} ${+r.q.toFixed(3)} ${T.code}`],
      f2: [`${T.hf} ${r.hf.toFixed(2)} ${T.code}`],
      f3: [...T.f3, `${T.rms} ${r.rms.toFixed(3)} ${T.code}`],
    };
  }

  draw() {
    const r = this.r; if (!r) return;
    const { span, gain } = this.s.v, T = TXT[this.s.lang], c = n => this.$(`[data-c=${n}]`), k = 200 / span;
    paint(c('c1'), r.a, W, H, v => 28 + (v - LO) * k);
    paint(c('c2'), r.res, W, H, v => 128 + v * gain);
    const yr = [LO - span * 0.05, LO + span * 1.05];
    this.g3 = this.plot(c('c3'), [{ y: r.exact, col: 'mut', dash: [4, 3] }, { y: r.col, col: 'acc' }], yr, T.x);
    this.g4 = this.plot(c('c4'), [{ y: r.exact, col: 'mut', dash: [4, 3] }, { y: r.row, col: 'acc', w: 1 }], yr, T.x);
  }

  tip(name, u, w) {
    const T = TXT[this.s.lang], r = this.r, f = v => v.toFixed(2);
    if (name === 'c1' || name === 'c2') {
      const x = clamp(Math.floor(u * W), 0, W - 1), i = clamp(Math.floor(w * H), 0, H - 1) * W + x;
      return `${T.t_v} ${f(r.a[i])} · ${T.t_e} ${f(r.exact[x])}<br>${T.t_r} ${r.res[i] >= 0 ? '+' : ''}${f(r.res[i])}`;
    }
    const g = name === 'c3' ? this.g3 : this.g4; if (!g) return null;
    const px = u * g.W; if (px < g.L || px > g.W - g.R) return null;
    const x = clamp(Math.round((px - g.L) / (g.W - g.L - g.R) * (W - 1)), 0, W - 1), y = name === 'c3' ? r.col : r.row;
    return `x ${x}<br>${T.t_v} ${f(y[x])} · ${T.t_e} ${f(r.exact[x])}`;
  }
}
if (!customElements.get('bit-steps-demo')) customElements.define('bit-steps-demo', BitStepsDemo);
