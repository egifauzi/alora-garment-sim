import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string): string | undefined {
          const normalized = id.replace(/\\/g, '/');
          // Keep manualChunks strictly on vendor packages; hand-chunking internal
          // src/domain or src/data modules causes circular Rollup chunk TDZ crashes
          // in production builds (only caught by `vite preview`, not `vite dev`).
          if (!normalized.includes('/node_modules/')) {
            return undefined;
          }
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (normalized.includes('/node_modules/@supabase/')) {
            return 'vendor-supabase';
          }
          if (
            normalized.includes('/node_modules/lucide-react/') ||
            normalized.includes('/node_modules/qrcode.react/')
          ) {
            return 'vendor-qr-icons';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    watch: {
      ignored: ['**/*.tsbuildinfo'],
    },
  },
});
