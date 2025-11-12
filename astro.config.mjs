import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import tailwind from '@tailwindcss/vite';

const proxyTarget = process.env.DEV_PROXY_TARGET;

const proxy = proxyTarget
  ? {
      '/signin': proxyTarget,
      '/signup': proxyTarget,
      '/logout': proxyTarget,
      '/user-api': proxyTarget,
      '/user_api': proxyTarget,
      '/settings-api': proxyTarget,
      '/plan-api': proxyTarget,
      '/v2': proxyTarget,
      '/api': proxyTarget
    }
  : undefined;

export default defineConfig({
  integrations: [svelte()],
  trailingSlash: 'never',
  vite: {
    plugins: [tailwind()],
    server: proxy
      ? {
          proxy
        }
      : undefined
  }
});
