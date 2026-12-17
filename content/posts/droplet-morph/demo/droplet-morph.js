// <droplet-morph-demo> — 물방울 ↔ 물고기 모핑과 헤엄을 2D 옆모습 · 위 모습으로. 점마다 진행도 m 을 색으로, m 곡선 두 개.
// 블로그 글(Hugo 번들)과 단독 미리보기(preview.html)에서 같은 파일을 씀. 외부 그림 · 라이브러리 없음.
// 식 · 기본값의 원본: Blender Geometry Nodes 그래프 DFB_Morph
//   (examples/droplet-fish/blender/scripts/preview_droplet_fish.py 의 build_group · formula, 몸꼴은 build_droplet_fish.py).
// Blender 표본과 값 비교는 ../notes.md «웹 예제 식 확인».
// 좌표: Blender 공간을 cm 로 씀(+X 머리, Y 몸 옆, Z 위). 헤엄의 옆 변위는 −Y(그래프와 같음).

const TXT = {
  ko: {
    morph: 'Morph', spread: 'Spread', freq: '헤엄 빠르기', amp: '꼬리 흔들림', wave: '물결 수',
    o_HEAD: '머리부터', o_TAIL: '꼬리부터', o_MIDDLE: '가운데부터', o_TOGETHER: '동시에',
    play: '재생', pause: '멈춤', loop: 'Morph 왕복', nrm: '노멀', reset: '기본값',
    u_freq: '회/초', u_amp: 'cm', u_wave: '',
    h1: '옆에서 본 모습', f1: ['정점마다 m 이 다름 — 색 = m', '주황 → 파랑 = 물방울 → 물고기'],
    tip: '정점 {n} · s {s} · Order {o} · m {m}',
    h2: '위에서 본 모습', f2: ['물방울인 점은 안 흔들림', '짧은 선 = 노멀'],
    gA: '몸 위치 s 에 따른 m', fA: ['s = 몸 위치(머리 0 → 꼬리 1)', '점선 = Order(바뀌는 차례)'],
    gB: 'Morph 에 따른 m', fB: ['실선 = 가장 이른 점', '점선 = 가장 늦은 점'],
    head: '머리', tail: '꼬리', start: '출발', arrive: '도착',
    p_HEAD: '꼬리', p_TAIL: '머리', p_MIDDLE: '양 끝', p_TOGETHER: '전체',
    v1: '{p} 출발 Morph = {o} ÷ (1 + Spread) = {v}',
    note: ['m = smoothstep(saturate((Morph·(1 + Spread) − Order) ÷ Spread))', '2D 단순화: 등 · 배와 양옆 윤곽만 그림', 'TailPow · HeadRatio 는 기본값 고정'],
  },
  en: {
    morph: 'Morph', spread: 'Spread', freq: 'Swim speed', amp: 'Tail sway', wave: 'Waves',
    o_HEAD: 'Head first', o_TAIL: 'Tail first', o_MIDDLE: 'Middle first', o_TOGETHER: 'All at once',
    play: 'Play', pause: 'Pause', loop: 'Loop Morph', nrm: 'Normals', reset: 'Defaults',
    u_freq: '/s', u_amp: 'cm', u_wave: '',
    h1: 'Side view', f1: ['Each vertex has its own m — color = m', 'Orange → blue = droplet → fish'],
    tip: 'ring {n} · s {s} · Order {o} · m {m}',
    h2: 'Top view', f2: ['Droplet points stay still', 'Short lines = normals'],
    gA: 'm along the body s', fA: ['s = body position (head 0 → tail 1)', 'Dashed = Order (when each point changes)'],
    gB: 'm over Morph', fB: ['Solid = earliest point', 'Dashed = latest point'],
    head: 'head', tail: 'tail', start: 'start', arrive: 'arrive',
    p_HEAD: 'Tail', p_TAIL: 'Head', p_MIDDLE: 'Ends', p_TOGETHER: 'All',
    v1: '{p} starts at Morph = {o} ÷ (1 + Spread) = {v}',
    note: ['m = smoothstep(saturate((Morph·(1 + Spread) − Order) ÷ Spread))', '2D simplification: only back/belly and side outlines', 'TailPow · HeadRatio fixed at defaults'],
  },
};

// 기본값 = DFB_Morph 그래프의 그룹 입력 기본값(gn_dfb_morph.json 과 같음). 고정값은 화면에 안 냄.
const BASE = { Morph: 0, Spread: 0.35, SwimFreq: 1.2, SwimAmp: 8, WaveNum: 0.8, order: 'HEAD' };
const FIXED = { TailPow: 2, HeadRatio: 0.15, BodyLength: 100 };
// 슬라이더: [키, 최소, 최대, 간격, 단위 TXT 이름]. 범위는 그래프 소켓의 최소 · 최대
const ROWS = [['Morph', 0, 1, 0.01, ''], ['Spread', 0.01, 1, 0.01, ''], ['SwimFreq', 0, 5, 0.1, 'u_freq'], ['SwimAmp', 0, 30, 0.5, 'u_amp'], ['WaveNum', 0, 2, 0.05, 'u_wave']];
const LBL = { Morph: 'morph', Spread: 'spread', SwimFreq: 'freq', SwimAmp: 'amp', WaveNum: 'wave' };
// 변형 순서: 몸 좌표 s → Order (preview_droplet_fish.py ORDER_MODES)
const ORDER = { HEAD: s => s, TAIL: s => 1 - s, MIDDLE: s => Math.abs(s - 0.5) * 2, TOGETHER: () => 0.5 };
const LOOP_SEC = 8;   // Morph 왕복 한 번(0 → 1 → 0)의 초

// ---------- 몸꼴 (build_droplet_fish.py 기본 몸꼴, m → cm) ----------
const NS = 64, NT = 32, LEN = 100, FIN_START = 0.76, FORK = 10, DROP_R = 17, DROP_CX = 12;
const PROFILE = [ // s, 반높이 h, 반폭 w, 중심 z (cm)
  [0, 0, 0, 0], [0.02, 4.8, 3.6, 0], [0.08, 10.5, 7, 0], [0.2, 15, 8.8, 0.8], [0.35, 15.5, 8.5, 1],
  [0.5, 12, 6.5, 0.6], [0.63, 6.5, 3.5, 0.2], [0.72, 3.5, 1.6, 0], [0.78, 6, 0.7, 0], [0.88, 14, 0.4, 0], [1, 20, 0, 0]];

function catmull(s) {
  const n = PROFILE.length;
  let i = 0; while (i < n - 1 && PROFILE[i + 1][0] <= s) i++;
  i = Math.max(0, Math.min(n - 2, i));
  const s0 = PROFILE[i][0], s1 = PROFILE[i + 1][0], t = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
  const P = j => PROFILE[Math.max(0, Math.min(n - 1, j))].slice(1);
  const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2), t2 = t * t, t3 = t2 * t;
  const o = p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3));
  return [Math.max(o[0], 0), Math.max(o[1], 0), Math.max(o[2], -100)];
}
const ringS = i => i / NS;
// 링 i(0 = 머리 극점), 둘레 각 th(−π/2 = 배, +π/2 = 등, 0 = +Y 옆)의 물고기 점
function fishPoint(i, th) {
  if (i === 0) return [LEN * 0.5, 0, catmull(0)[2]];
  const s = ringS(i), [h, w, zc] = catmull(s), x0 = LEN * (0.5 - s);
  const fin = Math.max(0, (s - FIN_START) / (1 - FIN_START)), fork = FORK * fin ** 1.5 * Math.sin(th) ** 2;
  return [x0 - fork, w * Math.cos(th), zc + h * Math.sin(th)];
}
// 물방울(구) 점과 노멀. s → 위도 φ = π·s
function dropPoint(i, th) {
  const ph = Math.PI * ringS(i), rho = DROP_R * Math.sin(ph);
  return [DROP_CX + DROP_R * Math.cos(ph), rho * Math.cos(th), rho * Math.sin(th)];
}
function dropNormal(i, th) {
  if (i === 0) return [1, 0, 0];
  if (i === NS) return [-1, 0, 0];
  const ph = Math.PI * ringS(i), nr = Math.sin(ph);
  return [Math.cos(ph), nr * Math.cos(th), nr * Math.sin(th)];
}

// ---------- 그래프 DFB_Morph 와 같은 식(cm) ----------
// s 몸 좌표, order 변형 순서 값, off 물방울 − 물고기 위치, dn 물방울 노멀, fn 물고기 노멀, t 초
function morph(p, s, order, off, dn, fn, t) {
  const x = Math.min(1, Math.max(0, (p.Morph * (1 + p.Spread) - order) / p.Spread)), m = x * x * (3 - 2 * x);
  const P = p.TailPow ?? FIXED.TailPow, H = p.HeadRatio ?? FIXED.HeadRatio, L = p.BodyLength ?? FIXED.BodyLength;
  const ss = Math.max(s, 0.001), ang = 2 * Math.PI * (t * p.SwimFreq - ss * p.WaveNum), sn = Math.sin(ang), cs = Math.cos(ang);
  const A = p.SwimAmp * (ss ** P - H * (1 - ss) ** 3), disp = A * sn;                 // 옆 변위(cm)
  const dA = p.SwimAmp * (P * ss ** (P - 1) + 3 * H * (1 - ss) ** 2);
  const k = (dA * sn - A * 2 * Math.PI * p.WaveNum * cs) / L;                          // 기울기 dy/dx
  const c = 1 / Math.hypot(1, k), sk = k * c;                                          // (c, s) = normalize(1, k)
  const fr = [fn[0] * c - fn[1] * sk, fn[0] * sk + fn[1] * c, fn[2]];                  // Z 축으로 돌린 물고기 노멀
  const im = 1 - m, offset = [off[0] * im, off[1] * im - disp * m, off[2] * im];
  const nb = [dn[0] * im + fr[0] * m, dn[1] * im + fr[1] * m, dn[2] * im + fr[2] * m], nl = Math.hypot(...nb) || 1;
  return { m, disp, k, offset, normal: nb.map(v => v / nl) };
}

// ---------- 2D 윤곽 ----------
// 뷰마다 위 · 아래 윤곽의 둘레 각과 화면에 쓰는 좌표 축(옆 = X · Z, 위 = X · Y)
const VIEWS = { side: { th: [Math.PI / 2, -Math.PI / 2], ax: 2 }, top: { th: [0, Math.PI], ax: 1 } };
function outline(view) {
  const { th, ax } = VIEWS[view];
  return th.map((a, side) => {
    const pts = [];
    for (let i = 0; i <= NS; i++) pts.push({ i, s: ringS(i), f: fishPoint(i, a), d: dropPoint(i, a), dn: dropNormal(i, a) });
    // 물고기 2D 노멀: 쉬는 윤곽의 접선에 수직, 바깥쪽(머리 극점은 +X)
    for (let i = 0; i <= NS; i++) {
      if (i === 0) { pts[i].fn = [1, 0, 0]; continue; }
      const a0 = pts[Math.max(0, i - 1)].f, a1 = pts[Math.min(NS, i + 1)].f, tx = a1[0] - a0[0], ty = a1[ax] - a0[ax];
      let nx = ty, ny = -tx; if (side === 1) { nx = -nx; ny = -ny; }
      const l = Math.hypot(nx, ny) || 1, fn = [nx / l, 0, 0]; fn[ax] = ny / l;
      pts[i].fn = fn;
    }
    return pts;
  });
}
const SHAPE = { side: outline('side'), top: outline('top') };

const fill = (s, o) => s.replace(/\{(\w)\}/g, (_, k) => o[k]);
const f2 = x => x.toFixed(2), f3 = x => x.toFixed(3);
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

const CSS = `
:host{display:block;--ink:#0b0b10;--mut:#5b6170;--line:#e5e7eb;--acc:#2563EB;--drop:#D97706;--card:#f3f4f6;--tagbg:#f3f4f6;font:14px/1.5 var(--btd-font,system-ui,sans-serif);color:var(--ink);container-type:inline-size}
:host([dark]){--ink:#e8ecf7;--mut:#9aa3b8;--line:#2f333c;--acc:#60A5FA;--drop:#F59E0B;--card:rgba(255,255,255,.04);--tagbg:#1f2126}
*{box-sizing:border-box;min-width:0}
button{font:12px/1 inherit;cursor:pointer}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 8px}
.bar .sp{flex:1}
.bar button{border:1px solid var(--line);background:none;color:var(--mut);border-radius:6px;padding:0 8px;height:26px}
.bar button[aria-pressed=true]{color:var(--ink);border-color:var(--mut)}
.bar button[data-act=play]{color:var(--ink);border-color:var(--mut);min-width:48px}
.bar label{font-size:12px;color:var(--mut);display:flex;align-items:center;gap:3px;cursor:pointer}
.bar input{accent-color:var(--acc);margin:0}
.in{display:grid;grid-template-columns:auto minmax(0,1fr) 58px auto minmax(0,1fr) 58px;gap:2px 10px;align-items:center;margin:0 0 10px}
.in label{font-size:12px;color:var(--mut);white-space:nowrap}
.in input{width:100%;accent-color:var(--acc)}
.in output{text-align:right;font-size:12px;font-variant-numeric:tabular-nums}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.st{background:var(--card);border-radius:8px;padding:8px 10px;position:relative}
.tip{position:absolute;pointer-events:none;background:var(--tagbg);border:1px solid var(--line);border-radius:6px;padding:2px 7px;font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap;display:none}
.st h3{font-size:13px;margin:0}
.st ul,.note{font-size:11px;line-height:1.45;color:var(--mut);margin:0 0 4px;padding-left:14px}
.st canvas{display:block;width:100%;aspect-ratio:2}
.v{font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;margin:6px 0 0}
.v b{color:var(--acc)}
.note{margin:6px 0 0}
@container (max-width:560px){.in{grid-template-columns:auto minmax(0,1fr) 58px}.grid{grid-template-columns:1fr}}
`;

const HTML = `
<div class="bar"><button type="button" data-act="play"></button>
  <label><input type="checkbox" data-k="loop"><span data-t="loop"></span></label>
  <label><input type="checkbox" data-k="nrm"><span data-t="nrm"></span></label>
  ${Object.keys(ORDER).map(k => `<button type="button" data-o="${k}" data-t="o_${k}"></button>`).join('')}
  <span class="sp"></span><button type="button" data-act="reset" data-t="reset"></button>
  <button type="button" data-lang="ko">한</button><button type="button" data-lang="en">EN</button></div>
<div class="in">${ROWS.map(([k, lo, hi, st]) => `<label for="${k}" data-t="${LBL[k]}"></label><input id="${k}" type="range" min="${lo}" max="${hi}" step="${st}"><output id="${k}O"></output>`).join('')}</div>
<div class="grid">
  <section class="st"><h3 data-t="h1"></h3><ul data-t="f1"></ul><canvas data-c="side"></canvas><div class="tip" data-tip="side"></div></section>
  <section class="st"><h3 data-t="h2"></h3><ul data-t="f2"></ul><canvas data-c="top"></canvas><div class="tip" data-tip="top"></div></section>
  <section class="st"><h3 data-t="gA"></h3><ul data-t="fA"></ul><canvas data-c="gA"></canvas></section>
  <section class="st"><h3 data-t="gB"></h3><ul data-t="fB"></ul><canvas data-c="gB"></canvas></section>
</div>
<div class="v" data-v="v1"></div>
<ul class="note" data-t="note"></ul>`;

class DropletMorphDemo extends HTMLElement {
  connectedCallback() {
    if (this.root) return;
    this.root = this.attachShadow({ mode: 'open' });
    this.root.innerHTML = `<style>${CSS}</style>${HTML}`;
    let lang = this.getAttribute('lang') || 'ko';
    try { lang = localStorage.getItem('btd-lang') || lang; } catch (e) {}
    this.s = { lang, v: { ...BASE }, playing: true, loop: true, nrm: true, t: 0, lt: 0, hi: null, hv: null };
    this.pos = {};
    this.$ = q => this.root.querySelector(q);
    this.$$ = q => [...this.root.querySelectorAll(q)];
    this.bind();
    this.watchTheme();
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(this.$('.st'));
    this.visible = true;
    this.io = new IntersectionObserver(es => { this.visible = es[0].isIntersecting; if (this.visible) this.kick(); });
    this.io.observe(this);
    this.sync();
    this.kick();
  }

  disconnectedCallback() { this.ro?.disconnect(); this.io?.disconnect(); this.themeMO?.disconnect(); cancelAnimationFrame(this.raf); this.raf = 0; }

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
    // 몸 그림: 커서에 가장 가까운 정점(12 px 안)을 골라 두 그림 · m(s) 그래프에 표시
    for (const view of ['side', 'top']) {
      const cv = this.$(`[data-c=${view}]`);
      cv.addEventListener('pointermove', e => {
        const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
        let best = null, bd = 144;
        for (const q of this.pos[view] || []) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q; } }
        this.s.hi = best ? best.i : null; this.s.hv = best ? { view, x: best.x, y: best.y } : null;
        this.draw();
      });
      cv.addEventListener('pointerleave', () => { this.s.hi = null; this.s.hv = null; this.draw(); });
    }
    for (const [k] of ROWS) this.$('#' + k).addEventListener('input', e => {
      this.s.v[k] = +e.target.value;
      if (k === 'Morph') this.s.loop = false;      // 손으로 Morph 를 움직이면 왕복을 끔
      this.sync();
    });
    for (const c of this.$$('[data-k]')) c.addEventListener('change', e => {
      this.s[c.dataset.k] = e.target.checked;
      if (c.dataset.k === 'loop' && c.checked) this.s.t = Math.acos(1 - 2 * this.s.v.Morph) / (2 * Math.PI) * LOOP_SEC;   // 지금 Morph 에서 이어 감
      this.sync(); this.kick();
    });
    this.root.addEventListener('click', e => {
      const o = e.target.closest('[data-o]'); if (o) { this.s.v.order = o.dataset.o; this.sync(); return; }
      const a = e.target.closest('[data-act]');
      if (a?.dataset.act === 'play') { this.s.playing = !this.s.playing; this.sync(); this.kick(); return; }
      if (a?.dataset.act === 'reset') { Object.assign(this.s, { v: { ...BASE }, loop: true, nrm: true, t: 0 }); this.sync(); this.kick(); return; }
      const l = e.target.closest('[data-lang]'); if (!l) return;
      this.s.lang = l.dataset.lang;
      try { localStorage.setItem('btd-lang', this.s.lang); } catch (err) {}
      this.sync();
    });
  }

  kick() {
    if (this.raf || !this.s.playing || !this.visible) return;
    this.s.lt = performance.now();
    const step = now => {
      this.raf = 0;
      if (!this.s.playing || !this.visible || !this.isConnected) return;
      this.s.t += Math.min(0.1, (now - this.s.lt) / 1000); this.s.lt = now;
      if (this.s.loop) this.s.v.Morph = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.s.t / LOOP_SEC);
      this.sync();
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  sync() {
    const { v, lang } = this.s, T = TXT[lang];
    for (const el of this.$$('[data-t]')) { const t = T[el.dataset.t]; if (Array.isArray(t)) el.replaceChildren(...t.map(x => Object.assign(document.createElement('li'), { textContent: x }))); else el.textContent = t; }
    for (const b of this.$$('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang);
    for (const b of this.$$('[data-o]')) b.setAttribute('aria-pressed', b.dataset.o === v.order);
    for (const c of this.$$('[data-k]')) c.checked = this.s[c.dataset.k];
    this.$('[data-act=play]').textContent = this.s.playing ? T.pause : T.play;
    for (const [k, , , st, u] of ROWS) {
      this.$('#' + k).value = v[k];
      this.$('#' + k + 'O').textContent = (st < 0.1 ? f2(v[k]) : (+v[k]).toFixed(1)) + (u && T[u] ? ' ' + T[u] : '');
    }
    const os = Array.from({ length: NS + 1 }, (_, i) => ORDER[v.order](ringS(i))), oMax = Math.max(...os);
    this.$('[data-v=v1]').innerHTML = fill(T.v1, { p: T['p_' + v.order], o: f2(oMax), v: `<b>${f3(oMax / (1 + v.Spread))}</b>` });
    this.draw();
  }

  params() { return { ...this.s.v, ...FIXED }; }
  mOf(order) { return morph(this.params(), 0, order, [0, 0, 0], [1, 0, 0], [1, 0, 0], 0).m; }

  colors() {
    const cs = getComputedStyle(this), g = k => cs.getPropertyValue(k).trim();
    return { ink: g('--ink'), mut: g('--mut'), line: g('--line'), acc: g('--acc'), drop: g('--drop'), bg: g('--tagbg') };
  }
  mcol(C, m) {
    const a = hex(C.drop), b = hex(C.acc);
    return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * m)).join(',')})`;
  }

  canvas(name) {
    const cv = this.$(`[data-c=${name}]`), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return null;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const k = cv.getContext('2d'); k.setTransform(dpr, 0, 0, dpr, 0, 0); k.clearRect(0, 0, W, H);
    k.font = `11px ${getComputedStyle(this).fontFamily}`;
    return { k, W, H };
  }

  draw() { if (!this.s) return; this.drawBody('side'); this.drawBody('top'); this.drawGraphs(); }

  // 몸 하나: 위 · 아래 윤곽을 섞어 그림. 월드 범위 x −62 ~ 54 cm, 세로 ±26 cm
  drawBody(view) {
    const c = this.canvas(view); if (!c) return;
    const { k, W, H } = c, C = this.colors(), T = TXT[this.s.lang], p = this.params(), ax = VIEWS[view].ax;
    const sc = Math.min(W / 120, H / 54), ox = W / 2 + 4 * sc, oy = H / 2;
    const X = x => ox + x * sc, Y = y => oy - y * sc;
    const sides = SHAPE[view].map(pts => pts.map(q => {
      const r = morph(p, q.s, ORDER[p.order](q.s), q.d.map((d, j) => d - q.f[j]), q.dn, q.fn, this.s.t);
      return { ...q, r, pos: q.f.map((f, j) => f + r.offset[j]) };
    }));
    const ring = (pts, key) => pts.map(q => [q[key][0], q[key][ax]]);
    const path = (up, lo) => { k.beginPath(); up.forEach(([x, y], i) => i ? k.lineTo(X(x), Y(y)) : k.moveTo(X(x), Y(y))); [...lo].reverse().forEach(([x, y]) => k.lineTo(X(x), Y(y))); k.closePath(); };
    // 바뀌기 전 · 뒤 윤곽(점선)
    k.setLineDash([3, 3]); k.lineWidth = 1;
    k.strokeStyle = C.drop; k.globalAlpha = 0.5; path(ring(sides[0], 'd'), ring(sides[1], 'd')); k.stroke();
    k.strokeStyle = C.acc; path(ring(sides[0], 'f'), ring(sides[1], 'f')); k.stroke();
    k.setLineDash([]); k.globalAlpha = 1;
    // 지금 모양
    const up = ring(sides[0], 'pos'), lo = ring(sides[1], 'pos');
    k.globalAlpha = 0.4;
    for (let i = 0; i < NS; i++) {
      k.fillStyle = this.mcol(C, (sides[0][i].r.m + sides[0][i + 1].r.m) / 2); k.beginPath();
      k.moveTo(X(up[i][0]), Y(up[i][1])); k.lineTo(X(up[i + 1][0]), Y(up[i + 1][1])); k.lineTo(X(lo[i + 1][0]), Y(lo[i + 1][1])); k.lineTo(X(lo[i][0]), Y(lo[i][1])); k.closePath(); k.fill();
    }
    k.globalAlpha = 1;
    path(up, lo); k.strokeStyle = C.mut; k.lineWidth = 1; k.stroke();
    // 노멀(위 모습에서만, 링 넷마다)
    if (view === 'top' && this.s.nrm) {
      k.lineWidth = 1.5;
      for (const pts of sides) for (const q of pts) {
        if (q.i % 4) continue;
        const nx = q.r.normal[0], ny = q.r.normal[ax], l = Math.hypot(nx, ny) || 1, len = 5;
        k.strokeStyle = this.mcol(C, q.r.m); k.beginPath();
        k.moveTo(X(q.pos[0]), Y(q.pos[ax])); k.lineTo(X(q.pos[0] + nx / l * len), Y(q.pos[ax] + ny / l * len)); k.stroke();
      }
    }
    // 점마다 m
    const rr = Math.max(1.6, sc * 0.4);
    this.pos[view] = [];
    for (const pts of sides) for (const q of pts) {
      const x = X(q.pos[0]), y = Y(q.pos[ax]);
      this.pos[view].push({ i: q.i, x, y });
      k.fillStyle = this.mcol(C, q.r.m); k.beginPath(); k.arc(x, y, rr, 0, 7); k.fill();
      if (q.i === this.s.hi) { k.strokeStyle = C.ink; k.lineWidth = 1.5; k.beginPath(); k.arc(x, y, rr + 3, 0, 7); k.stroke(); }
    }
    // 값 상자: 커서가 이 그림에 있을 때만
    const tip = this.$(`[data-tip=${view}]`), hv = this.s.hv;
    if (hv && hv.view === view && this.s.hi !== null) {
      const q = sides[0][this.s.hi], cv = this.$(`[data-c=${view}]`);
      tip.textContent = fill(T.tip, { n: q.i, s: f2(q.s), o: f2(ORDER[p.order](q.s)), m: f2(q.r.m) });
      tip.style.display = 'block';
      const tw = tip.offsetWidth, px = hv.x + 10 + tw > W ? hv.x - 10 - tw : hv.x + 10;
      tip.style.left = cv.offsetLeft + px + 'px'; tip.style.top = cv.offsetTop + Math.max(0, hv.y - 26) + 'px';
    } else tip.style.display = 'none';
    k.fillStyle = C.mut; k.textBaseline = 'top';
    k.textAlign = 'right'; k.fillText(T.head + ' →', W - 6, 6);
    k.textAlign = 'left'; k.fillText('← ' + T.tail, 6, 6);
  }

  // 그래프 둘: m(s) 와 m(Morph)
  drawGraphs() {
    const C = this.colors(), T = TXT[this.s.lang], v = this.s.v, sp = v.Spread;
    const os = Array.from({ length: NS + 1 }, (_, i) => ORDER[v.order](ringS(i)));
    const oMin = Math.min(...os), oMax = Math.max(...os);
    const frame = (name, title, xl, xr) => {
      const c = this.canvas(name); if (!c) return null;
      const { k, W, H } = c, L = 22, R = 8, Tp = 6, B = 18, w = W - L - R, h = H - Tp - B;
      const X = x => L + x * w, Y = y => Tp + (1 - y) * h;
      k.strokeStyle = C.line; k.lineWidth = 1; k.strokeRect(L + .5, Tp + .5, w, h);
      k.fillStyle = C.mut; k.textBaseline = 'middle'; k.textAlign = 'right'; k.fillText('1', L - 5, Y(1)); k.fillText('0', L - 5, Y(0)); k.fillText('m', L - 5, Y(0.5));
      k.textBaseline = 'top'; k.textAlign = 'left'; k.fillText(xl, L, Tp + h + 4); k.textAlign = 'right'; k.fillText(xr, L + w, Tp + h + 4);
      return { k, X, Y };
    };
    // A: 몸 위치 s 에 따른 m — 선의 색도 m
    const a = frame('gA', T.gA, T.head, T.tail);
    if (a) {
      const { k, X, Y } = a;
      k.setLineDash([3, 3]); k.strokeStyle = C.mut; k.globalAlpha = 0.6; k.beginPath();
      os.forEach((o, i) => i ? k.lineTo(X(ringS(i)), Y(o)) : k.moveTo(X(0), Y(o))); k.stroke(); k.setLineDash([]); k.globalAlpha = 1;
      k.lineWidth = 2.5;
      for (let i = 0; i < NS; i++) {
        const m0 = this.mOf(os[i]), m1 = this.mOf(os[i + 1]);
        k.strokeStyle = this.mcol(C, (m0 + m1) / 2); k.beginPath(); k.moveTo(X(ringS(i)), Y(m0)); k.lineTo(X(ringS(i + 1)), Y(m1)); k.stroke();
      }
      // 점마다 m: 링 넷마다 점, 고른 정점은 테두리
      for (let i = 0; i <= NS; i += 4) { const m = this.mOf(os[i]); k.fillStyle = this.mcol(C, m); k.beginPath(); k.arc(X(ringS(i)), Y(m), 2.5, 0, 7); k.fill(); }
      if (this.s.hi !== null) {
        const i = this.s.hi, m = this.mOf(os[i]);
        k.strokeStyle = C.ink; k.lineWidth = 1; k.setLineDash([2, 2]); k.beginPath(); k.moveTo(X(ringS(i)), Y(0)); k.lineTo(X(ringS(i)), Y(1)); k.stroke(); k.setLineDash([]);
        k.fillStyle = this.mcol(C, m); k.beginPath(); k.arc(X(ringS(i)), Y(m), 4, 0, 7); k.fill(); k.strokeStyle = C.ink; k.lineWidth = 1.5; k.stroke();
      }
    }
    // B: Morph 에 따른 m — 가장 이른 점 · 가장 늦은 점, 지금 Morph, 늦은 점이 출발하는 Morph = Order ÷ (1 + Spread)
    const b = frame('gB', T.gB, 'Morph 0', '1');
    if (b) {
      const { k, X, Y } = b;
      const curve = (o, col, dash) => {
        k.setLineDash(dash); k.strokeStyle = col; k.lineWidth = 2; k.beginPath();
        for (let j = 0; j <= 100; j++) { const M = j / 100, x = Math.min(1, Math.max(0, (M * (1 + sp) - o) / sp)), m = x * x * (3 - 2 * x); j ? k.lineTo(X(M), Y(m)) : k.moveTo(X(M), Y(m)); }
        k.stroke(); k.setLineDash([]);
      };
      const tStart = oMax / (1 + sp), tArr = Math.min(1, (oMin + sp) / (1 + sp));
      k.strokeStyle = C.mut; k.lineWidth = 1; k.setLineDash([2, 3]);
      for (const x of [tStart, tArr]) { k.beginPath(); k.moveTo(X(x), Y(0)); k.lineTo(X(x), Y(1)); k.stroke(); }
      k.setLineDash([]);
      curve(oMin, C.ink, []);
      if (oMax > oMin) curve(oMax, C.ink, [5, 3]);
      const M = v.Morph; k.strokeStyle = C.acc; k.lineWidth = 1.5; k.beginPath(); k.moveTo(X(M), Y(0)); k.lineTo(X(M), Y(1)); k.stroke();
      for (const o of oMax > oMin ? [oMin, oMax] : [oMin]) { const m = this.mOf(o); k.fillStyle = this.mcol(C, m); k.beginPath(); k.arc(X(M), Y(m), 4, 0, 7); k.fill(); }
      const tag = (s, x, y, right, top, col) => {
        const w = k.measureText(s).width, x0 = right ? x - 3 - w : x + 3, y0 = top ? y + 3 : y - 16;
        k.fillStyle = C.bg; k.fillRect(x0 - 2, y0, w + 4, 14);
        k.fillStyle = col; k.textAlign = 'left'; k.textBaseline = 'top'; k.fillText(s, x0, y0 + 1);
      };
      tag(`${T.arrive} ${f2(tArr)}`, X(tArr), Y(1), tArr > 0.75, true, C.mut);
      tag(`${T.start} ${f3(tStart)}`, X(tStart), Y(0), tStart > 0.6, false, C.acc);
    }
  }
}
DropletMorphDemo.core = { morph, fishPoint, dropPoint, dropNormal, ORDER, BASE, FIXED, NS, NT };   // 값 비교용(notes.md «웹 예제 식 확인»)
if (!customElements.get('droplet-morph-demo')) customElements.define('droplet-morph-demo', DropletMorphDemo);
