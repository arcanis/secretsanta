import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // The deploy workflow passes the repository name; the server build passes an empty string
  const { VITE_BASE_URL = '/secretsanta' } = loadEnv(mode, '.', 'VITE_');
  const base = `${VITE_BASE_URL}/`;

  return {
    base,
    plugins: [react()],
    server: {
      // Online mode in development: run `yarn server` alongside `yarn dev`
      proxy: {
        [`${base}api`]: {
          target: 'http://localhost:8787',
          rewrite: (path: string) => path.slice(base.length - 1),
        },
      },
    },
  };
})
