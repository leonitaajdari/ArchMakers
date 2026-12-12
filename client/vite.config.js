import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the browser talks only to Vite (localhost:5173). Vite passes
// /api calls on to Express (localhost:3001), so the session cookie belongs to
// one address and no CORS setup is needed (docs/stack.md).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
