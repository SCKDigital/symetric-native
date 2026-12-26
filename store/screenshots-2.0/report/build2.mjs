import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const sr = join(root, 'scripts/sample-report');
const { build } = createRequire(join(root, '.tmp-sample-report', 'noop.js'))('esbuild');
const stubs = {
  '@/lib/supabase': join(sr, 'fake-supabase.ts'),
  '@/lib/report/report-font-loader': join(sr, 'node-font-loader.ts'),
  '@react-native-async-storage/async-storage': 'export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };',
  'expo-print': 'export async function printToFileAsync({ html }) { globalThis.__reportHtml = html; return { uri: "memory://report.pdf" }; }',
  '@react-native-community/netinfo': 'export default { addEventListener: cb => { cb({ isConnected: true, isInternetReachable: true }); return () => {}; }, fetch: async () => ({ isConnected: true, isInternetReachable: true }) };',
  'expo-crypto': 'import { randomUUID as r } from "node:crypto"; export const randomUUID = () => r();',
  'react-native': 'export const Platform = { OS: "ios", select: o => o.ios ?? o.default }; export const AppState = { addEventListener: () => ({ remove() {} }) };',
};
const stubPlugin = { name: 'stubs', setup(b) {
  b.onResolve({ filter: /.*/ }, a => { const s = stubs[a.path]; if (s === undefined) return null; return s.endsWith('.ts') ? { path: s } : { path: a.path, namespace: 'stub' }; });
  b.onLoad({ filter: /.*/, namespace: 'stub' }, a => ({ contents: stubs[a.path], loader: 'js' }));
} };
const bundle = join(here, 'gen2.cjs');
await build({ entryPoints: [join(here, 'gen2.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: bundle, alias: { '@': join(root, 'src') }, define: { __DEV__: 'false' }, plugins: [stubPlugin], logLevel: 'warning', nodePaths: [join(root, 'node_modules')], absWorkingDir: root });
const html = join(here, 'report2.html');
execFileSync(process.execPath, [bundle, html], { stdio: 'inherit', cwd: root });
execFileSync('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${join(here, 'report2.pdf')}`, pathToFileURL(html).href], { stdio: 'ignore' });
console.log('pdf written');
