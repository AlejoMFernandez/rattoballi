# Web de Carlos J. Rattoballi

`node generar.mjs` arma toda la web en `public/` a partir de `datos/propiedades.json` y `datos/sitio.json`. Vercel lo corre solo en cada cambio.

- `datos/propiedades.json`: solo datos públicos de las propiedades. Nunca poner notas internas ni datos de dueños.
- `datos/sitio.json`: WhatsApp, horarios y `publicada`. Mientras `publicada` sea `false`, Google no indexa la web de prueba. Pasarla a `true` al conectar rattoballi.com.ar.
- `vercel.json` se genera: tiene las redirecciones desde las direcciones viejas.

## Panel (/admin)
- `public/admin/base.json` vacío: modo práctica, todo queda en el navegador. Con `url` y `key` (la clave publicable, nunca la secreta) usa la base real.
- `base/001_panel.sql` crea la base en un proyecto nuevo de Supabase. Los mails que pueden entrar van en la tabla `equipo` y los usuarios se crean en Authentication.
- La dirección del deploy hook de Vercel se guarda en `privada.config` con la clave `vercel`. No va en el repo.
- Con la base conectada, la web se arma con lo que está en el panel. Si la base no responde, el armado se corta y queda publicada la versión anterior.

## Mercado Libre
- `base/funciones/mercadolibre/index.ts` es la función del servidor (Supabase, con `verify_jwt` apagado: revisa el usuario por su cuenta). Publica, actualiza, pausa, cierra y revisa avisos.
- Necesita `ML_APP_ID`, `ML_SECRETO`, `PANEL` y `WEB` cargados como secretos en Supabase. Nunca van en el repo.
- La dirección de vuelta que se registra en la aplicación de Mercado Libre es `https://<proyecto>.supabase.co/functions/v1/mercadolibre`.

## Que la base no se pause
- `api/latido.mjs` consulta la base una vez por día (cron de Vercel).
- Al armar la web se copian las fotos del panel, así la web no depende de la base para mostrarse.

## Usuarios
- Se entra con usuario y contraseña. En Supabase (Authentication, Users) cada usuario se crea como `usuario@rattoballi.com.ar`, con "Auto Confirm User" marcado, y se agrega a la tabla `equipo`.
