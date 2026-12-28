This is the HRBOT iPhone app (Expo/React Native). It copies the visual kit of the YesBot app, in green. The server it talks to is in `../mobile-api/` (contract: `../mobile-api/CONTRATO.md`). Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## This app

- `targets/abierto` (notification content extension) reads the session that `src/lib/store.ts` writes to the shared keychain group. Keep key, group and category names in sync: `tests/app.test.mts` checks it.
- DigitalOcean deploys the `produccion` branch, never `main`. `.github/publicar-servidor.sh` moves `main` to `produccion` only when something outside `mobile/` and `.github/` changed, because a deploy restarts the server and can cut a live interview. Never push to `produccion` by hand.
- After adding or updating a package, run `npx npm@10 install --package-lock-only`: EAS installs with npm 10, which rejects some lock files written by npm 11.
- Each `targets/*/Info.plist` must stay committed. If the build generates it, the runtime version changes and updates stop reaching phones.
- Texts in simple Rioplatense Spanish. Dates always MM/DD/YYYY, hours always Miami time (`src/lib/format.ts`).
- The server decides what each person can see and do. The app only hides buttons.
- Never call, text or touch real candidates to test: use `npm run demo` (invented data) or `../mobile-api/tests`.
- Candidate data stays in memory only. Do not cache it on disk.
- `src/lib/types.ts` is read by a server test that checks every field is really sent: keep one field per line.
