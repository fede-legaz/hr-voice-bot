"use strict";

// Horas para el aviso abierto: siempre en hora de Miami, mes primero.

const { TIMEZONE, dayKey } = require("./people");

const MINUTE = 60000;
const DAY = 86400000;
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

// Las mismas horas que ofrece la app para que HRBOT llame (mobile/src/app/persona/[id].tsx).
const FROM = 9 * 60;
const TO = 20 * 60;
const DAYS_AHEAD = 8;

const hourFormat = new Intl.DateTimeFormat("en-US", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function minutesOf(time) {
  const parts = Object.fromEntries(hourFormat.formatToParts(time).map((part) => [part.type, part.value]));
  return Number(parts.hour) * 60 + Number(parts.minute);
}

function clock(time) {
  const minutes = minutesOf(time);
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

// "12/29, 1:05 pm"
function shortWhen(value) {
  const time = new Date(value).getTime();
  const day = dayKey(time);
  return `${day.slice(5, 7)}/${day.slice(8, 10)}, ${clock(time)}`;
}

const addDays = (day, count) => new Date(Date.parse(`${day}T12:00:00Z`) + count * DAY).toISOString().slice(0, 10);

// Día y minutos del reloj de Miami → el instante. Se corrige con la hora que da el sistema ese día.
function instant(day, minutes) {
  const wall = Date.parse(`${day}T00:00:00Z`) + minutes * MINUTE;
  for (const offset of [4, 5]) {
    const time = wall + offset * 60 * MINUTE;
    if (dayKey(time) === day && minutesOf(time) === minutes) return time;
  }
  return wall + 5 * 60 * MINUTE;
}

// "mañana a las 10:00 am"
function whenText(value, now = Date.now()) {
  const time = new Date(value).getTime();
  const day = dayKey(time);
  const today = dayKey(now);
  let name = `el ${DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]} ${day.slice(5, 7)}/${day.slice(8, 10)}`;
  if (day === today) name = "hoy";
  if (day === addDays(today, 1)) name = "mañana";
  return `${name} a las ${clock(time)}`;
}

// Pocas y útiles: dos para hoy, si todavía da, y las demás para los días que siguen.
function callSlots(now = Date.now(), count = 5) {
  const today = dayKey(now);
  const passed = minutesOf(now);
  const half = (minutes) => Math.max(FROM, Math.ceil(minutes / 30) * 30);
  const times = [...new Set([half(passed + 30), half(passed + 180)])].filter((minutes) => minutes <= TO).map((minutes) => instant(today, minutes));
  for (let ahead = 1; times.length < count; ahead += 1) {
    for (const minutes of [10 * 60, 14 * 60, 18 * 60]) times.push(instant(addDays(today, ahead), minutes));
  }
  return times.slice(0, count).map((time) => {
    const text = whenText(time, now);
    return { at: new Date(time).toISOString(), label: text[0].toUpperCase() + text.slice(1) };
  });
}

// La hora elegida, o "" si no sirve para llamar.
function validCallTime(value, now = Date.now()) {
  const time = typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) ? Date.parse(value) : NaN;
  if (Number.isNaN(time) || time <= now || time > now + DAYS_AHEAD * DAY) return "";
  const minutes = minutesOf(time);
  return minutes >= FROM && minutes <= TO ? new Date(time).toISOString() : "";
}

const isLate = (now = Date.now()) => minutesOf(now) < 8 * 60 || minutesOf(now) >= 21 * 60;

module.exports = { callSlots, clock, isLate, shortWhen, validCallTime, whenText };
