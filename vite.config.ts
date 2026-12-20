import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'icon.svg',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí',
          short_name: 'Nhân Trí',
          description:
            'Hệ thống quản trị học vụ CMS, thời khóa biểu động, sổ điểm điện tử GDPT 2018 và thanh toán học phí VietQR — Trung Tâm Nhân Trí Long Xuyên.',
          theme_color: '#1e3a8a',
          background_color: '#f8fafc',
          display: 'standalone',
          orientation: 'portrait-primary',
          scope: '/',
          start_url: '/',
          lang: 'vi',
          categories: ['education', 'productivity'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{ico,png,svg,woff2}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          navigateFallback: null,
          navigateFallbackDenylist: [/^\/api\//, /^\/assets\//],
          runtimeCaching: [
            {
              urlPattern: ({request}) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'nhantri-html-nav',
                networkTimeoutSeconds: 4,
                expiration: {maxEntries: 10, maxAgeSeconds: 60 * 60 * 24},
                cacheableResponse: {statuses: [200]},
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
                expiration: {maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30},
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              urlPattern: ({url}) =>
                /\.(?:png|jpg|jpeg|webp|svg|gif|ico|woff2?)$/i.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'nhantri-media-assets',
                expiration: {maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 14},
                cacheableResponse: {statuses: [200]},
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const distAiStudioDir = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudioDir)) {
            for (const entry of fs.readdirSync(distAiStudioDir)) {
              if (/\.md$/i.test(entry) || /^Paste_/i.test(entry)) {
                fs.rmSync(path.join(distAiStudioDir, entry), {force: true});
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      modulePreload: {
        resolveDependencies: (_filename, deps) =>
          deps.filter(
            (dep) =>
              !/vendor-(katex|mafs|three|recharts|xlsx|mammoth|firebase)/.test(dep),
          ),
      },
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-firebase',
                test: /node_modules[\\/](?:@firebase|firebase)/,
                priority: 30,
              },
              {
                name: 'vendor-recharts',
                test: /node_modules[\\/](?:recharts|d3-)/,
                priority: 25,
              },
              {
                name: 'vendor-xlsx',
                test: /node_modules[\\/]xlsx/,
                priority: 25,
              },
              {
                name: 'vendor-mammoth',
                test: /node_modules[\\/](?:mammoth|jszip)/,
                priority: 25,
              },
              {
                name: 'vendor-qr',
                test: /node_modules[\\/](?:qrcode|jsqr)/,
                priority: 25,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/](?:motion|framer-motion)/,
                priority: 24,
              },
              {
                name: 'vendor-katex',
                test: /node_modules[\\/]katex/,
                priority: 24,
              },
              {
                name: 'vendor-mafs',
                test: /node_modules[\\/]mafs/,
                priority: 24,
              },
              {
                name: 'vendor-three',
                test: /node_modules[\\/]three/,
                priority: 24,
              },
              {
                name: 'vendor-lucide',
                test: /node_modules[\\/]lucide-react/,
                priority: 20,
              },
              {
                name: 'vendor-react',
                test: /node_modules[\\/](?:react|react-dom|scheduler)/,
                priority: 15,
              },
            ],
          },
        },
      },
    },
    server: {
      // Allow proxied preview hosts (e.g. Cloud Run *.run.app) in Vite 8 dev mode
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      ws: process.env.DISABLE_HMR === 'true' ? (false as const) : undefined,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
