"use strict";

// Quien se postula a los dos Yes a la vez se guarda una sola vez, con la marca general "yes".
// Esa marca no es un local que se pueda tildar en los usuarios: acá se dice de qué locales es.
const SHARED = {
  yes: { name: "Yes! Cafe (los dos)", stores: ["yes_71", "yes_pizza"] }
};

/** Los locales de un usuario, más lo compartido si ve todos los locales que lo comparten. Vacío sigue siendo "todos". */
function withShared(allowed) {
  const extra = Object.keys(SHARED).filter(
    (key) => !allowed.includes(key) && SHARED[key].stores.every((store) => allowed.includes(store))
  );
  return [...allowed, ...extra];
}

/** Un local y lo que comparte con otros: para que al buscar por local aparezcan también esos. */
function keysOf(store) {
  return [store, ...Object.keys(SHARED).filter((key) => SHARED[key].stores.includes(store))];
}

const sharedName = (key) => SHARED[key]?.name || "";

/** Los locales que comparten una marca general; vacío si es un local común. */
const storesOf = (key) => SHARED[key]?.stores || [];

module.exports = { keysOf, sharedName, storesOf, withShared };
