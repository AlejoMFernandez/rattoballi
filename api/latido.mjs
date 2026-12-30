// Corre una vez por día (vercel.json, "crons"). Consulta la base para que el plan gratis de Supabase no la pause por falta de uso.
export default async function latido(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const B = await fetch(`https://${req.headers.host}/admin/base.json`).then(r => r.json()); if (!B.url) return res.status(200).json({ ok: true, base: 'sin conectar' });
    const r = await Promise.all(['ajustes?select=datos', 'propiedades?select=id,estado,precio&order=id.desc&limit=50', 'propiedades?select=id&estado=eq.reservada'].map(q => fetch(`${B.url}/rest/v1/${q}`, { headers: { apikey: B.key }, signal: AbortSignal.timeout(15000) })));
    const ok = r.every(x => x.ok); res.status(ok ? 200 : 502).json({ ok, estados: r.map(x => x.status) });
  } catch (er) { console.error(er); res.status(502).json({ ok: false }) }
}
