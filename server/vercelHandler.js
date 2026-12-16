import { ConfigError } from './config.js'
import { describeDbError } from './db.js'

/** Name of the query parameter vercel.json uses to pass the original /api/* path to the function. */
export const PATH_PARAM = '__path'
const SAFE_PATH = /^[A-Za-z0-9/_.-]*$/

/**
 * vercel.json rewrites /api/<path> to the single function at /api and passes
 * <path> as ?__path=<path>. This puts the original URL back, so Express sees
 * e.g. /api/auth/login whichever form of the URL the platform delivers.
 * The parameter is always removed and never reaches the routes.
 */
export function restoreOriginalPath(req) {
  const url = new URL(req.url || '/', 'http://localhost')
  if (!url.searchParams.has(PATH_PARAM)) return
  const path = url.searchParams.get(PATH_PARAM) ?? ''
  url.searchParams.delete(PATH_PARAM)
  const query = url.search
  const isFunctionPath = ['/api', '/api/', '/api/index', '/api/index.js'].includes(url.pathname)
  if (isFunctionPath && SAFE_PATH.test(path) && !path.split('/').includes('..')) {
    req.url = `/api/${path.replace(/^\/+/, '')}${query}`
  } else {
    req.url = `${url.pathname}${query}`
  }
}

/**
 * Wraps an async app factory as a Node.js (req, res) Vercel Function handler.
 * The app (database pool, tables, stores) is created once per function
 * instance, on its first request, and reused by later requests. If startup
 * fails it is retried on the next request. Errors are logged without secrets.
 */
export function createVercelHandler(createAppOnce) {
  let appPromise
  const getApp = () => {
    appPromise ??= createAppOnce().catch((error) => {
      appPromise = undefined
      throw error
    })
    return appPromise
  }

  return async function handler(req, res) {
    restoreOriginalPath(req)
    let app
    try {
      app = await getApp()
    } catch (error) {
      console.error(`[api] Startup failed: ${error instanceof ConfigError ? error.message : describeDbError(error)}`)
      res.statusCode = 503
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'The server is not configured correctly. Check the Vercel environment variables.' }))
      return
    }
    await new Promise((resolve) => {
      res.once('finish', resolve)
      res.once('close', resolve)
      app(req, res)
    })
  }
}
