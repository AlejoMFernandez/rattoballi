// De dónde salen los datos: la base real (Supabase) o el modo práctica, que guarda solo en este navegador.
const B = await fetch('/admin/base.json', { cache: 'no-store' }).then(r => r.json()).catch(() => ({}));
export const practica = !B.url || new URLSearchParams(location.search).has('practica');
export const PRIV = { numero: '', piso: '', dueno: '', tel: '', llaves: '', notas: '', historial: [] };
const copia = o => structuredClone(o);

/* ---------- práctica ---------- */
function deMuestra() {
  const base = () => new Promise((s, n) => { const q = indexedDB.open('rattoballi-practica', 1); q.onupgradeneeded = () => q.result.createObjectStore('d'); q.onsuccess = () => s(q.result); q.onerror = () => n(q.error) });
  const leer = async k => { const b = await base(); return new Promise(s => { const q = b.transaction('d').objectStore('d').get(k); q.onsuccess = () => s(q.result) }) };
  const poner = async (k, v) => { const b = await base(); return new Promise((s, n) => { const t = b.transaction('d', 'readwrite'); t.objectStore('d').put(v, k); t.oncomplete = s; t.onerror = () => n(t.error) }) };
  let D, pide;
  const todo = () => pide ??= (async () => D = await leer('panel2').catch(() => null) || await fetch('/admin/practica.json').then(r => r.json()))();
  const grabar = () => poner('panel2', D).catch(() => { });
  const plata = p => p.precio ? (p.moneda === 'USD' ? 'USD ' : '$ ') + p.precio.toLocaleString('es-AR') : 'Consultar', NOM = { publicada: 'En la web', reservada: 'Reservada', pausada: 'Pausada', cerrada: 'Vendida o alquilada', papelera: 'Papelera', borrador: 'Sin terminar' };
  return {
    sesion: async () => ({ nombre: 'Paula' }), salir: async () => { },
    lista: async () => copia((await todo()).props),
    async guardar(p) { await todo(); p = copia(p); if (!p.id) { p.id = Math.max(100000, ...D.props.map(x => x.id)) + 1; p.cod ||= String(Math.max(...D.props.map(x => +x.cod || 0)) + 1); p.creada = new Date().toISOString(); D.props.unshift(p) } p.cambiada = new Date().toISOString(); p.quien = 'Paula'; const v = D.props.find(x => x.id === p.id), h = [...(v?.privado.historial || [])], a = t => h.push({ f: p.cambiada, q: 'Paula', t }); if (v && v !== p) { if (v.precio !== p.precio || v.moneda !== p.moneda) a(`Precio: de ${plata(v)} a ${plata(p)}`); if (v.estado !== p.estado) a(`Estado: ${NOM[p.estado]}`) } p.privado.historial = h; p.portales = v?.portales || {}; D.props = D.props.map(x => x.id === p.id ? p : x); await grabar(); return copia(p) },
    async borrar(id) { D.props = D.props.filter(x => x.id !== id); await grabar() },
    subir: (id, n, blob) => new Promise(s => { const r = new FileReader; r.onload = () => s(r.result); r.readAsDataURL(blob) }), quitar: async () => { },
    ajustes: async () => copia((await todo()).ajustes), async guardarAjustes(a) { D.ajustes = copia(a); await grabar() },
    async consultas() { return copia((await todo()).consultas ??= []) },
    async guardarConsulta(c) { c = copia(c); c.id ??= Date.now(); D.consultas = [c, ...D.consultas.filter(x => x.id !== c.id)]; await grabar(); return copia(c) }, async borrarConsulta(id) { D.consultas = D.consultas.filter(x => x.id !== id); await grabar() },
    async portalEstado() { return { ml: { conectado: !!(await todo()).ml, cuenta: 'Cuenta de práctica' }, zp: {} } }, async conectar() { await todo(); D.ml = true; await grabar() }, async desconectar() { D.ml = false; await grabar() }, async revisar() { await new Promise(s => setTimeout(s, 700)) },
    async portal(k, a, id) { await new Promise(s => setTimeout(s, 800)); const p = D.props.find(x => x.id === id), m = a === 'cerrar' ? {} : { ref: p.portales[k]?.ref || 'MLA' + id, estado: a === 'pausar' ? 'pausada' : 'publicada' }; p.portales = { ...p.portales, [k]: m }; await grabar(); return copia(m) },
    publicar: async () => true, async reiniciar() { await poner('panel2', null); pide = null }
  };
}

/* ---------- base real ---------- */
function deBase() {
  const K = 'rattoballi-sesion'; let S = null; try { S = JSON.parse(localStorage[K]) } catch { }
  const recordar = s => { S = s && { a: s.access_token, r: s.refresh_token, v: Date.now() + s.expires_in * 1000, mail: s.user?.email ?? S?.mail }; try { S ? localStorage[K] = JSON.stringify(S) : delete localStorage[K] } catch { } };
  const pedir = async (ruta, o = {}) => {
    let r; try { r = await fetch(B.url + ruta, { ...o, headers: { apikey: B.key, ...(S ? { Authorization: 'Bearer ' + S.a } : {}), ...(typeof o.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...o.headers } }) } catch { throw Error('sin_internet') }
    const t = await r.text(); let d = null; try { d = t && JSON.parse(t) } catch { }
    if (!r.ok) { const er = Error(d?.message || d?.msg || d?.error_description || 'error ' + r.status); er.n = r.status; er.cod = d?.error_code; throw er } return d;
  };
  let renueva = null;
  const alDia = async () => {
    if (!S) throw Error('sin_sesion'); if (S.v - Date.now() > 60000) return;
    try { const n = JSON.parse(localStorage[K]); if (n.v - Date.now() > 60000) { S = n; return } } catch { }
    try { await (renueva ??= pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: S.r }), headers: { Authorization: 'Bearer ' + B.key } }).then(recordar).finally(() => renueva = null)) } catch (er) { if (er.message === 'sin_internet') throw er; recordar(null); throw Error('sin_sesion') }
  };
  const api = async (ruta, o) => { await alDia(); try { return await pedir(ruta, o) } catch (er) { if (er.n === 401) { recordar(null); throw Error('sin_sesion') } throw er } };
  const post = (ruta, b) => api(ruta, { method: 'POST', body: JSON.stringify(b) }), llano = p => ({ ...p, privado: { ...PRIV, ...p.privado }, portales: Array.isArray(p.portales) ? Object.fromEntries(p.portales.map(x => [x.portal, x])) : p.portales || {} }), fn = async b => { const r = await post('/functions/v1/mercadolibre', b); if (r?.error && !r.ref) throw Error(r.error); return r };
  return {
    async sesion() { if (!S) return null; try { const e = await api('/rest/v1/equipo?select=nombre'); if (!e.length) { recordar(null); return null } return e[0] } catch (er) { if (er.message === 'sin_sesion') return null; throw er } },
    // Se entra con un usuario ("paula"). Supabase pide un mail, así que por dentro es paula@rattoballi.com.ar; a esa dirección nunca se manda nada.
    async entrar(u, clave) { S = null; const n = u.trim().toLowerCase(), mail = n.includes('@') ? n : n.normalize('NFD').replace(/[^a-z0-9._-]/g, '') + '@rattoballi.com.ar'; recordar(await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: mail, password: clave }) })); const e = await this.sesion(); if (!e) throw Error('sin_permiso'); return e },
    async salir() { try { await pedir('/auth/v1/logout?scope=local', { method: 'POST' }) } catch { } recordar(null) },
    clave: c => api('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: c }) }),
    async lista() { const l = []; for (let i = 0; ; i += 500) { const t = await api(`/rest/v1/propiedades?select=*,privado(*),portales(*)&order=id.desc&limit=500&offset=${i}`); l.push(...t); if (t.length < 500) return l.map(llano) } },
    async guardar(p) { const { privado: { historial, ...privado }, cambiada, portales, ...f } = p; return llano(await post('/rest/v1/rpc/guardar', { p: f, v: privado, antes: p.id ? cambiada : null })) },
    borrar: id => api('/rest/v1/propiedades?id=eq.' + id, { method: 'DELETE' }),
    async subir(id, n, blob) { const r = `${id}/${n}`; await api('/storage/v1/object/fotos/' + r, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type, 'cache-control': 'max-age=31536000' } }); return `${B.url}/storage/v1/object/public/fotos/${r}` },
    async quitar(urls) { const pre = B.url + '/storage/v1/object/public/fotos/', l = urls.filter(u => u?.startsWith(pre)).map(u => u.slice(pre.length)); if (l.length) await api('/storage/v1/object/fotos', { method: 'DELETE', body: JSON.stringify({ prefixes: l }) }) },
    async ajustes() { return (await api('/rest/v1/ajustes?select=datos'))[0]?.datos || {} }, guardarAjustes: a => api('/rest/v1/ajustes?id=eq.1', { method: 'PATCH', body: JSON.stringify({ datos: a }) }),
    consultas: () => api('/rest/v1/consultas?select=*&order=id.desc&limit=1000'), async guardarConsulta({ id, ...c }) { return (await api('/rest/v1/consultas' + (id ? '?id=eq.' + id : ''), { method: id ? 'PATCH' : 'POST', body: JSON.stringify(c), headers: { Prefer: 'return=representation' } }))[0] }, borrarConsulta: id => api('/rest/v1/consultas?id=eq.' + id, { method: 'DELETE' }),
    async portalEstado() { const l = await api('/rest/v1/conexiones?select=portal,cuenta'); return { zp: {}, ml: {}, ...Object.fromEntries(l.map(x => [x.portal, { conectado: true, cuenta: x.cuenta }])) } },
    async conectar() { return (await fn({ accion: 'conectar' })).url }, desconectar: () => fn({ accion: 'desconectar' }), revisar: () => fn({ accion: 'revisar' }), portal: (k, accion, id) => fn({ accion, id }),
    // Una sola vez: trae lo que falta de la copia de InmoMap. No pisa nada de lo que ya está cargado.
    async importar(L, avance) {
      const tengo = new Map(L.map(p => [p.id, p])), subir = async (tabla, filas, modo) => { for (let i = 0; i < filas.length; i += 100) { await api(`/rest/v1/${tabla}?on_conflict=id`, { method: 'POST', body: JSON.stringify(filas.slice(i, i + 100)), headers: { Prefer: `resolution=${modo}-duplicates,return=minimal` } }); avance(tabla, Math.min(i + 100, filas.length), filas.length) } };
      return async D => {
        if (!Array.isArray(D) || !D.length || !D.every(x => x.p?.id && x.v)) throw Error('mal_archivo');
        const nuevas = D.filter(x => !tengo.has(x.p.id)), notas = D.filter(x => { const v = tengo.get(x.p.id)?.privado; return !v || (!v.notas && !v.numero && (x.v.notas || x.v.numero)) });
        await subir('propiedades', nuevas.map(x => x.p), 'ignore'); await subir('privado', notas.map(x => ({ id: x.p.id, numero: x.v.numero || '', notas: x.v.notas || '' })), 'merge'); return nuevas.length
      }
    },
    publicar: () => post('/rest/v1/rpc/publicar', {})
  };
}
export const base = practica ? deMuestra() : deBase();
