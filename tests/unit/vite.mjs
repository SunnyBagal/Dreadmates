// The tests import the client's code as Node itself does. Here is what Vite would have given it: each style sheet is an empty module, and the page lies at the root.
import { registerHooks } from 'node:module';
const ENV = "({ BASE_URL: '/', DEV: true, PROD: false, MODE: 'test' })";
registerHooks({ load: (url, context, next) => {
  if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
  const m = next(url, context);
  return url.includes('/client/src/') && m.source ? { ...m, source: String(m.source).replaceAll('import.meta.env', ENV) } : m;
} });
