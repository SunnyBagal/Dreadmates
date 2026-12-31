import { networkInterfaces } from 'node:os';
import { defineConfig } from 'vite';

/** This computer's address on the local network, so an invite copied at localhost still works for a friend. */
const lan = (): string => Object.entries(networkInterfaces())
  .filter(([name]) => /^(en|eth|wl|Wi-Fi|Ethernet)/.test(name))
  .flatMap(([, list]) => list ?? [])
  .find((a) => a.family === 'IPv4' && !a.internal)?.address ?? '';

export default defineConfig(({ command }) => ({
  define: { __LAN__: JSON.stringify(command === 'serve' ? lan() : '') },
  server: { port: 5173, strictPort: true },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
}));
