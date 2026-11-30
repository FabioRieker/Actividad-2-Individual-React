import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const CRITICAL_FONT_RE = /^(?:assets\/)?(?:archivo|jetbrains-mono)-latin-wght-normal-[^/]+\.woff2$/;

/** Inyecta <link rel="preload"> solo para las 2 fuentes Latin criticas (above-the-fold). */
function preloadCriticalFonts(): Plugin {
  return {
    name: 'logitrack-preload-critical-fonts',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const fonts = Object.keys(ctx.bundle).filter((file) => CRITICAL_FONT_RE.test(file));
        return fonts.map((file) => ({
          tag: 'link',
          attrs: {
            rel: 'preload',
            href: `/${file}`,
            as: 'font',
            type: 'font/woff2',
            crossorigin: '',
          },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), preloadCriticalFonts()],
  build: {
    // Un único CSS: evita la cascada de hojas por ruta que retrasa el primer pintado
    cssCodeSplit: false,
    rolldownOptions: {
      treeshake: {
        // @ionic/core/components no declara "sideEffects": false en package.json aunque sus
        // modulos ion-*.js son puros y solo definen elementos cuando se llama a defineCustomElement().
        moduleSideEffects: (id) => !id.includes('/@ionic/core/components/'),
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules\/(react|react-dom|react-router|history)/ },
            { name: 'ionic-vendor', test: /node_modules\/(@ionic|ionicons|@stencil)/ },
            { name: 'rxjs-vendor', test: /node_modules\/rxjs/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
    // Playwright e2e specs live in e2e/.
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
