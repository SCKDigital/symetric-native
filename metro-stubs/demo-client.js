// Stands in for src/lib/demo/fake-supabase outside the demo build. See metro.config.js.
function createDemoClient() {
  throw new Error('The demo client exists only in the demo build (EXPO_PUBLIC_DEMO=1).');
}
module.exports = { createDemoClient };
