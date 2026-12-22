import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { ramps, roles } from './src/theme/palette.ts';

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function oklchToHex(oklchStr: string): string {
  const m = oklchStr.match(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
  if (!m) return oklchStr;
  const L = Number(m[1]);
  const C = Number(m[2]);
  const H = (Number(m[3]) * Math.PI) / 180;
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const mm = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = linearToSrgb(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s);
  const g = linearToSrgb(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s);
  const bl = linearToSrgb(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s);
  const toHex = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

function buildSplashCss(): string {
  const l = roles.light;
  const d = roles.dark;
  const la = ramps.light.accent;
  const da = ramps.dark.accent;
  const dn = ramps.dark.neutral;
  const mix = (color: string, pct: number) => `color-mix(in oklch, ${color} ${pct}%, transparent)`;

  return `
      /* Splash layar pembuka: warna disuntikkan otomatis dari src/theme/palette.ts */
      #app-splash {
        position: fixed; inset: 0; z-index: 9999;
        display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px;
        background: ${l['bg-page']}; color: ${l['text-main']};
        font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
        transition: opacity .45s ease, visibility .45s ease;
      }
      html.dark #app-splash { background: ${d['bg-page']}; color: ${d['text-main']}; }
      html[data-skip-splash="1"] #app-splash { display: none !important; }
      #app-splash.is-hiding { opacity: 0; visibility: hidden; pointer-events: none; }
      #app-splash .sp-logo-wrap { position: relative; width: 88px; height: 88px; }
      #app-splash .sp-logo {
        position: relative; width: 88px; height: 88px; border-radius: 9999px;
        background: ${l['surface-card']}; border: 1px solid ${l['border-default']}; padding: 14px; box-sizing: border-box;
        box-shadow:
          0 1px 2px ${mix(l['shadow-tone-1'], 6)},
          0 8px 20px -4px ${mix(l['shadow-tone-1'], 12)},
          0 20px 40px -12px ${mix(l['shadow-tone-1'], 18)};
        display: flex; align-items: center; justify-content: center;
      }
      html.dark #app-splash .sp-logo {
        background: ${d['elevated']};
        border-color: ${mix(d['chart-slot-other'], 24)};
        box-shadow:
          inset 0 1px 0 0 ${mix(d['shadow-rim'], 12)},
          0 2px 4px ${mix(d['shadow-tone-1'], 34)},
          0 12px 26px -6px ${mix(d['shadow-tone-1'], 42)},
          0 26px 52px -14px ${mix(d['shadow-tone-1'], 50)};
      }
      #app-splash .sp-logo img { width: 100%; height: 100%; object-fit: contain; }
      #app-splash .sp-text { text-align: center; }
      #app-splash .sp-title {
        font-size: 22px; font-weight: 700; letter-spacing: -.02em;
        background-image: linear-gradient(110deg, ${l['text-main']} 0%, ${l['text-main']} 38%, ${la[500]} 50%, ${l['text-main']} 62%, ${l['text-main']} 100%);
        background-size: 260% 100%;
        background-position: 150% 0;
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        -webkit-text-fill-color: transparent;
        animation: sp-text-shimmer 1.3s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      }
      html.dark #app-splash .sp-title {
        background-image: linear-gradient(110deg, ${dn[300]} 0%, ${dn[300]} 38%, ${d['text-white-soft']} 48%, ${la[300]} 54%, ${dn[300]} 62%, ${dn[300]} 100%);
      }
      #app-splash .sp-sub {
        margin-top: 4px; font-size: 12px; font-weight: 500;
        background-image: linear-gradient(110deg, ${l['text-muted']} 0%, ${l['text-muted']} 38%, ${la[600]} 50%, ${l['text-muted']} 62%, ${l['text-muted']} 100%);
        background-size: 260% 100%;
        background-position: 150% 0;
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        -webkit-text-fill-color: transparent;
        animation: sp-text-shimmer 1.3s .08s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      }
      html.dark #app-splash .sp-sub {
        background-image: linear-gradient(110deg, ${d['text-muted']} 0%, ${d['text-muted']} 38%, ${d['text-main']} 49%, ${da[400]} 55%, ${d['text-muted']} 62%, ${d['text-muted']} 100%);
      }
      #app-splash .sp-slow {
        display: none; font-size: 12px; color: ${l['text-muted']}; text-align: center; max-width: 280px; line-height: 1.5;
      }
      #app-splash .sp-slow a { color: ${la[600]}; font-weight: 600; text-decoration: underline; }
      html.dark #app-splash .sp-slow { color: ${d['text-muted']}; }
      html.dark #app-splash .sp-slow a { color: ${da[400]}; }
      @keyframes sp-text-shimmer {
        0% { background-position: 150% 0; }
        88%, 100% { background-position: -150% 0; }
      }
      @media (prefers-reduced-motion: reduce) {
        #app-splash *, #app-splash { animation: none !important; transition-duration: .01ms !important; }
        #app-splash .sp-title {
          background: none !important; color: ${l['text-main']} !important; -webkit-text-fill-color: ${l['text-main']} !important;
        }
        html.dark #app-splash .sp-title {
          color: ${d['text-main']} !important; -webkit-text-fill-color: ${d['text-main']} !important;
        }
        #app-splash .sp-sub {
          background: none !important; color: ${l['text-muted']} !important; -webkit-text-fill-color: ${l['text-muted']} !important;
        }
        html.dark #app-splash .sp-sub {
          color: ${d['text-muted']} !important; -webkit-text-fill-color: ${d['text-muted']} !important;
        }
      }
    `;
}

export default defineConfig(({ command }) => {
  const buildId =
    command === 'build'
      ? process.env.FIELDOPS_BUILD_ID || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      : 'dev';

  const manifestThemeHex = oklchToHex(ramps.dark.neutral[950]);
  const manifestBgHex = oklchToHex(roles.dark['bg-page']);

  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'fieldops-palette-html',
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return html
              .replace('__PALETTE_THEME_COLOR__', manifestThemeHex)
              .replace(
                /<style id="app-splash-style">[\s\S]*?<\/style>/,
                `<style id="app-splash-style">${buildSplashCss()}</style>`
              );
          },
        },
      },
      {
        name: 'fieldops-build-meta',
        generateBundle() {
          if (command === 'build') {
            this.emitFile({
              type: 'asset',
              fileName: 'build-meta.json',
              source: JSON.stringify({
                buildId,
                builtAt: new Date().toISOString(),
              }),
            });
          }
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'icon.svg',
          'logo.png',
          'logo.webp',
          'logo-128.webp',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png'
        ],
        manifest: {
          id: '/',
          name: 'FieldOps IT Storage & Inventory',
          short_name: 'FieldOps IT',
          description: 'Sistem manajemen inventori teknisi IT lapangan offline-first & pelacakan data barang',
          theme_color: manifestThemeHex,
          background_color: manifestBgHex,
          display: 'standalone',
          start_url: '/',
          scope: '/',
          orientation: 'portrait-primary',
          categories: ['productivity', 'business', 'utilities'],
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
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          navigateFallbackDenylist: [/^\/api\//, /^\/build-meta\.json$/],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      target: 'es2022',
    },
    resolve: {
      alias: {
        '@': path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Set hmr: false when DISABLE_HMR is true to prevent WebSocket connection attempts in dev client.
      hmr: process.env.DISABLE_HMR === 'true' ? false : true,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
