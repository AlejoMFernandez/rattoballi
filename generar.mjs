// Genera la web a partir de datos/propiedades.json. Uso: node generar.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { dirname } from 'node:path';

const C = JSON.parse(readFileSync('datos/sitio.json', 'utf8'));
const SAL = 'public/', V = C.version, BASE = JSON.parse(readFileSync('public/admin/base.json', 'utf8')), hecha = new Date().toISOString();
/* Con la base conectada los datos salen del panel. Si la base no responde se corta acá y queda la web anterior. */
let P;
if (BASE.url) {
  const traer = async r => { const x = await fetch(BASE.url + '/rest/v1/' + r, { headers: { apikey: BASE.key }, signal: AbortSignal.timeout(20000) }); if (!x.ok) throw Error(`La base respondió ${x.status}: ${await x.text()}`); return x.json() };
  P = await traer('propiedades?select=id,cod,op,tipo,amb,calle,altura,loc,partido,lat,lng,moneda,precio,expensas,ajuste,m2,terreno,dorm,banos,toil,coch,antig,servicios,texto,nota,video,fotos,og,estado,destacada&order=id.desc&limit=1000');
  if (!P.length) throw Error('La base no devolvió propiedades'); const a = (await traer('ajustes?select=datos'))[0]?.datos || {};
  for (const k of ['whatsapp', 'horario', 'aviso']) if (a[k] !== undefined) C[k] = a[k];
} else P = JSON.parse(readFileSync('datos/propiedades.json', 'utf8'));
for (const p of P) { const t = C.tapas[p.id]; p.fotos = p.fotos.map(f => Array.isArray(f) ? { s: `/fotos/${p.id}/${f[0]}.webp`, m: `/fotos/${p.id}/m${f[0]}.webp`, w: f[1], h: f[2] } : f); if (t && !BASE.url) p.fotos.sort((a, b) => b.s.endsWith(`/${t}.webp`) - a.s.endsWith(`/${t}.webp`)) }
/* Las fotos cargadas en el panel se copian a la web. Así la web se ve completa aunque la base esté pausada o caída. */
if (BASE.url) {
  const raiz = BASE.url + '/storage/v1/object/public/fotos/', guarda = 'node_modules/.cache/fotos/', cola = new Map();
  const local = u => { if (!u?.startsWith(raiz)) return u; const n = u.slice(raiz.length); if (!/^\d+\/[\w.-]+$/.test(n)) return u; cola.set(n, u); return '/fotos/' + n };
  for (const p of P) { p.fotos = p.fotos.map(f => ({ ...f, s: local(f.s), m: local(f.m) })); p.og = local(p.og) }
  const l = [...cola], mal = []; let nuevas = 0;
  await Promise.all(Array.from({ length: 12 }, async () => { for (let x; x = l.pop();) { const [n, u] = x; try { if (!existsSync(guarda + n)) { const q = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (!q.ok) throw Error(q.status); mkdirSync(dirname(guarda + n), { recursive: true }); writeFileSync(guarda + n, Buffer.from(await q.arrayBuffer())); nuevas++ } mkdirSync(dirname(SAL + 'fotos/' + n), { recursive: true }); copyFileSync(guarda + n, SAL + 'fotos/' + n) } catch (er) { mal.push(n); console.warn('foto sin copiar', n, er.message) } } }));
  const vuelve = u => u?.startsWith('/fotos/') && mal.includes(u.slice(7)) ? raiz + u.slice(7) : u; if (mal.length) for (const p of P) { p.fotos = p.fotos.map(f => ({ ...f, s: vuelve(f.s), m: vuelve(f.m) })); p.og = vuelve(p.og) }
  console.log(`${cola.size} fotos del panel, ${nuevas} bajadas ahora`);
}
mkdirSync(SAL + 'admin', { recursive: true });
writeFileSync(SAL + 'admin/practica.json', JSON.stringify({ props: P.map(({ ml, estado, ...p }) => ({ toil: null, ...p, portales: ml ? { ml: { ref: ml, estado: 'publicada' } } : {}, og: '', estado: 'publicada', destacada: false, quien: '', privado: { numero: '', piso: '', dueno: '', tel: '', llaves: '', notas: '', historial: [] } })), ajustes: { whatsapp: C.whatsapp, horario: C.horario, aviso: '' } }));
const absU = u => u.startsWith('http') ? u : C.dominio + u;
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const mil = n => Math.round(n).toLocaleString('es-AR');
const escribir = (r, t) => { mkdirSync(dirname(SAL + r), { recursive: true }); writeFileSync(SAL + r, t) };
const LA = -34.590014, LO = -58.5718489;
const xy = (a, b) => [Math.round((b - LO) * 111320 * Math.cos(LA * Math.PI / 180) / 1.25), Math.round(-(a - LA) * 111320 / 1.25)];

/* datos que se calculan */
for (const p of P) {
  const amb = p.amb === '1' ? 'monoambiente' : p.amb ? `${p.amb.replace('+', ' o más')} ambientes` : '';
  p.ambTxt = amb;
  p.nombre = `${p.tipo}${amb ? (p.amb === '1' ? ' ' : ' de ') + amb : ''} en ${p.loc}`;
  p.url = `/propiedad/${slug(p.nombre)}-${p.id}`;
  p.dir = [p.calle && p.calle + (p.altura ? ` al ${p.altura}` : ''), p.loc].filter(Boolean).join(', ');
  p.precioTxt = p.precio ? (p.moneda === 'USD' ? 'USD ' : '$ ') + mil(p.precio) : 'Consultar precio';
  p.tapa = p.fotos[0]?.m || null;
}
const recientes = [...P].sort((a, b) => b.id - a.id), primero = [...recientes].sort((a, b) => (b.destacada || 0) - (a.destacada || 0));
const wa = t => `https://wa.me/${C.whatsapp}?text=${encodeURIComponent(t)}`;

const btn = (t, h, c = '', x = '') => `<a class="btn ${c}" href="${e(h)}" ${x}><span>${t}</span></a>`;
const ficha = (p, carga = 'lazy') => `<a class="ficha" href="${p.url}" data-op="${p.op}" data-tipo="${e(p.tipo)}" data-loc="${e(p.loc)}" data-amb="${parseInt(p.amb) || 0}" data-precio="${p.precio * (p.moneda === 'USD' ? C.dolarOrden : 1)}" data-id="${p.id}">
<span class="marco">${p.tapa ? `<img src="${e(p.tapa)}" alt="${e(p.nombre)}" width="560" height="420" loading="${carga}" decoding="async">` : `<span class="sinfoto"><img src="/img/logo.svg" alt="" width="1044" height="253"><small>Fotos en camino</small></span>`}${p.estado === 'reservada' ? '<span class="reservada">Reservada</span>' : ''}</span>
<span class="fic-t"><em>${p.op}</em><strong>${p.precioTxt}</strong><b>${e(p.tipo)}${p.ambTxt ? ', ' + p.ambTxt : ''}</b><span>${e(p.dir)}</span></span></a>`;

function pagina({ ruta, titulo, desc, cuerpo, clase = '', og = '/img/og.jpg', ld = [], pre = '', js = '' }) {
  const abs = C.dominio + (ruta === '/' ? '/' : ruta);
  const ogAbs = og.startsWith('http') ? og : (C.publicada ? C.dominio : C.prueba) + og + '?v=' + V;
  escribir(ruta === '/' ? 'index.html' : ruta.slice(1) + '.html', `<!DOCTYPE html>
<html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${e(titulo)}</title><meta name="description" content="${e(desc)}">
<link rel="canonical" href="${abs}">${C.publicada ? '' : '<meta name="robots" content="noindex">'}
<meta property="og:type" content="website"><meta property="og:site_name" content="Carlos J. Rattoballi"><meta property="og:locale" content="es_AR"><meta property="og:url" content="${(C.publicada ? C.dominio : C.prueba) + (ruta === '/' ? '/' : ruta)}">
<meta property="og:title" content="${e(titulo)}"><meta property="og:description" content="${e(desc)}"><meta property="og:image" content="${ogAbs}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/icono.svg?v=2" type="image/svg+xml"><meta name="theme-color" content="#1A306C">
<link rel="preload" href="/fonts/caslon.woff2" as="font" type="font/woff2" crossorigin>${pre}
<link rel="stylesheet" href="/estilo.css?v=${V}">
<script>document.documentElement.classList.add('js');try{if(sessionStorage.telon){sessionStorage.removeItem('telon');document.documentElement.classList.add('llega')}}catch(e){}${ruta === '/' ? `;try{if(!matchMedia('(prefers-reduced-motion:reduce)').matches&&!sessionStorage.vio&&!location.hash&&!document.documentElement.classList.contains('llega')){document.documentElement.classList.add('con-intro');sessionStorage.vio=1}}catch(e){}` : ''}</script>
${ld.map(l => `<script type="application/ld+json">${JSON.stringify(l).replace(/</g, '\\u003c')}</script>`).join('')}
</head><body class="${clase}">
<a class="saltar" href="#contenido">Ir al contenido</a><div class="telon" aria-hidden="true"><i></i><i><img src="/img/logo.svg" alt="" width="1044" height="253"></i><i></i></div>
${ruta === '/' ? '<div class="intro" aria-hidden="true"><svg viewBox="0 0 250 236"><rect class="i1" x="10" y="10" width="156" height="157"/><rect class="i2" x="84" y="75" width="151" height="151"/></svg></div>' : ''}
<header class="tope"><a class="logo" href="/"><img src="/img/logo.svg" alt="Carlos J. Rattoballi, inicio" width="1044" height="253"></a>
<nav class="nav-l" aria-label="Principal"><a href="/venta"${ruta.startsWith('/venta') ? ' aria-current="page"' : ''}>Comprar</a><a href="/alquiler"${ruta.startsWith('/alquiler') ? ' aria-current="page"' : ''}>Alquilar</a><a href="/#tasar" data-abre="tasar">Tasar</a><a href="/#familia">Nosotros</a><a href="/#donde">Contacto</a></nav>
<button type="button" class="abre-menu" aria-expanded="false" aria-controls="menu"><svg viewBox="0 0 250 236" aria-hidden="true"><rect x="14" y="14" width="150" height="150"/><rect x="84" y="74" width="150" height="150"/></svg>Menú</button></header>
${C.aviso ? `<p class="aviso-web">${e(C.aviso)}</p>` : ''}<dialog class="menu" id="menu" aria-label="Menú"><button type="button" class="cerrar" aria-label="Cerrar menú">×</button><nav><a href="/venta">Comprar</a><a href="/alquiler">Alquilar</a><a href="/#tasar" data-abre="tasar">Tasar</a><a href="/#familia">Nosotros</a><a href="/#donde">Contacto</a></nav><p><a href="tel:+541148442536">4844-2536</a> · <a href="${wa('Hola, quiero hacer una consulta.')}">WhatsApp</a></p></dialog>
<main id="contenido">${cuerpo}</main>
<footer class="pie"><div class="pie-g"><div class="pie-logo"><img src="/img/logo.svg" alt="Carlos J. Rattoballi" width="1044" height="253" loading="lazy"></div>
<div><h2>Propiedades</h2><a href="/venta">Venta</a><a href="/alquiler">Alquiler</a>${zonas('Venta').slice(0, 4).map(z => `<a href="/venta/${slug(z[0])}">Venta en ${e(z[0])}</a>`).join('')}</div>
<div><h2>La oficina</h2><a href="${C.mapa}" target="_blank" rel="noopener">${C.direccion}</a><a href="tel:+541148442536">4844-2536</a><a href="tel:+541148440453">4844-0453</a><a href="mailto:${C.mail}">${C.mail.replace("@","<wbr>@")}</a></div>
<div><h2>Redes</h2><a href="${C.instagram}" target="_blank" rel="noopener">Instagram</a><a href="${C.facebook}" target="_blank" rel="noopener">Facebook</a><a href="${wa('Hola, quiero hacer una consulta.')}">WhatsApp</a></div></div>
<p class="legal">Carlos J. Rattoballi, agente inmobiliario. Col. S. M. 1763.</p>
<p class="credito">Sitio desarrollado por <a href="https://alejomfernandez.com.ar" target="_blank" rel="noopener">Alejo Martín Fernández</a></p></footer>
<dialog class="hoja" id="tasar" aria-labelledby="t-tasar"><button type="button" class="cerrar" aria-label="Cerrar">×</button><h2 id="t-tasar">Tasá tu propiedad</h2><p>Dejanos los datos y seguimos por WhatsApp.</p>
<form data-wa="tasacion" autocomplete="on"><label>Tu nombre<input name="nombre" required autocomplete="name"></label><div class="dos"><label>Tipo<select name="tipo"><option>Casa</option><option>Departamento</option><option>PH</option><option>Dúplex</option><option>Local</option><option>Lote</option><option>Galpón</option><option>Otro</option></select></label><label>Ambientes<select name="ambientes"><option value="">No aplica</option><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5 o más</option></select></label></div><label>Dirección<input name="direccion" required autocomplete="street-address"></label><label>Localidad<input name="localidad" required value="Villa Bosch"></label><label>Algo que quieras contarnos<textarea name="mensaje" rows="3"></textarea></label><button class="btn" type="submit"><span>Seguir por WhatsApp</span></button></form></dialog>
<script>window.SITIO={wa:"${C.whatsapp}",horario:${JSON.stringify(C.horario)}}</script>
<script type="module" src="/js/app.js?v=${V}"></script>${js}
</body></html>`);
}
function zonas(op) { const m = {}; P.filter(p => p.op === op).forEach(p => m[p.loc] = (m[p.loc] || 0) + 1); return Object.entries(m).sort((a, b) => b[1] - a[1]) }
const tipos = op => { const m = {}; P.filter(p => p.op === op).forEach(p => m[p.tipo] = (m[p.tipo] || 0) + 1); return Object.entries(m).sort((a, b) => b[1] - a[1]) };
const opc = (l, sel, todos) => `<option value="">${todos}</option>` + l.map(x => `<option${x[0] === sel ? ' selected' : ''}>${e(x[0])}</option>`).join('');

/* limpiar lo generado antes */
for (const d of ['propiedad', 'venta', 'alquiler']) if (existsSync(SAL + d)) rmSync(SAL + d, { recursive: true });

const negocio = { '@context': 'https://schema.org', '@type': 'RealEstateAgent', '@id': C.dominio + '/#inmobiliaria', name: 'Carlos J. Rattoballi, agente inmobiliario', url: C.dominio + '/', image: C.dominio + '/img/og.jpg', logo: C.dominio + '/img/logo.svg', telephone: '+54 11 4844-2536', email: C.mail, address: { '@type': 'PostalAddress', streetAddress: 'Santos Vega 5707', addressLocality: 'Villa Bosch', addressRegion: 'Buenos Aires', postalCode: 'B1682AIA', addressCountry: 'AR' }, geo: { '@type': 'GeoCoordinates', latitude: C.lat, longitude: C.lng }, areaServed: ['Villa Bosch', 'Martín Coronado', 'Caseros', 'Loma Hermosa', 'Billinghurst', 'San Martín'], openingHoursSpecification: C.horario.map(h => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: h[0], closes: h[1] })), sameAs: [C.instagram, C.facebook] };
const nv = P.filter(p => p.op === 'Venta').length, na = P.length - nv;

/* portada */
const foto = (f, n, on) => `<picture><source media="(max-width:767px)" srcset="/img/${n}-m.webp" width="640" height="1010"><img data-f="${f}"${on ? ' class="on" fetchpriority="high"' : ' loading="lazy"'} src="/img/${n}.webp" alt="" width="1290" height="968"></picture>`;
pagina({
  ruta: '/', clase: 'inicio', titulo: 'Inmobiliaria en Villa Bosch | Carlos J. Rattoballi', desc: 'Casas, departamentos y PH en venta y alquiler en Villa Bosch, Martín Coronado y Caseros. Tasaciones. Más de 30 años en el barrio.', ld: [negocio],
  pre: '<link rel="preload" as="image" href="/img/parque-m.webp" media="(max-width:767px)"><link rel="preload" as="image" href="/img/parque.webp" media="(min-width:768px)">',
  cuerpo: `
<section class="cartel-hero"><div class="fotos" aria-hidden="true">${foto('Venta', 'parque', 1)}${foto('Alquiler', 'balcon2')}${foto('Tasar', 'frente')}</div>
<div class="cartel"><i class="t t1"></i><i class="t t2"></i><div class="azul"><h1>Experiencia que tiene raíces<span class="oculto">. Inmobiliaria en Villa Bosch</span></h1></div>
<form class="blanco" action="/venta" method="get" data-buscador><div class="quiero" role="group" aria-label="Qué querés hacer"><button type="button" data-op="Venta" aria-pressed="true">Comprar</button><button type="button" data-op="Alquiler" aria-pressed="false">Alquilar</button><button type="button" data-op="Tasar" aria-pressed="false">Tasar</button></div>
<div class="busca"><label>Tipo<select id="tipo" name="tipo">${opc(tipos('Venta'), '', 'Todos')}</select></label><label>Zona<select id="zona" name="zona">${opc(zonas('Venta'), '', 'Todas')}</select></label><button class="btn" type="submit"><span id="cuantas">Ver ${nv} propiedades</span></button></div>
<div class="tasa" hidden><p>¿Querés saber cuánto vale tu propiedad?</p><button type="button" class="btn" data-abre="tasar"><span>Pedir tasación</span></button></div></form>
<div class="rojo" aria-hidden="true"><b id="palabra">VENDE</b></div></div></section>

<section class="barrio" id="barrio"><div class="cabeza"><h2>Buscá en el mapa.</h2><p class="con-mouse">Cada cuadrado es una propiedad. Pasá el mouse para verla.</p><p class="con-dedo">Cada cuadrado es una propiedad. Tocalo para verla.</p></div>
<div class="mapa"><canvas aria-label="Mapa de Villa Bosch y alrededores con las propiedades publicadas. También están en los listados de venta y alquiler."></canvas><span class="m-n" aria-live="polite"></span>
<div class="globo" hidden><a href="/venta"><img alt="" width="560" height="420"><span class="g-t"><strong></strong><b></b><span class="g-dir"></span></span></a><button type="button" class="g-x" aria-label="Cerrar">×</button><div class="g-mas"><button type="button" class="g-a" aria-label="Anterior en este punto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg></button><span class="g-n"></span><button type="button" class="g-s" aria-label="Siguiente en este punto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg></button></div></div>
<small class="osm">Calles: © colaboradores de OpenStreetMap</small></div>
<div class="franja"><div class="quiero" role="group" aria-label="Operación"><button type="button" data-op="Venta" aria-pressed="true">Comprar</button><button type="button" data-op="Alquiler" aria-pressed="false">Alquilar</button></div><label>Tipo<select id="tipo2"></select></label><label>Zona<select id="zona2"></select></label></div></section>

<section class="sec nuevas" id="nuevas"><div class="sec-t rv"><h2>${P.some(p => p.destacada) ? 'Destacadas' : 'Recién llegadas'}</h2><p><a class="lnk" href="/venta">${nv} en venta</a><a class="lnk" href="/alquiler">${na} en alquiler</a></p></div><div class="grilla fila rv">${primero.filter(p => p.tapa && (p.destacada || !C.noDestacar.includes(p.id))).slice(0, 6).map(p => ficha(p)).join('')}</div></section>

<section class="tasar-sec" id="tasa-sec"><img src="/img/casa.webp" alt="Casa de ladrillo de dos plantas, con jardín al frente" width="1290" height="967" loading="lazy"><div class="placa rv"><h2>¿Cuánto vale tu propiedad?</h2><p>Contanos dónde está y cómo es. Seguimos por WhatsApp.</p><button type="button" class="btn" data-abre="tasar"><span>Pedir tasación</span></button></div></section>

<section class="sec familia" id="familia"><div class="fam-t rv"><h2>Una familia del barrio</h2><p class="grande">«Villa Bosch, mi país: el lugar que hace más de 60 años mis padres, comerciantes, y hoy mi familia y yo, vimos crecer, y al que quiero tanto.»</p><p>Nuestra oficina está en el centro comercial de Villa Bosch. Queremos darles a nuestros vecinos el mejor servicio y acompañarlos en cada decisión.</p><p class="firma">Carlos J. Rattoballi, agente inmobiliario</p></div>
<figure class="local rv"><img src="/img/frente.webp" alt="Frente de la oficina de Carlos J. Rattoballi en Santos Vega 5707, Villa Bosch" width="1500" height="1500" loading="lazy"></figure></section>

<section class="ofi" id="donde"><div class="ofi-t rv"><h2>Dónde estamos</h2><p class="estado" data-estado></p><dl><dt>Dirección</dt><dd>${C.direccion}</dd><dt>Lunes a viernes</dt><dd>${C.horario.map(h => h.map(x => x.replace(/^0/, '').replace(':00', '')).join(' a ')).join(' y ')}</dd><dt>Sábado y domingo</dt><dd>Cerrado</dd><dt>Teléfonos</dt><dd><a href="tel:+541148442536">4844-2536</a> y <a href="tel:+541148440453">4844-0453</a></dd></dl><div class="botones">${btn('Escribir por WhatsApp', wa('Hola, quiero hacer una consulta.'))}${btn('Cómo llegar', C.mapa, 'claro', 'target="_blank" rel="noopener"')}</div></div>
<div class="donde-m"><canvas data-punto="oficina" role="img" aria-label="Mapa con la oficina en Santos Vega 5707"></canvas><small class="osm">© colaboradores de OpenStreetMap</small></div></section>`
});

/* listados */
function listado(op, zona) {
  const l = recientes.filter(p => p.op === op && (!zona || p.loc === zona)), pal = op === 'Venta' ? 'venta' : 'alquiler';
  const h = `Propiedades en ${pal}${zona ? ' en ' + zona : ''}`, t = [...new Set(l.map(p => p.tipo))].slice(0, 3).join(', ');
  pagina({
    ruta: `/${pal}${zona ? '/' + slug(zona) : ''}`, clase: 'lista', titulo: `${h} | Rattoballi`, desc: `${l.length} ${l.length === 1 ? 'propiedad' : 'propiedades'} en ${pal}${zona ? ' en ' + zona : ' en Villa Bosch, Martín Coronado, Caseros y alrededores'}: ${t.toLowerCase()} y más, con fotos y precio.`,
    ld: [{ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: l.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: C.dominio + p.url, name: p.nombre })) }],
    cuerpo: `<div class="lis-cab"><h1>${op === 'Venta' ? 'En venta' : 'En alquiler'}${zona ? `<span class="oculto"> en ${e(zona)}</span>` : ''}</h1></div>
<form class="filtros" data-filtros data-op="${op}"><div class="quiero"><a href="/venta"${op === 'Venta' ? ' aria-current="true"' : ''}>Comprar</a><a href="/alquiler"${op === 'Alquiler' ? ' aria-current="true"' : ''}>Alquilar</a></div>
<label>Tipo<select name="tipo">${opc(tipos(op).filter(x => l.some(p => p.tipo === x[0])), '', 'Todos')}</select></label>${zona ? `<label>Zona<select name="zona" data-ir><option value="/${pal}">Todas</option>${zonas(op).map(z => `<option value="/${pal}/${slug(z[0])}"${z[0] === zona ? ' selected' : ''}>${e(z[0])}</option>`).join('')}</select></label>` : `<label>Zona<select name="zona">${opc(zonas(op), '', 'Todas')}</select></label>`}
<label>Ambientes<select name="amb"><option value="">Todos</option><option>1</option><option>2</option><option>3</option><option>4</option><option value="5">5 o más</option></select></label><label>Ordenar<select name="orden"><option value="">Más nuevas</option><option value="menor">Menor precio</option><option value="mayor">Mayor precio</option></select></label></form>
<section class="sec lis"><p class="cuenta" data-cuenta aria-live="polite">${l.length} ${l.length === 1 ? 'propiedad' : 'propiedades'}</p><div class="grilla">${l.map((p, i) => ficha(p, i < 3 ? 'eager' : 'lazy')).join('')}</div><button type="button" class="btn mas" hidden><span>Ver más</span></button>
<div class="vacio" hidden><h2>No hay ninguna así por ahora</h2><p>Contanos qué buscás y te avisamos cuando entre una.</p>${btn('Contanos qué buscás', wa(`Hola, busco una propiedad en ${pal}. Les cuento:`))}</div></section>`
  });
}
for (const op of ['Venta', 'Alquiler']) { listado(op); zonas(op).forEach(z => listado(op, z[0])) }

/* una página por propiedad */
for (const p of P) {
  const F = p.fotos.map(f => ({ s: e(f.s), m: e(f.m), w: +f.w, h: +f.h }));
  const datos = [['Superficie cubierta', p.m2 && mil(p.m2) + ' m²'], [['Lote', 'Casa'].includes(p.tipo) ? 'Terreno' : 'Superficie total', p.terreno && mil(p.terreno) + ' m²'], ['Ambientes', parseInt(p.amb) > 0 && p.amb.replace('+', ' o más')], ['Dormitorios', p.dorm], ['Baños', p.banos], ['Toilettes', p.toil], ['Cocheras', p.coch], ['Antigüedad', p.antig && `${p.antig} ${p.antig === 1 ? 'año' : 'años'}`]].filter(x => x[1]);
  const texto = p.texto.split(/\n+/).map(t => t.trim().replace(/ +([,.;:])/g, '$1').replace(/\.\.+$/, '.')).filter(Boolean);
  const cerca = P.filter(q => q.id !== p.id && q.op === p.op && q.tapa).map(q => [((q.lat ?? 0) - (p.lat ?? C.lat)) ** 2 + ((q.lng ?? 0) - (p.lng ?? C.lng)) ** 2 + (q.tipo === p.tipo ? 0 : .0001), q]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]);
  const link = (C.publicada ? C.dominio : C.prueba) + p.url, pal = p.op === 'Venta' ? 'venta' : 'alquiler';
  pagina({
    ruta: p.url, clase: 'prop', og: p.og ? e(p.og) : existsSync(`${SAL}og/${p.id}.jpg`) ? `/og/${p.id}.jpg` : '/img/og.jpg',
    titulo: `${p.nombre}, en ${pal} | Rattoballi`, desc: `${p.precioTxt}. ${p.dir}. ${datos.map(d => d.join(': ')).slice(0, 4).join('. ')}.`,
    pre: F[0] ? `<link rel="preload" as="image" href="${F[0].s}">` : '',
    ld: [{ '@context': 'https://schema.org', '@type': 'RealEstateListing', name: p.nombre, url: C.dominio + p.url, image: p.fotos.slice(0, 6).map(f => absU(f.s)), description: texto.join(' ').slice(0, 500), offers: { '@type': 'Offer', price: p.precio, priceCurrency: p.moneda, availability: 'https://schema.org/InStock', businessFunction: 'http://purl.org/goodrelations/v1#' + (p.op === 'Venta' ? 'Sell' : 'LeaseOut'), offeredBy: { '@id': C.dominio + '/#inmobiliaria' } }, about: { '@type': 'Accommodation', address: { '@type': 'PostalAddress', streetAddress: p.calle, addressLocality: p.loc, addressRegion: 'Buenos Aires', addressCountry: 'AR' }, ...(p.lat ? { geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lng } } : {}) } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Inicio', '/'], [p.op, '/' + pal], [p.loc, `/${pal}/${slug(p.loc)}`], [p.nombre, p.url]].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: C.dominio + x[1] })) }],
    cuerpo: `<nav class="migas" aria-label="Volver"><a href="/${pal}" data-volver><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg>Volver a ${pal === 'venta' ? 'propiedades en venta' : 'alquileres'}</a></nav>
<div class="pf"><header class="pf-t"><h1>${e(p.nombre)}</h1><p class="dir">${e(p.dir)}</p>${p.estado === 'reservada' ? '<p class="reservada">Reservada</p>' : ''}</header>
<section class="pf-g" aria-label="Fotos">${F.length ? `<div class="gal"><div class="tira" tabindex="0" aria-label="Fotos de la propiedad">${F.map((x, i) => `<button type="button" class="foto" aria-label="Agrandar la foto ${i + 1} de ${F.length}"><img src="${x.s}" alt="${e(p.nombre)}, foto ${i + 1}" width="${x.w}" height="${x.h}" decoding="async" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></button>`).join('')}</div>
${F[1] ? `<button type="button" class="ant" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg></button><button type="button" class="sig" aria-label="Foto siguiente"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg></button>` : ''}</div>
<div class="gal-b"><span data-n aria-live="polite">Foto 1 de ${F.length}</span><button type="button" class="lnk" data-visor>Agrandar las fotos</button></div>
${F[1] ? `<div class="minis">${F.map((x, i) => `<button type="button" aria-label="Ver la foto ${i + 1}"${i ? '' : ' aria-current="true"'}><img src="${x.m}" alt="" width="${x.w}" height="${x.h}" loading="lazy" decoding="async"></button>`).join('')}</div>` : ''}` : `<div class="sinfoto grande"><img src="/img/logo.svg" alt="" width="1044" height="253"><p>Las fotos están en camino. Pedinoslas por WhatsApp.</p></div>`}</section>
<aside class="caja"><div class="precio"><span>${p.op}</span> <strong>${p.precioTxt}</strong>${p.expensas ? ` <span>Expensas: $ ${mil(p.expensas)}</span>` : ''}${p.ajuste ? ` <span>Ajuste: ${e(p.ajuste.toLowerCase().replace('ipc', 'IPC').replace('icl', 'ICL'))}</span>` : ''}</div>
${btn('Escribir por WhatsApp', wa(`Hola, me interesa esta propiedad: ${p.nombre} (código ${p.cod}). ${link}`))}${btn('Escribir por mail', `mailto:${C.mail}?subject=${encodeURIComponent(`Consulta por ${p.nombre} (código ${p.cod})`)}&body=${encodeURIComponent(`Hola, me interesa esta propiedad: ${p.nombre} (código ${p.cod}).\n${link}\n\n`)}`, 'claro')}<p class="mail">${C.mail.replace('@', '<wbr>@')}</p><a class="lnk" href="${e(wa(`Hola, quiero visitar esta propiedad: ${p.nombre} (código ${p.cod}). ${link}`))}">Pedir una visita</a><p class="cod">Código ${e(p.cod)}${p.nota ? `. ${e(p.nota)}` : ''}</p></aside>
<div class="pf-d">${/^https:\/\//.test(p.video || '') ? `<p><a class="lnk" href="${e(p.video)}" target="_blank" rel="noopener">Ver el video</a></p>` : ''}${datos.length ? `<h2>Datos</h2><dl class="datos">${datos.map(d => `<div><dt>${d[0]}</dt> <dd>${d[1]}</dd></div>`).join(' ')}</dl>` : ''}
${texto.length ? `<h2>Descripción</h2><div class="texto">${texto.map(t => `<p>${e(t)}</p>`).join('')}</div>` : ''}
${p.servicios.length ? `<h2>Qué tiene</h2><ul class="serv">${p.servicios.map(s => `<li>${e(s)}</li>`).join(' ')}</ul>` : ''}</div></div>
${p.lat && Math.abs(xy(p.lat, p.lng)[0]) < 2150 && xy(p.lat, p.lng)[1] > -2000 && xy(p.lat, p.lng)[1] < 1300 ? `<section class="pmapa"><canvas data-punto="${xy(p.lat, p.lng)}" role="img" aria-label="Mapa de la zona: ${e(p.dir)}"></canvas><p>${e(p.dir)}</p><small class="osm">© colaboradores de OpenStreetMap</small></section>` : ''}
<section class="sec cerca"><div class="sec-t"><h2>Cerca de acá</h2><p><a class="lnk" href="/${pal}">Ver todas</a></p></div><div class="grilla fila">${cerca.map(q => ficha(q)).join('')}</div></section>
<div class="barra"><span><strong>${p.precioTxt}</strong>${p.op}</span>${btn('Consultar', wa(`Hola, me interesa esta propiedad: ${p.nombre} (código ${p.cod}). ${link}`))}</div>
<dialog class="visor" aria-label="Fotos en grande"><div class="v-t"><span data-n></span><button type="button" class="cerrar">Cerrar</button></div><div class="gal"><div class="tira"></div><button type="button" class="ant" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg></button><button type="button" class="sig" aria-label="Foto siguiente"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg></button></div></dialog>`
  });
}

pagina({ ruta: '/404', clase: 'nada', titulo: 'No encontramos esa página | Rattoballi', desc: 'La página que buscás no está o la propiedad ya no se publica.', cuerpo: `<section class="sec"><h1>Esa propiedad ya no está publicada</h1><p>Puede que se haya vendido o alquilado. Mirá las que hay hoy.</p><div class="botones">${btn('Ver en venta', '/venta')}${btn('Ver en alquiler', '/alquiler', 'claro')}</div></section>`, js: `<script>{const i=location.pathname.match(/^\\/propiedad\\/.*?(\\d+)$/);if(i)fetch('/datos/ids.json').then(r=>r.json()).then(d=>{if(d[i[1]]&&d[i[1]]!==location.pathname)location.replace(d[i[1]])})}</script>` });
escribir('datos/ids.json', JSON.stringify(Object.fromEntries(P.map(p => [p.id, p.url])))); escribir('datos/version.json', JSON.stringify({ hecha }));

/* datos para el mapa y el buscador */
const enMapa = P.filter(p => p.lat).map(p => ({ id: p.id, op: p.op, tipo: p.tipo, amb: p.ambTxt, loc: p.loc, calle: p.calle, pr: p.precioTxt, u: p.url, f: p.tapa, xy: xy(p.lat, p.lng) })).filter(p => p.f && Math.abs(p.xy[0]) < 2150 && p.xy[1] > -2000 && p.xy[1] < 1300);
escribir('datos/mapa.json', JSON.stringify({ props: enMapa, cuenta: P.map(p => [p.op, p.tipo, p.loc]) }));

/* google y direcciones viejas */
const rutas = ['/', '/venta', '/alquiler', ...['Venta', 'Alquiler'].flatMap(op => zonas(op).map(z => `/${op.toLowerCase()}/${slug(z[0])}`)), ...P.map(p => p.url)];
escribir('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rutas.map(r => `<url><loc>${C.dominio + r}</loc></url>`).join('')}</urlset>`);
escribir('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${C.dominio}/sitemap.xml\n`);
const red = (source, destination, q) => ({ source, destination, permanent: C.publicada, ...(q ? { has: [{ type: 'query', key: q[0], value: q[1] }] } : {}) });
writeFileSync('vercel.json', JSON.stringify({
  cleanUrls: true, trailingSlash: false, framework: null, buildCommand: 'node generar.mjs', installCommand: '', outputDirectory: 'public', crons: [{ path: '/api/latido', schedule: '0 11 * * *' }],
  redirects: [...P.map(p => red('/detalle-item.php', p.url, ['item_id', `0*${p.id}`])), red('/detalle-item.php', '/venta'),
  ...['/busca_prop.php', '/propiedades.php'].flatMap(s => [red(s, '/alquiler', [s === '/busca_prop.php' ? 'tipo_operacion' : 'ope', s === '/busca_prop.php' ? 'Alquiler.*' : 'a']), red(s, '/venta')]),
  red('/index.php', '/'), red('/tasaciones.php', '/#tasar'), red('/contacto.php', '/#donde'), red('/result_emprendimientos.php', '/venta')],
  headers: [{ source: '/admin(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Cache-Control', value: 'no-cache' }] }, { source: '/datos/(.*)', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }, { source: '/(fotos|fonts|img|og)/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000' }] }]
}, null, 1));
console.log(`${P.length} propiedades, ${rutas.length} páginas`);
