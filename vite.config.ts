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
 * - numero: el número del PR que se publicó (sale del mensaje del último cambio, p. ej. "... (#18)"),
 *   que es el mismo número que se usa al hablar de cada actualización. Cloudflare baja solo el
 *   último cambio (clon superficial), por eso no se cuentan commits. Si no hay PR, queda 0.
 * - fecha: momento de la construcción (ISO); la app la muestra en hora de Florida.
 * - commit: código corto del cambio, para soporte.
 */
const commit = (process.env.WORKERS_CI_COMMIT_SHA || git('rev-parse HEAD')).slice(0, 7)
const asunto = git('log -1 --format=%s')
const pr = asunto.match(/\(#(\d+)\)\s*$/) ?? asunto.match(/^Merge pull request #(\d+)/)
const VERSION = {
  numero: pr ? Number(pr[1]) : 0,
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
