import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ago, batch, clock, date, dayName, dayOf, firstName, hourLabel, initials, isAhead, lasted, mdy, miamiToIso, phone, shortLinks, stamp, when } from '../src/lib/format.ts';
import { targetFor } from '../src/lib/links.ts';
import { nextDays, slots } from '../src/lib/slots.ts';
import { VERSIONS } from '../src/lib/versions.ts';
import { FILTERS, STAGES, application, errorFor, facts, placeOf, positionsOf, scoreTone, statusOf } from '../src/lib/words.ts';

const json = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
// Martes 12/22/2026, 5:20 pm en Miami.
const NOW = Date.parse('2026-12-22T22:20:00Z');
const person = (extra: object = {}): any => ({ id: 'a', ids: ['a'], stage: 'nuevo', trial_state: '', in_call: '', last_outcome: '', ...extra });

test('las horas son de Miami, también cuando cambia el horario', () => {
  const real = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  // Cada 7 horas y pico durante cuatro años, contra la hora que da el sistema.
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2030, 0, 1); t += 7 * 3_600_000 + 60_000) {
    const p = Object.fromEntries(real.formatToParts(t).map((x) => [x.type, x.value]));
    const iso = new Date(t).toISOString();
    assert.equal(dayOf(iso), `${p.year}-${p.month}-${p.day}`, iso);
    assert.equal(clock(iso), hourLabel(Number(p.hour) * 60 + Number(p.minute)), iso);
  }
});

test('lo que se elige en la app es la hora que se manda', () => {
  assert.equal(miamiToIso('2026-12-24', 17 * 60), '2026-12-24T22:00:00.000Z');
  assert.equal(miamiToIso('2026-07-04', 9 * 60 + 30), '2026-07-04T13:30:00.000Z');
  for (const day of ['2026-03-07', '2026-03-08', '2026-03-09', '2026-10-31', '2026-11-01', '2026-11-02']) {
    for (const minutes of [7 * 60, 13 * 60 + 30, 22 * 60]) {
      const iso = miamiToIso(day, minutes);
      assert.deepEqual([dayOf(iso), clock(iso)], [day, hourLabel(minutes)]);
    }
  }
});

test('las fechas van con el mes primero y se leen fácil', () => {
  assert.equal(mdy('2026-12-01'), '12/01/2026');
  assert.equal(mdy(''), '—');
  assert.equal(date('2026-12-23T03:00:00Z'), '12/22/2026');
  assert.equal(when('2026-12-23T15:00:00Z', NOW), 'mañana a las 10:00 am');
  assert.equal(when('2026-12-24T22:00:00Z', NOW), 'el jueves 12/24 a las 5:00 pm');
  assert.deepEqual(['2026-12-22', '2026-12-21'].map((d) => dayName(d, NOW)), ['hoy', 'ayer']);
  assert.equal(ago('2026-12-22T22:19:50Z', NOW), 'recién');
  assert.equal(ago('2026-12-22T20:20:00Z', NOW), 'hace 2 h');
  // Anoche a las 11 es "ayer" aunque no hayan pasado 24 horas.
  assert.equal(ago('2026-12-22T04:00:00Z', NOW), 'ayer');
  assert.equal(ago('2026-10-01T12:00:00Z', NOW), '10/01/2026');
  assert.deepEqual([stamp('2026-12-22T21:00:00Z', NOW), stamp('2026-12-19T21:00:00Z', NOW), stamp('2026-12-01T21:00:00Z', NOW)], ['4:00 pm', 'sábado', '12/01']);
  assert.equal(isAhead('2026-12-22T22:21:00Z', NOW), true);
  assert.equal(isAhead('', NOW), false);
});

test('nunca ofrece una hora que ya pasó', () => {
  assert.deepEqual(slots('2026-12-22', 7, 19, NOW).map(hourLabel), ['5:30 pm', '6:00 pm', '6:30 pm', '7:00 pm']);
  assert.equal(slots('2026-12-23', 9, 20, NOW).length, 23);
  // A las 11 de la noche ya no queda nada para hoy: arranca mañana.
  const late = Date.parse('2026-12-23T04:00:00Z');
  assert.deepEqual(nextDays(3, 7, 22, late), ['2026-12-23', '2026-12-24', '2026-12-25']);
  assert.equal(nextDays(14, 7, 22, NOW)[0], '2026-12-22');
});

test('nombres y teléfonos', () => {
  assert.equal(phone('+13055550123'), '(305) 555-0123');
  assert.equal(phone('+5491155550123'), '+5491155550123');
  assert.equal(initials('ana maría beltrán'), 'AM');
  assert.equal(initials(''), '?');
  assert.equal(firstName(''), 'esta persona');
  assert.equal(lasted(125), '2:05');
  assert.equal(shortLinks('Agendar: https://calendar.google.com/calendar/render?action=TEMPLATE&text=Trial Reply STOP'), 'Agendar: calendar.google.com/… Reply STOP');
  assert.equal(shortLinks('Mirá https://yesjobs.us/campo'), 'Mirá https://yesjobs.us/campo');
});

test('un aviso solo abre pantallas de la app', () => {
  assert.deepEqual(targetFor({ kind: 'interviews', person_id: 'cv-1' }), { pathname: '/persona/[id]', params: { id: 'cv-1' } });
  assert.deepEqual(targetFor({ kind: 'messages', phone: '+13055550123' }), { pathname: '/chat/[phone]', params: { phone: '+13055550123' } });
  assert.deepEqual(targetFor({ kind: 'messages', phone: '+13055550123' }, 'responder'), { pathname: '/chat/[phone]', params: { phone: '+13055550123', escribir: '1' } });
  assert.equal(targetFor({ kind: 'messages' }), '/mensajes');
  assert.equal(targetFor({ kind: 'applications', person_id: '../../login' }), '/');
  assert.equal(targetFor({ kind: 'messages', phone: 'javascript:alert(1)' }), '/mensajes');
  for (const odd of [null, undefined, {}, { kind: 'otra' }, { url: 'https://malo.com' }]) assert.equal(targetFor(odd), null);
  const ask = (data: object, button: string) => targetFor(data as Record<string, unknown>, button);
  assert.deepEqual(ask({ kind: 'applications', person_id: 'cv-1' }, 'llamar'), { pathname: '/persona/[id]', params: { id: 'cv-1', abrir: 'llamar' } });
  assert.deepEqual(ask({ kind: 'interviews', person_id: 'cv-1' }, 'otra-hora'), { pathname: '/persona/[id]', params: { id: 'cv-1', abrir: 'llamar-hora' } });
  assert.deepEqual(ask({ kind: 'messages', phone: '+13055550123', person_id: 'cv-1' }, 'programar'), { pathname: '/persona/[id]', params: { id: 'cv-1', abrir: 'llamar-hora' } });
  assert.deepEqual(ask({ kind: 'messages', phone: '+13055550123' }, 'llamar'), { pathname: '/chat/[phone]', params: { phone: '+13055550123' } });
  assert.deepEqual(ask({ kind: 'applications', person_id: 'cv-1' }, 'cv'), { pathname: '/persona/[id]', params: { id: 'cv-1' } });
});

test('la app, la pieza de los avisos y el servidor usan los mismos nombres', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const [store, session, plist, controller, target] = ['../src/lib/store.ts', '../targets/abierto/Session.swift', '../targets/abierto/Info.plist', '../targets/abierto/NotificationViewController.swift', '../targets/abierto/expo-target.config.js'].map(read);
  // La sesión: misma llave, mismo cajón. Si no coinciden, desde los avisos no se puede ni llamar ni escuchar.
  const key = store.match(/TOKEN = '(.+)'/)![1];
  assert.ok(session.includes(`Data("${key}".utf8)`));
  const { expo } = json('../app.json');
  const drawer = store.match(/SHARED = '(.+)'/)![1];
  const [team, ...rest] = drawer.split('.');
  assert.equal(team, expo.ios.appleTeamId);
  assert.ok(expo.ios.entitlements['keychain-access-groups'].includes(`$(AppIdentifierPrefix)${rest.join('.')}`));
  assert.ok(target.includes(`$(AppIdentifierPrefix)${rest.join('.')}`));
  // Los grupos de botones que manda el servidor son los que dibuja la pieza.
  const groups = [...plist.matchAll(/<string>(\w+)<\/string>/g)].map((m) => m[1]).filter((name) => /^(cv|llamar|cv_llamar|mensaje)$/.test(name));
  assert.deepEqual(groups.sort(), ['cv', 'cv_llamar', 'llamar', 'mensaje']);
  for (const name of groups) assert.match(read('../src/lib/push.ts'), new RegExp(`\\b${name}: `));
  // Los botones que la pieza le pasa a la app son los que la app entiende.
  for (const [, id] of controller.matchAll(/make\("([\w-]+)"[^)]*opensApp: true/g)) assert.ok(['responder', 'cv', 'otra-hora'].includes(id), id);
  assert.match(plist, new RegExp(`<string>${read('../src/lib/api.ts').match(/https:\/\/[\w.]+/)![0]}</string>`));
});

test('el estado que se muestra es el que pide una acción', () => {
  assert.equal(statusOf(person()).text, 'Nuevo');
  assert.equal(statusOf(person({ stage: 'aprobado', trial_state: 'por_decidir' })).text, '¿Cómo le fue?');
  assert.equal(statusOf(person({ stage: 'aprobado', trial_state: 'agendada', in_call: 'ringing' })).text, 'En llamada');
  assert.equal(statusOf(person({ stage: 'no_contesto', last_outcome: 'Buzón de voz' })).text, 'Buzón de voz');
  for (const f of FILTERS) assert.ok(f.key === 'prueba' || STAGES[f.key], f.key);
  assert.deepEqual([90, 60, 20].map(scoreTone), ['good', 'warn', 'bad']);
});

test('de la entrevista muestra solo lo que se sabe', () => {
  const nothing: any = { experience: '', availability: '', english: 'unknown', english_detail: '', salary: '', area: '', mobility: 'unknown', stay_plan: 'unknown', stay_detail: '' };
  assert.deepEqual(facts(nothing), []);
  assert.deepEqual(facts({ ...nothing, english: 'fluent', mobility: 'no' }), [{ label: 'Inglés', value: 'Fluido' }, { label: 'Cómo llega', value: 'Se le complica' }]);
});

test('la lista se parte por cuándo se postularon, con el día de Miami', () => {
  const at = ['2026-12-22T22:00:00Z', '2026-12-22T04:00:00Z', '2026-12-17T20:00:00Z', '2026-12-15T20:00:00Z'];
  assert.deepEqual(at.map((iso) => batch(iso, NOW)), ['Hoy', 'Ayer', 'Últimos 7 días', 'Antes']);
});

test('los puestos y lo que llenó al postularse se leen sin repetir', () => {
  assert.equal(positionsOf(person({ role: 'Cook', role_name: 'Cook', positions: ['Cocinero', 'Lavaplatos'] })), 'Cocinero, Lavaplatos');
  assert.equal(positionsOf(person({ role: 'Cook', role_name: 'Cook' })), 'Cook');
  assert.equal(positionsOf(person({ role: '', role_name: 'rol', positions: [] })), '');
  assert.deepEqual(['Yes! Cafe & Pizza (MiMo / 79th St)', 'Yes! Cafe (los dos)', 'Campo', ''].map(placeOf), ['Yes! Cafe & Pizza', 'Yes! Cafe (los dos)', 'Campo', '']);
  const sent = (places: string, by: string) => `Name: Ana\nEmail: ana@prueba.test\nPhone: 3055550123\nRoles: Cook\nLocations: ${places}\nReferred by: ${by}\nAnswers:\n- ¿Experiencia?: 2 años`;
  assert.equal(application(sent('Campo', 'nobody')), 'Correo: ana@prueba.test\n¿Experiencia? 2 años');
  assert.equal(application(sent('Yes 71, Yes Pizza', 'Luis')), 'Correo: ana@prueba.test\nLocales: Yes 71, Yes Pizza\nReferido por Luis\n¿Experiencia? 2 años');
  assert.equal(application('Ana\nPhone: 1\n- Caja'), 'Ana\nPhone: 1\n- Caja');
});

test('un error raro del servidor no se muestra crudo', () => {
  assert.equal(errorFor('call_in_progress'), 'Ya hay una llamada en curso con esta persona.');
  assert.equal(errorFor('trial_failed: column x'), 'No se pudo completar. Probá de nuevo.');
});

test('la versión es la misma en todos lados y la app no usa nada de YesBot', () => {
  const { expo } = json('../app.json');
  assert.deepEqual([expo.version, json('../package.json').version], [VERSIONS[0].version, VERSIONS[0].version]);
  assert.equal(expo.ios.bundleIdentifier, 'us.yesbot.hrbot');
  for (const file of ['../app.json', '../eas.json']) assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /9bef8af2|6850516397|us\.yesbot\.app/);
});
