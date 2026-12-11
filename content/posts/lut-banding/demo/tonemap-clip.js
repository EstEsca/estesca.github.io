// <tonemap-clip-demo> — 빛 색 · 밝기 배수를 골라 그냥 자르기와 톤매핑의 채널별 화면 값을 비교.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 모형: 톤 커브는 ACES 근사식(Narkowicz)을 R · G · B 에 따로 건 것. 엔진의 AP1 변환 · 채도 보정은 뺌.
// 배치: 위 왼쪽 = 입력(빛 색), 위 오른쪽 = 지금 밝기의 결과, 아래 = 띠 둘과 그래프가 같은 가로축(밝기 배수 log).
//       아래 판을 끌면 밝기가 바뀜(따로 슬라이더 없음).

const TXT = {
  ko: {
    in: '빛 색', now: '지금', rgb: 'RGB 비율',
    p_orange: '주황', p_green: '초록', p_sky: '하늘색', p_skin: '피부톤',
    clip: '그냥 자르기', tone: '톤매핑', ex: '밝기 ×{v}',
    x_axis: '밝기 배수 (log)',
  },
  en: {
    in: 'Light color', now: 'Now', rgb: 'RGB ratios',
    p_orange: 'Orange', p_green: 'Green', p_sky: 'Sky blue', p_skin: 'Skin',
    clip: 'Clip only', tone: 'Tone mapped', ex: 'Exposure ×{v}',
    x_axis: 'Exposure (log)',
  },
};

// 프리셋 버튼이 고르는 빛 색(장면 선형 R, G, B). 채도를 조금 낮춘 기본값
const PRESETS = { p_orange: [1, 0.45, 0.18], p_green: [0.35, 0.85, 0.4], p_sky: [0.25, 0.5, 1], p_skin: [0.9, 0.6, 0.45] };
const E0 = -2, E1 = 2;   // 가로축: 밝기 배수 10^-2 ~ 10^2

// ---------- 모형 ----------
const aces = x => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
const srgb = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
const lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
const outClip = c => c.map(v => Math.round(srgb(Math.min(v, 1)) * 255));
const outTone = c => c.map(v => Math.round(srgb(aces(v)) * 255));
const hexToRatio = h => { const b = [1, 3, 5].map(i => lin(parseInt(h.substr(i, 2), 16) / 255)); const m = Math.max(...b, 1e-6); return b.map(v => +(v / m).toFixed(2)); };
const ratioToHex = b => '#' + b.map(v => Math.round(srgb(v) * 255).toString(16).padStart(2, '0')).join('');
const CH = ['#c0605d', '#4d8a5b', '#4f7fc0'];
const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#7f1d1d;--field:#f3f4f6;--card:#f3f4f6;font:14px/1.5 var(--btd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#c9776f;--field:#1f232b;--card:rgba(255,255,255,.04)}
*{box-sizing:border-box;min-width:0}
button{font:12px/1 inherit;cursor:pointer}
.head{display:flex;justify-content:space-between;align-items:center;margin:0 0 6px}
.cap{font-size:12px;color:var(--mut);letter-spacing:.02em}
.lang{display:flex;gap:4px}
.lang button,.chips button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 9px;height:26px}
.lang button[aria-pressed=true],.chips button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.top{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;margin:0 0 16px}
.in{display:flex;flex-direction:column;gap:10px}
.pick{display:flex;gap:10px;align-items:center}
.pick input[type=color]{width:56px;height:40px;padding:0;border:1px solid var(--line);border-radius:6px;background:none;cursor:pointer}
.chips{display:flex;flex-wrap:wrap;gap:6px}
details{font-size:12px;color:var(--mut)}
summary{cursor:pointer;width:max-content}
.rgb{display:grid;grid-template-columns:auto minmax(0,1fr) 36px;gap:4px 10px;align-items:center;margin:8px 0 0}
.rgb input{width:100%;accent-color:var(--acc)}
.rgb output{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink)}
.sw{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.sw figure{margin:0}
.sw i{display:block;height:72px;border-radius:8px;border:1px solid var(--line)}
.sw figcaption{font-size:12px;color:var(--mut);margin:6px 0 0;display:flex;flex-direction:column;gap:2px}
.sw code{font:11px ui-monospace,monospace;color:var(--ink)}
.exv{font-variant-numeric:tabular-nums;color:var(--ink);font-size:13px}
.axis{background:var(--card);border-radius:8px;padding:10px 10px 4px}
.leg{display:flex;flex-wrap:wrap;gap:4px 14px;justify-content:flex-end;margin:0 0 4px;font-size:12px;color:var(--mut)}
.leg label{display:inline-flex;gap:5px;align-items:center;cursor:pointer}
.leg input{margin:0;accent-color:var(--acc)}
.leg i{display:inline-block;width:18px;border-top:2px solid var(--mut)}
.leg .sep{width:1px;align-self:stretch;background:var(--line)}
.plot{position:relative;width:100%;height:330px;touch-action:none;cursor:ew-resize}
.plot canvas{position:absolute;inset:0;width:100%;height:100%}
@container (max-width:520px){.top{grid-template-columns:1fr;gap:14px}.plot{height:300px}}
`;

const HTML = `
<div class="top">
  <div class="in">
    <div class="head"><span class="cap" data-t="in"></span></div>
    <div class="pick"><input id="pick" type="color"><div class="chips">
      <button type="button" data-p="p_orange" data-t="p_orange"></button><button type="button" data-p="p_green" data-t="p_green"></button><button type="button" data-p="p_sky" data-t="p_sky"></button><button type="button" data-p="p_skin" data-t="p_skin"></button>
    </div></div>
    <details><summary data-t="rgb"></summary><div class="rgb">
      <label for="cr">R</label><input id="cr" type="range" min="0" max="1" step="0.01"><output id="crO"></output>
      <label for="cg">G</label><input id="cg" type="range" min="0" max="1" step="0.01"><output id="cgO"></output>
      <label for="cb">B</label><input id="cb" type="range" min="0" max="1" step="0.01"><output id="cbO"></output>
    </div></details>
  </div>
  <div>
    <div class="head"><span class="cap"><span data-t="now"></span> · <span class="exv" id="exO"></span></span>
      <div class="lang"><button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div></div>
    <div class="sw">
      <figure><i data-sw="clip"></i><figcaption><span data-t="clip"></span><code data-v="clip"></code></figcaption></figure>
      <figure><i data-sw="tone"></i><figcaption><span data-t="tone"></span><code data-v="tone"></code></figcaption></figure>
    </div>
  </div>
</div>
<div class="axis">
  <div class="leg"><label><input type="checkbox" data-tg="clip"><i></i><span data-t="clip"></span></label><label><input type="checkbox" data-tg="tone"><i style="border-top-style:dashed"></i><span data-t="tone"></span></label><span class="sep"></span><label><input type="checkbox" data-tg="r"><span style="color:#c0605d">R</span></label><label><input type="checkbox" data-tg="g"><span style="color:#4d8a5b">G</span></label><label><input type="checkbox" data-tg="b"><span style="color:#4f7fc0">B</span></label></div>
  <div class="plot"><canvas data-c="plot"></canvas></div>
</div>`;

class TonemapClipDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('btd-lang') || lang; } catch (e) {}
    this.s = { lang, c: PRESETS.p_green.slice(), ex: 0.6, show: { clip: true, tone: true, r: true, g: true, b: true } };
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
      this.toggleAttribute('dark', th ? th === 'dark' : document.body.classList.contains('dark') || (!document.getElementById('theme-toggle') && mq.matches));
      this.drawPlot();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  bind() {
    ['cr', 'cg', 'cb'].forEach((id, k) => this.$('#' + id).addEventListener('input', e => { this.s.c[k] = +e.target.value; this.sync(); }));
    this.$('#pick').addEventListener('input', e => { this.s.c = hexToRatio(e.target.value); this.sync(true); });
    for (const b of this.$$('[data-tg]')) b.addEventListener('change', () => { this.s.show[b.dataset.tg] = b.checked; this.drawPlot(); });
    this.root.addEventListener('click', e => {
      const p = e.target.closest('[data-p]'); if (p) { this.s.c = PRESETS[p.dataset.p].slice(); this.sync(); return; }
      const l = e.target.closest('[data-lang]'); if (!l) return;
      this.s.lang = l.dataset.lang;
      try { localStorage.setItem('btd-lang', this.s.lang); } catch (err) {}
      this.sync();
    });
    // 아래 판을 끌면 밝기 배수가 바뀜
    const plot = this.$('.plot');
    const set = e => {
      const r = plot.getBoundingClientRect(), g = this.geo; if (!g) return;
      const u = Math.min(1, Math.max(0, (e.clientX - r.left - g.L) / (r.width - g.L - g.R)));
      this.s.ex = E0 + u * (E1 - E0); this.syncPoint(); this.drawPlot();
    };
    plot.addEventListener('pointerdown', e => { plot.setPointerCapture(e.pointerId); set(e); });
    plot.addEventListener('pointermove', e => { if (plot.hasPointerCapture(e.pointerId)) set(e); });
  }

  sync(fromPick) {
    const { c, lang, show } = this.s, T = TXT[lang];
    ['cr', 'cg', 'cb'].forEach((id, k) => { this.$('#' + id).value = c[k]; this.$('#' + id + 'O').textContent = c[k].toFixed(2); });
    if (!fromPick) this.$('#pick').value = ratioToHex(c);
    for (const el of this.$$('[data-t]')) el.textContent = T[el.dataset.t];
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
    for (const b of this.$$('[data-tg]')) b.checked = show[b.dataset.tg];
    const hex = ratioToHex(c);
    for (const b of this.$$('[data-p]')) b.setAttribute('aria-pressed', ratioToHex(PRESETS[b.dataset.p]) === hex);
    this.syncPoint();
    this.drawPlot();
  }

  syncPoint() {
    const I = Math.pow(10, this.s.ex), sc = this.s.c.map(v => v * I);
    this.$('#exO').textContent = fill(TXT[this.s.lang].ex, { v: I < 10 ? I.toFixed(2) : I.toFixed(1) });
    for (const [key, f] of [['clip', outClip], ['tone', outTone]]) {
      const o = f(sc);
      this.$(`[data-sw=${key}]`).style.background = `rgb(${o})`;
      this.$(`[data-v=${key}]`).textContent = `${o[0]} · ${o[1]} · ${o[2]}`;
    }
  }

  chOn(ch) { return this.s.show['rgb'[ch]]; }

  colors() { const cs = getComputedStyle(this); const v = k => cs.getPropertyValue(k).trim(); return { ink: v('--ink'), mut: v('--mut'), line: v('--line'), acc: v('--acc') }; }

  // 띠 둘과 그래프를 한 캔버스에 같은 가로축으로 그림
  drawPlot() {
    const cv = this.$('[data-c=plot]'); if (!cv || !this.s) return;
    const C = this.colors(), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr;
    const k = cv.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
    const T0 = this.s.lang === 'ko' ? TXT.ko : TXT.en, font = getComputedStyle(this).fontFamily;
    const L = 34, R = 10, SH = 26, SG = 6, PT = SH * 2 + SG + 18, B = 36;
    this.geo = { L, R };
    const X = e => L + (e - E0) / (E1 - E0) * (W - L - R), Y = v => H - B - v / 255 * (H - PT - B);
    const sc = this.s.c, I = this.s.ex;

    // 띠 둘
    [['clip', outClip, 0], ['tone', outTone, SH + SG]].forEach(([key, f, y0]) => {
      const w = Math.round((W - L - R) * dpr), im = k.createImageData(w, 1);
      for (let x = 0; x < w; x++) { const o = f(sc.map(v => v * Math.pow(10, E0 + (E1 - E0) * x / (w - 1)))); im.data.set([o[0], o[1], o[2], 255], x * 4); }
      const tmp = new OffscreenCanvas(w, 1); tmp.getContext('2d').putImageData(im, 0, 0);
      k.imageSmoothingEnabled = true; k.drawImage(tmp, L, y0, W - L - R, SH);
      k.font = `11px ${font}`; k.textBaseline = 'middle'; k.textAlign = 'left';
      const label = T0[key], tw = k.measureText(label).width;
      k.fillStyle = 'rgba(0,0,0,.55)'; k.beginPath(); k.roundRect(L + 6, y0 + 5, tw + 10, SH - 10, 3); k.fill();
      k.fillStyle = '#fff'; k.fillText(label, L + 11, y0 + SH / 2);
    });

    // 그래프 눈금
    k.font = `11px ${font}`; k.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = Math.round(Y(255 * i / 4)) + .5; k.strokeStyle = C.line; k.beginPath(); k.moveTo(L, y); k.lineTo(W - R, y); k.stroke();
      k.fillStyle = C.mut; k.textAlign = 'right'; k.textBaseline = 'middle'; k.fillText(Math.round(255 * i / 4), L - 6, y);
    }
    k.textAlign = 'center'; k.textBaseline = 'alphabetic';
    for (let e = E0; e <= E1; e++) k.fillText(String(Math.pow(10, e)), X(e), H - 20);
    k.fillText(T0.x_axis, L + (W - L - R) / 2, H - 3);

    const curve = (f, dash) => {
      for (let ch = 0; ch < 3; ch++) {
        if (!this.chOn(ch)) continue;
        k.strokeStyle = CH[ch]; k.lineWidth = 2; k.lineJoin = 'round'; k.setLineDash(dash); k.beginPath();
        for (let i = 0; i <= 300; i++) { const e = E0 + (E1 - E0) * i / 300, o = f(sc.map(v => v * Math.pow(10, e))); i ? k.lineTo(X(e), Y(o[ch])) : k.moveTo(X(e), Y(o[ch])); }
        k.stroke();
      }
      k.setLineDash([]);
    };
    if (this.s.show.clip) curve(outClip, []);
    if (this.s.show.tone) curve(outTone, [4, 3]);

    // 지금 밝기: 띠 위부터 그래프 바닥까지 한 줄
    const x = Math.round(X(I)) + .5;
    k.strokeStyle = C.ink; k.lineWidth = 1.5; k.beginPath(); k.moveTo(x, 0); k.lineTo(x, H - B); k.stroke();
    k.fillStyle = C.ink; k.beginPath(); k.moveTo(x - 5, 0); k.lineTo(x + 5, 0); k.lineTo(x, 6); k.fill();
    const bg = getComputedStyle(this.$('.axis')).backgroundColor;
    const dot = (f, square) => {
      f(sc.map(v => v * Math.pow(10, I))).forEach((v, ch) => {
        if (!this.chOn(ch)) return;
        k.fillStyle = CH[ch]; k.strokeStyle = this.hasAttribute('dark') ? '#1c1d1f' : '#fff'; k.lineWidth = 2; k.beginPath();
        if (square) k.rect(x - 5, Y(v) - 5, 10, 10); else k.arc(x, Y(v), 5, 0, 7);
        k.fill(); k.stroke();
      });
    };
    if (this.s.show.clip) dot(outClip, true);
    if (this.s.show.tone) dot(outTone, false);
  }
}
if (!customElements.get('tonemap-clip-demo')) customElements.define('tonemap-clip-demo', TonemapClipDemo);
