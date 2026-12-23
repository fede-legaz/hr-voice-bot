/** Lo que NO obliga a pasar por TestFlight. Esta lista reemplaza la de fábrica (@expo/fingerprint, "balanced"):
 *  son las mismas y además los comandos de package.json. Cambiarla pide una versión nueva por TestFlight. */
module.exports = {
  sourceSkips: ['ExpoConfigVersions', 'ExpoConfigRuntimeVersionIfString', 'EasJson', 'Easignore', 'AutolinkingConfigPaths', 'PackageJsonScriptsAll'],
  // Lo que sí obliga, además de lo de fábrica: la pieza de los avisos.
  extraSources: [{ type: 'dir', filePath: 'targets', reasons: ['targets'] }],
};
