// <lut-sampling-demo> — 언리얼 실시간 실행 대 MRQ 렌더: 톤매퍼 LUT 눈금이 장면 밝기(log 축) 어디에 놓이고, 칸 사이 보간이 톤 커브에서 얼마나 벗어나는지 근사.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-lut-sampling.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 눈금 범위 · 나누는 식은 UE 5.7 셰이더와 같음: 실시간 = LinToLog(장면 + LogToLin(0)), 0 ~ 43.7, LUT 에 sRGB 값(10비트) 저장 /
// MRQ = PQ(장면 × 100 nit), 0 ~ 100, LUT 에 선형값 저장 → 보간 뒤 sRGB 부호화. 톤 커브는 ACES 근사식(Narkowicz)이라 실제 엔진 곡선과 값이 다름.

const TXT = {
  ko: {
    size: 'LUT 칸 수', zoomIn: '어두운 · 중간 확대', zoomOut: '전체 보기',
    lg_ideal: '이상적 톤 커브(ACES 근사)', lg_live: '실시간: 눈금 ▲ · 보간선', lg_mrq: 'MRQ: 눈금 ● · 보간선',
    x_axis: '장면 밝기 (선형, log 눈금 · 0.18 = 중간 회색)', y_axis: '화면 값 (8bit)',
    rug: '눈금 위치만 따로 — 막대 하나가 LUT 칸 하나', live: '실시간', mrq: 'MRQ',
    zero: '0 에 {n}칸', darker: '더 어두운 {n}칸', right: '{n}칸 더 오른쪽 →',
    grey: '0.18', white: '흰색 {v}', liveEnd: '실시간 끝 43.7', mrqEnd: 'MRQ 끝 100',
    stat: '{n}칸 · 화면 0 ~ 255 사이에 쓰이는 눈금: 실시간 {a}개 · MRQ {b}개 · 톤 커브에서 가장 멀리 벗어난 값: 실시간 {c} · MRQ {d} 계조',
    note: '근사 모형: 눈금 범위와 나누는 식은 UE 5.7 셰이더와 같고, 톤 커브는 ACES 근사식이라 흰색 자리 · 눈금 수 · 오차 크기는 실제 엔진과 다름.',
  },
  en: {
    size: 'LUT size', zoomIn: 'Zoom to darks · mids', zoomOut: 'Full range',
    lg_ideal: 'Ideal tone curve (ACES fit)', lg_live: 'Real-time: nodes ▲ · interpolation', lg_mrq: 'MRQ: nodes ● · interpolation',
    x_axis: 'Scene luminance (linear, log scale · 0.18 = middle grey)', y_axis: 'Display value (8-bit)',
    rug: 'Node positions only — one tick per LUT cell', live: 'Real-time', mrq: 'MRQ',
    zero: '{n} at 0', darker: '{n} darker', right: '{n} further right →',
    grey: '0.18', white: 'white {v}', liveEnd: 'real-time end 43.7', mrqEnd: 'MRQ end 100',
    stat: '{n} cells · nodes used between display 0 and 255: real-time {a} · MRQ {b} · largest deviation from the tone curve: real-time {c} · MRQ {d} codes',
    note: 'Approximate model: node range and spacing match the UE 5.7 shaders; the tone curve is an ACES fit, so the white point, node counts and error sizes differ from the engine.',
  },
};

const SIZES = [4, 8, 12, 16, 24, 32, 48, 64, 128];

// ---------- 모형 ----------
const tone = x => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
const srgb = v => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
const exact = x => srgb(tone(x)) * 255;
const A = 444 / 1023;
const logToLin = u => Math.pow(2, (u - A) * 14) * 0.18;                 // GammaCorrectionCommon.ush LogToLin
const L0 = logToLin(0);
const linToLog = x => Math.min(1, Math.max(0, Math.log2(Math.max(x, 1e-12)) / 14 - Math.log2(0.18) / 14 + A));
const liveEnc = x => linToLog(x + L0);                                     // PostProcessTonemap.usf ColorLookupTable
const liveDec = u => logToLin(u) - L0;                                     // PostProcessCombineLUTs.usf
const m1 = 0.1593017578125, m2 = 78.84375, c1 = 0.8359375, c2 = 18.8515625, c3 = 18.6875;
const pqEnc = x => { const p = Math.pow(Math.min(Math.max(x * 100, 0), 10000) / 10000, m1); return Math.pow((c1 + c2 * p) / (1 + c3 * p), m2); };
const pqDec = u => { const p = Math.pow(u, 1 / m2); return Math.pow(Math.max(p - c1, 0) / (c2 - c3 * p), 1 / m1) * 100; };
const WHITE = (() => { let lo = 0.01, hi = 100; for (let i = 0; i < 60; i++) { const m = Math.sqrt(lo * hi); if (exact(m) < 254.5) lo = m; else hi = m; } return hi; })();
const FULL = [0.0005, 150], ZOOM = [0.003, 0.6];

function build(N) {
  const gL = [], gM = [], pL = [], pM = [];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const xl = liveDec(u), vl = Math.round(srgb(tone(xl)) * 1023) / 1023; gL.push(vl); pL.push({ x: xl, y: vl * 255 });
    const xm = pqDec(u), vm = tone(xm); gM.push(vm); pM.push({ x: xm, y: srgb(vm) * 255 });
  }
  const look = (g, u) => { const f = u * (N - 1), i = Math.min(N - 2, Math.floor(f)), t = f - i; return g[i] * (1 - t) + g[i + 1] * t; };
  const live = x => look(gL, liveEnc(x)) * 255, mrq = x => srgb(look(gM, pqEnc(x))) * 255;
  let eL = 0, eM = 0;
  for (let i = 0; i <= 2000; i++) {
    const x = FULL[0] * Math.pow(FULL[1] / FULL[0], i / 2000), e = exact(x);
    if (e < 1 || e > 254) continue;
    eL = Math.max(eL, Math.abs(live(x) - e)); eM = Math.max(eM, Math.abs(mrq(x) - e));
  }
  return { pL, pM, live, mrq, eL, eM };
}

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#7f1d1d;--live:#4b5160;--ideal:#b4b8c2;--field:#f3f4f6;--card:#f3f4f6;font:14px/1.5 var(--lsd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2a2f3a;--acc:#c9776f;--live:#c3c9d6;--ideal:#4b5263;--field:#1f232b;--card:rgba(255,255,255,.04)}
*{box-sizing:border-box;min-width:0}
.top{display:flex;justify-content:space-between;align-items:center;gap:16px;margin:0 0 14px}
.panel{background:var(--card);border-radius:8px;padding:12px;margin:0}
.ctl{display:grid;grid-template-columns:auto minmax(0,1fr) 44px auto;gap:8px 12px;align-items:center;flex:1;max-width:520px}
.ctl label{color:var(--mut)}
.ctl input[type=range]{width:100%;accent-color:var(--acc)}
.ctl output{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
button{border:1px solid var(--line);background:none;color:var(--ink);border-radius:6px;padding:0 10px;height:28px;font:inherit;font-size:13px;cursor:pointer}
.lang{display:flex;gap:4px;flex:none}
.lang button{color:var(--mut);padding:0 8px;height:24px;font-size:12px}
.lang button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:var(--mut);margin:0 0 6px;justify-content:flex-end}
.legend label{display:flex;align-items:center;gap:5px;cursor:pointer}
.legend i{display:inline-block;width:16px;border-top:2px solid;vertical-align:middle}
.legend input{accent-color:var(--acc);margin:0}
.plot{position:relative;width:100%;height:360px}
.rug{position:relative;width:100%;height:126px}
.plot canvas,.rug canvas{position:absolute;inset:0;width:100%;height:100%}
.sub{font-size:12px;color:var(--mut);margin:10px 0 2px}
.stat{font-size:12px;color:var(--ink);margin:6px 0 0;font-variant-numeric:tabular-nums}
.note{font-size:11px;color:var(--mut);margin:4px 0 0}
@container (max-width:460px){.top{flex-direction:column-reverse;align-items:stretch}.lang{align-self:flex-end}.plot{height:280px}.ctl{grid-template-columns:auto minmax(0,1fr) 40px}.ctl button{grid-column:1/-1}}
`;

const HTML = `
<div class="top">
<div class="ctl">
  <label for="n" data-t="size"></label><input id="n" type="range" min="0" max="${SIZES.length - 1}" step="1"><output id="nOut"></output>
  <button type="button" id="zoom"></button>
</div>
<div class="lang"><button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div>
</div>
<div class="panel">
<div class="legend">
  <span style="display:flex;align-items:center;gap:5px"><i data-lg="ideal" style="border-top-width:4px"></i><span data-t="lg_ideal"></span></span>
  <label><input type="checkbox" id="sL" checked><i data-lg="live" style="border-top-style:dashed"></i><span data-t="lg_live"></span></label>
  <label><input type="checkbox" id="sM" checked><i data-lg="mrq"></i><span data-t="lg_mrq"></span></label>
</div>
<div class="plot"><canvas data-c="plot"></canvas></div>
<div class="rug"><canvas data-c="rug"></canvas></div>
</div>
<!-- 설명 두 줄. 다시 보이려면 이 줄과 맨 아래 닫는 줄만 지움
<p class="stat" id="stat"></p>
<p class="note" data-t="note"></p>
-->`;

const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);
const fmt = v => v >= 1 ? String(+v.toFixed(1)) : String(+v.toFixed(4));

class LutSamplingDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('lsd-lang') || lang; } catch (e) { }
    const want = +(this.getAttribute('size') || 32);
    const idx = SIZES.reduce((b, v, i) => Math.abs(v - want) < Math.abs(SIZES[b] - want) ? i : b, 0);
    this.s = { lang: this.getAttribute('lang-fixed') || lang, i: idx, zoom: this.hasAttribute('zoom'), L: true, M: true };
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.bind();
    this.watchTheme();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.$('.plot'));
    this.sync();
  }

  disconnectedCallback() { this.ro?.disconnect(); this.themeMO?.disconnect(); }

  watchTheme() {
    const de = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const th = de.dataset.theme;
      const dark = th ? th === 'dark' : document.body.classList.contains('dark') || (!document.getElementById('theme-toggle') && mq.matches);
      this.toggleAttribute('dark', dark);
      this.draw();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  bind() {
    this.$('#n').addEventListener('input', e => { this.s.i = +e.target.value; this.sync(); });
    this.$('#zoom').addEventListener('click', () => { this.s.zoom = !this.s.zoom; this.sync(); });
    this.$('#sL').addEventListener('change', e => { this.s.L = e.target.checked; this.draw(); });
    this.$('#sM').addEventListener('change', e => { this.s.M = e.target.checked; this.draw(); });
    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-lang]'); if (!b) return;
      this.s.lang = b.dataset.lang;
      try { localStorage.setItem('lsd-lang', this.s.lang); } catch (e) { }
      this.sync();
    });
  }

  sync() {
    const T = TXT[this.s.lang], N = SIZES[this.s.i];
    this.$('#n').value = this.s.i;
    this.$('#nOut').textContent = N;
    this.$('#zoom').textContent = this.s.zoom ? T.zoomOut : T.zoomIn;
    for (const el of this.$$('[data-t]')) el.textContent = T[el.dataset.t];
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === this.s.lang);
    this.m = build(N);
    const r = this.m, inL = r.pL.filter(q => q.y > 0.5 && q.y < 254.5).length, inM = r.pM.filter(q => q.y > 0.5 && q.y < 254.5).length;
    { const st = this.$('#stat'); if (st) st.textContent = fill(T.stat, { n: N, a: inL, b: inM, c: r.eL.toFixed(1), d: r.eM.toFixed(1) }); }  // 설명 줄(#stat)을 HTML 에서 지워도 되게
    this.draw();
  }

  colors() { const cs = getComputedStyle(this); const v = k => cs.getPropertyValue(k).trim(); return { ink: v('--ink'), mut: v('--mut'), line: v('--line'), acc: v('--acc'), live: v('--live'), ideal: v('--ideal') }; }

  canvas(sel) {
    const c = this.$(sel), dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
    if (!W) return null;
    c.width = W * dpr; c.height = H * dpr;
    const k = c.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
    k.font = `11px ${getComputedStyle(this).fontFamily}`;
    return { k, W, H };
  }

  draw() {
    if (!this.m) return;
    const C = this.colors();
    for (const el of this.$$('[data-lg]')) el.style.borderTopColor = { ideal: C.ideal, live: C.live, mrq: C.acc }[el.dataset.lg];
    this.drawPlot(C); this.drawRug(C);
  }

  drawPlot(C) {
    const cv = this.canvas('[data-c=plot]'); if (!cv) return;
    const { k, W, H } = cv, T = TXT[this.s.lang], [lo, hi] = this.s.zoom ? ZOOM : FULL, yMax = this.s.zoom ? 170 : 262;
    const L = 40, R = 10, Tp = 8, B = 34;
    const X = x => L + (Math.log10(x) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (W - L - R);
    const Y = v => H - B - v / yMax * (H - Tp - B);
    k.lineWidth = 1;
    for (let v = 0; v <= yMax; v += 50) {
      const y = Math.round(Y(v)) + .5; k.strokeStyle = C.line; k.beginPath(); k.moveTo(L, y); k.lineTo(W - R, y); k.stroke();
      k.fillStyle = C.mut; k.textAlign = 'right'; k.textBaseline = 'middle'; k.fillText(v, L - 6, y);
    }
    k.textAlign = 'center'; k.textBaseline = 'alphabetic';
    for (const t of [0.001, 0.01, 0.1, 0.18, 1, 10, 100]) {
      if (t < lo || t > hi) continue;
      const x = Math.round(X(t)) + .5; k.strokeStyle = C.line; k.beginPath(); k.moveTo(x, Tp); k.lineTo(x, H - B); k.stroke();
      k.fillStyle = C.mut; k.fillText(fmt(t), x, H - B + 14);
    }
    k.fillText(T.x_axis, L + (W - L - R) / 2, H - 4);
    k.save(); k.translate(11, Tp + (H - Tp - B) / 2); k.rotate(-Math.PI / 2); k.fillText(T.y_axis, 0, 0); k.restore();
    k.save(); k.beginPath(); k.rect(L, Tp - 6, W - L - R, H - Tp - B + 6); k.clip();
    const steps = Math.max(500, W * 2), line = (f, col, w, dash) => {
      k.strokeStyle = col; k.lineWidth = w; k.lineJoin = 'round'; k.setLineDash(dash || []); k.beginPath();
      for (let i = 0; i <= steps; i++) { const x = lo * Math.pow(hi / lo, i / steps); i ? k.lineTo(X(x), Y(f(x))) : k.moveTo(X(x), Y(f(x))); }
      k.stroke(); k.setLineDash([]);
    };
    line(exact, C.ideal, 4);
    if (this.s.M) line(this.m.mrq, C.acc, 2);
    if (this.s.L) line(this.m.live, C.live, 2, [8, 4]);
    if (this.s.M) { k.fillStyle = C.acc; for (const q of this.m.pM) { if (q.x <= 0) continue; k.beginPath(); k.arc(X(q.x), Y(q.y), 3.5, 0, 7); k.fill(); } }
    if (this.s.L) { k.fillStyle = C.live; for (const q of this.m.pL) { if (q.x <= 0) continue; const x = X(q.x), y = Y(q.y); k.beginPath(); k.moveTo(x, y - 5); k.lineTo(x + 4.5, y + 3.5); k.lineTo(x - 4.5, y + 3.5); k.closePath(); k.fill(); } }
    k.restore();
  }

  drawRug(C) {
    const cv = this.canvas('[data-c=rug]'); if (!cv) return;
    const { k, W } = cv, T = TXT[this.s.lang], [lo, hi] = this.s.zoom ? ZOOM : FULL, x0 = 70, x1 = W - 10;
    const X = x => x0 + (Math.log10(x) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (x1 - x0);
    for (const [lab, y, p, col] of [[T.live, 26, this.m.pL, C.live], [T.mrq, 64, this.m.pM, C.acc]]) {
      k.fillStyle = C.mut; k.textAlign = 'left'; k.textBaseline = 'middle'; k.fillText(lab, 2, y);
      k.strokeStyle = C.ideal; k.lineWidth = 1; k.beginPath(); k.moveTo(x0, y + .5); k.lineTo(x1, y + .5); k.stroke();
      let zero = 0, off = 0, right = 0; k.strokeStyle = col; k.lineWidth = 2;
      for (const q of p) {
        if (q.x <= 0) { zero++; continue; } if (q.x < lo) { off++; continue; } if (q.x > hi) { right++; continue; }
        const x = Math.round(X(q.x)) + .5; k.beginPath(); k.moveTo(x, y - 10); k.lineTo(x, y + 10); k.stroke();
      }
      k.fillStyle = col; k.textBaseline = 'alphabetic';
    }
    k.strokeStyle = C.mut; k.fillStyle = C.mut; k.lineWidth = 1; k.textAlign = 'left'; k.textBaseline = 'alphabetic';
    // 표시 글자: 가로로 겹치면 아랫줄로 내림(줄 간격 13px). 글자는 점선 오른쪽, 오른쪽 끝에 닿으면 왼쪽에 둠
    const rows = [];
    [[0.18, T.grey], [WHITE, fill(T.white, { v: WHITE.toFixed(1) })], [logToLin(1) - L0, T.liveEnd], [100, T.mrqEnd]].forEach(([v, t]) => {
      if (v < lo || v > hi) return;
      const x = Math.round(X(v)) + .5, w = k.measureText(t).width;
      k.setLineDash([3, 3]); k.beginPath(); k.moveTo(x, 8); k.lineTo(x, 80); k.stroke(); k.setLineDash([]);
      let a = x + 3; if (a + w > W - 2) a = x - 3 - w;
      let r = 0; while ((rows[r] || []).some(([s, e]) => a < e + 6 && a + w > s - 6)) r++;
      (rows[r] = rows[r] || []).push([a, a + w]);
      k.textAlign = 'left'; k.fillText(t, a, 92 + r * 13);
    });
  }
}
if (!customElements.get('lut-sampling-demo')) customElements.define('lut-sampling-demo', LutSamplingDemo);
