/** La pieza que le agrega la foto al aviso antes de que iPhone lo muestre.
 *  @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'notification-service',
  name: 'HRBOTAvisos',
  displayName: 'HRBOT',
  bundleIdentifier: '.avisos',
  deploymentTarget: '16.4',
};
