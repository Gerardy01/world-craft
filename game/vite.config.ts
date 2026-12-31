import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const phaserFile = fileURLToPath(
  new URL('./node_modules/phaser/dist/phaser.esm.min.js', import.meta.url),
);

/**
 * By default the dev server sends phones 24 MB of Phaser: the unminified build
 * plus an inline source map. This serves the minified build (1.6 MB) without one.
 */
function lightPhaser(): Plugin {
  return {
    name: 'light-phaser',
    apply: 'serve',
    enforce: 'pre',
    config: () => ({
      resolve: { alias: { phaser: phaserFile } },
      optimizeDeps: { exclude: ['phaser'] },
    }),
    async load(id) {
      if (id.split('?')[0] !== phaserFile) return;
      // An empty map tells Vite not to generate its own.
      return { code: await readFile(phaserFile, 'utf8'), map: { mappings: '' } };
    },
  };
}

export default defineConfig({
  plugins: [lightPhaser()],
  server: {
    port: 5180,
    strictPort: true,
    // Vite rejects unknown hostnames; this allows Tailscale MagicDNS names.
    allowedHosts: ['.ts.net'],
    // The game's server, see ../server. Passes the player's IP on, for its rate limits.
    proxy: { '/api': { target: 'http://127.0.0.1:5002', xfwd: true, ws: true } },
  },
});
