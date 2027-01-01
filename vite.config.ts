import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

import { cloudflare } from "@cloudflare/vite-plugin";

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const isTauriBuild = Boolean(process.env.TAURI_ENV_PLATFORM);

const tauriPwaStubPlugin = {
  name: 'tauri-pwa-stub',
  resolveId(id: string) {
    if (id === 'virtual:pwa-register') return '\0virtual:pwa-register';
    return null;
  },
  load(id: string) {
    if (id === '\0virtual:pwa-register') {
      return 'export function registerSW() { return async () => {}; }';
    }
    return null;
  },
};

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), ...(isTauriBuild
    ? [tauriPwaStubPlugin]
    : [
        VitePWA({
          registerType: 'prompt',
          manifest: false,
          workbox: {
            globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}'],
            runtimeCaching: [
              {
                urlPattern: /\.wasm$/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'wasm-runtime',
                  expiration: {
                    maxEntries: 5,
                    maxAgeSeconds: 60 * 60 * 24 * 30,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
            ],
            cleanupOutdatedCaches: true,
            navigateFallback: '/index.html',
          },
          devOptions: {
            enabled: false,
          },
        }),
        cloudflare(),
      ])],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: isTauriBuild
    ? {
        port: 5173,
        strictPort: true,
      }
    : {
        headers: {
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
        },
      },
  preview: isTauriBuild
    ? {}
    : {
        headers: {
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'require-corp',
        },
      },
  optimizeDeps: {
    exclude: ['lucide-react', '@tursodatabase/database-wasm'],
  },
});
