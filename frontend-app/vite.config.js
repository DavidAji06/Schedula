import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
// Client-side routes (/app, /auth) fall back to index.html automatically in `vite dev`;
// on Vercel that is done by the rewrite in vercel.json.
export default defineConfig({
  plugins: [react()],
})
