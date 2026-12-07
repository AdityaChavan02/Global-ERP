import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: [
      // Alias @ to the src directory
      { find: '@', replacement: path.resolve(__dirname, './src') },
      // The published js-clipper file has non-UTF-8 bytes that the bundler refuses; this is the same code re-encoded (Boost licence).
      { find: /^js-clipper$/, replacement: path.resolve(__dirname, './src/vendor/js-clipper.js') },
      // The CPU-only build of the ONNX engine (15 MB) instead of the default one that also carries GPU code (30 MB).
      { find: /^onnxruntime-web$/, replacement: 'onnxruntime-web/wasm' },
    ],
  },
  server: {
    host: '0.0.0.0', // Expose to the Docker network
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
        changeOrigin: true,
        configure: (proxy, _options) => {
          proxy.on('error', (err, _req, res: any) => {
            console.error('[Vite Proxy Error]:', err.message);
            if (res && !res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({
                error: 'Backend service is initializing or unreachable. Please try again in a few seconds.'
              }));
            }
          });
        },
      },
      // Local-disk file storage served by rag_backend itself (replaces
      // Cloudflare R2 / Supabase Storage - see rag_backend/src/app.ts and
      // config/supabase-storage.ts). Same target as /api so uploaded
      // documents/images resolve when the frontend runs as its own
      // container (Docker) instead of being served by rag_backend directly.
      '/storage': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
        changeOrigin: true,
      },
      '/storage-private': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5001',
        changeOrigin: true,
      },
    },
  },

  build: {
    rollupOptions: {
      output: {
        // Stable vendor chunks. react/react-router change rarely, so pinning
        // them to their own chunk means a normal app deploy does not bust
        // that cache. The heavy lib(charts, pdf, xlsx) are pulled by only a
        // few routes; a shared chunk each keeps them out of every route
        // chunk that happens to import one first.
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/[\\/](react|react-dom|react-router|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (/[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/.test(id)) return 'vendor-motion';
          if (id.includes('recharts') || /[\\/]d3-/.test(id) || id.includes('victory-vendor')) return 'vendor-charts';
          if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('canvg')) return 'vendor-pdf';
          if (id.includes('xlsx')) return 'vendor-xlsx';
        },
      },
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],
})
