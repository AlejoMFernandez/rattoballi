import { crearMapa } from './mapa.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches, S = window.SITIO;

/* entradas al bajar */
const io = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { x.target.classList.add('visto'); io.unobserve(x.target) } }), { threshold: .12 });
$$('.rv').forEach(n => io.observe(n));

/* ventanas */
const abrir = d => { if (!d.open) { d.showModal(); document.documentElement.style.overflow = 'hidden' } };
$$('dialog').forEach(d => { d.addEventListener('close', () => { document.documentElement.style.overflow = ''; if (d.id === 'menu') $('.abre-menu').setAttribute('aria-expanded', 'false') }); d.addEventListener('click', ev => { const b = d.getBoundingClientRect(); if (ev.target === d && (ev.clientX < b.left || ev.clientX > b.right || ev.clientY < b.top || ev.clientY > b.bottom)) d.close() }); $('.cerrar', d).onclick = () => d.close() });
$('.abre-menu').onclick = ev => { ev.currentTarget.setAttribute('aria-expanded', 'true'); abrir($('#menu')) };
$$('#menu nav a').forEach(a => a.addEventListener('click', () => $('#menu').close()));
$$('[data-abre]').forEach(b => b.addEventListener('click', ev => { ev.preventDefault(); abrir($('#' + b.dataset.abre)) }));
if (location.hash === '#tasar') abrir($('#tasar'));
$('[data-wa=tasacion]').onsubmit = ev => {
  ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target));
  const t = `Hola, soy ${f.nombre}. Quiero tasar una propiedad.\nTipo: ${f.tipo}${f.ambientes ? `\nAmbientes: ${f.ambientes}` : ''}\nDirección: ${f.direccion}, ${f.localidad}${f.mensaje ? `\n${f.mensaje}` : ''}`;
  location.href = `https://wa.me/${S.wa}?text=${encodeURIComponent(t)}`;
};

/* abierto o cerrado, con la hora de Buenos Aires */
const est = $('[data-estado]');
if (est) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  const h = p.hour + ':' + p.minute, dia = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].indexOf(p.weekday), l = t => t.replace(/^0/, '').replace(':00', ''), ya = dia >= 0 && S.horario.find(x => h >= x[0] && h < x[1]), des = dia >= 0 && S.horario.find(x => h < x[0]);
  est.textContent = ya ? `Abierto ahora, hasta las ${l(ya[1])}` : des ? `Cerrado ahora. Abre hoy a las ${l(des[0])}` : `Cerrado ahora. Abre ${dia >= 0 && dia < 4 ? 'mañana' : p.weekday === 'Sun' ? 'mañana' : 'el lunes'} a las ${l(S.horario[0][0])}`; est.classList.toggle('si', !!ya);
}

/* mapas quietos */
const im = new IntersectionObserver(l => l.forEach(async x => {
  if (!x.isIntersecting) return; im.unobserve(x.target); const of = x.target.dataset.punto === 'oficina';
  const m = await crearMapa(x.target, { oficina: of, zoom: of ? 1.15 : 1 }); const c = of ? m.D.oficina : x.target.dataset.punto.split(',').map(Number); m.cam = { x: c[0], y: c[1] }; if (!of) m.punto = c; m.pintar();
}), { rootMargin: '400px' });
$$('canvas[data-punto]').forEach(c => im.observe(c));

/* listado */
const fl = $('[data-filtros]');
if (fl) {
  const g = $('.lis .grilla'), F = $$('.ficha', g), q = new URLSearchParams(location.search);
  for (const s of $$('select', fl)) { if (s.hasAttribute('data-ir')) { s.onchange = () => location.href = s.value + (fl.tipo.value ? '?tipo=' + encodeURIComponent(fl.tipo.value) : ''); continue } const v = q.get(s.name); if (v && [...s.options].some(o => o.value === v)) s.value = v; s.onchange = filtrar }
  fl.onsubmit = ev => ev.preventDefault();
  let tope = 24; const mas = $('.mas'); mas.onclick = () => { tope += 24; cortar() };
  const cortar = () => { const v = $$('.ficha', g).filter(f => !f.hidden); v.forEach((f, i) => f.classList.toggle('lejos', i >= tope)); mas.hidden = v.length <= tope };
  function filtrar() {
    const t = fl.tipo.value, z = fl.zona.hasAttribute('data-ir') ? '' : fl.zona.value, a = +fl.amb.value, o = fl.orden.value; let n = 0;
    for (const f of F) { const d = f.dataset, si = (!t || d.tipo === t) && (!z || d.loc === z) && (!a || (a === 5 ? +d.amb >= 5 : +d.amb === a)); f.hidden = !si; n += si }
    [...F].sort((x, y) => o ? (o === 'menor' ? 1 : -1) * (x.dataset.precio - y.dataset.precio) : y.dataset.id - x.dataset.id).forEach(f => g.append(f)); tope = 24; cortar();
    $('[data-cuenta]').textContent = n ? `${n} ${n === 1 ? 'propiedad' : 'propiedades'}` : ''; $('.vacio').hidden = n > 0;
    const u = new URLSearchParams(); if (t) u.set('tipo', t); if (z) u.set('zona', z); if (a) u.set('amb', a); if (o) u.set('orden', o); history.replaceState(null, '', location.pathname + (u.size ? '?' + u : ''));
  }
  filtrar();
}

/* fotos de la propiedad */
const gal = $('.gal[data-gal]');
if (gal) {
  const L = JSON.parse(gal.dataset.gal), v = $('.visor'); let i = 0; const A = $('.g-azul img'), B = $('.g-rojo img');
  const ver = (n, anima = true) => {
    i = (n + L.length) % L.length; const s = L[(i + 1) % L.length]; A.src = L[i][0]; A.alt = `Foto ${i + 1} de ${L.length}`; if (B) B.src = s[1];
    if (v.open) $('.v-c img').src = L[i][0]; $$('[data-n]').forEach(x => x.textContent = `${i + 1} de ${L.length}`); new Image().src = s[0];
    if (anima) for (const [b, c] of [[$('.g-azul'), 'cambia-a'], [$('.g-rojo'), 'cambia-r']]) if (b) { b.classList.remove(c); void b.offsetWidth; b.classList.add(c) }
  };
  if (A) {
    const grande = () => { abrir(v); ver(i, false) }; let sx = null, movio = false;
    $('.g-azul').onclick = () => { if (!movio) grande() }; $('.g-rojo') && ($('.g-rojo').onclick = () => { if (!movio) ver(i + 1) }); $('[data-visor]') && ($('[data-visor]').onclick = grande);
    $$('.ant').forEach(b => b.onclick = () => ver(i - 1)); $$('.sig').forEach(b => b.onclick = () => ver(i + 1));
    for (const z of [$('.gal-d'), $('.v-c')]) { z.style.touchAction = 'pan-y'; z.addEventListener('dragstart', ev => ev.preventDefault()); z.addEventListener('pointerdown', ev => { sx = ev.clientX; movio = false }); addEventListener('pointerup', ev => { if (sx === null) return; const d = ev.clientX - sx; sx = null; if (Math.abs(d) > 40 && L.length > 1) { movio = true; ver(i + (d < 0 ? 1 : -1)); setTimeout(() => movio = false, 60) } }) }
    addEventListener('keydown', ev => { if (v.open && L.length > 1) { if (ev.key === 'ArrowRight') ver(i + 1); if (ev.key === 'ArrowLeft') ver(i - 1) } }); ver(0, false); if (L.length < 2) $('.v-m').hidden = true;
  }
}

/* portada: cartel y mapa */
if ($('.cartel')) {
  const PAL = { Venta: 'VENDE', Alquiler: 'ALQUILA', Tasar: 'TASA' }, w = $('#palabra'), form = $('[data-buscador]');
  const ajustar = () => { w.style.fontSize = ''; const m = $('.rojo').clientWidth * .93; if (w.scrollWidth > m) w.style.fontSize = parseFloat(getComputedStyle(w).fontSize) * m / w.scrollWidth + 'px' };
  let D = null, op = 'Venta';
  const opciones = (s, k, l, todos, v) => { const n = {}; l.forEach(x => n[x[k]] = (n[x[k]] || 0) + 1); s.replaceChildren(new Option(todos, ''), ...Object.keys(n).sort((a, b) => n[b] - n[a]).map(x => new Option(x, x))); s.value = n[v] ? v : '' };
  const contar = () => { const n = D.cuenta.filter(x => x[0] === op && (!form.tipo.value || x[1] === form.tipo.value) && (!form.zona.value || x[2] === form.zona.value)).length; $('#cuantas').textContent = n ? `Ver ${n} ${n === 1 ? 'propiedad' : 'propiedades'}` : 'Ver opciones parecidas'; form.dataset.n = n };
  const llenarA = () => { const l = D.cuenta.filter(x => x[0] === op); opciones(form.tipo, 1, l, 'Todos', form.tipo.value); opciones(form.zona, 2, l, 'Todas', form.zona.value); contar() };
  const operar = o => {
    if (o !== 'Tasar') op = o; form.action = op === 'Venta' ? '/venta' : '/alquiler';
    $$('.blanco .quiero button').forEach(b => b.setAttribute('aria-pressed', b.dataset.op === o)); $('.busca').hidden = o === 'Tasar'; $('.tasa').hidden = o !== 'Tasar';
    if (w.textContent !== PAL[o]) { w.textContent = PAL[o]; w.classList.remove('gira'); void w.offsetWidth; w.classList.add('gira'); ajustar() }
    $$('.fotos img').forEach(i => i.classList.toggle('on', i.dataset.f === o)); if (D) llenarA();
  };
  $$('.blanco .quiero button').forEach(b => b.onclick = () => operar(b.dataset.op)); form.tipo.onchange = form.zona.onchange = () => D && contar();
  form.addEventListener('submit', ev => { ev.preventDefault(); const u = new URLSearchParams(); if (form.tipo.value) u.set('tipo', form.tipo.value); if (form.zona.value && form.dataset.n !== '0') u.set('zona', form.zona.value); location.href = (op === 'Venta' ? '/venta' : '/alquiler') + (u.size ? '?' + u : '') });
  new ResizeObserver(ajustar).observe($('.rojo')); document.fonts.ready.then(ajustar);
  setTimeout(() => document.documentElement.classList.remove('con-intro'), 3000);
  const datos = fetch('/datos/mapa.json').then(r => r.json()).then(d => { D = d; llenarA(); return d });

  /* dos cuadros sobre el barrio */
  new IntersectionObserver(async (l, ob) => {
    if (!l[0].isIntersecting) return; ob.disconnect(); const { props } = await datos, cv = $('.mapa canvas'), T = $('#tipo2'), Zs = $('#zona2'); let mop = op, lista = [], meta = null, raf = 0;
    const m = await crearMapa(cv, { alMedir(M) { const b = $('.mapa').getBoundingClientRect(), r = $('.c-rojo'), d = $('.dupla'); M.foco = [(b.width - d.offsetWidth) / 2 + r.offsetLeft + r.offsetWidth / 2, (innerWidth >= 768 ? (b.height - d.offsetHeight) / 2 : 14) + r.offsetTop + r.offsetHeight / 2] } });
    const orden = []; { const q = [...props]; let c = m.D.oficina; while (q.length) { let i = 0; const dist = p => Math.hypot(p.xy[0] - c[0], p.xy[1] - c[1]); q.forEach((p, j) => { if (dist(p) < dist(q[i])) i = j }); const p = q.splice(i, 1)[0]; c = p.xy; orden.push(p) } }
    const cerca = (x, y) => lista.reduce((a, p) => { const d = (p.xy[0] - x) ** 2 + (p.xy[1] - y) ** 2; return d < a[0] ? [d, p] : a }, [1e12, null])[1];
    const mostrar = p => { if (!p || p === m.act) return; m.act = p; const i = $('.c-azul img'); i.src = p.f; i.alt = `${p.tipo} en ${p.loc}`; for (const a of [$('.c-azul'), $('.dato')]) a.href = p.u; $('.c-azul').setAttribute('aria-label', `Ver ${p.tipo} en ${p.loc}, ${p.pr}`); $('.dato strong').textContent = p.pr; $('.que').textContent = p.tipo + (p.amb ? ', ' + p.amb : ''); $('.donde').textContent = [p.calle, p.loc].filter(Boolean).join(', '); $('.cta').textContent = `${lista.indexOf(p) + 1} de ${lista.length}`; const r = $('.c-rojo'); r.classList.remove('traba'); void r.offsetWidth; r.classList.add('traba') };
    const pedir = () => raf ||= requestAnimationFrame(() => { raf = 0; if (meta) { const [x, y] = meta.xy; m.cam.x += (x - m.cam.x) * .13; m.cam.y += (y - m.cam.y) * .13; if (Math.hypot(x - m.cam.x, y - m.cam.y) < .6) { m.cam = { x, y }; meta = null } else pedir() } m.pintar() });
    const volar = p => { if (quieto) { m.cam = { x: p.xy[0], y: p.xy[1] }; meta = null; m.pintar() } else { meta = p; pedir() } };
    const llenar = () => { const l = orden.filter(p => p.op === mop); opciones(T, 'tipo', l, 'Todos', T.value); opciones(Zs, 'loc', l, 'Todas', Zs.value) };
    const filtrar = ini => { lista = orden.filter(p => p.op === mop && (!T.value || p.tipo === T.value) && (!Zs.value || p.loc === Zs.value)); m.props = lista; $('.mando div').hidden = lista.length < 2; if (!lista.length) { m.act = null; $('.dato strong').textContent = 'Nada por acá'; $('.que').textContent = 'Probá con otra zona o tipo.'; $('.donde').textContent = ''; $('.cta').textContent = ''; m.pintar(); return } const o = lista.includes(m.act) ? m.act : lista.find(p => p.id === 85789 || p.id === 91552) || cerca(...m.D.oficina); if (o === m.act) $('.cta').textContent = `${lista.indexOf(o) + 1} de ${lista.length}`; mostrar(o); if (ini) { m.cam = { x: o.xy[0], y: o.xy[1] }; m.pintar() } else volar(o) };
    const B = $$('.franja .quiero button'), pon = () => B.forEach(b => b.setAttribute('aria-pressed', b.dataset.op === mop)); B.forEach(b => b.onclick = () => { mop = b.dataset.op; pon(); llenar(); filtrar() }); T.onchange = Zs.onchange = () => filtrar();
    let ag = null; const lim = (v, a, b) => Math.max(a, Math.min(b, v));
    for (const n of [cv, $('.c-rojo')]) {
      n.addEventListener('pointerdown', ev => { if (ev.button) return; ag = { x: ev.clientX, y: ev.clientY, cx: m.cam.x, cy: m.cam.y, m: 0 }; meta = null; n.setPointerCapture(ev.pointerId) });
      n.addEventListener('pointermove', ev => { if (!ag || !lista.length) return; const dx = ev.clientX - ag.x, dy = ev.clientY - ag.y; ag.m = Math.max(ag.m, Math.hypot(dx, dy)); m.cam = { x: lim(ag.cx - dx / m.Z, -2150, 2150), y: lim(ag.cy - dy / m.Z, -1950, 1250) }; mostrar(cerca(m.cam.x, m.cam.y)); pedir() });
      n.addEventListener('pointerup', ev => { if (!ag) return; const t = ag.m < 6; ag = null; if (!lista.length) return; if (t) { const b = cv.getBoundingClientRect(); mostrar(cerca(m.cam.x + (ev.clientX - b.left - m.foco[0]) / m.Z, m.cam.y + (ev.clientY - b.top - m.foco[1]) / m.Z)) } volar(m.act) });
      n.addEventListener('pointercancel', () => { ag = null; m.act && volar(m.act) });
    }
    const salto = s => { const p = lista[(lista.indexOf(m.act) + s + lista.length) % lista.length]; mostrar(p); volar(p) }; $('.barrio .ant').onclick = () => salto(-1); $('.barrio .sig').onclick = () => salto(1);
    pon(); llenar(); filtrar(true);
  }, { rootMargin: '500px' }).observe($('.mapa'));
}
