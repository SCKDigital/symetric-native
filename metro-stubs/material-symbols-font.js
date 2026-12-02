// Stands in for @expo-google-fonts/material-symbols on iOS and Android. See metro.config.js.
// expo-symbols reads these only when rendering an Android symbol, which this app never does.
module.exports = new Proxy({}, { get: (_, key) => (key === '__esModule' ? false : null) });
