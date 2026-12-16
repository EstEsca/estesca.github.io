// <vsm-footprint-demo> — 카메라 픽셀 하나가 로컬 조명 VSM 의 어느 mip 을 요청하는지, 촬영 → 조명 맵 → mip 세 단계로 계산.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview-vsm-footprint.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 식: UE 5.7 VirtualShadowMapProjectionCommon.ush VirtualShadowMapCalcPixelFootprintLocal,
//     VirtualShadowMapDefinitions.h GetMipLevelLocal(편향 0 으로 단순화). 자료 메모는 ../vsm-footprint.md.
// 배치: 입력 → 1 카메라 촬영(위에서 본 그림) → 2 조명 맵(조명 단면 그림) → 3 mip 고르기(mip 사다리).
//       그림은 모양만 각도로 정하고 크기는 고정. 거리 값은 글자로만 바뀜.

const TXT = {
  ko: {
    in: '입력',
    w: '가로 픽셀 수', fov: '카메라 FOV', cd: '카메라에서 거리', ha: '조명 반각', ld: '조명에서 거리',
    p_base: '기준', p_close: '클로즈업', p_half: '해상도 절반', p_wide: '콘 넓게', p_far: '조명 멀리',
    h1: '1. 카메라가 찍는 폭', h2: '2. 그림자 맵에서 차지하는 비율', h3: '3. 픽셀 하나 ≈ 텍셀 하나인 mip 고르기',
    f1: '화면 폭을 가로 픽셀 수로 나누면 픽셀 하나의 폭.',
    f2: '같은 거리에서 그림자 맵이 덮는 폭과 견줌.',
    f3: 'mip 이 하나 오를 때마다 텍셀이 2 배로 커져, 픽셀 하나에 드는 텍셀 수가 절반이 됨.',
    scr: '화면 폭', pix: '픽셀', mapw: '그림자 맵 폭', exag: '격자 {g} 칸 = 실제 {n} 픽셀을 160 배로 줄여 그림', grid: '화면 격자',
    v1: '화면 폭 {a} cm ÷ {n} = 픽셀 폭 {p} cm',
    v2: '비율 = {p} cm ÷ {b} cm = {q}  →  텍셀 = {q} × 16384(mip 0) ≈ {t} 개',
    v2b: '그림자를 받는 픽셀 하나가 mip 0 텍셀 약 {t} 개를 덮음.',
    v3: 'mip {m} 에서 픽셀 하나 ≈ 텍셀 {d} 개 → 이 mip 을 씀',
    v3b: '텍셀이 픽셀보다 촘촘하면 화면에 안 보이는 데 메모리만 씀.',
    fine: '← 촘촘함', coarse: '거침 →', per: '텍셀 {d}',
    note: '조명 거리는 조명 앞방향 축으로 잰 값. 엔진 식 · 편향 · 표면 기울기는 넣지 않은 단순화임.',
  },
  en: {
    in: 'Inputs',
    w: 'Width in pixels', fov: 'Camera FOV', cd: 'Distance from camera', ha: 'Light half angle', ld: 'Distance from light',
    p_base: 'Base', p_close: 'Close-up', p_half: 'Half res', p_wide: 'Wider cone', p_far: 'Light farther',
    h1: '1. Width the camera sees', h2: '2. Share of the shadow map', h3: '3. Pick the mip where pixel ≈ texel',
    f1: 'Screen width divided by the pixel count is one pixel.',
    f2: 'Compare with the width the shadow map covers at that distance.',
    f3: 'Each mip up doubles the texel size, so a pixel holds half as many texels.',
    scr: 'screen width', pix: 'pixel', mapw: 'shadow map width', exag: 'Grid {g} cells = {n} pixels shrunk 160×', grid: 'screen grid',
    v1: 'Screen {a} cm ÷ {n} = pixel {p} cm',
    v2: 'ratio = {p} cm ÷ {b} cm = {q}  →  texels = {q} × 16384 (mip 0) ≈ {t}',
    v2b: 'One shadowed pixel covers about {t} mip-0 texels.',
    v3: 'At mip {m} one pixel ≈ {d} texels → use this mip',
    v3b: 'Texels finer than pixels cost memory without showing on screen.',
    fine: '← finer', coarse: 'coarser →', per: '{d} tx',
    note: 'Light distance is along the light axis. Engine formula, biases and surface slope are simplified away.',
  },
};

// 프리셋이 고르는 값. 기준 = 가로 1920 · FOV 90° · 카메라에서 500 cm · 반각 45° · 조명에서 400 cm
const BASE = { w: 1920, fov: 90, cd: 500, ha: 45, ld: 400 };
const PRESETS = { p_base: {}, p_close: { cd: 100 }, p_half: { w: 960 }, p_wide: { ha: 70 }, p_far: { ld: 800 } };
// 슬라이더 범위: [최소, 최대, 간격, 단위]
const RANGE = { w: [480, 3840, 16, 'px'], fov: [20, 120, 1, '°'], cd: [20, 3000, 10, 'cm'], ha: [10, 80, 1, '°'], ld: [20, 3000, 10, 'cm'] };
const ROWS = ['w', 'fov', 'cd', 'ha', 'ld'];
const VMAX = 16384, MIPS = 8;

// ---------- 모형(엔진 식, 편향 0) ----------
const rad = d => d * Math.PI / 180;
function calc(v) {
  const scr = 2 * v.cd * Math.tan(rad(v.fov / 2));   // 화면 폭 (cm)
  const pix = scr / v.w;                               // 픽셀 폭 = 2 × RadiusWorld
  const map = 2 * v.ld * Math.tan(rad(v.ha));          // 맵 전체 폭 (cm)
  const tex = pix / map * VMAX;                         // 픽셀 지름의 텍셀 수 = RadiusClip × 16384
  const fp = tex * 2;                                   // Footprint = RadiusClip × 2 × 16384
  const l2 = Math.log2(fp), mip = Math.min(MIPS - 1, Math.max(0, Math.floor(l2)));
  return { scr, pix, map, tex, fp, l2, mip, res: VMAX >> mip, dia: tex / 2 ** mip };
}
const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);
const n = (x, d = 1) => x >= 100 ? Math.round(x).toString() : x.toFixed(d);

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#2563EB;--card:#f3f4f6;font:14px/1.5 var(--btd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#60A5FA;--card:rgba(255,255,255,.04)}
*{box-sizing:border-box;min-width:0}
button{font:12px/1 inherit;cursor:pointer}
.head{display:flex;justify-content:space-between;align-items:center;margin:0 0 8px}
.cap{font-size:12px;color:var(--mut);letter-spacing:.02em}
.lang{display:flex;gap:4px}
.lang button,.chips button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 9px;height:28px}
.lang button[aria-pressed=true],.chips button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.in{display:grid;grid-template-columns:auto minmax(0,1fr) 72px;gap:6px 12px;align-items:center;margin:0 0 20px}
.in label{font-size:13px;color:var(--mut)}
.in input{width:100%;accent-color:var(--acc)}
.in output{text-align:right;font-variant-numeric:tabular-nums}
.st{background:var(--card);border-radius:8px;padding:12px 12px 10px;margin:0 0 12px}
.st h3{font-size:14px;margin:0 0 2px}
.st p{font-size:12px;color:var(--mut);margin:0 0 8px}
.st canvas{display:block;width:100%;height:190px}
.st canvas[data-c=c1]{height:300px}
.st canvas[data-c=c3]{height:140px}
.st .v{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;margin:6px 0 0}
.st .v b{color:var(--acc)}
.st .v2{font-size:12px;color:var(--mut);font-variant-numeric:tabular-nums}
.note{font-size:12px;color:var(--mut);margin:12px 0 0}
@container (max-width:560px){.in{grid-template-columns:1fr 64px}.in label{grid-column:1/-1;margin:6px 0 -4px}}
`;

const HTML = `
<div class="head"><span class="cap" data-t="in"></span>
  <div class="lang"><button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div></div>
<div class="chips">${Object.keys(PRESETS).map(k => `<button type="button" data-p="${k}" data-t="${k}"></button>`).join('')}</div>
<div class="in">${ROWS.map(k => `<label for="${k}" data-t="${k}"></label><input id="${k}" type="range" min="${RANGE[k][0]}" max="${RANGE[k][1]}" step="${RANGE[k][2]}"><output id="${k}O"></output>`).join('')}</div>
${[1, 2, 3].map(i => `<section class="st"><h3 data-t="h${i}"></h3><p data-t="f${i}"></p><canvas data-c="c${i}"></canvas><div class="v" data-v="v${i}"></div>${i > 1 ? `<div class="v2" data-v="v${i}b"></div>` : ''}</section>`).join('')}
<p class="note" data-t="note"></p>`;

class VsmFootprintDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('btd-lang') || lang; } catch (e) {}
    this.s = { lang, v: { ...BASE } };
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.bind();
    this.watchTheme();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.$('.st'));
    this.sync();
  }

  disconnectedCallback() { this.ro?.disconnect(); this.themeMO?.disconnect(); }

  watchTheme() {
    const de = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const th = de.dataset.theme;
      this.toggleAttribute('dark', th ? th === 'dark' : document.body.classList.contains('dark') || (!document.getElementById('theme-toggle') && mq.matches));
      this.draw();
    };
    this.themeMO = new MutationObserver(apply);
    this.themeMO.observe(de, { attributes: true, attributeFilter: ['data-theme'] });
    this.themeMO.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener('change', apply);
    apply();
  }

  bind() {
    for (const k of ROWS) this.$('#' + k).addEventListener('input', e => { this.s.v[k] = +e.target.value; this.sync(); });
    this.root.addEventListener('click', e => {
      const p = e.target.closest('[data-p]'); if (p) { this.s.v = { ...BASE, ...PRESETS[p.dataset.p] }; this.sync(); return; }
      const l = e.target.closest('[data-lang]'); if (!l) return;
      this.s.lang = l.dataset.lang;
      try { localStorage.setItem('btd-lang', this.s.lang); } catch (err) {}
      this.sync();
    });
  }

  sync() {
    const { v, lang } = this.s, T = TXT[lang], r = calc(v);
    for (const el of this.$$('[data-t]')) el.textContent = T[el.dataset.t];
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
    for (const b of this.$$('[data-p]')) { const want = { ...BASE, ...PRESETS[b.dataset.p] }; b.setAttribute('aria-pressed', ROWS.every(k => want[k] === v[k])); }
    for (const k of ROWS) { this.$('#' + k).value = v[k]; this.$('#' + k + 'O').textContent = v[k] + ' ' + RANGE[k][3]; }
    const set = (k, s) => { this.$(`[data-v=${k}]`).textContent = s; };
    set('v1', fill(T.v1, { a: n(r.scr), n: v.w, p: r.pix.toFixed(3) }));
    set('v2', fill(T.v2, { p: r.pix.toFixed(3), b: n(r.map), q: (r.pix / r.map).toFixed(5), t: r.tex.toFixed(1) }));
    set('v2b', fill(T.v2b, { t: Math.round(r.tex) }));
    this.$('[data-v=v3]').innerHTML = fill(T.v3, { m: `<b>${r.mip}</b>`, d: r.dia.toFixed(2) });
    set('v3b', T.v3b);
    this.r = r;
    this.draw();
  }

  colors() { const cs = getComputedStyle(this); const g = k => cs.getPropertyValue(k).trim(); return { ink: g('--ink'), mut: g('--mut'), line: g('--line'), acc: g('--acc') }; }

  canvas(name) {
    const cv = this.$(`[data-c=${name}]`), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return null;
    cv.width = W * dpr; cv.height = H * dpr;
    const k = cv.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
    k.font = `11px ${getComputedStyle(this).fontFamily}`;
    return { k, W, H };
  }

  draw() { if (!this.r) return; this.drawCam(); this.drawLight(); this.drawLadder(); }

  // 꼭짓점에서 반각 a 로 벌어진 부채꼴. 꼭짓점 (x0, y0), 축 방향 (dx, dy), 단면까지 길이 D. 단면 양 끝을 돌려줌
  fan(k, C, x0, y0, dx, dy, D, a, label) {
    const h = D * Math.tan(a), px = -dy, py = dx;
    const ex = x0 + dx * D, ey = y0 + dy * D, e1 = [ex + px * h, ey + py * h], e2 = [ex - px * h, ey - py * h];
    k.strokeStyle = C.mut; k.lineWidth = 1;
    k.beginPath(); k.moveTo(...e1); k.lineTo(x0, y0); k.lineTo(...e2); k.stroke();
    k.setLineDash([3, 3]); k.beginPath(); k.moveTo(x0, y0); k.lineTo(ex, ey); k.stroke(); k.setLineDash([]);
    k.strokeStyle = C.acc; k.lineWidth = 2; k.beginPath(); k.moveTo(...e1); k.lineTo(...e2); k.stroke();
    k.fillStyle = C.mut; k.textAlign = 'left'; k.textBaseline = 'middle';
    k.fillText(label, x0 + dx * D * 0.4 + 6, y0 + dy * D * 0.5 + (dy ? 0 : 12));
    return { e1, e2, ex, ey, h };
  }

  // 1. 카메라: 위에서 본 그림. 카메라는 왼쪽, 거리 d 의 단면이 화면 폭
  drawCam() {
    const c = this.canvas('c1'); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], v = this.s.v, r = this.r;
    const a = rad(v.fov / 2), x0 = 28, y0 = H / 2, D = Math.min(W - x0 - 170, (H / 2 - 16) / Math.tan(a));
    const f = this.fan(k, C, x0, y0, 1, 0, D, a, '');
    k.fillStyle = C.mut; k.textAlign = 'center'; k.textBaseline = 'top'; k.fillText(`d = ${v.cd} cm`, x0 + D * 0.6, y0 + D * 0.6 * Math.tan(a) + 6);
    k.fillStyle = C.ink; k.fillRect(x0 - 14, y0 - 7, 14, 14);
    // 화면 폭 표시와 픽셀 하나(키워 그림)
    k.fillStyle = C.acc; k.textAlign = 'left';
    k.fillText(`${T.scr} ${n(r.scr)} cm`, f.ex + 10, y0 - f.h + 8);
    // 과장: 화면 격자 칸 수 = 가로 픽셀 ÷ 160. 격자의 칸 경계를 지난 선이 뒤 장면(거리 d)까지 벌어짐
    const g = Math.max(2, Math.round(v.w / 160)), gx = x0 + D * 0.4, gh = D * 0.4 * Math.tan(a), mid = Math.floor(g / 2);
    const yAt = (i, h) => y0 + (-1 + 2 * i / g) * h;
    k.globalAlpha = 0.18; k.fillStyle = C.acc; k.beginPath();
    k.moveTo(gx, yAt(mid, gh)); k.lineTo(f.ex, yAt(mid, f.h)); k.lineTo(f.ex, yAt(mid + 1, f.h)); k.lineTo(gx, yAt(mid + 1, gh)); k.fill();
    k.globalAlpha = 1;
    k.strokeStyle = C.line; k.lineWidth = 1;
    for (let i = 0; i <= g; i++) { k.beginPath(); k.moveTo(gx, yAt(i, gh)); k.lineTo(f.ex, yAt(i, f.h)); k.stroke(); }
    k.strokeStyle = C.ink; k.lineWidth = 1.5; k.beginPath(); k.moveTo(gx, yAt(0, gh)); k.lineTo(gx, yAt(g, gh)); k.stroke();
    for (let i = 0; i <= g; i++) { const y = yAt(i, gh); k.beginPath(); k.moveTo(gx - 3, y); k.lineTo(gx + 3, y); k.stroke(); }
    k.fillStyle = C.ink; k.fillRect(gx - 4, yAt(mid, gh), 8, yAt(mid + 1, gh) - yAt(mid, gh));
    k.fillStyle = C.acc; k.fillRect(f.ex - 4, yAt(mid, f.h), 8, yAt(mid + 1, f.h) - yAt(mid, f.h));
    k.fillStyle = C.mut; k.textAlign = 'center'; k.textBaseline = 'bottom'; k.fillText(T.grid, gx, yAt(0, gh) - 4);
    k.textAlign = 'left'; k.textBaseline = 'middle'; k.fillStyle = C.acc;
    k.fillText(`${T.pix} ${r.pix.toFixed(3)} cm`, f.ex + 10, (yAt(mid, f.h) + yAt(mid + 1, f.h)) / 2);
    k.fillStyle = C.mut; k.fillText(fill(T.exag, { g, n: v.w }), f.ex + 10, y0 + f.h - 6);
  }

  // 2. 조명: 위에서 아래로 비추는 단면. 거리 d 의 가로선이 맵 −1 ~ +1
  drawLight() {
    const c = this.canvas('c2'); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], v = this.s.v, r = this.r;
    const a = rad(v.ha), x0 = W / 2, y0 = 12, D = Math.min(H - y0 - 40, (W / 2 - 24) / Math.tan(a));
    const f = this.fan(k, C, x0, y0, 0, 1, D, a, `d = ${v.ld} cm`);
    k.fillStyle = C.ink; k.beginPath(); k.arc(x0, y0, 5, 0, 7); k.fill();
    k.fillStyle = C.acc; k.textAlign = 'center'; k.textBaseline = 'top';
    k.fillText('−1', f.e1[0], f.ey + 6); k.fillText('0', x0, f.ey + 6); k.fillText('+1', f.e2[0], f.ey + 6);
    k.fillStyle = C.mut; k.fillText(`${T.mapw} ${n(r.map)} cm`, x0, f.ey + 22);
    const pw = Math.max(6, r.pix / r.map * 2 * f.h);
    k.fillStyle = C.ink; k.fillRect(x0 - f.h * 0.5 - pw / 2, f.ey - 4, pw, 8);
    k.textAlign = 'center'; k.textBaseline = 'bottom'; k.fillText(`${T.pix} ${r.pix.toFixed(3)} cm`, x0 - f.h * 0.5, f.ey - 7);
  }

  // 3. mip 사다리: mip 마다 픽셀 하나에 드는 텍셀 수. 고른 mip 을 강조
  drawLadder() {
    const c = this.canvas('c3'); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], r = this.r;
    const L = 10, R = 10, cw = (W - L - R) / MIPS, by = 40, bh = 70;
    for (let m = 0; m < MIPS; m++) {
      const x0 = L + m * cw, on = m === r.mip, cx = x0 + cw / 2, d = r.tex / 2 ** m;
      if (on) { k.fillStyle = C.acc; k.globalAlpha = 0.18; k.fillRect(x0, by, cw, bh); k.globalAlpha = 1; }
      k.strokeStyle = on ? C.acc : C.line; k.lineWidth = on ? 2 : 1; k.strokeRect(x0 + .5, by + .5, cw - 1, bh - 1);
      k.textAlign = 'center'; k.textBaseline = 'middle';
      k.fillStyle = on ? C.acc : C.ink; k.fillText('mip ' + m, cx, by + 16);
      k.fillStyle = on ? C.acc : C.mut; k.fillText(fill(T.per, { d: d >= 10 ? d.toFixed(0) : d.toFixed(2) }), cx, by + 38);
      k.fillStyle = C.mut; k.fillText(String(VMAX >> m), cx, by + 56);
    }
    k.textBaseline = 'top'; k.fillStyle = C.mut;
    k.textAlign = 'left'; k.fillText(T.fine, L, by + bh + 10); k.textAlign = 'right'; k.fillText(T.coarse, W - R, by + bh + 10);
    const x = L + (r.mip + 0.5) * cw;
    k.fillStyle = C.acc; k.beginPath(); k.moveTo(x - 6, by - 14); k.lineTo(x + 6, by - 14); k.lineTo(x, by - 4); k.fill();
  }

}
if (!customElements.get('vsm-footprint-demo')) customElements.define('vsm-footprint-demo', VsmFootprintDemo);
