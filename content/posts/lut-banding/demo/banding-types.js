// <banding-types-demo> — 톤매핑된 그라데이션 · 헤일로에서 밴딩 없음 / LUT 보간 밴딩 / 양자화 밴딩 비교.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview.html)에서 같은 파일을 씀. 외부 그림 없음.
// 모형: 톤 커브는 ACES 근사식(Narkowicz). LUT 는 일반 1D LUT — 로그로 부호화한 장면 밝기 0 ~ 1 을 고르게 나누고 사이를 직선으로 이음.
// 양자화는 같은 단계 수로 화면 값을 반올림함. 잘 보이게 단계 수를 일부러 낮춘 과장 모형.

const TXT = {
  ko: {
    steps: '단계 수', resid: '잔차 확대', off: '끔', bright: '그라데이션 밝기',
    none: '밴딩 없음', interp: 'LUT 보간 밴딩', quant: '양자화 밴딩', both: '보간 + 양자화',
    on_interp: 'LUT 보간', on_quant: '양자화', show: '켤 것', lg_both: '보간 + 양자화',
    lg_exact: '정답 곡선', lg_interp: 'LUT 보간(직선 연결) · 점은 LUT 눈금', lg_quant: '양자화(계단)',
    x_axis: 'LUT 입력(로그 부호화한 장면 밝기)', note: '과장 모형: 톤 커브는 ACES 근사식, 단계 수를 일부러 낮춤. 화면이 8비트라 «밴딩 없음» 에도 1 코드값 계단은 남음.',
  },
  en: {
    steps: 'Steps', resid: 'Residual gain', off: 'Off', bright: 'Gradient brightness',
    none: 'No banding', interp: 'LUT interpolation banding', quant: 'Quantization banding', both: 'Interpolation + quantization',
    on_interp: 'LUT interpolation', on_quant: 'Quantization', show: 'Enable', lg_both: 'Interpolation + quantization',
    lg_exact: 'Exact curve', lg_interp: 'LUT (linear interpolation) · dots are LUT nodes', lg_quant: 'Quantized (steps)',
    x_axis: 'LUT input (log-encoded scene luminance)', note: 'Exaggerated model: ACES-fit tone curve, steps lowered on purpose. Your screen is 8-bit, so «No banding» still has 1-code steps.',
  },
};

// ---------- 모형 ----------
const srgb = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
const aces = x => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
const curve = u => srgb(aces(0.18 * Math.pow(2, (u - 0.45) * 14)));               // LUT 입력 u(0 ~ 1) → 화면 값
const decode = u => 0.18 * Math.pow(2, (u - 0.45) * 14);                          // u → 장면 밝기
const encode = s => Math.min(1, Math.max(0, Math.log2(Math.max(s, 1e-6) / 0.18) / 14 + 0.45)); // 장면 밝기 → u

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#7f1d1d;--field:#f3f4f6;--card:#f3f4f6;font:14px/1.5 var(--btd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#c9776f;--field:#1f232b;--card:rgba(255,255,255,.04)}
*{box-sizing:border-box;min-width:0}
.top{display:grid;grid-template-columns:minmax(0,460px) auto;justify-content:space-between;gap:24px;align-items:start;margin:0 0 14px}
.side{display:flex;flex-direction:column;align-items:flex-end;gap:12px}
.panel{background:var(--card);border-radius:8px;padding:12px;margin:0 0 12px}
.ctl{display:grid;grid-template-columns:auto minmax(0,1fr) 72px;gap:8px 12px;align-items:center}
@container (max-width:520px){.top{grid-template-columns:1fr}.side{flex-direction:row-reverse;justify-content:space-between;align-items:center}}
.ctl label{color:var(--mut)}
.ctl input[type=range]{width:100%;accent-color:var(--acc)}
.ctl input[type=number]{width:72px;height:30px;padding:0 6px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);font:inherit}
.ctl output{text-align:right;font-variant-numeric:tabular-nums}
.lang{display:flex;gap:4px}
.lang button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 8px;height:24px;font:12px/1 inherit;cursor:pointer}
.lang button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.cols{display:grid;grid-template-columns:repeat(var(--k,3),minmax(0,1fr));gap:10px}
.tog{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--mut)}
.tog label{display:inline-flex;gap:6px;align-items:center;cursor:pointer}
.tog input{accent-color:var(--acc);margin:0}
[hidden]{display:none!important}
.cols span{color:var(--mut);font-size:13px;text-align:center}
.halo{width:100%;aspect-ratio:1;border-radius:8px;display:block}
.strip{width:100%;height:30px;border-radius:4px;display:block}
.legend{display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:var(--mut);margin:0 0 6px}
.legend i{display:inline-block;width:16px;border-top:2px solid;vertical-align:middle;margin-right:4px}
.plot{position:relative;width:100%;height:220px}
.plot canvas{position:absolute;inset:0;width:100%;height:100%}
.note{font-size:11px;color:var(--mut);margin:8px 0 0}
@container (max-width:420px){.cols span{font-size:11px}}
`;

const HTML = `
<div class="top">
<div class="ctl">
  <label for="n" data-t="steps"></label><input id="n" type="range" min="2" max="64" step="1"><input id="nNum" type="number" min="2" max="256" step="1">
  <label for="g" data-t="resid"></label><input id="g" type="range" min="0" max="40" step="1"><output id="gOut"></output>
  <label for="b" data-t="bright"></label><input id="b" type="range" min="-1" max="1" step="0.01"><output id="bOut"></output>
</div>
<div class="side">
<div class="lang"><button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div>
<div class="tog"><label><input type="checkbox" id="onI"><span data-t="on_interp"></span></label><label><input type="checkbox" id="onQ"><span data-t="on_quant"></span></label></div>
</div>
</div>
<div class="panel">
<div class="cols"><span data-t="none" data-k="none"></span><span data-t="interp" data-k="interp"></span><span data-t="quant" data-k="quant"></span><span data-t="both" data-k="both"></span></div>
<div class="cols" style="margin:6px 0 10px"><canvas class="halo" data-h="none" data-k="none" width="240" height="240"></canvas><canvas class="halo" data-h="interp" data-k="interp" width="240" height="240"></canvas><canvas class="halo" data-h="quant" data-k="quant" width="240" height="240"></canvas><canvas class="halo" data-h="both" data-k="both" width="240" height="240"></canvas></div>
<div class="cols"><canvas class="strip" data-s="none" data-k="none" width="240" height="30"></canvas><canvas class="strip" data-s="interp" data-k="interp" width="240" height="30"></canvas><canvas class="strip" data-s="quant" data-k="quant" width="240" height="30"></canvas><canvas class="strip" data-s="both" data-k="both" width="240" height="30"></canvas></div>
</div>
<div class="panel">
<div class="legend"><span><i data-lg="exact"></i><span data-t="lg_exact"></span></span><span data-k="interp"><i data-lg="interp"></i><span data-t="lg_interp"></span></span><span data-k="quant"><i data-lg="quant" style="border-top-style:dashed"></i><span data-t="lg_quant"></span></span><span data-k="both"><i data-lg="both" style="border-top-style:dotted"></i><span data-t="lg_both"></span></span></div>
<div class="plot"><canvas data-c="plot"></canvas></div>
</div>
<p class="note" data-t="note"></p>`;

class BandingTypesDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('btd-lang') || lang; } catch (e) {}
    this.s = { lang: this.getAttribute('lang-fixed') || lang, n: +(this.getAttribute('steps') || 8), g: +(this.getAttribute('resid') || 0), b: Math.log10(+(this.getAttribute('bright') || 1)), li: this.getAttribute('interp') !== '0', q: this.getAttribute('quant') !== '0' };
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.bind();
    this.watchTheme();
    this.ro = new ResizeObserver(() => this.drawPlot());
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
      this.drawPlot();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  bind() {
    const n = this.$('#n'), nb = this.$('#nNum'), g = this.$('#g');
    n.addEventListener('input', () => { this.s.n = +n.value; this.sync(); });
    nb.addEventListener('input', () => { const v = Math.round(+nb.value); if (v >= 2 && v <= 256) { this.s.n = v; this.sync(true); } });
    g.addEventListener('input', () => { this.s.g = +g.value; this.sync(); });
    this.$('#b').addEventListener('input', e => { this.s.b = +e.target.value; this.sync(); });
    this.$('#onI').addEventListener('change', e => { this.s.li = e.target.checked; this.sync(); });
    this.$('#onQ').addEventListener('change', e => { this.s.q = e.target.checked; this.sync(); });
    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-lang]'); if (!b) return;
      this.s.lang = b.dataset.lang;
      try { localStorage.setItem('btd-lang', this.s.lang); } catch (e) {}
      this.sync();
    });
  }

  sync(fromNumber) {
    const { n, g, lang } = this.s, T = TXT[lang];
    this.$('#n').value = Math.min(64, n);
    if (!fromNumber) this.$('#nNum').value = n;
    this.$('#g').value = g;
    this.$('#gOut').textContent = g ? `×${g}` : T.off;
    const k = Math.pow(10, this.s.b);
    this.$('#b').value = this.s.b;
    this.$('#bOut').textContent = `×${k < 1 ? k.toFixed(2) : k.toFixed(1)}`;
    for (const el of this.$$('[data-t]')) el.textContent = T[el.dataset.t];
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
    this.$('#onI').checked = this.s.li; this.$('#onQ').checked = this.s.q;
    const on = this.on(), cols = Object.values(on).filter(Boolean).length;
    for (const el of this.$$('[data-k]')) el.hidden = !on[el.dataset.k];
    for (const el of this.$$('.cols')) el.style.setProperty('--k', cols);
    this.table = Array.from({ length: n }, (_, i) => curve(i / (n - 1)));
    this.drawImages();
    this.drawPlot();
  }

  fns() {
    const n = this.s.n, tab = this.table;
    const interp = u => { const t0 = u * (n - 1), i = Math.min(n - 2, Math.floor(t0)), t = t0 - i; return tab[i] * (1 - t) + tab[i + 1] * t; };
    const quant = u => Math.round(curve(u) * (n - 1)) / (n - 1);
    const both = u => Math.round(interp(u) * (n - 1)) / (n - 1);   // 보간한 값을 다시 같은 단계로 반올림
    return { none: curve, interp, quant, both };
  }

  on() { const { li, q } = this.s; return { none: true, interp: li, quant: q, both: li && q }; }

  k() { return Math.pow(10, this.s.b); }   // 그라데이션 밝기 배수(장면 밝기에 곱함)

  shade(v, u) { const g = this.s.g; return g ? Math.min(1, Math.max(0, 0.5 + (v - curve(u)) * g)) : v; }

  drawImages() {
    const F = this.fns();
    const on = this.on();
    for (const c of this.$$('[data-h]')) {
      if (!on[c.dataset.h]) continue;
      const f = F[c.dataset.h], k = c.getContext('2d'), W = c.width, im = k.createImageData(W, W);
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const r = Math.hypot(x - W / 2, y - W / 2) / (W / 2);
        const u = encode(this.k() * (6 * Math.exp(-r * r * 6) + 0.004)), v = Math.round(255 * this.shade(f(u), u)), o = (y * W + x) * 4;
        im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255;
      }
      k.putImageData(im, 0, 0);
    }
    for (const c of this.$$('[data-s]')) {
      if (!on[c.dataset.s]) continue;
      const f = F[c.dataset.s], k = c.getContext('2d'), W = c.width, H = c.height, im = k.createImageData(W, H);
      for (let px = 0; px < W; px++) {
        const u = encode(this.k() * decode(px / (W - 1))), v = Math.round(255 * this.shade(f(u), u));
        for (let y = 0; y < H; y++) { const o = (y * W + px) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255; }
      }
      k.putImageData(im, 0, 0);
    }
  }

  colors() { const cs = getComputedStyle(this); const v = k => cs.getPropertyValue(k).trim(); return { ink: v('--ink'), mut: v('--mut'), line: v('--line'), acc: v('--acc') }; }

  drawPlot() {
    const c = this.$('[data-c=plot]'); if (!c || !this.table) return;
    const C = this.colors();
    for (const el of this.$$('[data-lg]')) el.style.borderTopColor = { exact: C.mut, interp: C.acc, quant: C.ink, both: C.acc }[el.dataset.lg];
    const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W) return;
    c.width = W * dpr; c.height = H * dpr;
    const k = c.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
    const L = 34, R = 8, T = 6, B = 22, X = u => L + u * (W - L - R), Y = v => H - B - v * (H - T - B), F = this.fns();
    k.font = `11px ${getComputedStyle(this).fontFamily}`; k.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = Math.round(Y(i / 4)) + .5; k.strokeStyle = C.line; k.beginPath(); k.moveTo(L, y); k.lineTo(W - R, y); k.stroke();
      k.fillStyle = C.mut; k.textAlign = 'right'; k.textBaseline = 'middle'; k.fillText(Math.round(255 * i / 4), L - 6, y);
    }
    k.textAlign = 'center'; k.textBaseline = 'alphabetic'; k.fillText(TXT[this.s.lang].x_axis, L + (W - L - R) / 2, H - 6);
    const line = (f, col, dash) => {
      k.strokeStyle = col; k.lineWidth = 2; k.lineJoin = 'round'; k.setLineDash(dash || []); k.beginPath();
      const steps = Math.max(400, W * 2);
      for (let i = 0; i <= steps; i++) { const u = i / steps; i ? k.lineTo(X(u), Y(f(u))) : k.moveTo(X(u), Y(f(u))); }
      k.stroke(); k.setLineDash([]);
    };
    const on = this.on();
    line(F.none, C.mut);
    if (on.interp) line(F.interp, C.acc);
    if (on.quant) line(F.quant, C.ink, [6, 3]);
    if (on.both) line(F.both, C.acc, [2, 3]);
    if (on.interp && this.s.n <= 64) { k.fillStyle = C.acc; this.table.forEach((v, i) => { k.beginPath(); k.arc(X(i / (this.s.n - 1)), Y(v), 3.2, 0, 7); k.fill(); }); }
  }
}
if (!customElements.get('banding-types-demo')) customElements.define('banding-types-demo', BandingTypesDemo);
