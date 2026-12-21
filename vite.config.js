import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Emits sw.js with a precache list of every built file, so the app works
 * offline from the very first visit. The cache name changes on every build
 * that changes any file, which cleans up old caches automatically.
 */
function serviceWorker() {
  return {
    name: 'emit-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const publicFiles = ['manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
      const files = ['./', ...Object.keys(bundle).map((f) => `./${f}`), ...publicFiles.map((f) => `./${f}`)];
      const hash = createHash('sha256').update(Object.keys(bundle).sort().join('|')).digest('hex').slice(0, 10);
      const source = readFileSync(new URL('./sw.template.js', import.meta.url), 'utf8')
        .replace('__CACHE_VERSION__', hash)
        .replace('__PRECACHE__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
});
