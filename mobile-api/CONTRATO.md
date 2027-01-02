# Lo que HRBOT le da a la app del iPhone

La app vive en `mobile/`. Este módulo le agrega al servidor solo lo que faltaba; las
decisiones, pruebas, notas y mensajes usan las rutas del panel que ya existían.

## Cómo se publica

Todo se mergea a `main`. DigitalOcean publica la rama `produccion`, que avanza sola cuando
cambió algo fuera de `mobile/` y `.github/` (`.github/publicar-servidor.sh`). Publicar
reinicia HRBOT: saca a todos del panel y corta la entrevista que esté en curso.

Si un cambio del servidor no aparece: GitHub → Actions → "Publicar el servidor" → Run workflow.

## Sesiones

- `POST /app/login` `{email, password, device_name, platform}` → `{token, user, permissions, brands, can_call, push}`
  - 401 `invalid_credentials` (igual si el correo no existe), 403 `inactive_user`, 429 `too_many_attempts` después de 8 fallos.
- El token (`hra_…`) va siempre en `Authorization: Bearer`, nunca en la dirección. En la base queda solo su huella (`app_sessions`).
- Dura 60 días sin uso y se renueva sola. **Sobrevive a las publicaciones** (las sesiones del panel web siguen en memoria, como antes).
- Se cierra sola si la persona cambia la clave, queda inactiva o se borra. Rol y locales se leen de la base en cada pedido.
- Si la base no responde contesta **503** `db_unavailable`, nunca 401: un corte no desloguea a nadie.
- `POST /app/logout`, `GET /app/me`.

## La puerta (`gate.js`)

Un token de la app entra a `/app/*` y a estas rutas del panel. Cualquier otra: 403 `not_available_in_app`.

| Ruta | Para qué | Permiso (lo revisa la ruta) |
| --- | --- | --- |
| `POST /admin/cv/status` | aprobar, descartar, en duda | `cvs_write` |
| `POST /admin/cv/:id/trial` | agendar la prueba (**manda SMS**) | `cvs_write` |
| `POST /admin/cv/:id/trial-review` | contratar, más tiempo, descartar | `cvs_write` |
| `POST /admin/cv/:id/scheduled-call` | programar la entrevista telefónica | `cvs_write` |
| `POST /admin/calls/:id/notes` | notas | `calls_notes` |
| `GET /admin/calls/:id/audio` | escuchar la entrevista | `calls_audio` |
| `GET /admin/messages/thread?phone=` | una conversación | — |
| `POST /admin/messages/send`, `/override` con `to` | contestar | `cvs_write` |
| `POST /admin/onboarding/:id/send-sms`, `/hire` | mandar el link, marcar contratado | `onboarding_manage` |

Antes de dejar pasar revisa que **todos** los candidatos del pedido sean de los locales de esa
persona. Las sesiones del panel no pasan por acá.

## Datos

- `GET /app/today` — lo pendiente: `nuevos`, `entrevistas`, `pruebas_hoy`, `pruebas_por_decidir`, `llamadas`, `mensajes`, `ingresos` (null sin permiso), `stores`, `week`.
- `GET /app/people?filter=&brand=&position=&q=&offset=` — de a 30, y los filtros se combinan. `filter`: nuevo, no_contesto, entrevistado, aprobado, indeciso, contratado, descartado, prueba, todos.
  - `position` es una `key` de las que vienen en `positions: [{key, name, count}]`. Junta las distintas formas de escribir un puesto (`positions.js`) y encuentra también a quien lo marcó como segunda opción en la página de empleos: en `role` queda guardado solo el primero.
  - `counts` (por estado), `positions` y `stores` (por local) dicen cuántas personas habría al elegir cada cosa, con los otros filtros puestos. Solo de los locales de quien pregunta.
  - Cada persona trae `positions`: los nombres de sus puestos, el principal primero. `role_name` sigue como antes, para las versiones anteriores de la app.
- `GET /app/people/:id` — la ficha, con entrevistas. Sirve cualquiera de las postulaciones de la persona.
- `POST /app/people/:id/call` — entrevista telefónica ahora. 409 `call_in_progress` si ya hay una.
- `POST /app/people/:id/onboarding` `{type: "w2" | "1099"}`
- `GET /app/conversations?q=` — `waiting: true` si falta contestar.
- `GET /app/onboarding`, `GET /app/onboarding/:id` — qué papeles faltan. **Nunca** lo que tienen adentro.

Una persona = mismo local + mismo puesto + mismo teléfono, como en el panel. Las decisiones se
mandan con todos sus `ids`. La prueba, solo con el último: la ruta manda un SMS por cada id. La
llamada programada, solo con `call_id`: la última postulación que tiene datos para entrevistar.

## Avisos

- `POST /app/push` `{token}` ata el teléfono a la sesión (vacío = dejar de avisar). `PUT /app/push/prefs` `{prefs: {applications, interviews, messages}}`.
- Son los mismos tres avisos que ya salían por la web, por el servicio de Expo. Funcionan aunque la web no tenga sus claves VAPID.
- Quien se postuló a los dos Yes queda con la marca `yes` (`lib/shared-stores.js`): lo ve y lo recibe quien tiene los dos locales, y sale al filtrar por cualquiera de ellos.
- Solo a sesiones abiertas de personas activas, y solo de sus locales. Si no se sabe de qué local es, avisa únicamente a quien ve todos.
- El de postulación empieza diciendo de dónde vino (`cameFrom` en `sources.js`): "Vino por Craigslist", o "Entró directo a la página de empleos" si el link no tenía etiqueta.
- `data`: `{kind, person_id, phone}`, y `call_id` en los de entrevista.
- Textos en `notices.js`. Se ven con el teléfono bloqueado: nunca llevan teléfono ni correo del candidato (va en `data`, para abrir la conversación).
- `richContent.image` es la foto (dirección que vence sola) y `categoryId` los botones: `cv_llamar`, `cv`, `llamar` o `mensaje`. Los registra la app en `mobile/src/lib/push.ts`. Si la foto falla, el aviso sale igual sin ella.

## El aviso que se actualiza

Cuando HRBOT llama a alguien (desde la app, el panel o una llamada programada), el aviso de su postulación cambia en el mismo lugar y sin sonar: "HRBOT ya llamó (12/29, 1:05 pm)", "HRBOT llamó y no contestó", "HRBOT ya hizo la entrevista: 82 puntos". Lo hace `updates.js`.

- Va con el mismo `collapseId`, sin sonido, `interruptionLevel: passive` y `data.update: true`.
- Solo a los teléfonos que recibieron el original, hasta 3 días después. Se guarda en la tabla `app_notices`.
- `POST /app/push/opened` `{person_id}`: se tocó el aviso, iPhone ya lo sacó de la lista y ese teléfono no se actualiza más.
- iPhone no avisa cuando alguien descarta un aviso sin abrirlo: en ese caso la actualización aparece en la lista, sin sonar.

## El aviso abierto

Al mantener apretado un aviso lo dibuja `mobile/targets/abierto/` (Swift). Habla con HRBOT con la misma sesión que la app, sin abrirla.

- `GET /app/people/:id/notice?call=` → `{status, can_call, can_schedule, slots: [{at, label}], audio: {id, seconds} | null}`. `call` es la entrevista del aviso; sin eso, la última con audio. Horarios y textos salen de acá (`when.js`): se cambian sin pasar por TestFlight.
- `POST /app/people/:id/call` `{from_notice, sure}` → `{said}`. Desde un aviso es un solo toque: entre las 9 pm y las 8 am contesta **409** `late` con `question`, y recién llama con `sure`. La app no manda `from_notice`: ahí ya se confirma en pantalla.
- `POST /app/people/:id/schedule-call` `{at}` → `{said, scheduled_call_at}`. De 9 am a 8 pm y hasta 8 días. Pide `cvs_call` y `cvs_write`. Reemplaza la que hubiera.
- El audio es el de siempre: `GET /admin/calls/:id/audio`.

## Pruebas

```bash
cd mobile-api/tests && npm install && npm test
```

Levantan el `server.js` real contra una base en memoria y sin salida a internet: no llaman, no
mandan SMS y no tocan producción. Necesitan `npm install` hecho en la raíz.
