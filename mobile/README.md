# HRBOT para iPhone

Postulantes, entrevistas, mensajes e ingresos de todos los locales, desde el teléfono. Usa el mismo HRBOT de siempre y los mismos usuarios del panel. Lo que se hablan la app y el servidor está en [`mobile-api/CONTRATO.md`](../mobile-api/CONTRATO.md).

## Subirla a TestFlight

HRBOT tiene que estar publicado antes con su parte (`mobile-api/`): se publica solo al mergear a `main`. Un cambio que toca solo `mobile/` no reinicia el servidor.

En `mobile/`, con la cuenta de Expo ya abierta (`npx eas-cli@latest login`):

```bash
npm ci
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

La firma, la llave de avisos y la app en App Store Connect ya están creadas. Si pide el Apple ID, usa el que quedó guardado en la Mac; si Apple manda un código al teléfono, hay que escribirlo. Aparece en TestFlight unos minutos después de terminar.

Para la ficha pública de la tienda, Apple pide además un usuario de prueba y una página con la política de privacidad. Para usarla el equipo alcanza con TestFlight.

## Mandar un cambio sin TestFlight

Con el cambio ya mergeado y parado en `origin/main`:

```bash
npm run actualizar
```

Llega solo a los iPhone que tengan la última de TestFlight. Frena si cambió algo del teléfono (un paquete nativo, un permiso, el ícono): eso va por TestFlight. Cada envío lleva su número y sus novedades en `src/lib/versions.ts`.

**Si salió mal:** `npx eas-cli@latest update:rollback` vuelve a la anterior.

## Los avisos

Son dos piezas de Swift, aparte de la app. Tocar cualquiera de las dos obliga a pasar por TestFlight.

- `targets/avisos/`: baja la foto que manda el servidor y la pega antes de que iPhone muestre el aviso.
- `targets/abierto/`: dibuja el aviso cuando se lo mantiene apretado. Reproduce la entrevista (1×, 1.5×, 2×) y resuelve "Que llame HRBOT" y "Programar la llamada" hablando con el servidor, sin abrir la app. Lee la sesión de un cajón del llavero compartido (`src/lib/store.ts`). Horarios, textos y permisos los decide el servidor.

El servidor elige el grupo de botones en `mobile-api/push.js`. Los de `src/lib/push.ts` se ven solo donde la segunda pieza no está, como el reloj.

## Trabajar en la app

```bash
npm run demo        # datos inventados, en el navegador
npm run typecheck
npm run lint
npm test
```

Para apuntar a otro HRBOT: `EXPO_PUBLIC_API_URL=http://localhost:3000`. Nunca usar `EXPO_PUBLIC_DEMO` en un instalador.

Las pruebas del servidor están en `mobile-api/tests` (`npm ci` y `npm test`): levantan el HRBOT de verdad contra una base en memoria, sin salida a internet.
