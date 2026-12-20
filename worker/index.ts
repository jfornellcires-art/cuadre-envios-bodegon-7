/// <reference types="@cloudflare/workers-types" />
/**
 * Punto de entrada del Worker: /api/* va a la API; todo lo demás son los archivos de la app (dist/).
 */
import { manejarApi, type Env } from './api'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      const partes = url.pathname.slice('/api/'.length).split('/').filter(Boolean)
      try {
        return await manejarApi(request, env, partes)
      } catch (e) {
        console.error(e)
        return new Response(JSON.stringify({ error: 'Error interno del servidor' }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        })
      }
    }
    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
