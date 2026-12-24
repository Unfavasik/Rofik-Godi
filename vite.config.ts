import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const allowedHosts = env.VITE_ALLOWED_HOSTS
    ? env.VITE_ALLOWED_HOSTS.split(',').map((host) => host.trim()).filter(Boolean)
    : true;

  const supabaseUrl = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabasePublishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';
  const useLocalSupabaseProxy = (env.VITE_LOCAL_SUPABASE_PROXY || process.env.VITE_LOCAL_SUPABASE_PROXY) === 'true';
  const supabaseProxy = useLocalSupabaseProxy && supabaseUrl
    ? {
        '/__supabase': {
          target: supabaseUrl,
          changeOrigin: true,
          secure: true,
          ws: true,
          rewrite: (p: string) => p.replace(/^\/__supabase/, ''),
        },
      }
    : undefined;

  return {
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(supabasePublishableKey),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env.VITE_SUPABASE_ANON_KEY || supabasePublishableKey),
      'import.meta.env.VITE_LOCAL_SUPABASE_PROXY': JSON.stringify(useLocalSupabaseProxy ? 'true' : 'false'),
      'import.meta.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL': JSON.stringify(env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || ''),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        { find: /^maplibre-gl$/, replacement: path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'src/lib/maplibreCompat.ts') },
        { find: '@', replacement: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.') },
      ],
      // Keep every component on the same React dispatcher instance.
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      exclude: ['@navigatr/web', 'maplibre-gl'],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'react-vendor', test: /node_modules\/(?:react|react-dom|scheduler)\// },
              { name: 'supabase-vendor', test: /node_modules\/@supabase\// },
              { name: 'motion-vendor', test: /node_modules\/(?:motion|framer-motion|@motion)\// },
              { name: 'icons-vendor', test: /node_modules\/lucide-react\// },
              { name: 'vendor', test: /node_modules/ },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts,
      ...(supabaseProxy ? { proxy: supabaseProxy } : {}),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts,
      ...(supabaseProxy ? { proxy: supabaseProxy } : {}),
    },
  };
});
