// <tonemap-composite-demo> — 두 빛을 겹친 합성에서 그냥 자르기와 톤매핑의 결과 · 채널 히스토그램 비교.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 모형: 빛 두 개(가우스 모양)를 장면 선형값으로 더하고, 톤 커브는 ACES 근사식(Narkowicz)을 채널마다 따로 검.
// 히스토그램: 가로 = 화면 값 0 ~ 255(64 칸), 세로 = 화소 수의 제곱근, 검은 바탕 화소는 셈에서 뺌.

const TXT = {
  ko: { l1: '빛 1', l2: '빛 2', amt: '두 빛의 세기', clip: '그냥 자르기', tone: '톤매핑' },
  en: { l1: 'Light 1', l2: 'Light 2', amt: 'Light intensity', clip: 'Clip only', tone: 'Tone mapped' },
};

// 처음 빛 색(색 고르기 값)과 세기(log10 배수)
const START = { l1: '#e0955a', l2: '#4f86d0', amt: 0.4 };

// ---------- 모형 ----------
const aces = x => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
const srgb = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
const lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
const outClip = c => c.map(v => Math.round(srgb(Math.min(v, 1)) * 255));
const outTone = c => c.map(v => Math.round(srgb(aces(v)) * 255));
const hexToRatio = h => { const b = [1, 3, 5].map(i => lin(parseInt(h.substr(i, 2), 16) / 255)); const m = Math.max(...b, 1e-6); return b.map(v => v / m); };
const CH = ['#c0605d', '#4d8a5b', '#4f7fc0'];

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#7f1d1d;--card:#f3f4f6;font:14px/1.5 var(--btd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#c9776f;--card:rgba(255,255,255,.04)}
*{box-sizing:border-box;min-width:0}
.top{display:flex;justify-content:space-between;align-items:center;gap:16px;margin:0 0 14px}
.lang{display:flex;gap:4px;flex:none}
.lang button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 8px;height:24px;font:12px/1 inherit;cursor:pointer}
.lang button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.ctl{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;font-size:13px;color:var(--mut);flex:1;max-width:520px}
.ctl input[type=color]{width:40px;height:28px;padding:0;border:none;background:none}
.ctl input[type=range]{flex:1;min-width:140px;accent-color:var(--acc)}
.ctl output{min-width:40px;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums}
.cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.panel{background:var(--card);border-radius:8px;padding:12px;margin:0}

.img{width:100%;aspect-ratio:5/3;border-radius:8px;display:block;background:#000}
.hist{width:100%;height:90px;display:block}
.cap{font-size:12px;color:var(--mut);margin:0 0 8px}
@container (max-width:520px){.top{flex-direction:column-reverse;align-items:stretch}.lang{align-self:flex-end}.cols{grid-template-columns:1fr}}
`;

const HTML = `
<div class="top">
<div class="ctl">
  <span data-t="l1"></span><input id="l1" type="color">
  <span data-t="l2"></span><input id="l2" type="color">
  <label for="amt" data-t="amt"></label><input id="amt" type="range" min="-1" max="1.6" step="0.01"><output id="amtO"></output>
</div>
<div class="lang"><button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div>
</div>
<div class="cols">
  <div class="panel"><div class="cap" data-t="clip"></div><canvas class="img" data-m="clip" width="300" height="180"></canvas><canvas class="hist" data-h="clip"></canvas></div>
  <div class="panel"><div class="cap" data-t="tone"></div><canvas class="img" data-m="tone" width="300" height="180"></canvas><canvas class="hist" data-h="tone"></canvas></div>
</div>`;

class TonemapCompositeDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('btd-lang') || lang; } catch (e) {}
    this.s = { lang, l1: START.l1, l2: START.l2, amt: START.amt };
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.$('#l1').value = this.s.l1; this.$('#l2').value = this.s.l2; this.$('#amt').value = this.s.amt;
    this.$('#l1').addEventListener('input', e => { this.s.l1 = e.target.value; this.draw(); });
    this.$('#l2').addEventListener('input', e => { this.s.l2 = e.target.value; this.draw(); });
    this.$('#amt').addEventListener('input', e => { this.s.amt = +e.target.value; this.draw(); });
    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-lang]'); if (!b) return;
      this.s.lang = b.dataset.lang;
      try { localStorage.setItem('btd-lang', this.s.lang); } catch (err) {}
      this.text();
    });
    this.watchTheme();
    this.ro = new ResizeObserver(() => this.drawHist());
    this.ro.observe(this.$('.cols'));
    this.text();
    this.draw();
  }

  disconnectedCallback() { this.ro?.disconnect(); this.themeMO?.disconnect(); }

  watchTheme() {
    const de = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const th = de.dataset.theme;
      this.toggleAttribute('dark', th ? th === 'dark' : document.body.classList.contains('dark') || (!document.getElementById('theme-toggle') && mq.matches));
      this.drawHist();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  text() {
    const T = TXT[this.s.lang];
    for (const el of this.$$('[data-t]')) el.textContent = T[el.dataset.t];
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === this.s.lang);
  }

  draw() {
    const I = Math.pow(10, this.s.amt), a = hexToRatio(this.s.l1), b = hexToRatio(this.s.l2);
    this.$('#amtO').textContent = I < 10 ? I.toFixed(1) : Math.round(I);
    this.hist = {};
    for (const cv of this.$$('[data-m]')) {
      const f = cv.dataset.m === 'clip' ? outClip : outTone, k = cv.getContext('2d'), W = cv.width, H = cv.height, im = k.createImageData(W, H);
      const h = [new Array(64).fill(0), new Array(64).fill(0), new Array(64).fill(0)];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d1 = Math.hypot(x - W * 0.383, y - H / 2) / (W * 0.233), d2 = Math.hypot(x - W * 0.617, y - H / 2) / (W * 0.233);
        const w1 = Math.exp(-d1 * d1 * 1.6) * I, w2 = Math.exp(-d2 * d2 * 1.6) * I;
        const o = f([0, 1, 2].map(ch => a[ch] * w1 + b[ch] * w2)), q = (y * W + x) * 4;
        im.data[q] = o[0]; im.data[q + 1] = o[1]; im.data[q + 2] = o[2]; im.data[q + 3] = 255;
        if (o[0] + o[1] + o[2] > 6) for (let ch = 0; ch < 3; ch++) h[ch][Math.min(63, o[ch] >> 2)]++;
      }
      k.putImageData(im, 0, 0);
      this.hist[cv.dataset.m] = h;
    }
    this.drawHist();
  }

  drawHist() {
    if (!this.hist) return;
    const cs = getComputedStyle(this), mut = cs.getPropertyValue('--mut').trim(), line = cs.getPropertyValue('--line').trim();
    let mx = 1;
    for (const key in this.hist) this.hist[key].forEach(a => a.forEach(v => { mx = Math.max(mx, Math.sqrt(v)); }));
    for (const cv of this.$$('[data-h]')) {
      const h = this.hist[cv.dataset.h], dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W) continue;
      cv.width = W * dpr; cv.height = H * dpr;
      const k = cv.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
      const B = 16, X = i => 2 + i / 63 * (W - 4), Y = v => H - B - Math.sqrt(v) / mx * (H - B - 6);
      k.strokeStyle = line; k.lineWidth = 1; k.beginPath(); k.moveTo(0, H - B + .5); k.lineTo(W, H - B + .5); k.stroke();
      h.forEach((a, ch) => { k.strokeStyle = CH[ch]; k.lineWidth = 1.5; k.beginPath(); a.forEach((v, i) => i ? k.lineTo(X(i), Y(v)) : k.moveTo(X(i), Y(v))); k.stroke(); });
      k.fillStyle = mut; k.font = `11px ${getComputedStyle(this).fontFamily}`; k.textBaseline = 'alphabetic';
      k.textAlign = 'left'; k.fillText('0', 2, H - 3); k.textAlign = 'right'; k.fillText('255', W - 2, H - 3);
    }
  }
}
if (!customElements.get('tonemap-composite-demo')) customElements.define('tonemap-composite-demo', TonemapCompositeDemo);
