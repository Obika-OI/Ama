import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function amaSubresourceIntegrityPlugin(): Plugin {
  let outDir = path.resolve(__dirname, 'dist');
  return {
    name: 'ama-subresource-integrity',
    enforce: 'post',
    configResolved(config) {
      outDir = path.resolve(__dirname, config.build.outDir || 'dist');
    },
    closeBundle() {
      const indexHtmlPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(indexHtmlPath)) return;

      const sriMap: Record<string, string> = {};
      const computeSriForHref = (href: string): string | null => {
        const cleanHref = href.split('?')[0].split('#')[0];
        if (!cleanHref.startsWith('/')) return null;
        const resolvedFile = path.resolve(outDir, `.${cleanHref}`);
        if (!resolvedFile.startsWith(outDir + path.sep) || !fs.existsSync(resolvedFile)) {
          return null;
        }
        if (sriMap[cleanHref]) return sriMap[cleanHref];
        const bytes = fs.readFileSync(resolvedFile);
        const digest = crypto.createHash('sha384').update(bytes).digest('base64');
        const integrity = `sha384-${digest}`;
        sriMap[cleanHref] = integrity;
        return integrity;
      };

      const stampTagWithSri = (tagHtml: string, srcOrHref: string): string => {
        const integrity = computeSriForHref(srcOrHref);
        if (!integrity) return tagHtml;
        let updated = tagHtml
          .replace(/ integrity="[^"]*"/gi, '')
          .replace(/ crossorigin(?:="[^"]*")?/gi, '');
        updated = updated.endsWith('/>')
          ? `${updated.slice(0, -2).trimEnd()} integrity="${integrity}" crossorigin="anonymous"/>`
          : `${updated.slice(0, -1).trimEnd()} integrity="${integrity}" crossorigin="anonymous">`;
        return updated;
      };

      let html = fs.readFileSync(indexHtmlPath, 'utf-8');
      html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/gi, (fullMatch, srcUrl: string) => {
        return stampTagWithSri(fullMatch, srcUrl);
      });
      html = html.replace(
        /<link\b[^>]*\brel="(?:stylesheet|modulepreload)"[^>]*\bhref="([^"]+)"[^>]*>/gi,
        (fullMatch, hrefUrl: string) => stampTagWithSri(fullMatch, hrefUrl)
      );
      html = html.replace(
        /<link\b[^>]*\bhref="([^"]+)"[^>]*\brel="(?:stylesheet|modulepreload)"[^>]*>/gi,
        (fullMatch, hrefUrl: string) => stampTagWithSri(fullMatch, hrefUrl)
      );
      fs.writeFileSync(indexHtmlPath, html, 'utf-8');

      const assetsDir = path.join(outDir, 'assets');
      if (fs.existsSync(assetsDir)) {
        for (const entry of fs.readdirSync(assetsDir)) {
          if (entry.endsWith('.js') || entry.endsWith('.css')) {
            computeSriForHref(`/assets/${entry}`);
          }
        }
      }

      fs.writeFileSync(
        path.join(outDir, 'sri-manifest.json'),
        JSON.stringify(
          {
            algorithm: 'sha384',
            generatedAt: new Date().toISOString(),
            assets: sriMap,
          },
          null,
          2
        ),
        'utf-8'
      );
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
        manifest: {
          name: 'Ama Baby Care',
          short_name: 'Ama',
          description: 'A comprehensive baby care companion with AI acoustic cry analyzer, local weaning recipes, and private tracking.',
          theme_color: '#37b1f5',
          background_color: '#ffffff',
          display: 'standalone',
          icons: [
            {
              src: '/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: '/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png',
              sizes: '512x512',
              type: 'image/png'
            },
            {
              src: '/assets/aistudio/Untitled_design_20261103_062723_0000_e46b1476.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable'
            }
          ]
        },
        workbox: {
          globPatterns: ['**/*.{js,css,ico,png,svg}'],
          globIgnores: ['**/vendor-pdf*', '**/vendor-charts*', '**/SuperAdminStudio*', '**/*.html'],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024
        }
      }),
      amaSubresourceIntegrityPlugin(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-pdf';
            if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('react-markdown')) return 'vendor-react';
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
