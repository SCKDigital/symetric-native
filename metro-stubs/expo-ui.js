// Stands in for @expo/ui on iOS and Android. See metro.config.js.
//
// expo-router's Android stack-toolbar code requires @expo/ui/jetpack-compose
// when the router loads, though only a Stack.Toolbar ever renders any of it,
// and this app has none. @expo/ui is excluded from autolinking (package.json),
// so its native views don't exist. Every export is a function returning null:
// safe to call (fillMaxHeight() is called at module scope) and to render
// (renders nothing). Reading a property off one gives another.
const stubs = new Map();
function stub(name) {
  if (!stubs.has(name)) {
    stubs.set(name, new Proxy(function ExpoUIStub() { return null; }, {
      get(target, key) {
        if (key in target) return target[key];
        return typeof key === 'string' ? stub(`${name}.${key}`) : undefined;
      },
    }));
  }
  return stubs.get(name);
}
module.exports = new Proxy({}, {
  get: (_, key) => (key === '__esModule' ? false : typeof key === 'string' ? stub(key) : undefined),
});
