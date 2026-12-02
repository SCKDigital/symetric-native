// Keeps two things that can never run out of the app's bundle.
//
// 1. The website demo (src/lib/demo, src/components/demo). Only the demo
//    build (scripts/build-demo.mjs, EXPO_PUBLIC_DEMO=1) can reach it, but a
//    static import bundles it everywhere: 268 KB of Aisha's sample data plus
//    the fake Supabase client went into every App Store and Play build. Other
//    builds get stubs that throw/render nothing; IS_DEMO already keeps them
//    from being called.
//
// 2. The Material Symbols font (~960 KB). expo-router's entry loads its
//    NativeTabs helpers, which import expo-symbols, which imports the font.
//    This app uses plain Tabs and excludes expo-symbols from autolinking, so
//    the font can never be drawn. expo-symbols only reads it lazily, when an
//    Android symbol is rendered.
//
// 3. @expo/ui (Jetpack Compose + Material 3 on Android, SwiftUI on iOS: several
//    MB of native code). expo-router requires it from its Android stack-toolbar
//    code at load, but only a Stack.Toolbar renders it and this app has none.
//    Its native half is excluded from autolinking in package.json; this keeps
//    the JS half from asking for it.
//
// Check after changing: `npx expo export --platform android --source-maps`
// and search the .map's sources for "demo" and "material-symbols".

const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const isDemo = process.env.EXPO_PUBLIC_DEMO === '1';
const stub = name => ({ type: 'sourceFile', filePath: path.join(__dirname, 'metro-stubs', name) });

const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (!isDemo) {
    if (moduleName === '@/lib/demo/fake-supabase') return stub('demo-client.js');
    if (moduleName === '@/components/demo/demo-tour') return stub('demo-tour.js');
  }
  if (platform !== 'web' && moduleName.startsWith('@expo-google-fonts/material-symbols')) {
    return stub('material-symbols-font.js');
  }
  if (platform !== 'web' && (moduleName === '@expo/ui' || moduleName.startsWith('@expo/ui/'))) {
    return stub('expo-ui.js');
  }
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
