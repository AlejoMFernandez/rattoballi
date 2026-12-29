# Web de Carlos J. Rattoballi

`node generar.mjs` arma toda la web en `public/` a partir de `datos/propiedades.json` y `datos/sitio.json`. Vercel lo corre solo en cada cambio.

- `datos/propiedades.json`: solo datos públicos de las propiedades. Nunca poner notas internas ni datos de dueños.
- `datos/sitio.json`: WhatsApp, horarios y `publicada`. Mientras `publicada` sea `false`, Google no indexa la web de prueba. Pasarla a `true` al conectar rattoballi.com.ar.
- `vercel.json` se genera: tiene las redirecciones desde las direcciones viejas.
