// Mapa del barrio dibujado con las calles de OpenStreetMap. Se arrastra, se acerca y muestra propiedades.
let pedido;
const cargar = () => pedido ??= fetch('/datos/calles.json').then(r => r.json()).then(d => { d.t = {}; for (const k in d.calles) d.t[k] = new Path2D(d.calles[k]); return d });
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const MIN = .16, MAX = 2.6, TAM = 9;

export async function crearMapa(cv, o = {}) {
  const D = await cargar(), cx = cv.getContext('2d'), caja = cv.parentElement; let W = 0, H = 0, R = 1, raf = 0, meta = null, grupos = [], primera = true;
  const M = {
    D, cam: { x: 0, y: 0, z: o.zoom || 1 }, props: [], act: null, punto: null,
    pantalla: ([x, y]) => [W / 2 + (x - M.cam.x) * M.cam.z, H / 2 + (y - M.cam.y) * M.cam.z],
    pintar: () => raf ||= requestAnimationFrame(cuadro),
    ir(x, y, z = M.cam.z, ya) { z = lim(z, MIN, MAX); if (ya || quieto) { M.cam = { x, y, z }; meta = null } else meta = { x, y, z }; M.pintar() },
    encuadrar(l, ya) {
      if (!l.length) return; const X = l.map(p => p.xy[0]).sort((a, b) => a - b), Y = l.map(p => p.xy[1]).sort((a, b) => a - b), x0 = X[0], x1 = X.at(-1), y0 = Y[0], y1 = Y.at(-1);
      M.ir((x0 + x1) / 2, (y0 + y1) / 2, Math.min((W - 90) / Math.max(x1 - x0, 1), (H - 90) / Math.max(y1 - y0, 1), 1.3), ya);
    },
    acercar(f, px = W / 2, py = H / 2, suave = true) { const c = meta || M.cam, z = lim(c.z * f, MIN, MAX), x = c.x + (px - W / 2) / c.z, y = c.y + (py - H / 2) / c.z; M.ir(x - (px - W / 2) / z, y - (py - H / 2) / z, z, !suave) }
  };
  const agrupar = () => {
    grupos = []; const r = TAM * 2 + 7;
    for (const p of M.props) { const [x, y] = M.pantalla(p.xy); const g = grupos.find(g => Math.abs(g.x - x) < r && Math.abs(g.y - y) < r); if (g) g.l.push(p); else grupos.push({ x, y, l: [p] }) }
  };
  function cuadro() {
    raf = 0; if (!W) return; const c = M.cam;
    if (meta) { for (const k of 'xyz') c[k] += (meta[k] - c[k]) * .2; if (Math.hypot(meta.x - c.x, meta.y - c.y) * c.z < .5 && Math.abs(meta.z - c.z) < .002) { M.cam = { ...meta }; meta = null } else M.pintar() }
    c.x = lim(c.x, -2200, 2200); c.y = lim(c.y, -2000, 1400); const z = M.cam.z, { x: X, y: Y } = M.cam;
    cx.setTransform(R, 0, 0, R, 0, 0); cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H);
    cx.setTransform(R * z, 0, 0, R * z, R * (W / 2 - X * z), R * (H / 2 - Y * z)); cx.lineCap = cx.lineJoin = 'round';
    cx.fillStyle = '#DCEBF8'; cx.fill(D.t.v); const g = Math.max(1, .55 / z);
    for (const [k, col, w] of [['c', '#D3E1F0', z < .35 ? 2.4 : 5], ['b', '#BDD3EA', 9], ['a', '#A9C5E3', 14]]) { cx.strokeStyle = col; cx.lineWidth = w * (k === 'c' ? 1 : g * .8 + .2); cx.stroke(D.t[k]) }
    cx.strokeStyle = '#1A306C'; cx.lineWidth = 2.5 * g; cx.stroke(D.t.t); if (z > .4) { cx.setLineDash([3, 11]); cx.lineWidth = 9; cx.lineCap = 'butt'; cx.stroke(D.t.t); cx.setLineDash([]) }
    // de acá en más, en píxeles de pantalla: los puntos y las letras no cambian de tamaño
    cx.setTransform(R, 0, 0, R, 0, 0); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
    const rot = (t, x, y, col = '#0E1B3D') => { cx.lineWidth = 4; cx.strokeStyle = '#fff'; cx.strokeText(t, x, y); cx.fillStyle = col; cx.fillText(t, x, y) }, q = (x, y, s, col) => { cx.fillStyle = col; cx.fillRect(x - s, y - s, 2 * s, 2 * s) }, ve = (x, y) => x > -90 && x < W + 90 && y > -40 && y < H + 40;
    if (z > .6) { cx.font = '600 13px Public,Arial'; for (const [n, x, y, a] of D.nombres) { const [px, py] = M.pantalla([x, y]); if (ve(px, py)) { cx.save(); cx.translate(px, py); cx.rotate(a); rot(n, 0, 0, '#3F5F8F'); cx.restore() } } }
    cx.font = '700 14px Public,Arial';
    for (const [n, x, y] of D.est) { const [px, py] = M.pantalla([x, y]); if (ve(px, py)) { cx.beginPath(); cx.arc(px, py, 6, 0, 7); cx.fillStyle = '#fff'; cx.fill(); cx.lineWidth = 3; cx.strokeStyle = '#1A306C'; cx.stroke(); if (z > .3) rot('Estación ' + n, px, py + 19, '#1A306C') } }
    const [ox, oy] = M.pantalla(D.oficina), e = o.oficina ? 1.9 : 1.05;
    cx.fillStyle = '#fff'; cx.fillRect(ox - 21 * e, oy - 21 * e, 42 * e, 42 * e); cx.lineJoin = 'miter'; cx.lineWidth = 5 * e; cx.strokeStyle = '#1A306C'; cx.strokeRect(ox - 16 * e, oy - 16 * e, 22 * e, 22 * e); cx.strokeStyle = '#FE2728'; cx.strokeRect(ox - 6 * e, oy - 6 * e, 22 * e, 22 * e); cx.lineJoin = 'round';
    if (o.oficina || z > .5) rot('Nuestra oficina', ox, oy + 21 * e + 11);
    agrupar();
    for (const n of grupos) { if (!ve(n.x, n.y)) continue; const a = n.l.includes(M.act), v = n.l.length > 1, s = (v ? TAM + 5 : TAM) + (a ? 3 : 0); q(n.x, n.y, s + 3, '#fff'); q(n.x, n.y, s, a ? '#FE2728' : '#1A306C'); if (v) { cx.fillStyle = '#fff'; cx.font = '800 14px Public,Arial'; cx.fillText(n.l.length, n.x, n.y + 1) } else q(n.x, n.y, 3, '#fff') }
    if (M.punto) { const [x, y] = M.pantalla(M.punto); q(x, y, 17, '#fff'); q(x, y, 14, '#FE2728'); q(x, y, 5, '#fff') }
    o.alPintar?.(M);
  }
  const medir = () => { const b = cv.getBoundingClientRect(); if (!b.width) return; W = b.width; H = b.height; R = Math.min(devicePixelRatio || 1, 2); cv.width = W * R; cv.height = H * R; if (primera) { primera = false; o.alEmpezar?.(M) } M.pintar() };

  /* dedo y mouse: arrastrar, pellizcar, tocar */
  const P = new Map(); let ini = null, movio = 0, con = 'mouse';
  const en = ev => { const b = cv.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top] };
  const tocado = (x, y, r) => grupos.reduce((a, g) => { const d = Math.max(Math.abs(g.x - x), Math.abs(g.y - y)); return d < a[0] ? [d, g] : a }, [r, null])[1];
  const base = () => { const l = [...P.values()]; ini = { cam: { ...M.cam }, c: [l.reduce((a, p) => a + p[0], 0) / l.length, l.reduce((a, p) => a + p[1], 0) / l.length], d: l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 0 } };
  cv.addEventListener('pointerdown', ev => { if (ev.button) return; cv.setPointerCapture(ev.pointerId); if (!P.size) movio = 0; P.set(ev.pointerId, en(ev)); meta = null; base() });
  cv.addEventListener('pointermove', ev => {
    const [x, y] = en(ev);
    if (!P.has(ev.pointerId)) { if (ev.pointerType === 'mouse') { const g = tocado(x, y, 20); cv.style.cursor = g ? 'pointer' : ''; o.alPasar?.(g, M) } return }
    P.set(ev.pointerId, [x, y]); const l = [...P.values()], c = [l.reduce((a, p) => a + p[0], 0) / l.length, l.reduce((a, p) => a + p[1], 0) / l.length]; movio = Math.max(movio, Math.hypot(c[0] - ini.c[0], c[1] - ini.c[1]), P.size > 1 ? 99 : 0); if (movio < 5) return;
    let z = ini.cam.z; if (ini.d && l.length > 1) z = lim(z * Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) / ini.d, MIN, MAX);
    const wx = ini.cam.x + (ini.c[0] - W / 2) / ini.cam.z, wy = ini.cam.y + (ini.c[1] - H / 2) / ini.cam.z; M.cam = { x: wx - (c[0] - W / 2) / z, y: wy - (c[1] - H / 2) / z, z }; M.pintar();
  });
  const fin = ev => { if (!P.delete(ev.pointerId)) return; if (P.size) base(); con = ev.pointerType };
  // se responde en el clic (no al levantar el dedo) para que el mismo toque no caiga sobre la tarjeta recién abierta
  cv.addEventListener('click', ev => { if (movio >= 5) return; const [x, y] = en(ev); o.alTocar?.(tocado(x, y, con === 'mouse' ? 20 : 30), M, con) });
  cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
  cv.addEventListener('dblclick', ev => M.acercar(1.8, ...en(ev)));
  cv.addEventListener('wheel', ev => { if (!ev.ctrlKey && !ev.metaKey) return; ev.preventDefault(); M.acercar(Math.exp(-ev.deltaY * .008), ...en(ev), false) }, { passive: false });
  cv.tabIndex = 0; cv.addEventListener('keydown', ev => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key], c = meta || M.cam; if (d) { ev.preventDefault(); M.ir(c.x + d[0] * 90 / c.z, c.y + d[1] * 90 / c.z, c.z) } else if (ev.key === '+') M.acercar(1.5); else if (ev.key === '-') M.acercar(1 / 1.5) });

  const z = document.createElement('div'); z.className = 'zoom';
  for (const [t, n, f] of [['+', 'Acercar el mapa', () => M.acercar(1.6)], ['−', 'Alejar el mapa', () => M.acercar(1 / 1.6)], ['', 'Volver al inicio del mapa', () => o.alVolver?.(M)]]) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', n); if (t) b.textContent = t; else b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>'; b.onclick = f; z.append(b) }
  caja.append(z);
  new ResizeObserver(medir).observe(cv); document.fonts.ready.then(() => M.pintar());
  return M;
}
