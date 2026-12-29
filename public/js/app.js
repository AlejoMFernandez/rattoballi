import { crearMapa } from './mapa.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches, S = window.SITIO;

/* entradas al bajar */
const io = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { x.target.classList.add('visto'); io.unobserve(x.target) } }), { threshold: .12 });
$$('.rv').forEach(n => io.observe(n));

/* telón: las tres franjas del cartel pasan al cambiar de página o de sección */
const raiz = document.documentElement, espera = ms => new Promise(s => setTimeout(s, ms));
if (raiz.classList.contains('llega')) setTimeout(() => raiz.classList.remove('llega'), 900);
addEventListener('pageshow', ev => { if (ev.persisted) raiz.classList.remove('tapa', 'llega') });
async function irA(url) {
  const u = new URL(url, location.href), misma = u.pathname === location.pathname && u.search === location.search && u.hash; if (raiz.classList.contains('tapa')) return;
  if (quieto) { location.href = u.href; return }
  raiz.classList.remove('llega'); raiz.classList.add('tapa'); await espera(380);
  if (!misma) { try { sessionStorage.telon = 1 } catch { } location.href = u.href; setTimeout(() => raiz.classList.remove('tapa'), 4000); return }
  if (location.hash !== u.hash) history.pushState(null, '', u.hash); const d = document.getElementById(u.hash.slice(1)); d?.scrollIntoView({ behavior: 'instant' }); $$('.rv', d || document).forEach(n => n.classList.add('visto'));
  raiz.classList.add('llega'); raiz.classList.remove('tapa'); await espera(700); raiz.classList.remove('llega');
}
document.addEventListener('click', ev => {
  const a = ev.target.closest?.('a[href]'); if (!a || ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || a.target || a.origin !== location.origin || a.classList.contains('saltar')) return;
  ev.preventDefault(); if (a.hasAttribute('data-volver') && document.referrer.startsWith(location.origin + a.pathname)) return irA(document.referrer); irA(a.href);
});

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

/* mapas de la oficina y de cada propiedad */
const im = new IntersectionObserver(l => l.forEach(async x => {
  if (!x.isIntersecting) return; im.unobserve(x.target); const of = x.target.dataset.punto === 'oficina', c = M => of ? M.D.oficina : x.target.dataset.punto.split(',').map(Number), z = of ? 1.15 : 1;
  await crearMapa(x.target, { oficina: of, alEmpezar(M) { if (!of) M.punto = c(M); M.ir(...c(M), z, true) }, alVolver: M => M.ir(...c(M), z) });
}), { rootMargin: '400px' });
$$('canvas[data-punto]').forEach(c => im.observe(c));

/* listado */
const fl = $('[data-filtros]');
if (fl) {
  const g = $('.lis .grilla'), F = $$('.ficha', g), q = new URLSearchParams(location.search);
  for (const s of $$('select', fl)) { if (s.hasAttribute('data-ir')) { s.onchange = () => irA(s.value + (fl.tipo.value ? '?tipo=' + encodeURIComponent(fl.tipo.value) : '')); continue } const v = q.get(s.name); if (v && [...s.options].some(o => o.value === v)) s.value = v; s.onchange = filtrar }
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

/* fotos: una tira que se desliza. Cada foto tiene su lugar, así nunca se pisan ni se duplican */
function carrusel(caja, alCambiar) {
  const T = $('.tira', caja), F = $$('.foto', T); let i = 0, q = 0;
  const cerca = () => [i - 1, i + 1, i + 2].forEach(k => { const im = F[k] && $('img', F[k]); if (im) im.loading = 'eager' });
  const aviso = n => { if (n === i) return; i = n; cerca(); alCambiar(i) };
  // con flechas o miniaturas cambia de una, cuando la foto nueva ya cargó; con el dedo se desliza natural
  const ir = n => { n = (n + F.length) % F.length; const im = $('img', F[n]); im.loading = 'eager'; aviso(n); fijo = true; const yo = ++q; Promise.race([im.decode().catch(() => { }), new Promise(s => setTimeout(s, 900))]).then(() => { if (yo !== q) return; T.scrollTo({ left: n * T.clientWidth, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(() => { if (yo === q) fijo = false })) }) };
  let fijo = false; T.addEventListener('scroll', () => { if (!fijo) aviso(Math.round(T.scrollLeft / T.clientWidth)) }, { passive: true });
  $('.ant', caja) && ($('.ant', caja).onclick = () => ir(i - 1)); $('.sig', caja) && ($('.sig', caja).onclick = () => ir(i + 1));
  new ResizeObserver(() => T.scrollTo({ left: i * T.clientWidth, behavior: 'instant' })).observe(T); cerca();
  return { ir, get i() { return i } };
}
const pg = $('.pf-g .gal');
if (pg) {
  const F = $$('.foto', pg), v = $('.visor'), M = $$('.minis button'), num = i => $$('[data-n]').forEach(x => x.textContent = `Foto ${i + 1} de ${F.length}`); let g = null;
  const marcar = i => { num(i); M.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); const b = M[i], t = b?.parentElement; if (t) t.scrollTo({ left: b.offsetLeft - t.clientWidth / 2 + b.offsetWidth / 2, behavior: quieto ? 'instant' : 'smooth' }) };
  const c = carrusel(pg, marcar); M.forEach((b, k) => b.onclick = () => c.ir(k));
  const grande = i => {
    if (!g) { $('.tira', v).append(...F.map(f => { const d = document.createElement('div'); d.className = 'foto'; const im = $('img', f).cloneNode(); im.loading = 'lazy'; d.append(im); return d })); $$('.ant,.sig', v).forEach(b => b.hidden = F.length < 2) }
    abrir(v); g ??= carrusel(v, num); g.ir(i, true); num(i);
  };
  F.forEach((f, k) => f.onclick = () => grande(k)); $('[data-visor]').onclick = () => grande(c.i); v.addEventListener('close', () => { c.ir(g.i, true); marcar(g.i) });
  $('.tira', pg).addEventListener('keydown', ev => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); c.ir(c.i + (ev.key === 'ArrowRight' ? 1 : -1)) } });
  addEventListener('keydown', ev => { if (v.open && F.length > 1 && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) { ev.preventDefault(); g.ir(g.i + (ev.key === 'ArrowRight' ? 1 : -1)) } });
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
  form.addEventListener('submit', ev => { ev.preventDefault(); const u = new URLSearchParams(); if (form.tipo.value) u.set('tipo', form.tipo.value); if (form.zona.value && form.dataset.n !== '0') u.set('zona', form.zona.value); irA((op === 'Venta' ? '/venta' : '/alquiler') + (u.size ? '?' + u : '')) });
  new ResizeObserver(ajustar).observe($('.rojo')); document.fonts.ready.then(ajustar);
  setTimeout(() => document.documentElement.classList.remove('con-intro'), 3000);
  const datos = fetch('/datos/mapa.json').then(r => r.json()).then(d => { D = d; llenarA(); return d });

  /* el barrio con sus propiedades */
  new IntersectionObserver(async (l, ob) => {
    if (!l[0].isIntersecting) return; ob.disconnect(); const { props } = await datos, caja = $('.mapa'), cv = $('canvas', caja), T = $('#tipo2'), Zs = $('#zona2'), g = $('.globo', caja); let mop = op, lista = [], grupo = null, n = 0, fijo = false, sale = 0;
    const cerrar = () => { grupo = null; fijo = false; g.hidden = true; m.act = null; m.pintar() };
    const ubicar = () => { if (!grupo) return; const [x, y] = m.pantalla(m.act.xy), w = g.offsetWidth, h = g.offsetHeight, W = caja.clientWidth, H = caja.clientHeight; if (x < -30 || x > W + 30 || y < -30 || y > H + 30) return cerrar(); const izq = x + 24 + w > W - 10, px = innerWidth < 768 ? (W - w) / 2 : izq ? Math.max(10, x - 24 - w) : x + 24, py = innerWidth < 768 ? (y > h + 34 ? y - h - 24 : y + 24) : y - h / 2; g.style.transform = `translate(${Math.round(px)}px,${Math.round(Math.max(10, Math.min(H - h - 10, py)))}px)` };
    const ver = () => { const p = grupo[n]; m.act = p; const i = $('img', g); i.src = p.f; i.alt = `${p.tipo} en ${p.loc}`; $('a', g).href = p.u; $('strong', g).textContent = p.pr; $('b', g).textContent = p.tipo + (p.amb ? ', ' + p.amb : ''); $('.g-dir', g).textContent = [p.calle, p.loc].filter(Boolean).join(', '); $('.g-mas', g).hidden = grupo.length < 2; $('.g-n', g).textContent = `${n + 1} de ${grupo.length}`; g.hidden = false; ubicar(); m.pintar() };
    const abrirG = l => { if (grupo && l.length === grupo.length && l.every(p => grupo.includes(p))) return; grupo = l; n = 0; ver() };
    const irse = () => { clearTimeout(sale); sale = setTimeout(() => { if (!fijo) cerrar() }, 260) };
    const m = await crearMapa(cv, {
      alEmpezar: M => setTimeout(() => filtrar(true)), alVolver: () => { cerrar(); inicio() }, alPintar: () => ubicar(),
      alPasar(q) { if (fijo) return; if (q) { clearTimeout(sale); abrirG(q.l) } else if (grupo) irse() },
      alTocar(q, M, con) {
        if (!q) return cerrar(); const xs = q.l.map(p => p.xy), junto = Math.max(...xs.map(a => Math.hypot(a[0] - xs[0][0], a[1] - xs[0][1]))) * 2.6 < 26;
        if (q.l.length > 1 && !junto) { cerrar(); const c = [0, 1].map(k => xs.reduce((s, a) => s + a[k], 0) / xs.length); return M.ir(...c, M.cam.z * 2.1) }
        if (con === 'mouse' && q.l.length === 1) { irA(q.l[0].u); return } fijo = true; clearTimeout(sale); abrirG(q.l);
      }
    });
    g.onpointerenter = () => clearTimeout(sale); g.onpointerleave = ev => ev.pointerType === 'mouse' && irse(); cv.addEventListener('pointerleave', ev => ev.pointerType === 'mouse' && irse()); $('.g-x', g).onclick = cerrar;
    $('.g-a', g).onclick = () => { n = (n - 1 + grupo.length) % grupo.length; ver() }; $('.g-s', g).onclick = () => { n = (n + 1) % grupo.length; ver() };
    addEventListener('keydown', ev => ev.key === 'Escape' && grupo && cerrar());
    // arranca mostrando el barrio; con una zona elegida, encuadra esa zona
    const inicio = ya => { const c = m.D.oficina, cer = lista.filter(p => Math.hypot(p.xy[0] - c[0], p.xy[1] - c[1]) < 1150); m.encuadrar(Zs.value || T.value || cer.length < 4 ? lista : cer, ya) };
    const llenar = () => { const l = props.filter(p => p.op === mop); opciones(T, 'tipo', l, 'Todos', T.value); opciones(Zs, 'loc', l, 'Todas', Zs.value) };
    const filtrar = ini => { cerrar(); lista = props.filter(p => p.op === mop && (!T.value || p.tipo === T.value) && (!Zs.value || p.loc === Zs.value)); m.props = lista; $('.m-n', caja).textContent = lista.length ? `${lista.length} en el mapa` : 'Nada con esos filtros. Probá otra zona o tipo.'; m.pintar(); inicio(ini === true) };
    const B = $$('.franja .quiero button'), pon = () => B.forEach(b => b.setAttribute('aria-pressed', b.dataset.op === mop)); B.forEach(b => b.onclick = () => { mop = b.dataset.op; pon(); llenar(); filtrar() }); T.onchange = Zs.onchange = filtrar;
    pon(); llenar();
  }, { rootMargin: '500px' }).observe($('.mapa'));
}
