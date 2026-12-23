// <ab-wipe-demo> — 밀어 보기. 실제 렌더 두 장(LUT 16 · 256)을 겹쳐 놓고 경계를 밀거나 맞바꿔 가며 눈으로 비교함.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-ab-wipe.html)에서 같은 파일을 씀. 그림은 이 파일 옆 ab-wipe-a.png · ab-wipe-b.png(8 비트 PNG 원본에서 광원 위쪽 960 × 395 px 을 자름, 손실 없음).
// 대비: 화면 값 = (코드값 − BLACK) × 배율 + BLACK. 배율 1 이면 렌더 그대로. 두 장에 똑같이 적용함.
// 배치: 프리셋 → 입력(경계 · 대비) → 그림 한 칸(왼쪽이 A, 오른쪽이 B) → 맞바꾸기 단추. 그림을 끌어도 경계가 움직임.
const IMG = ['ab-wipe-a.png', 'ab-wipe-b.png'].map(f => new URL(f, import.meta.url).href);
const BLACK = 10;

const TXT = {
  ko: {
    preset: '프리셋', g_view: '표시',
    p_wipe: '밀어 보기', p_con: '밀어 보기, 대비 4 배', p_flip: '번갈아 보기, 대비 4 배',
    pos: '경계 위치(%)', con: '대비 배율',
    h1: 'A 와 B 를 겹친 그림', swap: 'A · B 맞바꾸기',
    note: ['A = LUT 16, B = LUT 256. 나머지 설정은 같은 실제 렌더임.', '대비는 두 이미지에 똑같이 적용함.'],
    a: 'A — LUT 16', b: 'B — LUT 256', y: '밝기(코드값)', err: '그림을 불러오지 못함',
  },
  en: {
    preset: 'Presets', g_view: 'Display',
    p_wipe: 'Wipe', p_con: 'Wipe, contrast ×4', p_flip: 'Flip, contrast ×4',
    pos: 'Divider (%)', con: 'Contrast',
    h1: 'A over B', swap: 'Swap A · B',
    note: ['A = LUT 16, B = LUT 256. Real renders, all other settings equal.', 'Contrast is applied equally to both.'],
    a: 'A — LUT 16', b: 'B — LUT 256', y: 'Luminance (code)', err: 'Failed to load images',
  },
};

const PRESETS = { p_wipe: { pos: 50, con: 1 }, p_con: { pos: 50, con: 4 }, p_flip: { pos: 100, con: 4 } };
const ROWS = ['pos', 'con'];
const RANGE = { pos: [0, 100, 0.5], con: [1, 8, 0.5] };
const FMT = { pos: v => v.toFixed(0), con: v => `×${v}` };
const PANELS = ['ab'];
const GROUPS = [{ k: 'g_view', col: 'c3', rows: ['pos', 'con'] }];
const DEPS = [['g_view']];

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

customElements.define('ab-wipe-demo', class extends MapDemo {
  bind() {
    const st = document.createElement('style');
    st.textContent = '.grid{grid-template-columns:1fr}.st canvas.ab{width:100%;height:auto;aspect-ratio:960/395;border-radius:4px;cursor:ew-resize;touch-action:pan-y}.swap{margin:12px auto 0;display:block;border:1px solid var(--mut);background:none;color:var(--ink);border-radius:6px;padding:0 16px;height:32px;touch-action:manipulation}';
    this.root.append(st);
    const c = this.$('canvas'), b = document.createElement('button');
    b.type = 'button'; b.className = 'swap'; b.dataset.t = 'swap';
    c.after(b);
    for (const p of this.$$('[data-p]')) p.addEventListener('click', () => { this.swap = false; });   // 프리셋은 늘 왼쪽이 A
    b.addEventListener('click', () => { this.swap = !this.swap; this.draw(); });
    const move = e => { const r = c.getBoundingClientRect(); this.s.v.pos = clamp(Math.round((e.clientX - r.left) / r.width * 200) / 2, 0, 100); this.s.p = null; this.sync(false); };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); move(e); });
    c.addEventListener('pointermove', e => { if (c.hasPointerCapture(e.pointerId)) move(e); });
    Promise.all(IMG.map(async src => {
      const im = new Image(); im.src = src; await im.decode();
      const o = document.createElement('canvas'); o.width = im.naturalWidth; o.height = im.naturalHeight;
      const k = o.getContext('2d', { willReadFrequently: true }); k.drawImage(im, 0, 0);
      return k.getImageData(0, 0, o.width, o.height);
    })).then(px => { this.px = px; this.sync(true); }, () => { this.fail = true; this.draw(); });
  }

  // 대비를 먹인 두 장을 미리 그려 둠. 경계만 옮길 때는 다시 계산하지 않음.
  compute() {
    if (!this.px) return null;
    const g = this.s.v.con;
    if (this.r && this.r.g === g) return this.r;
    const lut = Uint8ClampedArray.from({ length: 256 }, (_, v) => Math.round((v - BLACK) * g + BLACK));
    const img = this.px.map(p => {
      const o = document.createElement('canvas'); o.width = p.width; o.height = p.height;
      const im = new ImageData(p.width, p.height);
      for (let i = 0; i < p.data.length; i += 4) { im.data[i] = lut[p.data[i]]; im.data[i + 1] = lut[p.data[i + 1]]; im.data[i + 2] = lut[p.data[i + 2]]; im.data[i + 3] = 255; }
      o.getContext('2d').putImageData(im, 0, 0);
      return o;
    });
    return { g, img };
  }

  draw() {
    const c = this.$('canvas'), dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight, T = TXT[this.s.lang]; if (!W) return;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const k = c.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0);
    k.font = `13px ${getComputedStyle(this).fontFamily}`; k.textBaseline = 'middle';
    if (!this.r) { if (this.fail) { k.fillStyle = this.colors().mut; k.fillText(T.err, 12, 20); } return; }
    const x = this.s.v.pos / 100 * W, i = this.swap ? 1 : 0, names = [T.a, T.b];
    k.imageSmoothingQuality = 'high';
    k.drawImage(this.r.img[1 - i], 0, 0, W, H);
    k.save(); k.beginPath(); k.rect(0, 0, x, H); k.clip(); k.drawImage(this.r.img[i], 0, 0, W, H); k.restore();
    if (x > 0 && x < W) { k.fillStyle = '#FBBF24'; k.fillRect(x - 1, 0, 2, H); }
    // 이름표: 그 장이 보이는 폭이 이름보다 좁으면 그리지 않음
    const tag = (s, left, room) => {
      const w = k.measureText(s).width + 16; if (room < w + 16) return;
      const a = left ? 8 : W - 8 - w;
      k.fillStyle = 'rgba(0,0,0,.6)'; k.fillRect(a, 8, w, 24); k.fillStyle = '#fff'; k.fillText(s, a + 8, 20.5);
    };
    tag(names[i], true, x); tag(names[1 - i], false, W - x);
  }

  tip(id, u, w) {
    const T = TXT[this.s.lang], [a, b] = this.px, x = clamp(Math.floor(u * a.width), 0, a.width - 1), y = clamp(Math.floor(w * a.height), 0, a.height - 1), o = (y * a.width + x) * 4;
    const Y = p => (0.2126 * p.data[o] + 0.7152 * p.data[o + 1] + 0.0722 * p.data[o + 2]).toFixed(1);
    return `${T.y}<br>A ${Y(a)}<br>B ${Y(b)}`;
  }
});
