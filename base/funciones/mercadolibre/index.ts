// Conexión con Mercado Libre. Corre en Supabase (Edge Function "mercadolibre", con verify_jwt apagado: la vuelta de Mercado Libre llega sin sesión y cada acción revisa el usuario acá).
// Claves que se cargan en Supabase, nunca en el repo: ML_APP_ID, ML_SECRETO, PANEL (https://.../admin), WEB (https://...), WHATSAPP opcional.
const env = (k: string) => Deno.env.get(k) || '', SB = env('SUPABASE_URL'), SR = env('SUPABASE_SERVICE_ROLE_KEY'), API = 'https://api.mercadolibre.com', VUELTA = `${SB}/functions/v1/mercadolibre`;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const json = (o: unknown, n = 200) => new Response(JSON.stringify(o), { status: n, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Aviso extends Error { }

/* ---- base de datos ---- */
async function sb(ruta: string, o: any = {}) { const r = await fetch(SB + ruta, { ...o, headers: { apikey: SR, Authorization: 'Bearer ' + SR, 'Content-Type': 'application/json', ...o.headers } }), t = await r.text(); if (!r.ok) throw Error(`base ${r.status} ${t}`); return t ? JSON.parse(t) : null }
const rpc = (f: string, b: unknown) => sb('/rest/v1/rpc/' + f, { method: 'POST', body: JSON.stringify(b) });
const leer = (k: string) => rpc('permiso_leer', { k }), guardar = (k: string, d: unknown) => rpc('permiso_guardar', { k, d });
const anotar = async (id: number, x: any) => (await sb('/rest/v1/portales?on_conflict=id,portal', { method: 'POST', body: JSON.stringify({ id, portal: 'ml', cuando: new Date().toISOString(), ...x }), headers: { Prefer: 'resolution=merge-duplicates,return=representation' } }))[0];
const aviso = async (id: number) => (await sb(`/rest/v1/portales?id=eq.${id}&portal=eq.ml&select=*`))[0];
async function esEquipo(auth: string) { if (!auth) return false; const r = await fetch(`${SB}/rest/v1/rpc/es_equipo`, { method: 'POST', body: '{}', headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: auth, 'Content-Type': 'application/json' } }); return r.ok && await r.json() === true }

/* ---- permiso de Mercado Libre ---- */
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), azar = () => b64(crypto.getRandomValues(new Uint8Array(32)));
async function token(b: Record<string, string>) { const r = await fetch(API + '/oauth/token', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: env('ML_APP_ID'), client_secret: env('ML_SECRETO'), ...b }) }), d = await r.json(); if (!r.ok) throw new Aviso(d.error === 'invalid_grant' ? 'El permiso venció. Hay que volver a conectar la cuenta en «Portales».' : 'Mercado Libre no dio el permiso. Probá conectar de nuevo.'); return { a: d.access_token, r: d.refresh_token, v: Date.now() + (d.expires_in - 300) * 1000, uid: d.user_id } }
let renueva: Promise<any> | null = null;
async function llave() { let p = await leer('ml'); if (!p?.a) throw new Aviso('Falta conectar la cuenta de Mercado Libre.'); if (p.v > Date.now()) return p; return await (renueva ??= (async () => { try { const n = await token({ grant_type: 'refresh_token', refresh_token: p.r }); await guardar('ml', n); return n } catch (er) { p = await leer('ml'); if (p.v > Date.now()) return p; throw er } })().finally(() => renueva = null)) }
async function ml(ruta: string, o: any = {}) {
  const k = await llave(), r = await fetch(API + ruta, { ...o, headers: { Authorization: 'Bearer ' + k.a, 'Content-Type': 'application/json' }, ...(o.body ? { body: JSON.stringify(o.body) } : {}) }), d = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('ml', r.status, ruta, JSON.stringify(d).slice(0, 900)); const er: any = new Aviso(explicar(d, r.status)); er.n = r.status; throw er } return d;
}
function explicar(d: any, n: number) {
  const t = JSON.stringify(d).toLowerCase(), c = (Array.isArray(d.cause) ? d.cause : []).filter((x: any) => x.type !== 'warning').map((x: any) => x.message).filter(Boolean)[0];
  if (/quota|package|listing_type.*(unavailable|not available)/.test(t)) return 'No quedan avisos libres en el plan de Mercado Libre.'; if (/seller_contact|phone/.test(t)) return 'Falta un teléfono de contacto válido.'; if (/location|neighborhood|city/.test(t)) return 'Mercado Libre no reconoce la localidad.'; if (/picture/.test(t)) return 'Mercado Libre rechazó alguna foto.'; if (/price/.test(t)) return 'Mercado Libre no acepta ese precio.';
  if (n === 429 || n >= 500) return 'Mercado Libre no responde ahora. Probá en unos minutos.'; if (n === 403) return 'La cuenta conectada no tiene permiso sobre ese aviso.'; return c ? 'Mercado Libre dice: ' + c : 'Mercado Libre rechazó el aviso.';
}

/* ---- armar el aviso ---- */
const llano = (s: string) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const TIPO: Record<string, string[]> = { Casa: ['casas'], 'Dúplex': ['casas'], Departamento: ['departamentos'], PH: ['ph'], Lote: ['terrenos y lotes', 'terrenos'], Local: ['locales'], 'Local con vivienda': ['locales'], Oficina: ['oficinas'], 'Galpón': ['depositos y galpones', 'galpones'], Cochera: ['cocheras'], 'Negocio especial': ['fondo de comercio', 'locales', 'otros inmuebles'] };
const memo = new Map<string, any>(), cat = async (id: string) => memo.get(id) ?? (memo.set(id, await ml('/categories/' + id)), memo.get(id));
/** La categoría final sale del árbol de Mercado Libre: Inmuebles > tipo > operación > propiedades individuales. */
async function categoria(p: any) {
  const hijos = (c: any) => c.children_categories || [], raiz = hijos(await cat('MLA1459')), t = (TIPO[p.tipo] || []).map(n => raiz.find((x: any) => llano(x.name) === n)).find(Boolean) || raiz.find((x: any) => /otros/.test(llano(x.name))); if (!t) throw new Aviso('Mercado Libre no tiene una categoría para ese tipo de propiedad.');
  let c = await cat(t.id); for (let i = 0; i < 3 && hijos(c).length; i++) { const h = hijos(c), s = h.find((x: any) => llano(x.name) === llano(p.op)) || h.find((x: any) => /individual/.test(llano(x.name))) || (h.length === 1 ? h[0] : null); if (!s) throw new Aviso('Mercado Libre no tiene una categoría para esa operación.'); c = await cat(s.id) } return c.id;
}
/** Solo se manda la localidad más chica que se reconozca: el resto lo completa Mercado Libre. */
async function lugar(p: any) {
  const k = 'lugar:' + llano(p.loc) + llano(p.partido); if (memo.has(k)) return memo.get(k); const pais = await ml('/classified_locations/countries/AR'), est = pais.states.filter((s: any) => /bs\.?\s?as|buenos aires|capital federal/.test(llano(s.name)));
  for (const s of est) { const cs = (await ml('/classified_locations/states/' + s.id)).cities || []; const orden = [...cs].sort((a: any, b: any) => +(llano(b.name) === llano(p.partido)) - +(llano(a.name) === llano(p.partido))); const d = orden.find((c: any) => llano(c.name) === llano(p.partido));
    if (d) { const b = ((await ml('/classified_locations/cities/' + d.id)).neighborhoods || []).find((x: any) => llano(x.name) === llano(p.loc)), r = b ? { neighborhood: { id: b.id } } : { city: { id: d.id } }; memo.set(k, r); return r } const c = cs.find((c: any) => llano(c.name) === llano(p.loc)); if (c) { const r = { city: { id: c.id } }; memo.set(k, r); return r } }
  throw new Aviso(`Mercado Libre no reconoce la localidad «${p.loc}».`);
}
const num = (n: any) => Math.round(Number(n)).toString();
async function atributos(p: any, c: string) {
  const def = await (memo.get('at:' + c) ?? ml(`/categories/${c}/attributes`)); memo.set('at:' + c, def); const hay = new Set(def.map((x: any) => x.id)), s = (x: string) => p.servicios.includes(x), total = p.terreno || p.m2, L: any[] = [];
  const v = (id: string, x: any) => { if (hay.has(id) && x !== null && x !== undefined && x !== '') L.push({ id, value_name: String(x) }) };
  v('ROOMS', parseInt(p.amb) || (p.dorm ? p.dorm + 1 : null)); v('BEDROOMS', p.dorm ?? (p.amb === '1' ? 0 : null)); v('FULL_BATHROOMS', p.banos); v('HALF_BATHROOMS', p.toil); v('PARKING_LOTS', p.coch ?? 0); v('COVERED_AREA', p.m2 ? num(p.m2) + ' m²' : null); v('TOTAL_AREA', total ? num(total) + ' m²' : null); v('PROPERTY_AGE', p.antig === null ? null : p.antig + ' años'); v('MAINTENANCE_FEE', p.expensas ? num(p.expensas) + ' ARS' : null);
  for (const [n, ids] of Object.entries({ 'Dormitorio en suite': ['HAS_BEDROOM_SUITE'], Patio: ['HAS_PATIO'], 'Jardín': ['HAS_GARDEN'], Terraza: ['HAS_TERRACE'], 'Balcón': ['HAS_BALCONY'], Pileta: ['HAS_SWIMMING_POOL'], Parrilla: ['HAS_GRILL'], Lavadero: ['HAS_LAUNDRY'], Ascensor: ['HAS_LIFT'], 'Calefacción': ['HAS_HEATING'], 'Aire acondicionado': ['HAS_AIR_CONDITIONING'], 'Gas natural': ['HAS_NATURAL_GAS'], 'Agua corriente': ['HAS_TAP_WATER'], 'Apto profesional': ['IS_SUITABLE_FOR_PROFESSIONAL_USE'], 'Acepta mascotas': ['IS_SUITABLE_FOR_PETS'] })) if (s(n)) ids.forEach(i => v(i, 'Sí'));
  const falta = def.filter((x: any) => x.tags?.required && !L.some(a => a.id === x.id)).map((x: any) => x.name); if (falta.length) throw new Aviso(`Mercado Libre pide completar: ${falta.join(', ')}.`); return L;
}
const titulo = (p: any) => { const a = p.amb === '1' ? 'monoambiente' : p.amb ? `${p.amb.replace('+', ' o más')} ambientes` : ''; return `${p.tipo} ${a ? a + ' ' : ''}en ${p.op === 'Venta' ? 'venta' : 'alquiler'} en ${p.loc}`.slice(0, 60).trim() };
const texto = (p: any) => [p.texto, p.nota, p.servicios.length && 'Tiene: ' + p.servicios.join(', ') + '.', p.ajuste && `Ajuste: ${p.ajuste}.`, `Código ${p.cod}.`].filter(Boolean).join('\n\n');
const fotos = (p: any) => p.fotos.slice(0, 30).map((f: any) => ({ source: f.s.startsWith('http') ? f.s : env('WEB') + f.s }));
async function contacto() { const a = (await sb('/rest/v1/ajustes?select=datos'))[0]?.datos || {}, w = String(a.whatsapp || env('WHATSAPP')).replace(/\D/g, ''); return { contact: 'Carlos J. Rattoballi', country_code: '54', area_code: '11', phone: '48442536', ...(w ? { country_code2: '54', phone2: w.replace(/^54/, '') } : {}), email: 'carlosjrattoballi@gmail.com' } }
const estado = (s: string) => s === 'active' ? 'publicada' : s === 'paused' ? 'pausada' : s === 'closed' ? 'cerrada' : 'revision';
async function propiedad(id: number) { const p = (await sb(`/rest/v1/propiedades?id=eq.${id}&select=*`))[0]; if (!p) throw new Aviso('Esa propiedad ya no existe.'); return p }

const HACER: Record<string, (b: any) => Promise<any>> = {
  async conectar() { if (!env('ML_APP_ID')) throw new Aviso('Falta cargar la aplicación de Mercado Libre. Avisale a Alejo.'); const v = azar(), state = azar(), ch = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))); await guardar('ml_pedido', { state, v, hasta: Date.now() + 600000 }); return { url: 'https://auth.mercadolibre.com.ar/authorization?' + new URLSearchParams({ response_type: 'code', client_id: env('ML_APP_ID'), redirect_uri: VUELTA, state, code_challenge: ch, code_challenge_method: 'S256' }) } },
  async desconectar() { await guardar('ml', {}); await sb('/rest/v1/conexiones?portal=eq.ml', { method: 'DELETE' }); return { ok: true } },
  async publicar({ id }) {
    const p = await propiedad(id), y = await aviso(id); if (!['publicada', 'reservada'].includes(p.estado)) throw new Aviso('Primero tiene que estar publicada en la web.'); if (y?.ref && y.estado !== 'cerrada') throw new Aviso('Ya tiene un aviso en Mercado Libre.'); if (!p.precio) throw new Aviso('Falta el precio.'); if (!p.fotos.length) throw new Aviso('Falta al menos una foto.');
    const c = await categoria(p), [loc, attributes, seller_contact] = [await lugar(p), await atributos(p, c), await contacto()];
    const r = await ml('/items', { method: 'POST', body: { title: titulo(p), category_id: c, price: Number(p.precio), currency_id: p.moneda, available_quantity: 1, buying_mode: 'classified', listing_type_id: 'silver', condition: 'not_specified', channels: ['marketplace'], pictures: fotos(p), seller_contact, location: { address_line: [p.calle, p.altura].filter(Boolean).join(' '), ...loc, ...(p.lat ? { latitude: p.lat, longitude: p.lng } : {}) }, attributes, description: { plain_text: texto(p) } } });
    return await anotar(id, { ref: r.id, link: r.permalink || '', estado: estado(r.status), error: '' });
  },
  async actualizar({ id }) {
    const p = await propiedad(id), y = await aviso(id); if (!y?.ref) throw new Aviso('No tiene aviso en Mercado Libre.');
    try {
      const it = await ml('/items/' + y.ref); if (it.status === 'closed') { return await anotar(id, { ref: '', link: '', estado: 'cerrada', error: 'El aviso anterior ya estaba cerrado' }) }
      if (it.status === 'paused' && ['publicada', 'reservada'].includes(p.estado)) await ml('/items/' + y.ref, { method: 'PUT', body: { status: 'active' } });
      const r = await ml('/items/' + y.ref, { method: 'PUT', body: { title: titulo(p), ...(p.precio ? { price: Number(p.precio), currency_id: p.moneda } : {}), ...(p.fotos.length ? { pictures: fotos(p) } : {}), seller_contact: await contacto(), attributes: await atributos(p, it.category_id) } }); await ml(`/items/${y.ref}/description?api_version=2`, { method: 'PUT', body: { plain_text: texto(p) } });
      return await anotar(id, { ref: y.ref, link: r.permalink || y.link, estado: estado(r.status), error: '' });
    } catch (er) { if (er instanceof Aviso) await anotar(id, { ref: y.ref, link: y.link, estado: 'error', error: er.message }); throw er }
  },
  async pausar({ id }) { const y = await aviso(id); if (!y?.ref) return {}; const r = await ml('/items/' + y.ref, { method: 'PUT', body: { status: 'paused' } }); return await anotar(id, { ref: y.ref, link: y.link, estado: estado(r.status), error: '' }) },
  async cerrar({ id }) { const y = await aviso(id); if (!y?.ref) return {}; await ml('/items/' + y.ref, { method: 'PUT', body: { status: 'closed' } }); return await anotar(id, { ref: '', link: '', estado: 'cerrada', error: '' }) },
  /** Compara lo anotado con lo que hay de verdad en Mercado Libre. Solo mira, no cambia avisos. */
  async revisar() { const l = (await sb('/rest/v1/portales?portal=eq.ml&ref=neq.&select=*')) || []; for (let i = 0; i < l.length; i += 20) { const t = l.slice(i, i + 20), r = await ml('/items?ids=' + t.map((x: any) => x.ref).join(',') + '&attributes=id,status,permalink,seller_id'), k = await llave(); for (const x of t) { const q = r.find((z: any) => z.body?.id === x.ref); if (q?.code !== 200) continue; const otro = q.body.seller_id && String(q.body.seller_id) !== String(k.uid), e = estado(q.body.status); await anotar(x.id, e === 'cerrada' ? { ref: '', link: '', estado: e, error: '' } : { ref: x.ref, link: q.body.permalink || '', estado: otro ? 'error' : e, error: otro ? 'El aviso es de otra cuenta de Mercado Libre' : '' }) } } return { ok: true, vistos: l.length } }
};

Deno.serve(async (q: Request) => {
  if (q.method === 'OPTIONS') return new Response(null, { headers: CORS }); const u = new URL(q.url);
  if (q.method === 'GET') {
    const ir = (x: string) => new Response(null, { status: 302, headers: { Location: `${env('PANEL')}?ml=${x}#/portales` } });
    try { const p = await leer('ml_pedido'), code = u.searchParams.get('code'); if (!code || !p?.state || p.state !== u.searchParams.get('state') || p.hasta < Date.now()) return ir('no'); await guardar('ml_pedido', {}); await guardar('ml', await token({ grant_type: 'authorization_code', code, redirect_uri: VUELTA, code_verifier: p.v })); const y = await ml('/users/me'); await sb('/rest/v1/conexiones?on_conflict=portal', { method: 'POST', body: JSON.stringify({ portal: 'ml', cuenta: y.nickname || 'Mercado Libre' }), headers: { Prefer: 'resolution=merge-duplicates' } }); try { await HACER.revisar({}) } catch (er) { console.error(er) } return ir('si') } catch (er) { console.error(er); return ir('no') }
  }
  try { if (!await esEquipo(q.headers.get('authorization') || '')) return json({ message: 'sin_permiso' }, 403); const b = await q.json(), f = Object.hasOwn(HACER, b.accion) && HACER[b.accion]; if (!f) return json({ message: 'Acción desconocida' }, 400); return json(await f(b)) }
  catch (er) { if (er instanceof Aviso) return json({ message: er.message }, 422); console.error(er); return json({ message: 'Hubo un problema. Probá de nuevo en un momento.' }, 500) }
});
