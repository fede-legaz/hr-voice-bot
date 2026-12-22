# HRBOT para iPhone

Postulantes, entrevistas, mensajes e ingresos de todos los locales, desde el teléfono. Usa el mismo HRBOT de siempre y los mismos usuarios del panel. Lo que se hablan la app y el servidor está en [`mobile-api/CONTRATO.md`](../mobile-api/CONTRATO.md).

## Subirla a TestFlight

HRBOT tiene que estar publicado antes con su parte (`mobile-api/`): se publica solo al mergear a `main`.

En `mobile/`, con la cuenta de Expo ya abierta (`npx eas-cli@latest login`):

```bash
npm ci
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

La primera vez pide el Apple ID, la contraseña y el código que llega al teléfono. Decir que sí a todo lo que ofrece crear, también a la llave de avisos (push): sin ella la app anda, pero no llegan avisos. Al terminar aparece en TestFlight en unos minutos.

Para la ficha pública de la tienda, Apple pide además un usuario de prueba y una página con la política de privacidad. Para usarla el equipo alcanza con TestFlight.

## Mandar un cambio sin TestFlight

Con el cambio ya mergeado y parado en `origin/main`:

```bash
npm run actualizar
```

Llega solo a los iPhone que tengan la última de TestFlight. Frena si cambió algo del teléfono (un paquete nativo, un permiso, el ícono): eso va por TestFlight. Cada envío lleva su número y sus novedades en `src/lib/versions.ts`.

**Si salió mal:** `npx eas-cli@latest update:rollback` vuelve a la anterior.

## Trabajar en la app

```bash
npm run demo        # datos inventados, en el navegador
npm run typecheck
npm run lint
npm test
```

Para apuntar a otro HRBOT: `EXPO_PUBLIC_API_URL=http://localhost:3000`. Nunca usar `EXPO_PUBLIC_DEMO` en un instalador.

Las pruebas del servidor están en `mobile-api/tests` (`npm ci` y `npm test`): levantan el HRBOT de verdad contra una base en memoria, sin salida a internet.
