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
          if (normalized.includes('/src/data/seedRich')) {
            return 'seed-rich';
          }
          if (
            normalized.includes('/src/utils/') ||
            (normalized.includes('/src/domain/') &&
              !normalized.includes('/src/domain/operationalInsights') &&
              !normalized.includes('/src/domain/warehouseDirectoryEngine'))
          ) {
            return 'domain-core';
          }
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
