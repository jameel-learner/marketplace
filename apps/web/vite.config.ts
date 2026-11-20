import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Dev: Vite on 5173 proxies /api to `wrangler dev` on 8787, so the browser sees one origin
// exactly as in production (one Worker serves both). Build output (dist/) is the Worker's assets.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8787' },
  },
});
