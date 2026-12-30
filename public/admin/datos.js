// De dónde salen los datos: la base real (Supabase) o el modo práctica, que guarda solo en este navegador.
const B = await fetch('/admin/base.json', { cache: 'no-store' }).then(r => r.json()).catch(() => ({}));
export const practica = !B.url || new URLSearchParams(location.search).has('practica');
export const PRIV = { numero: '', piso: '', dueno: '', tel: '', llaves: '', notas: '' };
const copia = o => structuredClone(o);

/* ---------- práctica ---------- */
function deMuestra() {
  const base = () => new Promise((s, n) => { const q = indexedDB.open('rattoballi-practica', 1); q.onupgradeneeded = () => q.result.createObjectStore('d'); q.onsuccess = () => s(q.result); q.onerror = () => n(q.error) });
  const leer = async k => { const b = await base(); return new Promise(s => { const q = b.transaction('d').objectStore('d').get(k); q.onsuccess = () => s(q.result) }) };
  const poner = async (k, v) => { const b = await base(); return new Promise((s, n) => { const t = b.transaction('d', 'readwrite'); t.objectStore('d').put(v, k); t.oncomplete = s; t.onerror = () => n(t.error) }) };
  let D;
  const todo = async () => D ??= await leer('todo').catch(() => null) || await fetch('/admin/practica.json').then(r => r.json());
  const grabar = () => poner('todo', D).catch(() => { });
  return {
    sesion: async () => ({ nombre: 'Paula' }), salir: async () => { },
    lista: async () => copia((await todo()).props),
    async guardar(p) { await todo(); p = copia(p); if (!p.id) { p.id = Math.max(100000, ...D.props.map(x => x.id)) + 1; p.cod ||= String(Math.max(...D.props.map(x => +x.cod || 0)) + 1); p.creada = new Date().toISOString(); D.props.unshift(p) } p.cambiada = new Date().toISOString(); p.quien = 'Paula'; D.props = D.props.map(x => x.id === p.id ? p : x); await grabar(); return copia(p) },
    async borrar(id) { D.props = D.props.filter(x => x.id !== id); await grabar() },
    subir: (id, n, blob) => new Promise(s => { const r = new FileReader; r.onload = () => s(r.result); r.readAsDataURL(blob) }), quitar: async () => { },
    ajustes: async () => copia((await todo()).ajustes), async guardarAjustes(a) { D.ajustes = copia(a); await grabar() },
    publicar: async () => true, async reiniciar() { await poner('todo', null); D = null }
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
  const post = (ruta, b) => api(ruta, { method: 'POST', body: JSON.stringify(b) }), llano = p => ({ ...p, privado: { ...PRIV, ...p.privado } });
  return {
    async sesion() { if (!S) return null; try { const e = await api('/rest/v1/equipo?select=nombre'); if (!e.length) { recordar(null); return null } return e[0] } catch (er) { if (er.message === 'sin_sesion') return null; throw er } },
    async entrar(mail, clave) { S = null; recordar(await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: mail.trim().toLowerCase(), password: clave }) })); const e = await this.sesion(); if (!e) throw Error('sin_permiso'); return e },
    async salir() { try { await pedir('/auth/v1/logout?scope=local', { method: 'POST' }) } catch { } recordar(null) },
    clave: c => api('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: c }) }),
    async lista() { const l = []; for (let i = 0; ; i += 500) { const t = await api(`/rest/v1/propiedades?select=*,privado(*)&order=id.desc&limit=500&offset=${i}`); l.push(...t); if (t.length < 500) return l.map(llano) } },
    async guardar(p) { const { privado, cambiada, ...f } = p; return llano(await post('/rest/v1/rpc/guardar', { p: f, v: privado || {}, antes: p.id ? cambiada : null })) },
    borrar: id => api('/rest/v1/propiedades?id=eq.' + id, { method: 'DELETE' }),
    async subir(id, n, blob) { const r = `${id}/${n}`; await api('/storage/v1/object/fotos/' + r, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type, 'cache-control': 'max-age=31536000' } }); return `${B.url}/storage/v1/object/public/fotos/${r}` },
    async quitar(urls) { const pre = B.url + '/storage/v1/object/public/fotos/', l = urls.filter(u => u?.startsWith(pre)).map(u => u.slice(pre.length)); if (l.length) await api('/storage/v1/object/fotos', { method: 'DELETE', body: JSON.stringify({ prefixes: l }) }) },
    async ajustes() { return (await api('/rest/v1/ajustes?select=datos'))[0]?.datos || {} }, guardarAjustes: a => api('/rest/v1/ajustes?id=eq.1', { method: 'PATCH', body: JSON.stringify({ datos: a }) }),
    publicar: () => post('/rest/v1/rpc/publicar', {})
  };
}
export const base = practica ? deMuestra() : deBase();
