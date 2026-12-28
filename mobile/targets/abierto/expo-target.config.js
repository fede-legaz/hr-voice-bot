/** La pieza que dibuja el aviso abierto: foto, audio con velocidad, y llamar o programar sin entrar a la app.
 *  @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'notification-content',
  name: 'HRBOTAbierto',
  displayName: 'HRBOT',
  bundleIdentifier: '.abierto',
  deploymentTarget: '16.4',
  // El mismo cajón del llavero donde la app deja la sesión (src/lib/store.ts).
  entitlements: { 'keychain-access-groups': ['$(AppIdentifierPrefix)us.yesbot.hrbot.compartido'] },
};
