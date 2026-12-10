// <color-range-demo> — Full/Limited 범위 시뮬레이터.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview.html)에서 같은 파일을 씀. 그림은 이 파일 옆 kodim04.png.
const IMG_URL = new URL('kodim04.png', import.meta.url).href;
const PL = 32, PR = 10;

const TXT = {
  ko: {
    p_before: '기존 세팅', p_full: '전부 Full', p_limited: '전부 Limited', srcPhoto: '사진', srcRamp: '계단',
    st_enc: '1. 영상 인코딩', st_player: '2. 송출머신 / 재생 프로그램', st_gpu: '3. 송출머신 / NVIDIA 설정', st_led: '4. LED 프로세서',
    original: '원본', result: '결과',
    black: '검정', white: '흰색', levels: '단계',
    v_same: '원본 그대로',
    v_black: '검정 뜸',
    v_crush: n => `어두운 ${n}단계 뭉개짐`,
    v_clip: n => `밝은 ${n}단계 날아감`,
    v_dim: p => `최대 밝기 ${p}%`,
    v_levels: '계조 손실',
  },
  en: {
    p_before: 'Previous setup', p_full: 'All Full', p_limited: 'All Limited', srcPhoto: 'Photo', srcRamp: 'Steps',
    st_enc: '1. Video encoding', st_player: '2. Playback machine / player', st_gpu: '3. Playback machine / NVIDIA settings', st_led: '4. LED processor',
    original: 'Source', result: 'Result',
    black: 'Black', white: 'White', levels: 'Levels',
    v_same: 'Unchanged',
    v_black: 'Lifted black',
    v_crush: n => `${n} dark steps crushed`,
    v_clip: n => `${n} bright steps clipped`,
    v_dim: p => `Peak ${p}%`,
    v_levels: 'Lost levels',
  },
};

// 전부 Limited 는 LED 프로세서의 limited → full 변환까지 켜야 원래 밝기가 됨
// 기존 세팅은 이전 데모의 «현장(추정)» 값(보정 -20 · 대비 90 %)을 옮긴 것.
const PRESETS = {
  before:  { enc: 'limited', player: 'limited', gpu: 'limited', expand: false, comp: -20, contrast: -10 },
  full:    { enc: 'full', player: 'full', gpu: 'full', expand: false, comp: 0, contrast: 0 },
  limited: { enc: 'limited', player: 'limited', gpu: 'limited', expand: true, comp: 0, contrast: 0 },
};

// ---------- 범위 ----------
const clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v;
const toLim = v => Math.round(16 + v * 219 / 255);
const fromLim = v => clamp8(Math.round((v - 16) * 255 / 219));
// player 는 재생 프로그램이 영상 파일을 어느 범위로 해석하는지, gpu 는 NVIDIA 출력 범위.
// X100 실측(2026-11-16): 대비는 코드값에 비율을 곱함(검정 0 고정인 직선), 밝기 보정은 코드값에 더함.
// 대비 값은 0 이 그대로이고 -10 은 90 %, +10 은 110 %.
// 둘을 함께 걸 때의 순서는 확인 안 함 — 보정 → 대비로 둠.
function rangeLUT(s) {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let v = s.enc === 'limited' ? toLim(i) : i;          // 영상 파일
    if (s.player === 'limited') v = fromLim(v);           // 재생 프로그램 → 데스크톱(Full)
    if (s.gpu === 'limited') v = toLim(v);                // NVIDIA 출력
    if (s.expand) v = fromLim(v);                         // LED 프로세서 limited → full
    v = clamp8(v + s.comp);
    lut[i] = clamp8(Math.round(v * (100 + s.contrast) / 100));
  }
  return lut;
}

// ---------- 테스트 패턴 ----------
function rampImage() {
  const W = 512, H = 768, c = new OffscreenCanvas(W, H), x = c.getContext('2d');
  const fill = (r, g, b, X, Y, w, h) => { x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(X, Y, w, h); };
  for (let i = 0; i < 16; i++) { const v = i * 17; fill(v, v, v, i * 32, 0, 32, 230); }
  const gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#000'); gr.addColorStop(1, '#fff');
  x.fillStyle = gr; x.fillRect(0, 230, W, 140);
  for (let i = 0; i < 16; i++) { const v = i * 2; fill(v, v, v, i * 32, 370, 32, 110); }
  for (let i = 0; i < 16; i++) { const v = 225 + i * 2; fill(v, v, v, i * 32, 480, 32, 110); }
  const bars = [[255, 255, 255], [255, 255, 0], [0, 255, 255], [0, 255, 0], [255, 0, 255], [255, 0, 0], [0, 0, 255], [0, 0, 0]];
  bars.forEach((b, i) => fill(...b, i * 64, 590, 64, 178));
  return x.getImageData(0, 0, W, H);
}

const CSS = `
:host{--bg:#fff;--ink:#111;--mut:#6b7280;--line:#e5e7eb;--fill:#f3f4f6;--acc:#2563eb;--warn:#dc2626;
  display:block;container-type:inline-size;color:var(--ink);font-size:14px;line-height:1.45;font-family:var(--crd-font)}
:host([dark]){--bg:#15171c;--ink:#e5e7eb;--mut:#9ca3af;--line:#30343c;--fill:#22252c;--acc:#60a5fa;--warn:#f87171}
*{box-sizing:border-box;min-width:0}
.bar{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 12px;margin:0 0 16px}
.tools{display:flex;gap:12px}
.path{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:24px;row-gap:20px;margin:0 0 24px}
.st{display:grid;grid-row:span 2;grid-template-rows:subgrid;row-gap:10px;align-content:start;justify-items:start;border-top:2px solid var(--ink);padding-top:10px}
.st>.seg{align-self:start}
.st .ctl{justify-self:stretch;align-self:start}
.st.led{grid-column:1/-1}
.st h4{margin:0;font-size:13px;font-weight:600;line-height:20px}
.seg{display:inline-flex;padding:2px;gap:2px;background:var(--fill);border-radius:8px}
button{font:inherit;font-size:12px;line-height:20px;min-width:52px;padding:2px 10px;border:0;border-radius:6px;background:transparent;color:var(--mut);cursor:pointer}
button:hover{color:var(--ink)}
button[aria-pressed=true]{background:var(--bg);color:var(--ink);font-weight:600;box-shadow:0 0 0 1px var(--line),0 1px 2px #0002}
button:focus-visible,input:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
.ctl{display:grid;grid-template-columns:max-content minmax(0,1fr) 5ch;gap:8px 12px;align-items:center;font-size:12px;color:var(--mut)}
.ctl .seg{grid-column:2/-1;justify-self:start}
.ctl input{appearance:none;-webkit-appearance:none;width:100%;height:24px;margin:0;cursor:pointer;border-radius:4px;
  background:linear-gradient(var(--mut),var(--mut)) center/2px 12px no-repeat,linear-gradient(var(--line),var(--line)) center/100% 4px no-repeat}
.ctl input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border:0;border-radius:50%;background:var(--acc)}
.ctl input::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:50%;background:var(--acc)}
.ctl output{color:var(--ink);text-align:right;font-variant-numeric:tabular-nums}
.grid{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:24px;align-items:stretch}
.split{position:relative;align-self:start;width:100%;aspect-ratio:2/3;touch-action:pan-y;cursor:ew-resize;user-select:none;border-radius:6px;overflow:hidden;background:#000}
.split canvas{position:absolute;inset:0;width:100%;height:100%}
.split .hd{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;box-shadow:0 0 0 1px #0006}
.split .tg{position:absolute;top:8px;padding:0 6px;font-size:11px;line-height:18px;background:#000a;color:#fff;border-radius:4px;pointer-events:none}
.split .tg.l{left:8px}.split .tg.r{right:8px}
.read{display:flex;flex-direction:column;gap:12px}
.nums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;font-variant-numeric:tabular-nums}
.nums div{border-top:1px solid var(--line);padding-top:6px}
.nums span{display:block;font-size:11px;color:var(--mut)}
.nums strong{display:block;font-size:24px;line-height:30px;font-weight:600}
.tags{min-height:36px;font-size:12px;line-height:18px;color:var(--warn)}
.tags.ok{color:var(--mut)}
.plot{position:relative;width:100%}
.plot.curve{flex:1;min-height:240px}
.plot.hist{height:72px;flex:none}
.plot canvas{position:absolute;inset:0;width:100%;height:100%}
.small{font-size:11px;color:var(--mut);margin:10px 0 0}
@container (max-width:640px){.path{grid-template-columns:minmax(0,1fr)}.st{grid-row:auto;grid-template-rows:auto}.grid{grid-template-columns:minmax(0,1fr)}.split{max-width:340px;justify-self:center}.plot.curve{flex:none;height:260px}}
`;

const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" data-t="${t}"></button>`).join('')}</div>`;
const segRaw = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div>`;
const FL = [['full', 'Full'], ['limited', 'Limited']];

const HTML = `
<div class="bar"><div class="seg" data-preset><button type="button" data-p="before" data-t="p_before"></button><button type="button" data-p="full" data-t="p_full"></button><button type="button" data-p="limited" data-t="p_limited"></button></div><div class="tools">${seg('src', [['photo', 'srcPhoto'], ['ramp', 'srcRamp']])}${segRaw('lang', [['ko', '한'], ['en', 'EN']])}</div></div>
<div class="path">
  <div class="st"><h4 data-t="st_enc"></h4>${segRaw('enc', FL)}</div>
  <div class="st"><h4 data-t="st_player"></h4>${segRaw('player', FL)}</div>
  <div class="st"><h4 data-t="st_gpu"></h4>${segRaw('gpu', FL)}</div>
  <div class="st led"><h4 data-t="st_led"></h4>
    <div class="ctl">
      <span>limited range → full range</span>${segRaw('expand', [['1', 'On'], ['0', 'Off']])}
      <label for="comp">brightness compensation</label><input id="comp" type="range" data-key="comp" min="-40" max="40" step="1"><output data-o="comp"></output>
      <label for="contrast">contrast</label><input id="contrast" type="range" data-key="contrast" min="-50" max="50" step="1"><output data-o="contrast"></output>
    </div>
  </div>
</div>
<div class="grid">
  <div class="split" data-split="range"><canvas></canvas><canvas></canvas><div class="hd"></div><span class="tg l" data-t="original"></span><span class="tg r" data-t="result"></span></div>
  <div class="read">
    <div class="nums"><div><span data-t="black"></span><strong data-n="black"></strong></div><div><span data-t="white"></span><strong data-n="white"></strong></div><div><span data-t="levels"></span><strong data-n="levels"></strong></div></div>
    <div class="tags" data-verdict></div>
    <div class="plot curve"><canvas data-c="curve"></canvas></div>
    <div class="plot hist"><canvas data-c="hist"></canvas></div>
  </div>
</div>
<p class="small" data-credit>kodim04 · Kodak Lossless True Color Image Suite</p>`;

class ColorRangeDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('crd-lang') || lang; } catch (e) {}
    this.s = { lang, src: 'photo', ...PRESETS.full };
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.bind();
    this.watchTheme();
    this.splits = {};
    for (const el of this.$$('[data-split]')) this.splits[el.dataset.split] = this.makeSplit(el);
    this.ro = new ResizeObserver(() => this.redrawPlots());
    for (const c of this.$$('.plot')) this.ro.observe(c);
    this.sync();
    this.ramp = rampImage();
    const img = new Image();
    img.onload = () => {
      const c = new OffscreenCanvas(img.naturalWidth, img.naturalHeight), x = c.getContext('2d');
      x.drawImage(img, 0, 0); this.photo = x.getImageData(0, 0, c.width, c.height); this.setSource();
    };
    img.onerror = () => { this.photo = this.ramp; this.setSource(); };
    img.src = IMG_URL;
  }

  t(k) { return TXT[this.s.lang][k]; }

  watchTheme() {
    const de = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const th = de.dataset.theme;
      const dark = th ? th === 'dark' : document.body.classList.contains('dark') || (!document.getElementById('theme-toggle') && mq.matches);
      this.toggleAttribute('dark', dark);
      this.redrawPlots();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  bind() {
    this.root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const sg = b.closest('[data-key]');
      if (sg) {
        const k = sg.dataset.key, v = b.dataset.v;
        if (k === 'lang') { this.s.lang = v; try { localStorage.setItem('crd-lang', v); } catch (e) {} this.sync(); this.updateRange(); return; }
        if (k === 'src') { this.s.src = v; this.sync(); this.setSource(); return; }
        this.s[k] = k === 'expand' ? v === '1' : v;
      } else if (b.dataset.p) Object.assign(this.s, PRESETS[b.dataset.p]);
      else return;
      this.sync(); this.updateRange();
    });
    this.root.addEventListener('input', e => {
      const k = e.target.dataset.key; if (!k) return;
      this.s[k] = +e.target.value;
      this.sync(); this.schedule();
    });
  }

  sync() {
    const s = this.s;
    for (const el of this.$$('[data-t]')) { const v = this.t(el.dataset.t) ?? el.dataset.t; if (typeof v === 'string') el.textContent = v; }
    const val = { lang: s.lang, src: s.src, enc: s.enc, player: s.player, gpu: s.gpu, expand: s.expand ? '1' : '0' };
    for (const sg of this.$$('.seg[data-key]')) for (const b of sg.children) b.setAttribute('aria-pressed', String(b.dataset.v === val[sg.dataset.key]));
    for (const el of this.$$('input[data-key]')) el.value = s[el.dataset.key];
    for (const b of this.$$('[data-p]')) b.setAttribute('aria-pressed', String(Object.entries(PRESETS[b.dataset.p]).every(([k, v]) => s[k] === v)));
    const signed = v => v > 0 ? `+${v}` : String(v);
    this.$('[data-o=comp]').textContent = signed(s.comp);
    this.$('[data-o=contrast]').textContent = signed(s.contrast);
  }

  setSource() {
    this.srcID = this.s.src === 'ramp' ? this.ramp : (this.photo || this.ramp);
    const { width: w, height: h } = this.srcID;
    this.rangeID = new ImageData(w, h);
    this.$('[data-credit]').style.visibility = this.srcID === this.ramp ? 'hidden' : '';
    for (const sp of Object.values(this.splits)) sp.size(w, h, this.srcID);
    this.updateRange();
  }

  schedule() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.updateRange(); }); }

  updateRange() {
    if (!this.srcID) return;
    const lut = this.lut = rangeLUT(this.s), a = this.srcID.data, o = this.rangeID.data;
    const hist = this.hist = new Uint32Array(256);
    for (let i = 0; i < a.length; i += 4) {
      const r = lut[a[i]], g = lut[a[i + 1]], b = lut[a[i + 2]];
      o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = 255; hist[r]++; hist[g]++; hist[b]++;
    }
    this.splits.range.draw(this.rangeID);
    // 숫자와 판정
    const black = lut[0], white = lut[255], levels = new Set(lut).size;
    this.$('[data-n=black]').textContent = black;
    this.$('[data-n=white]').textContent = white;
    this.$('[data-n=levels]').textContent = levels;
    let crush = 0; while (crush < 255 && lut[crush + 1] === lut[0]) crush++;
    let clip = 0; while (clip < 255 && lut[254 - clip] === lut[255]) clip++;
    const same = lut.every((x, i) => x === i), v = [];
    if (!same) {
      if (black >= 6) v.push(this.t('v_black'));
      if (crush >= 2) v.push(this.t('v_crush')(crush + 1));
      if (clip >= 2 && white >= 250) v.push(this.t('v_clip')(clip + 1));
      if (white < 250) v.push(this.t('v_dim')(Math.round(white / 2.55)));
      if (levels < 256) v.push(this.t('v_levels'));
    }
    const vd = this.$('[data-verdict]');
    vd.textContent = same ? this.t('v_same') : v.join(' · ');
    vd.classList.toggle('ok', same);
    this.drawCurve(); this.drawHist();
  }

  makeSplit(el) {
    const [c0, c1] = el.querySelectorAll('canvas'), hd = el.querySelector('.hd');
    let f = 0.5;
    const set = x => { f = Math.min(1, Math.max(0, x)); c1.style.clipPath = `inset(0 0 0 ${f * 100}%)`; hd.style.left = f * 100 + '%'; };
    const mv = e => { const r = el.getBoundingClientRect(); set((e.clientX - r.left) / r.width); };
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); mv(e); });
    el.addEventListener('pointermove', e => { if (el.hasPointerCapture(e.pointerId)) mv(e); });
    set(f);
    return {
      size(w, h, src) {
        for (const c of [c0, c1]) { c.width = w; c.height = h; }
        c0.getContext('2d').putImageData(src, 0, 0);
      },
      draw(id) { c1.getContext('2d').putImageData(id, 0, 0); },
    };
  }

  colors() { const cs = getComputedStyle(this); return { ink: cs.getPropertyValue('--ink'), mut: cs.getPropertyValue('--mut'), line: cs.getPropertyValue('--line'), acc: cs.getPropertyValue('--acc'), warn: cs.getPropertyValue('--warn'), bg: cs.getPropertyValue('--bg'), font: cs.fontFamily }; }

  prep(c) {
    const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return null;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    return [x, W, H];
  }

  redrawPlots() { if (this.lut) { this.drawCurve(); this.drawHist(); } }

  // 곡선과 분포는 같은 좌우 여백(PL · PR)을 써서 가로축이 맞음
  drawCurve() {
    const p = this.prep(this.$('[data-c=curve]')); if (!p) return;
    const [x, W, H] = p, C = this.colors(), T = 6, Bm = 20, w = W - PL - PR, h = H - T - Bm;
    const X = v => PL + v / 255 * w, Y = v => T + h - v / 255 * h;
    x.font = `11px ${C.font}`; x.fillStyle = C.mut; x.lineWidth = 1;
    for (const v of [0, 16, 128, 235, 255]) {
      const minor = v === 16 || v === 235;
      x.strokeStyle = C.line; x.setLineDash(minor ? [2, 3] : []);
      x.beginPath(); x.moveTo(Math.round(X(v)) + .5, T); x.lineTo(Math.round(X(v)) + .5, T + h);
      x.moveTo(PL, Math.round(Y(v)) + .5); x.lineTo(PL + w, Math.round(Y(v)) + .5); x.stroke();
      // 끝 숫자와 16 · 235 가 겹치지 않을 만큼 넓을 때만 16 · 235 를 적음
      if (!minor || h * 20 / 255 >= 13) { x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(v, PL - 8, Y(v)); }
      if (!minor || w * 20 / 255 >= 24) { x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(v, X(v), H - 4); }
    }
    x.setLineDash([4, 4]); x.strokeStyle = C.mut; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(255), Y(255)); x.stroke(); x.setLineDash([]);
    x.strokeStyle = C.acc; x.lineWidth = 2.2; x.lineJoin = 'round'; x.beginPath();
    this.lut.forEach((v, i) => i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v))); x.stroke();
  }

  drawHist() {
    const p = this.prep(this.$('[data-c=hist]')); if (!p) return;
    const [x, W, H] = p, C = this.colors(), h = this.hist, mx = Math.log1p(Math.max(...h));
    const w = W - PL - PR, bw = w / 256;
    x.fillStyle = C.acc;
    for (let i = 0; i < 256; i++) { const v = Math.log1p(h[i]) / mx * (H - 4); if (v > 0) x.fillRect(PL + i * bw, H - 1 - v, Math.max(1, bw - 0.3), v); }
    x.fillStyle = C.line; x.fillRect(PL, H - 1, w, 1);
  }
}
if (!customElements.get('color-range-demo')) customElements.define('color-range-demo', ColorRangeDemo);
