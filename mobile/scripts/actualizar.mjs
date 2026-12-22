// Manda los cambios a los teléfonos sin pasar por TestFlight: npm run actualizar
// Solo sirve para pantallas y textos. Si cambió algo del teléfono (paquete nativo, permiso, ícono), frena y avisa.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const EAS = ['--yes', 'eas-cli@latest'];
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const show = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit', env });
const stop = (why) => { console.error(`\nNo se mandó nada. ${why}`); process.exit(1); };
// Nada de la computadora de quien publica puede terminar en los teléfonos.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('EXPO_PUBLIC_')));
const json = (text) => JSON.parse(text.slice(text.search(/[[{]/)));

run('git', ['fetch', '-q', 'origin', 'main']);
if (run('git', ['status', '--porcelain', '--', '.'])) stop('Hay cambios sin guardar en mobile/.');
if (run('git', ['rev-parse', 'HEAD']) !== run('git', ['rev-parse', 'origin/main'])) stop('Primero hay que mergear y pararse en origin/main.');

// Con paquetes viejos en esta computadora saldría otra cosa que la mergeada, y el control de abajo se equivocaría.
show('npm', ['ci', '--no-audit', '--no-fund']);

const { version } = json(readFileSync('package.json', 'utf8'));
const mine = json(run('npx', ['expo-updates', 'runtimeversion:resolve', '--platform', 'ios'])).runtimeVersion;
const [build] = json(run('npx', [...EAS, 'build:list', '--platform', 'ios', '--build-profile', 'production', '--status', 'finished', '--limit', '1', '--json', '--non-interactive']));
const theirs = build?.runtimeVersion ?? build?.runtime?.version;
if (!mine || mine !== theirs) stop(`Cambió algo del teléfono desde la última instalada (${build?.appVersion ?? 'ninguna'}): esta va por TestFlight.`);

let sent = [];
try { sent = json(run('npx', [...EAS, 'update:list', '--branch', 'production', '--limit', '25', '--json', '--non-interactive'])).currentPage ?? []; } catch { /* Todavía no se mandó ninguna. */ }
if (version === build.appVersion || sent.some((u) => String(u.message).includes(`Versión ${version}"`) || u.message === `Versión ${version}`)) stop(`La ${version} ya salió: subí el número en app.json, package.json y src/lib/versions.ts.`);

show('npm', ['run', '-s', 'typecheck']);
show('npm', ['test']);
show('npx', [...EAS, 'update', '--channel', 'production', '--environment', 'production', '--platform', 'ios', '--message', `Versión ${version}`, '--non-interactive']);
