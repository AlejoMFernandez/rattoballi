// Mapa del barrio dibujado con las calles de OpenStreetMap
let pedido;
const cargar = () => pedido ??= fetch('/datos/calles.json').then(r => r.json()).then(d => { d.t = {}; for (const k in d.calles) d.t[k] = new Path2D(d.calles[k]); return d });
export async function crearMapa(cv, o) {
  const D = await cargar(), cx = cv.getContext('2d'); let W = 0, H = 0, R = 1;
  const M = {
    D, cam: { x: 0, y: 0 }, foco: null, props: [], act: null, get Z() { return o?.zoom || (innerWidth < 768 ? .85 : 1.1) },
    medir() { const b = cv.getBoundingClientRect(); W = b.width; H = b.height; R = Math.min(devicePixelRatio || 1, 2); cv.width = W * R; cv.height = H * R; M.pintar() },
    pintar() {
      if (!W) return; const Z = M.Z, f = M.foco || [W / 2, H / 2], c = M.cam;
      cx.setTransform(R, 0, 0, R, 0, 0); cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H);
      cx.setTransform(R * Z, 0, 0, R * Z, R * (f[0] - c.x * Z), R * (f[1] - c.y * Z)); cx.lineCap = cx.lineJoin = 'round';
      cx.fillStyle = '#DCEBF8'; cx.fill(D.t.v);
      for (const [k, col, w] of [['c', '#D3E1F0', 5], ['b', '#BDD3EA', 9], ['a', '#A9C5E3', 14]]) { cx.strokeStyle = col; cx.lineWidth = w; cx.stroke(D.t[k]) }
      cx.strokeStyle = '#1A306C'; cx.lineWidth = 2.5; cx.stroke(D.t.t); cx.setLineDash([3, 11]); cx.lineWidth = 9; cx.lineCap = 'butt'; cx.stroke(D.t.t); cx.setLineDash([]);
      const x0 = c.x - f[0] / Z - 80, x1 = c.x + (W - f[0]) / Z + 80, y0 = c.y - f[1] / Z - 80, y1 = c.y + (H - f[1]) / Z + 80, ve = (x, y) => x > x0 && x < x1 && y > y0 && y < y1;
      cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = '600 13px Public,Arial'; cx.strokeStyle = '#fff'; cx.lineWidth = 4;
      for (const [n, x, y, a] of D.nombres) if (ve(x, y)) { cx.save(); cx.translate(x, y); cx.rotate(a); cx.strokeText(n, 0, 0); cx.fillStyle = '#3F5F8F'; cx.fillText(n, 0, 0); cx.restore() }
      cx.font = '700 15px Public,Arial'; const rot = (t, x, y) => { cx.lineWidth = 4; cx.strokeStyle = '#fff'; cx.strokeText(t, x, y); cx.fillStyle = '#0E1B3D'; cx.fillText(t, x, y) }, q = (x, y, s, col) => { cx.fillStyle = col; cx.fillRect(x - s, y - s, 2 * s, 2 * s) };
      for (const [n, x, y] of D.est) if (ve(x, y)) { q(x, y, 7, '#1A306C'); q(x, y, 3, '#fff'); rot('Estación ' + n, x, y + 20) }
      for (const p of M.props) if (p !== M.act && ve(...p.xy)) { q(...p.xy, 9, '#fff'); q(...p.xy, 7, '#1A306C') }
      const [ox, oy] = D.oficina, g = o?.oficina ? 2.1 : 1; cx.lineWidth = 5 * g;
      if (g > 1) { cx.fillStyle = '#fff'; cx.fillRect(ox - 21 * g, oy - 23 * g, 42 * g, 41 * g) }
      cx.strokeStyle = '#1A306C'; cx.strokeRect(ox - 17 * g, oy - 19 * g, 23 * g, 23 * g); cx.strokeStyle = '#FE2728'; cx.strokeRect(ox - 7 * g, oy - 10 * g, 23 * g, 23 * g); rot('Nuestra oficina', ox, oy + 15 * g + 14);
      const a = M.act?.xy || M.punto; if (a && ve(...a)) { q(...a, 16, '#fff'); q(...a, 13, '#FE2728'); q(...a, 4, '#fff') }
    }
  };
  new ResizeObserver(() => { o?.alMedir?.(M); M.medir() }).observe(cv); document.fonts.ready.then(() => M.pintar());
  return M;
}
