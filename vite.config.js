import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base path defaults to './' for portable static / GitHub Pages hosting.
// GitHub Actions sets VITE_BASE_PATH="/<repo-name>/" automatically during deployment.
const base = process.env.VITE_BASE_PATH || './';

export default defineConfig({
  plugins: [react()],
  base,
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
