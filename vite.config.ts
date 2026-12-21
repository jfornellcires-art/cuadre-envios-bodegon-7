import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Corre un comando de git; si falla (sin git), devuelve ''. */
const git = (cmd: string) => {
  try {
    return execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

/**
 * Versión de esta publicación, generada sola en cada construcción.
 * - numero: cantidad de cambios (commits) en el repo; sube con cada actualización.
 *   Si Cloudflare baja el repo incompleto (clon superficial) no se puede contar y queda vacío.
 * - fecha: momento de la construcción (ISO); la app la muestra en hora de Florida.
 * - commit: código corto del cambio, para soporte.
 */
const commit = (process.env.WORKERS_CI_COMMIT_SHA || git('rev-parse HEAD')).slice(0, 7)
const completo = git('rev-parse --is-shallow-repository') === 'false'
const VERSION = {
  numero: completo ? Number(git('rev-list --count HEAD')) || 0 : 0,
  fecha: new Date().toISOString(),
  commit,
}

/** Escribe dist/version.json para que la app abierta sepa si hay una versión nueva. */
const versionJson = (): Plugin => ({
  name: 'version-json',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(VERSION) })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionJson()],
  define: { __VERSION__: JSON.stringify(VERSION) },
  // En desarrollo, /api va al servidor local de Cloudflare (npm run api).
  server: { proxy: { '/api': 'http://localhost:8788' } },
})
