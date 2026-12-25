import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { plansApi } from './server/plansApi.ts';

export default defineConfig({
  plugins: [react(), plansApi()],
  build: { chunkSizeWarningLimit: 1500 },
  // Cloud Run serves on a *.run.app (or custom) hostname; allow any Host header.
  preview: { allowedHosts: true },
  server: {
    // Plan files are written by the app itself; don't trigger reloads.
    watch: { ignored: ['**/plans/**'] },
  },
});
