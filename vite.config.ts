import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // con emuladores, /api (funciones de correo) se atiende con scripts/api-dev.mjs en el puerto 3001
  server: mode === 'emulators' ? { proxy: { '/api': 'http://127.0.0.1:3001' } } : undefined,
}));
