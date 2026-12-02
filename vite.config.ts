import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_LOGO_HEX_MAP, resolveAppBranding } from './src/utils/appBranding';
import type { SahlDatabase } from './src/types/sahl';

function loadBuildBranding() {
  let settings: SahlDatabase['settings'] | undefined;
  try {
    const dbPath = path.resolve(__dirname, 'data', 'sahl-db.json');
    if (fs.existsSync(dbPath)) {
      const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as Partial<SahlDatabase>;
      settings = parsed?.settings;
    }
  } catch {
    // Use fallback branding
  }
  const branding = resolveAppBranding(settings);
  const themeColor = APP_LOGO_HEX_MAP[branding.logoColorKey] || '#12A154';
  const title = `${branding.appName} — إدارة المخازن والمحلات`;
  return {
    appName: branding.appName,
    appShortName: branding.appShortName,
    description: branding.appSubtitle,
    themeColor,
    title,
  };
}

export default defineConfig(() => {
  const brand = loadBuildBranding();

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'sahl-brand-html',
        transformIndexHtml(html) {
          return html
            .replace(/<title>[\s\S]*?<\/title>/i, `<title>${brand.title}</title>`)
            .replace(
              /(<meta[^>]+name=["']description["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
              `$1${brand.description}$2`
            )
            .replace(
              /(<meta[^>]+name=["']theme-color["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
              `$1${brand.themeColor}$2`
            )
            .replace(
              /(<meta[^>]+name=["']apple-mobile-web-app-title["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
              `$1${brand.appShortName}$2`
            )
            .replace(
              /(<meta[^>]+property=["']og:title["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
              `$1${brand.title}$2`
            )
            .replace(
              /(<meta[^>]+property=["']og:description["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
              `$1${brand.description}$2`
            );
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        devOptions: {
          enabled: true,
          type: 'module',
        },
        manifest: {
          id: '/',
          name: brand.title,
          short_name: brand.appShortName,
          description: brand.description,
          theme_color: brand.themeColor,
          background_color: '#F3F4F6',
          display: 'standalone',
          display_override: ['window-controls-overlay', 'standalone'],
          orientation: 'any',
          dir: 'rtl',
          lang: 'ar',
          start_url: '/',
          scope: '/',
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
            {
              src: '/icon.svg',
              sizes: 'any',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          globIgnores: ['assets/aistudio/**'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-css',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'images-cache',
                expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
          ],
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
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
