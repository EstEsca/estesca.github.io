// <ring-guide-demo> — 디더링 고리 확대. LUT 256 렌더의 하이패스 맵을 확대하고 끌어 옮기며, 알갱이가 약한 곳을 따라 그은 선의 투명도를 바꿔 봄.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-ring-guide.html)에서 같은 파일을 씀. 이 파일 옆 두 파일을 불러옴:
//   ring-guide.png  — 하이패스 맵(원본 − 가우스 블러 σ 4, 휘도)을 128 + 값 × 40 으로 저장한 회색 그림. 광원 위쪽 960 × 395 px.
//   ring-guide.json — 선 좌표 [x0, y0, x1, y1, …] 목록(그림 픽셀 단위). 8 비트로 저장하기 전 값(EXR)의 초록 채널이 정수가 되는 등고선. 선 간격이 4 px 보다 좁은 안쪽은 뺌.
// 조작: 끌기 = 이동, 두 손가락 = 확대, Ctrl + 휠 = 확대(휠만 굴리면 글이 넘어가게 둠).
const [SRC_IMG, SRC_LINES] = ['ring-guide.png', 'ring-guide.json'].map(f => new URL(f, import.meta.url).href);
const IW = 960, IH = 395, HOME = [480, 165], LINE = '#F59E0B';

const TXT = {
  ko: {
    preset: '프리셋', g_view: '표시', p_guide: '확대 + 선', p_plain: '확대', p_all: '전체',
    zoom: '확대 배율', op: '선 불투명도(%)',
    h1: 'B(LUT 256)의 하이패스 맵',
    note: ['선 = 저장하기 전 코드값이 정수인 곳', '선 간격이 4 px 보다 좁은 안쪽에는 긋지 않음', '그림 값 = 128 + 하이패스 × 40'],
    res: '하이패스', code: '코드', err: '그림을 불러오지 못함',
  },
  en: {
    preset: 'Presets', g_view: 'Display', p_guide: 'Zoom + lines', p_plain: 'Zoom', p_all: 'Full view',
    zoom: 'Zoom', op: 'Line opacity (%)',
    h1: 'High-pass map of B (LUT 256)',
    note: ['Lines = integer code values before saving', 'No lines near the center, where they are under 4 px apart', 'Drawn as 128 + high-pass × 40'],
    res: 'High-pass', code: 'code', err: 'Failed to load the image',
  },
};

const PRESETS = { p_guide: { zoom: 5, op: 50 }, p_plain: { zoom: 5, op: 0 }, p_all: { zoom: 1, op: 0 } };
const ROWS = ['zoom', 'op'];
const RANGE = { zoom: [1, 12, 0.1], op: [0, 100, 5] };
const FMT = { zoom: v => `×${v.toFixed(1)}`, op: v => v.toFixed(0) };
const PANELS = ['ring'];
const GROUPS = [{ k: 'g_view', col: 'c3', rows: ['zoom', 'op'] }];
const DEPS = [['g_view']];

// ---------- 공통: 예제 틀 (compare-maps 의 다른 예제와 같은 코드) ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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
}

customElements.define('ring-guide-demo', class extends MapDemo {
  bind() {
    const st = document.createElement('style');
    st.textContent = `.grid{grid-template-columns:1fr}.st canvas.ring{width:100%;height:auto;aspect-ratio:${IW}/${IH};border-radius:4px;cursor:grab}.st canvas.ring.drag{cursor:grabbing}`;
    this.root.append(st);
    this.at = [...HOME];
    const c = this.$('canvas'), pts = new Map();
    for (const p of this.$$('[data-p]')) p.addEventListener('click', () => { this.at = [...HOME]; });
    const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    // 화면의 (u, w) 아래 있는 그림 위치를 그대로 둔 채 배율을 바꿈
    const zoomAt = (z, [u, w]) => {
      const v = this.s.v, z0 = v.zoom; z = clamp(Math.round(z * 10) / 10, ...RANGE.zoom);
      this.at[0] += (u - .5) * IW * (1 / z0 - 1 / z); this.at[1] += (w - .5) * IH * (1 / z0 - 1 / z);
      v.zoom = z; this.s.p = null; this.sync(false);
    };
    c.addEventListener('pointerdown', e => {
      if (e.button) return;
      c.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); c.classList.add('drag'); this.drag = true;
    });
    c.addEventListener('pointermove', e => {
      const a = pts.get(e.pointerId); if (!a) return;
      const b = pos(e), z = this.s.v.zoom, other = [...pts].find(([id]) => id !== e.pointerId)?.[1];
      pts.set(e.pointerId, b);
      if (other) {
        const len = p => Math.hypot((p[0] - other[0]) * IW, (p[1] - other[1]) * IH), l0 = len(a);
        this.pinch ??= z; this.pinch = clamp(this.pinch * (l0 ? len(b) / l0 : 1), RANGE.zoom[0], RANGE.zoom[1]);   // 배율을 0.1 로 끊기 전 값을 쌓음
        zoomAt(this.pinch, [(b[0] + other[0]) / 2, (b[1] + other[1]) / 2]);
      } else { this.at[0] -= (b[0] - a[0]) * IW / z; this.at[1] -= (b[1] - a[1]) * IH / z; this.draw(); }
    });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => { pts.delete(e.pointerId); this.pinch = null; this.drag = pts.size > 0; c.classList.toggle('drag', this.drag); });
    c.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(this.s.v.zoom * Math.exp(-clamp(e.deltaY, -50, 50) * .006), pos(e)); }, { passive: false });
    const im = new Image(); im.src = SRC_IMG;
    Promise.all([im.decode(), fetch(SRC_LINES).then(r => { if (!r.ok) throw Error(r.status); return r.json(); })]).then(([, lines]) => {
      const o = document.createElement('canvas'); o.width = IW; o.height = IH;
      const k = o.getContext('2d', { willReadFrequently: true }); k.drawImage(im, 0, 0);
      const path = new Path2D();
      for (const l of lines) for (let i = 0; i < l.length; i += 2) i ? path.lineTo(l[i], l[i + 1]) : path.moveTo(l[i], l[i + 1]);
      this.src = { o, path, px: k.getImageData(0, 0, IW, IH).data }; this.sync(true);
    }).catch(() => { this.fail = true; this.draw(); });
  }

  compute() { return this.src; }

  draw() {
    const c = this.$('canvas'), dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W) return;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const k = c.getContext('2d'), { zoom, op } = this.s.v;
    if (!this.r) { if (this.fail) { k.scale(dpr, dpr); k.font = `13px ${getComputedStyle(this).fontFamily}`; k.fillStyle = this.colors().mut; k.fillText(TXT[this.s.lang].err, 12, 24); } return; }
    const hw = IW / zoom / 2, hh = IH / zoom / 2, at = this.at;
    at[0] = clamp(at[0], hw, IW - hw); at[1] = clamp(at[1], hh, IH - hh);
    c.style.touchAction = zoom > 1 ? 'none' : 'pan-y';   // 전체 보기에서는 손가락으로 글을 넘길 수 있게 둠
    const s = c.width / IW * zoom;
    k.setTransform(s, 0, 0, s, -(at[0] - hw) * s, -(at[1] - hh) * s);
    k.imageSmoothingEnabled = s < 2; k.imageSmoothingQuality = 'high';
    k.drawImage(this.r.o, 0, 0);
    if (op) { k.globalAlpha = op / 100; k.strokeStyle = LINE; k.lineWidth = 2 * dpr / s; k.lineJoin = 'round'; k.stroke(this.r.path); }
  }

  tip(id, u, w) {
    if (this.drag) return null;
    const z = this.s.v.zoom, x = clamp(Math.floor(this.at[0] + (u - .5) * IW / z), 0, IW - 1), y = clamp(Math.floor(this.at[1] + (w - .5) * IH / z), 0, IH - 1), v = (this.r.px[(y * IW + x) * 4] - 128) / 40, T = TXT[this.s.lang];
    return `${T.res} ${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} ${T.code}`;
  }
});
